/**
 * Constantes globales de Junte.
 *
 * Este módulo es intencionalmente puro: no usa `import.meta.env`, `window` ni
 * APIs del navegador. Así puede importarse desde React y también leerse desde
 * `vite.config.ts` (que genera `/.well-known/security.txt` en cada build).
 */

/** Dominio canónico de producción. */
export const SITE_URL = 'https://junte-agenda.vercel.app';

/**
 * Título canónico de la portada.
 *
 * Debe coincidir exactamente con el `<title>` de `index.html` (hay un test que
 * lo verifica) para que la pestaña no cambie de nombre al montar React.
 */
export const SITE_TITLE = 'Junte · Elige la fecha para juntarte con tu grupo';

/** Ruta del formulario de soporte (fallback de contacto). */
export const SITE_SUPPORT_PATH = '/soporte';

/**
 * Correo de contacto de privacidad.
 *
 * TODO(contacto): escribe aquí el correo real (por ejemplo
 * `'privacidad@junte.app'`) cuando exista un buzón dedicado.
 *
 * Este valor es la ÚNICA fuente de verdad: se propaga a
 *  - la Política de privacidad (`src/components/LegalPageView.tsx`),
 *  - los Términos de uso (mismo componente),
 *  - `/.well-known/security.txt` (lo genera `vite.config.ts` en cada build).
 *
 * Mientras esté vacío, la app y `security.txt` usan el formulario de soporte
 * (`/soporte`) como vía de contacto.
 */
export const PRIVACY_CONTACT_EMAIL = '';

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
 * Contenido completo de `/.well-known/security.txt`.
 *
 * `expiresAt` se calcula como "hoy + 300 días" (RFC 9116 exige < 1 año).
 */
export function buildSecurityTxt(
  baseUrl: string = SITE_URL,
  expiresAt: Date = new Date(Date.now() + 300 * 24 * 60 * 60 * 1000),
): string {
  const origin = baseUrl.replace(/\/+$/, '');
  const email = getPrivacyContactEmail();
  const contact = buildSecurityTxtContact(origin);
  const lines = [
    '# Junte — canal de reporte de vulnerabilidades',
    email
      ? `# Contacto de privacidad: ${email}`
      : '# Contacto de privacidad: formulario de soporte (PRIVACY_CONTACT_EMAIL sin definir)',
    contact,
    `Expires: ${expiresAt.toISOString()}`,
    'Preferred-Languages: es, en',
    `Canonical: ${origin}/.well-known/security.txt`,
    `Policy: ${origin}/privacidad`,
    '',
  ];
  return lines.join('\n');
}
