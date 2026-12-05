import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Check, KeyRound, LogOut, Plus, UserCog, X } from 'lucide-react';
import { supabase } from './lib/supabase';
import {
  createJunte,
  fetchMyJuntes,
  fetchMyProfile,
  getCurrentSession,
  getJuntePreviewByCode,
  joinJunteByCode,
  signOut,
  updateMyPassword,
  updateMyProfile,
  type CreateJunteInput,
} from './lib/api';
import { extractInviteCode, friendlyErrorMessage, isValidInviteCode } from './lib/security';
import type { AvatarTone, JunteListItem, JuntePreview, Profile } from './types';
import { Avatar, BrandMark } from './components/BrandMark';
import { AuthView } from './components/AuthView';
import { CreateJunteModal } from './components/CreateJunteModal';
import { DashboardView } from './components/DashboardView';
import { InviteLandingView } from './components/InviteLandingView';
import { JunteWorkspaceView } from './components/JunteWorkspaceView';

type RouteState =
  | { kind: 'dashboard' }
  | { kind: 'junte'; junteId: string }
  | { kind: 'invite'; code: string };

interface ToastItem {
  id: number;
  message: string;
  isError?: boolean;
}

const AVATAR_TONES: Array<{ value: AvatarTone; label: string }> = [
  { value: 'olive', label: 'Oliva' },
  { value: 'terracotta', label: 'Terracota' },
  { value: 'ochre', label: 'Ocre' },
  { value: 'slate', label: 'Pizarra' },
  { value: 'plum', label: 'Ciruela' },
  { value: 'pine', label: 'Pino' },
];

