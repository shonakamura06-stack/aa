import { useState } from 'react';
import { formatShortDate } from '../lib/calendar';
import { buildInviteUrl, extractInviteCode } from '../lib/security';
import type { JunteListItem } from '../types';

interface DashboardViewProps {
  userName: string;
  juntes: JunteListItem[];
  loading: boolean;
  onOpenJunte: (junteId: string) => void;
  onCreateNew: () => void;
  onJoinByCode: (code: string) => void;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}

export function DashboardView({
  userName,
  juntes,
  loading,
  onOpenJunte,
  onCreateNew,
  onJoinByCode,
  onToast,
}: DashboardViewProps) {
  const [inviteInput, setInviteInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setJoinError(null);
    const code = extractInviteCode(inviteInput);
    if (!code) {
      setJoinError('Pega un enlace de invitación válido de Fechaya o el código de 24 caracteres.');
      return;
    }
    setInviteInput('');
    onJoinByCode(code);
  }

  async function handleQuickCopy(e: React.MouseEvent, code: string) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(buildInviteUrl(code));
      onToast('Enlace de invitación copiado', 'ok');
    } catch {
      onToast('No se pudo copiar el enlace', 'danger');
    }
  }

  return (
    <main className="page-shell">
      <header className="dash-header">
        <div>
          <h1 className="dash-title">Tus juntes</h1>
          <p className="dash-sub">
            Hola, {userName}. Abre un calendario o crea uno nuevo (atajo <kbd>N</kbd>).
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={onCreateNew}>
          + Nuevo junte
        </button>
      </header>

      <form className="join-strip" onSubmit={handleJoinSubmit}>
        <input
          className="input"
          type="text"
          value={inviteInput}
          onChange={(e) => {
            setInviteInput(e.target.value);
            setJoinError(null);
          }}
          placeholder="¿Tienes un enlace o código de invitación? Pégalo aquí"
          aria-label="Enlace o código de invitación"
        />
        <button type="submit" className="btn btn-secondary btn-sm">
          Unirme
        </button>
      </form>

      {joinError && (
        <div className="alert alert-danger" style={{ marginBottom: 20 }}>
          {joinError}
        </div>
      )}

      {loading ? (
        <div className="junte-grid" aria-busy="true" aria-label="Cargando tus juntes">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="skeleton-card">
              <div className="skeleton" style={{ height: 22, width: '68%' }} />
              <div className="skeleton" style={{ height: 14, width: '48%' }} />
              <div className="skeleton" style={{ height: 8, width: '100%', marginTop: 8 }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10 }}>
                <div className="skeleton" style={{ height: 32, width: 96 }} />
                <div className="skeleton" style={{ height: 32, width: 84 }} />
              </div>
            </div>
          ))}
        </div>
      ) : juntes.length === 0 ? (
        <section className="empty-state">
          <h3>Todavía no tienes calendarios</h3>
          <p>
            Crea tu primer junte para coordinar fechas con tu grupo, o pega arriba un enlace que te
            hayan compartido.
          </p>
          <button type="button" className="btn btn-primary" onClick={onCreateNew}>
            Crear mi primer junte
          </button>
        </section>
      ) : (
        <section className="junte-grid" aria-label="Lista de tus juntes">
          {juntes.map((j) => {
            const total = Math.max(j.member_count, 1);
            const voted = Math.min(j.voted_member_count, total);
            const pct = Math.round((voted / total) * 100);
            const allVoted = voted >= total;

            return (
              <article key={j.id} className="junte-card">
                <div className="junte-card-top">
                  <h2
                    className="junte-card-title"
                    onClick={() => onOpenJunte(j.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenJunte(j.id);
                      }
                    }}
                  >
                    {j.title}
                  </h2>

                  {j.confirmed_date ? (
                    <span className="badge badge-ok">
                      ✓ {formatShortDate(j.confirmed_date)}
                    </span>
                  ) : j.voting_locked ? (
                    <span className="badge badge-warn">Cerrado</span>
                  ) : (
                    <span className="badge">{j.my_role === 'owner' ? 'Organizas' : 'Miembro'}</span>
                  )}
                </div>

                <div className="junte-card-meta tabular-nums">
                  <span>
                    {formatShortDate(j.date_range_start)} — {formatShortDate(j.date_range_end)}
                  </span>
                  {j.location_hint && <span>· {j.location_hint}</span>}
                </div>

                <div className="progress-block">
                  <div className="progress-row">
                    <span>
                      {voted}/{total} {total === 1 ? 'votó' : 'votaron'}
                    </span>
                    {!j.confirmed_date && j.top_date ? (
                      <span className="badge badge-brand">
                        Lidera {formatShortDate(j.top_date)} ({j.top_date_available} ✓)
                      </span>
                    ) : j.confirmed_date ? (
                      <span style={{ color: 'var(--ok-text)', fontWeight: 500 }}>Fecha definida</span>
                    ) : (
                      <span style={{ color: 'var(--ink-muted)' }}>Sin votos aún</span>
                    )}
                  </div>
                  <div className="progress-track">
                    <div
                      className={`progress-fill ${allVoted ? 'is-complete' : ''}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="junte-card-actions">
                  {j.invite_code ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={(e) => handleQuickCopy(e, j.invite_code!)}
                    >
                      Copiar enlace
                    </button>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Enlace privado</span>
                  )}

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onOpenJunte(j.id)}
                  >
                    Abrir →
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
