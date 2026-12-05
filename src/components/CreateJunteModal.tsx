import { useState } from 'react';
import { addDaysISO, todayISODate, WEEKDAY_LABELS } from '../lib/calendar';
import { createJunte } from '../lib/api';
import { friendlyErrorMessage } from '../lib/security';
import type { BringItemDraft, Junte, QuorumMode, TimeMode } from '../types';
import { DateRangePicker } from './DateRangePicker';

interface CreateJunteModalProps {
  onClose: () => void;
  onCreated: (junte: Junte) => void;
}

type CreateTab = 'plan' | 'bring' | 'dates';

const QUICK_BRING_SUGGESTIONS = [
  'Bebidas',
  'Hielo',
  'Carbón',
  'Ensalada',
  'Pan',
  'Postre',
  'Vasos y platos',
  'Parlante',
];

const JUNTE_TEMPLATES: {
  id: string;
  label: string;
  title: string;
  timeHint: string;
  weekdays: number[];
  bring: BringItemDraft[];
}[] = [
  {
    id: 'churrasco',
    label: '🔥 Churrasco',
    title: 'Churrasco con el grupo',
    timeHint: 'Desde las 12:30',
    weekdays: [5, 6, 0],
    bring: [
      { label: 'Carbón', note: '' },
      { label: 'Hielo', note: '' },
      { label: 'Bebidas', note: '' },
      { label: 'Ensalada', note: '' },
      { label: 'Pan y chorizos', note: '' },
    ],
  },
  {
    id: 'futbol',
    label: '⚽ Fútbol / Deporte',
    title: 'Partido de fútbol 7',
    timeHint: 'Desde las 20:00',
    weekdays: [1, 2, 3, 4, 5],
    bring: [
      { label: 'Pelota', note: '' },
      { label: 'Chalecos', note: '' },
      { label: 'Agua / Hidratación', note: '' },
    ],
  },
  {
    id: 'cena',
    label: '🎂 Cumple / Cena',
    title: 'Cena de cumpleaños',
    timeHint: 'Desde las 20:30',
    weekdays: [4, 5, 6],
    bring: [
      { label: 'Torta', note: '' },
      { label: 'Bebidas', note: '' },
      { label: 'Velitas', note: '' },
    ],
  },
  {
    id: 'escapada',
    label: '🏕️ Escapada',
    title: 'Escapada de fin de semana',
    timeHint: 'Salida por la mañana',
    weekdays: [5, 6, 0],
    bring: [
      { label: 'Conservadora + hielo', note: '' },
      { label: 'Botiquín', note: '' },
      { label: 'Parlante', note: '' },
      { label: 'Snacks para el camino', note: '' },
    ],
  },
];

