import { describe, expect, it } from 'vitest';
import {
  FORECAST_DAYS,
  buildForecastUrl,
  dayForecastFor,
  daysBetweenISO,
  formatFetchedAt,
  formatHourLabel,
  formatRangeLabel,
  hasForecastFor,
  isOutsideForecast,
  normalizeForecast,
  splitLocalTime,
  uncertaintyForDay,
} from '../src/lib/weather/forecast';
import { REAL_OPEN_METEO_DAYS, SANTA_CRUZ, buildForecastPayload } from './weatherFixtures';

const FETCHED_AT = '2026-12-06T14:32:00.000Z';

describe('buildForecastUrl', () => {
  it('pide 16 días, zona horaria del lugar y las variables que usa la interfaz', () => {
    const url = new URL(buildForecastUrl(SANTA_CRUZ));
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url.searchParams.get('forecast_days')).toBe(String(FORECAST_DAYS));
    expect(url.searchParams.get('timezone')).toBe('auto');
    expect(url.searchParams.get('latitude')).toBe('-17.7863');
    expect(url.searchParams.get('longitude')).toBe('-63.1812');
    const daily = url.searchParams.get('daily') ?? '';
    for (const variable of [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'uv_index_max',
      'sunrise',
      'sunset',
    ]) {
      expect(daily).toContain(variable);
    }
    const hourly = url.searchParams.get('hourly') ?? '';
    for (const variable of [
      'temperature_2m',
      'precipitation_probability',
      'precipitation',
      'weather_code',
      'wind_speed_10m',
      'uv_index',
    ]) {
      expect(hourly).toContain(variable);
    }
  });

  it('no incluye ningún dato del junte en la petición', () => {
    const url = buildForecastUrl(SANTA_CRUZ);
    expect(url).not.toMatch(/junte|018b51f9|cumple|notas|title/i);
  });
});

describe('splitLocalTime', () => {
  it('lee hora y fecha locales sin convertirlas a UTC', () => {
    expect(splitLocalTime('2026-12-06T14:00')).toEqual({ date: '2026-12-06', hour: 14 });
    expect(splitLocalTime('2026-12-06T00:00')).toEqual({ date: '2026-12-06', hour: 0 });
    expect(splitLocalTime('2026-12-06')).toEqual({ date: '2026-12-06', hour: 0 });
  });

  it('rechaza horas imposibles o textos raros', () => {
    expect(splitLocalTime('2026-12-06T25:00')).toBeNull();
    expect(splitLocalTime('mañana')).toBeNull();
    expect(splitLocalTime('')).toBeNull();
  });
});

describe('normalizeForecast', () => {
  it('arma 16 días con horas locales del lugar', () => {
    const bundle = normalizeForecast(buildForecastPayload(), SANTA_CRUZ, FETCHED_AT);
    expect(bundle).not.toBeNull();
    expect(bundle!.days.size).toBe(16);
    expect(bundle!.range).toEqual({ start: '2026-12-06', end: '2026-12-21' });
    expect(bundle!.timezone).toBe('America/La_Paz');
    expect(bundle!.dayCount).toBe(16);

    const first = bundle!.days.get('2026-12-06')!;
    expect(first.hourly).toHaveLength(24);
    expect(first.hourly[0].hour).toBe(0);
    expect(first.hourly[0].timeIso).toBe('2026-12-06T00:00');
    expect(first.tMax).toBe(30);
    expect(first.tMin).toBe(20);
  });

  it('nunca inventa ceros: lo que falta queda en null', () => {
    const partial = buildForecastPayload({
      days: 2,
      nullDays: { 0: ['code', 'tMax', 'tMin', 'prob', 'wind', 'uv'], 1: ['hourly'] },
    });
    const bundle = normalizeForecast(partial, SANTA_CRUZ, FETCHED_AT)!;
    const day0 = bundle.days.get('2026-12-06')!;
    expect(day0.code).toBeNull();
    expect(day0.tMax).toBeNull();
    expect(day0.tMin).toBeNull();
    expect(day0.precipProbMax).toBeNull();
    expect(day0.windMaxKmh).toBeNull();
    expect(day0.uvMax).toBeNull();

    const day1 = bundle.days.get('2026-12-07')!;
    expect(day1.hourly.every((point) => point.temp === null)).toBe(true);
    expect(day1.hourly.every((point) => point.precipProb === null)).toBe(true);
  });

  it('respeta el techo de 16 días aunque la API devuelva más', () => {
    const bundle = normalizeForecast(buildForecastPayload({ days: 20 }), SANTA_CRUZ, FETCHED_AT)!;
    expect(bundle.days.size).toBe(16);
    expect(bundle.range!.end).toBe('2026-12-21');
  });

  it('devuelve null si no hay nada utilizable', () => {
    expect(normalizeForecast(null, SANTA_CRUZ, FETCHED_AT)).toBeNull();
    expect(normalizeForecast({}, SANTA_CRUZ, FETCHED_AT)).toBeNull();
    expect(
      normalizeForecast({ daily: { time: [] } }, SANTA_CRUZ, FETCHED_AT),
    ).toBeNull();
    expect(normalizeForecast({ daily: { time: ['no-es-fecha'] } }, SANTA_CRUZ, FETCHED_AT)).toBeNull();
  });

  it('tolera que falten arrays enteros sin romper', () => {
    const payload = buildForecastPayload({ days: 1 });
    const withoutHourly = { ...payload, hourly: undefined };
    const bundle = normalizeForecast(withoutHourly, SANTA_CRUZ, FETCHED_AT)!;
    expect(bundle.days.size).toBe(1);
    expect(bundle.days.get('2026-12-06')!.hourly).toEqual([]);
  });

  it('consulta solo fechas que la API devolvió', () => {
    const bundle = normalizeForecast(buildForecastPayload({ days: 3 }), SANTA_CRUZ, FETCHED_AT)!;
    expect(hasForecastFor(bundle, '2026-12-06')).toBe(true);
    expect(hasForecastFor(bundle, '2026-12-09')).toBe(false);
    expect(dayForecastFor(bundle, '2026-12-09')).toBeNull();
    expect(isOutsideForecast(bundle, '2026-12-09')).toBe(true);
    expect(isOutsideForecast(bundle, '2026-12-01')).toBe(true);
    expect(isOutsideForecast(bundle, '2026-12-07')).toBe(false);
  });
});

