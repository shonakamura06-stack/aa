/**
 * Navegación con teclado dentro de la cuadrícula de días.
 *
 * Se separa en funciones puras para poder probarlas sin navegador: la
 * componente solo traduce teclas a índices y mueve el foco.
 */
export type GridNavKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';

const GRID_KEYS: GridNavKey[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];

export function isGridNavKey(key: string): key is GridNavKey {
  return (GRID_KEYS as string[]).includes(key);
}

/**
 * Índice al que debe ir el foco, o `null` si el movimiento se sale de la lista
 * (en ese caso el manejador no hace nada y el navegador conserva el foco).
 *
 * `index` y `total` se refieren a la lista de **días enfocables** que arma la
 * componente, que ya excluye los deshabilitados: así el salto entre días
 * inutilizables es automático.
 */
export function resolveFocusIndex(
  key: GridNavKey,
  index: number,
  total: number,
  columns = 7,
): number | null {
  if (total <= 0) return null;
  if (index < 0 || index >= total) return null;

  let next: number;
  switch (key) {
    case 'ArrowRight':
      next = index + 1;
      break;
    case 'ArrowLeft':
      next = index - 1;
      break;
    case 'ArrowDown':
      next = index + columns;
      break;
    case 'ArrowUp':
      next = index - columns;
      break;
    case 'Home':
      next = 0;
      break;
    case 'End':
      next = total - 1;
      break;
    default:
      return null;
  }

  if (next < 0 || next >= total) return null;
  return next;
}
