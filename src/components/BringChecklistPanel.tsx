import { useMemo, useState } from 'react';
import { IconLock, IconPlus, IconWallet } from './Icons';
import {
  addBringItem,
  addBringItemsBulk,
  addJunteExpense,
  deleteBringItem,
  releaseBringClaim,
  toggleBringCheck,
  updateBringClaimNote,
  updateBringItem,
  updateJunteBringTitles,
} from '../lib/api';
import { formatMoneyCents } from '../lib/expenses';
import { friendlyErrorMessage } from '../lib/security';
import type {
  BringItemType,
  ExpenseCurrency,
  JunteBringCheck,
  JunteBringItem,
  JunteMember,
} from '../types';

interface BringChecklistPanelProps {
  junteId: string;
  isOwner: boolean;
  allowMemberBringItems: boolean;
  currentUserId: string;
  bringTitle: string;
  bringEveryoneTitle: string;
  items: JunteBringItem[];
  checks: JunteBringCheck[];
  members: JunteMember[];
  priority?: boolean;
  onRefresh: () => Promise<void>;
  onCopySummary?: () => void;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}

type BringFilter = 'all' | 'missing' | 'mine';

const CURRENCIES: ExpenseCurrency[] = ['BOB', 'USD', 'ARS', 'CLP', 'PEN', 'MXN', 'EUR'];