describe('contrato con la API real (Santa Cruz genérico, sin datos de personas)', () => {
  it('normaliza una respuesta capturada de Open-Meteo sin inventar nada', () => {
    const bundle = normalizeForecast(REAL_OPEN_METEO_DAYS, SANTA_CRUZ, FETCHED_AT)!;
    expect(bundle.days.size).toBe(3);
    expect(bundle.range).toEqual({ start: '2026-12-06', end: '2026-12-08' });
    expect(bundle.timezone).toBe('America/La_Paz');
    expect(bundle.utcOffsetSeconds).toBe(-14400);

    const first = bundle.days.get('2026-12-06')!;
    expect(first.code).toBe(51);
    expect(first.tMax).toBe(29.8);
    expect(first.tMin).toBe(21.6);
    expect(first.precipProbMax).toBe(67);
    expect(first.windMaxKmh).toBe(32.4);
    expect(first.uvMax).toBe(9.7);
    // Esa respuesta no traía bloque `hourly`: queda vacío, no inventado.
    expect(first.hourly).toEqual([]);
    // El día 8 vino con tormenta (95) y 80% de lluvia.
    expect(bundle.days.get('2026-12-08')!.code).toBe(95);
    expect(bundle.days.get('2026-12-08')!.precipProbMax).toBe(80);
  });
});

describe('textos de fecha y hora', () => {
  it('formatea rangos dentro del mismo mes y entre meses o años', () => {
    expect(formatRangeLabel({ start: '2026-12-06', end: '2026-12-21' })).toBe('6 – 21 dic 2026');
    expect(formatRangeLabel({ start: '2026-12-28', end: '2027-01-12' })).toBe(
      '28 dic 2026 – 12 ene 2027',
    );
    expect(formatRangeLabel({ start: '2026-11-29', end: '2026-12-04' })).toBe(
      '29 nov – 4 dic 2026',
    );
    expect(formatRangeLabel(null)).toBe('Sin fechas con pronóstico');
  });

  it('muestra la hora de consulta con el reloj indicado', () => {
    expect(formatFetchedAt(FETCHED_AT, 'America/La_Paz')).toBe('6 dic 2026, 10:32');
    expect(formatFetchedAt(FETCHED_AT, 'UTC')).toBe('6 dic 2026, 14:32');
    expect(formatFetchedAt('no-es-fecha')).toBe('hora desconocida');
  });

  it('etiqueta las horas en formato 24 h', () => {
    expect(formatHourLabel(0)).toBe('00:00');
    expect(formatHourLabel(9)).toBe('09:00');
    expect(formatHourLabel(23)).toBe('23:00');
  });

  it('calcula días entre fechas sin líos de huso', () => {
    expect(daysBetweenISO('2026-12-06', '2026-12-06')).toBe(0);
    expect(daysBetweenISO('2026-12-06', '2026-12-20')).toBe(14);
    expect(daysBetweenISO('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetweenISO('2026-12-06', 'ayer')).toBeNull();
  });
});

describe('incertidumbre', () => {
  it('baja la confianza con la distancia y no promete nada para el pasado', () => {
    expect(uncertaintyForDay('2026-12-06', '2026-12-06').level).toBe('high');
    expect(uncertaintyForDay('2026-12-09', '2026-12-06').level).toBe('high');
    expect(uncertaintyForDay('2026-12-10', '2026-12-06').level).toBe('medium');
    expect(uncertaintyForDay('2026-12-13', '2026-12-06').level).toBe('medium');
    expect(uncertaintyForDay('2026-12-14', '2026-12-06').level).toBe('low');
    expect(uncertaintyForDay('2026-12-21', '2026-12-06').level).toBe('low');
    expect(uncertaintyForDay('2026-12-30', '2026-12-06').level).toBe('unknown');
    expect(uncertaintyForDay('2026-12-01', '2026-12-06').level).toBe('past');
  });

  it('lo dice con palabras, sin garantías', () => {
    expect(uncertaintyForDay('2026-12-19', '2026-12-06').text).toMatch(/tendencia/i);
    expect(uncertaintyForDay('2026-12-01', '2026-12-06').text).toMatch(/ya pasó/i);
    expect(uncertaintyForDay('2026-12-30', '2026-12-06').text).toMatch(/16 días/);
  });
});
