import { useEffect, useState } from 'react';
import { WEEKDAY_LABELS } from '../lib/calendar';
import { deleteJunte, rotateInviteCode, updateJunteSettings } from '../lib/api';
import { friendlyErrorMessage } from '../lib/security';
import type { Fechaya, QuorumMode, TimeMode } from '../types';
import { ClockTimePicker } from './ClockTimePicker';
import { DateRangePicker } from './DateRangePicker';

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface OwnerSettingsPanelProps {
  junte: Fechaya;
  onUpdated: (junte: Fechaya) => void;
  onDeleted: () => void;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}

export function OwnerSettingsPanel({
  junte,
  onUpdated,
  onDeleted,
  onToast,
}: OwnerSettingsPanelProps) {
  const [title, setTitle] = useState(junte.title);
  const [description, setDescription] = useState(junte.description);
  const [timeHint, setTimeHint] = useState(junte.time_hint);
  const [locationHint, setLocationHint] = useState(junte.location_hint);
  const [locationAddress, setLocationAddress] = useState(junte.location_address ?? '');
  const [dateStart, setDateStart] = useState(junte.date_range_start);
  const [dateEnd, setDateEnd] = useState(junte.date_range_end);
  const [allowedWeekdays, setAllowedWeekdays] = useState<number[]>(junte.allowed_weekdays);
  const [redOnAnyUnavailable, setRedOnAnyUnavailable] = useState(junte.red_on_any_unavailable);
  const [requireReason, setRequireReason] = useState(junte.require_reason_on_unavailable);
  const [allowDoubleClickReason, setAllowDoubleClickReason] = useState(
    junte.allow_double_click_reason,
  );
  const [votingLocked, setVotingLocked] = useState(junte.voting_locked);
  const [allowMemberShareInvite, setAllowMemberShareInvite] = useState(
    junte.allow_member_share_invite,
  );
  const [allowMemberBringItems, setAllowMemberBringItems] = useState(
    junte.allow_member_bring_items ?? true,
  );
  const [locationUrl, setLocationUrl] = useState(junte.location_url ?? '');
  const [photosUrl, setPhotosUrl] = useState(junte.photos_url ?? '');
  const [timeMode, setTimeMode] = useState<TimeMode>(junte.time_mode ?? 'full_day');
  const [quorumMode, setQuorumMode] = useState<QuorumMode>(junte.quorum_mode ?? 'strict');
  const [quorumValue, setQuorumValue] = useState<number>(junte.quorum_value ?? 1);
  const [votingDeadline, setVotingDeadline] = useState<string>(
    toLocalDatetimeInput(junte.voting_deadline),
  );

  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isDirty) return;
    setTitle(junte.title);
    setDescription(junte.description);
    setTimeHint(junte.time_hint);
    setLocationHint(junte.location_hint);
    setLocationAddress(junte.location_address ?? '');
    setDateStart(junte.date_range_start);
    setDateEnd(junte.date_range_end);
    setAllowedWeekdays(junte.allowed_weekdays);
    setRedOnAnyUnavailable(junte.red_on_any_unavailable);
    setRequireReason(junte.require_reason_on_unavailable);
    setAllowDoubleClickReason(junte.allow_double_click_reason);
    setVotingLocked(junte.voting_locked);
    setAllowMemberShareInvite(junte.allow_member_share_invite);
    setAllowMemberBringItems(junte.allow_member_bring_items ?? true);
    setLocationUrl(junte.location_url ?? '');
    setPhotosUrl(junte.photos_url ?? '');
    setTimeMode(junte.time_mode ?? 'full_day');
    setQuorumMode(junte.quorum_mode ?? 'strict');
    setQuorumValue(junte.quorum_value ?? 1);
    setVotingDeadline(toLocalDatetimeInput(junte.voting_deadline));
  }, [junte, isDirty]);

  function toggleWeekday(day: number) {
    setIsDirty(true);
    setAllowedWeekdays((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const updated = await updateJunteSettings(junte.id, {
        title: title.trim(),
        description: description.trim(),
        time_hint: timeHint.trim(),
        location_hint: locationHint.trim(),
        location_address: locationAddress.trim(),
        date_range_start: dateStart,
        date_range_end: dateEnd,
        allowed_weekdays: allowedWeekdays,
        red_on_any_unavailable: redOnAnyUnavailable,
        require_reason_on_unavailable: requireReason,
        allow_double_click_reason: allowDoubleClickReason,
        voting_locked: votingLocked,
        allow_member_share_invite: allowMemberShareInvite,
        allow_member_bring_items: allowMemberBringItems,
        location_url: locationUrl.trim(),
        photos_url: photosUrl.trim(),
        time_mode: timeMode,
        quorum_mode: quorumMode,
        quorum_value: quorumMode === 'strict' ? 1 : quorumValue,
        voting_deadline: votingDeadline ? new Date(votingDeadline).toISOString() : null,
      });
      setIsDirty(false);
      onUpdated(updated);
      onToast('Ajustes guardados', 'ok');
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleRotateInvite() {
    setRotating(true);
    try {
      const newCode = await rotateInviteCode(junte.id);
      onUpdated({ ...junte, invite_code: newCode });
      onToast('Enlace renovado. El enlace anterior dejó de funcionar.', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setRotating(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteJunte(junte.id);
      onDeleted();
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
      setDeleting(false);
    }
  }

  return (
    <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label className="field">
        <span className="field-label">Título</span>
        <input
          className="input"
          type="text"
          required
          minLength={2}
          maxLength={90}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setIsDirty(true);
          }}
        />
      </label>

      <label className="field">
        <span className="field-label">Descripción</span>
        <textarea
          className="textarea"
          maxLength={500}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            setIsDirty(true);
          }}
        />
      </label>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
        <div className="field">
          <span className="field-label">Horario</span>
          <ClockTimePicker
            value={timeHint}
            onChange={(val) => {
              setTimeHint(val);
              setIsDirty(true);
            }}
          />
        </div>

        <label className="field">
          <span className="field-label">Lugar</span>
          <input
            className="input"
            type="text"
            maxLength={120}
            value={locationHint}
            onChange={(e) => {
              setLocationHint(e.target.value);
              setIsDirty(true);
            }}
          />
        </label>
      </div>

      <label className="field">
        <span className="field-label">Calle, # de casa y referencia</span>
        <input
          className="input"
          type="text"
          maxLength={240}
          value={locationAddress}
          onChange={(e) => {
            setLocationAddress(e.target.value);
            setIsDirty(true);
          }}
          placeholder="Ej. Av. Busch #412, portón negro, timbre 2"
        />
      </label>

      <div className="field">
        <span className="field-label">Rango de fechas</span>
        <DateRangePicker
          startDate={dateStart}
          endDate={dateEnd}
          onChange={(s, e) => {
            setDateStart(s);
            setDateEnd(e);
            setIsDirty(true);
          }}
        />
      </div>

      <div className="field">
        <span className="field-label">Días permitidos</span>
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

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label className="field">
          <span className="field-label">Modo horario</span>
          <select
            className="select"
            value={timeMode}
            onChange={(e) => {
              setTimeMode(e.target.value as TimeMode);
              setIsDirty(true);
            }}
          >
            <option value="full_day">Día completo</option>
            <option value="slots">Mañana / Tarde / Noche</option>
          </select>
        </label>

        <label className="field">
          <span className="field-label">Quórum</span>
          <select
            className="select"
            value={quorumMode}
            onChange={(e) => {
              const next = e.target.value as QuorumMode;
              setQuorumMode(next);
              if (next === 'percentage' && quorumValue < 10) setQuorumValue(70);
              if (next === 'min_count' && quorumValue < 1) setQuorumValue(3);
              setIsDirty(true);
            }}
          >
            <option value="strict">Todos</option>
            <option value="percentage">% mínimo</option>
            <option value="min_count">Mínimo personas</option>
          </select>
        </label>
      </div>

      {quorumMode !== 'strict' && (
        <label className="field">
          <span className="field-label">
            {quorumMode === 'percentage' ? 'Porcentaje mínimo (%)' : 'Mínimo de personas'}
          </span>
          <input
            className="input"
            type="number"
            min={quorumMode === 'percentage' ? 10 : 1}
            max={100}
            value={quorumValue}
            onChange={(e) => {
              setQuorumValue(Number(e.target.value) || 1);
              setIsDirty(true);
            }}
          />
        </label>
      )}

      <label className="field">
        <span className="field-label">
          Límite para votar <span className="field-hint">(opcional)</span>
        </span>
        <input
          className="input"
          type="datetime-local"
          value={votingDeadline}
          onChange={(e) => {
            setVotingDeadline(e.target.value);
            setIsDirty(true);
          }}
        />
      </label>

      <div>
        <div className="switch-row">
          <div>
            <div className="switch-title">Permitir que los miembros compartan el enlace</div>
            <div className="switch-desc">
              Si lo desactivas, solo tú podrás ver y copiar el enlace de invitación.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={allowMemberShareInvite}
            className="switch"
            onClick={() => {
              setAllowMemberShareInvite((v) => !v);
              setIsDirty(true);
            }}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">Día en rojo si alguien no puede</div>
            <div className="switch-desc">Resalta bloqueos apenas una persona marca “No puedo”.</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={redOnAnyUnavailable}
            className="switch"
            onClick={() => {
              setRedOnAnyUnavailable((v) => !v);
              setIsDirty(true);
            }}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">Motivo obligatorio al marcar “No puedo”</div>
            <div className="switch-desc">Solicita una breve explicación al bloquear un día.</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={requireReason}
            className="switch"
            onClick={() => {
              setRequireReason((v) => !v);
              setIsDirty(true);
            }}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">Doble clic para agregar nota</div>
            <div className="switch-desc">Atajo rápido sobre cualquier casilla del calendario.</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={allowDoubleClickReason}
            className="switch"
            onClick={() => {
              setAllowDoubleClickReason((v) => !v);
              setIsDirty(true);
            }}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">Lista “Qué llevar” colaborativa</div>
            <div className="switch-desc">
              Permite que todos los integrantes agreguen nuevos elementos a la lista.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={allowMemberBringItems}
            className="switch"
            onClick={() => {
              setAllowMemberBringItems((v) => !v);
              setIsDirty(true);
            }}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        <div className="switch-row">
          <div>
            <div className="switch-title">Cerrar votación</div>
            <div className="switch-desc">Congela los votos actuales para evitar más cambios.</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={votingLocked}
            className="switch"
            onClick={() => {
              setVotingLocked((v) => !v);
              setIsDirty(true);
            }}
          >
            <span className="switch-thumb" />
          </button>
        </div>
      </div>

      <label className="field">
        <span className="field-label">
          Enlace de mapa <span className="field-hint">(https:// Google Maps, Waze, etc.)</span>
        </span>
        <input
          className="input"
          type="url"
          maxLength={300}
          value={locationUrl}
          onChange={(e) => {
            setLocationUrl(e.target.value);
            setIsDirty(true);
          }}
          placeholder="https://maps.google.com/..."
        />
      </label>

      <label className="field">
        <span className="field-label">
          Álbum de fotos post-junte <span className="field-hint">(https:// opcional)</span>
        </span>
        <input
          className="input"
          type="url"
          maxLength={300}
          value={photosUrl}
          onChange={(e) => {
            setPhotosUrl(e.target.value);
            setIsDirty(true);
          }}
          placeholder="https://photos.app.goo.gl/..."
        />
      </label>

      {error && <div className="alert alert-danger">{error}</div>}

      <button type="submit" className="btn btn-primary" disabled={saving}>
        {saving ? 'Guardando…' : 'Guardar cambios'}
      </button>

      <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={rotating}
          onClick={handleRotateInvite}
        >
          {rotating ? 'Renovando enlace…' : 'Renovar enlace de invitación'}
        </button>

        {!confirmDelete ? (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setConfirmDelete(true)}
          >
            Eliminar este junte
          </button>
        ) : (
          <div className="danger-zone-box">
            <p style={{ fontSize: 13 }}>
              Se borrarán todos los votos, la lista de qué llevar y el historial. Esta acción no se
              puede deshacer.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={deleting}
                onClick={handleDelete}
              >
                {deleting ? 'Eliminando…' : 'Sí, eliminar'}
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
