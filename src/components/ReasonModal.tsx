import { useState } from 'react';
import { formatLongDate } from '../lib/calendar';
import type { VoteStatus } from '../types';

interface ReasonModalProps {
  dateISO: string;
  initialStatus: VoteStatus;
  initialReason: string;
  requireReasonOnUnavailable: boolean;
  onSave: (status: VoteStatus, reason: string) => Promise<void>;
  onRemove?: () => Promise<void>;
  onClose: () => void;
}

export function ReasonModal({
  dateISO,
  initialStatus,
  initialReason,
  requireReasonOnUnavailable,
  onSave,
  onRemove,
  onClose,
}: ReasonModalProps) {
  const [status, setStatus] = useState<VoteStatus>(initialStatus);
  const [reason, setReason] = useState(initialReason);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = reason.trim();

    if (status === 'note' && !trimmed) {
      setError('Escribe una nota breve para guardarla.');
      return;
    }
    if (status === 'unavailable' && requireReasonOnUnavailable && !trimmed) {
      setError('El organizador pidió escribir un motivo cuando marcas “No puedo”.');
      return;
    }

    setBusy(true);
    try {
      await onSave(status, trimmed);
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
      role="dialog"
      aria-modal="true"
      aria-labelledby="reason-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="modal-sheet modal-sheet-sm" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <p className="section-kicker">Disponibilidad y motivo</p>
            <h2 id="reason-modal-title" className="modal-title" style={{ textTransform: 'capitalize' }}>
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

          <label className="field">
            <span className="field-label">
              {status === 'unavailable'
                ? 'Motivo'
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
                  ? 'Ej. Viaje de trabajo o turno de noche'
                  : status === 'maybe'
                    ? 'Ej. Depende de a qué hora salga de clases'
                    : 'Ej. Llego a partir de las 20:30'
              }
            />
          </label>

          {error && <div className="alert alert-danger">{error}</div>}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          {onRemove ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={busy}
              onClick={handleRemove}
            >
              Quitar mi marca
            </button>
          ) : (
            <span />
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
