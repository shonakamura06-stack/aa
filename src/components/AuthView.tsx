import { useEffect, useState } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { IS_GUEST_ACCESS_ENABLED, IS_TURNSTILE_ENABLED, TERMS_VERSION } from '../lib/features';
import { fetchAuthProviders } from '../lib/authProviders';
import { getDemoMonth } from '../lib/demo';
import { friendlyErrorMessage } from '../lib/security';
import { validatePassword } from '../lib/passwordPolicy';
import { passwordFeedback } from '../lib/passwordFeedback';
import { IconCalendar, IconCheckSquare, IconLock } from './Icons';
import { TurnstileWidget } from './TurnstileWidget';

interface AuthViewProps {
  pendingInviteTitle?: string | null;
  pendingInvitePath?: string | null;
  onAuthSuccess: () => void;
  onOpenLegal?: (path: string) => void;
}

type AuthMode = 'guest' | 'login' | 'signup' | 'magic' | 'reset';
type DemoState = 'empty' | 'ok' | 'maybe' | 'blocked' | 'best';

interface DemoDay {
  day: number;
  weekday: string;
  iso: string;
  state: DemoState;
  okCount: number;
  maybeCount: number;
  noCount: number;
  note?: string;
}

/**
 * Votos de muestra para los 14 días del calendario demo (9 → 22 de un mes real
 * en el que el día 14 cae sábado; ver `src/lib/demo.ts`).
 */
const DEMO_STATE_SEED: Array<Omit<DemoDay, 'day' | 'weekday' | 'iso'>> = [
  { state: 'empty', okCount: 0, maybeCount: 0, noCount: 0 },
  { state: 'empty', okCount: 0, maybeCount: 0, noCount: 0 },
  { state: 'maybe', okCount: 2, maybeCount: 2, noCount: 0, note: 'Mateo: salgo tarde del trabajo' },
  { state: 'blocked', okCount: 3, maybeCount: 0, noCount: 1, note: 'Vale: viaje de trabajo' },
  { state: 'ok', okCount: 5, maybeCount: 1, noCount: 0, note: 'Llego desde las 20:30' },
  { state: 'best', okCount: 6, maybeCount: 0, noCount: 0, note: 'Todo el grupo coincide' },
  { state: 'ok', okCount: 4, maybeCount: 1, noCount: 0 },
  { state: 'empty', okCount: 0, maybeCount: 0, noCount: 0 },
  { state: 'empty', okCount: 0, maybeCount: 0, noCount: 0 },
  { state: 'empty', okCount: 0, maybeCount: 0, noCount: 0 },
  { state: 'maybe', okCount: 2, maybeCount: 1, noCount: 0 },
  { state: 'ok', okCount: 5, maybeCount: 0, noCount: 0 },
  { state: 'ok', okCount: 5, maybeCount: 1, noCount: 0 },
  { state: 'blocked', okCount: 2, maybeCount: 0, noCount: 2, note: 'Camila: almuerzo familiar' },
];

const DEMO_MONTH = getDemoMonth();

const INITIAL_DEMO_DAYS: DemoDay[] = DEMO_MONTH.days.map((day, index) => ({
  ...day,
  ...DEMO_STATE_SEED[index],
}));

