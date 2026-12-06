import { endsNextDay, formatTimeRange, isValidTime, normalizeTime } from './timeZone';
import type { Fechaya } from '../types';

const INVITE_CODE_REGEX = /^[a-f0-9]{24}$/;

/**
 * Returns the canonical public site origin, supporting VITE_SITE_URL for custom domains.
 */
export function getSiteOrigin(): string {
  const configured = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return typeof window !== 'undefined' ? window.location.origin : 'https://fechaya.vercel.app';
}

export function getSiteHost(): string {
  try {
    return new URL(getSiteOrigin()).host;
  } catch {
    return 'fechaya.vercel.app';
  }
}

/**
 * Strips Unicode BiDi override controls (Trojan Source / spoofing) and ASCII control characters.
 */
export function sanitizeText(input: string, allowNewlines = false): string {
  if (!input) return '';
  // eslint-disable-next-line no-control-regex
  let clean = input.replace(/[\u202A-\u202E\u2066-\u2069\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  if (!allowNewlines) {
    clean = clean.replace(/[\r\n\t]+/g, ' ');
  } else {
    clean = clean.replace(/\r\n?/g, '\n');
  }
  return clean.trim();
}

/**
 * Safely extracts and validates a 24-hex cryptographic invite code from a full URL or raw code.
 * Rejects path traversal, scripts, SQLi payloads, and open redirects.
 */
export function extractInviteCode(rawInput: string): string | null {
  const trimmed = sanitizeText(rawInput, false).toLowerCase();
  if (!trimmed) return null;

  if (INVITE_CODE_REGEX.test(trimmed)) {
    return trimmed;
  }

  const pathMatch = trimmed.match(/(?:\/j\/|[?&](?:j|code)=)([a-f0-9]{24})(?:[/?#&]|$)/);
  if (pathMatch && INVITE_CODE_REGEX.test(pathMatch[1])) {
    return pathMatch[1];
  }

  return null;
}

/** Dominios aceptados para el enlace del lugar (mapas conocidos). */
const MAP_HOST_ALLOWLIST = new Set([
  'maps.google.com',
  'www.google.com',
  'google.com',
  'maps.google.com.bo',
  'maps.app.goo.gl',
  'goo.gl',
  'maps.apple.com',
  'geo.apple.com',
  'waze.com',
  'www.waze.com',
  'ul.waze.com',
  'openstreetmap.org',
  'www.openstreetmap.org',
  'osm.org',
  'www.osm.org',
]);

/**
 * Valida el enlace del lugar antes de enviarlo al servidor.
 * Reglas: https obligatorio, host de un mapa conocido, sin credenciales
 * embebidas (`https://usuario@host`), máximo 500 caracteres.
 */
export function validateLocationUrl(raw: string): string | null {
  const value = sanitizeText(raw || '', false);
  if (!value) return null;

  if (value.length > 500) {
    return 'El enlace del lugar es demasiado largo (máximo 500 caracteres).';
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return 'El enlace del lugar no es válido. Pégalo completo (https://…).';
  }

  if (parsed.protocol !== 'https:') {
    return 'El enlace del lugar debe empezar por https:// (los enlaces http no se aceptan).';
  }

  if (parsed.username || parsed.password) {
    return 'El enlace del lugar no puede incluir usuario ni contraseña.';
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!MAP_HOST_ALLOWLIST.has(host)) {
    return 'Usa un enlace de Google Maps, Waze, OpenStreetMap o Apple Maps.';
  }

  return null;
}

export function isValidInviteCode(code: string | null | undefined): code is string {
  return typeof code === 'string' && INVITE_CODE_REGEX.test(code.trim().toLowerCase());
}

/**
 * Strict RFC 5545 text escaping for .ics calendar generation.
 * Prevents CRLF / property injection attacks.
 */
export function escapeIcsText(raw: string): string {
  const sanitized = sanitizeText(raw, true);
  return sanitized
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

function foldIcsLine(line: string): string {
  if (line.length <= 72) return line;
  const chunks: string[] = [];
  for (let i = 0; i < line.length; i += 72) {
    chunks.push(i === 0 ? line.slice(i, i + 72) : ' ' + line.slice(i, i + 72));
  }
  return chunks.join('\r\n');
}

export function buildIcsCalendarFile(
  junte: Fechaya,
  moments: Array<{ at_time: string; title: string; note: string }> = [],
): string | null {
  if (!junte.confirmed_date || !/^\d{4}-\d{2}-\d{2}$/.test(junte.confirmed_date)) {
    return null;
  }

  const compactDate = junte.confirmed_date.replace(/-/g, '');
  const [y, m, d] = junte.confirmed_date.split('-').map(Number);
  const nextDate = new Date(Date.UTC(y, m - 1, d + 1));
  const nextCompact = [
    nextDate.getUTCFullYear(),
    String(nextDate.getUTCMonth() + 1).padStart(2, '0'),
    String(nextDate.getUTCDate()).padStart(2, '0'),
  ].join('');

  const now = new Date();
  const stamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, '0'),
    String(now.getUTCDate()).padStart(2, '0'),
    'T',
    String(now.getUTCHours()).padStart(2, '0'),
    String(now.getUTCMinutes()).padStart(2, '0'),
    String(now.getUTCSeconds()).padStart(2, '0'),
    'Z',
  ].join('');

  const timeNote = junte.confirmed_time || junte.time_hint;
  const descParts = [
    junte.description ? junte.description : '',
    timeNote ? `Horario: ${timeNote}` : '',
    ...(moments.length > 0
      ? [`Momentos:\n${moments.map((m) => `${m.at_time} · ${m.title}${m.note ? ` (${m.note})` : ''}`).join('\n')}`]
      : []),
    'Organizado con Fechaya',
  ].filter(Boolean);

  const startTime = normalizeTime(junte.starts_at);
  const endTime = normalizeTime(junte.ends_at);
  const zone = String(junte.place_timezone ?? '').trim();
  const timed = Boolean(startTime && zone && isValidTime(startTime));

  const timedLines: string[] = [];
  if (timed) {
    const hhmm = (value: string) => value.replace(':', '');
    timedLines.push(`DTSTART;TZID=${zone}:${compactDate}T${hhmm(startTime as string)}00`);
    if (endTime) {
      const endCompact = endsNextDay(startTime, endTime) ? nextCompact : compactDate;
      timedLines.push(`DTEND;TZID=${zone}:${endCompact}T${hhmm(endTime)}00`);
    }
  } else {
    timedLines.push(`DTSTART;VALUE=DATE:${compactDate}`);
    timedLines.push(`DTEND;VALUE=DATE:${nextCompact}`);
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Fechaya//Calendario Grupal//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:junte-${junte.id}@junte`,
    `DTSTAMP:${stamp}`,
    ...timedLines,
    foldIcsLine(`SUMMARY:${escapeIcsText(junte.title)}`),
    foldIcsLine(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`),
    ...(junte.location_hint ? [foldIcsLine(`LOCATION:${escapeIcsText(junte.location_hint)}`)] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n') + '\r\n';
}

export function buildGoogleCalendarUrl(
  junte: Fechaya,
  moments: Array<{ at_time: string; title: string; note: string }> = [],
): string | null {
  if (!junte.confirmed_date || !/^\d{4}-\d{2}-\d{2}$/.test(junte.confirmed_date)) {
    return null;
  }
  const compactDate = junte.confirmed_date.replace(/-/g, '');
  const [y, m, d] = junte.confirmed_date.split('-').map(Number);
  const nextDate = new Date(Date.UTC(y, m - 1, d + 1));
  const nextCompact = [
    nextDate.getUTCFullYear(),
    String(nextDate.getUTCMonth() + 1).padStart(2, '0'),
    String(nextDate.getUTCDate()).padStart(2, '0'),
  ].join('');

  const timeNote = scheduleLine(junte) || junte.confirmed_time || junte.time_hint;
  const details = [
    junte.description,
    timeNote ? `Horario: ${timeNote}` : '',
    junte.confirmed_note ? junte.confirmed_note : '',
    ...(moments.length > 0
      ? [`Momentos:\n${moments.map((m) => `${m.at_time} · ${m.title}${m.note ? ` (${m.note})` : ''}`).join('\n')}`]
      : []),
    'Organizado con Fechaya',
  ]
    .filter(Boolean)
    .join('\n');

  const startTime = normalizeTime(junte.starts_at);
  const endTime = normalizeTime(junte.ends_at);
  const zone = String(junte.place_timezone ?? '').trim();
  const hhmm = (value: string) => value.replace(':', '');
  const timed = Boolean(startTime && endTime && zone && isValidTime(startTime) && isValidTime(endTime));
  const dates = timed
    ? `${compactDate}T${hhmm(startTime as string)}00/${(endsNextDay(startTime, endTime) ? nextCompact : compactDate)}T${hhmm(endTime as string)}00`
    : `${compactDate}/${nextCompact}`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: junte.title,
    dates,
    details,
  });
  if (timed) params.set('ctz', zone);
  const fullLocation = [junte.location_hint, junte.location_address].filter(Boolean).join(' — ');
  if (fullLocation) {
    params.set('location', fullLocation);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Línea de horario para textos y calendario: usa el rango estructurado cuando
 * existe y cae al texto heredado (`time_hint`) en juntes anteriores.
 * No agrega equivalencias: el mensaje se comparte y cada persona tiene su zona.
 */
function scheduleLine(junte: Fechaya): string {
  const range = formatTimeRange(junte.starts_at, junte.ends_at);
  if (!range) return junte.confirmed_time || junte.time_hint || '';
  const label = String(junte.place_label ?? '').trim();
  return label ? `${range} (${label})` : range;
}

export function buildInviteUrl(inviteCode: string): string {
  return `${getSiteOrigin()}/j/${inviteCode}`;
}

export function buildFullEventWhatsAppSummary(input: {
  junte: Fechaya;
  shareUrl?: string;
  formattedDate?: string;
  goingNames: string[];
  everyoneItems: Array<{ label: string; quantity?: string; missingNames: string[] }>;
  sharedItems: Array<{
    label: string;
    quantity?: string;
    maxClaims: number;
    claimers: string[];
  }>;
  moments?: Array<{ at_time: string; title: string; note: string }>;
}): string {
  const { junte, shareUrl, formattedDate, everyoneItems } = input;
  const blocks: string[] = [];

  blocks.push(`*${junte.title}*`);

  const details: string[] = [];
  if (junte.confirmed_date && formattedDate) {
    details.push(`*Fecha:* ${formattedDate}`);
  }
  const timeText = scheduleLine(junte);
  if (timeText) {
    details.push(`*Hora:* ${timeText}`);
  }
  if (input.moments && input.moments.length > 0) {
    details.push(
      `*Momentos:*\n${input.moments
        .map((moment) => `- ${moment.at_time} · ${moment.title}${moment.note ? ` (${moment.note})` : ''}`)
        .join('\n')}`,
    );
  }
  if (junte.location_hint || junte.location_address) {
    const place = [junte.location_hint, junte.location_address].filter(Boolean).join(' — ');
    details.push(`*Lugar:* ${place}`);
  }
  if (junte.location_url?.startsWith('https://')) {
    details.push(`*Ubicación:* ${junte.location_url}`);
  }
  if (details.length > 0) {
    blocks.push(details.join('\n'));
  }

  if (everyoneItems.length > 0) {
    const listLines = everyoneItems.map((item) => {
      const qty = item.quantity ? ` (${item.quantity})` : '';
      return `- ${item.label}${qty}`;
    });
    blocks.push(`*No te olvides de llevar (para todos):*\n${listLines.join('\n')}`);
  }

  if (shareUrl) {
    blocks.push(`*Mira todos los detalles, quién trae qué y la vaquita aquí:*\n${shareUrl}`);
  }

  return blocks.join('\n\n');
}

export function buildWhatsAppShareText(
  junte: Fechaya,
  shareUrl: string,
  formattedConfirmedDate?: string,
  bringItems?: Array<{ label: string; note?: string }>,
  closingNote?: string,
  moments?: Array<{ at_time: string; title: string; note: string }>,
): string {
  const lines: string[] = [];
  if (junte.confirmed_date && formattedConfirmedDate) {
    lines.push(`*${junte.title}* — Fecha confirmada`);
    const timeText = scheduleLine(junte);
    lines.push(`Día: ${formattedConfirmedDate}${timeText ? ` · ${timeText}` : ''}`);
    if (moments && moments.length > 0) {
      lines.push('\n*Momentos:*');
      for (const moment of moments) {
        lines.push(`- ${moment.at_time} · ${moment.title}${moment.note ? ` (${moment.note})` : ''}`);
      }
    }
    if (junte.location_hint) lines.push(`Lugar: ${junte.location_hint}`);
    if (junte.location_address) lines.push(`Dirección: ${junte.location_address}`);
    if (junte.location_url) lines.push(`Mapa: ${junte.location_url}`);
    if (junte.description) lines.push(`\n${junte.description}`);
    if (bringItems && bringItems.length > 0) {
      lines.push(`\n*Qué llevar:*`);
      for (const item of bringItems) {
        lines.push(`- ${item.label}${item.note ? ` (${item.note})` : ''}`);
      }
    }
    if (closingNote && closingNote.trim()) {
      lines.push(`\n${closingNote.trim()}`);
    }
    if (shareUrl) {
      lines.push(`\nVer lista y detalles: ${shareUrl}`);
    }
  } else {
    lines.push(`*${junte.title}*`);
    if (junte.description) lines.push(junte.description);
    if (junte.time_hint || junte.location_hint) {
      lines.push([junte.time_hint, junte.location_hint].filter(Boolean).join(' · '));
    }
    if (shareUrl) {
      lines.push(`\nMarca qué días puedes aquí:`);
      lines.push(shareUrl);
    }
  }
  return lines.join('\n');
}

/**
 * Maps raw database / auth / network errors to clean Spanish UX messages
 * without ever exposing internal SQL or table details.
 */
export function friendlyErrorMessage(err: unknown): string {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err && typeof (err as { message: unknown }).message === 'string'
        ? (err as { message: string }).message
        : '';

  if (!raw) return 'No se pudo completar la operación. Intenta nuevamente.';

  const knownPrefixes = [
    'RATE_LIMITED:',
    'LOCKED:',
    'INVALID_DATE:',
    'PAST_DATE:',
    'WEEKDAY_DISABLED:',
    'REASON_REQUIRED:',
    'INVALID_CODE:',
    'NOT_FOUND:',
    'FORBIDDEN:',
    'UNAUTHORIZED:',
    'INVALID_NAME:',
    'INVALID_ACTION:',
    'INVALID_ITEM:',
    'LIMIT_REACHED:',
    'INVALID_LINK:',
    'INVALID_DAYS:',
    'EXPIRED:',
  ];

  for (const prefix of knownPrefixes) {
    const idx = raw.indexOf(prefix);
    if (idx !== -1) {
      return raw.slice(idx + prefix.length).trim();
    }
  }

  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos.';
  }
  if (lower.includes('user already registered')) {
    return 'Ya existe una cuenta registrada con ese correo. Inicia sesión.';
  }
  if (lower.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 8 caracteres.';
  }
  if (lower.includes('same_password') || lower.includes('different from the old password')) {
    return 'Elige una contraseña distinta a la anterior.';
  }
  if (lower.includes('email rate limit') || lower.includes('over_email_send_rate_limit')) {
    return 'Se alcanzó el límite temporal de correos. Espera unos minutos o inicia sesión con contraseña.';
  }
  if (lower.includes('chk_confirmed_date_in_range')) {
    return 'La fecha confirmada queda fuera del nuevo rango. Quita la confirmación primero o amplía el rango.';
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
    return 'No hay conexión con el servidor en este momento. Verifica tu internet e intenta otra vez.';
  }
  if (lower.includes('anonymous sign-ins are disabled') || lower.includes('anonymous_provider_disabled')) {
    return 'El acceso como invitado no está habilitado en este proyecto. Crea tu cuenta gratuita con correo o entra con Google.';
  }
  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'No tienes permiso para realizar esta acción.';
  }

  return 'Ocurrió un problema inesperado. Intenta de nuevo en unos segundos.';
}

export function isAccessLostError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  const msg = 'message' in err ? String((err as { message?: unknown }).message ?? '').toLowerCase() : '';
  return (
    code === 'PGRST116' ||
    code === '42501' ||
    msg.includes('0 rows') ||
    msg.includes('row-level security') ||
    msg.includes('permission denied') ||
    msg.includes('not_found:')
  );
}
