import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Check,
  Download,
  KeyRound,
  LogOut,
  Plus,
  Trash2,
  UserCog,
  WifiOff,
  X,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import {
  createJunte,
  deleteMyAccount,
  exportMyData,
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
import { LegalPageView, type LegalDocKind } from './components/LegalPageView';

type RouteState =
  | { kind: 'dashboard' }
  | { kind: 'junte'; junteId: string }
  | { kind: 'invite'; code: string }
  | { kind: 'legal'; doc: LegalDocKind }
  | { kind: 'not_found'; path: string };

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
  const normalized = path.replace(/\/+$/, '') || '/';

  if (normalized === '/privacidad') return { kind: 'legal', doc: 'privacidad' };
  if (normalized === '/terminos') return { kind: 'legal', doc: 'terminos' };
  if (normalized === '/soporte') return { kind: 'legal', doc: 'soporte' };

  const inviteMatch = path.match(/^\/j\/([a-fA-F0-9]{24})\/?$/);
  if (inviteMatch && isValidInviteCode(inviteMatch[1])) {
    return { kind: 'invite', code: inviteMatch[1].toLowerCase() };
  }

  const junteMatch = path.match(/^\/junte\/([0-9a-fA-F-]{36})\/?$/);
  if (junteMatch) {
    return { kind: 'junte', junteId: junteMatch[1].toLowerCase() };
  }

  // Fallback query param ?j=<code> on root
  if (normalized === '/') {
    const params = new URLSearchParams(window.location.search);
    const queryCode = extractInviteCode(params.get('j') ?? '');
    if (queryCode) {
      return { kind: 'invite', code: queryCode };
    }
    return { kind: 'dashboard' };
  }

  return { kind: 'not_found', path };
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileVersion, setProfileVersion] = useState(0);
  const [route, setRoute] = useState<RouteState>(() => parseRouteFromLocation());
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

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
          : next.kind === 'invite'
            ? `/j/${next.code}`
            : next.kind === 'legal'
              ? `/${next.doc}`
              : next.path;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  // Online / offline status indicator
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Dynamically enforce noindex/nofollow on private group/invite/404 routes
  useEffect(() => {
    const isPrivateOrError =
      route.kind === 'invite' || route.kind === 'junte' || route.kind === 'not_found';
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (isPrivateOrError) {
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'robots';
        document.head.appendChild(meta);
      }
      meta.content = 'noindex, nofollow, noarchive';
    } else if (meta) {
      meta.remove();
    }
  }, [route]);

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

  // Load user profile & dashboard juntes when signed in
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

  const handleAccountDeleted = () => {
    setProfile(null);
    setJuntes([]);
    setShowProfileModal(false);
    setShowCreateModal(false);
    setShowRecoveryModal(false);
    navigate({ kind: 'dashboard' });
    notify('Tu cuenta y todos tus datos fueron eliminados permanentemente.');
  };

  if (!authReady) {
    return (
      <div className="loading-center" style={{ minHeight: '100dvh' }}>
        <BrandMark size={28} />
        <div className="spinner" />
      </div>
    );
  }

  // Public Legal & Support routes work both signed-out and signed-in
  if (route.kind === 'legal') {
    return (
      <>
        {!isOnline && <OfflineBanner />}
        <LegalPageView
          doc={route.doc}
          onNavigateDoc={(doc) => navigate({ kind: 'legal', doc })}
          onBack={() => navigate({ kind: 'dashboard' })}
        />
        <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
      </>
    );
  }

  // Dedicated 404 screen for unknown paths
  if (route.kind === 'not_found') {
    return (
      <>
        {!isOnline && <OfflineBanner />}
        <main className="page-wrap" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }}>
          <div className="invite-card" style={{ maxWidth: 460, textAlign: 'center' }}>
            <div style={{ display: 'inline-flex', marginBottom: 12 }}>
              <BrandMark size={28} />
            </div>
            <div className="eyebrow">Error 404</div>
            <h1 className="font-serif" style={{ fontSize: '1.65rem', fontWeight: 500, marginTop: 6 }}>
              Esta dirección no existe
            </h1>
            <p style={{ marginTop: 10, fontSize: 'var(--text-sm)', color: 'var(--ink-2)', lineHeight: 1.55 }}>
              Verifica que copiaste bien el enlace de invitación o vuelve al inicio de Junte.
            </p>
            <div style={{ marginTop: 18, display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigate({ kind: 'dashboard' })}
              >
                Ir a Junte
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate({ kind: 'legal', doc: 'soporte' })}
              >
                Soporte
              </button>
            </div>
          </div>
        </main>
        <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
      </>
    );
  }

  // Unauthenticated state
  if (!session?.user) {
    return (
      <>
        {!isOnline && <OfflineBanner />}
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
          onOpenLegal={(doc) => navigate({ kind: 'legal', doc })}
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
      {!isOnline && <OfflineBanner />}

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
              title="Editar mi perfil y datos"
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
          profileVersion={profileVersion}
          onBack={() => {
            navigate({ kind: 'dashboard' });
            void refreshDashboard(session.user.id);
          }}
          onNotify={notify}
        />
      )}

      <footer className="app-footer">
        <div className="app-footer-inner">
          <span>Junte · Agenda privada de grupo</span>
          <nav className="app-footer-links" aria-label="Enlaces legales">
            <button type="button" onClick={() => navigate({ kind: 'legal', doc: 'privacidad' })}>
              Política de Privacidad
            </button>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={() => navigate({ kind: 'legal', doc: 'terminos' })}>
              Términos
            </button>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={() => navigate({ kind: 'legal', doc: 'soporte' })}>
              Soporte
            </button>
          </nav>
        </div>
      </footer>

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
            setProfileVersion((v) => v + 1);
            setShowProfileModal(false);
            notify('Perfil actualizado.');
          }}
          onNotify={notify}
          onAccountDeleted={handleAccountDeleted}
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

