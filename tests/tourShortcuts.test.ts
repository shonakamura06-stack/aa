import { describe, expect, it } from 'vitest';
import {
  initialShortcutsMenuState,
  isTourDrivingShortcuts,
  nextShortcutsMenuState,
} from '../src/lib/tourShortcuts';

describe('menú de atajos durante la guía', () => {
  it('arranca cerrado y sin nada que restaurar', () => {
    expect(initialShortcutsMenuState()).toEqual({ open: false, restoreTo: null });
  });

  it('al entrar al paso abre el menú y recuerda que estaba cerrado', () => {
    const s = nextShortcutsMenuState(initialShortcutsMenuState(), 'shortcuts');
    expect(s).toEqual({ open: true, restoreTo: false });
  });

  it('respeta al usuario que ya lo tenía abierto: sigue abierto después', () => {
    const opened = { open: true, restoreTo: null };
    const during = nextShortcutsMenuState(opened, 'shortcuts');
    expect(during).toEqual({ open: true, restoreTo: true });
    const after = nextShortcutsMenuState(during, 'calendar');
    expect(after).toEqual({ open: true, restoreTo: null });
  });

  it('al cambiar de paso devuelve el estado anterior (cerrado)', () => {
    const during = nextShortcutsMenuState(initialShortcutsMenuState(), 'shortcuts');
    const after = nextShortcutsMenuState(during, 'emoji');
    expect(after).toEqual({ open: false, restoreTo: null });
  });

  it('al cerrar la guía devuelve el estado anterior', () => {
    const during = nextShortcutsMenuState(initialShortcutsMenuState(), 'shortcuts');
    expect(nextShortcutsMenuState(during, null)).toEqual({ open: false, restoreTo: null });
  });

  it('es idempotente si el paso se vuelve a evaluar', () => {
    const once = nextShortcutsMenuState(initialShortcutsMenuState(), 'shortcuts');
    const twice = nextShortcutsMenuState(once, 'shortcuts');
    expect(twice).toEqual(once);
  });

  it('sin guía no toca nada', () => {
    const closed = initialShortcutsMenuState();
    expect(nextShortcutsMenuState(closed, null)).toBe(closed);
    expect(isTourDrivingShortcuts('shortcuts')).toBe(true);
    expect(isTourDrivingShortcuts('modes')).toBe(false);
    expect(isTourDrivingShortcuts(null)).toBe(false);
  });
});
