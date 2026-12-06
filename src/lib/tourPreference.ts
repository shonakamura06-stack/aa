/**
 * Preferencia "ya vi la guía".
 *
 * La clave vive bajo el prefijo nuevo (`fechaya_*`). Antes se guardaba como
 * `junte_guided_tour_v1_seen`; al arrancar, `migrateLegacyStorage()` renombra
 * las claves viejas y **borra la original**, así que la lectura anterior se
 * quedaba sin valor y la guía volvía a salir en cada recarga. Aquí se leen
 * también las claves heredadas para que quien ya la cerró no la vuelva a ver.
 */
export const TOUR_SEEN_KEY = 'fechaya_guided_tour_v1_seen';

/** Claves donde puede estar el "ya la vi" de versiones anteriores. */
export const LEGACY_TOUR_KEYS = ['junte_guided_tour_v1_seen', 'fechaya_guided_tour_v1'];

export interface TourStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function hasSeenTour(storage: TourStorage | null | undefined): boolean {
  if (!storage) return false;
  try {
    if (storage.getItem(TOUR_SEEN_KEY)) return true;
    return LEGACY_TOUR_KEYS.some((key) => Boolean(storage.getItem(key)));
  } catch {
    return false;
  }
}

/** Debe abrirse sola solo si nunca se cerró. */
export function shouldAutoOpenTour(storage: TourStorage | null | undefined): boolean {
  return !hasSeenTour(storage);
}

/** Marca la guía como vista. Devuelve `false` si el navegador no deja escribir. */
export function markTourSeen(storage: TourStorage | null | undefined): boolean {
  if (!storage) return false;
  try {
    storage.setItem(TOUR_SEEN_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

/** Acceso seguro al localStorage (modo privado, iframes, etc.). */
export function getTourStorage(): TourStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
