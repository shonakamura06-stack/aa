import { useState } from 'react';
import {
  IS_GOOGLE_AUTH_ENABLED,
  sendMagicLink,
  sendPasswordResetEmail,
  signInAsGuest,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/api';
import { friendlyErrorMessage } from '../lib/security';

interface AuthViewProps {
  pendingInviteTitle?: string | null;
  pendingInvitePath?: string | null;
  onAuthSuccess: () => void;
  onOpenLegal?: (path: string) => void;
}

type AuthMode = 'guest' | 'login' | 'signup' | 'magic' | 'reset';

interface DemoDay {
  day: number;
  state: 'empty' | 'ok' | 'best' | 'blocked';
  ratio?: string;
}

const INITIAL_DEMO_DAYS: DemoDay[] = [
  { day: 12, state: 'empty' },
  { day: 13, state: 'ok', ratio: '4/6' },
  { day: 14, state: 'blocked', ratio: '1 ✕' },
  { day: 15, state: 'ok', ratio: '5/6' },
  { day: 16, state: 'best', ratio: '6/6' },
  { day: 17, state: 'ok', ratio: '5/6' },
  { day: 18, state: 'empty' },
];

export function AuthView({
  pendingInviteTitle,
  pendingInvitePath,
  onAuthSuccess,
  onOpenLegal,
}: AuthViewProps) {
  const [authModalOpen, setAuthModalOpen] = useState(Boolean(pendingInviteTitle));
  const [mode, setMode] = useState<AuthMode>(pendingInviteTitle ? 'guest' : 'signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [demoDays, setDemoDays] = useState<DemoDay[]>(INITIAL_DEMO_DAYS);
  const [demoHint, setDemoHint] = useState('Sábado 16 lidera · 6 de 6 disponibles');

  function openAuth(initialMode: AuthMode) {
    setMode(initialMode);
    setError(null);
    setNotice(null);
    setAuthModalOpen(true);
  }

  function toggleDemoDay(index: number) {
    setDemoDays((prev) => {
      const next = prev.map((item, idx) => {
        if (idx !== index) return item;
        if (item.state === 'empty') return { ...item, state: 'ok' as const, ratio: '5/6' };
        if (item.state === 'ok') return { ...item, state: 'blocked' as const, ratio: '1 ✕' };
        if (item.state === 'blocked') return { ...item, state: 'empty' as const, ratio: undefined };
        return item;
      });
      const clicked = next[index];
      if (clicked.state === 'ok') {
        setDemoHint(`Día ${clicked.day} marcado como disponible`);
      } else if (clicked.state === 'blocked') {
        setDemoHint(`Día ${clicked.day} marcado como ocupado`);
      } else if (clicked.state === 'best') {
        setDemoHint(`Sábado ${clicked.day} · todo el grupo coincide`);
      } else {
        setDemoHint('Toca cualquier día para probar cómo vota tu grupo');
      }
      return next;
    });
  }

  async function handleGoogle() {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle(pendingInvitePath || '/');
    } catch (err) {
      setError(friendlyErrorMessage(err));
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if ((mode === 'signup' || mode === 'magic' || mode === 'guest') && !consentAccepted) {
      setError('Acepta la Política de Privacidad y los Términos para continuar.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'guest') {
        if (displayName.trim().length < 2) {
          throw new Error('INVALID_NAME: Escribe tu nombre (mínimo 2 caracteres).');
        }
        await signInAsGuest(displayName);
        onAuthSuccess();
      } else if (mode === 'login') {
        await signInWithEmail(email, password);
        onAuthSuccess();
      } else if (mode === 'signup') {
        if (displayName.trim().length < 2) {
          throw new Error('INVALID_NAME: Escribe tu nombre (mínimo 2 caracteres).');
        }
        const session = await signUpWithEmail(email, password, displayName);
        if (session) {
          onAuthSuccess();
        } else {
          setNotice(
            'Cuenta creada. Revisa tu correo para confirmarla y vuelve a iniciar sesión.',
          );
        }
      } else if (mode === 'magic') {
        await sendMagicLink(email, displayName, pendingInvitePath || '/');
        setNotice(
          'Te enviamos un enlace directo de acceso a tu correo. Ábrelo desde este navegador.',
        );
      } else {
        await sendPasswordResetEmail(email);
        setNotice(
          'Si el correo está registrado, recibirás un enlace para definir una nueva contraseña.',
        );
      }
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function renderAuthForm() {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {pendingInviteTitle && (
          <div className="alert alert-ok">
            Te invitaron a <strong>{pendingInviteTitle}</strong>. Entra en un toque con solo tu
            nombre o usa tu cuenta.
          </div>
        )}

        {IS_GOOGLE_AUTH_ENABLED && mode !== 'reset' && (
          <button
            type="button"
            className="btn btn-secondary btn-lg"
            disabled={busy}
            onClick={handleGoogle}
          >
            Continuar con Google
          </button>
        )}

        {mode !== 'reset' ? (
          <div
            className="auth-tabs"
            style={{
              gridTemplateColumns: pendingInviteTitle ? 'repeat(4, 1fr)' : 'repeat(3, 1fr)',
            }}
            role="tablist"
          >
            {pendingInviteTitle && (
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'guest'}
                className={`auth-tab ${mode === 'guest' ? 'is-active' : ''}`}
                onClick={() => {
                  setMode('guest');
                  setError(null);
                  setNotice(null);
                }}
              >
                Invitado
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-tab ${mode === 'signup' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('signup');
                setError(null);
                setNotice(null);
              }}
            >
              Crear
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-tab ${mode === 'login' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('login');
                setError(null);
                setNotice(null);
              }}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'magic'}
              className={`auth-tab ${mode === 'magic' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('magic');
                setError(null);
                setNotice(null);
              }}
            >
              Enlace
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <strong>Recuperar contraseña</strong>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setMode('login');
                setError(null);
                setNotice(null);
              }}
            >
              ← Volver
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {(mode === 'guest' || mode === 'signup' || mode === 'magic') && (
            <label className="field">
              <span className="field-label">
                Tu nombre{' '}
                {mode === 'magic' && (
                  <span className="field-hint">(opcional si ya tienes cuenta)</span>
                )}
              </span>
              <input
                className="input"
                type="text"
                required={mode === 'signup' || mode === 'guest'}
                minLength={2}
                maxLength={50}
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ej. Valeria"
              />
            </label>
          )}

          {mode !== 'guest' && (
            <label className="field">
              <span className="field-label">Correo electrónico</span>
              <input
                className="input"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
              />
            </label>
          )}

          {(mode === 'login' || mode === 'signup') && (
            <label className="field">
              <span className="field-label">
                Contraseña
                {mode === 'login' && (
                  <button
                    type="button"
                    className="footer-link-btn text-link"
                    style={{ fontSize: 12 }}
                    onClick={() => {
                      setMode('reset');
                      setError(null);
                      setNotice(null);
                    }}
                  >
                    ¿La olvidaste?
                  </button>
                )}
              </span>
              <input
                className="input"
                type="password"
                required
                minLength={8}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
              />
            </label>
          )}

          {(mode === 'guest' || mode === 'signup' || mode === 'magic') && (
            <label className="consent-check">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
              />
              <span>
                Acepto la{' '}
                <a
                  href="/privacidad"
                  onClick={(e) => {
                    if (onOpenLegal) {
                      e.preventDefault();
                      onOpenLegal('/privacidad');
                    }
                  }}
                >
                  Política de Privacidad
                </a>{' '}
                y los{' '}
                <a
                  href="/terminos"
                  onClick={(e) => {
                    if (onOpenLegal) {
                      e.preventDefault();
                      onOpenLegal('/terminos');
                    }
                  }}
                >
                  Términos del Servicio
                </a>
                .
              </span>
            </label>
          )}

          {error && <div className="alert alert-danger">{error}</div>}
          {notice && <div className="alert alert-ok">{notice}</div>}

          <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
            {busy
              ? 'Procesando…'
              : mode === 'guest'
                ? 'Entrar como invitado y votar'
                : mode === 'signup'
                  ? 'Crear cuenta gratis'
                  : mode === 'login'
                    ? 'Iniciar sesión'
                    : mode === 'magic'
                      ? 'Enviar enlace de acceso'
                      : 'Enviar enlace de recuperación'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <main className="landing-shell">
      <section className="landing-hero">
        <div className="landing-copy">
          <div>
            <span className="badge badge-brand">Calendario privado para grupos</span>
          </div>

          <h1 className="landing-title">
            Encuentra el día en que todos pueden juntarse.
          </h1>

          <p className="landing-lead">
            Crea un calendario en segundos, comparte un enlace privado y deja que tu grupo marque
            disponibilidad, motivos y qué va a llevar en tiempo real.
          </p>

          <div className="landing-cta-row">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => openAuth('signup')}
            >
              Crear mi primer junte
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={() => openAuth('login')}
            >
              Ya tengo cuenta
            </button>
          </div>

          <p className="landing-note">
            Gratis, privado por enlace y sin publicidad.
          </p>
        </div>

        <div className="demo-card" aria-label="Vista previa interactiva de un calendario en Junte">
          <div className="demo-card-head">
            <div>
              <div className="demo-card-title">Cena de cumpleaños de Diego</div>
              <div className="demo-card-sub">6 integrantes · 20:00 · Zona Norte</div>
            </div>
            <span className="badge badge-ok">En vivo</span>
          </div>

          <div className="demo-grid">
            {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
              <div key={d} className="demo-dow">
                {d}
              </div>
            ))}
            {demoDays.map((item, idx) => (
              <button
                key={item.day}
                type="button"
                className={`demo-cell is-interactive state-${item.state}`}
                onClick={() => toggleDemoDay(idx)}
              >
                <span>{item.day}</span>
                <span className="demo-cell-ratio">{item.ratio ?? '·'}</span>
              </button>
            ))}
          </div>

          <div className="demo-card-footer">
            <span>{demoHint}</span>
            <span style={{ color: 'var(--ink-muted)' }}>Toca un día</span>
          </div>
        </div>
      </section>

      <section className="landing-features" aria-label="Cómo funciona">
        <article className="feature-tile">
          <h3>Votación directa</h3>
          <p>
            Marca días disponibles, tal vez u ocupados arrastrando el dedo o en un toque. Si un día
            no te sirve, agrega el motivo.
          </p>
        </article>
        <article className="feature-tile">
          <h3>Lista de qué llevar</h3>
          <p>
            Cada persona marca lo que se compromete a traer para evitar duplicados o faltantes a
            última hora.
          </p>
        </article>
        <article className="feature-tile">
          <h3>Confirmación lista para WhatsApp</h3>
          <p>
            Cuando eligen el día, descarga la tarjeta visual, súmalo a Google Calendar o baja el
            archivo .ics en un clic.
          </p>
        </article>
      </section>

      {authModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !pendingInviteTitle) {
              setAuthModalOpen(false);
            }
          }}
        >
          <div className="modal-sheet modal-sheet-sm">
            <div className="modal-header">
              <h2 id="auth-modal-title" className="modal-title">
                {mode === 'guest'
                  ? 'Entrar como invitado'
                  : mode === 'signup'
                    ? 'Crea tu cuenta'
                    : mode === 'login'
                      ? 'Bienvenido de vuelta'
                      : mode === 'magic'
                        ? 'Acceso sin contraseña'
                        : 'Recuperar acceso'}
              </h2>
              {!pendingInviteTitle && (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={() => setAuthModalOpen(false)}
                  aria-label="Cerrar"
                >
                  ✕
                </button>
              )}
            </div>
            <div className="modal-body">{renderAuthForm()}</div>
          </div>
        </div>
      )}
    </main>
  );
}
