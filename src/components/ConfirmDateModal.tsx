import { useState } from 'react';
import { formatLongDate } from '../lib/calendar';
import type { Junte } from '../types';

interface ConfirmDateModalProps {
  junte: Junte;
  dateISO: string;
  availableCount: number;
  maybeCount: number;
  unavailableCount: number;
  onConfirm: (confirmedTime: string, locationHint: string, confirmedNote: string) => Promise<void>;
  onClose: () => void;
}

export function ConfirmDateModal({
  junte,
  dateISO,
  availableCount,
  maybeCount,
  unavailableCount,
  onConfirm,
  onClose,
}: ConfirmDateModalProps) {
  const [time, setTime] = useState(junte.confirmed_time || junte.time_hint || '');
  const [location, setLocation] = useState(junte.location_hint || '');
  const [note, setNote] = useState(junte.confirmed_note || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onConfirm(time.trim(), location.trim(), note.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo confirmar la fecha.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-date-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="modal-sheet modal-sheet-sm" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <p className="section-kicker">Confirmar encuentro</p>
            <h2 id="confirm-date-title" className="modal-title" style={{ textTransform: 'capitalize' }}>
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
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span className="badge badge-ok">✓ {availableCount} confirmados</span>
            {maybeCount > 0 && <span className="badge badge-warn">~ {maybeCount} tal vez</span>}
            {unavailableCount > 0 && (
              <span className="badge badge-danger">✕ {unavailableCount} no pueden</span>
            )}
          </div>

          <label className="field">
            <span className="field-label">Horario final</span>
            <input
              className="input"
              type="text"
              maxLength={80}
              autoFocus
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="Ej. 20:00"
            />
          </label>

          <label className="field">
            <span className="field-label">Lugar final</span>
            <input
              className="input"
              type="text"
              maxLength={140}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ej. Cancha Norte o Dirección"
            />
          </label>

          <label className="field">
            <span className="field-label">
              Nota para el grupo <span className="field-hint">(opcional)</span>
            </span>
            <textarea
              className="textarea"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej. Llegar 15 minutos antes o traer abrigo."
            />
          </label>

          {error && <div className="alert alert-danger">{error}</div>}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {busy ? 'Confirmando…' : 'Confirmar fecha'}
          </button>
        </div>
      </form>
    </div>
  );
}