export function BringChecklistPanel({
  junteId,
  isOwner,
  allowMemberBringItems,
  currentUserId,
  bringTitle,
  bringEveryoneTitle,
  items,
  checks,
  members,
  priority = false,
  onRefresh,
  onCopySummary,
  onToast,
}: BringChecklistPanelProps) {
  const [filter, setFilter] = useState<BringFilter>('all');

  // Editable headings
  const [editingTitles, setEditingTitles] = useState(false);
  const [draftSharedTitle, setDraftSharedTitle] = useState(bringTitle);
  const [draftEveryoneTitle, setDraftEveryoneTitle] = useState(bringEveryoneTitle);
  const [savingTitles, setSavingTitles] = useState(false);

  // Left column ("Para todos") add form
  const [evInput, setEvInput] = useState('');
  const [evQty, setEvQty] = useState('');
  const [addingEv, setAddingEv] = useState(false);
  const [activeComposer, setActiveComposer] = useState<'everyone' | 'shared' | null>(null);

  // Right column ("Quién trae qué") add form
  const [shInput, setShInput] = useState('');
  const [shQty, setShQty] = useState('');
  const [shMaxClaims, setShMaxClaims] = useState(1);
  const [shEstAmount, setShEstAmount] = useState('');
  const [shCurrency, setShCurrency] = useState<ExpenseCurrency>('BOB');
  const [addingSh, setAddingSh] = useState(false);

  // Editing an existing item
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editType, setEditType] = useState<BringItemType>('shared');
  const [editMaxClaims, setEditMaxClaims] = useState(1);
  const [editEstAmount, setEditEstAmount] = useState('');
  const [editCurrency, setEditCurrency] = useState<ExpenseCurrency>('BOB');
  const [savingEdit, setSavingEdit] = useState(false);

  // Editing own claim note inline
  const [editingClaimItemId, setEditingClaimItemId] = useState<string | null>(null);
  const [claimNoteDraft, setClaimNoteDraft] = useState('');

  // Quick "Pass to Vaquita" inline prompt
  const [vaquitaItemId, setVaquitaItemId] = useState<string | null>(null);
  const [vaquitaAmount, setVaquitaAmount] = useState('');
  const [vaquitaCurrency, setVaquitaCurrency] = useState<ExpenseCurrency>('BOB');
  const [sendingVaquita, setSendingVaquita] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canAdd = isOwner || allowMemberBringItems;

  const memberNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) map.set(m.user_id, m.profile.display_name);
    return map;
  }, [members]);

  const checksByItem = useMemo(() => {
    const map = new Map<string, JunteBringCheck[]>();
    for (const c of checks) {
      const list = map.get(c.item_id) ?? [];
      list.push(c);
      map.set(c.item_id, list);
    }
    return map;
  }, [checks]);

  const everyoneItemsAll = useMemo(
    () => items.filter((i) => i.item_type === 'everyone'),
    [items],
  );
  const sharedItemsAll = useMemo(
    () => items.filter((i) => i.item_type !== 'everyone'),
    [items],
  );

  const applyFilter = (list: JunteBringItem[]) =>
    list.filter((item) => {
      const itemChecks = checksByItem.get(item.id) ?? [];
      const myChecked = itemChecks.some((c) => c.user_id === currentUserId);
      if (filter === 'mine') return myChecked;
      if (filter === 'missing') {
        if (item.item_type === 'everyone') return itemChecks.length < members.length;
        return itemChecks.length < (item.max_claims || 1);
      }
      return true;
    });

  const everyoneItems = useMemo(() => applyFilter(everyoneItemsAll), [everyoneItemsAll, filter, checksByItem, currentUserId, members.length]);
  const sharedItems = useMemo(() => applyFilter(sharedItemsAll), [sharedItemsAll, filter, checksByItem, currentUserId, members.length]);

  const sharedCoveredCount = useMemo(
    () => sharedItemsAll.filter((i) => (checksByItem.get(i.id)?.length ?? 0) >= (i.max_claims || 1)).length,
    [sharedItemsAll, checksByItem],
  );
  const sharedMissingCount = sharedItemsAll.length - sharedCoveredCount;

  const totalEstimatedByCurrency = useMemo(() => {
    const map = new Map<ExpenseCurrency, number>();
    for (const item of sharedItemsAll) {
      if (item.estimated_cents && item.estimated_cents > 0) {
        map.set(item.estimated_currency, (map.get(item.estimated_currency) ?? 0) + item.estimated_cents);
      }
    }
    return Array.from(map.entries());
  }, [sharedItemsAll]);

  async function handleSaveTitles(e: React.FormEvent) {
    e.preventDefault();
    setSavingTitles(true);
    try {
      await updateJunteBringTitles(junteId, draftSharedTitle.trim(), draftEveryoneTitle.trim());
      setEditingTitles(false);
      await onRefresh();
      onToast('Títulos actualizados', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setSavingTitles(false);
    }
  }

  async function handleAddEveryone(e: React.FormEvent) {
    e.preventDefault();
    const raw = evInput.trim();
    if (!raw) return;
    setAddingEv(true);
    try {
      const parts = raw
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length > 1) {
        await addBringItemsBulk(
          junteId,
          parts.map((label) => ({
            label,
            note: '',
            quantity: '',
            item_type: 'everyone',
            max_claims: 50,
          })),
        );
      } else {
        await addBringItem(junteId, parts[0], '', evQty.trim(), 'everyone', 50, null, 'BOB');
      }
      setEvInput('');
      setEvQty('');
      setActiveComposer(null);
      await onRefresh();
      onToast('Agregado a “Para todos”', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setAddingEv(false);
    }
  }

  async function handleAddShared(e: React.FormEvent) {
    e.preventDefault();
    const raw = shInput.trim();
    if (!raw) return;
    setAddingSh(true);
    try {
      const estNum = shEstAmount.trim() ? Number(shEstAmount.replace(',', '.')) : NaN;
      const estCents = Number.isFinite(estNum) && estNum > 0 ? Math.round(estNum * 100) : null;
      const parts = raw
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean);

      if (parts.length > 1) {
        await addBringItemsBulk(
          junteId,
          parts.map((label) => ({
            label,
            note: '',
            quantity: '',
            item_type: 'shared',
            max_claims: shMaxClaims,
            estimated_cents: null,
            estimated_currency: shCurrency,
          })),
        );
      } else {
        await addBringItem(
          junteId,
          parts[0],
          '',
          shQty.trim(),
          'shared',
          shMaxClaims,
          estCents,
          shCurrency,
        );
      }
      setShInput('');
      setShQty('');
      setShMaxClaims(1);
      setShEstAmount('');
      setActiveComposer(null);
      await onRefresh();
      onToast('Agregado a “¿Quién trae qué?”', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setAddingSh(false);
    }
  }

  async function handleToggle(item: JunteBringItem) {
    setBusyId(item.id);
    try {
      const res = await toggleBringCheck(item.id);
      await onRefresh();
      if (res.checked && item.item_type === 'shared') {
        onToast(`¡Listo! Quedaste a cargo de "${item.label}"`, 'ok');
      }
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReleaseClaim(itemId: string, targetUserId: string) {
    setBusyId(itemId);
    try {
      await releaseBringClaim(itemId, targetUserId);
      await onRefresh();
      onToast('Ítem liberado', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveClaimNote(itemId: string) {
    setBusyId(itemId);
    try {
      await updateBringClaimNote(itemId, claimNoteDraft.trim());
      setEditingClaimItemId(null);
      await onRefresh();
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(item: JunteBringItem) {
    setEditingId(item.id);
    setEditLabel(item.label);
    setEditQty(item.quantity ?? '');
    setEditNote(item.note ?? '');
    setEditType(item.item_type ?? 'shared');
    setEditMaxClaims(item.max_claims || 1);
    setEditEstAmount(item.estimated_cents ? String(item.estimated_cents / 100) : '');
    setEditCurrency(item.estimated_currency ?? 'BOB');
    setConfirmDeleteId(null);
  }

  async function handleSaveEdit(itemId: string) {
    if (!editLabel.trim()) return;
    setSavingEdit(true);
    try {
      const estNum = editEstAmount.trim() ? Number(editEstAmount.replace(',', '.')) : NaN;
      const hasEst = Number.isFinite(estNum) && estNum > 0;
      await updateBringItem(itemId, editLabel.trim(), editNote.trim(), editQty.trim(), {
        itemType: editType,
        maxClaims: editType === 'everyone' ? 50 : editMaxClaims,
        estimatedCents: hasEst ? Math.round(estNum * 100) : null,
        estimatedCurrency: editCurrency,
        clearEstimated: !hasEst,
      });
      setEditingId(null);
      await onRefresh();
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(item: JunteBringItem, hasCheckers: boolean) {
    if (hasCheckers && confirmDeleteId !== item.id) {
      setConfirmDeleteId(item.id);
      return;
    }
    setBusyId(item.id);
    try {
      await deleteBringItem(item.id);
      setConfirmDeleteId(null);
      await onRefresh();
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendToVaquita(item: JunteBringItem) {
    const num = Number(vaquitaAmount.replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) {
      onToast('Ingresa el monto real que gastaste.', 'danger');
      return;
    }
    setSendingVaquita(true);
    try {
      await addJunteExpense({
        junteId,
        title: item.quantity ? `${item.label} (${item.quantity})` : item.label,
        amountCents: Math.round(num * 100),
        currency: vaquitaCurrency,
        paidBy: currentUserId,
        splitBetween: members.map((m) => m.user_id),
      });
      setVaquitaItemId(null);
      setVaquitaAmount('');
      await onRefresh();
      onToast(`"${item.label}" agregado a la Vaquita`, 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setSendingVaquita(false);
    }
  }

  function renderEditBox(item: JunteBringItem) {
    return (
      <div
        key={item.id}
        className="composer-inline-box"
      >
        <span className="composer-kicker">Editar ítem</span>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px', gap: 8 }}>
          <input
            className="input"
            type="text"
            maxLength={90}
            value={editLabel}
            onChange={(e) => setEditLabel(e.target.value)}
            placeholder="Elemento"
          />
          <input
            className="input"
            type="text"
            maxLength={40}
            value={editQty}
            onChange={(e) => setEditQty(e.target.value)}
            placeholder="Cant."
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <select
            className="select"
            value={editType}
            onChange={(e) => setEditType(e.target.value as BringItemType)}
          >
            <option value="shared">Quién trae qué</option>
            <option value="everyone">Para todos</option>
          </select>
          {editType === 'shared' && (
            <select
              className="select"
              value={editMaxClaims}
              onChange={(e) => setEditMaxClaims(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'persona' : 'personas'}
                </option>
              ))}
            </select>
          )}
        </div>

        {editType === 'shared' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 86px', gap: 8 }}>
            <input
              className="input"
              type="number"
              step="0.01"
              min="0"
              value={editEstAmount}
              onChange={(e) => setEditEstAmount(e.target.value)}
              placeholder="Costo estimado opcional"
            />
            <select
              className="select"
              value={editCurrency}
              onChange={(e) => setEditCurrency(e.target.value as ExpenseCurrency)}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}

        <input
          className="input"
          type="text"
          maxLength={140}
          value={editNote}
          onChange={(e) => setEditNote(e.target.value)}
          placeholder="Nota opcional"
        />

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={savingEdit}
            onClick={() => handleSaveEdit(item.id)}
          >
            {savingEdit ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      className={`bring-canvas ${priority ? 'is-priority' : ''}`}
      aria-label="Organización de qué llevar"
      data-tour="bring-canvas"
    >
      <div className="bring-canvas-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="section-kicker" style={{ color: 'var(--accent-brand)' }}>
              Logística del evento
            </span>
            <span className={`badge ${sharedMissingCount === 0 && sharedItemsAll.length > 0 ? 'badge-ok' : 'badge-warn'} tabular-nums`}>
              {sharedCoveredCount}/{sharedItemsAll.length} repartidos cubiertos
            </span>
            {totalEstimatedByCurrency.map(([curr, cents]) => (
              <span key={curr} className="badge tabular-nums">
                Est. total: {formatMoneyCents(cents, curr)}
              </span>
            ))}
          </div>
          <h2 style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 4 }}>
            Qué llevar al evento
          </h2>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <div className="drp-presets">
            <button
              type="button"
              className={`drp-preset-btn ${filter === 'all' ? 'is-slot-active' : ''}`}
              onClick={() => setFilter('all')}
            >
              Todo ({items.length})
            </button>
            <button
              type="button"
              className={`drp-preset-btn ${filter === 'missing' ? 'is-slot-active' : ''}`}
              onClick={() => setFilter('missing')}
            >
              Falta cubrir
            </button>
            <button
              type="button"
              className={`drp-preset-btn ${filter === 'mine' ? 'is-slot-active' : ''}`}
              onClick={() => setFilter('mine')}
            >
              Lo mío
            </button>
          </div>
          {canAdd && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setDraftSharedTitle(bringTitle);
                setDraftEveryoneTitle(bringEveryoneTitle);
                setEditingTitles((v) => !v);
              }}
            >
              ✎ Títulos
            </button>
          )}
          {onCopySummary && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onCopySummary}>
              Copiar para WhatsApp
            </button>
          )}
        </div>
      </div>

      {editingTitles && (
        <form
          onSubmit={handleSaveTitles}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 10,
            padding: 12,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-subtle)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <label className="field">
            <span className="field-label">Título columna “Para todos”</span>
            <input
              className="input"
              type="text"
              maxLength={120}
              value={draftEveryoneTitle}
              onChange={(e) => setDraftEveryoneTitle(e.target.value)}
              placeholder="Ej. Cada uno trae su toalla y vaso"
            />
          </label>
          <label className="field">
            <span className="field-label">Título columna “¿Quién trae qué?”</span>
            <input
              className="input"
              type="text"
              maxLength={120}
              value={draftSharedTitle}
              onChange={(e) => setDraftSharedTitle(e.target.value)}
              placeholder="Ej. Necesitamos estas cosas para el churrasco"
            />
          </label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingTitles}>
              {savingTitles ? 'Guardando…' : 'Guardar títulos'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setEditingTitles(false)}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="bring-two-col">
        {/* LEFT COLUMN: PARA TODOS (PERSONAL CHECKLIST — EVERYONE SEES WHO FORGOT) */}
        <div className="bring-col-card">
          <div className="bring-col-header">
            <div>
              <div className="bring-col-title">
                {bringEveryoneTitle || 'Para todos (cada uno trae lo suyo)'}
              </div>
              <div className="bring-col-sub">
                Cada persona marca solo lo suyo. Todos ven quién falta para avisarle.
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <span className="badge tabular-nums">{everyoneItemsAll.length}</span>
              {canAdd && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setActiveComposer('everyone')}
                >
                  <span className="icon-inline">
                    <IconPlus size={13} />
                    Añadir
                  </span>
                </button>
              )}
            </div>
          </div>

          {everyoneItems.length === 0 ? (
            <div className="empty-info-box">
              <div className="empty-info-title">
                {everyoneItemsAll.length === 0
                  ? 'Nada en “Para todos” todavía'
                  : 'No hay ítems en este filtro'}
              </div>
              <div className="empty-info-desc">
                {everyoneItemsAll.length === 0
                  ? 'Agrega cosas personales que cada invitado deba llevar (ej. toalla, vaso, abrigo).'
                  : 'Cambia el filtro arriba para ver el resto.'}
              </div>
              {canAdd && everyoneItemsAll.length === 0 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setActiveComposer('everyone')}
                >
                  <span className="icon-inline">
                    <IconPlus size={13} />
                    Añadir primer ítem
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="vote-chip-list">
              {everyoneItems.map((item) => {
                if (editingId === item.id) return renderEditBox(item);

                const itemChecks = checksByItem.get(item.id) ?? [];
                const checkedSet = new Set(itemChecks.map((c) => c.user_id));
                const myChecked = checkedSet.has(currentUserId);
                const missingMembers = members.filter((m) => !checkedSet.has(m.user_id));
                const allReady = members.length > 0 && missingMembers.length === 0;
                const canEditItem = isOwner || item.created_by === currentUserId;

                return (
                  <div key={item.id} className={`bring-item ${allReady ? 'is-covered' : ''}`}>
                    <button
                      type="button"
                      className="bring-check-btn"
                      disabled={busyId === item.id}
                      onClick={() => handleToggle(item)}
                    >
                      <span className={`bring-box ${myChecked ? 'is-checked' : ''}`}>
                        {myChecked ? '✓' : ''}
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <span className="bring-label" style={{ display: 'block' }}>
                          {item.label}
                          {item.quantity ? (
                            <span className="badge" style={{ marginLeft: 6, fontSize: 11 }}>
                              {item.quantity}
                            </span>
                          ) : null}
                        </span>
                        {item.note && (
                          <span className="bring-note" style={{ display: 'block' }}>
                            {item.note}
                          </span>
                        )}
                        <span className="bring-checkers">
                          <span
                            className={`badge ${allReady ? 'badge-ok' : ''} tabular-nums`}
                            style={{ fontSize: 11 }}
                          >
                            {itemChecks.length}/{members.length} listos
                          </span>
                          {itemChecks.map((c) => (
                            <span key={c.user_id} className="badge badge-ok" style={{ fontSize: 11 }}>
                              ✓ {memberNameMap.get(c.user_id) ?? 'Integrante'}
                            </span>
                          ))}
                        </span>
                        {missingMembers.length > 0 && (
                          <span className="bring-missing-strip">
                            Faltan: {missingMembers.map((m) => m.profile.display_name).join(', ')}
                          </span>
                        )}
                      </span>
                    </button>

                    {canEditItem && (
                      <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => startEdit(item)}
                          title="Editar"
                        >
                          ✎
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${confirmDeleteId === item.id ? 'btn-danger' : 'btn-ghost'}`}
                          disabled={busyId === item.id}
                          onClick={() => handleDelete(item, itemChecks.length > 0)}
                        >
                          {confirmDeleteId === item.id ? '¿Borrar?' : '✕'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: ¿QUIÉN TRAE QUÉ? (FIRST-COME SLOTS + MULTI-PERSON + EST COST + VAQUITA) */}
        <div className="bring-col-card">
          <div className="bring-col-header">
            <div>
              <div className="bring-col-title">
                {bringTitle || 'Necesitamos esto · ¿Quién trae qué?'}
              </div>
              <div className="bring-col-sub">
                El primero que pica se lo queda hasta llenar el cupo. Nadie pisa tu elección.
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <span className="badge badge-ok tabular-nums">
                {sharedCoveredCount}/{sharedItemsAll.length}
              </span>
              {canAdd && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setActiveComposer('shared')}
                >
                  <span className="icon-inline">
                    <IconPlus size={13} />
                    Añadir
                  </span>
                </button>
              )}
            </div>
          </div>

          {sharedItems.length === 0 ? (
            <div className="empty-info-box">
              <div className="empty-info-title">
                {sharedItemsAll.length === 0
                  ? 'Todavía no hay ítems por repartir'
                  : 'No hay ítems en este filtro'}
              </div>
              <div className="empty-info-desc">
                {sharedItemsAll.length === 0
                  ? 'Agrega carne, bebidas, parlante o lo que se reparta entre una o varias personas.'
                  : 'Cambia el filtro arriba para ver el resto.'}
              </div>
              {canAdd && sharedItemsAll.length === 0 && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setActiveComposer('shared')}
                >
                  <span className="icon-inline">
                    <IconPlus size={13} />
                    Añadir primer ítem
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="vote-chip-list">
              {sharedItems.map((item) => {
                if (editingId === item.id) return renderEditBox(item);

                const itemChecks = checksByItem.get(item.id) ?? [];
                const myCheck = itemChecks.find((c) => c.user_id === currentUserId) ?? null;
                const maxClaims = item.max_claims || 1;
                const isFull = itemChecks.length >= maxClaims;
                const lockedForMe = isFull && !myCheck;
                const canEditItem = isOwner || item.created_by === currentUserId;

                return (
                  <div
                    key={item.id}
                    className={`bring-item ${isFull ? 'is-locked-full' : ''}`}
                    style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                      <button
                        type="button"
                        className="bring-check-btn"
                        disabled={busyId === item.id || lockedForMe}
                        onClick={() => handleToggle(item)}
                        style={{ opacity: lockedForMe ? 0.85 : 1, cursor: lockedForMe ? 'default' : 'pointer' }}
                      >
                        <span className={`bring-box ${myCheck ? 'is-checked' : ''}`}>
                          {myCheck ? '✓' : isFull ? <IconLock size={12} /> : ''}
                        </span>
                        <span style={{ minWidth: 0 }}>
                          <span className="bring-label" style={{ display: 'block' }}>
                            {item.label}
                            {item.quantity ? (
                              <span className="badge" style={{ marginLeft: 6, fontSize: 11 }}>
                                {item.quantity}
                              </span>
                            ) : null}
                            {item.estimated_cents ? (
                              <span className="badge badge-brand tabular-nums" style={{ marginLeft: 6, fontSize: 11 }}>
                                ~{formatMoneyCents(item.estimated_cents, item.estimated_currency)}
                              </span>
                            ) : null}
                          </span>
                          {item.note && (
                            <span className="bring-note" style={{ display: 'block' }}>
                              {item.note}
                            </span>
                          )}
                          <span className="bring-checkers">
                            <span
                              className={`badge ${isFull ? 'badge-ok' : 'badge-warn'} tabular-nums`}
                              style={{ fontSize: 11 }}
                            >
                              {isFull
                                ? `Completo (${itemChecks.length}/${maxClaims})`
                                : maxClaims === 1
                                  ? 'Libre · 1 persona'
                                  : `Faltan ${maxClaims - itemChecks.length} de ${maxClaims}`}
                            </span>
                            {itemChecks.map((c) => (
                              <span
                                key={c.user_id}
                                className="badge badge-ok"
                                style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              >
                                {memberNameMap.get(c.user_id) ?? 'Integrante'}
                                {c.user_id === currentUserId ? ' (tú)' : ''}
                                {c.claim_note ? ` · ${c.claim_note}` : ''}
                                {isOwner && c.user_id !== currentUserId && (
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    title="Liberar este ítem (organizador)"
                                    style={{ cursor: 'pointer', fontWeight: 700, marginLeft: 2 }}
                                    onClick={(ev) => {
                                      ev.stopPropagation();
                                      void handleReleaseClaim(item.id, c.user_id);
                                    }}
                                    onKeyDown={(ev) => {
                                      if (ev.key === 'Enter') {
                                        ev.stopPropagation();
                                        void handleReleaseClaim(item.id, c.user_id);
                                      }
                                    }}
                                  >
                                    ×
                                  </span>
                                )}
                              </span>
                            ))}
                          </span>
                        </span>
                      </button>

                      {canEditItem && (
                        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => startEdit(item)}
                            title="Editar ítem"
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${confirmDeleteId === item.id ? 'btn-danger' : 'btn-ghost'}`}
                            disabled={busyId === item.id}
                            onClick={() => handleDelete(item, itemChecks.length > 0)}
                          >
                            {confirmDeleteId === item.id ? '¿Borrar?' : '✕'}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Quick self actions when I claimed this item */}
                    {myCheck && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingLeft: 28 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setEditingClaimItemId(
                              editingClaimItemId === item.id ? null : item.id,
                            );
                            setClaimNoteDraft(myCheck.claim_note || '');
                          }}
                        >
                          {myCheck.claim_note ? 'Editar mi nota' : '+ Mi detalle'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setVaquitaItemId(vaquitaItemId === item.id ? null : item.id);
                            setVaquitaAmount(
                              item.estimated_cents ? String(item.estimated_cents / 100) : '',
                            );
                            setVaquitaCurrency(item.estimated_currency ?? 'BOB');
                          }}
                        >
                          <span className="icon-inline">
                            <IconWallet size={13} />
                            Pasar a Vaquita
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={busyId === item.id}
                          onClick={() => handleToggle(item)}
                        >
                          Soltar
                        </button>
                      </div>
                    )}

                    {editingClaimItemId === item.id && myCheck && (
                      <div className="composer-inline-box" style={{ marginLeft: 28 }}>
                        <span className="composer-kicker">Tu nota sobre este ítem</span>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            className="input"
                            type="text"
                            maxLength={120}
                            value={claimNoteDraft}
                            onChange={(e) => setClaimNoteDraft(e.target.value)}
                            placeholder="Ej. Traigo 2 kg de costilla"
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleSaveClaimNote(item.id)}
                          >
                            Guardar
                          </button>
                        </div>
                      </div>
                    )}

                    {vaquitaItemId === item.id && myCheck && (
                      <div className="composer-inline-box" style={{ marginLeft: 28 }}>
                        <span className="composer-kicker">Registrar en la Vaquita</span>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          <input
                            className="input"
                            style={{ flex: 1, minWidth: 110 }}
                            type="number"
                          step="0.01"
                          min="0.01"
                          value={vaquitaAmount}
                          onChange={(e) => setVaquitaAmount(e.target.value)}
                          placeholder="Cuánto gastaste"
                        />
                        <select
                          className="select"
                          style={{ width: 84 }}
                          value={vaquitaCurrency}
                          onChange={(e) => setVaquitaCurrency(e.target.value as ExpenseCurrency)}
                        >
                          {CURRENCIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={sendingVaquita}
                          onClick={() => handleSendToVaquita(item)}
                        >
                          {sendingVaquita ? '…' : 'Registrar'}
                        </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ─── DEDICATED SLATE-GRAY CREATION MODALS FOR QUÉ LLEVAR ─── */}
      {activeComposer === 'everyone' && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Añadir a Para todos"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveComposer(null);
          }}
        >
          <form className="composer-sheet" onSubmit={handleAddEveryone}>
            <div className="composer-header">
              <div>
                <span className="composer-kicker">
                  <IconPlus size={12} /> Columna izquierda · Para todos
                </span>
                <h3 className="composer-title">Añadir a “{bringEveryoneTitle || 'Para todos'}”</h3>
                <p className="composer-desc">
                  Cosas que cada invitado debe traer por su cuenta. Cada uno marcará solo su propio check.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => setActiveComposer(null)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
            <div className="composer-body">
              <label className="field">
                <span className="field-label">
                  ¿Qué debe traer cada persona?{' '}
                  <span className="field-hint">(puedes separar varios con comas)</span>
                </span>
                <input
                  className="input"
                  type="text"
                  required
                  autoFocus
                  maxLength={240}
                  value={evInput}
                  onChange={(e) => setEvInput(e.target.value)}
                  placeholder="Ej. Toalla, Vaso, Abrigo"
                />
              </label>
              <label className="field">
                <span className="field-label">
                  Cantidad sugerida <span className="field-hint">(opcional, si agregas 1 ítem)</span>
                </span>
                <input
                  className="input"
                  type="text"
                  maxLength={40}
                  value={evQty}
                  onChange={(e) => setEvQty(e.target.value)}
                  placeholder="Ej. 1 por persona"
                />
              </label>
            </div>
            <div className="composer-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setActiveComposer(null)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={addingEv || !evInput.trim()}
              >
                {addingEv ? 'Agregando…' : 'Guardar en “Para todos”'}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeComposer === 'shared' && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Añadir a Quién trae qué"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveComposer(null);
          }}
        >
          <form className="composer-sheet" onSubmit={handleAddShared}>
            <div className="composer-header">
              <div>
                <span className="composer-kicker">
                  <IconPlus size={12} /> Columna derecha · Repartido
                </span>
                <h3 className="composer-title">
                  Añadir a “{bringTitle || '¿Quién trae qué?'}”
                </h3>
                <p className="composer-desc">
                  Ítems que se reparten en el grupo. Quien los toma primero bloquea su cupo para evitar duplicados.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => setActiveComposer(null)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
            <div className="composer-body">
              <label className="field">
                <span className="field-label">
                  ¿Qué se necesita llevar?{' '}
                  <span className="field-hint">(puedes separar varios con comas)</span>
                </span>
                <input
                  className="input"
                  type="text"
                  required
                  autoFocus
                  maxLength={240}
                  value={shInput}
                  onChange={(e) => setShInput(e.target.value)}
                  placeholder="Ej. Carne, Chorizo, Soda, Hielo, Parrilla"
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label className="field">
                  <span className="field-label">
                    Cantidad <span className="field-hint">(opcional)</span>
                  </span>
                  <input
                    className="input"
                    type="text"
                    maxLength={40}
                    value={shQty}
                    onChange={(e) => setShQty(e.target.value)}
                    placeholder="Ej. 3 kg / 2 packs"
                  />
                </label>

                <label className="field">
                  <span className="field-label">¿Cuántas personas lo cubren?</span>
                  <select
                    className="select"
                    value={shMaxClaims}
                    onChange={(e) => setShMaxClaims(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'persona' : 'personas'}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="field">
                <span className="field-label">
                  Costo estimado <span className="field-hint">(opcional, ayuda a planear la vaquita)</span>
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 96px', gap: 8 }}>
                  <input
                    className="input"
                    type="number"
                    step="0.01"
                    min="0"
                    value={shEstAmount}
                    onChange={(e) => setShEstAmount(e.target.value)}
                    placeholder="Ej. 120"
                  />
                  <select
                    className="select"
                    value={shCurrency}
                    onChange={(e) => setShCurrency(e.target.value as ExpenseCurrency)}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="composer-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setActiveComposer(null)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={addingSh || !shInput.trim()}
              >
                {addingSh ? 'Agregando…' : 'Guardar en “¿Quién trae qué?”'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
