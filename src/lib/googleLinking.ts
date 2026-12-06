/**
 * Vincular Google a una sesión de invitado, sin mezclar cuentas.
 *
 * Lo que dice la documentación oficial de Supabase (comprobado el 4 dic 2026):
 *
 *  - Un usuario anónimo **no tiene identidades**: para convertirlo en cuenta de
 *    Google hay que usar *manual linking* (`linkIdentity`) con la opción
 *    "Manual linking" activada en el panel (beta). Sin esa opción, Supabase
 *    responde `manual_linking_disabled`.
 *  - `linkIdentity` **redirige** a Google y vuelve a la app. Si el proveedor ya
 *    pertenece a otra cuenta, Supabase **no fusiona nada**: responde
 *    `identity_already_exists` y el error llega en la URL de retorno
 *    (`?error=…&error_code=…` o en el hash), no como promesa rechazada.
 *  - Tras vincular, el token que tiene la pestaña sigue diciendo
 *    `is_anonymous: true` hasta llamar a `refreshSession()`. Mientras tanto, el
 *    trigger de la ronda 14 (`guard_junte_requires_account`) seguiría
 *    bloqueando la creación de juntes: hay que refrescar de verdad.
 *
 * Por eso este módulo es deliberadamente conservador:
 *
 *  - El botón solo aparece si el interruptor de entorno está encendido **y**
 *    Supabase responde que Google está disponible.
 *  - Si Google está activo pero el interruptor no, se explica que vincular
 *    todavía no está disponible; nunca se ofrece "entrar con Google" como si
 *    fuera a conservar la sesión de invitado (eso crearía otra cuenta).
 *  - Si el Google ya tiene cuenta, se avisa y **no** se toca nada: no se
 *    fusionan filas, no se copian votos entre usuarios, no se cierra la sesión
 *    de invitado por su cuenta.
 */

/** Interruptor manual; el valor real depende de que el panel tenga manual linking. */
export const GOOGLE_LINK_ENABLED =
  String(import.meta.env.VITE_GOOGLE_LINK_ENABLED ?? '').toLowerCase() === 'true';

export interface GoogleLinkAvailabilityInput {
  /** `GOOGLE_LINK_ENABLED` (variable de entorno). */
  flagEnabled: boolean;
  /** Resultado de `fetchAuthProviders()`: ¿el proveedor Google está activo? */
  googleProvider: boolean;
}

/**
 * ¿Se puede ofrecer "Vincular Google" en esta sesión?
 *
 * Solo con las dos condiciones. La variable de entorno no basta: si Google no
 * está habilitado en Supabase, `linkIdentity` fallaría después de redirigir.
 */
export function canOfferGoogleLink({ flagEnabled, googleProvider }: GoogleLinkAvailabilityInput): boolean {
  return flagEnabled === true && googleProvider === true;
}

export type GoogleLinkErrorKind =
  | 'already_linked_here'
  | 'already_used_by_other_account'
  | 'manual_linking_disabled'
  | 'provider_disabled'
  | 'cancelled'
  | 'unknown';

interface AuthErrorLike {
  code?: string | null;
  message?: string | null;
  status?: number | null;
  error_description?: string | null;
}

function normalize(value: string | null | undefined): string {
  return String(value ?? '').toLowerCase();
}

/**
 * Traduce el error de Supabase (o los parámetros de la URL de retorno) a un
 * caso que la interfaz sepa explicar sin prometer una fusión que no existe.
 */