export function AuthView({
  pendingInviteTitle,
  pendingInvitePath,
  onAuthSuccess,
  onOpenLegal,
}: AuthViewProps) {
  const [authModalOpen, setAuthModalOpen] = useState(Boolean(pendingInviteTitle));
  // Proveedores que el backend tiene realmente activos (sin depender del deploy).
  const [providers, setProviders] = useState({ google: false, anonymous: false });
  useEffect(() => {
    let alive = true;
    fetchAuthProviders().then((result) => {
      if (alive) setProviders(result);
    });
    return () => {
      alive = false;
    };
  }, []);
  // El backend manda: si `/auth/v1/settings` no confirma el proveedor, la
  // interfaz no ofrece nada que vaya a fallar. Para invitados además hace falta
  // el interruptor de producto, porque abrir sesiones anónimas tiene un coste
  // de abuso que se activa a propósito (captcha + cuota ya probados).
  const anonymousAllowed = IS_GUEST_ACCESS_ENABLED && providers.anonymous;
  const googleAllowed = providers.google;
  const guestEntryAvailable = Boolean(pendingInviteTitle) && anonymousAllowed;
  const [mode, setMode] = useState<AuthMode>(guestEntryAvailable ? 'guest' : 'signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [demoDays, setDemoDays] = useState<DemoDay[]>(INITIAL_DEMO_DAYS);
  const [activeDemoIdx, setActiveDemoIdx] = useState<number>(5); // Sáb 14 leading by default

  const authSheetRef = useAccessibleModal<HTMLDivElement>(
    authModalOpen,
    () => {
      if (!pendingInviteTitle) setAuthModalOpen(false);
    },
    { allowEscape: !pendingInviteTitle },
  );

  useEffect(() => {
    if (!guestEntryAvailable) return;
    setMode((current) => (current === 'signup' ? 'guest' : current));
  }, [guestEntryAvailable]);

  function openAuth(initialMode: AuthMode) {
    setMode(initialMode);
    setPasswordTouched(false);
    setError(null);
    setNotice(null);
    setAuthModalOpen(true);
  }

  function cycleDemoDay(index: number) {
    setActiveDemoIdx(index);
    setDemoDays((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (item.state === 'best') return item;
        if (item.state === 'empty') {
          return { ...item, state: 'ok', okCount: 1, maybeCount: 0, noCount: 0, note: 'Marcaste que puedes' };
        }
        if (item.state === 'ok') {
          return { ...item, state: 'maybe', okCount: Math.max(0, item.okCount - 1), maybeCount: item.maybeCount + 1, note: 'Marcaste tal vez' };
        }
        if (item.state === 'maybe') {
          return { ...item, state: 'blocked', maybeCount: Math.max(0, item.maybeCount - 1), noCount: item.noCount + 1, note: 'Marcaste que no puedes' };
        }
        return { ...item, state: 'empty', okCount: 0, maybeCount: 0, noCount: 0, note: undefined };
      }),
    );
  }

  const activeDay = demoDays[activeDemoIdx] ?? demoDays[5];

  async function handleGoogle() {
    // Con Google se puede crear cuenta desde la pestaña de registro: sin
    // aceptar Términos y Privacidad no se sale a Google. En «Ya tengo cuenta»
    // no se exige, porque es un inicio de sesión de una cuenta existente.
    if (mode === 'signup' && !consentAccepted) {
      setError('Acepta la Política de Privacidad y los Términos para continuar.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const api = await import('../lib/api');
      if (consentAccepted) api.markTermsAcceptancePending();
      await api.signInWithGoogle(pendingInvitePath || '/');
    } catch (err) {
      setError(friendlyErrorMessage(err));
      setBusy(false);
    }
  }

  /**
   * Guarda en el servidor la fecha y versión de los Términos aceptados.
   * Si falla (red, RLS), no bloqueamos el acceso: el dato se puede reintentar
   * en el próximo ingreso sin afectar la sesión.
   */
  async function recordTermsAcceptance() {
    try {
      await (await import('../lib/api')).acceptTerms(TERMS_VERSION);
    } catch {
      /* noop: la aceptación visual ya quedó registrada en el formulario */
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if ((mode === 'signup' || mode === 'guest') && displayName.trim().length < 2) {
      setError('Escribe tu nombre (mínimo 2 caracteres).');
      return;
    }

    if (mode !== 'guest' && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
      setError('Escribe un correo electrónico válido.');
      return;
    }

    if (mode === 'login' && password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (mode === 'signup') {
      const passwordProblem = validatePassword(password, { email, displayName });
      if (passwordProblem) {
        setError(passwordProblem);
        return;
      }
    }

    if ((mode === 'signup' || mode === 'magic' || mode === 'guest') && !consentAccepted) {
      setError('Acepta la Política de Privacidad y los Términos para continuar.');
      return;
    }

    if (IS_TURNSTILE_ENABLED && !captchaToken) {
      setError('Espera un segundo: falta completar la verificación anti-bots.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'guest') {
        if (displayName.trim().length < 2) {
          throw new Error('INVALID_NAME: Escribe tu nombre (mínimo 2 caracteres).');
        }
        await (await import('../lib/api')).signInAsGuest(displayName, captchaToken);
        await recordTermsAcceptance();
        onAuthSuccess();
      } else if (mode === 'login') {
        await (await import('../lib/api')).signInWithEmail(email, password, captchaToken);
        onAuthSuccess();
      } else if (mode === 'signup') {
        if (displayName.trim().length < 2) {
          throw new Error('INVALID_NAME: Escribe tu nombre (mínimo 2 caracteres).');
        }
        const session = await (await import('../lib/api')).signUpWithEmail(
          email,
          password,
          displayName,
          captchaToken,
        );
        if (session) {
          await recordTermsAcceptance();
          onAuthSuccess();
        } else {
          setNotice(
            'Cuenta creada. Revisa tu correo para confirmarla y vuelve a iniciar sesión.',
          );
        }
      } else if (mode === 'magic') {
        await (await import('../lib/api')).sendMagicLink(
          email,
          displayName,
          pendingInvitePath || '/',
          captchaToken,
        );
        setNotice(
          'Te enviamos un enlace directo de acceso a tu correo. Ábrelo desde este navegador.',
        );
      } else {
        await (await import('../lib/api')).sendPasswordResetEmail(email, captchaToken);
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
    const passwordNote =
      mode === 'signup' || mode === 'login'
        ? passwordFeedback({ value: password, touched: passwordTouched, mode, context: { email, displayName } })
        : null;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {pendingInviteTitle && (
          <div className="alert alert-ok">
            Te invitaron a <strong>{pendingInviteTitle}</strong>.{' '}
            {anonymousAllowed
              ? 'Entra en un toque con solo tu nombre o usa tu cuenta.'
              : 'Crea tu cuenta gratuita con tu correo para votar y que el grupo sepa qué días puedes.'}
          </div>
        )}

        {googleAllowed && mode !== 'reset' && (
          <button
            type="button"
            className="btn btn-secondary btn-lg"
            disabled={busy}
            onClick={handleGoogle}
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" style={{ marginRight: 10, verticalAlign: 'middle', flexShrink: 0 }}><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.75 3.27-8.1Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.56-2.77c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.84 14.11a6.61 6.61 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z"/><path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.54 10.54 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/></svg>Continuar con Google
          </button>
        )}

        {mode !== 'reset' ? (
          <div
            className="auth-tabs"
            style={{
              gridTemplateColumns: guestEntryAvailable ? 'repeat(4, 1fr)' : 'repeat(3, 1fr)',
            }}
            role="tablist"
          >
            {guestEntryAvailable && (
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

        <form noValidate onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {(mode === 'guest' || mode === 'signup' || mode === 'magic') && (
            <div className="field">
              <label htmlFor="auth-display-name" className="field-label">
                Tu nombre{' '}
                {mode === 'magic' && (
                  <span className="field-hint">(opcional si ya tienes cuenta)</span>
                )}
              </label>
              <input
                id="auth-display-name"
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
            </div>
          )}

          {mode !== 'guest' && (
            <div className="field">
              <label htmlFor="auth-email" className="field-label">
                Correo electrónico
              </label>
              <input
                id="auth-email"
                className="input"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
              />
            </div>
          )}

          {(mode === 'login' || mode === 'signup') && (
            <div className="field">
              <div className="field-label">
                <label htmlFor="auth-password">Contraseña</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    aria-label="Recuperar contraseña"
                    className="footer-link-btn text-link"
                    style={{ fontSize: 12, minHeight: 28, padding: '2px 4px' }}
                    onClick={() => {
                      setMode('reset');
                      setError(null);
                      setNotice(null);
                    }}
                  >
                    ¿La olvidaste?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                className="input"
                type="password"
                required
                minLength={8}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setPasswordTouched(true)}
                aria-describedby={passwordNote ? 'auth-password-note' : undefined}
                aria-invalid={passwordNote?.tone === 'error' ? true : undefined}
                placeholder="Mínimo 8 caracteres"
              />
            </div>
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

          {passwordNote && (
            <p
              className={`field-note is-${passwordNote.tone}`}
              id="auth-password-note"
              aria-live="polite"
            >
              {passwordNote.message}
            </p>
          )}

          <TurnstileWidget onToken={setCaptchaToken} />

          {error && (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="alert alert-ok" role="status">
              {notice}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
            {busy
              ? 'Procesando…'
              : mode === 'guest'
                ? 'Entrar como invitado y votar'
                : mode === 'signup'
                  ? 'Crear cuenta y empezar'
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
      {/* ─── HERO: EDITORIAL AGENDA IDENTITY ─── */}
      <section className="landing-hero">
        <div className="landing-copy">
          <p className="landing-eyebrow">Agenda grupal · Privada por enlace</p>

          <h1 className="landing-title">
            Pónganle fecha al próximo junte.
          </h1>

          <p className="landing-lead">
            Comparte un enlace, cada quien marca cuándo puede y el grupo confirma el día que mejor
            les queda. Después, acuerdan qué lleva cada persona.
          </p>

          <div className="landing-cta-block">
            <div className="landing-cta-row">
              <button
                type="button"
                className="btn btn-accent btn-lg"
                onClick={() => openAuth('signup')}
              >
                Crear calendario gratis
              </button>
              <button
                type="button"
                className="cta-secondary-link"
                onClick={() => openAuth('login')}
              >
                Ya tengo cuenta
              </button>
            </div>
            <p className="landing-note">
              Te pedirá crear una cuenta gratuita para guardar y administrar tus calendarios.{' '}
              {anonymousAllowed
                ? 'Quienes reciban tu enlace pueden entrar como invitados solo con su nombre.'
                : 'Quienes reciban tu enlace también entran con una cuenta gratuita (correo y contraseña) para votar.'}
            </p>
          </div>
        </div>

        {/* ─── AUTHENTIC INTERACTIVE CALENDAR SAMPLE ─── */}
        <div
          className="agenda-preview"
          aria-label="Ejemplo interactivo de un calendario grupal en Fechaya"
        >
          <div className="agenda-preview-head">
            <div>
              <span className="agenda-preview-month">{DEMO_MONTH.label}</span>
              <p className="agenda-preview-meta">6 integrantes · 20:00 · Zona Norte</p>
            </div>
            <span className="agenda-sample-tag">Ejemplo interactivo</span>
          </div>

          <div className="agenda-grid" role="group" aria-label="Días de muestra para probar votos">
            {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
              <div key={d} className="demo-dow">
                {d}
              </div>
            ))}
            {demoDays.map((item, idx) => {
              const isActive = idx === activeDemoIdx;
              const statusLabel =
                item.state === 'best'
                  ? `✓ ${item.okCount}/6`
                  : item.state === 'ok'
                    ? `✓ ${item.okCount}`
                    : item.state === 'maybe'
                      ? `~ ${item.maybeCount}`
                      : item.state === 'blocked'
                        ? `✕ ${item.noCount}`
                        : '';
              return (
                <button
                  key={item.day}
                  type="button"
                  className={`agenda-cell state-${item.state} ${isActive ? 'is-focused' : ''}`}
                  onClick={() => cycleDemoDay(idx)}
                  aria-label={`${item.weekday} ${item.day}: ${statusLabel || 'sin votos'}`}
                >
                  <span className="agenda-cell-num">{item.day}</span>
                  <span className="agenda-cell-mark">{statusLabel || '·'}</span>
                </button>
              );
            })}
          </div>

          <div className="agenda-readout">
            <div className="agenda-readout-main">
              <strong className="tabular-nums">
                {activeDay.weekday} {activeDay.day}
              </strong>
              <span>
                {activeDay.note
                  ? activeDay.note
                  : activeDay.state === 'empty'
                    ? 'Sin votos aún — tócalo para probar'
                    : `${activeDay.okCount} pueden · ${activeDay.maybeCount} tal vez · ${activeDay.noCount} no`}
              </span>
            </div>
            <span className="agenda-readout-hint">Toca cualquier día</span>
          </div>

          <div className="agenda-legend" aria-label="Leyenda de estados">
            <span className="agenda-legend-item">
              <span className="legend-swatch ok" aria-hidden="true" />✓ Puedo
            </span>
            <span className="agenda-legend-item">
              <span className="legend-swatch conflict" aria-hidden="true" />~ Tal vez
            </span>
            <span className="agenda-legend-item">
              <span className="legend-swatch no" aria-hidden="true" />✕ No puedo
            </span>
            <span className="agenda-legend-item">
              <span className="legend-swatch confirmed" aria-hidden="true" />
              Mejor fecha
            </span>
          </div>
        </div>
      </section>

      {/* ─── EDITORIAL 3-MOMENT PRODUCT JOURNEY (NO 3 CLONED CARDS) ─── */}
      <section className="landing-journey" aria-labelledby="journey-title">
        <header className="journey-header">
          <p className="landing-eyebrow">Cómo funciona</p>
          <h2 id="journey-title" className="journey-heading">
            De “¿cuándo nos vemos?” al plan armado.
          </h2>
        </header>

        {/* Moment 01 */}
        <article className="journey-row">
          <div className="journey-text">
            <span className="journey-step-num tabular-nums">01</span>
            <h3>Propones el rango y mandas un enlace</h3>
            <p>
              Defines el plan, los días posibles y una hora tentativa. Fechaya genera un enlace privado
              que pegas en tu grupo de WhatsApp: solo entran quienes tienen ese enlace.
            </p>
          </div>
          <div className="journey-artifact" aria-hidden="true">
            <div className="artifact-link-bar">
              <IconLock size={14} />
              <span className="artifact-url">fechaya.vercel.app/j/8f3a…c921</span>
              <span className="artifact-pill">Privado</span>
            </div>
            <div className="artifact-meta-row">
              <span className="icon-inline">
                <IconCalendar size={14} /> Vie – Dom · Fin de semana
              </span>
              <span>Solo con invitación</span>
            </div>
          </div>
        </article>

        {/* Moment 02 */}
        <article className="journey-row is-reversed">
          <div className="journey-text">
            <span className="journey-step-num tabular-nums">02</span>
            <h3>Cada quien vota y avisa si un día no puede</h3>
            <p>
              Con un toque marcas <strong>Puedo (✓)</strong>, <strong>Tal vez (~)</strong> o{' '}
              <strong>No puedo (✕)</strong>. Si tienes un compromiso, dejas el motivo en la casilla
              para que el grupo entienda por qué ese día no conviene.
            </p>
          </div>
          <div className="journey-artifact" aria-hidden="true">
            <div className="artifact-vote-row">
              <div>
                <strong>Sáb 14</strong>
                <span className="artifact-sub">Todos coinciden · listo para confirmar</span>
              </div>
              <span className="badge badge-ok">✓ 6/6</span>
            </div>
            <div className="artifact-vote-row">
              <div>
                <strong>Jue 12</strong>
                <span className="artifact-sub">Vale: “Viaje de trabajo hasta el viernes”</span>
              </div>
              <span className="badge badge-danger">✕ 1</span>
            </div>
          </div>
        </article>

        {/* Moment 03 — Full-width structured band */}
        <article className="journey-band">
          <div className="journey-band-copy">
            <span className="journey-step-num tabular-nums">03</span>
            <h3>Confirman la fecha, reparten qué llevar y cierran el plan</h3>
            <p>
              Cuando definen el día, organizan la lista en dos columnas —lo que lleva cada persona y
              lo que se reparte por cupos— y pueden llevar la vaquita en el mismo lugar.
            </p>
            <ul className="journey-exports">
              <li>Resumen corto y ordenado listo para pegar en WhatsApp</li>
              <li>Tarjeta visual en PNG con fecha, hora y lugar</li>
              <li>Exportación directa a Google Calendar o archivo .ics</li>
            </ul>
          </div>

          <div className="journey-band-visual" aria-hidden="true">
            <div className="artifact-bring-col">
              <span className="artifact-col-head">Para todos</span>
              <div className="artifact-check-row is-done">
                <IconCheckSquare size={14} />
                <span>Abrigo</span>
                <span className="artifact-who">4/6</span>
              </div>
              <div className="artifact-check-row">
                <IconCheckSquare size={14} />
                <span>Vaso propio</span>
                <span className="artifact-who">Faltan 2</span>
              </div>
            </div>
            <div className="artifact-bring-col">
              <span className="artifact-col-head">¿Quién trae qué?</span>
              <div className="artifact-check-row is-done">
                <IconLock size={13} />
                <span>Carbón y hielo</span>
                <span className="artifact-who">Leo</span>
              </div>
              <div className="artifact-check-row">
                <IconCheckSquare size={14} />
                <span>Bebidas</span>
                <span className="artifact-who">Libre</span>
              </div>
            </div>
          </div>
        </article>
      </section>

      {authModalOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !pendingInviteTitle) {
              setAuthModalOpen(false);
            }
          }}
        >
          <div
            ref={authSheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            tabIndex={-1}
            className="modal-sheet modal-sheet-sm"
          >
            <div className="modal-header">
              <div>
                <h2 id="auth-modal-title" className="modal-title">
                  {mode === 'guest'
                    ? 'Entrar como invitado'
                    : mode === 'signup'
                      ? 'Crea tu cuenta gratis'
                      : mode === 'login'
                        ? 'Iniciar sesión'
                        : mode === 'magic'
                          ? 'Acceso por correo'
                          : 'Recuperar contraseña'}
                </h2>
                {mode === 'signup' && (
                  <p style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 4 }}>
                    Así podrás crear, editar y confirmar tus calendarios cuando quieras.
                  </p>
                )}
              </div>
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
