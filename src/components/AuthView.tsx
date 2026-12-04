import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, Lock, MessageSquareText, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { extractInviteCode, friendlyErrorMessage } from '../lib/security';
import { signInWithEmail, signUpWithEmail } from '../lib/api';

interface AuthViewProps {
  pendingInviteCode?: string | null;
  pendingInviteTitle?: string | null;
  onAuthenticated: () => void;
  onOpenInviteCode: (code: string) => void;
}

interface SpecimenDay {
  day: string;
  label: string;
  state: 'go' | 'block' | 'empty';
  count: string;
  note?: string;
}

const INITIAL_SPECIMEN: SpecimenDay[] = [
  { day: 'Vie 12', label: 'Puedo', state: 'go', count: '4/4 ✓' },
  { day: 'Sáb 13', label: 'Conflicto', state: 'block', count: '3✓ · 1✕', note: 'Mateo: Graduación de la promo' },
  { day: 'Dom 14', label: 'Puedo', state: 'go', count: '3/4 ✓' },
  { day: 'Vie 19', label: 'Sin votos', state: 'empty', count: '0 votos' },
];

export function AuthView({
  pendingInviteCode,
  pendingInviteTitle,
  onAuthenticated,
  onOpenInviteCode,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'signup'>(pendingInviteCode ? 'signup' : 'login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [specimen, setSpecimen] = useState<SpecimenDay[]>(INITIAL_SPECIMEN);
  const [activeSpecimenIdx, setActiveSpecimenIdx] = useState<number>(1);

  const toggleSpecimenDay = (idx: number) => {
    setActiveSpecimenIdx(idx);
    setSpecimen((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (item.state === 'empty') {
          return { ...item, state: 'go', label: 'Puedo', count: '1✓', note: undefined };
        }
        if (item.state === 'go') {
          return {
            ...item,
            state: 'block',
            label: 'Alguien no puede',
            count: '3✓ · 1✕',
            note: item.note ?? 'Doble clic: "Tenemos nuestra graduación"',
          };
        }
        return { ...item, state: 'go', label: 'Todos pueden', count: '4/4 ✓', note: undefined };
      }),
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'signup') {
      if (displayName.trim().length < 2) {
        setError('Escribe tu nombre (mínimo 2 letras) para que tus amigos te reconozcan.');
        return;
      }
      if (password.length < 8) {
        setError('Usa una contraseña de al menos 8 caracteres.');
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
              Crea un junte con asunto y plan, comparte el enlace privado con tus amigos y
              marquen en el calendario digital qué días pueden. Si alguien no puede, se pinta
              en rojo y con doble clic explica el motivo al grupo.
            </p>
          </div>

          <div className="specimen-box" aria-label="Vista previa interactiva del calendario">
            <div className="specimen-header">
              <div>
                <div className="eyebrow">Prueba el funcionamiento</div>
                <div className="specimen-title">Asado de cierre de semestre</div>
              </div>
              <span className="stamp">Toca un día</span>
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
                    {item.state === 'go' && <Check size={13} strokeWidth={2} />}
                    {item.state === 'block' && <X size={13} strokeWidth={2} />}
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
                    ? `${activeSpecimen.day}: libre para el grupo, sin conflictos.`
                    : `${activeSpecimen.day}: toca otra vez para marcar que puedes.`}
              </span>
              <span className="font-mono" style={{ flexShrink: 0 }}>
                {activeSpecimen.day}
              </span>
            </div>
          </div>
        </div>

        <dl className="auth-rules-list">
          <div className="auth-rule-item">
            <dt>01 · Verde a Rojo</dt>
            <dd>Cada día disponible suma en verde; si alguien no puede, pasa a rojo según las reglas del dueño.</dd>
          </div>
          <div className="auth-rule-item">
            <dt>02 · Doble clic con motivo</dt>
            <dd>Anota causas importantes para todo el grupo, como graduaciones, viajes o exámenes.</dd>
          </div>
          <div className="auth-rule-item">
            <dt>03 · Enlaces privados</dt>
            <dd>Solo quienes tienen el enlace entran al junte; el dueño puede revocarlo en un clic.</dd>
          </div>
        </dl>
      </section>

      <main className="auth-panel">
        <div className="auth-panel-inner">
          {pendingInviteCode && (
            <div className="alert-bar alert-bar-info" style={{ marginBottom: 'var(--s-4)' }}>
              <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Invitación recibida</strong>
                <div style={{ marginTop: 2 }}>
                  {pendingInviteTitle
                    ? `Inicia sesión o crea tu nombre para acordar día en "${pendingInviteTitle}".`
                    : 'Inicia sesión o crea tu cuenta en segundos para entrar al junte.'}
                </div>
              </div>
            </div>
          )}

          <div className="eyebrow">Acceso privado</div>
          <h2 className="font-serif" style={{ fontSize: '1.6rem', fontWeight: 500, marginTop: 4 }}>
            {mode === 'login' ? 'Entra a tu agenda' : 'Crea tu cuenta en segundos'}
          </h2>

          <div className="auth-tabs" role="tablist" aria-label="Tipo de acceso">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-tab ${mode === 'login' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-tab ${mode === 'signup' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
            >
              Crear cuenta
            </button>
          </div>

          {error && (
            <div className="alert-bar" role="alert" style={{ marginBottom: 'var(--s-4)' }}>
              <span>{error}</span>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'signup' && (
              <div className="field">
                <label className="field-label" htmlFor="auth-name">
                  Tu nombre o apodo
                  <span className="field-hint">Visible para tus amigos</span>
                </label>
                <input
                  id="auth-name"
                  className="input"
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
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

            <div className="field">
              <label className="field-label" htmlFor="auth-password">
                Contraseña
                {mode === 'signup' && <span className="field-hint">Mínimo 8 caracteres</span>}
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

            <button className="btn btn-primary" type="submit" disabled={submitting}>
              {submitting
                ? 'Verificando...'
                : mode === 'login'
                  ? 'Entrar a Junte'
                  : 'Crear cuenta y entrar'}
              {!submitting && <ArrowRight size={15} />}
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
        </div>
      </main>
    </div>
  );
}
