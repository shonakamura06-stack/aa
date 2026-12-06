import { formatLongDate, formatShortDate } from '../lib/calendar';
import { formatScheduleForViewer } from '../lib/timeZone';
import type { JuntePreview, JuntePublicSchedule } from '../types';

interface InviteLandingViewProps {
  preview: JuntePreview;
  schedule?: JuntePublicSchedule | null;
  joining: boolean;
  error: string | null;
  onJoin: () => void;
  onBack: () => void;
}

export function InviteLandingView({
  preview,
  schedule,
  joining,
  error,
  onJoin,
  onBack,
}: InviteLandingViewProps) {
  return (
    <main className="invite-shell">
      <div className="invite-card">
        <div>
          <span className="badge badge-brand">Invitación a un junte</span>
          <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.025em', marginTop: 10 }}>
            {preview.title}
          </h1>
          <p style={{ fontSize: 14, color: 'var(--ink-secondary)', marginTop: 4 }}>
            Organiza {preview.owner_name} · {preview.member_count}{' '}
            {preview.member_count === 1 ? 'persona' : 'personas'}
          </p>
        </div>

        {preview.description && (
          <p style={{ fontSize: 14.5, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
            {preview.description}
          </p>
        )}

        <div className="vote-row" style={{ flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 13.5 }}>
            <strong>Rango:</strong>{' '}
            <span className="tabular-nums">
              {formatShortDate(preview.date_range_start)} — {formatShortDate(preview.date_range_end)}
            </span>
          </div>
          {(() => {
            const view = schedule
              ? formatScheduleForViewer({
                  dateISO: preview.confirmed_date || preview.date_range_start,
                  start: schedule.starts_at,
                  end: schedule.ends_at,
                  placeZone: schedule.place_timezone,
                  placeLabel: schedule.place_label,
                })
              : null;
            if (view) {
              return (
                <div style={{ fontSize: 13.5 }}>
                  <strong>Horario:</strong> {view.place}
                  {view.local ? ` · ${view.local}` : ''}
                </div>
              );
            }
            return preview.time_hint ? (
              <div style={{ fontSize: 13.5 }}>
                <strong>Horario:</strong> {preview.time_hint}
              </div>
            ) : null;
          })()}

          {schedule && schedule.moments.length > 0 && (
            <div style={{ fontSize: 13.5 }}>
              <strong>Momentos:</strong>
              <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                {schedule.moments.map((moment) => (
                  <li key={moment.id}>
                    <span className="tabular-nums">{moment.at_time}</span> · {moment.title}
                    {moment.note ? ` — ${moment.note}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview.location_hint && (
            <div style={{ fontSize: 13.5 }}>
              <strong>Lugar:</strong> {preview.location_hint}
            </div>
          )}
          {preview.confirmed_date && (
            <div style={{ fontSize: 13.5, color: 'var(--ok-text)', fontWeight: 600 }}>
              Fecha confirmada: {formatLongDate(preview.confirmed_date)}
              {preview.confirmed_time ? ` · ${preview.confirmed_time}` : ''}
            </div>
          )}
        </div>

        {error && <div className="alert alert-danger">{error}</div>}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" className="btn btn-primary btn-lg" disabled={joining} onClick={onJoin}>
            {joining
              ? 'Entrando…'
              : preview.already_member
                ? 'Abrir calendario'
                : 'Unirme y votar'}
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onBack}>
            Ir a mis juntes
          </button>
        </div>
      </div>
    </main>
  );
}
