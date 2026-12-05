import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import {
  addDaysISO,
  getTodayISO,
  WEEKDAY_LABELS_SHORT,
  WEEKDAY_ORDER_MONDAY_FIRST,
} from '../lib/calendar';
import type { UpdateJunteSettingsInput } from '../lib/api';
import type { Junte } from '../types';

interface OwnerSettingsPanelProps {
  junte: Junte;
  bringCount: number;
  onOpenBringTab: () => void;
  onSaveSettings: (input: UpdateJunteSettingsInput) => Promise<void>;
  onRotateInvite: () => Promise<void>;
  onDeleteJunte: () => Promise<void>;
}

export function OwnerSettingsPanel({
  junte,
  bringCount,
  onOpenBringTab,
  onSaveSettings,
  onRotateInvite,
  onDeleteJunte,
}: OwnerSettingsPanelProps) {
  const [title, setTitle] = useState(junte.title);
  const [description, setDescription] = useState(junte.description);
  const [timeHint, setTimeHint] = useState(junte.time_hint);
  const [locationHint, setLocationHint] = useState(junte.location_hint);
  const [dateStart, setDateStart] = useState(junte.date_range_start);
  const [dateEnd, setDateEnd] = useState(junte.date_range_end);
  const [allowedWeekdays, setAllowedWeekdays] = useState<number[]>(junte.allowed_weekdays);
  const [redOnAnyUnavailable, setRedOnAnyUnavailable] = useState(junte.red_on_any_unavailable);
  const [requireReason, setRequireReason] = useState(junte.require_reason_on_unavailable);
  const [allowDoubleClick, setAllowDoubleClick] = useState(junte.allow_double_click_reason);
  const [votingLocked, setVotingLocked] = useState(junte.voting_locked);

  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isDirty =
    title !== junte.title ||
    description !== junte.description ||
    timeHint !== junte.time_hint ||
    locationHint !== junte.location_hint ||
    dateStart !== junte.date_range_start ||
    dateEnd !== junte.date_range_end ||
    redOnAnyUnavailable !== junte.red_on_any_unavailable ||
    requireReason !== junte.require_reason_on_unavailable ||
    allowDoubleClick !== junte.allow_double_click_reason ||
    votingLocked !== junte.voting_locked ||
    allowedWeekdays.join(',') !== [...junte.allowed_weekdays].sort((a, b) => a - b).join(',');

  // Keep local form synchronized when junte changes externally, without wiping unsaved user edits
  useEffect(() => {
    if (isDirty) return;
    setTitle(junte.title);
    setDescription(junte.description);
    setTimeHint(junte.time_hint);
    setLocationHint(junte.location_hint);
    setDateStart(junte.date_range_start);
    setDateEnd(junte.date_range_end);
    setAllowedWeekdays(junte.allowed_weekdays);
    setRedOnAnyUnavailable(junte.red_on_any_unavailable);
    setRequireReason(junte.require_reason_on_unavailable);
    setAllowDoubleClick(junte.allow_double_click_reason);
    setVotingLocked(junte.voting_locked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [junte.updated_at]);

  const toggleWeekday = (dow: number) => {
    setAllowedWeekdays((prev) => {
      if (prev.includes(dow)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== dow);
      }
      return [...prev, dow].sort((a, b) => a - b);
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        title: title.trim(),
        description: description.trim(),
        time_hint: timeHint.trim(),
        location_hint: locationHint.trim(),
        date_range_start: dateStart,
        date_range_end: dateEnd,
        allowed_weekdays: allowedWeekdays,
        red_on_any_unavailable: redOnAnyUnavailable,
        require_reason_on_unavailable: requireReason,
        allow_double_click_reason: allowDoubleClick,
        voting_locked: votingLocked,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRotate = async () => {
    setRotating(true);
    try {
      await onRotateInvite();
    } finally {
      setRotating(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteJunte();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="owner-bring-shortcut">
        <div>
          <div className="eyebrow">Cosas recomendadas</div>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginTop: 2 }}>
            {bringCount === 0
              ? 'Todavía no agregaste cosas para llevar.'
              : `${bringCount} ${bringCount === 1 ? 'cosa cargada' : 'cosas cargadas'} en el checklist del grupo.`}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onOpenBringTab}
        >
          Editar lista
        </button>
      </div>

      <div>
        <div className="eyebrow">Reglas del calendario</div>

        <div className="switch-row">
          <div className="switch-copy">
            <strong>Día en rojo si alguien no puede</strong>
            <span>Si se desactiva, los días con mezcla de votos quedan en ámbar.</span>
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
            <strong>Doble clic para poner motivo</strong>
            <span>Habilita escribir por qué no se puede o avisos grupales (ej. graduación).</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={allowDoubleClick}
            className="switch-btn"
            onClick={() => setAllowDoubleClick((v) => !v)}
          />
        </div>

        <div className="switch-row">
          <div className="switch-copy">
            <strong>Exigir motivo al marcar &ldquo;No puedo&rdquo;</strong>
            <span>El servidor rechaza votos rojos sin explicación.</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={requireReason}
            className="switch-btn"
            onClick={() => setRequireReason((v) => !v)}
          />
        </div>

        <div className="switch-row">
          <div className="switch-copy">
            <strong>Cerrar votación</strong>
            <span>Congela el calendario para que nadie cambie votos tras decidir.</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={votingLocked}
            className="switch-btn"
            onClick={() => setVotingLocked((v) => !v)}
          />
        </div>
      </div>

      <div style={{ borderTop: '1px solid var(--rule)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="eyebrow">Detalles y rango</div>

        <div className="field">
          <label className="field-label" htmlFor="edit-title">
            Asunto del junte
          </label>
          <input
            id="edit-title"
            className="input"
            required
            minLength={2}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="edit-desc">
            Descripción
          </label>
          <textarea
            id="edit-desc"
            className="textarea"
            maxLength={2000}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="date-pair">
          <div className="field">
            <label className="field-label" htmlFor="edit-time">
              Horario
            </label>
            <input
              id="edit-time"
              className="input"
              maxLength={80}
              value={timeHint}
              onChange={(e) => setTimeHint(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="edit-loc">
              Lugar
            </label>
            <input
              id="edit-loc"
              className="input"
              maxLength={140}
              value={locationHint}
              onChange={(e) => setLocationHint(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <span className="field-label">Días de la semana habilitados</span>
          <div className="weekday-strip">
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

        <div className="date-pair">
          <div className="field">
            <label className="field-label" htmlFor="edit-start">
              Desde
            </label>
            <input
              id="edit-start"
              className="input font-mono"
              type="date"
              value={dateStart}
              onChange={(e) => setDateStart(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="edit-end">
              Hasta
            </label>
            <input
              id="edit-end"
              className="input font-mono"
              type="date"
              min={dateStart || getTodayISO()}
              max={addDaysISO(dateStart || getTodayISO(), 365)}
              value={dateEnd}
              onChange={(e) => setDateEnd(e.target.value)}
            />
          </div>
        </div>
      </div>

      <button type="submit" className="btn btn-primary" disabled={saving}>
        {saving ? 'Guardando ajustes...' : 'Guardar ajustes'}
      </button>

      <div style={{ borderTop: '1px solid var(--rule)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="eyebrow">Seguridad del enlace</div>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.5 }}>
          Si el enlace se compartió fuera del grupo, regenera el código. Quienes ya están adentro
          permanecen, pero el enlace anterior dejará de funcionar al instante.
        </p>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleRotate}
          disabled={rotating}
        >
          <RefreshCw size={14} />
          {rotating ? 'Regenerando...' : 'Revocar y generar nuevo enlace'}
        </button>
      </div>

      <div style={{ borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
        {!confirmDelete ? (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            style={{ width: '100%' }}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={14} />
            Eliminar este junte
          </button>
        ) : (
          <div className="alert-bar" style={{ flexDirection: 'column', gap: 10 }}>
            <span>¿Eliminar permanentemente este junte y todos sus votos?</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-block is-active btn-sm"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmDelete(false)}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