export function CreateJunteModal({ onClose, onCreated }: CreateJunteModalProps) {
  const today = todayISODate();
  const [tab, setTab] = useState<CreateTab>('plan');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [timeHint, setTimeHint] = useState('');
  const [locationHint, setLocationHint] = useState('');

  const [bringItems, setBringItems] = useState<BringItemDraft[]>([]);
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemNote, setNewItemNote] = useState('');

  const [dateStart, setDateStart] = useState(today);
  const [dateEnd, setDateEnd] = useState(addDaysISO(today, 30));
  const [allowedWeekdays, setAllowedWeekdays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [redOnAnyUnavailable, setRedOnAnyUnavailable] = useState(true);
  const [requireReason, setRequireReason] = useState(false);
  const [allowDoubleClickReason, setAllowDoubleClickReason] = useState(true);
  const [timeMode, setTimeMode] = useState<TimeMode>('full_day');
  const [quorumMode, setQuorumMode] = useState<QuorumMode>('strict');
  const [quorumValue, setQuorumValue] = useState(60);
  const [votingDeadline, setVotingDeadline] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleWeekday(day: number) {
    setAllowedWeekdays((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  }

  function handleAddBringItem(labelValue?: string, noteValue?: string) {
    const label = (labelValue ?? newItemLabel).trim();
    const note = (noteValue ?? newItemNote).trim();
    if (!label) return;
    if (bringItems.length >= 60) {
      setError('Máximo 60 elementos en la lista de qué llevar.');
      return;
    }
    if (bringItems.some((item) => item.label.toLowerCase() === label.toLowerCase())) {
      return;
    }
    setBringItems((prev) => [...prev, { label, note }]);
    if (!labelValue) {
      setNewItemLabel('');
      setNewItemNote('');
    }
  }

  function removeBringItem(index: number) {
    setBringItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 2) {
      setTab('plan');
      setError('Escribe un título de al menos 2 caracteres.');
      return;
    }

    setBusy(true);
    try {
      const created = await createJunte({
        title: title.trim(),
        description: description.trim(),
        time_hint: timeHint.trim(),
        location_hint: locationHint.trim(),
        date_range_start: dateStart,
        date_range_end: dateEnd,
        allowed_weekdays: allowedWeekdays,
        red_on_any_unavailable: redOnAnyUnavailable,
        require_reason_on_unavailable: requireReason,
        allow_double_click_reason: allowDoubleClickReason,
        bring_items: bringItems,
        time_mode: timeMode,
        quorum_mode: quorumMode,
        quorum_value: quorumMode === 'strict' ? 1 : quorumValue,
        voting_deadline: votingDeadline ? new Date(votingDeadline).toISOString() : null,
      });
      onCreated(created);
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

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
      <form className="modal-sheet" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <h2 id="create-junte-title" className="modal-title">
              Nuevo junte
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
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'plan'}
              className={`auth-tab ${tab === 'plan' ? 'is-active' : ''}`}
              onClick={() => setTab('plan')}
            >
              Plan
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'bring'}
              className={`auth-tab ${tab === 'bring' ? 'is-active' : ''}`}
              onClick={() => setTab('bring')}
            >
              Qué llevar {bringItems.length > 0 ? `(${bringItems.length})` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'dates'}
              className={`auth-tab ${tab === 'dates' ? 'is-active' : ''}`}
              onClick={() => setTab('dates')}
            >
              Fechas y reglas
            </button>
          </div>

          {tab === 'plan' && (
            <>
              <div className="field">
                <span className="field-label">
                  Plantillas rápidas <span className="field-hint">(1 clic)</span>
                </span>
                <div className="drp-presets">
                  {JUNTE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      className="drp-preset-btn"
                      onClick={() => {
                        setTitle(tpl.title);
                        setTimeHint(tpl.timeHint);
                        setAllowedWeekdays(tpl.weekdays);
                        setBringItems(tpl.bring);
                      }}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="field">
                <span className="field-label">Nombre del encuentro</span>
                <input
                  className="input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={90}
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Fútbol del jueves o Cena de cumpleaños"
                />
              </label>

              <label className="field">
                <span className="field-label">
                  Detalles <span className="field-hint">(opcional)</span>
                </span>
                <textarea
                  className="textarea"
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ideas del plan, presupuesto aproximado o notas útiles"
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
                <label className="field">
                  <span className="field-label">
                    Horario tentativo <span className="field-hint">(opcional)</span>
                  </span>
                  <input
                    className="input"
                    type="text"
                    maxLength={60}
                    value={timeHint}
                    onChange={(e) => setTimeHint(e.target.value)}
                    placeholder="Ej. Desde las 19:30"
                  />
                </label>

                <label className="field">
                  <span className="field-label">
                    Lugar <span className="field-hint">(opcional)</span>
                  </span>
                  <input
                    className="input"
                    type="text"
                    maxLength={120}
                    value={locationHint}
                    onChange={(e) => setLocationHint(e.target.value)}
                    placeholder="Ej. Cancha del club o Zona Norte"
                  />
                </label>
              </div>
            </>
          )}

          {tab === 'bring' && (
            <>
              <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
                Agrega lo que el grupo necesita traer. Después cada persona marcará en vivo qué
                lleva.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {QUICK_BRING_SUGGESTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="drp-preset-btn"
                    onClick={() => handleAddBringItem(item, '')}
                  >
                    + {item}
                  </button>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8 }}>
                <input
                  className="input"
                  type="text"
                  maxLength={90}
                  value={newItemLabel}
                  onChange={(e) => setNewItemLabel(e.target.value)}
                  placeholder="Ej. Bebidas frías"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddBringItem();
                    }
                  }}
                />
                <input
                  className="input"
                  type="text"
                  maxLength={140}
                  value={newItemNote}
                  onChange={(e) => setNewItemNote(e.target.value)}
                  placeholder="Nota opcional (ej. 2 botellas)"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddBringItem();
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleAddBringItem()}
                >
                  Agregar
                </button>
              </div>

              {bringItems.length > 0 && (
                <div className="vote-chip-list">
                  {bringItems.map((item, idx) => (
                    <div key={`${item.label}-${idx}`} className="vote-row">
                      <div>
                        <div className="vote-row-name">{item.label}</div>
                        {item.note && <div className="vote-row-reason">{item.note}</div>}
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => removeBringItem(idx)}
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'dates' && (
            <>
              <div className="field">
                <span className="field-label">Rango de fechas habilitadas</span>
                <DateRangePicker
                  startDate={dateStart}
                  endDate={dateEnd}
                  onChange={(s, e) => {
                    setDateStart(s);
                    setDateEnd(e);
                  }}
                />
              </div>

              <div className="field">
                <span className="field-label">Días de la semana permitidos</span>
                <div className="weekday-chips">
                  {WEEKDAY_LABELS.map((w) => {
                    const active = allowedWeekdays.includes(w.day);
                    return (
                      <button
                        key={w.day}
                        type="button"
                        className={`weekday-chip ${active ? 'is-active' : ''}`}
                        onClick={() => toggleWeekday(w.day)}
                      >
                        {w.short}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
                <label className="field">
                  <span className="field-label">Modo de votación</span>
                  <select
                    className="select"
                    value={timeMode}
                    onChange={(e) => setTimeMode(e.target.value as TimeMode)}
                  >
                    <option value="full_day">Día completo</option>
                    <option value="slots">Por franjas (Mañana / Tarde / Noche)</option>
                  </select>
                </label>

                <label className="field">
                  <span className="field-label">Regla de quórum</span>
                  <select
                    className="select"
                    value={quorumMode}
                    onChange={(e) => {
                      const next = e.target.value as QuorumMode;
                      setQuorumMode(next);
                      if (next === 'percentage') setQuorumValue(70);
                      if (next === 'min_count') setQuorumValue(3);
                    }}
                  >
                    <option value="strict">Todos deben poder</option>
                    <option value="percentage">Porcentaje mínimo</option>
                    <option value="min_count">Cantidad mínima de personas</option>
                  </select>
                </label>
              </div>

              {quorumMode !== 'strict' && (
                <label className="field">
                  <span className="field-label">
                    {quorumMode === 'percentage'
                      ? 'Porcentaje mínimo de disponibilidad (%)'
                      : 'Mínimo de personas disponibles'}
                  </span>
                  <input
                    className="input"
                    type="number"
                    min={quorumMode === 'percentage' ? 10 : 1}
                    max={100}
                    value={quorumValue}
                    onChange={(e) => setQuorumValue(Number(e.target.value) || 1)}
                  />
                </label>
              )}

              <label className="field">
                <span className="field-label">
                  Fecha límite para votar <span className="field-hint">(opcional)</span>
                </span>
                <input
                  className="input"
                  type="datetime-local"
                  value={votingDeadline}
                  onChange={(e) => setVotingDeadline(e.target.value)}
                />
              </label>

              <div>
                <div className="switch-row">
                  <div>
                    <div className="switch-title">Marcar el día en rojo si alguien no puede</div>
                    <div className="switch-desc">
                      Útil cuando necesitas que asista todo el grupo sin excepciones.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={redOnAnyUnavailable}
                    className="switch"
                    onClick={() => setRedOnAnyUnavailable((v) => !v)}
                  >
                    <span className="switch-thumb" />
                  </button>
                </div>

                <div className="switch-row">
                  <div>
                    <div className="switch-title">Pedir motivo al marcar “No puedo”</div>
                    <div className="switch-desc">
                      Pide una explicación breve cuando alguien bloquea una fecha.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={requireReason}
                    className="switch"
                    onClick={() => setRequireReason((v) => !v)}
                  >
                    <span className="switch-thumb" />
                  </button>
                </div>

                <div className="switch-row">
                  <div>
                    <div className="switch-title">Permitir doble clic para escribir nota</div>
                    <div className="switch-desc">
                      Abre el recuadro de nota al tocar dos veces un día del calendario.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={allowDoubleClickReason}
                    className="switch"
                    onClick={() => setAllowDoubleClickReason((v) => !v)}
                  >
                    <span className="switch-thumb" />
                  </button>
                </div>
              </div>
            </>
          )}

          {error && <div className="alert alert-danger">{error}</div>}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Creando…' : 'Crear junte'}
          </button>
        </div>
      </form>
    </div>
  );
}
