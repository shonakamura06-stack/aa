/**
 * Cliente de pronóstico (Open-Meteo) y normalización de su respuesta.
 *
 * Decisiones que sostienen la honestidad de la capa de clima:
 *  - **Una** petición por lugar cubre 16 días (`forecast_days=16`).
 *  - `timezone=auto`: las horas que llegan son las del lugar del pronóstico,
 *    no las del navegador. Nunca se reinterpretan como UTC.
 *  - Todo valor ausente se guarda como `null`. No hay ceros de relleno.
 *  - `fetchedAtIso` es la **hora de consulta** (reloj del dispositivo), no la
 *    hora del modelo: se muestran por separado y con nombre distinto.
 */

import type { PlaceResult } from './geocoding';

export const FORECAST_DAYS = 16;

export const DAILY_VARIABLES = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'uv_index_max',
  'sunrise',
  'sunset',
] as const;

export const HOURLY_VARIABLES = [
  'temperature_2m',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'wind_speed_10m',
  'uv_index',
] as const;

export interface HourlyPoint {
  /** "2026-12-06T14:00" en hora local del lugar. */
  timeIso: string;
  date: string;
  hour: number;
  code: number | null;
  temp: number | null;
  /** % de probabilidad de precipitación (dato del modelo, sin inventar). */
  precipProb: number | null;
  precipMm: number | null;
  windKmh: number | null;
  uv: number | null;
}

export interface DayForecast {
  date: string;
  code: number | null;
  tMax: number | null;
  tMin: number | null;
  precipProbMax: number | null;
  windMaxKmh: number | null;
  uvMax: number | null;
  sunrise: string | null;
  sunset: string | null;
  hourly: HourlyPoint[];
}

export interface ForecastBundle {
  place: PlaceResult;
  /** Zona horaria del lugar (la que devolvió Open-Meteo). */
  timezone: string;
  utcOffsetSeconds: number | null;
  /** Hora de consulta, reloj del dispositivo (ISO). */
  fetchedAtIso: string;
  days: Map<string, DayForecast>;
  /** Primera y última fecha con datos realmente devueltos. */
  range: { start: string; end: string } | null;
  /** Días devueltos por la API (puede ser < 16 cerca del borde). */
  dayCount: number;
}

