import { describe, expect, it } from 'vitest';
import { KNOWN_WMO_CODES, describeWmo, isWetIcon } from '../src/lib/weather/wmo';

describe('tabla WMO', () => {
  it('traduce los códigos que Open-Meteo usa de verdad', () => {
    expect(describeWmo(0)?.label).toBe('Despejado');
    expect(describeWmo(3)?.label).toBe('Nublado');
    expect(describeWmo(45)?.label).toBe('Niebla');
    expect(describeWmo(61)?.label).toBe('Lluvia ligera');
    expect(describeWmo(63)?.label).toBe('Lluvia moderada');
    expect(describeWmo(80)?.label).toBe('Chubascos ligeros');
    expect(describeWmo(95)?.label).toBe('Tormenta');
    expect(describeWmo(99)?.label).toBe('Tormenta con granizo fuerte');
  });

  it('cada código conocido tiene emoji y etiqueta no vacíos', () => {
    for (const code of KNOWN_WMO_CODES) {
      const descriptor = describeWmo(code);
      expect(descriptor, `código ${code}`).not.toBeNull();
      expect(descriptor!.emoji.length).toBeGreaterThan(0);
      expect(descriptor!.label.length).toBeGreaterThan(2);
    }
  });

  it('no inventa un sol cuando el código falta o no está en la tabla', () => {
    expect(describeWmo(null)).toBeNull();
    expect(describeWmo(undefined)).toBeNull();
    expect(describeWmo(Number.NaN)).toBeNull();
    expect(describeWmo(4)).toBeNull();
    expect(describeWmo(199)).toBeNull();
  });

  it('distingue los iconos con agua de los secos', () => {
    expect(isWetIcon('rain')).toBe(true);
    expect(isWetIcon('drizzle')).toBe(true);
    expect(isWetIcon('showers')).toBe(true);
    expect(isWetIcon('thunder')).toBe(true);
    expect(isWetIcon('sun')).toBe(false);
    expect(isWetIcon('fog')).toBe(false);
    expect(isWetIcon(null)).toBe(false);
  });
});
