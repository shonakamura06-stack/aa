import { describe, expect, it } from 'vitest';
import { normalizeForecast, type DayForecast } from '../src/lib/weather/forecast';
import {
  SEGMENTS,
  accumulatedRainLabel,
  buildWeatherAriaLabel,
  dayHeadline,
  formatHourRange,
  maxHourlyProbabilityLabel,
  millimetresLabel,
  segmentOfHour,
  summarizeSegments,
  uvLabel,
  windLabel,
} from '../src/lib/weather/segments';
import { SANTA_CRUZ, buildForecastPayload } from './weatherFixtures';

const FETCHED_AT = '2026-12-06T14:32:00.000Z';

function firstDay(nullDays?: Record<number, string[]>): DayForecast {
  const bundle = normalizeForecast(buildForecastPayload({ nullDays }), SANTA_CRUZ, FETCHED_AT)!;
  return bundle.days.get('2026-12-06')!;
}

/** Copia del día con alguna hora sin dato de lluvia (para cobertura parcial). */
function withMissingRainHours(day: DayForecast, hours: number[]): DayForecast {
  const missing = new Set(hours);
  return {
    ...day,
    hourly: day.hourly.map((point) =>
      missing.has(point.hour) ? { ...point, precipMm: null } : point,
    ),
  };
}

describe('tramos del día', () => {
  it('cubre el día completo, madrugada incluida', () => {
    expect(SEGMENTS.map((s) => [s.id, s.fromHour, s.toHour])).toEqual([
      ['dawn', 0, 5],
      ['morning', 6, 11],
      ['afternoon', 12, 17],
      ['night', 18, 23],
    ]);
    expect(segmentOfHour(0)).toBe('dawn');
    expect(segmentOfHour(5)).toBe('dawn');
    expect(segmentOfHour(6)).toBe('morning');
    expect(segmentOfHour(11)).toBe('morning');
    expect(segmentOfHour(12)).toBe('afternoon');
    expect(segmentOfHour(17)).toBe('afternoon');
    expect(segmentOfHour(18)).toBe('night');
    expect(segmentOfHour(23)).toBe('night');
    expect(segmentOfHour(24)).toBeNull();
  });

  it('declara las horas exactas de cada tramo, sin 24:00 inventado', () => {
    expect(formatHourRange(0, 5)).toBe('00:00–05:59');
    expect(formatHourRange(6, 11)).toBe('06:00–11:59');
    expect(formatHourRange(18, 23)).toBe('18:00–23:59');
  });

  it('la probabilidad del tramo es la máxima horaria, nunca la suma', () => {
    const day = firstDay();
    const afternoon = summarizeSegments(day).find((s) => s.id === 'afternoon')!;
    // Cada hora de la tarde tiene 40%: sumar daría 240%.
    expect(afternoon.precipProbMax).toBe(40);
    expect(afternoon.expectedHours).toBe(6);
    expect(afternoon.precipHoursWithData).toBe(6);
    const morning = summarizeSegments(day).find((s) => s.id === 'morning')!;
    expect(morning.precipProbMax).toBe(5);
  });

  it('los mm se acumulan solo con el tramo completo', () => {
    const day = firstDay();
    const afternoon = summarizeSegments(day).find((s) => s.id === 'afternoon')!;
    expect(afternoon.precipComplete).toBe(true);
    expect(afternoon.precipMm).toBe(2.4);
    const morning = summarizeSegments(day).find((s) => s.id === 'morning')!;
    expect(morning.precipMm).toBe(0);

    const partial = summarizeSegments(withMissingRainHours(day, [13, 14])).find(
      (s) => s.id === 'afternoon',
    )!;
    expect(partial.precipHoursWithData).toBe(4);
    expect(partial.precipComplete).toBe(false);
    expect(partial.precipMm).toBeNull();
  });

  it('calcula extremos de temperatura y viento por tramo, madrugada incluida', () => {
    const day = firstDay();
    const segments = summarizeSegments(day);
    expect(segments).toHaveLength(4);
    const dawn = segments.find((s) => s.id === 'dawn')!;
    expect(dawn.hoursWithData).toBe(6);
    expect(dawn.tMax! >= dawn.tMin!).toBe(true);
    const night = segments.find((s) => s.id === 'night')!;
    expect(night.windMaxKmh).toBe(33);
    expect(night.uvMax).toBe(0);
  });

  it('sin datos no inventa valores: deja null y lo marca', () => {
    const day = firstDay({ 0: ['hourly'] });
    const segments = summarizeSegments(day);
    expect(segments).toHaveLength(4);
    for (const segment of segments) {
      expect(segment.precipProbMax).toBeNull();
      expect(segment.tMax).toBeNull();
      expect(segment.tMin).toBeNull();
      expect(segment.windMaxKmh).toBeNull();
      expect(segment.precipHoursWithData).toBe(0);
      expect(segment.precipComplete).toBe(false);
      expect(segment.precipMm).toBeNull();
      expect(segment.hoursWithData).toBe(0);
    }
  });

  it('no mezcla horas del día siguiente (medianoche local)', () => {
    const day = firstDay();
    expect(day.hourly.every((point) => point.date === '2026-12-06')).toBe(true);
    expect(day.hourly[0].timeIso).toBe('2026-12-06T00:00');
    expect(day.hourly[23].timeIso).toBe('2026-12-06T23:00');
    const night = summarizeSegments(day).find((s) => s.id === 'night')!;
    expect(night.hoursWithData).toBe(6);
  });
});

describe('textos', () => {
  it('describe el día con palabras del clima y temperaturas', () => {
    expect(dayHeadline(firstDay())).toBe('Nublado · 30° / 20°');
  });

  it('la probabilidad se etiqueta como máxima horaria y se distingue del período', () => {
    expect(maxHourlyProbabilityLabel(5)).toBe('Máxima probabilidad horaria: 5%');
    expect(maxHourlyProbabilityLabel(40)).toBe('Máxima probabilidad horaria: 40%');
    expect(maxHourlyProbabilityLabel(null)).toBe('Máxima probabilidad horaria: sin dato');
  });

  it('el agua solo se llama acumulada si el tramo está completo', () => {
    expect(accumulatedRainLabel(2.4, 6, 6)).toBe('Agua acumulada: 2.4 mm');
    expect(accumulatedRainLabel(null, 5, 6)).toBe('Agua: sin total (solo 5 de 6 h con dato)');
    expect(accumulatedRainLabel(null, 0, 6)).toBe('Agua: sin dato');
  });

  it('etiqueta viento, UV y mm sin inventar', () => {
    expect(windLabel(33)).toBe('33 km/h');
    expect(windLabel(null)).toBe('sin dato');
    expect(uvLabel(9.5)).toBe('UV 9.5');
    expect(uvLabel(null)).toBe('sin dato');
    expect(millimetresLabel(2.4)).toBe('2.4 mm');
    expect(millimetresLabel(null)).toBe('sin dato');
  });

  it('arma la etiqueta accesible de la celda con clima', () => {
    const label = buildWeatherAriaLabel(firstDay());
    expect(label).toBe(
      'Clima: Nublado. máxima 30°, mínima 20°. máxima probabilidad horaria de lluvia 0%',
    );
    expect(buildWeatherAriaLabel(null)).toBe('');
  });

  it('la etiqueta accesible omite lo que falta en vez de decir 0', () => {
    const label = buildWeatherAriaLabel(firstDay({ 0: ['prob', 'tMax'] }));
    expect(label).toBe('Clima: Nublado. máxima sin dato, mínima 20°');
  });
});
