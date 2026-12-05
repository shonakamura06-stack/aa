import { useMemo, useState } from 'react';
import { addBringItem, deleteBringItem, toggleBringCheck, updateBringItem } from '../lib/api';
import { friendlyErrorMessage } from '../lib/security';
import type { JunteBringCheck, JunteBringItem, JunteMember } from '../types';

interface BringChecklistPanelProps {
  junteId: string;
  isOwner: boolean;
  allowMemberBringItems: boolean;
  currentUserId: string;
  items: JunteBringItem[];
  checks: JunteBringCheck[];
  members: JunteMember[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}

export function BringChecklistPanel({
  junteId,
  isOwner,
  allowMemberBringItems,
  currentUserId,
  items,
  checks,
  members,
  onRefresh,
  onToast,
}: BringChecklistPanelProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newQty, setNewQty] = useState('');
  const [newNote, setNewNote] = useState('');
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canAdd = isOwner || allowMemberBringItems;

  const memberNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      map.set(m.user_id, m.profile.display_name);
    }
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

  const coveredCount = useMemo(
    () => items.filter((item) => (checksByItem.get(item.id)?.length ?? 0) > 0).length,
    [items, checksByItem],
  );

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setAdding(true);
    try {
      await addBringItem(junteId, newLabel.trim(), newNote.trim(), newQty.trim());
      setNewLabel('');
      setNewQty('');
      setNewNote('');
      await onRefresh();
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setAdding(false);
    }
  }

  async function handleToggle(itemId: string) {
    setBusyId(itemId);
    try {
      await toggleBringCheck(itemId);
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
    setEditNote(item.note);
    setConfirmDeleteId(null);
  }

  async function handleSaveEdit(itemId: string) {
    if (!editLabel.trim()) return;
    setSavingEdit(true);
    try {
      await updateBringItem(itemId, editLabel.trim(), editNote.trim(), editQty.trim());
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <strong style={{ fontSize: 15 }}>Qué llevar</strong>
          <p style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
            {canAdd
              ? 'Cualquier integrante puede proponer y marcar lo que lleva.'
              : 'Marca lo que tú te encargas de traer.'}
          </p>
        </div>
        <span className="badge badge-ok tabular-nums">
          {coveredCount}/{items.length} cubiertos
        </span>
      </div>

      {items.length === 0 ? (
        <div className="alert">
          {canAdd
            ? 'Aún no hay elementos en la lista. Agrega lo necesario abajo.'
            : 'El organizador todavía no agregó elementos a la lista.'}
        </div>
      ) : (
        <div className="vote-chip-list">
          {items.map((item) => {
            const itemChecks = checksByItem.get(item.id) ?? [];
            const myChecked = itemChecks.some((c) => c.user_id === currentUserId);
            const isCovered = itemChecks.length > 0;
            const isEditing = editingId === item.id;
            const canEditItem = isOwner || item.created_by === currentUserId;

            if (isEditing) {
              return (
                <div
                  key={item.id}
                  className="bring-item"
                  style={{ flexDirection: 'column', alignItems: 'stretch' }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8 }}>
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
                  <input
                    className="input"
                    type="text"
                    maxLength={140}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="Nota opcional"
                  />
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setEditingId(null)}
                    >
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
              <div key={item.id} className={`bring-item ${isCovered ? 'is-covered' : ''}`}>
                <button
                  type="button"
                  className="bring-check-btn"
                  disabled={busyId === item.id}
                  onClick={() => handleToggle(item.id)}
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
                    {itemChecks.length > 0 && (
                      <span className="bring-checkers">
                        {itemChecks.map((c) => (
                          <span key={c.user_id} className="badge badge-ok" style={{ fontSize: 11 }}>
                            {memberNameMap.get(c.user_id) ?? 'Miembro'}
                            {c.claim_note ? ` (${c.claim_note})` : ''}
                          </span>
                        ))}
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
                      title="Editar elemento"
                    >
                      Editar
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

      {canAdd && (
        <form
          onSubmit={handleAdd}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            paddingTop: 6,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 105px', gap: 8 }}>
            <input
              className="input"
              type="text"
              maxLength={90}
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Agregar elemento (ej. Hielo)"
            />
            <input
              className="input"
              type="text"
              maxLength={40}
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              placeholder="Cant."
            />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              type="text"
              maxLength={140}
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Nota opcional"
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={adding || !newLabel.trim()}
            >
              {adding ? '…' : 'Agregar'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
