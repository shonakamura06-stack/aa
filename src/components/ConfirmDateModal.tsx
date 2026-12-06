import { useState } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { formatLongDate } from '../lib/calendar';
import type { Fechaya } from '../types';
import { ClockTimePicker } from './ClockTimePicker';
import { knownTimeZones } from '../lib/placeZone';
import { isValidTime } from '../lib/timeZone';

interface ConfirmDateModalProps {
  junte: Fechaya;
  dateISO: string;
  availableCount: number;
  maybeCount: number;
  unavailableCount: number;
  onConfirm: (
    confirmedTime: string,
    locationHint: string,
    confirmedNote: string,
    locationAddress: string,
    locationUrl: string,
    schedule: {
      starts_at: string | null;
      ends_at: string | null;
      place_timezone: string | null;
      place_label: string | null;
    },
  ) => Promise<void>;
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
  const [time, setTime] = useState(
    junte.starts_at || junte.confirmed_time || junte.time_hint || '',
  );
  const [endsAt, setEndsAt] = useState(junte.ends_at || '');
  const [placeZone, setPlaceZone] = useState(junte.place_timezone || '');
  const [placeLabel] = useState(junte.place_label || '');
  const [location, setLocation] = useState(junte.location_hint || '');
  const [address, setAddress] = useState(junte.location_address || '');
  const [locationUrl, setLocationUrl] = useState(junte.location_url || '');
  const [note, setNote] = useState(junte.confirmed_note || '');
  const [confirmAnyway, setConfirmAnyway] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sheetRef = useAccessibleModal<HTMLFormElement>(true, onClose);

  const hasBlockers = unavailableCount > 0;
  const lowQuorum = availableCount < 2;
  const needsExtraConfirmation = hasBlockers || lowQuorum;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (locationUrl.trim() && !/^https:\/\//i.test(locationUrl.trim())) {
      setError('El enlace de ubicación debe comenzar con https://');
      return;
    }
    if (needsExtraConfirmation && !confirmAnyway) {
      setConfirmAnyway(true);
      return;
    }
    setBusy(true);
    try {
      await onConfirm(
        time.trim(),
        location.trim(),
        note.trim(),
        address.trim(),
        locationUrl.trim(),
        {
          starts_at: isValidTime(time) ? time.trim() : null,
          ends_at: isValidTime(endsAt) ? endsAt.trim() : null,
          place_timezone: placeZone.trim() || null,
          place_label: placeLabel.trim() || null,
        },
      );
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
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        ref={sheetRef}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-date-title"
        tabIndex={-1}
        className="modal-sheet modal-sheet-sm"
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <div>
            <p className="section-kicker">Confirmar encuentro</p>
            <h2 id="confirm-date-title" className="modal-title">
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
            <span className="badge badge-ok">
              ✓ {availableCount} {availableCount === 1 ? 'puede' : 'pueden'}
            </span>
            {maybeCount > 0 && <span className="badge badge-warn">~ {maybeCount} tal vez</span>}
            {unavailableCount > 0 && (
              <span className="badge badge-danger">
                ✕ {unavailableCount} {unavailableCount === 1 ? 'no puede' : 'no pueden'}
              </span>
            )}
          </div>

          {needsExtraConfirmation && (
            <div className="alert alert-warn" role="status">
              <strong>Revisa antes de cerrar la votación:</strong>{' '}
              {hasBlockers
                ? `${unavailableCount} ${unavailableCount === 1 ? 'persona marcó' : 'personas marcaron'} “No puedo” este día.`
                : 'Todavía hay menos de 2 personas confirmadas para esta fecha.'}{' '}
              Al confirmar se cerrará la votación para todo el grupo.
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <div className="field">
              <span className="field-label">
                Inicio <span className="field-hint">(opcional)</span>
              </span>
              <ClockTimePicker
                value={time}
                onChange={setTime}
                datePreview={formatLongDate(dateISO)}
                placeholder="Ej. 20:00"
              />
            </div>

            <div className="field">
              <span className="field-label">
                Fin <span className="field-hint">(opcional)</span>
              </span>
              <ClockTimePicker value={endsAt} onChange={setEndsAt} placeholder="Ej. 23:00" />
              <span className="field-hint">
                Si el fin es antes del inicio, termina al día siguiente.
              </span>
            </div>
          </div>

          <div className="field">
            <span className="field-label">
              Zona del lugar <span className="field-hint">(para la hora local de cada persona)</span>
            </span>
            <input
              className="input"
              type="text"
              list="confirm-timezone-options"
              maxLength={64}
              value={placeZone}
              onChange={(e) => setPlaceZone(e.target.value)}
              placeholder="Ej. America/La_Paz"
            />
            <datalist id="confirm-timezone-options">
              {knownTimeZones().map((zone) => (
                <option key={zone} value={zone} />
              ))}
            </datalist>
            <span className="field-hint">
              {placeLabel
                ? `Lugar: ${placeLabel}. Sin zona no se muestra la equivalencia.`
                : 'Sin zona no se muestra la equivalencia en la hora de cada persona.'}
            </span>
          </div>

          <label className="field">
            <span className="field-label">Lugar</span>
            <input
              className="input"
              type="text"
              maxLength={120}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ej. Casa de Carlos o Quinta Los Pinos"
            />
            {!location.trim() && (
              <span className="field-hint">
                Si lo dejas vacío, el resumen de WhatsApp saldrá sin lugar.
              </span>
            )}
          </label>

          <label className="field">
            <span className="field-label">Calle, # de casa y referencia</span>
            <input
              className="input"
              type="text"
              maxLength={240}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Ej. Av. Busch #412, portón negro, timbre 2"
            />
          </label>

          <label className="field">
            <span className="field-label">
              Enlace de ubicación (Maps / Waze) <span className="field-hint">(opcional)</span>
            </span>
            <input
              className="input"
              type="url"
              maxLength={400}
              value={locationUrl}
              onChange={(e) => setLocationUrl(e.target.value)}
              placeholder="https://maps.google.com/..."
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

          {confirmAnyway && (
            <div className="alert alert-danger" role="alert">
              ¿Seguro que deseas confirmar el <strong>{formatLongDate(dateISO)}</strong>
              {time.trim() ? ` a las ${time.trim()}` : ''}? Toca de nuevo para cerrar la votación.
            </div>
          )}

          <p className="field-hint">
            Al confirmar se cierra la votación para todo el grupo y se abre la tarjeta para
            compartir la fecha, el lugar y la lista.
          </p>

          {error && (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="submit"
            className={`btn btn-sm ${confirmAnyway ? 'btn-accent' : 'btn-primary'}`}
            disabled={busy}
          >
            {busy
              ? 'Confirmando…'
              : confirmAnyway
                ? 'Sí, confirmar de todos modos'
                : 'Confirmar fecha'}
          </button>
        </div>
      </form>
    </div>
  );
}
