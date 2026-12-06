/**
 * Posición de un menú flotante (los "▾" de Más y Atajos).
 *
 * Regla de oro: el menú nunca sale del viewport. Se alinea al borde derecho del
 * botón cuando hay sitio y, si no lo hay, se corre hacia adentro. Así el mismo
 * cálculo sirve a 320, 360, 390 px y en escritorio, sin depender de en qué
 * esquina haya caído el botón.
 */
export interface AnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width?: number;
  height?: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface MenuPlacementInput {
  trigger: AnchorRect;
  viewport: ViewportSize;
  /** Ancho que quisiéramos; se recorta si no cabe. */
  preferredWidth?: number;
  /** Alto estimado del menú (para decidir arriba o abajo). */
  estimatedHeight?: number;
  /** Separación mínima con los bordes. */
  margin?: number;
  /** Separación entre botón y menú. */
  gap?: number;
}

export interface MenuPlacement {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  side: 'bottom' | 'top';
  align: 'end' | 'inline-start';
}

export const MENU_MIN_WIDTH = 180;
export const MENU_PREFERRED_WIDTH = 260;

export function resolveMenuPlacement({
  trigger,
  viewport,
  preferredWidth = MENU_PREFERRED_WIDTH,
  estimatedHeight = 240,
  margin = 8,
  gap = 6,
}: MenuPlacementInput): MenuPlacement {
  const vw = Math.max(0, viewport.width);
  const vh = Math.max(0, viewport.height);

  // 1) Ancho: lo que quisiéramos, recortado a lo que deja el viewport.
  const availableWidth = Math.max(0, vw - margin * 2);
  const width = Math.max(
    Math.min(MENU_MIN_WIDTH, availableWidth),
    Math.min(preferredWidth, availableWidth),
  );

  // 2) Alineación: borde derecho con el botón (lo natural en "Más", que vive a
  //    la derecha). Si eso lo empuja fuera de pantalla, se corre hacia adentro.
  const anchoredLeft = trigger.right - width;
  const left = Math.min(Math.max(anchoredLeft, margin), Math.max(margin, vw - margin - width));
  const align: MenuPlacement['align'] =
    Math.abs(left - anchoredLeft) < 1 ? 'end' : 'inline-start';

  // 3) Vertical: abajo si cabe; si no, arriba; si tampoco, el lado con más aire.
  const spaceBelow = vh - margin - (trigger.bottom + gap);
  const spaceAbove = trigger.top - gap - margin;
  const fitsBelow = spaceBelow >= estimatedHeight;
  const fitsAbove = spaceAbove >= estimatedHeight;

  if (fitsBelow || (!fitsAbove && spaceBelow >= spaceAbove)) {
    const maxHeight = Math.max(0, Math.min(estimatedHeight, spaceBelow));
    return {
      top: trigger.bottom + gap,
      left,
      width,
      maxHeight,
      side: 'bottom',
      align,
    };
  }

  const maxHeight = Math.max(0, Math.min(estimatedHeight, spaceAbove));
  return {
    top: Math.max(margin, trigger.top - gap - maxHeight),
    left,
    width,
    maxHeight,
    side: 'top',
    align,
  };
}
