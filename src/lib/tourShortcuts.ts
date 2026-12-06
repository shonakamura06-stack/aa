/**
 * Estado del menú "Atajos ▾" mientras la guía explica ese paso.
 *
 * La guía abre el menú real para mostrar lo que hay dentro, pero **no** ejecuta
 * ningún atajo ni toca votos. Al salir del paso (o cerrar la guía) hay que
 * devolver el menú a como lo tenía la persona: si lo tenía abierto, sigue
 * abierto; si estaba cerrado, se cierra.
 */
export interface ShortcutsMenuState {
  open: boolean;
  /** Lo que había antes de que la guía tomara el control (`null` = no lo tomó). */
  restoreTo: boolean | null;
}

export const SHORTCUTS_TOUR_STEP = 'shortcuts';

export function initialShortcutsMenuState(): ShortcutsMenuState {
  return { open: false, restoreTo: null };
}

export function isTourDrivingShortcuts(tourStepId: string | null | undefined): boolean {
  return tourStepId === SHORTCUTS_TOUR_STEP;
}

export function nextShortcutsMenuState(
  state: ShortcutsMenuState,
  tourStepId: string | null | undefined,
): ShortcutsMenuState {
  const driving = isTourDrivingShortcuts(tourStepId);

  if (driving) {
    if (state.restoreTo !== null) return state; // ya lo controla la guía
    return { open: true, restoreTo: state.open };
  }

  if (state.restoreTo === null) return state; // nada que devolver
  return { open: state.restoreTo, restoreTo: null };
}