export function classifyGoogleLinkError(error: AuthErrorLike | null | undefined): GoogleLinkErrorKind {
  if (!error) return 'unknown';
  const haystack = [
    normalize(error.code),
    normalize(error.message),
    normalize(error.error_description),
  ].join(' ');

  if (haystack.includes('manual_linking_disabled') || haystack.includes('manual linking')) {
    return 'manual_linking_disabled';
  }
  if (haystack.includes('provider_disabled') || haystack.includes('provider is not enabled')) {
    return 'provider_disabled';
  }
  if (haystack.includes('access_denied') || haystack.includes('cancel')) {
    return 'cancelled';
  }
  if (haystack.includes('already linked to another user') || haystack.includes('another user')) {
    return 'already_used_by_other_account';
  }
  if (haystack.includes('identity_already_exists') || haystack.includes('already linked')) {
    // Sin la frase "another user" el caso es la propia identidad ya vinculada.
    return 'already_linked_here';
  }
  return 'unknown';
}

export const GOOGLE_LINK_MESSAGES: Record<GoogleLinkErrorKind, string> = {
  already_linked_here:
    'Tu sesión ya tiene Google vinculado. Si no lo ves, recarga la página: el cambio se confirma al refrescar la sesión.',
  already_used_by_other_account:
    'Ese Google ya pertenece a otra cuenta de Fechaya y no fusionamos cuentas automáticamente. Tu sesión de invitado sigue abierta y tus votos quedan aquí; si quieres conservarlos, guarda esta sesión con correo y contraseña. Entrar con esa otra cuenta es una decisión aparte: verías los juntes de esa cuenta, no estos votos.',
  manual_linking_disabled:
    'Vincular Google todavía no está disponible. Puedes guardar esta sesión con correo y contraseña para no perder tus votos.',
  provider_disabled:
    'Google no está activado en este momento. Usa correo y contraseña para guardar tu sesión.',
  cancelled:
    'No se vinculó nada: cerraste la ventana de Google sin dar acceso. Tu sesión de invitado y tus votos siguen igual.',
  unknown:
    'No pudimos vincular Google. Tu sesión de invitado y tus votos siguen intactos. Intenta con correo y contraseña o vuelve a probar más tarde.',
};

/** Mensaje honesto cuando Google está disponible pero vincular está apagado. */
export const GOOGLE_LINK_UNAVAILABLE_NOTICE =
  'Google todavía no se puede vincular a una sesión de invitado. «Entrar con Google» crearía una cuenta distinta y esta sesión perdería sus votos, así que no lo ofrecemos aquí. Guarda tu cuenta con correo y contraseña.';

export interface OAuthReturnError {
  code: string | null;
  description: string | null;
}

/**
 * Lee los parámetros de error que Supabase añade al volver de Google.
 *
 * El SDK usa el hash en el flujo PKCE y la query en otros casos, así que se
 * miran los dos. No se interpreta nada más de la URL.
 */
export function readOAuthReturnError(url: string | null | undefined): OAuthReturnError | null {
  if (!url) return null;
  const text = String(url);
  const queryIndex = text.indexOf('?');
  const hashIndex = text.indexOf('#');
  const parts: string[] = [];
  if (queryIndex >= 0) {
    parts.push(text.slice(queryIndex + 1, hashIndex > queryIndex ? hashIndex : undefined));
  }
  if (hashIndex >= 0) {
    parts.push(text.slice(hashIndex + 1));
  }

  let code: string | null = null;
  let description: string | null = null;
  let fallbackError: string | null = null;
  for (const part of parts) {
    for (const chunk of part.split('&')) {
      if (!chunk) continue;
      const eq = chunk.indexOf('=');
      const key = eq >= 0 ? chunk.slice(0, eq) : chunk;
      const raw = eq >= 0 ? chunk.slice(eq + 1) : '';
      let value = raw;
      try {
        value = decodeURIComponent(raw.replace(/\+/g, ' '));
      } catch {
        value = raw;
      }
      if (key === 'error_code' && !code) code = value;
      // `error_description` es más útil que el código corto de `error`.
      if (key === 'error_description' && !description) description = value;
      if (key === 'error' && !fallbackError) fallbackError = value;
    }
  }

  if (!description) description = fallbackError;
  if (!code && !description) return null;
  return { code, description };
}
