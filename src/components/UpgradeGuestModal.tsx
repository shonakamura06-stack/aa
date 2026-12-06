import { useEffect, useState } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { linkGoogleToGuest, upgradeGuestAccount } from '../lib/api';
import { fetchAuthProviders } from '../lib/authProviders';
import { GUEST_SESSION_WARNING } from '../lib/guestAccess';
import {
  GOOGLE_LINK_ENABLED,
  GOOGLE_LINK_MESSAGES,
  GOOGLE_LINK_UNAVAILABLE_NOTICE,
  canOfferGoogleLink,
  classifyGoogleLinkError,
  readOAuthReturnError,
} from '../lib/googleLinking';
import { friendlyErrorMessage } from '../lib/security';

interface UpgradeGuestModalProps {
  onUpgraded: () => void;
  onClose: () => void;
}

export function UpgradeGuestModal({ onUpgraded, onClose }: UpgradeGuestModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [googleProvider, setGoogleProvider] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);
  const googleAvailable = canOfferGoogleLink({
    flagEnabled: GOOGLE_LINK_ENABLED,
    googleProvider,
  });

  // Al volver de Google, Supabase deja el error en la URL (query o hash). Se
  // muestra una vez y no se toca la sesión: nada de fusiones automáticas.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const returned = readOAuthReturnError(window.location.href);
    if (!returned) return;
    setGoogleNotice(GOOGLE_LINK_MESSAGES[classifyGoogleLinkError(returned)]);
  }, []);

  useEffect(() => {
    let alive = true;
    void fetchAuthProviders().then((providers) => {
      if (alive) setGoogleProvider(providers.google);
    });
    return () => {
      alive = false;
    };
  }, []);

  async function handleLinkGoogle() {
    setError(null);
    setGoogleNotice(null);
    setBusy(true);
    try {
      // En web esto redirige a Google; al volver, el error (si lo hay) aparece
      // en la URL y lo lee el efecto de arriba.
      await linkGoogleToGuest(window.location.pathname || '/');
    } catch (err) {
      setGoogleNotice(GOOGLE_LINK_MESSAGES[classifyGoogleLinkError(err as never)]);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await upgradeGuestAccount(email, password);
      setDone(true);
      onUpgraded();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const sheetRef = useAccessibleModal<HTMLFormElement>(true, onClose);

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        ref={sheetRef}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-guest-title"
        tabIndex={-1}
        className="modal-sheet modal-sheet-sm"
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <div>
            <p className="section-kicker">Guardar tu acceso</p>
            <h2 id="upgrade-guest-title" className="modal-title">
              Convierte tu sesión en cuenta
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={onClose}
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          {done ? (
            <div className="alert alert-ok">
              Listo. Tu correo y contraseña quedaron vinculados a tus juntes y votos actuales. Revisa
              tu bandeja si te pide confirmar el correo.
            </div>
          ) : (
            <>
              <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)' }}>
                Mantendrás todos tus votos y grupos actuales, y podrás volver a entrar desde
                cualquier dispositivo.
              </p>
              <div className="alert alert-warn" role="status">
                {GUEST_SESSION_WARNING}
              </div>

              {googleAvailable && (
                <div className="stack-sm">
                  <button
                    type="button"
                    className="btn btn-secondary btn-block btn-sm"
                    onClick={handleLinkGoogle}
                    disabled={busy}
                  >
                    Vincular Google a esta sesión
                  </button>
                  <p className="field-hint">
                    Se vincula a esta misma sesión: conservas tus votos. Si ese Google ya tiene
                    cuenta, no fusionamos nada y te lo decimos.
                  </p>
                </div>
              )}

              {!googleAvailable && googleProvider && (
                <p className="field-hint">{GOOGLE_LINK_UNAVAILABLE_NOTICE}</p>
              )}

              {googleNotice && (
                <div className="alert alert-warn" role="status">
                  {googleNotice}
                </div>
              )}

              <label className="field">
                <span className="field-label">Correo electrónico</span>
                <input
                  className="input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                />
              </label>

              <label className="field">
                <span className="field-label">Contraseña</span>
                <input
                  className="input"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                />
              </label>

              {error && <div className="alert alert-danger">{error}</div>}
            </>
          )}
        </div>

        <div className="modal-footer">
          {done ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
              Continuar
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                Ahora no
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {busy ? 'Guardando…' : 'Guardar cuenta'}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
