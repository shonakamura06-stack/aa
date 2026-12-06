import { describe, expect, it } from 'vitest';
import { isGridNavKey, resolveFocusIndex } from '../src/lib/calendarKeyboard';

describe('navegación del calendario con teclado', () => {
  it('reconoce solo las teclas que mueven el foco', () => {
    expect(isGridNavKey('ArrowRight')).toBe(true);
    expect(isGridNavKey('PageUp')).toBe(false);
    expect(isGridNavKey('Tab')).toBe(false);
  });

  it('mueve un día a izquierda y derecha', () => {
    expect(resolveFocusIndex('ArrowRight', 3, 30)).toBe(4);
    expect(resolveFocusIndex('ArrowLeft', 3, 30)).toBe(2);
  });

  it('se mueve una semana arriba y abajo', () => {
    expect(resolveFocusIndex('ArrowDown', 3, 30)).toBe(10);
    expect(resolveFocusIndex('ArrowUp', 10, 30)).toBe(3);
  });

  it('no se sale de la cuadrícula', () => {
    expect(resolveFocusIndex('ArrowLeft', 0, 30)).toBeNull();
    expect(resolveFocusIndex('ArrowRight', 29, 30)).toBeNull();
    expect(resolveFocusIndex('ArrowUp', 3, 30)).toBeNull();
    expect(resolveFocusIndex('ArrowDown', 27, 30)).toBeNull();
  });

  it('Home y End van al primero y al último día enfocable', () => {
    expect(resolveFocusIndex('Home', 12, 30)).toBe(0);
    expect(resolveFocusIndex('End', 12, 30)).toBe(29);
  });

  it('salta los días deshabilitados porque la lista solo trae los enfocables', () => {
    // Lista enfocable: 1, 4, 5, 9 (los días 2, 3, 6, 7, 8 estaban deshabilitados)
    const enabled = [1, 4, 5, 9];
    const nextIndex = resolveFocusIndex('ArrowRight', enabled.indexOf(1), enabled.length);
    expect(nextIndex).not.toBeNull();
    expect(enabled[nextIndex as number]).toBe(4);
  });

  it('no hace nada con una lista vacía', () => {
    expect(resolveFocusIndex('ArrowRight', 0, 0)).toBeNull();
    expect(resolveFocusIndex('Home', 0, 0)).toBeNull();
  });
});
