import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  HelpCircle,
  Lock,
  Mail,
  MessageSquareText,
  Sparkles,
  X,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { extractInviteCode, friendlyErrorMessage } from '../lib/security';
import { sendMagicLink, sendPasswordResetEmail, signInWithEmail, signUpWithEmail } from '../lib/api';

import type { LegalDocKind } from './LegalPageView';

interface AuthViewProps {
  pendingInviteCode?: string | null;
  pendingInviteTitle?: string | null;
  pendingInviteError?: string | null;
  pendingInviteLoading?: boolean;
  onAuthenticated: () => void;
  onOpenInviteCode: (code: string) => void;
  onClearInvite?: () => void;
  onOpenLegal?: (doc: LegalDocKind) => void;
}

type AuthMode = 'login' | 'signup' | 'magic' | 'reset';

interface SpecimenDay {
  day: string;
  label: string;
  state: 'go' | 'block' | 'empty';
  count: string;
  pending?: string;
  note?: string;
}

const INITIAL_SPECIMEN: SpecimenDay[] = [
  { day: 'Vie 12', label: 'Todos pueden', state: 'go', count: '4/4 ✓', pending: '0 sin resp.' },
  {
    day: 'Sáb 13',
    label: 'Conflicto',
    state: 'block',
    count: '3✓ · 1✕',
    pending: '0 sin resp.',
    note: 'Mateo: Graduación de la promo',
  },
  { day: 'Dom 14', label: 'Pueden 3', state: 'go', count: '3✓ · 1?', pending: '1 sin responder' },
  { day: 'Vie 19', label: 'Sin votos', state: 'empty', count: '4 sin resp.', pending: 'Nadie votó aún' },
];

