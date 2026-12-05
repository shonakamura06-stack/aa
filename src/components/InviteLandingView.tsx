import { formatLongDate, formatShortDate } from '../lib/calendar';
import type { JuntePreview } from '../types';

interface InviteLandingViewProps {
  preview: JuntePreview;
  joining: boolean;
  error: string | null;
  onJoin: () => void;
  onBack: () => void;
}

export function InviteLandingView({
  preview,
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
          {preview.time_hint && (
            <div style={{ fontSize: 13.5 }}>
              <strong>Horario:</strong> {preview.time_hint}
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
