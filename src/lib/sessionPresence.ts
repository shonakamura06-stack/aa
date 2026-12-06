import { AUTH_STORAGE_KEY, LEGACY_AUTH_STORAGE_KEY } from './site';

/**
 * ¿Hay una sesión guardada en este navegador?
 *
 * Sirve para un objetivo de rendimiento concreto: si alguien entra por primera
 * vez a la portada o a una guía (sin cuenta), no se descarga nada de Supabase
 * (~60 kB gzip) porque no hay sesión que restaurar. La librería se importa solo
 * cuando de verdad hace falta: hay sesión, o la URL trae un callback de acceso.
 */
export function hasStoredSession(): boolean {
  try {
    const keys = [AUTH_STORAGE_KEY, LEGACY_AUTH_STORAGE_KEY];
    if (keys.some((key) => window.localStorage.getItem(key))) return true;
    // Supabase puede usar claves derivadas (`…-code-verifier`, `…-user`)
    return Object.keys(window.localStorage).some(
      (key) => key.includes('auth-session') || key.includes('auth-token'),
    );
  } catch {
    return false;
  }
}

/**
 * ¿La URL viene de un enlace de acceso (PKCE, recuperación, enlace mágico,
 * OAuth) y por lo tanto hay que canjear un token al cargar?
 */
export function urlHasAuthCallback(): boolean {
  try {
    const { search, hash } = window.location;
    const params = new URLSearchParams(search);
    if (params.has('code') || params.has('error_description')) return true;
    return /(^|[#&?])(access_token|refresh_token|type=recovery|type=magiclink)/.test(hash);
  } catch {
    return false;
  }
}

export function shouldLoadAuthClient(): boolean {
  return hasStoredSession() || urlHasAuthCallback();
}
