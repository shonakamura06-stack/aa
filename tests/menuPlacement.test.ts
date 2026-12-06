import { describe, expect, it } from 'vitest';
import { MENU_MIN_WIDTH, resolveMenuPlacement } from '../src/lib/menuPlacement';

const viewport = (width: number, height = 740) => ({ width, height });

/** Botón "Más" pegado a la izquierda: el caso del bug en móvil. */
function triggerAtLeft(left: number, top: number, width = 62, height = 32) {
  return { left, right: left + width, top, bottom: top + height, width, height };
}

describe('resolveMenuPlacement', () => {
  it('a 320 px, un botón a la izquierda deja el menú entero dentro', () => {
    const p = resolveMenuPlacement({ trigger: triggerAtLeft(16, 120), viewport: viewport(320) });
    expect(p.left).toBeGreaterThanOrEqual(8);
    expect(p.left + p.width).toBeLessThanOrEqual(320 - 8);
    expect(p.width).toBeLessThanOrEqual(320 - 16);
  });

  it('a 360 y 390 px tampoco se sale (ni a izquierda ni a derecha)', () => {
    for (const vw of [360, 390]) {
      for (const leftEdge of [8, 16, 120, vw - 70]) {
        const p = resolveMenuPlacement({ trigger: triggerAtLeft(leftEdge, 100), viewport: viewport(vw) });
        expect(p.left).toBeGreaterThanOrEqual(8);
        expect(p.left + p.width).toBeLessThanOrEqual(vw - 8);
      }
    }
  });

  it('en escritorio se alinea al borde derecho del botón', () => {
    const trigger = triggerAtLeft(1100, 80);
    const p = resolveMenuPlacement({ trigger, viewport: viewport(1350, 770) });
    expect(p.align).toBe('end');
    expect(p.left + p.width).toBeCloseTo(trigger.right, 5);
  });

  it('si el botón está a la izquierda, se corre hacia adentro (align inline-start)', () => {
    const p = resolveMenuPlacement({ trigger: triggerAtLeft(16, 120), viewport: viewport(360) });
    expect(p.align).toBe('inline-start');
    expect(p.left).toBe(8);
  });

  it('abre hacia arriba cuando abajo no cabe y arriba sí', () => {
    const p = resolveMenuPlacement({
      trigger: triggerAtLeft(280, 700, 62, 30),
      viewport: viewport(390, 740),
    });
    expect(p.side).toBe('top');
    expect(p.top).toBeGreaterThanOrEqual(8);
    expect(p.top + p.maxHeight).toBeLessThanOrEqual(700);
  });

  it('nunca devuelve alto negativo y limita el alto al aire disponible', () => {
    const p = resolveMenuPlacement({
      trigger: triggerAtLeft(16, 10),
      viewport: viewport(320, 200),
      estimatedHeight: 400,
    });
    expect(p.maxHeight).toBeGreaterThanOrEqual(0);
    expect(p.top + p.maxHeight).toBeLessThanOrEqual(200 - 8 + 1);
  });

  it('mantiene un ancho usable en pantallas muy angostas', () => {
    const p = resolveMenuPlacement({ trigger: triggerAtLeft(0, 50), viewport: viewport(240) });
    expect(p.width).toBeGreaterThanOrEqual(MENU_MIN_WIDTH);
    expect(p.left + p.width).toBeLessThanOrEqual(240 - 8);
  });

  it('barrido de anchos y posiciones: nunca se sale por ningún borde', () => {
    for (const vw of [320, 360, 390, 414, 480, 768, 1024, 1280, 1350, 1440]) {
      for (const vh of [568, 740, 844, 900]) {
        for (let left = 0; left <= vw; left += 20) {
          for (const top of [8, 60, Math.round(vh / 2), vh - 60]) {
            const p = resolveMenuPlacement({
              trigger: triggerAtLeft(left, top),
              viewport: { width: vw, height: vh },
            });
            expect(p.left).toBeGreaterThanOrEqual(7.999);
            expect(p.left + p.width).toBeLessThanOrEqual(vw - 7.999);
            expect(p.top).toBeGreaterThanOrEqual(7.999);
            expect(p.maxHeight).toBeGreaterThanOrEqual(0);
          }
        }
      }
    }
  });
});
