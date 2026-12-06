import { useState } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { upgradeGuestAccount } from '../lib/api';
import { GUEST_SESSION_WARNING } from '../lib/guestAccess';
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
