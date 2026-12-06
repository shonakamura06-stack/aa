/**
 * Horas del junte: formato, rango y equivalencia en la hora de cada persona.
 *
 * Reglas decididas por Sho (4 dic 2026):
 *  - la hora del evento es la **del lugar**, con zona IANA elegida por ciudad
 *    (o corregida a mano) y aviso si no se puede obtener;
 *  - sin zona **no se inventan equivalencias**;
 *  - el fin es opcional y puede cruzar medianoche (22:00 → 02:00);
 *  - la equivalencia se muestra solo cuando la zona de quien mira difiere.
 *
 * Todo aquí es puro y no toca red ni base de datos.
 */

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidTime(value: string | null | undefined): boolean {
  return typeof value === 'string' && TIME_RE.test(value.trim());
}

export function normalizeTime(value: string | null | undefined): string | null {
  if (!isValidTime(value)) return null;
  return String(value).trim().slice(0, 5);
}

export function parseTimeToMinutes(value: string | null | undefined): number | null {
  const time = normalizeTime(value);
  if (!time) return null;
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** ¿El fin cae al día siguiente? Solo con las dos horas y fin < inicio. */
export function endsNextDay(start: string | null | undefined, end: string | null | undefined): boolean {
  const a = parseTimeToMinutes(start);
  const b = parseTimeToMinutes(end);
  if (a === null || b === null) return false;
  return b < a;
}

/** «20:00 – 23:30», «22:00 – 02:00 (día siguiente)», «20:00» o null. */
export function formatTimeRange(
  start: string | null | undefined,
  end: string | null | undefined,
): string | null {
  const from = normalizeTime(start);
  const to = normalizeTime(end);
  if (!from && !to) return null;
  if (from && !to) return from;
  if (!from && to) return `hasta ${to}`;
  const suffix = endsNextDay(from, to) ? ' (día siguiente)' : '';
  return `${from} – ${to}${suffix}`;
}

function safeZone(zone: string | null | undefined): string | null {
  const value = String(zone ?? '').trim();
  if (!value) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date(0));
    return value;
  } catch {
    return null;
  }
}

/** Zona del navegador de quien mira; null si el entorno no la expone. */
export function viewerTimeZone(): string | null {
  try {
    return safeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return null;
  }
}

function partsInZone(date: Date, zone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(date);
  const read = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
  };
}

function addDaysISO(dateISO: string, days: number): string {
  const [year, month, day] = dateISO.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return [
    next.getUTCFullYear(),
    String(next.getUTCMonth() + 1).padStart(2, '0'),
    String(next.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

/**
 * Instante UTC de una hora local en una zona IANA. Se corrige dos veces por si
 * el día del cambio de horario cae justo en esa hora.
 */
export function zonedInstant(
  dateISO: string,
  time: string,
  zone: string,
): number | null {
  const normalized = normalizeTime(time);
  const validZone = safeZone(zone);
  if (!normalized || !validZone || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return null;
  const [year, month, day] = dateISO.split('-').map(Number);
  const [hours, minutes] = normalized.split(':').map(Number);
  const target = Date.UTC(year, month - 1, day, hours, minutes);
  let guess = target;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const local = partsInZone(new Date(guess), validZone);
    const asIfUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
    guess -= asIfUtc - target;
  }
  return guess;
}

function formatInZone(instant: number, zone: string): string | null {
  const validZone = safeZone(zone);
  if (!validZone) return null;
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: validZone,
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(instant));
  } catch {
    return null;
  }
}

export interface LocalEquivalence {
  /** Hora en el lugar del junte, tal cual se guardó. */
  place: string;
  /** Hora local de quien mira, solo si su zona difiere de la del lugar. */
  local: string | null;
  viewerZone: string | null;
}

/**
 * Equivalencia para mostrar junto a una hora del lugar.
 *
 * Devuelve `local: null` cuando no hay zona del lugar, cuando la zona de quien
 * mira es la misma, o cuando el navegador no puede calcularla. Nunca inventa.
 */
export function localEquivalence(
  dateISO: string | null | undefined,
  time: string | null | undefined,
  placeZone: string | null | undefined,
  viewerZone: string | null = viewerTimeZone(),
): LocalEquivalence | null {
  const placeTime = normalizeTime(time);
  const zone = safeZone(placeZone);
  if (!placeTime || !zone || !dateISO) return null;

  const placeFormatted = formatInZone(
    zonedInstant(dateISO, placeTime, zone) ?? NaN,
    zone,
  );
  const base: LocalEquivalence = {
    place: placeFormatted ?? placeTime,
    local: null,
    viewerZone: viewerZone ?? null,
  };

  const viewer = safeZone(viewerZone);
  if (!viewer || viewer === zone) return base;

  const instant = zonedInstant(dateISO, placeTime, zone);
  if (instant === null) return base;
  const viewerTime = formatInZone(instant, viewer);
  if (!viewerTime || viewerTime === base.place) return base;

  return { ...base, local: viewerTime };
}

/**
 * Texto corto para la interfaz: «20:00 (Santa Cruz) · 21:00 en tu hora».
 * Si no hay equivalencia, devuelve solo la hora del lugar con su etiqueta.
 */
export function formatScheduleForViewer(input: {
  dateISO?: string | null;
  start: string | null | undefined;
  end?: string | null | undefined;
  placeZone?: string | null;
  placeLabel?: string | null;
  viewerZone?: string | null;
}): { place: string; local: string | null } | null {
  const range = formatTimeRange(input.start, input.end);
  if (!range) return null;
  const label = String(input.placeLabel ?? '').trim();
  const withLabel = label ? `${range} (${label})` : range;

  const equivalence = localEquivalence(
    input.dateISO ?? null,
    normalizeTime(input.start),
    input.placeZone ?? null,
    input.viewerZone ?? viewerTimeZone(),
  );

  return {
    place: withLabel,
    local: equivalence?.local ? `${equivalence.local} en tu hora` : null,
  };
}

/** Fechas de referencia admitidas al calcular equivalencias. */
export function referenceDateISO(input: {
  confirmed_date?: string | null;
  date_range_start?: string | null;
  endsNextDay?: boolean;
}): string | null {
  const base = input.confirmed_date || input.date_range_start || null;
  if (!base || !/^\d{4}-\d{2}-\d{2}$/.test(base)) return null;
  return input.endsNextDay ? addDaysISO(base, 1) : base;
}
