/**
 * Geocodificación (Open-Meteo Geocoding API).
 *
 * Límites que este archivo hace cumplir:
 *  - Nunca se manda el lugar del junte tal cual. El texto libre o una dirección
 *    se rechazan aquí, antes de construir la URL.
 *  - Solo viaja el nombre de una ciudad escrito (y confirmado) por la persona.
 *  - Los resultados se deduplican por coordenadas y se presentan con
 *    provincia/país, porque hay ciudades homónimas (Santa Cruz de la Sierra
 *    existe en Bolivia y en España).
 */

import { WeatherError } from './errors';

export interface PlaceResult {
  /** Identificador estable: coords redondeadas (la API no siempre trae `id`). */
  id: string;
  name: string;
  admin1: string | null;
  admin2: string | null;
  country: string | null;
  countryCode: string | null;
  latitude: number;
  longitude: number;
  timezone: string | null;
  population: number | null;
  /** "Santa Cruz de la Sierra, Departamento de Santa Cruz, Bolivia" */
  label: string;
}

/** Marcas de dirección o frase que no son un nombre de ciudad. */
const ADDRESS_MARKERS = [
  'calle',
  'avenida',
  'av.',
  'av',
  'dpto',
  'depto',
  'departamento',
  'piso',
  'km',
  'esquina',
  'frente',
  'cerca',
  'entre',
  'edificio',
  'condominio',
  'barrio',
  'urbanizacion',
  'urbanización',
  'zona',
];

const MAX_QUERY_CHARS = 56;
const MAX_QUERY_WORDS = 6;

/**
 * Limpia y valida lo que la persona escribió como ciudad.
 * Devuelve `null` cuando no debe salir del navegador.
 */
export function sanitizeCityQuery(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const collapsed = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (collapsed.length < 2) return null;
  if (collapsed.length > MAX_QUERY_CHARS) return null;
  // Solo letras (con acentos), espacios y separadores de nombre.
  if (!/^[\p{L}\p{M} .'’-]+$/u.test(collapsed)) return null;
  const words = collapsed.split(' ').filter(Boolean);
  if (words.length > MAX_QUERY_WORDS) return null;
  const lowered = words.map((w) => w.toLowerCase().replace(/[.'’]/g, ''));
  if (lowered.some((w) => ADDRESS_MARKERS.includes(w))) return null;
  if (lowered.some((w) => ADDRESS_MARKERS.includes(`${w}.`))) return null;
  return collapsed;
}

export interface CityHint {
  /** Ciudad limpia que se puede ofrecer como sugerencia (nunca se envía sola). */
  city: string | null;
  /** Motivo en español cuando el lugar del junte no sirve como ciudad. */
  reason: 'empty' | 'address-or-free-text' | 'clean';
}

const STREET_NUMBER = /\d/;

/**
 * Decide si el "lugar" del junte se puede ofrecer como sugerencia de ciudad.
 *
 * Nunca se usa automáticamente: solo rellena una sugerencia que la persona
 * tiene que aceptar. Si hay números, direcciones o frases, no se ofrece nada.
 */
export function cityHintFromJunteLocation(locationHint: string | null | undefined): CityHint {
  const raw = (locationHint ?? '').trim();
  if (!raw) return { city: null, reason: 'empty' };
  if (STREET_NUMBER.test(raw) || /https?:|@|#|\//i.test(raw)) {
    return { city: null, reason: 'address-or-free-text' };
  }
  // "Casa de Ana, Santa Cruz" → nos quedamos con el último tramo, si es limpio.
  const parts = raw
    .split(/[,;|]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const candidates = [parts[parts.length - 1] ?? raw, ...parts];
  for (const candidate of candidates) {
    const clean = sanitizeCityQuery(candidate);
    if (clean) return { city: clean, reason: 'clean' };
  }
  return { city: null, reason: 'address-or-free-text' };
}

export function buildGeocodeUrl(query: string): string {
  const params = new URLSearchParams({
    name: query,
    count: '6',
    language: 'es',
    format: 'json',
  });
  return `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
}

interface RawGeocodeResult {
  id?: number | string;
  name?: string;
  latitude?: number;
  longitude?: number;
  admin1?: string | null;
  admin2?: string | null;
  country?: string | null;
  country_code?: string | null;
  timezone?: string | null;
  population?: number | null;
}

function textOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function buildPlaceLabel(parts: {
  name: string;
  admin1: string | null;
  country: string | null;
}): string {
  return [parts.name, parts.admin1, parts.country].filter(Boolean).join(', ');
}

/** Normaliza y deduplica la respuesta del geocodificador. */
export function normalizeGeocodeResults(payload: unknown): PlaceResult[] {
  if (!payload || typeof payload !== 'object') return [];
  const results = (payload as { results?: unknown }).results;
  if (!Array.isArray(results)) return [];

  const seen = new Set<string>();
  const places: PlaceResult[] = [];
  for (const item of results as RawGeocodeResult[]) {
    if (!item || typeof item !== 'object') continue;
    const name = textOrNull(item.name);
    const latitude = numberOrNull(item.latitude);
    const longitude = numberOrNull(item.longitude);
    if (!name || latitude === null || longitude === null) continue;
    const id = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const admin1 = textOrNull(item.admin1);
    const admin2 = textOrNull(item.admin2);
    const country = textOrNull(item.country);
    const countryCode = textOrNull(item.country_code);
    places.push({
      id,
      name,
      admin1,
      admin2,
      country,
      countryCode,
      latitude,
      longitude,
      timezone: textOrNull(item.timezone),
      population: numberOrNull(item.population),
      label: buildPlaceLabel({ name, admin1, country }),
    });
  }
  return places.slice(0, 6);
}

/**
 * Segunda mitad del flujo: descarta resultados que no se pueden usar para un
 * pronóstico (sin coordenadas ya se filtró) y evita repetir el mismo nombre
 * con distinto acento administrativo.
 */
export function chooseDistinctPlaces(places: PlaceResult[]): PlaceResult[] {
  const seen = new Set<string>();
  return places.filter((place) => {
    const key = place.label.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Error uniforme cuando el geocodificador no devuelve nada usable. */
export function noPlacesError(query: string): WeatherError {
  return new WeatherError(
    'geocoding-empty',
    `No encontramos “${query}”. Prueba con el nombre de la ciudad y, si hace falta, el país.`,
  );
}
