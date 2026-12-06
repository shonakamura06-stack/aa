import { describe, expect, it } from 'vitest';
import { normalizeForecast } from '../src/lib/weather/forecast';
import {
  SEGMENTS,
  buildWeatherAriaLabel,
  dayHeadline,
  millimetresLabel,
  probabilityLabel,
  segmentOfHour,
  summarizeSegments,
  uvLabel,
  windLabel,
} from '../src/lib/weather/segments';
import { SANTA_CRUZ, buildForecastPayload } from './weatherFixtures';

const FETCHED_AT = '2026-12-06T14:32:00.000Z';

function firstDay(nullDays?: Record<number, string[]>) {
  const bundle = normalizeForecast(buildForecastPayload({ nullDays }), SANTA_CRUZ, FETCHED_AT)!;
  return bundle.days.get('2026-12-06')!;
}

describe('tramos del día', () => {
  it('reparte las horas 6–11, 12–17 y 18–23', () => {
    expect(SEGMENTS.map((s) => [s.fromHour, s.toHour])).toEqual([
      [6, 11],
      [12, 17],
      [18, 23],
    ]);
    expect(segmentOfHour(5)).toBeNull();
    expect(segmentOfHour(6)).toBe('morning');
    expect(segmentOfHour(11)).toBe('morning');
    expect(segmentOfHour(12)).toBe('afternoon');
    expect(segmentOfHour(17)).toBe('afternoon');
    expect(segmentOfHour(18)).toBe('night');
    expect(segmentOfHour(23)).toBe('night');
    expect(segmentOfHour(0)).toBeNull();
  });

  it('la probabilidad del tramo es el máximo de sus horas, nunca la suma', () => {
    const day = firstDay();
    const afternoon = summarizeSegments(day).find((s) => s.id === 'afternoon')!;
    // Cada hora de la tarde tiene 40%: sumar daría 240%.
    expect(afternoon.precipProb).toBe(40);
    expect(afternoon.hoursWithData).toBe(6);
    const morning = summarizeSegments(day).find((s) => s.id === 'morning')!;
    expect(morning.precipProb).toBe(5);
  });

  it('los milímetros sí se acumulan por tramo', () => {
    const day = firstDay();
    const afternoon = summarizeSegments(day).find((s) => s.id === 'afternoon')!;
    expect(afternoon.precipMm).toBe(2.4);
    const morning = summarizeSegments(day).find((s) => s.id === 'morning')!;
    expect(morning.precipMm).toBe(0);
  });

  it('calcula extremos de temperatura y viento por tramo', () => {
    const day = firstDay();
    const night = summarizeSegments(day).find((s) => s.id === 'night')!;
    expect(night.tMin).not.toBeNull();
    expect(night.tMax).not.toBeNull();
    expect(night.tMax! >= night.tMin!).toBe(true);
    expect(night.windMaxKmh).toBe(33);
    expect(night.uvMax).toBe(0);
  });

  it('sin datos no inventa valores: deja null y lo marca', () => {
    const day = firstDay({ 0: ['hourly'] });
    const segments = summarizeSegments(day);
    expect(segments).toHaveLength(3);
    for (const segment of segments) {
      expect(segment.precipProb).toBeNull();
      expect(segment.tMax).toBeNull();
      expect(segment.tMin).toBeNull();
      expect(segment.windMaxKmh).toBeNull();
      expect(segment.hoursWithData).toBe(0);
    }
  });

  it('no mezcla horas del día siguiente (medianoche local)', () => {
    const day = firstDay();
    expect(day.hourly.every((point) => point.date === '2026-12-06')).toBe(true);
    expect(day.hourly[23].timeIso).toBe('2026-12-06T23:00');
    // El tramo noche termina en 23:00 y no arrastra el 00:00 del día 7.
    const night = summarizeSegments(day).find((s) => s.id === 'night')!;
    expect(night.hoursWithData).toBe(6);
  });
});

describe('textos', () => {
  it('describe el día con palabras del clima y temperaturas', () => {
    const day = firstDay();
    expect(dayHeadline(day)).toBe('Nublado · 30° / 20°');
  });

  it('etiqueta probabilidad, viento, UV y mm sin inventar', () => {
    expect(probabilityLabel(40)).toBe('hasta 40%');
    expect(probabilityLabel(null)).toBe('sin dato');
    expect(windLabel(33)).toBe('33 km/h');
    expect(windLabel(null)).toBe('sin dato');
    expect(uvLabel(9.5)).toBe('UV 9.5');
    expect(uvLabel(null)).toBe('sin dato');
    expect(millimetresLabel(2.4)).toBe('2.4 mm');
    expect(millimetresLabel(null)).toBe('sin dato');
  });

  it('arma la etiqueta accesible de la celda con clima', () => {
    const day = firstDay();
    const label = buildWeatherAriaLabel(day);
    expect(label).toBe('Clima: Nublado. máxima 30°, mínima 20°. probabilidad de lluvia hasta 0%');
    expect(buildWeatherAriaLabel(null)).toBe('');
  });

  it('la etiqueta accesible omite lo que falta en vez de decir 0', () => {
    const day = firstDay({ 0: ['prob', 'tMax'] });
    const label = buildWeatherAriaLabel(day);
    expect(label).toBe('Clima: Nublado. máxima sin dato, mínima 20°');
  });
});
