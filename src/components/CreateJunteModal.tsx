import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  addDaysISO,
  CALENDAR_PRESETS,
  detectPresetFromWeekdays,
  getTodayISO,
  WEEKDAY_LABELS_SHORT,
  WEEKDAY_ORDER_MONDAY_FIRST,
} from '../lib/calendar';
import type { CreateJunteInput } from '../lib/api';

interface CreateJunteModalProps {
  onClose: () => void;
  onCreate: (input: CreateJunteInput) => Promise<void>;
}

export function CreateJunteModal({ onClose, onCreate }: CreateJunteModalProps) {
  const today = getTodayISO();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [timeHint, setTimeHint] = useState('');
  const [locationHint, setLocationHint] = useState('');
  const [dateStart, setDateStart] = useState(today);
  const [dateEnd, setDateEnd] = useState(addDaysISO(today, 45));
  const [allowedWeekdays, setAllowedWeekdays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [redOnAnyUnavailable, setRedOnAnyUnavailable] = useState(true);
  const [requireReasonOnUnavailable, setRequireReasonOnUnavailable] = useState(false);
  const [allowDoubleClickReason, setAllowDoubleClickReason] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const activePreset = detectPresetFromWeekdays(allowedWeekdays);

  const toggleWeekday = (dow: number) => {
    setAllowedWeekdays((prev) => {
      if (prev.includes(dow)) {
        if (prev.length === 1) return prev; // Keep at least 1 weekday active
        return prev.filter((d) => d !== dow);
      }
      return [...prev, dow].sort((a, b) => a - b);
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 2) {
      setError('Escribe un nombre o asunto para el junte (mínimo 2 caracteres).');
      return;
    }
    if (dateEnd < dateStart) {
      setError('La fecha final debe ser igual o posterior a la fecha inicial.');
      return;
    }
    if (allowedWeekdays.length === 0) {
      setError('Habilita al menos un día de la semana.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        title: title.trim(),
        description: description.trim(),
        time_hint: timeHint.trim(),
        location_hint: locationHint.trim(),
        date_range_start: dateStart,
        date_range_end: dateEnd,
        allowed_weekdays: allowedWeekdays,
        red_on_any_unavailable: redOnAnyUnavailable,
        require_reason_on_unavailable: requireReasonOnUnavailable,
        allow_double_click_reason: allowDoubleClickReason,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el junte.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-junte-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet">
        <div className="modal-head">
          <div>
            <div className="eyebrow">Organizar convocatoria</div>
            <h2 id="create-junte-title" className="modal-title">
              Nuevo junte
            </h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar ventana">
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
              <label className="field-label" htmlFor="junte-title">
                Nombre del junte o asunto
                <span className="field-hint">{title.length}/120</span>
              </label>
              <input
                id="junte-title"
                className="input"
                type="text"
                required
                minLength={2}
                maxLength={120}
                autoFocus
                placeholder="Ej. Churrasco en la quinta, Noche de juegos, Cena de promo..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="junte-desc">
                Descripción de qué se hará
                <span className="field-hint">Opcional · {description.length}/2000</span>
              </label>
              <textarea
                id="junte-desc"
                className="textarea"
                maxLength={2000}
                placeholder="Cuenta el plan, qué conviene llevar, presupuesto aproximado o cualquier detalle para tus amigos."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="date-pair">
              <div className="field">
                <label className="field-label" htmlFor="junte-time">
                  Horario tentativo
                </label>
                <input
                  id="junte-time"
                  className="input"
                  type="text"
                  maxLength={80}
                  placeholder="Ej. 20:00, Tarde, Por definir"
                  value={timeHint}
                  onChange={(e) => setTimeHint(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="junte-place">
                  Lugar tentativo
                </label>
                <input
                  id="junte-place"
                  className="input"
                  type="text"
                  maxLength={140}
                  placeholder="Ej. Casa de Luis, Equipetrol"
                  value={locationHint}
                  onChange={(e) => setLocationHint(e.target.value)}
                />
              </div>
            </div>

            <div style={{ paddingTop: 8, borderTop: '1px solid var(--rule)' }}>
              <div className="eyebrow" style={{ marginBottom: 10 }}>
                Días hábiles del calendario
              </div>

              <div className="preset-grid">
                {CALENDAR_PRESETS.filter((p) => p.id !== 'custom').map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`preset-btn ${activePreset === preset.id ? 'is-active' : ''}`}
                    onClick={() => setAllowedWeekdays([...preset.weekdays])}
                  >
                    <strong>{preset.label}</strong>
                    <span>{preset.description}</span>
                  </button>
                ))}
                <div
                  className={`preset-btn ${activePreset === 'custom' ? 'is-active' : ''}`}
                  style={{ cursor: 'default' }}
                >
                  <strong>Personalizado</strong>
                  <span>Activa los días abajo</span>
                </div>
              </div>

              <div style={{ marginTop: 10 }}>
                <div className="weekday-strip" role="group" aria-label="Días de la semana habilitados">
                  {WEEKDAY_ORDER_MONDAY_FIRST.map((dow) => {
                    const active = allowedWeekdays.includes(dow);
                    return (
                      <button
                        key={dow}
                        type="button"
                        aria-pressed={active}
                        className={`weekday-toggle ${active ? 'is-active' : ''}`}
                        onClick={() => toggleWeekday(dow)}
                      >
                        {WEEKDAY_LABELS_SHORT[dow]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="date-pair" style={{ marginTop: 12 }}>
                <div className="field">
                  <label className="field-label" htmlFor="range-start">
                    Desde
                  </label>
                  <input
                    id="range-start"
                    className="input font-mono"
                    type="date"
                    min={today}
                    value={dateStart}
                    onChange={(e) => {
                      setDateStart(e.target.value);
                      if (e.target.value > dateEnd) setDateEnd(addDaysISO(e.target.value, 30));
                    }}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="range-end">
                    Hasta
                  </label>
                  <input
                    id="range-end"
                    className="input font-mono"
                    type="date"
                    min={dateStart}
                    max={addDaysISO(dateStart, 365)}
                    value={dateEnd}
                    onChange={(e) => setDateEnd(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div style={{ paddingTop: 8, borderTop: '1px solid var(--rule)' }}>
              <div className="eyebrow" style={{ marginBottom: 4 }}>
                Reglas del dueño (editables luego)
              </div>

              <div className="switch-row">
                <div className="switch-copy">
                  <strong>Poner día en rojo si alguien no puede</strong>
                  <span>
                    Cuando un amigo marque &ldquo;No puedo&rdquo;, el día cambia de verde a rojo al instante.
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={redOnAnyUnavailable}
                  className="switch-btn"
                  onClick={() => setRedOnAnyUnavailable((v) => !v)}
                />
              </div>

              <div className="switch-row">
                <div className="switch-copy">
                  <strong>Doble clic para anotar el motivo</strong>
                  <span>
                    Permite dar doble clic en un día para explicar el por qué (ej. graduación, viaje o evento del grupo).
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowDoubleClickReason}
                  className="switch-btn"
                  onClick={() => setAllowDoubleClickReason((v) => !v)}
                />
              </div>

              <div className="switch-row">
                <div className="switch-copy">
                  <strong>Exigir motivo al marcar &ldquo;No puedo&rdquo;</strong>
                  <span>
                    Obliga a escribir una breve aclaración antes de bloquear un día en rojo.
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={requireReasonOnUnavailable}
                  className="switch-btn"
                  onClick={() => setRequireReasonOnUnavailable((v) => !v)}
                />
              </div>
            </div>
          </div>

          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Publicando...' : 'Publicar junte y obtener enlace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
