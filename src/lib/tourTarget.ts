/**
 * Geometría del paso de la guía que señala varios elementos a la vez.
 *
 * El paso de "Atajos" tiene que resaltar el botón **y** el menú que abre. Con
 * un solo rectángulo se iluminan los dos y la tarjeta puede colocarse fuera de
 * ambos, así que se calcula la unión.
 */
export interface Box {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width?: number;
  height?: number;
}

export interface Rect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

/** Caja que contiene todas las cajas recibidas, o `null` si no hay ninguna. */
export function unionRects(boxes: Array<Box | null | undefined>): Rect | null {
  const valid = boxes.filter((box): box is Box => Boolean(box));
  if (valid.length === 0) return null;

  const top = Math.min(...valid.map((b) => b.top));
  const left = Math.min(...valid.map((b) => b.left));
  const bottom = Math.max(...valid.map((b) => b.bottom));
  const right = Math.max(...valid.map((b) => b.right));

  return { top, left, right, bottom, width: right - left, height: bottom - top };
}

/** ¿El rectángulo entra completo en el viewport? */
export function isFullyVisible(rect: Rect, viewport: { width: number; height: number }): boolean {
  return (
    rect.top >= 0 && rect.left >= 0 && rect.right <= viewport.width && rect.bottom <= viewport.height
  );
}
