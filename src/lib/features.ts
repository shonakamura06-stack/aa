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
