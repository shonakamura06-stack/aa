/**
 * Interruptores de producto controlados por variables de entorno de Vite.
 *
 * Se mantienen aparte de `src/lib/site.ts` porque ese archivo también se lee
 * desde `vite.config.ts` (Node), donde `import.meta.env` no existe.
 */

/**
 * Acceso como invitado (nombre + un toque, sin correo).
 *
 * Depende de que el proyecto de Supabase tenga habilitado
 * "Allow anonymous sign-ins" (Auth → Sign In / Providers → Anonymous).
 * Mientras `.env` no defina `VITE_GUEST_ACCESS_ENABLED=true`, la app oculta la
 * pestaña "Invitado" y el copy de la portada pide una cuenta gratuita, para no
 * prometer algo que el backend rechazaría.
 *
 * Para activarlo:
 *  1. Supabase Dashboard → Authentication → Sign In / Providers → "Anonymous sign-ins" ON.
 *  2. Variable de entorno `VITE_GUEST_ACCESS_ENABLED=true` en Vercel (Production).
 *  3. Redeploy.
 */
export const IS_GUEST_ACCESS_ENABLED =
  String(import.meta.env.VITE_GUEST_ACCESS_ENABLED ?? '').toLowerCase() === 'true';

/**
 * Cloudflare Turnstile (captcha sin fricción para las personas).
 *
 * `VITE_TURNSTILE_SITE_KEY` es la *site key* pública (empieza con `0x…`).
 * El *secret key* NO va aquí: se pega en Supabase → Authentication →
 * Attack Protection → Captcha, y Supabase lo valida en el servidor.
 *
 * Degradación segura: si la variable no existe, no se carga ningún script de
 * Cloudflare, no se añade ningún iframe y la app funciona exactamente igual
 * (pero sin captcha del lado de Supabase hasta que pegues las llaves).
 */
export const TURNSTILE_SITE_KEY = String(import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim();
export const IS_TURNSTILE_ENABLED = TURNSTILE_SITE_KEY.startsWith('0x');

/**
 * Versión de Términos + Privacidad aceptada al crear la cuenta.
 * Se guarda junto a la fecha en `junte_profiles.terms_accepted_at` para poder
 * demostrar cuándo y qué versión aceptó cada persona. Súbela cuando cambies
 * el texto legal de forma sustantiva (p. ej. '2027-03').
 */
export const TERMS_VERSION = '2026-12';

/**
 * "Continuar con Google" (informativo).
 *
 * La interfaz **no** lo usa para mostrar el botón: manda `/auth/v1/settings`
 * (`src/lib/authProviders.ts`), para no ofrecer un acceso que el backend
 * rechazaría. Se conserva para el registro de cambios, que necesita saber si la
 * función se anunció en esta compilación (`VITE_ENABLE_GOOGLE_AUTH=true`).
 */
export const IS_GOOGLE_AUTH_ENABLED =
  String(import.meta.env.VITE_ENABLE_GOOGLE_AUTH ?? '').toLowerCase() === 'true';
