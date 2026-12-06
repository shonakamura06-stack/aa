/**
 * Resúmenes por tramo del día y textos derivados.
 *
 * Dos reglas duras, por honestidad de la cifra:
 *  1. La probabilidad de un tramo es la **máxima probabilidad horaria** de sus
 *     horas, nunca la suma (sumar da 180%) y **tampoco** la probabilidad de que
 *     llueva durante todo el período. Por eso el texto dice exactamente qué es.
 *  2. Los milímetros solo se muestran como acumulado cuando el tramo tiene
 *     **todas** sus horas con dato. Si falta alguna, se dice y no se da total.
 *
 * Los cuatro tramos cubren el día completo (00–23), incluida la madrugada, y
 * cada uno muestra sus horas exactas.
 */

import { describeWmo, type WeatherIcon } from './wmo';
import type { DayForecast, HourlyPoint } from './forecast';

export type SegmentId = 'dawn' | 'morning' | 'afternoon' | 'night';

export interface SegmentDefinition {
  id: SegmentId;
  label: string;
  fromHour: number;
  toHour: number;
}

export const SEGMENTS: readonly SegmentDefinition[] = [
  { id: 'dawn', label: 'Madrugada', fromHour: 0, toHour: 5 },
  { id: 'morning', label: 'Mañana', fromHour: 6, toHour: 11 },
  { id: 'afternoon', label: 'Tarde', fromHour: 12, toHour: 17 },
  { id: 'night', label: 'Noche', fromHour: 18, toHour: 23 },
] as const;

export function segmentOfHour(hour: number): SegmentId | null {
  for (const segment of SEGMENTS) {
    if (hour >= segment.fromHour && hour <= segment.toHour) return segment.id;
  }
  return null;
}

/** "06:00–11:59": horas exactas del tramo, sin inventar un 24:00. */
export function formatHourRange(fromHour: number, toHour: number): string {
  const pad = (hour: number) => String(hour).padStart(2, '0');
  return `${pad(fromHour)}:00–${pad(toHour)}:59`;
}

export interface SegmentSummary {
  id: SegmentId;
  label: string;
  fromHour: number;
  toHour: number;
  expectedHours: number;
  tMin: number | null;
  tMax: number | null;
  /** Máxima probabilidad horaria del tramo (nunca la suma). */
  precipProbMax: number | null;
  /** Cuántas horas del tramo traen probabilidad. */
  precipHoursWithData: number;
  /**
   * Milímetros acumulados: **solo** si el tramo tiene todas sus horas con dato.
   * Si falta alguna hora, queda en `null` y la interfaz lo explica.
   */
  precipMm: number | null;
  precipComplete: boolean;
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

function present(values: Array<number | null>): number[] {
  return values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
}

function maxOf(values: Array<number | null>): number | null {
  const nums = present(values);
  return nums.length === 0 ? null : Math.max(...nums);
}

function minOf(values: Array<number | null>): number | null {
  const nums = present(values);
  return nums.length === 0 ? null : Math.min(...nums);
}

function sumOf(values: Array<number | null>): number | null {
  const nums = present(values);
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

export function summarizeSegment(day: DayForecast, segment: SegmentDefinition): SegmentSummary {
  const points = day.hourly.filter(
    (point) => point.hour >= segment.fromHour && point.hour <= segment.toHour,
  );
  const expectedHours = segment.toHour - segment.fromHour + 1;
  const code = modeCode(points);
  const minTemp = minOf(points.map((p) => p.temp));
  const maxTemp = maxOf(points.map((p) => p.temp));
  const precipHoursWithData = present(points.map((p) => p.precipMm)).length;
  const precipComplete = precipHoursWithData === expectedHours;
  const precipMm = precipComplete ? sumOf(points.map((p) => p.precipMm)) : null;

  return {
    id: segment.id,
    label: segment.label,
    fromHour: segment.fromHour,
    toHour: segment.toHour,
    expectedHours,
    tMin: minTemp === null ? null : round(minTemp, 0),
    tMax: maxTemp === null ? null : round(maxTemp, 0),
    precipProbMax: maxOf(points.map((p) => p.precipProb)),
    precipHoursWithData,
    precipMm: precipMm === null ? null : round(precipMm, 1),
    precipComplete,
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

/**
 * Etiqueta de la probabilidad. Dice **qué** mide: el máximo de una hora del
 * tramo, no la probabilidad del período completo.
 */
export function maxHourlyProbabilityLabel(probability: number | null): string {
  if (probability === null) return 'Máxima probabilidad horaria: sin dato';
  return `Máxima probabilidad horaria: ${Math.round(probability)}%`;
}

/** Acumulado de agua; si el tramo está incompleto, no se da un total falso. */
export function accumulatedRainLabel(
  mm: number | null,
  hoursWithData: number,
  expectedHours: number,
): string {
  if (mm !== null) return `Agua acumulada: ${mm.toFixed(1)} mm`;
  if (hoursWithData === 0) return 'Agua: sin dato';
  return `Agua: sin total (solo ${hoursWithData} de ${expectedHours} h con dato)`;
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
    parts.push(`máxima probabilidad horaria de lluvia ${Math.round(day.precipProbMax)}%`);
  }
  return parts.join('. ');
}

/** Qué mide la cifra de probabilidad (se muestra bajo los tramos). */
export const PROBABILITY_NOTE =
  '«Máxima probabilidad horaria» es la probabilidad más alta de una sola hora de ese tramo: no es la probabilidad de que llueva durante todo el período ni dice cuánta agua va a caer.';

/** Los mm solo se dan como acumulado con el tramo completo. */
export const RAIN_TOTAL_NOTE =
  'El agua acumulada solo se muestra cuando el tramo tiene todas sus horas con dato; si falta alguna, se avisa y no se da un total.';

export const SAFETY_NOTE =
  'Es una referencia del clima, no una garantía de que la actividad sea segura: el pronóstico cambia.';
