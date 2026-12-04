import { useState } from 'react';
import { ArrowLeft, CalendarDays, Clock, MapPin, Users } from 'lucide-react';
import { formatFullDateEs, formatShortDateEs } from '../lib/calendar';
import type { JuntePreview } from '../types';

interface InviteLandingViewProps {
  preview: JuntePreview | null;
  loading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  onJoinAndAgreeDay: () => Promise<void>;
  onGoBack: () => void;
}

export function InviteLandingView({
  preview,
  loading,
  error,
  isAuthenticated,
  onJoinAndAgreeDay,
  onGoBack,
}: InviteLandingViewProps) {
  const [joining, setJoining] = useState(false);

  const handleAction = async () => {
    setJoining(true);
    try {
      await onJoinAndAgreeDay();
    } finally {
      setJoining(false);
    }
  };

  return (
    <main className="page-wrap">
      <button type="button" className="btn btn-ghost btn-sm" onClick={onGoBack}>
        <ArrowLeft size={15} />
        Volver
      </button>

      {loading ? (
        <div className="loading-center">
          <div className="spinner" />
          <span>Verificando enlace privado...</span>
        </div>
      ) : error || !preview ? (
        <div className="invite-card">
          <div className="eyebrow">Enlace no disponible</div>
          <h1 className="font-serif" style={{ fontSize: '1.6rem', fontWeight: 500, marginTop: 8 }}>
            No pudimos abrir esta invitación
          </h1>
          <p style={{ marginTop: 10, color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
            {error || 'El enlace expiró, fue revocado por el organizador o está incompleto.'}
          </p>
          <div style={{ marginTop: 20 }}>
            <button type="button" className="btn btn-secondary" onClick={onGoBack}>
              Ir a mi agenda
            </button>
          </div>
        </div>
      ) : (
        <article className="invite-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span className="eyebrow">Invitación a un junte · Organiza {preview.owner_name}</span>
            <span className={`stamp ${preview.confirmed_date ? 'stamp-confirmed' : 'stamp-go'}`}>
              {preview.confirmed_date ? 'Fecha confirmada' : preview.voting_locked ? 'Votación cerrada' : 'Acordando día'}
            </span>
          </div>

          <h1 className="junte-hero-title" style={{ marginTop: 12 }}>
            {preview.title}
          </h1>

          {preview.description && (
            <p className="junte-hero-desc">{preview.description}</p>
          )}

          <div className="junte-meta-strip">
            <span className="junte-meta-item">
              <Users size={15} />
              {preview.member_count} {preview.member_count === 1 ? 'participante' : 'participantes'}
            </span>
            <span className="junte-meta-item">
              <CalendarDays size={15} />
              {formatShortDateEs(preview.date_range_start)} — {formatShortDateEs(preview.date_range_end)}
            </span>
            {preview.time_hint && (
              <span className="junte-meta-item">
                <Clock size={15} />
                {preview.time_hint}
              </span>
            )}
            {preview.location_hint && (
              <span className="junte-meta-item">
                <MapPin size={15} />
                {preview.location_hint}
              </span>
            )}
          </div>

          {preview.confirmed_date && (
            <div className="confirmed-ribbon" style={{ marginTop: 20 }}>
              <div>
                <div className="eyebrow" style={{ color: 'var(--confirmed-accent)' }}>
                  Día definitivo
                </div>
                <div className="confirmed-ribbon-date">
                  {formatFullDateEs(preview.confirmed_date)}
                  {preview.confirmed_time ? ` · ${preview.confirmed_time}` : ''}
                </div>
              </div>
            </div>
          )}

          <div
            style={{
              marginTop: 24,
              paddingTop: 20,
              borderTop: '1px solid var(--rule)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', maxWidth: '34ch' }}>
              {isAuthenticated
                ? 'Al entrar verás el calendario digital para marcar en verde tus días libres o en rojo si tienes un compromiso.'
                : 'Inicia sesión o escribe tu nombre para marcar tus días disponibles en el calendario.'}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleAction}
              disabled={joining}
            >
              <CalendarDays size={16} />
              {joining
                ? 'Entrando...'
                : preview.already_member
                  ? 'Acordar día'
                  : 'Unirme y acordar día'}
            </button>
          </div>
        </article>
      )}
    </main>
  );
}
