import { useState } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { addDaysISO, todayISODate, WEEKDAY_LABELS } from '../lib/calendar';
import { IconCompass, IconFlame, IconGift, IconLock, IconSport } from './Icons';
import { createJunte } from '../lib/api';
import { formatMoneyCents } from '../lib/expenses';
import { friendlyErrorMessage } from '../lib/security';
import type {
  BringItemDraft,
  BringItemType,
  ExpenseCurrency,
  Fechaya,
  QuorumMode,
  TimeMode,
} from '../types';
import { ClockTimePicker } from './ClockTimePicker';
import { knownTimeZones, lookupPlaceZone } from '../lib/placeZone';
import { isValidTime } from '../lib/timeZone';
import { DateRangePicker } from './DateRangePicker';

interface CreateJunteModalProps {
  onClose: () => void;
  onCreated: (junte: Fechaya) => void;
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
    label: 'Churrasco',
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
    label: 'Fútbol / Deporte',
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
    label: 'Cumple / Cena',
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
    label: 'Escapada',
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
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [placeLabel, setPlaceLabel] = useState('');
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeZone, setPlaceZone] = useState('');
  const [zoneBusy, setZoneBusy] = useState(false);
  const [zoneNotice, setZoneNotice] = useState<string | null>(null);
  const [locationHint, setLocationHint] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [locationUrl, setLocationUrl] = useState('');

  const [hasFixedDate, setHasFixedDate] = useState(false);
  const [fixedDate, setFixedDate] = useState(today);

  const [bringTitle, setBringTitle] = useState('');
  const [bringEveryoneTitle, setBringEveryoneTitle] = useState('');
  const [bringItems, setBringItems] = useState<BringItemDraft[]>([]);
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemQty, setNewItemQty] = useState('');
  const [newItemType, setNewItemType] = useState<BringItemType>('shared');
  const [newItemMaxClaims, setNewItemMaxClaims] = useState(1);
  const [newItemEst, setNewItemEst] = useState('');
  const [newItemCurrency, setNewItemCurrency] = useState<ExpenseCurrency>('BOB');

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

  function handleAddBringItem(labelValue?: string, typeOverride?: BringItemType) {
    const raw = (labelValue ?? newItemLabel).trim();
    if (!raw) return;
    const itemType = typeOverride ?? newItemType;
    const parts = raw
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const estNum = newItemEst.trim() ? Number(newItemEst.replace(',', '.')) : NaN;
    const estCents =
      parts.length === 1 && Number.isFinite(estNum) && estNum > 0
        ? Math.round(estNum * 100)
        : null;

    setBringItems((prev) => {
      const next = [...prev];
      for (const label of parts) {
        if (next.length >= 60) break;
        if (next.some((i) => i.label.toLowerCase() === label.toLowerCase())) continue;
        next.push({
          label,
          note: '',
          quantity: parts.length === 1 ? newItemQty.trim() : '',
          item_type: itemType,
          max_claims: itemType === 'everyone' ? 50 : newItemMaxClaims,
          estimated_cents: itemType === 'shared' ? estCents : null,
          estimated_currency: newItemCurrency,
        });
      }
      return next;
    });

    if (!labelValue) {
      setNewItemLabel('');
      setNewItemQty('');
      setNewItemEst('');
      setNewItemMaxClaims(1);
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

    if (locationUrl.trim() && !/^https:\/\//i.test(locationUrl.trim())) {
      setTab('plan');
      setError('El enlace de ubicación debe comenzar con https://');
      return;
    }

    setBusy(true);
    try {
      const created = await createJunte({
        title: title.trim(),
        description: description.trim(),
        time_hint: (timeHint.trim() || startsAt).slice(0, 80),
        location_hint: locationHint.trim(),
        location_address: locationAddress.trim(),
        location_url: locationUrl.trim(),
        date_range_start: hasFixedDate ? fixedDate : dateStart,
        date_range_end: hasFixedDate ? fixedDate : dateEnd,
        allowed_weekdays: allowedWeekdays,
        red_on_any_unavailable: redOnAnyUnavailable,
        require_reason_on_unavailable: requireReason,
        allow_double_click_reason: allowDoubleClickReason,
        bring_items: bringItems,
        time_mode: timeMode,
        quorum_mode: quorumMode,
        quorum_value: quorumMode === 'strict' ? 1 : quorumValue,
        voting_deadline: votingDeadline ? new Date(votingDeadline).toISOString() : null,
        confirmed_date: hasFixedDate ? fixedDate : null,
        confirmed_time: hasFixedDate ? (timeHint.trim() || startsAt) : null,
        starts_at: isValidTime(startsAt) ? startsAt : null,
        ends_at: isValidTime(endsAt) ? endsAt : null,
        place_timezone: placeZone.trim() || null,
        place_label: placeLabel.trim() || null,
        bring_title: bringTitle.trim(),
        bring_everyone_title: bringEveryoneTitle.trim(),
      });
      onCreated(created);
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleLookupZone() {
    setZoneNotice(null);
    setZoneBusy(true);
    try {
      const result = await lookupPlaceZone(placeQuery);
      if (!result) {
        setZoneNotice('No encontramos esa ciudad. Puedes escribir la zona a mano.');
        return;
      }
      setPlaceZone(result.timezone);
      setPlaceLabel(result.label);
      setZoneNotice(`Zona encontrada: ${result.timezone}. Puedes corregirla.`);
    } catch {
      setZoneNotice('No se pudo consultar la ciudad. El junte se puede crear sin zona.');
    } finally {
      setZoneBusy(false);
    }
  }

  const sheetRef = useAccessibleModal<HTMLFormElement>(true, onClose);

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
        aria-labelledby="create-junte-title"
        tabIndex={-1}
        className="modal-sheet"
        onSubmit={handleSubmit}
      >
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
                      <span className="icon-inline">
                        {tpl.id === 'churrasco' && <IconFlame size={13} />}
                        {tpl.id === 'futbol' && <IconSport size={13} />}
                        {tpl.id === 'cena' && <IconGift size={13} />}
                        {tpl.id === 'escapada' && <IconCompass size={13} />}
                        {tpl.label}
                      </span>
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

              <div className="switch-row">
                <div>
                  <div className="switch-title">Ya tenemos fecha definida</div>
                  <div className="switch-desc">
                    Actívalo si ya saben el día exacto y quieren ir directo a Qué llevar, RSVP y dirección.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hasFixedDate}
                  className="switch"
                  onClick={() => setHasFixedDate((v) => !v)}
                >
                  <span className="switch-thumb" />
                </button>
              </div>

              {hasFixedDate && (
                <label className="field">
                  <span className="field-label">Fecha confirmada</span>
                  <input
                    className="input"
                    type="date"
                    required
                    value={fixedDate}
                    min={today}
                    onChange={(e) => setFixedDate(e.target.value)}
                  />
                </label>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                <div className="field">
                  <span className="field-label">
                    Inicio <span className="field-hint">(opcional)</span>
                  </span>
                  <ClockTimePicker
                    value={startsAt || timeHint}
                    onChange={(value) => {
                      setStartsAt(value);
                      setTimeHint(value);
                    }}
                    placeholder="Ej. 19:30"
                  />
                </div>

                <div className="field">
                  <span className="field-label">
                    Fin <span className="field-hint">(opcional)</span>
                  </span>
                  <ClockTimePicker
                    value={endsAt}
                    onChange={setEndsAt}
                    placeholder="Ej. 23:00"
                  />
                  <span className="field-hint">
                    Si el fin es antes del inicio, el evento termina al día siguiente.
                  </span>
                </div>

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
                    placeholder="Ej. Casa de Carlos o Quinta Norte"
                  />
                </label>
              </div>

              <div
                style={{
                  display: 'grid',
                  gap: 10,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="field">
                  <span className="field-label">Ciudad del junte (para la zona horaria)</span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      className="input"
                      type="text"
                      maxLength={80}
                      style={{ flex: 1, minWidth: 180 }}
                      value={placeQuery}
                      onChange={(e) => setPlaceQuery(e.target.value)}
                      placeholder="Ej. Santa Cruz de la Sierra"
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={zoneBusy || placeQuery.trim().length < 2}
                      onClick={handleLookupZone}
                    >
                      {zoneBusy ? 'Buscando…' : 'Buscar zona'}
                    </button>
                  </div>
                  <span className="field-hint">
                    Al buscar se envía el nombre de la ciudad a Open-Meteo para obtener la zona. Si no
                    la buscas, el junte se crea sin equivalencias de hora.
                  </span>
                </div>

                <label className="field">
                  <span className="field-label">
                    Zona horaria (IANA) <span className="field-hint">(opcional)</span>
                  </span>
                  <input
                    className="input"
                    type="text"
                    list="junte-timezone-options"
                    maxLength={64}
                    value={placeZone}
                    onChange={(e) => setPlaceZone(e.target.value)}
                    placeholder="Ej. America/La_Paz"
                  />
                  <datalist id="junte-timezone-options">
                    {knownTimeZones().map((zone) => (
                      <option key={zone} value={zone} />
                    ))}
                  </datalist>
                  {placeLabel && <span className="field-hint">Lugar: {placeLabel}</span>}
                  {zoneNotice && <span className="field-hint">{zoneNotice}</span>}
                </label>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  <IconLock size={15} style={{ marginTop: 2 }} />
                  <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                    <strong style={{ color: 'var(--ink-primary)' }}>
                      Ubicación privada y segura:
                    </strong>{' '}
                    La calle, el número de casa y el enlace de mapa{' '}
                    <strong>solo los verán las personas que invites al junte</strong>. Así ahorras
                    tiempo y nadie tiene que estar llamándote para preguntar cómo llegar.
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                  <label className="field">
                    <span className="field-label">
                      Calle, # de casa y referencia <span className="field-hint">(opcional)</span>
                    </span>
                    <input
                      className="input"
                      type="text"
                      maxLength={240}
                      value={locationAddress}
                      onChange={(e) => setLocationAddress(e.target.value)}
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
                </div>
              </div>
            </>
          )}

          {tab === 'bring' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                <label className="field">
                  <span className="field-label">Título “Para todos” (opcional)</span>
                  <input
                    className="input"
                    type="text"
                    maxLength={120}
                    value={bringEveryoneTitle}
                    onChange={(e) => setBringEveryoneTitle(e.target.value)}
                    placeholder="Ej. Cada uno trae su toalla y vaso"
                  />
                </label>
                <label className="field">
                  <span className="field-label">Título “¿Quién trae qué?” (opcional)</span>
                  <input
                    className="input"
                    type="text"
                    maxLength={120}
                    value={bringTitle}
                    onChange={(e) => setBringTitle(e.target.value)}
                    placeholder="Ej. Necesitamos estas cosas para el churrasco"
                  />
                </label>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {QUICK_BRING_SUGGESTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="drp-preset-btn"
                    onClick={() => handleAddBringItem(item, 'shared')}
                  >
                    + {item}
                  </button>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8 }}>
                <input
                  className="input"
                  type="text"
                  maxLength={240}
                  value={newItemLabel}
                  onChange={(e) => setNewItemLabel(e.target.value)}
                  placeholder="Ej. Chorizo, Carne, Soda, Casa, Parrilla (comas)"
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
                  maxLength={40}
                  value={newItemQty}
                  onChange={(e) => setNewItemQty(e.target.value)}
                  placeholder="Cant."
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
                <select
                  className="select"
                  value={newItemType}
                  onChange={(e) => setNewItemType(e.target.value as BringItemType)}
                >
                  <option value="shared">Quién trae qué</option>
                  <option value="everyone">Para todos</option>
                </select>
                {newItemType === 'shared' && (
                  <>
                    <select
                      className="select"
                      value={newItemMaxClaims}
                      onChange={(e) => setNewItemMaxClaims(Number(e.target.value))}
                    >
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'persona' : 'personas'}
                        </option>
                      ))}
                    </select>
                    <input
                      className="input"
                      type="number"
                      step="0.01"
                      min="0"
                      value={newItemEst}
                      onChange={(e) => setNewItemEst(e.target.value)}
                      placeholder="Est. Bs (opc.)"
                    />
                    <select
                      className="select"
                      value={newItemCurrency}
                      onChange={(e) => setNewItemCurrency(e.target.value as ExpenseCurrency)}
                    >
                      {(['BOB', 'USD', 'ARS', 'CLP', 'PEN', 'MXN', 'EUR'] as ExpenseCurrency[]).map(
                        (c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ),
                      )}
                    </select>
                  </>
                )}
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
                        <div className="vote-row-name">
                          {item.label}
                          {item.quantity ? ` (${item.quantity})` : ''}
                        </div>
                        <div className="vote-row-reason">
                          {item.item_type === 'everyone'
                            ? 'Para todos'
                            : `Quién trae qué · ${item.max_claims ?? 1} ${(item.max_claims ?? 1) === 1 ? 'persona' : 'personas'}`}
                          {item.estimated_cents
                            ? ` · ~${formatMoneyCents(item.estimated_cents, item.estimated_currency ?? 'BOB')}`
                            : ''}
                        </div>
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
