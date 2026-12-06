import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canCreateJunte, isGuestSession, GUEST_SESSION_WARNING } from '../src/lib/guestAccess';
import { IS_GUEST_ACCESS_ENABLED } from '../src/lib/features';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const APP = read('../src/App.tsx');
const API = read('../src/lib/api.ts');
const AUTH_VIEW = read('../src/components/AuthView.tsx');
const UPGRADE = read('../src/components/UpgradeGuestModal.tsx');
const PROVIDERS = read('../src/lib/authProviders.ts');
const SUPABASE = read('../src/lib/supabase.ts');
const GUARD = read('../supabase/migrations/014_guard_junte_requires_account.sql');
const SRC_FILES = readdirSync(new URL('../src', import.meta.url), {
  recursive: true,
  encoding: 'utf8',
})
  .filter((name) => name.endsWith('.ts') || name.endsWith('.tsx'))
  .map((name) => read(`../src/${name.split('\\').join('/')}`));

describe('invitado: puede participar, no crear', () => {
  it('detecta la sesión anónima por perfil o por la sesión de Supabase', () => {
    expect(isGuestSession({})).toBe(false);
    expect(isGuestSession({ profileIsGuest: false, sessionIsAnonymous: false })).toBe(false);
    expect(isGuestSession({ profileIsGuest: true })).toBe(true);
    // Cubre el instante en que el perfil aún no cargó.
    expect(isGuestSession({ sessionIsAnonymous: true })).toBe(true);
    expect(canCreateJunte({ profileIsGuest: true })).toBe(false);
    expect(canCreateJunte({ sessionIsAnonymous: true })).toBe(false);
    expect(canCreateJunte({})).toBe(true);
  });

  it('el botón de crear abre «Guardar cuenta» y nunca el creador', () => {
    const fn = APP.slice(APP.indexOf('const openCreateJunte'), APP.indexOf('const authUnsubRef'));
    expect(fn).toContain('isGuestSession(');
    expect(fn).toContain('setUpgradeGuestOpen(true)');
    expect(fn).toContain('return;');
    expect(fn.indexOf('setUpgradeGuestOpen(true)')).toBeLessThan(fn.indexOf('setCreateOpen(true)'));
    expect(fn).toContain('session?.user?.is_anonymous');
    // No hay otra ruta que abra el creador saltándose esa comprobación.
    expect(APP.match(/setCreateOpen\(true\)/g)).toHaveLength(1);
  });

  it('el aviso de la sesión anónima dice la verdad', () => {
    expect(GUEST_SESSION_WARNING).toContain('no puede volver a entrar');
    expect(GUEST_SESSION_WARNING).toContain('borrar los datos del navegador');
    expect(UPGRADE).toContain('GUEST_SESSION_WARNING');
    expect(UPGRADE).toContain('role="status"');
  });

  it('la pestaña Invitado exige invitación, interruptor y proveedor activo', () => {
    // Ya no basta una de las dos señales: si Supabase no acepta sesiones
    // anónimas, la pestaña no se pinta aunque la variable esté puesta.
    expect(AUTH_VIEW).toContain('const anonymousAllowed = IS_GUEST_ACCESS_ENABLED && providers.anonymous');
    expect(AUTH_VIEW).toContain('const guestEntryAvailable = Boolean(pendingInviteTitle) && anonymousAllowed');
    // Por defecto, el interruptor de producto está apagado.
    expect(IS_GUEST_ACCESS_ENABLED).toBe(false);
    expect(PROVIDERS).toContain("anonymous_users ?? external.anonymous");
    expect(PROVIDERS).toContain('anonymous: false');
  });

  it('Google solo se ofrece si el backend lo confirma', () => {
    expect(AUTH_VIEW).toContain('const googleAllowed = providers.google');
    expect(AUTH_VIEW).not.toContain('IS_GOOGLE_AUTH_ENABLED || providers.google');
  });

  it('una sesión recién vinculada deja de contar como invitado aunque el perfil tarde', () => {
    // El claim es lo que mira el servidor; el perfil puede llegar un paso atrás.
    expect(isGuestSession({ profileIsGuest: true, sessionIsAnonymous: false })).toBe(false);
    expect(isGuestSession({ profileIsGuest: false, sessionIsAnonymous: true })).toBe(true);
    expect(isGuestSession({ profileIsGuest: true })).toBe(true);
    expect(canCreateJunte({ profileIsGuest: true, sessionIsAnonymous: false })).toBe(true);
  });

  it('entrar como invitado pide nombre y manda el captcha si existe', () => {
    expect(API).toContain('supabase.auth.signInAnonymously(');
    expect(API).toContain('display_name: displayName.trim()');
    expect(API).toContain('captchaToken ? { captchaToken } : {}');
    expect(AUTH_VIEW).toContain("if (mode === 'guest')");
    expect(AUTH_VIEW).toContain('signInAsGuest(displayName, captchaToken)');
  });
});

