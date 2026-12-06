import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  GOOGLE_LINK_MESSAGES,
  GOOGLE_LINK_UNAVAILABLE_NOTICE,
  canOfferGoogleLink,
  classifyGoogleLinkError,
  readOAuthReturnError,
} from '../src/lib/googleLinking';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const APP = read('../src/App.tsx');
const API = read('../src/lib/api.ts');
const MODAL = read('../src/components/UpgradeGuestModal.tsx');
const MIGRATION = read('../supabase/migrations/015_rate_limit_junte_create.sql');

describe('Google: solo se ofrece cuando de verdad se puede vincular', () => {
  it('exige el interruptor y que Supabase tenga Google activo', () => {
    expect(canOfferGoogleLink({ flagEnabled: false, googleProvider: false })).toBe(false);
    expect(canOfferGoogleLink({ flagEnabled: true, googleProvider: false })).toBe(false);
    expect(canOfferGoogleLink({ flagEnabled: false, googleProvider: true })).toBe(false);
    expect(canOfferGoogleLink({ flagEnabled: true, googleProvider: true })).toBe(true);
  });

  it('con Google activo pero sin vincular, se avisa en vez de ofrecer otra cuenta', () => {
    expect(GOOGLE_LINK_UNAVAILABLE_NOTICE).toContain('no lo ofrecemos');
    expect(GOOGLE_LINK_UNAVAILABLE_NOTICE).toContain('perdería sus votos');
    expect(GOOGLE_LINK_UNAVAILABLE_NOTICE).toContain('correo y contraseña');
  });
});

describe('Google: errores reales de Supabase, explicados sin prometer fusión', () => {
  it('distingue la identidad propia de la que ya pertenece a otra cuenta', () => {
    expect(classifyGoogleLinkError({ code: 'identity_already_exists', message: 'Identity is already linked' }))
      .toBe('already_linked_here');
    expect(
      classifyGoogleLinkError({
        code: 'identity_already_exists',
        message: 'Identity is already linked to another user',
      }),
    ).toBe('already_used_by_other_account');
  });

  it('reconoce manual linking apagado, proveedor apagado, cancelación y lo desconocido', () => {
    expect(classifyGoogleLinkError({ code: 'manual_linking_disabled' })).toBe('manual_linking_disabled');
    expect(classifyGoogleLinkError({ message: 'Provider is not enabled' })).toBe('provider_disabled');
    expect(classifyGoogleLinkError({ error_description: 'access_denied' })).toBe('cancelled');
    expect(classifyGoogleLinkError({ message: 'boom' })).toBe('unknown');
    expect(classifyGoogleLinkError(null)).toBe('unknown');
  });

  it('cuando el Google ya tiene cuenta: no fusiona y conserva la sesión de invitado', () => {
    const copy = GOOGLE_LINK_MESSAGES.already_used_by_other_account;
    expect(copy).toContain('no fusionamos cuentas');
    expect(copy).toContain('sesión de invitado sigue abierta');
    expect(copy).toContain('votos quedan aquí');
    expect(copy).toContain('decisión aparte');
    expect(copy).not.toContain('uniremos');
    expect(copy).not.toContain('automáticamente tus votos');
  });

  it('todos los casos dejan claro que la sesión y los votos siguen ahí', () => {
    expect(GOOGLE_LINK_MESSAGES.manual_linking_disabled).toContain('no perder tus votos');
    expect(GOOGLE_LINK_MESSAGES.cancelled).toContain('siguen igual');
    expect(GOOGLE_LINK_MESSAGES.unknown).toContain('siguen intactos');
  });
});

describe('Google: el error llega en la URL de vuelta', () => {
  it('lee la query y el hash del flujo PKCE', () => {
    expect(readOAuthReturnError('https://fechaya.vercel.app/?error=identity_already_exists')).toEqual({
      code: null,
      description: 'identity_already_exists',
    });
    expect(
      readOAuthReturnError(
        'https://fechaya.vercel.app/#error=access_denied&error_code=identity_already_exists&error_description=Identity%20is%20already%20linked',
      ),
    ).toEqual({ code: 'identity_already_exists', description: 'Identity is already linked' });
  });

  it('no inventa errores cuando la URL está limpia', () => {
    expect(readOAuthReturnError('https://fechaya.vercel.app/')).toBeNull();
    expect(readOAuthReturnError('https://fechaya.vercel.app/j/ABC123')).toBeNull();
    expect(readOAuthReturnError(null)).toBeNull();
  });
});

