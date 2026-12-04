import { useState, type FormEvent } from 'react';
import { ArrowRight, CalendarCheck2, Link2, Plus, Users } from 'lucide-react';
import { formatFullDateEs, formatShortDateEs } from '../lib/calendar';
import { extractInviteCode } from '../lib/security';
import type { JunteListItem } from '../types';

interface DashboardViewProps {
  userName: string;
  juntes: JunteListItem[];
  loading: boolean;
  onOpenCreate: () => void;
  onOpenJunte: (junteId: string) => void;
  onOpenInviteCode: (code: string) => void;
}

export function DashboardView({
  userName,
  juntes,
  loading,
  onOpenCreate,
  onOpenJunte,
  onOpenInviteCode,
}: DashboardViewProps) {
  const [showJoinBar, setShowJoinBar] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const openJuntes = juntes.filter((j) => !j.confirmed_date);
  const confirmedJuntes = juntes.filter((j) => Boolean(j.confirmed_date));

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const code = extractInviteCode(joinInput);
    if (!code) {
      setJoinError('No reconocemos ese enlace. Pega la URL completa o el código de 24 caracteres.');
      return;
    }
    setJoinInput('');
    setShowJoinBar(false);
    onOpenInviteCode(code);
  };

  return (
    <main className="page-wrap">
      <header className="dash-header">
        <div>
          <div className="eyebrow">Tu agenda compartida</div>
          <h1 className="dash-title">Hola, {userName}</h1>
        </div>
        <div className="dash-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setShowJoinBar((v) => !v);
              setJoinError(null);
            }}
          >
            <Link2 size={15} />
            Unirme con enlace
          </button>
          <button type="button" className="btn btn-primary" onClick={onOpenCreate}>
            <Plus size={16} />
            Nuevo junte
          </button>
        </div>
      </header>

      {showJoinBar && (
        <form className="join-strip" onSubmit={handleJoinSubmit}>
          <input
            className="input join-strip-input"
            type="text"
            autoFocus
            placeholder="Pega aquí el enlace o código privado que te pasó un amigo..."
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value)}
            aria-label="Enlace o código de invitación"
          />
          <button type="submit" className="btn btn-primary btn-sm">
            Abrir invitación
          </button>
          {joinError && (
            <div style={{ width: '100%', fontSize: 'var(--text-xs)', color: 'var(--block-ink)' }}>
              {joinError}
            </div>
          )}
        </form>
      )}

      {loading ? (
        <div className="loading-center">
          <div className="spinner" />
          <span>Cargando tus juntes...</span>
        </div>
      ) : juntes.length === 0 ? (
        <section className="empty-agenda">
          <div>
            <div className="eyebrow">Agenda vacía</div>
            <h2 className="font-serif" style={{ fontSize: '1.45rem', fontWeight: 500, marginTop: 6 }}>
              Todavía no tienes ningún junte activo.
            </h2>
            <p style={{ marginTop: 8, color: 'var(--ink-2)', maxWidth: '52ch', fontSize: 'var(--text-sm)' }}>
              Crea tu primer junte con nombre y descripción, compártelo con tus amigos y acuerden el
              mejor día en el calendario en vivo.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={onOpenCreate}>
            <Plus size={16} />
            Crear primer junte
          </button>
        </section>
      ) : (
        <>
          {openJuntes.length > 0 && (
            <section className="agenda-section" aria-label="Juntes por acordar fecha">
              <div className="agenda-section-head">
                <h2 className="eyebrow">Por acordar día ({openJuntes.length})</h2>
              </div>

              <div className="agenda-list">
                {openJuntes.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    className="agenda-row"
                    onClick={() => onOpenJunte(j.id)}
                  >
                    <div>
                      <div className="agenda-row-title">{j.title}</div>
                      {j.description && <p className="agenda-row-desc">{j.description}</p>}
                      <div className="agenda-row-meta">
                        <span>Organiza {j.owner_name}</span>
                        <span>
                          {formatShortDateEs(j.date_range_start)} — {formatShortDateEs(j.date_range_end)}
                        </span>
                        {j.time_hint && <span>{j.time_hint}</span>}
                        {j.location_hint && <span>{j.location_hint}</span>}
                      </div>
                    </div>

                    <div className="agenda-row-status">
                      <span className={`stamp ${j.voting_locked ? 'stamp-warn' : 'stamp-go'}`}>
                        {j.voting_locked ? 'Cerrado' : 'Abierto'}
                      </span>
                      <span
                        className="font-mono"
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--ink-3)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Users size={12} />
                        {j.member_count} {j.member_count === 1 ? 'persona' : 'personas'}
                      </span>
                    </div>

                    <span className="btn btn-secondary btn-sm" aria-hidden="true">
                      Acordar día
                      <ArrowRight size={14} />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {confirmedJuntes.length > 0 && (
            <section className="agenda-section" aria-label="Juntes con fecha confirmada">
              <div className="agenda-section-head">
                <h2 className="eyebrow">Fecha confirmada ({confirmedJuntes.length})</h2>
              </div>

              <div className="agenda-list">
                {confirmedJuntes.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    className="agenda-row"
                    onClick={() => onOpenJunte(j.id)}
                  >
                    <div>
                      <div className="agenda-row-title">{j.title}</div>
                      {j.description && <p className="agenda-row-desc">{j.description}</p>}
                      <div className="agenda-row-meta">
                        <span style={{ color: 'var(--ink)', fontWeight: 500 }}>
                          {j.confirmed_date ? formatFullDateEs(j.confirmed_date) : ''}
                          {j.confirmed_time || j.time_hint ? ` · ${j.confirmed_time || j.time_hint}` : ''}
                        </span>
                        {j.location_hint && <span>{j.location_hint}</span>}
                      </div>
                    </div>

                    <div className="agenda-row-status">
                      <span className="stamp stamp-confirmed">
                        <CalendarCheck2 size={11} />
                        Confirmado
                      </span>
                      <span className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--ink-3)' }}>
                        {j.member_count} {j.member_count === 1 ? 'persona' : 'personas'}
                      </span>
                    </div>

                    <span className="btn btn-ghost btn-sm" aria-hidden="true">
                      Abrir
                      <ArrowRight size={14} />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
