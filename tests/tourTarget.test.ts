import { describe, expect, it } from 'vitest';
import { isFullyVisible, unionRects } from '../src/lib/tourTarget';

const box = (top: number, left: number, w: number, h: number) => ({
  top,
  left,
  right: left + w,
  bottom: top + h,
});

describe('unionRects', () => {
  it('devuelve null si no hay nada que resaltar', () => {
    expect(unionRects([])).toBeNull();
    expect(unionRects([null, undefined])).toBeNull();
  });

  it('con un solo rectángulo devuelve ese rectángulo', () => {
    expect(unionRects([box(10, 20, 100, 40)])).toEqual({
      top: 10,
      left: 20,
      right: 120,
      bottom: 50,
      width: 100,
      height: 40,
    });
  });

  it('cubre botón y menú abierto (el caso del paso 3)', () => {
    const button = box(300, 600, 80, 32);
    const menu = box(338, 420, 260, 150);
    const u = unionRects([button, menu])!;
    expect(u.top).toBe(300);
    expect(u.left).toBe(420);
    expect(u.right).toBe(680);
    expect(u.bottom).toBe(488);
    expect(u.height).toBe(188);
  });

  it('ignora huecos nulos sin romper la unión', () => {
    const u = unionRects([box(0, 0, 10, 10), null, box(20, 30, 5, 5)])!;
    expect(u).toMatchObject({ top: 0, left: 0, right: 35, bottom: 25 });
  });
});

describe('isFullyVisible', () => {
  it('detecta lo que se sale por cualquier borde', () => {
    const vp = { width: 390, height: 740 };
    expect(isFullyVisible({ top: 10, left: 10, right: 380, bottom: 300, width: 370, height: 290 }, vp)).toBe(true);
    expect(isFullyVisible({ top: 10, left: -5, right: 380, bottom: 300, width: 385, height: 290 }, vp)).toBe(false);
    expect(isFullyVisible({ top: 700, left: 10, right: 380, bottom: 760, width: 370, height: 60 }, vp)).toBe(false);
  });
});