describe('Google: el código usa el camino seguro', () => {
  function linkFn(): string {
    const start = API.indexOf('export async function linkGoogleToGuest');
    expect(start).toBeGreaterThan(-1);
    return API.slice(start, API.indexOf('export async function signOut'));
  }

  it('vincula con linkIdentity y refresca la sesión; nunca inicia sesión con Google', () => {
    const fn = linkFn();
    expect(fn).toContain("linkIdentity({");
    expect(fn).toContain("provider: 'google'");
    expect(fn).toContain('refreshSession()');
    expect(fn).not.toContain('signInWithOAuth');
    expect(fn).not.toContain('service_role');
  });

  it('deja una marca para refrescar al volver de Google', () => {
    expect(API).toContain('GOOGLE_LINK_PENDING_KEY');
    expect(API).toContain('refreshSessionAfterGoogleLink');
    expect(API).toContain('sessionStorage.removeItem(GOOGLE_LINK_PENDING_KEY)');
    expect(APP).toContain('refreshSessionAfterGoogleLink');
  });

  it('la app lee el error de la URL y limpia solo esos parámetros', () => {
    expect(APP).toContain('readOAuthReturnError(window.location.href)');
    expect(APP).toContain('GOOGLE_LINK_MESSAGES[classifyGoogleLinkError(returned)]');
    expect(APP).toContain("'error_code'");
    expect(APP).toContain('history.replaceState');
  });

  it('el modal solo pinta el botón cuando se puede vincular', () => {
    expect(MODAL).toContain('canOfferGoogleLink');
    expect(MODAL).toContain('{googleAvailable && (');
    expect(MODAL).toContain('{!googleAvailable && googleProvider && (');
    expect(MODAL).toContain('GOOGLE_LINK_UNAVAILABLE_NOTICE');
    expect(MODAL).toContain('linkGoogleToGuest');
    expect(MODAL).not.toContain('signInWithGoogle');
  });

  it('no hay credenciales de Google ni claves en el código nuevo', () => {
    const lib = read('../src/lib/googleLinking.ts');
    expect(lib).not.toMatch(/apps\.googleusercontent\.com/);
    expect(lib).not.toMatch(/GOCSPX|client_secret/i);
  });
});

describe('crear juntes: límite por cuenta, no destructivo', () => {
  it('cubre crear y duplicar con 20 por hora y por uid', () => {
    expect(MIGRATION).toContain("private.check_rate_limit('junte-create:' || v_uid::text, 20, 3600)");
    expect(MIGRATION).toContain('auth.uid()');
    expect(MIGRATION).toContain('BEFORE INSERT ON public.juntes');
    expect(MIGRATION).toContain('DROP TRIGGER IF EXISTS rate_limit_junte_create');
    // La comprobación no crea ni borra juntes: solo cuenta intentos.
    expect(MIGRATION).not.toMatch(/DELETE FROM public\.juntes/i);
    expect(MIGRATION).not.toMatch(/INSERT INTO public\.juntes/i);
    expect(MIGRATION).not.toContain('service_role');
  });

  it('no toca el trigger del guard de la ronda 14', () => {
    expect(MIGRATION).not.toContain('guard_junte_requires_account');
  });
});

describe('Google: consentimiento antes de salir y registro a la vuelta', () => {
  const AUTH_VIEW = read('../src/components/AuthView.tsx');

  it('crear cuenta con Google exige aceptar Términos y Privacidad', () => {
    expect(AUTH_VIEW).toContain("if (mode === 'signup' && !consentAccepted)");
    expect(AUTH_VIEW).toContain('Acepta la Política de Privacidad y los Términos para continuar.');
    // En «Ya tengo cuenta» no se exige: es una cuenta existente.
    expect(AUTH_VIEW.indexOf("mode === 'signup' && !consentAccepted")).toBeLessThan(
      AUTH_VIEW.indexOf('signInWithGoogle('),
    );
  });

  it('marca el consentimiento antes de salir y lo registra con sesión', () => {
    expect(AUTH_VIEW).toContain('markTermsAcceptancePending()');
    expect(API).toContain("const TERMS_PENDING_KEY = 'fechaya:terms-pending'");
    expect(API).toContain('export async function consumePendingTermsAcceptance');
    expect(API).toContain('await acceptTerms(version)');
    expect(API).toContain('sessionStorage.removeItem(TERMS_PENDING_KEY)');
    // Si el RPC falla, la marca se queda para reintentar: no se borra a ciegas.
    const fn = API.slice(
      API.indexOf('export async function consumePendingTermsAcceptance'),
      API.indexOf('export async function signOut'),
    );
    const catchIdx = fn.indexOf('} catch {', fn.indexOf('await acceptTerms'));
    expect(catchIdx).toBeGreaterThan(-1);
    expect(fn.slice(catchIdx)).not.toContain('removeItem');
    expect(APP).toContain('consumePendingTermsAcceptance(TERMS_VERSION)');
  });
});
