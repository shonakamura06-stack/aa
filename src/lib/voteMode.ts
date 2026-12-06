import type { CalendarClickMode } from '../types';

/**
 * Modo de toque con el que se entra a un junte.
 *
 * Es `inspect` («Detalle») a propósito: tocar un día nunca debería cambiar un
 * voto por accidente. Para marcar disponibilidad hay que elegir antes
 * ✓ Puedo, ~ Tal vez, ✕ No o «Alternar».
 */
export const DEFAULT_CLICK_MODE: CalendarClickMode = 'inspect';

/** Modos que sí escriben votos (todos menos «Detalle»). */
export function isMarkingMode(mode: CalendarClickMode): boolean {
  return mode !== 'inspect';
}

export const MARKING_MODES: CalendarClickMode[] = ['cycle', 'available', 'maybe', 'unavailable'];
