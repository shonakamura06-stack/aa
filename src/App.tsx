import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { LogOut, Plus, X } from 'lucide-react';
import { supabase } from './lib/supabase';
import {
  createJunte,
  fetchMyJuntes,
  fetchMyProfile,
  getCurrentSession,
  getJuntePreviewByCode,
  joinJunteByCode,
  signOut,
  type CreateJunteInput,
} from './lib/api';
import { extractInviteCode, friendlyErrorMessage, isValidInviteCode } from './lib/security';
import type { JunteListItem, JuntePreview, Profile } from './types';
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

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Load user profile & dashboard juntes when signed in
  const refreshDashboard = useCallback(async (userId: string) => {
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
  }, [notify]);

  useEffect(() => {
    if (!session?.user?.id) {
      setProfile(null);
      setJuntes([]);
      return;
    }
    void refreshDashboard(session.user.id);
  }, [session?.user?.id, refreshDashboard]);

  // Load invite preview whenever route is /j/:code
  useEffect(() => {
    if (route.kind !== 'invite') {
      setInvitePreview(null);
      setInviteError(null);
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
          onAuthenticated={() => {
            notify('Bienvenido a Junte.');
          }}
          onOpenInviteCode={(code) => navigate({ kind: 'invite', code })}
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

            <div className="user-chip" title={session.user.email ?? displayName}>
              <Avatar name={displayName} tone={profile?.avatar_tone ?? 'olive'} />
              <span className="user-chip-name">{displayName}</span>
            </div>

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

      <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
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
          <span>{t.message}</span>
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
