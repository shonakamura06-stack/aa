/**
 * Ritmo del puntero animado de la guía.
 *
 * La animación se maneja desde JS (y no con `animation` CSS) para que sea
 * predecible y para que siga funcionando cuando el navegador tiene
 * `prefers-reduced-motion: reduce`: en ese caso se salta el viaje y deja
 * solo el pulso del clic, sin desplazamientos.
 */
export type HintStage = 'hidden' | 'arrive' | 'press' | 'rest';

export const HINT_CYCLE_MS = 2600;

/** Etapa del ciclo para un instante `elapsed` (ms) dentro de la vuelta. */
export function hintStageAt(elapsed: number, reduceMotion = false): HintStage {
  if (!Number.isFinite(elapsed) || elapsed < 0) return 'hidden';

  if (reduceMotion) {
    if (elapsed < 60) return 'hidden';
    if (elapsed < 560) return 'press';
    return 'rest';
  }

  if (elapsed < 60) return 'hidden';
  if (elapsed < 540) return 'arrive';
  if (elapsed < 1150) return 'press';
  return 'rest';
}
