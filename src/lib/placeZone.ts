/**
 * Ciudad del junte → zona IANA.
 *
 * Se usa el mismo proveedor que el clima (Open-Meteo) y **solo** cuando la
 * persona pulsa «Buscar zona»: escribir la ciudad no dispara ninguna consulta.
 * Si no hay red o no aparece la ciudad, se devuelve null y el junte se puede
 * crear igual (sin equivalencias, como decidió Sho).
 *
 * La zona se puede corregir a mano; aquí solo se propone.
 */

export interface PlaceZoneResult {
  /** «Santa Cruz de la Sierra, Bolivia» */
  label: string;
  /** Zona IANA, p. ej. America/La_Paz */
  timezone: string;
  latitude: number;
  longitude: number;
}

interface GeocodingRow {
  name?: string;
  country?: string;
  admin1?: string;
  timezone?: string;
  latitude?: number;
  longitude?: number;
}

export async function lookupPlaceZone(
  query: string,
  signal?: AbortSignal,
): Promise<PlaceZoneResult | null> {
  const name = query.trim();
  if (name.length < 2) return null;

  const params = new URLSearchParams({
    name,
    count: '5',
    language: 'es',
    format: 'json',
  });
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal });
  if (!res.ok) return null;
  const data = (await res.json()) as { results?: GeocodingRow[] };
  const row = (data.results ?? []).find((item) => item.timezone && item.name);
  if (!row?.timezone || !row.name) return null;

  return {
    label: [row.name, row.admin1 && row.admin1 !== row.name ? row.admin1 : null, row.country]
      .filter(Boolean)
      .join(', ')
      .slice(0, 80),
    timezone: row.timezone,
    latitude: Number(row.latitude ?? 0),
    longitude: Number(row.longitude ?? 0),
  };
}

/** Zonas que el navegador conoce, para el selector manual. */
export function knownTimeZones(): string[] {
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
      .supportedValuesOf?.('timeZone');
    if (Array.isArray(supported) && supported.length > 0) return supported;
  } catch {
    /* navegador viejo */
  }
  return ['America/La_Paz', 'America/Argentina/Buenos_Aires', 'America/Sao_Paulo', 'Europe/Madrid', 'UTC'];
}