export function AuthView({
  pendingInviteCode,
  pendingInviteTitle,
  pendingInviteError,
  pendingInviteLoading,
  onAuthenticated,
  onOpenInviteCode,
  onClearInvite,
  onOpenLegal,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(pendingInviteCode ? 'signup' : 'login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const [specimen, setSpecimen] = useState<SpecimenDay[]>(INITIAL_SPECIMEN);
  const [activeSpecimenIdx, setActiveSpecimenIdx] = useState<number>(1);

  const toggleSpecimenDay = (idx: number) => {
    setActiveSpecimenIdx(idx);
    setSpecimen((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (item.state === 'empty') {
          return {
            ...item,
            state: 'go',
            label: 'Puedo',
            count: '1✓ · 3?',
            pending: '3 sin responder',
            note: undefined,
          };
        }
        if (item.state === 'go') {
          return {
            ...item,
            state: 'block',
            label: 'Alguien no puede',
            count: '3✓ · 1✕',
            pending: '0 sin resp.',
            note: item.note ?? 'Motivo anotado: "Tenemos nuestra graduación"',
          };
        }
        return {
          ...item,
          state: 'go',
          label: 'Todos pueden',
          count: '4/4 ✓',
          pending: '0 sin resp.',
          note: undefined,
        };
      }),
    );
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setInfoMessage(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await sendPasswordResetEmail(email);
        setInfoMessage(
          'Si existe una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña. Revisa tu bandeja o spam.',
        );
      } catch (err) {
        setError(friendlyErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'magic') {
      if (displayName.trim().length > 0 && displayName.trim().length < 2) {
        setError('Escribe al menos 2 letras para tu nombre (o déjalo vacío si ya tienes cuenta).');
        return;
      }
      setSubmitting(true);
      try {
        const redirectPath = pendingInviteCode ? `/j/${pendingInviteCode}` : '/';
        await sendMagicLink(email, displayName, redirectPath);
        setInfoMessage(
          '¡Enlace mágico enviado! Abre el correo desde este navegador para entrar al instante sin contraseña.',
        );
      } catch (err) {
        setError(friendlyErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (displayName.trim().length < 2) {
        setError('Escribe tu nombre (mínimo 2 letras) para que tus amigos te reconozcan.');
        return;
      }
      if (password.length < 8) {
        setError('Usa una contraseña de al menos 8 caracteres.');
        return;
      }
      if (!acceptedPolicies) {
        setError('Debes aceptar la Política de Privacidad y los Términos de uso para crear tu cuenta.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await signUpWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
      onAuthenticated();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenCode = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = extractInviteCode(inviteInput);
    if (!code) {
      setError('Pega un enlace de invitación válido o un código de 24 caracteres.');
      return;
    }
    onOpenInviteCode(code);
  };

  const activeSpecimen = specimen[activeSpecimenIdx];

  return (
    <div className="auth-page">
      <section className="auth-editorial" aria-label="Cómo funciona Junte">
        <div>
          <div className="brand-link">
            <BrandMark size={26} />
            <span>Junte</span>
            <span className="brand-sub">Agenda de grupo</span>
          </div>

          <div style={{ marginTop: 'var(--s-6)' }}>
            <h1 className="auth-headline">
              Acuerden el día sin cien mensajes en el chat.
            </h1>
            <p className="auth-lead">
              Crea un junte con asunto, plan y lista de qué llevar. Comparte el enlace privado
              con tus amigos y marquen qué días pueden (✓) o no pueden (✕), diferenciando siempre
              a quienes todavía no respondieron.
            </p>
          </div>

          <div className="specimen-box" aria-label="Vista previa interactiva del calendario">
            <div className="specimen-header">
              <div>
                <div className="eyebrow">Prueba el funcionamiento</div>
                <div className="specimen-title">Asado de cierre de semestre</div>
              </div>
              <span className="stamp">Regla: rojo si 1+ ✕</span>
            </div>

            <div className="specimen-grid">
              {specimen.map((item, idx) => (
                <button
                  key={item.day}
                  type="button"
                  onClick={() => toggleSpecimenDay(idx)}
                  className={`specimen-day ${
                    item.state === 'go'
                      ? 'state-go'
                      : item.state === 'block'
                        ? 'state-block'
                        : ''
                  }`}
                  style={
                    activeSpecimenIdx === idx
                      ? { boxShadow: 'inset 0 0 0 1.5px var(--ink)' }
                      : undefined
                  }
                >
                  <div className="specimen-day-num">
                    <span>{item.day}</span>
                    {item.state === 'go' && <Check size={13} strokeWidth={2.2} aria-label="Disponible" />}
                    {item.state === 'block' && <X size={13} strokeWidth={2.2} aria-label="Conflicto" />}
                    {item.state === 'empty' && <HelpCircle size={12} strokeWidth={1.8} aria-label="Sin respuesta" />}
                  </div>
                  <div className="specimen-day-meta">{item.count}</div>
                </button>
              ))}
            </div>

            <div className="specimen-note">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <MessageSquareText size={13} strokeWidth={1.75} />
                {activeSpecimen.note
                  ? activeSpecimen.note
                  : activeSpecimen.state === 'go'
                    ? `${activeSpecimen.day}: ${activeSpecimen.count} (${activeSpecimen.pending ?? 'sin conflictos'}).`
                    : `${activeSpecimen.day}: sin votos todavía (nadie marcó aún). Toca para probar.`}
              </span>
              <span className="font-mono" style={{ flexShrink: 0 }}>
                {activeSpecimen.day}
              </span>
            </div>
          </div>
        </div>

        <dl className="auth-rules-list">
          <div className="auth-rule-item">
            <dt>01 · Reglas claras (✓ / ✕ / ?)</dt>
            <dd>
              El dueño elige si basta 1 &ldquo;no puedo&rdquo; (✕) para pintar rojo o mostrar conflicto parcial,
              siempre separando a quienes aún no votaron (?).
            </dd>
          </div>
          <div className="auth-rule-item">
            <dt>02 · Motivos y checklist</dt>
            <dd>
              Anota causas importantes (viajes, graduaciones) y marca en un toque qué llevas de la lista del organizador.
            </dd>
          </div>
          <div className="auth-rule-item">
            <dt>03 · Enlaces privados revocables</dt>
            <dd>
              Solo quienes tienen el enlace entran al junte; el dueño puede revocarlo para nuevos ingresos en un clic.
            </dd>
          </div>
        </dl>
      </section>

      <main className="auth-panel">
        <div className="auth-panel-inner">
          {pendingInviteCode && pendingInviteError && (
            <div className="alert-bar" role="alert" style={{ marginBottom: 'var(--s-4)', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Enlace inválido o revocado</strong>
                  <div style={{ marginTop: 2 }}>{pendingInviteError}</div>
                </div>
              </div>
              {onClearInvite && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={onClearInvite}
                >
                  Quitar enlace y continuar sin invitación
                </button>
              )}
            </div>
          )}

          {pendingInviteCode && !pendingInviteError && (
            <div className="alert-bar alert-bar-info" style={{ marginBottom: 'var(--s-4)' }}>
              <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Invitación recibida</strong>
                <div style={{ marginTop: 2 }}>
                  {pendingInviteLoading
                    ? 'Verificando enlace del junte...'
                    : pendingInviteTitle
                      ? `Entra o crea tu cuenta en segundos para votar en "${pendingInviteTitle}".`
                      : 'Inicia sesión o crea tu cuenta en segundos para entrar al junte.'}
                </div>
              </div>
            </div>
          )}

          <div className="eyebrow">
            {mode === 'reset'
              ? 'Recuperar acceso'
              : mode === 'magic'
                ? 'Acceso rápido sin clave'
                : 'Acceso privado'}
          </div>
          <h2 className="font-serif" style={{ fontSize: '1.6rem', fontWeight: 500, marginTop: 4 }}>
            {mode === 'login'
              ? 'Entra a tu agenda'
              : mode === 'signup'
                ? 'Crea tu cuenta en segundos'
                : mode === 'magic'
                  ? 'Entra con enlace al correo'
                  : 'Restablece tu contraseña'}
          </h2>

          {mode !== 'reset' ? (
            <div className="auth-tabs" role="tablist" aria-label="Tipo de acceso">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={`auth-tab ${mode === 'login' ? 'is-active' : ''}`}
                onClick={() => switchMode('login')}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                className={`auth-tab ${mode === 'signup' ? 'is-active' : ''}`}
                onClick={() => switchMode('signup')}
              >
                Crear cuenta
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'magic'}
                className={`auth-tab ${mode === 'magic' ? 'is-active' : ''}`}
                onClick={() => switchMode('magic')}
                title="Recibe un enlace en tu correo para entrar sin contraseña"
              >
                Sin clave
              </button>
            </div>
          ) : (
            <div style={{ marginTop: 'var(--s-3)', marginBottom: 'var(--s-4)' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ paddingLeft: 0 }}
                onClick={() => switchMode('login')}
              >
                <ArrowLeft size={14} />
                Volver a iniciar sesión
              </button>
            </div>
          )}

          {error && (
            <div className="alert-bar" role="alert" style={{ marginBottom: 'var(--s-4)' }}>
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div className="alert-bar alert-bar-info" role="status" style={{ marginBottom: 'var(--s-4)' }}>
              <Mail size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{infoMessage}</span>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            {(mode === 'signup' || mode === 'magic') && (
              <div className="field">
                <label className="field-label" htmlFor="auth-name">
                  Tu nombre o apodo
                  <span className="field-hint">
                    {mode === 'magic' ? 'Opcional si ya tienes cuenta' : 'Visible para tus amigos'}
                  </span>
                </label>
                <input
                  id="auth-name"
                  className="input"
                  type="text"
                  autoComplete="name"
                  required={mode === 'signup'}
                  minLength={mode === 'signup' ? 2 : undefined}
                  maxLength={48}
                  placeholder="Ej. Camila, Mateo..."
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="auth-email">
                Correo electrónico
              </label>
              <input
                id="auth-email"
                className="input"
                type="email"
                autoComplete="email"
                required
                placeholder="tu@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {(mode === 'login' || mode === 'signup') && (
              <div className="field">
                <label className="field-label" htmlFor="auth-password">
                  Contraseña
                  {mode === 'signup' ? (
                    <span className="field-hint">Mínimo 8 caracteres</span>
                  ) : (
                    <button
                      type="button"
                      className="auth-inline-link"
                      onClick={() => switchMode('reset')}
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  )}
                </label>
                <input
                  id="auth-password"
                  className="input"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  required
                  minLength={mode === 'signup' ? 8 : 6}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}

            {mode === 'signup' && (
              <label className="consent-check" htmlFor="accept-policies">
                <input
                  id="accept-policies"
                  type="checkbox"
                  checked={acceptedPolicies}
                  onChange={(e) => setAcceptedPolicies(e.target.checked)}
                />
                <span>
                  Acepto la{' '}
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={() => onOpenLegal?.('privacidad')}
                  >
                    Política de Privacidad
                  </button>{' '}
                  y los{' '}
                  <button
                    type="button"
                    className="auth-inline-link"
                    onClick={() => onOpenLegal?.('terminos')}
                  >
                    Términos de uso
                  </button>{' '}
                  (tu correo no es visible para otros miembros).
                </span>
              </label>
            )}

            {mode === 'magic' && (
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.5 }}>
                Te enviamos un enlace directo de un solo uso a tu correo para entrar sin inventar contraseña.
                Al continuar aceptas nuestra{' '}
                <button
                  type="button"
                  className="auth-inline-link"
                  onClick={() => onOpenLegal?.('privacidad')}
                >
                  Política de Privacidad
                </button>.
              </p>
            )}

            {mode === 'reset' && (
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.5 }}>
                Escribe tu correo registrado y te mandaremos un enlace seguro para elegir una nueva contraseña.
              </p>
            )}

            <button className="btn btn-primary" type="submit" disabled={submitting}>
              {submitting
                ? 'Enviando...'
                : mode === 'login'
                  ? 'Entrar a Junte'
                  : mode === 'signup'
                    ? 'Crear cuenta y entrar'
                    : mode === 'magic'
                      ? 'Enviar enlace mágico'
                      : 'Enviar enlace de recuperación'}
              {!submitting && (mode === 'magic' ? <Sparkles size={15} /> : <ArrowRight size={15} />)}
            </button>
          </form>

          {!pendingInviteCode && (
            <div className="auth-divider">
              <form onSubmit={handleOpenCode} className="field">
                <label className="field-label" htmlFor="direct-invite">
                  ¿Te pasaron un enlace o código?
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="direct-invite"
                    className="input"
                    type="text"
                    placeholder="Pega el enlace o código de 24 letras"
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                  />
                  <button className="btn btn-secondary" type="submit">
                    Ver
                  </button>
                </div>
              </form>
            </div>
          )}

          {onOpenLegal && (
            <footer className="auth-legal-links" aria-label="Información legal">
              <button type="button" onClick={() => onOpenLegal('privacidad')}>
                Privacidad
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => onOpenLegal('terminos')}>
                Términos
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => onOpenLegal('soporte')}>
                Soporte
              </button>
            </footer>
          )}
        </div>
      </main>
    </div>
  );
}
