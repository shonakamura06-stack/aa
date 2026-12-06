/**
 * Constantes globales de Fechaya.
 *
 * Este módulo es intencionalmente puro: no usa `window` ni APIs del navegador.
 * Puede importarse desde React y también desde `vite.config.ts` (Node), que
 * genera `/.well-known/security.txt` en cada build.
 *
 * El dominio todavía no está comprado (fechaya.com / fechaya.app). Por eso la
 * URL vive en una sola constante alimentada por `VITE_SITE_URL`: cuando el
 * dominio esté activo, se cambia esa variable de entorno y se redeploya, sin
 * tocar código. Ver `docs/MIGRACION-DOMINIO.md`.
 */

/** Lee una variable de entorno en el navegador (Vite) o en Node (vite.config). */
function readEnv(key: string): string | undefined {
  try {
    const meta = import.meta as unknown as { env?: Record<string, unknown> };
    const value = meta?.env?.[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  } catch {
    /* import.meta.env no existe en algunos contextos de Node */
  }
  if (typeof process !== 'undefined' && process.env) {
    const value = process.env[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}

/** Nombre de la marca (una palabra, F mayúscula). */
export const SITE_NAME = 'Fechaya';

/** Eslogan oficial. */
export const SITE_TAGLINE = 'Organiza juntes y eventos con tu grupo';

/** Título canónico de la portada. */
export const SITE_TITLE = `${SITE_NAME} · ${SITE_TAGLINE}`;

/** Descripción canónica (meta description, OG y JSON-LD). */
export const SITE_DESCRIPTION =
  'Elige la fecha con tu grupo, reparte qué llevar y confirma por WhatsApp. Calendario grupal gratis y privado por enlace.';

/**
 * Dominio de producción mientras fechaya.com / fechaya.app no esté comprado.
 * Se sobreescribe con `VITE_SITE_URL` (sin barra final).
 */
export const DEFAULT_SITE_URL = 'https://junte-agenda.vercel.app';

function normalizeSiteUrl(value: string): string {
  const trimmed = value.replace(/\/+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** URL pública del sitio, sin barra final. Única fuente de verdad. */
export const SITE_URL = normalizeSiteUrl(readEnv('VITE_SITE_URL') ?? DEFAULT_SITE_URL);

/** Ruta del formulario de soporte (fallback de contacto). */
export const SITE_SUPPORT_PATH = '/soporte';

/** Nombre corto para manifest, PWA y JSON-LD. */
export const SITE_SHORT_NAME = SITE_NAME;

/**
 * Prefijo de todas las claves de almacenamiento local y del nombre de caché.
 * Cambiarlo requiere acompañarlo de una migración (ver `migrateLegacyStorage`).
 */
export const STORAGE_PREFIX = 'fechaya';

/** Prefijo histórico (producto llamado "Junte"). Solo se lee para migrar. */
export const LEGACY_STORAGE_PREFIX = 'junte';

/** Clave donde Supabase guarda la sesión (debe coincidir con `supabase.ts`). */
export const AUTH_STORAGE_KEY = `${STORAGE_PREFIX}-auth-session`;

/** Clave histórica de la sesión, renombrada en el arranque sin cerrar sesión. */
export const LEGACY_AUTH_STORAGE_KEY = `${LEGACY_STORAGE_PREFIX}-auth-session`;

/**
 * Correo de contacto de privacidad.
 *
 * TODO(contacto): escribe aquí el correo real (por ejemplo
 * `'privacidad@fechaya.com'`) cuando exista un buzón dedicado.
 *
 * Este valor es la ÚNICA fuente de verdad: se propaga a
 *  - la Política de privacidad (`src/components/LegalPageView.tsx`),
 *  - los Términos de uso (mismo componente),
 *  - `/.well-known/security.txt` (lo genera `vite.config.ts` en cada build).
 *
 * Mientras esté vacío, la app y `security.txt` usan el formulario de soporte
 * (`/soporte`) como vía de contacto.
 */
export const PRIVACY_CONTACT_EMAIL: string = readEnv('VITE_PRIVACY_EMAIL') ?? '';

/** Correo de privacidad normalizado, o `null` si todavía no hay uno definido. */
export function getPrivacyContactEmail(): string | null {
  const email = PRIVACY_CONTACT_EMAIL.trim();
  return email.length > 0 ? email : null;
}

/** Enlace `mailto:` listo para usar, o `null` si no hay correo definido. */
export function getPrivacyContactMailto(): string | null {
  const email = getPrivacyContactEmail();
  return email ? `mailto:${email}` : null;
}

/** URL absoluta del formulario de soporte. */
export function getSupportUrl(baseUrl: string = SITE_URL): string {
  return `${baseUrl.replace(/\/+$/, '')}${SITE_SUPPORT_PATH}`;
}

/** Línea `Contact:` de `security.txt` según RFC 9116. */
export function buildSecurityTxtContact(baseUrl: string = SITE_URL): string {
  const email = getPrivacyContactEmail();
  return email ? `Contact: mailto:${email}` : `Contact: ${getSupportUrl(baseUrl)}`;
}

/**
 * Contenido de `/.well-known/security.txt` (RFC 9116).
 *
 * @param baseUrl URL pública del sitio (por defecto `SITE_URL`).
 * @param expires Caducidad; por defecto, un año desde la publicación.
 */
export function buildSecurityTxt(baseUrl: string = SITE_URL, expires: Date = oneYearFromNow()): string {
  const root = baseUrl.replace(/\/+$/, '');
  return [
    buildSecurityTxtContact(root),
    `Expires: ${expires.toISOString()}`,
    `Canonical: ${root}/.well-known/security.txt`,
    `Policy: ${root}/privacidad`,
    `Preferred-Languages: es, en`,
    `# ${SITE_NAME} · ${SITE_TAGLINE}`,
    '',
  ].join('\n');
}

function oneYearFromNow(): Date {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  return date;
}
