import { useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { AvatarTone, JunteBringCheck, JunteBringItem } from '../types';

interface MemberInfo {
  display_name: string;
  avatar_tone: AvatarTone;
  role: 'owner' | 'member';
}

interface BringChecklistPanelProps {
  items: JunteBringItem[];
  checks: JunteBringCheck[];
  currentUserId: string;
  isOwner: boolean;
  ownerName: string;
  memberMap: Map<string, MemberInfo>;
  onToggleCheck: (itemId: string) => Promise<void>;
  onAddItem: (label: string, note: string) => Promise<void>;
  onUpdateItem: (itemId: string, label: string, note: string) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

const QUICK_SUGGESTIONS = [
  'Bebidas',
  'Hielo',
  'Snacks / picada',
  'Vasos',
  'Parlante',
  'Abrigo',
  'Repelente',
  'Juegos de mesa',
];

export function BringChecklistPanel({
  items,
  checks,
  currentUserId,
  isOwner,
  ownerName,
  memberMap,
  onToggleCheck,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
}: BringChecklistPanelProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newNote, setNewNote] = useState('');
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const checksByItem = new Map<string, string[]>();
  let myCheckedCount = 0;
  for (const c of checks) {
    const arr = checksByItem.get(c.item_id);
    if (arr) arr.push(c.user_id);
    else checksByItem.set(c.item_id, [c.user_id]);
    if (c.user_id === currentUserId) myCheckedCount += 1;
  }

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newLabel.trim();
    if (!clean || adding) return;
    setAdding(true);
    try {
      await onAddItem(clean, newNote.trim());
      setNewLabel('');
      setNewNote('');
      setShowNoteInput(false);
    } finally {
      setAdding(false);
    }
  };

  const handleQuickAdd = async (label: string) => {
    if (adding) return;
    const exists = items.some((i) => i.label.toLowerCase() === label.toLowerCase());
    if (exists) return;
    setAdding(true);
    try {
      await onAddItem(label, '');
    } finally {
      setAdding(false);
    }
  };

  const startEditing = (item: JunteBringItem) => {
    setEditingId(item.id);
    setEditLabel(item.label);
    setEditNote(item.note);
  };

  const handleSaveEdit = async (e: FormEvent, itemId: string) => {
    e.preventDefault();
    const clean = editLabel.trim();
    if (!clean || savingEdit) return;
    setSavingEdit(true);
    try {
      await onUpdateItem(itemId, clean, editNote.trim());
      setEditingId(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const progressPct = items.length > 0 ? myCheckedCount / items.length : 0;

  return (
    <div className="bring-panel">
      <div className="bring-panel-head">
        <div>
          <div className="eyebrow">Qué llevar</div>
          <p className="bring-subcopy">
            {isOwner
              ? 'Agrega o edita lo que recomiendas traer. Todos pueden ir tildando su lista.'
              : `Recomendado por ${ownerName}. Toca cada elemento para marcar lo que ya tienes o llevas.`}
          </p>
        </div>

        {items.length > 0 && (
          <span className={`stamp ${myCheckedCount === items.length ? 'stamp-go' : ''}`}>
            {myCheckedCount}/{items.length} ✓
          </span>
        )}
      </div>

      {items.length > 0 && (
        <div className="bring-progress-track" aria-hidden="true">
          <div
            className="bring-progress-fill"
            style={{ transform: `scaleX(${Math.max(0.02, progressPct)})` }}
          />
        </div>
      )}

      {isOwner && (
        <form className="bring-add-form" onSubmit={handleAdd}>
          <div className="bring-add-row">
            <input
              type="text"
              className="input bring-input-sm"
              maxLength={120}
              placeholder="Ej. Hielo, bebidas, abrigo, parlante..."
              aria-label="Nueva cosa recomendada para llevar"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={adding || newLabel.trim().length === 0}
              aria-label="Agregar a la lista"
            >
              <Plus size={15} />
              Sumar
            </button>
          </div>

          <div className="bring-add-meta">
            {!showNoteInput ? (
              <button
                type="button"
                className="bring-link-btn"
                onClick={() => setShowNoteInput(true)}
              >
                + Añadir cantidad o aclaración (opcional)
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 6, width: '100%' }}>
                <input
                  type="text"
                  className="input bring-input-xs"
                  maxLength={180}
                  placeholder="Ej. 2 bolsas, opcional, uno cada uno..."
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-icon"
                  style={{ minWidth: 32, minHeight: 32 }}
                  onClick={() => {
                    setShowNoteInput(false);
                    setNewNote('');
                  }}
                  aria-label="Ocultar aclaración"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="bring-empty">
          <p>
            {isOwner
              ? 'Aún no agregaste cosas recomendadas para llevar. Escribe arriba o elige una idea rápida:'
              : `${ownerName} todavía no cargó una lista de cosas para llevar.`}
          </p>
          {isOwner && (
            <div className="quick-chips" style={{ marginTop: 10 }}>
              {QUICK_SUGGESTIONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="quick-chip"
                  disabled={adding}
                  onClick={() => void handleQuickAdd(chip)}
                >
                  + {chip}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <ul className="bring-list" aria-label="Lista de cosas para llevar">
          {items.map((item) => {
            const checkerIds = checksByItem.get(item.id) ?? [];
            const isCheckedByMe = checkerIds.includes(currentUserId);
            const isEditing = editingId === item.id;

            const checkerNames = checkerIds
              .map((uid) =>
                uid === currentUserId
                  ? 'Tú'
                  : memberMap.get(uid)?.display_name ?? 'Amigo',
              );

            if (isEditing && isOwner) {
              return (
                <li key={item.id} className="bring-row is-editing">
                  <form
                    className="bring-edit-form"
                    onSubmit={(e) => void handleSaveEdit(e, item.id)}
                  >
                    <input
                      type="text"
                      className="input bring-input-sm"
                      autoFocus
                      required
                      maxLength={120}
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                    />
                    <input
                      type="text"
                      className="input bring-input-xs"
                      maxLength={180}
                      placeholder="Nota o cantidad (opcional)"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                    />
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditingId(null)}
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={savingEdit || !editLabel.trim()}
                      >
                        Guardar
                      </button>
                    </div>
                  </form>
                </li>
              );
            }

            return (
              <li key={item.id} className={`bring-row ${isCheckedByMe ? 'is-checked' : ''}`}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isCheckedByMe}
                  className="bring-check-trigger"
                  onClick={() => void onToggleCheck(item.id)}
                >
                  <span className={`bring-box ${isCheckedByMe ? 'is-checked' : ''}`} aria-hidden="true">
                    {isCheckedByMe && <Check size={13} strokeWidth={2.75} />}
                  </span>

                  <span className="bring-copy">
                    <span className="bring-label">{item.label}</span>
                    {item.note && <span className="bring-note">{item.note}</span>}
                    {checkerNames.length > 0 && (
                      <span className="bring-checkers">
                        Listo: {checkerNames.slice(0, 3).join(', ')}
                        {checkerNames.length > 3 ? ` +${checkerNames.length - 3}` : ''}
                      </span>
                    )}
                  </span>
                </button>

                {isOwner && (
                  <div className="bring-owner-actions">
                    {confirmDeleteId === item.id ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-block is-active btn-sm"
                          style={{ height: 26, padding: '0 8px', fontSize: '0.7rem' }}
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteItem(item.id);
                          }}
                        >
                          Quitar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ height: 26, padding: '0 6px', fontSize: '0.7rem' }}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          No
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="bring-mini-btn"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            startEditing(item);
                          }}
                          aria-label={`Editar ${item.label}`}
                          title="Editar"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="bring-mini-btn is-danger"
                          onClick={() => {
                            if (checkerIds.length > 0) {
                              setConfirmDeleteId(item.id);
                            } else {
                              void onDeleteItem(item.id);
                            }
                          }}
                          aria-label={`Quitar ${item.label}`}
                          title={
                            checkerIds.length > 0
                              ? `Quitar (ya tildado por ${checkerIds.length})`
                              : 'Quitar'
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