describe('al guardar la cuenta se conserva la identidad', () => {
  it('usa updateUser sobre la misma sesión anónima (mismo uid)', () => {
    const fn = API.slice(API.indexOf('export async function upgradeGuestAccount'), API.indexOf('export async function signInWithGoogle'));
    expect(fn).toContain('supabase.auth.updateUser');
    expect(fn).toContain('email:');
    expect(fn).toContain('password');
    // Nada de crear un usuario nuevo: eso perdería votos y membresías.
    expect(fn).not.toContain('signUp');
    expect(fn).not.toContain('signInAnonymously');
  });

  it('la sesión se guarda y se refresca sola', () => {
    expect(SUPABASE).toContain('persistSession: true');
    expect(SUPABASE).toContain('autoRefreshToken: true');
    expect(SUPABASE).toContain('detectSessionInUrl: true');
    expect(SUPABASE).toContain('storageKey: AUTH_STORAGE_KEY');
    expect(API).toContain('supabase.auth.signOut()');
  });
});

describe('el servidor impide crear con sesión anónima', () => {
  it('el repositorio instala un guardia sobre el claim is_anonymous', () => {
    expect(GUARD).toContain("auth.jwt() ->> 'is_anonymous'");
    expect(GUARD).toContain('BEFORE INSERT ON public.juntes');
    expect(GUARD).toContain('FOR EACH ROW');
    expect(GUARD).toContain('FORBIDDEN: Para organizar un junte necesitas una cuenta');
    expect(GUARD).toContain("ERRCODE = '42501'");
    // El guardia no toca Auth ni regala permisos.
    expect(GUARD.toLowerCase()).not.toContain('auth.users');
    expect(GUARD.toLowerCase()).not.toContain('grant ');
    expect(GUARD.toLowerCase()).not.toContain('anonymous_users_enabled');
    expect(GUARD).not.toContain('to service_role');
    expect(GUARD).not.toContain("'service_role'");
  });

  it('el cliente crea solo por RPC, nunca insertando en la tabla', () => {
    expect(API).toContain("'create_junte_with_schedule' : 'create_junte'");
    expect(API).toContain('supabase.rpc(rpcName');
    expect(API).not.toMatch(/from\('juntes'\s*\)\s*\.insert/);
    expect(API).not.toContain("from('juntes').insert");
    expect(API).not.toContain("from('juntes').upsert");
  });

  it('votar exige ser integrante y lo decide el servidor', () => {
    // El cliente llama al RPC y no escribe la tabla de votos a mano.
    expect(API).toContain("supabase.rpc('upsert_junte_vote'");
    expect(API).not.toContain("from('junte_votes').insert");
    expect(API).not.toContain("from('junte_votes').upsert");
    expect(API).not.toContain("from('junte_members').insert");
  });
});

describe('sin secretos en el código', () => {
  it('no hay claves privadas ni secretos de proveedores', () => {
    for (const source of SRC_FILES) {
      expect(source).not.toContain('service_role');
      expect(source).not.toContain('GOCSPX');
      expect(source).not.toContain('client_secret');
      expect(source).not.toContain('security_captcha_secret');
      expect(source).not.toMatch(/sb_secret_/);
      expect(source).not.toMatch(/eyJhbGciOi/);
    }
  });

  it('el captcha usa solo la clave pública y degrada si falta', () => {
    expect(read('../src/lib/features.ts')).toContain('VITE_TURNSTILE_SITE_KEY');
    expect(read('../src/lib/features.ts')).toContain('TURNSTILE_SITE_KEY.startsWith(\'0x\')');
  });
});
