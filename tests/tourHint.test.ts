import { describe, expect, it } from 'vitest';
import { HINT_CYCLE_MS, hintStageAt } from '../src/lib/tourHint';

describe('hintStageAt', () => {
  it('arranca oculto para que el viaje se vea desde fuera', () => {
    expect(hintStageAt(0)).toBe('hidden');
    expect(hintStageAt(59)).toBe('hidden');
  });

  it('viaja hacia el objetivo, luego hace clic y descansa', () => {
    expect(hintStageAt(60)).toBe('arrive');
    expect(hintStageAt(539)).toBe('arrive');
    expect(hintStageAt(540)).toBe('press');
    expect(hintStageAt(1149)).toBe('press');
    expect(hintStageAt(1150)).toBe('rest');
    expect(hintStageAt(HINT_CYCLE_MS - 1)).toBe('rest');
  });

  it('con movimiento reducido no hay viaje pero sí pulso visible', () => {
    expect(hintStageAt(0, true)).toBe('hidden');
    expect(hintStageAt(200, true)).toBe('press');
    expect(hintStageAt(900, true)).toBe('rest');
  });

  it('aguanta valores raros', () => {
    expect(hintStageAt(-5)).toBe('hidden');
    expect(hintStageAt(Number.NaN)).toBe('hidden');
  });
});
