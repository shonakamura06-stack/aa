import { useState } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { deleteJunteMoment, upsertJunteMoment } from '../lib/api';
import { isValidTime, normalizeTime } from '../lib/timeZone';
import { friendlyErrorMessage } from '../lib/security';
import type { JunteMember, JunteMoment } from '../types';
import { ClockTimePicker } from './ClockTimePicker';

interface MomentsCardProps {
  junteId: string;
  moments: JunteMoment[];
  members: JunteMember[];
  currentUserId: string;
  isOwner: boolean;
  placeLabel?: string | null;
  onChanged: () => void;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}

interface Draft {
  id: string | null;
  title: string;
  time: string;
  note: string;
}

const EMPTY: Draft = { id: null, title: '', time: '', note: '' };

function timeLabel(value: string): string {
  return normalizeTime(value) ?? String(value).slice(0, 5);
}

export function MomentsCard({
  junteId,
  moments,
  members,
  currentUserId,
  isOwner,
  placeLabel,
  onChanged,
  onToast,
}: MomentsCardProps) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameOf = (userId: string) =>
    members.find((member) => member.user_id === userId)?.profile.display_name ?? 'Alguien';

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setError(null);
    if (draft.title.trim().length < 1) {
      setError('Escribe un título para el momento.');
      return;
    }
    if (!isValidTime(draft.time)) {
      setError('Elige una hora válida (HH:MM).');
      return;
    }
    setBusy(true);
    try {
      await upsertJunteMoment({
        junteId,
        momentId: draft.id,
        title: draft.title.trim(),
        atTime: draft.time,
        note: draft.note.trim(),
      });
      setDraft(null);
      onChanged();
      onToast(draft.id ? 'Momento actualizado' : 'Momento agregado', 'ok');
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(moment: JunteMoment) {
    setBusy(true);
    try {
      await deleteJunteMoment(junteId, moment.id);
      onChanged();
      onToast('Momento borrado', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setBusy(false);
    }
  }

  const formRef = useAccessibleModal<HTMLFormElement>(Boolean(draft), () => setDraft(null));

  return (
    <section className="inspector-section" aria-labelledby="moments-title">
      <div className="ws-section-head">
        <div>
          <p className="section-kicker">Itinerario del día</p>
          <h2 id="moments-title" className="section-title">
            Momentos <span className="field-hint">(no son franjas de voto)</span>
          </h2>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setError(null);
            setDraft(EMPTY);
          }}
        >
          + Agregar momento
        </button>
      </div>

      {moments.length === 0 ? (
        <p className="field-hint">
          Sin momentos todavía. Sirven para lo que pasa dentro del evento: “Torta 21:30”, “Foto
          grupal 22:00”. Cada persona del junte agrega los suyos y el organizador puede editar
          todos.
        </p>
      ) : (
        <ul className="moments-list">
          {moments.map((moment) => {
            const canEdit = isOwner || moment.created_by === currentUserId;
            return (
              <li key={moment.id} className="moments-row">
                <span className="moments-time tabular-nums">{timeLabel(moment.at_time)}</span>
                <div className="moments-body">
                  <strong>{moment.title}</strong>
                  {moment.note && <span className="moments-note">{moment.note}</span>}
                  <span className="field-hint">
                    Lo agregó {nameOf(moment.created_by)}
                    {placeLabel ? ` · hora de ${placeLabel}` : ''}
                  </span>
                </div>
                {canEdit && (
                  <div className="moments-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() => {
                        setError(null);
                        setDraft({
                          id: moment.id,
                          title: moment.title,
                          time: timeLabel(moment.at_time),
                          note: moment.note,
                        });
                      }}
                      aria-label={`Editar ${moment.title}`}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() => handleDelete(moment)}
                      aria-label={`Borrar ${moment.title}`}
                    >
                      Borrar
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {draft && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDraft(null);
          }}
        >
          <form
            ref={formRef}
            noValidate
            role="dialog"
            aria-modal="true"
            aria-labelledby="moment-title"
            tabIndex={-1}
            className="modal-sheet modal-sheet-sm"
            onSubmit={handleSave}
          >
            <div className="modal-header">
              <div>
                <p className="section-kicker">{draft.id ? 'Editar momento' : 'Nuevo momento'}</p>
                <h2 id="moment-title" className="modal-title">
                  {draft.id ? 'Cambia el momento' : '¿Qué pasa durante el junte?'}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => setDraft(null)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <label className="field">
                <span className="field-label">Título</span>
                <input
                  className="input"
                  type="text"
                  maxLength={80}
                  required
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="Ej. Torta de cumpleaños"
                />
              </label>

              <div className="field">
                <span className="field-label">Hora</span>
                <ClockTimePicker
                  value={draft.time}
                  onChange={(value) => setDraft({ ...draft, time: value })}
                  placeholder="Ej. 21:30"
                />
                <span className="field-hint">
                  {placeLabel ? `Hora de ${placeLabel}.` : 'Hora del lugar del junte.'}
                </span>
              </div>

              <label className="field">
                <span className="field-label">
                  Nota <span className="field-hint">(opcional)</span>
                </span>
                <textarea
                  className="textarea"
                  maxLength={200}
                  value={draft.note}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                  placeholder="Ej. La trae Ana"
                />
              </label>

              {error && (
                <div className="alert alert-danger" role="alert">
                  {error}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {busy ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Agregar momento'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
