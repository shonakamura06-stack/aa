import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { shouldLoadAuthClient } from './lib/sessionPresence';
import { isGuestSession } from './lib/guestAccess';
import {
  GOOGLE_LINK_MESSAGES,
  classifyGoogleLinkError,
  readOAuthReturnError,
} from './lib/googleLinking';
import { friendlyErrorMessage, isValidInviteCode } from './lib/security';
import { validatePassword } from './lib/passwordPolicy';
import { SITE_TITLE } from './lib/site';
import { applyTheme, getInitialTheme, type ThemeMode } from './lib/theme';
import type { AvatarTone, JunteListItem, JuntePreview, JuntePublicSchedule, Profile } from './types';
import { AuthView } from './components/AuthView';
import { LandingFaq } from './components/LandingFaq';
import { SEO_PAGE_PATHS, SeoPageView, getSeoPage } from './components/SeoPageView';
import { Avatar, BrandMark } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { IconMoon, IconSun } from './components/Icons';
import { useAccessibleModal } from './hooks/useAccessibleModal';
import { InstallAppButton } from './components/InstallAppButton';
import { JunteCounter } from './components/JunteCounter';

const CreateJunteModal = lazy(() =>
  import('./components/CreateJunteModal').then((m) => ({ default: m.CreateJunteModal })),
);
const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView })),
);
const InviteLandingView = lazy(() =>
  import('./components/InviteLandingView').then((m) => ({ default: m.InviteLandingView })),
);
const JunteWorkspaceView = lazy(() =>
  import('./components/JunteWorkspaceView').then((m) => ({ default: m.JunteWorkspaceView })),
);
const ShortcutsModal = lazy(() =>
  import('./components/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal })),
);
const UpgradeGuestModal = lazy(() =>
  import('./components/UpgradeGuestModal').then((m) => ({ default: m.UpgradeGuestModal })),
);
const LegalPageView = lazy(() =>
  import('./components/LegalPageView').then((m) => ({ default: m.LegalPageView })),
);
const AboutPageView = lazy(() =>
  import('./components/AboutPageView').then((m) => ({ default: m.AboutPageView })),
);
const ChangelogModal = lazy(() =>
  import('./components/ChangelogModal').then((m) => ({ default: m.ChangelogModal })),
);
const FeedbackModal = lazy(() =>
  import('./components/FeedbackModal').then((m) => ({ default: m.FeedbackModal })),
);

type Route =
  | { kind: 'home' }
  | { kind: 'junte'; junteId: string }
  | { kind: 'invite'; code: string }
  | { kind: 'legal'; page: 'privacidad' | 'terminos' | 'soporte' }
  | { kind: 'about' }
  | { kind: 'seo'; path: string }
  | { kind: 'notfound' };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseRoute(pathname: string): Route {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { kind: 'home' };
  if (clean === '/privacidad') return { kind: 'legal', page: 'privacidad' };
  if (clean === '/terminos') return { kind: 'legal', page: 'terminos' };
  if (clean === '/soporte') return { kind: 'legal', page: 'soporte' };
  if (clean === '/sobre') return { kind: 'about' };
  if (SEO_PAGE_PATHS.includes(clean)) return { kind: 'seo', path: clean };

  const inviteMatch = clean.match(/^\/j\/([a-fA-F0-9]{24})$/);
  if (inviteMatch && isValidInviteCode(inviteMatch[1])) {
    return { kind: 'invite', code: inviteMatch[1].toLowerCase() };
  }

  const junteMatch = clean.match(/^\/junte\/([^/]+)$/);
  if (junteMatch && UUID_REGEX.test(junteMatch[1])) {
    return { kind: 'junte', junteId: junteMatch[1] };
  }

  return { kind: 'notfound' };
}

interface ToastItem {
  id: number;
  message: string;
  tone: 'default' | 'ok' | 'danger';
}

const AVATAR_TONES: AvatarTone[] = ['olive', 'terracotta', 'ochre', 'slate', 'plum', 'pine'];

function ProfileEditModal({
  profile,
  onSave,
  onAccountDeleted,
  onClose,
  onToast,
}: {
  profile: Profile;
  onSave: (name: string, tone: AvatarTone) => Promise<void>;
  onAccountDeleted: () => void;
  onClose: () => void;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}) {
  const [name, setName] = useState(profile.display_name);
  const [tone, setTone] = useState<AvatarTone>(profile.avatar_tone);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Tu nombre debe tener al menos 2 caracteres.');
      return;
    }
    setSaving(true);
    try {
      await onSave(name.trim(), tone);
      onClose();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleExport() {
    setExporting(true);
    try {
      const payload = await (await import('./lib/api')).exportMyData(profile.id);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `junte-mis-datos-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast('Archivo JSON con tus datos descargado', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount() {
    if (confirmWord.trim().toUpperCase() !== 'ELIMINAR') return;
    setDeleting(true);
    try {
      await (await import('./lib/api')).deleteMyAccount();
      onAccountDeleted();
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
      setDeleting(false);
    }
  }

  const sheetRef = useAccessibleModal<HTMLDivElement>(true, onClose);

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        tabIndex={-1}
        className="modal-sheet modal-sheet-sm"
      >
        <div className="modal-header">
          <h2 id="profile-modal-title" className="modal-title">
            Tu perfil y cuenta
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={onClose}
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <label className="field">
              <span className="field-label">Nombre visible</span>
              <input
                className="input"
                type="text"
                required
                minLength={2}
                maxLength={50}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>

            <div className="field">
              <span className="field-label">Color de avatar</span>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {AVATAR_TONES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTone(t)}
                    aria-label={`Color ${t}`}
                    style={{
                      padding: 3,
                      borderRadius: '999px',
                      border:
                        tone === t
                          ? '2px solid var(--accent-brand)'
                          : '2px solid transparent',
                      background: 'transparent',
                    }}
                  >
                    <Avatar name={name || profile.display_name} tone={t} />
                  </button>
                ))}
              </div>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? 'Guardando…' : 'Guardar perfil'}
              </button>
            </div>

            <div
              style={{
                borderTop: '1px solid var(--border-subtle)',
                paddingTop: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <span className="section-kicker">Privacidad y tus datos</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={exporting}
                onClick={handleExport}
              >
                {exporting ? 'Preparando exportación…' : 'Descargar copia de mis datos (JSON)'}
              </button>

              {!showDelete ? (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => setShowDelete(true)}
                >
                  Eliminar mi cuenta permanentemente
                </button>
              ) : (
                <div className="danger-zone-box">
                  <p style={{ fontSize: 12.5 }}>
                    Esto borra tu perfil, tus votos y los juntes que creaste. Escribe{' '}
                    <strong>ELIMINAR</strong> para confirmar.
                  </p>
                  <input
                    className="input"
                    type="text"
                    value={confirmWord}
                    onChange={(e) => setConfirmWord(e.target.value)}
                    placeholder="Escribe ELIMINAR"
                  />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={deleting || confirmWord.trim().toUpperCase() !== 'ELIMINAR'}
                      onClick={handleDeleteAccount}
                    >
                      {deleting ? 'Eliminando…' : 'Confirmar eliminación'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setShowDelete(false);
                        setConfirmWord('');
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function PasswordRecoveryModal({
  onDone,
  onClose,
}: {
  onDone: () => void;
  onClose: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const passwordProblem = validatePassword(password);
    if (passwordProblem) {
      setError(passwordProblem);
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    try {
      await (await import('./lib/api')).updateMyPassword(password);
      onDone();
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
        aria-labelledby="recovery-title"
        tabIndex={-1}
        className="modal-sheet modal-sheet-sm"
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <h2 id="recovery-title" className="modal-title">
            Define tu nueva contraseña
          </h2>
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
          <label className="field">
            <span className="field-label">Nueva contraseña</span>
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
          <label className="field">
            <span className="field-label">Repetir contraseña</span>
            <input
              className="input"
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
          {error && <div className="alert alert-danger">{error}</div>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {busy ? 'Guardando…' : 'Actualizar contraseña'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));
  const [session, setSession] = useState<Session | null>(null);
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileVersion, setProfileVersion] = useState(0);

  const [juntes, setJuntes] = useState<JunteListItem[]>([]);
  const [loadingJuntes, setLoadingJuntes] = useState(false);

  const [invitePreview, setInvitePreview] = useState<JuntePreview | null>(null);
  const [inviteSchedule, setInviteSchedule] = useState<JuntePublicSchedule | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [joiningInvite, setJoiningInvite] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [upgradeGuestOpen, setUpgradeGuestOpen] = useState(false);

  const [isOffline, setIsOffline] = useState(() => !navigator.onLine);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const addToast = useCallback((message: string, tone: 'default' | 'ok' | 'danger' = 'default') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  /**
   * Vuelta de Google: Supabase deja los errores de vinculación en la URL, no
   * como promesa rechazada. Se explican una vez y se limpia solo ese error;
   * nunca se fusionan cuentas, no se copian votos y no se cierra la sesión de
   * invitado por su cuenta.
   */
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const returned = readOAuthReturnError(window.location.href);
    if (!returned) return;
    addToast(GOOGLE_LINK_MESSAGES[classifyGoogleLinkError(returned)], 'danger');
    const url = new URL(window.location.href);
    ['error', 'error_code', 'error_description'].forEach((key) => url.searchParams.delete(key));
    const hash = url.hash.startsWith('#') ? new URLSearchParams(url.hash.slice(1)) : null;
    if (hash && (hash.has('error') || hash.has('error_code') || hash.has('error_description'))) {
      ['error', 'error_code', 'error_description'].forEach((key) => hash.delete(key));
      const rest = hash.toString();
      url.hash = rest ? `#${rest}` : '';
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }, [addToast]);

  const navigate = useCallback((path: string, replace = false) => {
    if (replace) {
      window.history.replaceState(null, '', path);
    } else {
      window.history.pushState(null, '', path);
    }
    setRoute(parseRoute(path));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Dynamic robots noindex for private routes
  useEffect(() => {
    const shouldNoIndex = route.kind === 'invite' || route.kind === 'junte' || route.kind === 'notfound';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (shouldNoIndex) {
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'robots';
        document.head.appendChild(meta);
      }
      meta.content = 'noindex, nofollow';
    } else if (meta) {
      meta.remove();
    }
  }, [route]);

  // Global keyboard shortcuts (N, Esc, ?)
  /**
   * Crear un junte exige cuenta real: si la sesión es de invitado, abrimos el
   * diálogo para guardarla (correo o Google) en vez del creador. Así el invitado
   * vota sin registrarse, pero no puede generar juntes sin identidad.
   */
  const openCreateJunte = useCallback(() => {
    // `session.user.is_anonymous` cubre el instante en que el perfil aún no
    // llegó; el perfil (`is_guest`) cubre el resto. El servidor lo vuelve a
    // comprobar con el trigger de la migración 014.
    const guest = isGuestSession({
      profileIsGuest: profile?.is_guest,
      sessionIsAnonymous: session?.user?.is_anonymous,
    });
    if (guest) {
      setUpgradeGuestOpen(true);
      return;
    }
    setCreateOpen(true);
  }, [profile?.is_guest, session?.user?.is_anonymous]);

  const authUnsubRef = useRef<(() => void) | null>(null);

  /**
   * Deja escuchando los cambios de sesión. Se llama al arrancar (si había
   * sesión guardada) y otra vez después de cualquier inicio de sesión: sin
   * esto, entrar con correo/Google no actualizaba la interfaz hasta recargar.
   */
  const ensureAuthSubscription = useCallback(async () => {
    if (authUnsubRef.current) return;
    const { subscribeAuthChanges } = await import('./lib/authSubscription');
    authUnsubRef.current = subscribeAuthChanges((event, nextSession) => {
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryOpen(true);
      }
      if (!nextSession) {
        setProfile(null);
        setJuntes([]);
      }
    });
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setCreateOpen(false);
        setProfileModalOpen(false);
        setRecoveryOpen(false);
        setChangelogOpen(false);
        setFeedbackOpen(false);
        setShortcutsOpen(false);
        setUpgradeGuestOpen(false);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if ((e.key === 'n' || e.key === 'N') && session && route.kind === 'home') {
        e.preventDefault();
        openCreateJunte();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [session, route.kind, openCreateJunte]);

  // Session bootstrap & auth listener
  // Se importa Supabase en tiempo de ejecución y SOLO si hace falta: sin sesión
  // guardada y sin callback de acceso en la URL, la portada no descarga la librería.
  useEffect(() => {
    let mounted = true;

    if (!shouldLoadAuthClient()) {
      setBooting(false);
      return;
    }

    (async () => {
      try {
        const { getCurrentSession } = await import('./lib/api');
        const s = await getCurrentSession();
        if (!mounted) return;
        setSession(s);
        setBooting(false);
        await ensureAuthSubscription();
      } catch {
        if (mounted) setBooting(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [ensureAuthSubscription]);

  // Una sola suscripción a los cambios de sesión, aunque se entre por login,
  // enlace mágico, Google o invitado después de cargar la página.
  useEffect(
    () => () => {
      authUnsubRef.current?.();
      authUnsubRef.current = null;
    },
    [],
  );

  const refreshProfileAndJuntes = useCallback(async (userId: string) => {
    setLoadingJuntes(true);
    try {
      const api = await import('./lib/api');
      const [p, list] = await Promise.all([api.fetchMyProfile(userId), api.fetchMyJuntes()]);
      setProfile(p);
      setJuntes(list);
    } catch (err) {
      addToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setLoadingJuntes(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (session?.user?.id) {
      void refreshProfileAndJuntes(session.user.id);
    }
  }, [session?.user?.id, refreshProfileAndJuntes]);

  /**
   * Relee la sesión desde Supabase y refresca la interfaz.
   * Se usa justo después de iniciar sesión para que el modal se cierre y la
   * persona pase a sus juntes sin recargar la página.
   */
  const syncAuthSession = useCallback(async () => {
    try {
      const { getCurrentSession } = await import('./lib/api');
      const next = await getCurrentSession();
      setSession(next);
      await ensureAuthSubscription();
      if (next?.user?.id) await refreshProfileAndJuntes(next.user.id);
    } catch {
      /* si algo falla, la suscripción de auth lo resolverá al siguiente evento */
    }
  }, [ensureAuthSubscription, refreshProfileAndJuntes]);

  /**
   * Consentimiento de Términos marcado antes de salir a Google: se registra
   * cuando ya hay sesión. Falla en silencio (sin sesión todavía) y se reintenta
   * en el siguiente arranque; nunca bloquea el acceso.
   */
  useEffect(() => {
    if (!session?.user?.id) return;
    void (async () => {
      try {
        const { consumePendingTermsAcceptance } = await import('./lib/api');
        const { TERMS_VERSION } = await import('./lib/features');
        await consumePendingTermsAcceptance(TERMS_VERSION);
      } catch {
        /* noop */
      }
    })();
  }, [session?.user?.id]);

  /**
   * Si venimos de vincular Google, refresca la sesión antes de seguir: el token
   * viejo conserva `is_anonymous: true` y el guard impediría crear juntes.
   */
  useEffect(() => {
    void (async () => {
      try {
        const { refreshSessionAfterGoogleLink } = await import('./lib/api');
        if (await refreshSessionAfterGoogleLink()) await syncAuthSession();
      } catch {
        /* si falla, la próxima recarga refresca igualmente */
      }
    })();
  }, [syncAuthSession]);

  // Load invite preview on /j/:code
  useEffect(() => {
    if (route.kind !== 'invite') {
      setInvitePreview(null);
      setInviteSchedule(null);
      setInviteError(null);
      return;
    }
    let cancelled = false;
    setInviteLoading(true);
    setInviteError(null);
    void (async () => {
      try {
        const { getJuntePreviewByCode, getJuntePublicSchedule } = await import('./lib/api');
        const [preview, schedule] = await Promise.all([
          getJuntePreviewByCode(route.code),
          getJuntePublicSchedule(route.code).catch(() => null),
        ]);
        if (!cancelled) {
          setInvitePreview(preview);
          setInviteSchedule(schedule);
        }
      } catch (err) {
        if (!cancelled) setInviteError(friendlyErrorMessage(err));
      } finally {
        if (!cancelled) setInviteLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [route, session?.user?.id]);

  useEffect(() => {
    if (route.kind === 'about') {
      document.title = 'Sobre Fechaya — Fechaya';
    } else if (route.kind === 'legal') {
      const titles = {
        privacidad: 'Política de Privacidad — Fechaya',
        terminos: 'Términos de Uso — Fechaya',
        soporte: 'Soporte — Fechaya',
      } as const;
      document.title = titles[route.page];
    } else if (route.kind === 'invite') {
      document.title = invitePreview?.title
        ? `${invitePreview.title} — Invitación en Fechaya`
        : 'Invitación a un junte — Fechaya';
    } else if (route.kind === 'seo') {
      document.title = getSeoPage(route.path)?.title ?? SITE_TITLE;
    } else if (route.kind === 'notfound') {
      document.title = 'Página no encontrada — Fechaya';
    } else if (route.kind === 'junte') {
      document.title = 'Calendario del junte — Fechaya';
    } else {
      document.title = session ? 'Mis juntes — Fechaya' : SITE_TITLE;
    }
  }, [route, invitePreview?.title, session]);

  function handleSpaLinkClick(e: React.MouseEvent<HTMLAnchorElement>, path: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(path);
  }

  async function handleJoinInvite(code: string) {
    setJoiningInvite(true);
    setInviteError(null);
    try {
      const junteId = await (await import('./lib/api')).joinJunteByCode(code);
      if (session?.user?.id) {
        void refreshProfileAndJuntes(session.user.id);
      }
      navigate(`/junte/${junteId}`, true);
    } catch (err) {
      const msg = friendlyErrorMessage(err);
      setInviteError(msg);
      addToast(msg, 'danger');
    } finally {
      setJoiningInvite(false);
    }
  }

  async function handleSignOut() {
    try {
      await (await import('./lib/api')).signOut();
      navigate('/', true);
    } catch (err) {
      addToast(friendlyErrorMessage(err), 'danger');
    }
  }

  function renderMainContent() {
    if (route.kind === 'legal') {
      return (
        <Suspense
          fallback={
            <div className="loading-screen">
              <div className="spinner" />
            </div>
          }
        >
          <LegalPageView
            kind={route.page}
            defaultName={profile?.display_name ?? ''}
            onBack={() => navigate('/')}
            onNavigate={(path) => navigate(path)}
          />
        </Suspense>
      );
    }

    if (route.kind === 'about') {
      return (
        <Suspense
          fallback={
            <div className="loading-screen">
              <div className="spinner" />
            </div>
          }
        >
          <AboutPageView onBack={() => navigate('/')} onNavigate={(path) => navigate(path)} />
        </Suspense>
      );
    }

    if (route.kind === 'seo') {
      const page = getSeoPage(route.path);
      if (page) {
        return (
          <SeoPageView
            page={page}
            onBack={() => navigate('/')}
            onNavigate={(path) => navigate(path)}
          />
        );
      }
    }

    if (route.kind === 'notfound') {
      return (
        <main className="invite-shell">
          <div className="invite-card notfound-card">
            <span className="badge">Error 404</span>
            <h1 style={{ fontSize: 24, fontWeight: 700 }}>Página no encontrada</h1>
            <p style={{ fontSize: 14, color: 'var(--ink-secondary)' }}>
              La dirección <code>{window.location.pathname}</code> no existe en Fechaya. Puede tener un
              error de escritura o el junte pudo haberse eliminado.
            </p>
            <div className="notfound-actions">
              <a
                href="/"
                className="btn btn-primary"
                onClick={(e) => handleSpaLinkClick(e, '/')}
              >
                Volver al inicio
              </a>
              <a
                href="/soporte"
                className="btn btn-secondary"
                onClick={(e) => handleSpaLinkClick(e, '/soporte')}
              >
                Escribir a soporte
              </a>
            </div>
          </div>
        </main>
      );
    }

    if (booting) {
      return (
        <div className="loading-screen">
          <div className="spinner" />
          <span>Cargando Fechaya…</span>
        </div>
      );
    }

    if (!session) {
      return (
        <>
          <AuthView
            pendingInviteTitle={route.kind === 'invite' ? invitePreview?.title ?? null : null}
            pendingInvitePath={route.kind === 'invite' ? `/j/${route.code}` : null}
            onAuthSuccess={() => {
              void syncAuthSession();
              if (route.kind === 'invite') {
                void handleJoinInvite(route.code);
              }
            }}
            onOpenLegal={(path) => navigate(path)}
          />
          {route.kind === 'home' && <LandingFaq onNavigate={(path) => navigate(path)} />}
        </>
      );
    }

    if (route.kind === 'invite') {
      if (inviteLoading) {
        return (
          <div className="loading-screen">
            <div className="spinner" />
            <span>Cargando invitación…</span>
          </div>
        );
      }
      if (inviteError || !invitePreview) {
        return (
          <main className="invite-shell">
            <div className="invite-card">
              <h1 style={{ fontSize: 22, fontWeight: 700 }}>Enlace no disponible</h1>
              <div className="alert alert-danger">
                {inviteError || 'Este enlace de invitación ya no es válido.'}
              </div>
              <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
                Ir a mis juntes
              </button>
            </div>
          </main>
        );
      }
      return (
        <InviteLandingView
          preview={invitePreview}
          schedule={inviteSchedule}
          joining={joiningInvite}
          error={inviteError}
          onJoin={() => handleJoinInvite(route.code)}
          onBack={() => navigate('/')}
        />
      );
    }

    if (route.kind === 'junte') {
      return (
        <JunteWorkspaceView
          junteId={route.junteId}
          currentUserId={session.user.id}
          profileVersion={profileVersion}
          onBack={() => {
            void refreshProfileAndJuntes(session.user.id);
            navigate('/');
          }}
          onOpenJunte={(newId) => {
            void refreshProfileAndJuntes(session.user.id);
            navigate(`/junte/${newId}`);
          }}
          onToast={addToast}
        />
      );
    }

    return (
      <DashboardView
        userName={profile?.display_name ?? session.user.email?.split('@')[0] ?? 'hola'}
        juntes={juntes}
        loading={loadingJuntes}
        onOpenJunte={(id) => navigate(`/junte/${id}`)}
        onCreateNew={openCreateJunte}
        onJoinByCode={(code) => navigate(`/j/${code}`)}
        onToast={addToast}
      />
    );
  }

  return (
    <>
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      {isOffline && (
        <div className="offline-banner" role="status">
          Sin conexión a internet. Los cambios volverán a sincronizarse cuando recuperes señal.
        </div>
      )}

      <header className="topbar">
        <div className="topbar-inner">
          <a
            href="/"
            className="brand-link"
            onClick={(e) => handleSpaLinkClick(e, '/')}
            aria-label="Ir al inicio de Fechaya"
          >
            <BrandMark size={28} />
            <span className="brand-wordmark">Fechaya</span>
          </a>

          <div className="topbar-right">
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
              title={theme === 'light' ? 'Modo oscuro' : 'Modo claro'}
            >
              {theme === 'light' ? <IconMoon size={16} /> : <IconSun size={16} />}
            </button>

            {session && profile && (
              <>
                {profile.is_guest && (
                  <button
                    type="button"
                    className="btn btn-accent btn-sm"
                    onClick={() => setUpgradeGuestOpen(true)}
                  >
                    Guardar cuenta
                  </button>
                )}
                <button
                  type="button"
                  className="user-pill"
                  onClick={() => setProfileModalOpen(true)}
                  aria-label="Editar perfil"
                >
                  <Avatar name={profile.display_name} tone={profile.avatar_tone} />
                  <span className="user-pill-name">{profile.display_name}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleSignOut}
                >
                  Salir
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <div id="main-content" tabIndex={-1}>
        <ErrorBoundary>
          <Suspense
            fallback={
              <div className="loading-screen">
                <div className="spinner" />
              </div>
            }
          >
            {renderMainContent()}
          </Suspense>
        </ErrorBoundary>
      </div>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <span className="app-footer-credit">Creado por Sho Nakamura</span>
          <JunteCounter />
          <nav className="app-footer-links" aria-label="Enlaces del pie de página">
            <a
              href="/sobre"
              className="footer-link-btn"
              onClick={(e) => handleSpaLinkClick(e, '/sobre')}
            >
              Sobre Fechaya
            </a>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => setChangelogOpen(true)}
            >
              Novedades
            </button>
            <InstallAppButton />
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => setFeedbackOpen(true)}
            >
              Reportar fallo / Feedback
            </button>
            <a
              href="/soporte"
              className="footer-link-btn"
              onClick={(e) => handleSpaLinkClick(e, '/soporte')}
            >
              Soporte
            </a>
            <a
              href="/privacidad"
              className="footer-link-btn"
              onClick={(e) => handleSpaLinkClick(e, '/privacidad')}
            >
              Privacidad
            </a>
            <a
              href="/terminos"
              className="footer-link-btn"
              onClick={(e) => handleSpaLinkClick(e, '/terminos')}
            >
              Términos
            </a>
          </nav>
        </div>
      </footer>

      {createOpen && session && (
        <Suspense fallback={null}>
          <CreateJunteModal
            onClose={() => setCreateOpen(false)}
            onCreated={(created) => {
              setCreateOpen(false);
              void refreshProfileAndJuntes(session.user.id);
              navigate(`/junte/${created.id}`);
            }}
          />
        </Suspense>
      )}

      {profileModalOpen && profile && (
        <ProfileEditModal
          profile={profile}
          onSave={async (newName, newTone) => {
            const updated = await (await import('./lib/api')).updateMyProfile(profile.id, newName, newTone);
            setProfile(updated);
            setProfileVersion((v) => v + 1);
            addToast('Perfil actualizado', 'ok');
          }}
          onAccountDeleted={() => {
            setProfileModalOpen(false);
            setSession(null);
            setProfile(null);
            setJuntes([]);
            navigate('/', true);
            addToast('Tu cuenta fue eliminada permanentemente.', 'ok');
          }}
          onClose={() => setProfileModalOpen(false)}
          onToast={addToast}
        />
      )}

      {recoveryOpen && (
        <PasswordRecoveryModal
          onDone={() => {
            setRecoveryOpen(false);
            addToast('Contraseña actualizada correctamente', 'ok');
          }}
          onClose={() => setRecoveryOpen(false)}
        />
      )}

      {changelogOpen && (
        <Suspense fallback={null}>
          <ChangelogModal onClose={() => setChangelogOpen(false)} />
        </Suspense>
      )}

      {feedbackOpen && (
        <Suspense fallback={null}>
          <FeedbackModal
            defaultName={profile?.display_name ?? ''}
            onClose={() => setFeedbackOpen(false)}
          />
        </Suspense>
      )}

      {shortcutsOpen && (
        <Suspense fallback={null}>
          <ShortcutsModal onClose={() => setShortcutsOpen(false)} />
        </Suspense>
      )}

      {upgradeGuestOpen && (
        <Suspense fallback={null}>
          <UpgradeGuestModal
            onUpgraded={() => {
              if (session?.user?.id) {
                void refreshProfileAndJuntes(session.user.id);
              }
              addToast('Cuenta guardada correctamente', 'ok');
            }}
            onClose={() => setUpgradeGuestOpen(false)}
          />
        </Suspense>
      )}

      {toasts.length > 0 && (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.tone !== 'default' ? `toast-${t.tone}` : ''}`}>
              {t.message}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
