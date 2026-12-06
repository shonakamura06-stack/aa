/**
 * Quién puede crear un junte.
 *
 * Regla de producto: un invitado puede votar y participar, pero **crear** un
 * junte exige una cuenta con identidad. Esto es la comprobación de interfaz;
 * la que de verdad manda es la del servidor: el trigger
 * `guard_junte_requires_account` (migración 014) rechaza cualquier INSERT en
 * `public.juntes` hecho con un JWT anónimo.
 */
export interface GuestContext {
  /** `junte_profiles.is_guest`, que el trigger rellena desde `is_anonymous`. */
  profileIsGuest?: boolean | null;
  /** `session.user.is_anonymous` de Supabase, disponible antes de cargar el perfil. */
  sessionIsAnonymous?: boolean | null;
}

export function isGuestSession(ctx: GuestContext): boolean {
  // El claim de la sesión es lo que también mira el servidor (migración 014),
  // así que manda cuando está disponible. El perfil puede ir un paso atrás:
  // al vincular Google, el token se refresca antes de que corra el trigger de
  // la 006 que apaga `is_guest`. Sin esta prioridad, una cuenta recién
  // vinculada seguiría viendo «Guardar cuenta» aunque el servidor ya la deja
  // crear. Si no hay claim, el perfil decide (y un invitado sigue bloqueado).
  if (typeof ctx.sessionIsAnonymous === 'boolean') return ctx.sessionIsAnonymous;
  return Boolean(ctx.profileIsGuest);
}

/** Con sesión anónima no se abre el creador: se abre «Guardar cuenta». */
export function canCreateJunte(ctx: GuestContext): boolean {
  return !isGuestSession(ctx);
}

/**
 * Aviso honesto al guardar la cuenta: una sesión anónima no tiene credenciales,
 * así que si se borra el navegador o se cierra sesión no hay forma de volver.
 */
export const GUEST_SESSION_WARNING =
  'Guarda tu cuenta para no perder este acceso: un invitado no puede volver a entrar desde otro dispositivo ni después de borrar los datos del navegador.';
