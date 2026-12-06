export interface AuthProviders {
  google: boolean;
  anonymous: boolean;
}

/**
 * Pregunta a Supabase qué accesos están realmente habilitados.
 *
 * `GET /auth/v1/settings` es público (solo necesita la clave publicable) y
 * responde qué proveedores acepta el proyecto. Gracias a esto la app puede
 * mostrar "Entrar como invitado" y "Continuar con Google" **en cuanto se
 * activan en el panel**, sin depender de volver a desplegar ni de variables
 * de entorno desincronizadas. Mientras estén apagados, la interfaz no promete
 * nada que el backend vaya a rechazar.
 *
 * Si la petición falla (sin red, CSP, proyecto pausado) devuelve todo en
 * falso: la app funciona igual con correo + contraseña y enlace mágico.
 */
const env = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
const SUPABASE_URL = String(env?.VITE_SUPABASE_URL ?? '').trim();
const SUPABASE_ANON_KEY = String(env?.VITE_SUPABASE_ANON_KEY ?? '').trim();

let cached: Promise<AuthProviders> | null = null;

async function loadProviders(): Promise<AuthProviders> {
  const off: AuthProviders = { google: false, anonymous: false };
  if (!SUPABASE_URL) return off;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_ANON_KEY },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return off;
    const data = (await res.json()) as {
      external?: Record<string, boolean>;
    };
    const external = data.external ?? {};
    return {
      google: Boolean(external.google),
      anonymous: Boolean(external.anonymous_users ?? external.anonymous),
    };
  } catch {
    return off;
  }
}

export function fetchAuthProviders(): Promise<AuthProviders> {
  if (!cached) cached = loadProviders();
  return cached;
}
