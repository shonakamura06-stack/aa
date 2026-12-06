/**
 * Resúmenes por tramo del día y textos derivados.
 *
 * Regla dura: la **probabilidad de lluvia de un tramo es el máximo de sus
 * horas**, nunca la suma. Sumar porcentajes horarios produce cifras falsas
 * (180% de lluvia), así que está prohibido en el código y en el copy.
 */

import { describeWmo, type WeatherIcon } from './wmo';
import type { DayForecast, HourlyPoint } from './forecast';

export type SegmentId = 'morning' | 'afternoon' | 'night';

export interface SegmentDefinition {
  id: SegmentId;
  label: string;
  fromHour: number;
  toHour: number;
}

export const SEGMENTS: readonly SegmentDefinition[] = [
  { id: 'morning', label: 'Mañana', fromHour: 6, toHour: 11 },
  { id: 'afternoon', label: 'Tarde', fromHour: 12, toHour: 17 },
  { id: 'night', label: 'Noche', fromHour: 18, toHour: 23 },
] as const;

/** Las horas 0–5 quedan fuera de los tres tramos (solo se ven en "hora por hora"). */
export function segmentOfHour(hour: number): SegmentId | null {
  for (const segment of SEGMENTS) {
    if (hour >= segment.fromHour && hour <= segment.toHour) return segment.id;
  }
  return null;
}

export interface SegmentSummary {
  id: SegmentId;
  label: string;
  fromHour: number;
  toHour: number;
  tMin: number | null;
  tMax: number | null;
  /** Máximo del tramo (nunca suma). `null` si ninguna hora trae dato. */
  precipProb: number | null;
  /** Milímetros acumulados del tramo: una suma de mm sí es válida. */
  precipMm: number | null;
  windMaxKmh: number | null;
  uvMax: number | null;
  /** Código WMO más repetido entre las horas con dato. */
  code: number | null;
  icon: WeatherIcon | null;
  hoursWithData: number;
}

function round(value: number, digits = 0): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function maxOf(values: Array<number | null>): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return nums.length === 0 ? null : Math.max(...nums);
}

function minOf(values: Array<number | null>): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return nums.length === 0 ? null : Math.min(...nums);
}

function sumOf(values: Array<number | null>): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (nums.length === 0) return null;
  return nums.reduce((acc, v) => acc + v, 0);
}

function modeCode(points: HourlyPoint[]): number | null {
  const counts = new Map<number, number>();
  for (const point of points) {
    if (typeof point.code !== 'number') continue;
    counts.set(point.code, (counts.get(point.code) ?? 0) + 1);
  }
  let best: number | null = null;
  let bestCount = 0;
  for (const [code, count] of counts) {
    if (count > bestCount) {
      best = code;
      bestCount = count;
    }
  }
  return best;
}

export function summarizeSegment(
  day: DayForecast,
  segment: SegmentDefinition,
): SegmentSummary {
  const points = day.hourly.filter(
    (point) => point.hour >= segment.fromHour && point.hour <= segment.toHour,
  );
  const code = modeCode(points);
  const minTemp = minOf(points.map((p) => p.temp));
  const maxTemp = maxOf(points.map((p) => p.temp));
  const precipMm = sumOf(points.map((p) => p.precipMm));
  return {
    id: segment.id,
    label: segment.label,
    fromHour: segment.fromHour,
    toHour: segment.toHour,
    tMin: minTemp === null ? null : round(minTemp, 0),
    tMax: maxTemp === null ? null : round(maxTemp, 0),
    precipProb: maxOf(points.map((p) => p.precipProb)),
    precipMm: precipMm === null ? null : round(precipMm, 1),
    windMaxKmh: maxOf(points.map((p) => p.windKmh)),
    uvMax: maxOf(points.map((p) => p.uv)),
    code,
    icon: describeWmo(code)?.icon ?? null,
    hoursWithData: points.filter(
      (p) =>
        p.temp !== null ||
        p.precipProb !== null ||
        p.precipMm !== null ||
        p.windKmh !== null ||
        p.uv !== null,
    ).length,
  };
}

export function summarizeSegments(day: DayForecast): SegmentSummary[] {
  return SEGMENTS.map((segment) => summarizeSegment(day, segment));
}

/** Máximo del día para el chip del calendario; null si no hay dato. */
export function dayMaxTemp(day: DayForecast | null): number | null {
  if (!day) return null;
  return day.tMax === null ? null : round(day.tMax, 0);
}

/** Texto corto del día: "Lluvia ligera · 30° / 22°". */
export function dayHeadline(day: DayForecast): string {
  const wmo = describeWmo(day.code);
  const temps =
    day.tMax !== null && day.tMin !== null
      ? `${round(day.tMax, 0)}° / ${round(day.tMin, 0)}°`
      : day.tMax !== null
        ? `hasta ${round(day.tMax, 0)}°`
        : day.tMin !== null
          ? `desde ${round(day.tMin, 0)}°`
          : 'sin temperatura';
  return wmo ? `${wmo.label} · ${temps}` : `Sin descripción del cielo · ${temps}`;
}

export function probabilityLabel(probability: number | null): string {
  if (probability === null) return 'sin dato';
  return `hasta ${Math.round(probability)}%`;
}

export function windLabel(windKmh: number | null): string {
  if (windKmh === null) return 'sin dato';
  return `${Math.round(windKmh)} km/h`;
}

export function uvLabel(uv: number | null): string {
  if (uv === null) return 'sin dato';
  return `UV ${uv.toFixed(1)}`;
}

export function millimetresLabel(mm: number | null): string {
  if (mm === null) return 'sin dato';
  return `${mm.toFixed(1)} mm`;
}

/**
 * Etiqueta accesible de la celda con clima. Va en el `aria-label` del propio
 * botón del día: así el lector de pantalla anuncia el clima junto al conteo de
 * votos, sin añadir un control nuevo ni un tab-stop extra.
 */
export function buildWeatherAriaLabel(day: DayForecast | null): string {
  if (!day) return '';
  const parts: string[] = [];
  const wmo = describeWmo(day.code);
  if (wmo) parts.push(`Clima: ${wmo.label}`);
  if (day.tMax !== null || day.tMin !== null) {
    const max = day.tMax !== null ? `${round(day.tMax, 0)}°` : 'sin dato';
    const min = day.tMin !== null ? `${round(day.tMin, 0)}°` : 'sin dato';
    parts.push(`máxima ${max}, mínima ${min}`);
  }
  if (day.precipProbMax !== null) {
    parts.push(`probabilidad de lluvia hasta ${Math.round(day.precipProbMax)}%`);
  }
  return parts.join('. ');
}

/** Nota fija sobre qué significa la probabilidad (se muestra bajo los tramos). */
export const PROBABILITY_NOTE =
  'La probabilidad es la chance de que llueva en ese tramo (el máximo de sus horas), no cuánta agua va a caer.';

export const SAFETY_NOTE =
  'Es una referencia del clima, no una garantía de que la actividad sea segura: el pronóstico cambia.';
