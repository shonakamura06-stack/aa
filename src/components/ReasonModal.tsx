import { useState } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { formatLongDate } from '../lib/calendar';
import type { VoteStatus } from '../types';

interface ReasonModalProps {
  dateISO: string;
  initialStatus: VoteStatus;
  initialReason: string;
  initialEmoji?: string;
  requireReasonOnUnavailable: boolean;
  onSave: (status: VoteStatus, reason: string, emoji: string) => Promise<void>;
  onRemove?: () => Promise<void>;
  onClose: () => void;
}

const QUICK_EMOJIS = [
  '🎓',
  '🎂',
  '🍖',
  '⚽',
  '✈️',
  '💼',
  '📚',
  '🏥',
  '🎉',
  '🎵',
  '❤️',
  '🌧️',
  '🚗',
  '🍻',
  '🎮',
  '📌',
];

export function ReasonModal({
  dateISO,
  initialStatus,
  initialReason,
  initialEmoji = '',
  requireReasonOnUnavailable,
  onSave,
  onRemove,
  onClose,
}: ReasonModalProps) {
  const [status, setStatus] = useState<VoteStatus>(initialStatus);
  const [reason, setReason] = useState(initialReason);
  const [emoji, setEmoji] = useState(initialEmoji);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sheetRef = useAccessibleModal<HTMLFormElement>(true, onClose);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = reason.trim();
    const trimmedEmoji = emoji.trim();

    if (status === 'note' && !trimmed && !trimmedEmoji) {
      setError('Escribe una nota o elige un emoji para guardarlo.');
      return;
    }
    if (status === 'unavailable' && requireReasonOnUnavailable && !trimmed) {
      setError('El organizador pidió escribir un motivo cuando marcas “No puedo”.');
      return;
    }

    setBusy(true);
    try {
      await onSave(status, trimmed, trimmedEmoji);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    if (!onRemove) return;
    setBusy(true);
    try {
      await onRemove();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo quitar el voto.');
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        ref={sheetRef}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="reason-modal-title"
        tabIndex={-1}
        className="modal-sheet modal-sheet-sm"
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <div>
            <p className="section-kicker">Disponibilidad y asunto</p>
            <h2 id="reason-modal-title" className="modal-title">
              {formatLongDate(dateISO)}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={onClose}
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="auth-tabs" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            <button
              type="button"
              className={`auth-tab ${status === 'available' ? 'is-active' : ''}`}
              onClick={() => setStatus('available')}
            >
              ✓ Puedo
            </button>
            <button
              type="button"
              className={`auth-tab ${status === 'maybe' ? 'is-active' : ''}`}
              onClick={() => setStatus('maybe')}
            >
              ~ Tal vez
            </button>
            <button
              type="button"
              className={`auth-tab ${status === 'unavailable' ? 'is-active' : ''}`}
              onClick={() => setStatus('unavailable')}
            >
              ✕ No
            </button>
            <button
              type="button"
              className={`auth-tab ${status === 'note' ? 'is-active' : ''}`}
              onClick={() => setStatus('note')}
            >
              Nota
            </button>
          </div>

          <div className="field">
            <span className="field-label">
              Ícono / Emoji del asunto <span className="field-hint">(se verá en el calendario)</span>
            </span>
            <div className="emoji-picker-grid">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  className={`emoji-chip-btn ${emoji === em ? 'is-active' : ''}`}
                  onClick={() => setEmoji((prev) => (prev === em ? '' : em))}
                  aria-label={`Elegir emoji ${em}`}
                >
                  {em}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
              <input
                className="input"
                type="text"
                maxLength={8}
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                placeholder="O pega cualquier emoji aquí (ej. 🎓)"
                style={{ flex: 1 }}
              />
              {emoji && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEmoji('')}
                >
                  Quitar
                </button>
              )}
            </div>
          </div>

          <label className="field">
            <span className="field-label">
              {status === 'unavailable'
                ? 'Motivo / Asunto'
                : status === 'maybe'
                  ? 'De qué depende (opcional)'
                  : status === 'note'
                    ? 'Nota para el grupo'
                    : 'Comentario opcional'}
              <span className="field-hint">{reason.length}/220</span>
            </span>
            <textarea
              className="textarea"
              maxLength={220}
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                status === 'unavailable'
                  ? 'Ej. Fiesta de Graduación o viaje de trabajo'
                  : status === 'maybe'
                    ? 'Ej. Depende de a qué hora salga de clases'
                    : 'Ej. Llego a partir de las 20:30'
              }
            />
          </label>

          {(emoji || reason.trim()) && (
            <div className="emoji-preview-row">
              <span className="field-hint">Vista en la casilla:</span>
              <span className="day-event-chip is-preview">
                {emoji ? `${emoji} ` : ''}
                {reason.trim() || 'Asunto marcado'}
              </span>
            </div>
          )}

          {error && <div className="alert alert-danger">{error}</div>}
        </div>

        <div className="modal-footer">
          {onRemove && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ marginRight: 'auto', color: 'var(--danger-text)' }}
              disabled={busy}
              onClick={handleRemove}
            >
              Quitar marca
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  );
}