export function buildForecastUrl(place: Pick<PlaceResult, 'latitude' | 'longitude'>): string {
  const params = new URLSearchParams({
    latitude: place.latitude.toFixed(4),
    longitude: place.longitude.toFixed(4),
    timezone: 'auto',
    forecast_days: String(FORECAST_DAYS),
    temperature_unit: 'celsius',
    wind_speed_unit: 'kmh',
    precipitation_unit: 'mm',
    timeformat: 'iso8601',
    daily: DAILY_VARIABLES.join(','),
    hourly: HOURLY_VARIABLES.join(','),
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

function numOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function strOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function arrayAt(value: unknown, index: number): unknown {
  if (!Array.isArray(value)) return null;
  return value[index] ?? null;
}

/** "2026-12-06T14:00" → { date, hour }. Acepta también "2026-12-06". */
export function splitLocalTime(timeIso: string): { date: string; hour: number } | null {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?/.exec(timeIso);
  if (!match) return null;
  const hour = match[2] === undefined ? 0 : Number(match[2]);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return null;
  return { date: match[1], hour };
}

/**
 * Convierte la respuesta cruda de Open-Meteo en el modelo de la app.
 * Devuelve `null` si no hay nada utilizable: mejor "sin dato" que un bundle vacío.
 */
export function normalizeForecast(
  payload: unknown,
  place: PlaceResult,
  fetchedAtIso: string,
): ForecastBundle | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as Record<string, unknown>;
  const daily = root.daily as Record<string, unknown> | undefined;
  if (!daily || !Array.isArray(daily.time) || daily.time.length === 0) return null;

  const hourly = root.hourly as Record<string, unknown> | undefined;
  const hourlyTimes = Array.isArray(hourly?.time) ? (hourly!.time as unknown[]) : [];

  const hourlyByDate = new Map<string, HourlyPoint[]>();
  for (let i = 0; i < hourlyTimes.length; i += 1) {
    const raw = strOrNull(hourlyTimes[i]);
    if (!raw) continue;
    const split = splitLocalTime(raw);
    if (!split) continue;
    const point: HourlyPoint = {
      timeIso: raw,
      date: split.date,
      hour: split.hour,
      code: numOrNull(arrayAt(hourly?.weather_code, i)),
      temp: numOrNull(arrayAt(hourly?.temperature_2m, i)),
      precipProb: numOrNull(arrayAt(hourly?.precipitation_probability, i)),
      precipMm: numOrNull(arrayAt(hourly?.precipitation, i)),
      windKmh: numOrNull(arrayAt(hourly?.wind_speed_10m, i)),
      uv: numOrNull(arrayAt(hourly?.uv_index, i)),
    };
    const list = hourlyByDate.get(split.date);
    if (list) list.push(point);
    else hourlyByDate.set(split.date, [point]);
  }

  const days = new Map<string, DayForecast>();
  const dates: string[] = [];
  const dailyTimes = daily.time as unknown[];
  for (let i = 0; i < dailyTimes.length && dates.length < FORECAST_DAYS; i += 1) {
    const raw = strOrNull(dailyTimes[i]);
    if (!raw) continue;
    const split = splitLocalTime(raw);
    if (!split) continue;
    if (days.has(split.date)) continue;
    dates.push(split.date);
    days.set(split.date, {
      date: split.date,
      code: numOrNull(arrayAt(daily.weather_code, i)),
      tMax: numOrNull(arrayAt(daily.temperature_2m_max, i)),
      tMin: numOrNull(arrayAt(daily.temperature_2m_min, i)),
      precipProbMax: numOrNull(arrayAt(daily.precipitation_probability_max, i)),
      windMaxKmh: numOrNull(arrayAt(daily.wind_speed_10m_max, i)),
      uvMax: numOrNull(arrayAt(daily.uv_index_max, i)),
      sunrise: strOrNull(arrayAt(daily.sunrise, i)),
      sunset: strOrNull(arrayAt(daily.sunset, i)),
      hourly: (hourlyByDate.get(split.date) ?? []).slice().sort((a, b) => a.hour - b.hour),
    });
  }

  if (days.size === 0) return null;
  dates.sort();

  return {
    place,
    timezone: strOrNull(root.timezone) ?? place.timezone ?? 'UTC',
    utcOffsetSeconds: numOrNull(root.utc_offset_seconds),
    fetchedAtIso,
    days,
    range: { start: dates[0], end: dates[dates.length - 1] },
    dayCount: days.size,
  };
}

export function dayForecastFor(
  bundle: ForecastBundle | null,
  iso: string,
): DayForecast | null {
  if (!bundle) return null;
  return bundle.days.get(iso) ?? null;
}

export function hasForecastFor(bundle: ForecastBundle | null, iso: string): boolean {
  return Boolean(bundle?.days.has(iso));
}

/** true si la fecha existe pero el bundle no la cubre (fuera de ventana). */
export function isOutsideForecast(bundle: ForecastBundle | null, iso: string): boolean {
  if (!bundle || !bundle.range) return true;
  if (bundle.days.has(iso)) return false;
  return iso < bundle.range.start || iso > bundle.range.end;
}

const MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

function partsOf(iso: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** "6 – 21 dic 2026" o "28 dic 2026 – 12 ene 2027". */
export function formatRangeLabel(range: { start: string; end: string } | null): string {
  if (!range) return 'Sin fechas con pronóstico';
  const start = partsOf(range.start);
  const end = partsOf(range.end);
  if (!start || !end) return `${range.start} – ${range.end}`;
  const startMonth = MONTHS_SHORT[start.month - 1];
  const endMonth = MONTHS_SHORT[end.month - 1];
  if (start.year === end.year && start.month === end.month) {
    return `${start.day} – ${end.day} ${endMonth} ${end.year}`;
  }
  if (start.year === end.year) {
    return `${start.day} ${startMonth} – ${end.day} ${endMonth} ${end.year}`;
  }
  return `${start.day} ${startMonth} ${start.year} – ${end.day} ${endMonth} ${end.year}`;
}

/** "14:00" sin tocar el huso: la hora ya viene local al lugar. */
export function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

/** Días entre dos fechas ISO (b - a), sin DST. */
export function daysBetweenISO(a: string, b: string): number | null {
  const pa = partsOf(a);
  const pb = partsOf(b);
  if (!pa || !pb) return null;
  const msA = Date.UTC(pa.year, pa.month - 1, pa.day);
  const msB = Date.UTC(pb.year, pb.month - 1, pb.day);
  return Math.round((msB - msA) / 86_400_000);
}

/** "4 dic 2026, 10:32" en la zona indicada (por defecto, la del dispositivo). */
export function formatFetchedAt(isoTimestamp: string, timezone?: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return 'hora desconocida';
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
}

export type UncertaintyLevel = 'high' | 'medium' | 'low' | 'past' | 'unknown';

export interface UncertaintyInfo {
  level: UncertaintyLevel;
  daysAhead: number | null;
  text: string;
}

/**
 * La confianza baja con la distancia. Nunca se promete precisión ni se dice
 * que un día «es estable»: para 10 días vista el pronóstico es una tendencia, y
 * así se escribe.
 */
export function uncertaintyForDay(iso: string, todayIso: string): UncertaintyInfo {
  const daysAhead = daysBetweenISO(todayIso, iso);
  if (daysAhead === null) {
    return { level: 'unknown', daysAhead: null, text: 'No pudimos ubicar esta fecha.' };
  }
  if (daysAhead < 0) {
    return {
      level: 'past',
      daysAhead,
      text: 'Esta fecha ya pasó: Open-Meteo no da pronóstico histórico aquí.',
    };
  }
  if (daysAhead <= 3) {
    return {
      level: 'high',
      daysAhead,
      text: 'A pocos días el pronóstico suele acertar más, pero puede cambiar igual.',
    };
  }
  if (daysAhead <= 7) {
    return {
      level: 'medium',
      daysAhead,
      text: 'A esta distancia el pronóstico puede cambiar bastante. Revísalo antes del junte.',
    };
  }
  if (daysAhead <= FORECAST_DAYS - 1) {
    return {
      level: 'low',
      daysAhead,
      text: 'Muy lejos: sirve como tendencia, no como pronóstico firme ni como certeza.',
    };
  }
  return {
    level: 'unknown',
    daysAhead,
    text: `Open-Meteo no llega tan lejos: el pronóstico cubre ${FORECAST_DAYS} días.`,
  };
}
