import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { formatFullDateEs } from '../lib/calendar';
import type { VoteStatus } from '../types';

interface ReasonModalProps {
  isoDate: string;
  initialStatus: VoteStatus;
  initialReason: string;
  requireReasonOnUnavailable: boolean;
  onClose: () => void;
  onSave: (status: VoteStatus, reason: string) => Promise<void>;
}

const SUGGESTED_REASONS = [
  'Tenemos nuestra graduación',
  'Examen o entrega importante',
  'Viaje fuera de la ciudad',
  'Compromiso familiar',
  'Turno de trabajo',
];

export function ReasonModal({
  isoDate,
  initialStatus,
  initialReason,
  requireReasonOnUnavailable,
  onClose,
  onSave,
}: ReasonModalProps) {
  const [status, setStatus] = useState<VoteStatus>(initialStatus);
  const [reason, setReason] = useState(initialReason);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = reason.trim();

    if (status === 'note' && trimmed.length < 2) {
      setError('Escribe un breve aviso o motivo para el grupo.');
      return;
    }
    if (status === 'unavailable' && requireReasonOnUnavailable && trimmed.length < 2) {
      setError('El organizador configuró que debes escribir el motivo cuando no puedes ese día.');
      return;
    }

    setSaving(true);
    try {
      await onSave(status, trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el motivo.');
      setSaving(false);
    }
  };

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
      <div className="modal-sheet modal-sheet-sm">
        <div className="modal-head">
          <div>
            <div className="eyebrow">Anotación del día</div>
            <h2 id="reason-modal-title" className="modal-title">
              {formatFullDateEs(isoDate)}
            </h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'contents' }}>
          <div className="modal-body">
            {error && (
              <div className="alert-bar" role="alert">
                <span>{error}</span>
              </div>
            )}

            <div className="field">
              <span className="field-label">¿Cómo marcar este día?</span>
              <div className="reason-status-grid">
                <button
                  type="button"
                  className={`btn btn-sm btn-block ${status === 'unavailable' ? 'is-active' : ''}`}
                  onClick={() => setStatus('unavailable')}
                >
                  No puedo
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-secondary ${status === 'note' ? 'btn-primary' : ''}`}
                  onClick={() => setStatus('note')}
                >
                  Solo aviso
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-go ${status === 'available' ? 'is-active' : ''}`}
                  onClick={() => setStatus('available')}
                >
                  Puedo + nota
                </button>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="reason-text">
                Asunto o motivo para el grupo
                <span className="field-hint">{reason.length}/280</span>
              </label>
              <textarea
                id="reason-text"
                className="textarea"
                autoFocus
                maxLength={280}
                rows={3}
                placeholder="Ej. Tenemos nuestra graduación ese día, mejor pasar al sábado..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

            <div>
              <div className="eyebrow" style={{ marginBottom: 6 }}>
                Motivos frecuentes
              </div>
              <div className="quick-chips">
                {SUGGESTED_REASONS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className="quick-chip"
                    onClick={() => setReason(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar en calendario'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