function parseRouteFromLocation(): RouteState {
  const path = window.location.pathname;
  const inviteMatch = path.match(/^\/j\/([a-fA-F0-9]{24})\/?$/);
  if (inviteMatch && isValidInviteCode(inviteMatch[1])) {
    return { kind: 'invite', code: inviteMatch[1].toLowerCase() };
  }

  const junteMatch = path.match(/^\/junte\/([0-9a-fA-F-]{36})\/?$/);
  if (junteMatch) {
    return { kind: 'junte', junteId: junteMatch[1].toLowerCase() };
  }

  // Fallback query param ?j=<code>
  const params = new URLSearchParams(window.location.search);
  const queryCode = extractInviteCode(params.get('j') ?? '');
  if (queryCode) {
    return { kind: 'invite', code: queryCode };
  }

  return { kind: 'dashboard' };
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [route, setRoute] = useState<RouteState>(() => parseRouteFromLocation());

  const [juntes, setJuntes] = useState<JunteListItem[]>([]);
  const [loadingJuntes, setLoadingJuntes] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);

  const [invitePreview, setInvitePreview] = useState<JuntePreview | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, isError = false) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, isError }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const navigate = useCallback((next: RouteState) => {
    setRoute(next);
    const targetPath =
      next.kind === 'dashboard'
        ? '/'
        : next.kind === 'junte'
          ? `/junte/${next.junteId}`
          : `/j/${next.code}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  // Browser back/forward sync
  useEffect(() => {
    const onPopState = () => setRoute(parseRouteFromLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Auth session bootstrap & subscription
  useEffect(() => {
    let mounted = true;
    getCurrentSession()
      .then((sess) => {
        if (mounted) {
          setSession(sess);
          setAuthReady(true);
        }
      })
      .catch(() => {
        if (mounted) setAuthReady(true);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
      if (event === 'PASSWORD_RECOVERY') {
        setShowRecoveryModal(true);
      }
      if (event === 'SIGNED_OUT') {
        // Clear all client-side user state to prevent cross-account leakage
        setProfile(null);
        setJuntes([]);
        setShowCreateModal(false);
        setShowProfileModal(false);
        setShowRecoveryModal(false);
        setInvitePreview(null);
        setInviteError(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Load user profile & dashboard juntes when signed in (clears old account state immediately on user change)
  const refreshDashboard = useCallback(
    async (userId: string) => {
      setLoadingJuntes(true);
      try {
        const [prof, list] = await Promise.all([fetchMyProfile(userId), fetchMyJuntes(userId)]);
        setProfile(prof);
        setJuntes(list);
      } catch (err) {
        notify(friendlyErrorMessage(err), true);
      } finally {
        setLoadingJuntes(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    setProfile(null);
    setJuntes([]);
    if (!session?.user?.id) {
      return;
    }
    void refreshDashboard(session.user.id);
  }, [session?.user?.id, refreshDashboard]);

  // Load invite preview whenever route is /j/:code
  useEffect(() => {
    if (route.kind !== 'invite') {
      setInvitePreview(null);
      setInviteError(null);
      setLoadingInvite(false);
      return;
    }

    let cancelled = false;
    setLoadingInvite(true);
    setInviteError(null);

    getJuntePreviewByCode(route.code)
      .then((preview) => {
        if (!cancelled) setInvitePreview(preview);
      })
      .catch((err) => {
        if (!cancelled) {
          setInvitePreview(null);
          setInviteError(friendlyErrorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInvite(false);
      });

    return () => {
      cancelled = true;
    };
  }, [route, session?.user?.id]);

  const handleCreateJunte = async (input: CreateJunteInput) => {
    const created = await createJunte(input);
    setShowCreateModal(false);
    notify('Junte publicado. Comparte el enlace privado con tus amigos.');
    if (session?.user?.id) {
      void refreshDashboard(session.user.id);
    }
    navigate({ kind: 'junte', junteId: created.id });
  };

  const handleJoinInvite = async () => {
    if (route.kind !== 'invite') return;
    if (!session?.user) {
      notify('Inicia sesión primero para entrar al calendario.');
      return;
    }
    try {
      const junteId = await joinJunteByCode(route.code);
      notify('¡Listo! Ya estás dentro del junte.');
      void refreshDashboard(session.user.id);
      navigate({ kind: 'junte', junteId });
    } catch (err) {
      notify(friendlyErrorMessage(err), true);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      setProfile(null);
      setJuntes([]);
      setShowCreateModal(false);
      setShowProfileModal(false);
      setShowRecoveryModal(false);
      navigate({ kind: 'dashboard' });
      notify('Sesión cerrada.');
    } catch (err) {
      notify(friendlyErrorMessage(err), true);
    }
  };

  if (!authReady) {
    return (
      <div className="loading-center" style={{ minHeight: '100dvh' }}>
        <BrandMark size={28} />
        <div className="spinner" />
      </div>
    );
  }

  // Unauthenticated state
  if (!session?.user) {
    return (
      <>
        <AuthView
          pendingInviteCode={route.kind === 'invite' ? route.code : null}
          pendingInviteTitle={invitePreview?.title ?? null}
          pendingInviteError={route.kind === 'invite' ? inviteError : null}
          pendingInviteLoading={route.kind === 'invite' ? loadingInvite : false}
          onAuthenticated={() => {
            notify('Bienvenido a Junte.');
          }}
          onOpenInviteCode={(code) => navigate({ kind: 'invite', code })}
          onClearInvite={() => navigate({ kind: 'dashboard' })}
        />
        <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
      </>
    );
  }

  const displayName =
    profile?.display_name ||
    (session.user.user_metadata?.display_name as string | undefined) ||
    session.user.email?.split('@')[0] ||
    'Amigo';

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand-link"
            onClick={() => {
              navigate({ kind: 'dashboard' });
              void refreshDashboard(session.user.id);
            }}
          >
            <BrandMark size={23} />
            <span>Junte</span>
            <span className="brand-sub">Agenda de grupo</span>
          </button>

          <div className="topbar-actions">
            {route.kind !== 'dashboard' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowCreateModal(true)}
              >
                <Plus size={14} />
                Nuevo junte
              </button>
            )}

            <button
              type="button"
              className="user-chip user-chip-btn"
              title="Editar mi nombre y color"
              onClick={() => setShowProfileModal(true)}
            >
              <Avatar name={displayName} tone={profile?.avatar_tone ?? 'olive'} />
              <span className="user-chip-name">{displayName}</span>
            </button>

            <button
              type="button"
              className="btn-icon"
              onClick={handleSignOut}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {route.kind === 'dashboard' && (
        <DashboardView
          userName={displayName}
          juntes={juntes}
          loading={loadingJuntes}
          onOpenCreate={() => setShowCreateModal(true)}
          onOpenJunte={(junteId) => navigate({ kind: 'junte', junteId })}
          onOpenInviteCode={(code) => navigate({ kind: 'invite', code })}
        />
      )}

      {route.kind === 'invite' && (
        <InviteLandingView
          preview={invitePreview}
          loading={loadingInvite}
          error={inviteError}
          isAuthenticated={true}
          onJoinAndAgreeDay={handleJoinInvite}
          onGoBack={() => navigate({ kind: 'dashboard' })}
        />
      )}

      {route.kind === 'junte' && (
        <JunteWorkspaceView
          key={`${session.user.id}:${route.junteId}`}
          junteId={route.junteId}
          currentUserId={session.user.id}
          onBack={() => {
            navigate({ kind: 'dashboard' });
            void refreshDashboard(session.user.id);
          }}
          onNotify={notify}
        />
      )}

      {showCreateModal && (
        <CreateJunteModal
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateJunte}
        />
      )}

      {showProfileModal && (
        <ProfileEditModal
          userId={session.user.id}
          initialName={displayName}
          initialTone={profile?.avatar_tone ?? 'olive'}
          email={session.user.email ?? ''}
          onClose={() => setShowProfileModal(false)}
          onSaved={(updated) => {
            setProfile(updated);
            setShowProfileModal(false);
            notify('Perfil actualizado.');
          }}
        />
      )}

      {showRecoveryModal && (
        <PasswordRecoveryModal
          onClose={() => setShowRecoveryModal(false)}
          onUpdated={() => {
            setShowRecoveryModal(false);
            notify('Tu contraseña se actualizó correctamente.');
          }}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
    </div>
  );
}

function ProfileEditModal({
  userId,
  initialName,
  initialTone,
  email,
  onClose,
  onSaved,
}: {
  userId: string;
  initialName: string;
  initialTone: AvatarTone;
  email: string;
  onClose: () => void;
  onSaved: (profile: Profile) => void;
}) {
  const [name, setName] = useState(initialName);
  const [tone, setTone] = useState<AvatarTone>(initialTone);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Tu nombre debe tener al menos 2 caracteres.');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateMyProfile(userId, name, tone);
      onSaved(updated);
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
      <div className="modal-card" style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <div>
            <div className="eyebrow">Tu perfil</div>
            <h2 id="profile-modal-title" className="font-serif" style={{ fontSize: '1.35rem', fontWeight: 500 }}>
              Nombre y color
            </h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {error && (
              <div className="alert-bar" role="alert">
                <span>{error}</span>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Avatar name={name || 'A'} tone={tone} />
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
                <strong style={{ color: 'var(--ink)', display: 'block' }}>{name || 'Tu nombre'}</strong>
                <span>{email}</span>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="profile-name">
                Nombre visible para el grupo
              </label>
              <input
                id="profile-name"
                className="input"
                type="text"
                required
                minLength={2}
                maxLength={48}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="field">
              <span className="field-label">Color de tu inicial</span>
              <div className="tone-picker">
                {AVATAR_TONES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    aria-pressed={tone === t.value}
                    className={`tone-option ${tone === t.value ? 'is-active' : ''}`}
                    onClick={() => setTone(t.value)}
                  >
                    <Avatar name={name || 'A'} tone={t.value} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              <UserCog size={14} />
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PasswordRecoveryModal({
  onClose,
  onUpdated,
}: {
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setSaving(true);
    try {
      await updateMyPassword(newPassword);
      onUpdated();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="recovery-modal-title">
      <div className="modal-card" style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <div>
            <div className="eyebrow">Seguridad de cuenta</div>
            <h2 id="recovery-modal-title" className="font-serif" style={{ fontSize: '1.35rem', fontWeight: 500 }}>
              Elige tu nueva contraseña
            </h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {error && (
              <div className="alert-bar" role="alert">
                <span>{error}</span>
              </div>
            )}
            <div className="field">
              <label className="field-label" htmlFor="new-password">
                Nueva contraseña
                <span className="field-hint">Mínimo 8 caracteres</span>
              </label>
              <input
                id="new-password"
                className="input"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="••••••••"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="confirm-password">
                Repite tu contraseña
              </label>
              <input
                id="confirm-password"
                className="input"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Más tarde
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? 'Actualizando...' : (
                <>
                  <KeyRound size={14} />
                  Guardar contraseña
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-region" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.isError ? 'toast-error' : ''}`}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {!t.isError && <Check size={14} />}
            {t.message}
          </span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Cerrar aviso"
            style={{ color: 'inherit', opacity: 0.8 }}
          >
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}

export default App;