function OfflineBanner() {
  return (
    <div className="offline-banner" role="status" aria-live="polite">
      <WifiOff size={14} />
      <span>Sin conexión a internet. Los cambios volverán a sincronizarse al reconectar.</span>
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
  onNotify,
  onAccountDeleted,
}: {
  userId: string;
  initialName: string;
  initialTone: AvatarTone;
  email: string;
  onClose: () => void;
  onSaved: (profile: Profile) => void;
  onNotify: (message: string, isError?: boolean) => void;
  onAccountDeleted: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [tone, setTone] = useState<AvatarTone>(initialTone);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showDeleteZone, setShowDeleteZone] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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

  const handleExportData = async () => {
    setExporting(true);
    setError(null);
    try {
      const payload = await exportMyData(userId);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `junte-mis-datos-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('Copia de tus datos descargada en JSON.');
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR') return;
    setDeleting(true);
    setError(null);
    try {
      await deleteMyAccount();
      onAccountDeleted();
    } catch (err) {
      setError(friendlyErrorMessage(err));
      setDeleting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet modal-sheet-sm">
        <div className="modal-head">
          <div>
            <div className="eyebrow">Tu perfil y privacidad</div>
            <h2 id="profile-modal-title" className="modal-title">
              Nombre, color y datos
            </h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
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
                <span>{email} (privado, no visible para otros)</span>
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

            <div className="danger-zone-box">
              <div className="eyebrow">Tus datos personales (Derechos ARCO)</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void handleExportData()}
                  disabled={exporting}
                >
                  <Download size={14} />
                  {exporting ? 'Preparando...' : 'Descargar mis datos (JSON)'}
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => setShowDeleteZone((v) => !v)}
                >
                  <Trash2 size={14} />
                  Eliminar mi cuenta
                </button>
              </div>

              {showDeleteZone && (
                <div className="alert-bar" style={{ marginTop: 10, flexDirection: 'column', gap: 8 }}>
                  <span>
                    Esta acción es irreversible: borra tu cuenta, tus juntes creados, todos tus votos
                    y marcas del checklist. Escribe <strong>ELIMINAR</strong> para confirmar.
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      className="input"
                      style={{ height: 34, fontSize: '0.8rem' }}
                      placeholder="Escribe ELIMINAR"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-block is-active btn-sm"
                      disabled={deleting || deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR'}
                      onClick={() => void handleDeleteAccount()}
                    >
                      {deleting ? 'Borrando...' : 'Confirmar'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="modal-foot">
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet modal-sheet-sm">
        <div className="modal-head">
          <div>
            <div className="eyebrow">Seguridad de cuenta</div>
            <h2 id="recovery-modal-title" className="modal-title">
              Elige tu nueva contraseña
            </h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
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

          <div className="modal-foot">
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
