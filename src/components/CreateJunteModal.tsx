import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Plus, Trash2, X } from 'lucide-react';
import {
  addDaysISO,
  CALENDAR_PRESETS,
  detectPresetFromWeekdays,
  getTodayISO,
  WEEKDAY_LABELS_SHORT,
  WEEKDAY_ORDER_MONDAY_FIRST,
} from '../lib/calendar';
import type { CreateJunteInput } from '../lib/api';
import type { BringItemDraft } from '../types';

interface CreateJunteModalProps {
  onClose: () => void;
  onCreate: (input: CreateJunteInput) => Promise<void>;
}

type ModalTab = 'plan' | 'bring' | 'calendar';

const BRING_SUGGESTIONS = [
  'Bebidas',
  'Hielo',
  'Snacks / picada',
  'Vasos',
  'Carbón',
  'Abrigo',
  'Parlante',
  'Juegos de mesa',
];

export function CreateJunteModal({ onClose, onCreate }: CreateJunteModalProps) {
  const today = getTodayISO();
  const [activeTab, setActiveTab] = useState<ModalTab>('plan');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [timeHint, setTimeHint] = useState('');
  const [locationHint, setLocationHint] = useState('');

  const [bringItems, setBringItems] = useState<BringItemDraft[]>([]);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftNote, setDraftNote] = useState('');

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
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== dow);
      }
      return [...prev, dow].sort((a, b) => a - b);
    });
  };

  const addDraftItem = () => {
    const clean = draftLabel.trim();
    if (!clean) return;
    if (bringItems.length >= 60) {
      setError('Puedes agregar hasta 60 cosas recomendadas.');
      return;
    }
    setBringItems((prev) => [...prev, { label: clean, note: draftNote.trim() }]);
    setDraftLabel('');
    setDraftNote('');
    setError(null);
  };

  const toggleSuggestion = (suggestion: string) => {
    const idx = bringItems.findIndex(
      (i) => i.label.toLowerCase() === suggestion.toLowerCase(),
    );
    if (idx !== -1) {
      setBringItems((prev) => prev.filter((_, i) => i !== idx));
    } else if (bringItems.length < 60) {
      setBringItems((prev) => [...prev, { label: suggestion, note: '' }]);
    }
  };

  const removeDraftItem = (idx: number) => {
    setBringItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 2) {
      setActiveTab('plan');
      setError('Escribe un nombre o asunto para el junte (mínimo 2 caracteres).');
      return;
    }
    if (dateEnd < dateStart) {
      setActiveTab('calendar');
      setError('La fecha final debe ser igual o posterior a la fecha inicial.');
      return;
    }
    if (allowedWeekdays.length === 0) {
      setActiveTab('calendar');
      setError('Habilita al menos un día de la semana.');
      return;
    }

    // Include any item left typed in the input so the user doesn't lose it
    const finalBring = draftLabel.trim()
      ? [...bringItems, { label: draftLabel.trim(), note: draftNote.trim() }]
      : bringItems;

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
        bring_items: finalBring,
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

        <div className="modal-tabs" role="tablist" aria-label="Secciones del junte">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'plan'}
            className={`modal-tab ${activeTab === 'plan' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('plan')}
          >
            1. Plan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bring'}
            className={`modal-tab ${activeTab === 'bring' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('bring')}
          >
            2. Qué llevar
            {bringItems.length > 0 && <span className="modal-tab-count">{bringItems.length}</span>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calendar'}
            className={`modal-tab ${activeTab === 'calendar' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('calendar')}
          >
            3. Fechas y reglas
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'contents' }}>
          <div className="modal-body">
            {error && (
              <div className="alert-bar" role="alert">
                <span>{error}</span>
              </div>
            )}

            {activeTab === 'plan' && (
              <>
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
                    rows={3}
                    placeholder="Cuenta el plan, presupuesto aproximado o cualquier detalle para tus amigos."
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
              </>
            )}

            {activeTab === 'bring' && (
              <>
                <div>
                  <div className="eyebrow">Lista recomendada por ti</div>
                  <p style={{ marginTop: 4, fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.45 }}>
                    Anota cosas que tienes o recomiendas traer. Tus amigos las verán como checklist
                    para ir tildando con check. También podrás editarla después.
                  </p>
                </div>

                <div className="bring-draft-composer">
                  <div className="bring-add-row">
                    <input
                      type="text"
                      className="input bring-input-sm"
                      maxLength={120}
                      placeholder="Ej. Hielo, carne, abrigo, repelente..."
                      value={draftLabel}
                      onChange={(e) => setDraftLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addDraftItem();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={addDraftItem}
                      disabled={!draftLabel.trim()}
                    >
                      <Plus size={14} />
                      Agregar
                    </button>
                  </div>
                  <input
                    type="text"
                    className="input bring-input-xs"
                    maxLength={180}
                    placeholder="Detalle opcional (ej. 2 bolsas, uno cada uno, opcional...)"
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addDraftItem();
                      }
                    }}
                  />
                </div>

                <div>
                  <div className="eyebrow" style={{ marginBottom: 6 }}>
                    Sugerencias rápidas (1 toque)
                  </div>
                  <div className="quick-chips">
                    {BRING_SUGGESTIONS.map((s) => {
                      const active = bringItems.some(
                        (i) => i.label.toLowerCase() === s.toLowerCase(),
                      );
                      return (
                        <button
                          key={s}
                          type="button"
                          className={`quick-chip ${active ? 'is-selected' : ''}`}
                          onClick={() => toggleSuggestion(s)}
                        >
                          {active ? <Check size={11} /> : '+'} {s}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {bringItems.length > 0 && (
                  <ul className="bring-draft-list" aria-label="Cosas agregadas">
                    {bringItems.map((item, idx) => (
                      <li key={`${item.label}-${idx}`} className="bring-draft-item">
                        <div>
                          <strong>{item.label}</strong>
                          {item.note && <span>{item.note}</span>}
                        </div>
                        <button
                          type="button"
                          className="bring-mini-btn is-danger"
                          onClick={() => removeDraftItem(idx)}
                          aria-label={`Quitar ${item.label}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {activeTab === 'calendar' && (
              <>
                <div>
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
                        Permite dar doble clic en un día para explicar el por qué (ej. graduación o viaje).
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
              </>
            )}
          </div>

          <div className="modal-foot modal-foot-split">
            <div>
              {activeTab === 'plan' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setActiveTab('bring')}
                >
                  Añadir qué llevar
                  <ArrowRight size={14} />
                </button>
              )}
              {activeTab === 'bring' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setActiveTab('calendar')}
                >
                  Fechas y reglas
                  <ArrowRight size={14} />
                </button>
              )}
              {activeTab === 'calendar' && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setActiveTab('bring')}
                >
                  Ver qué llevar ({bringItems.length})
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={submitting}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                {submitting ? 'Publicando...' : 'Publicar junte'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
