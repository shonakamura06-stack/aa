import type { DailyWeather } from '../types';

const weatherCache = new Map<string, Map<string, DailyWeather>>();

function mapWmoCode(code: number): { icon: string; label: string } {
  if (code === 0) return { icon: 'sun', label: 'Despejado' };
  if (code <= 3) return { icon: 'partly-cloudy', label: 'Parcialmente nublado' };
  if (code <= 48) return { icon: 'fog', label: 'Neblina' };
  if (code <= 67) return { icon: 'rain', label: 'Lluvia' };
  if (code <= 77) return { icon: 'snow', label: 'Nieve' };
  if (code <= 82) return { icon: 'showers', label: 'Chubascos' };
  return { icon: 'storm', label: 'Tormenta' };
}

function extractCityCandidate(locationHint: string): string | null {
  const cleaned = locationHint
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/[()]/g, ' ')
    .trim();
  if (cleaned.length < 3) return null;
  // Take last comma-separated part if present (e.g., "Cancha Norte, Santa Cruz" -> "Santa Cruz")
  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
  const candidate = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return candidate && candidate.length >= 3 ? candidate.slice(0, 60) : null;
}

export async function fetchForecastForLocation(
  locationHint: string,
): Promise<{ placeLabel: string; days: Map<string, DailyWeather> } | null> {
  const query = extractCityCandidate(locationHint);
  if (!query) return null;

  const cacheKey = query.toLowerCase();
  const cached = weatherCache.get(cacheKey);
  if (cached) {
    return { placeLabel: query, days: cached };
  }

  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=es&format=json`,
    );
    if (!geoRes.ok) return null;
    const geoJson = (await geoRes.json()) as {
      results?: Array<{ name: string; latitude: number; longitude: number }>;
    };
    const match = geoJson.results?.[0];
    if (!match) return null;

    const forecastRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${match.latitude}&longitude=${match.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=14&timezone=auto`,
    );
    if (!forecastRes.ok) return null;
    const forecastJson = (await forecastRes.json()) as {
      daily?: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
      };
    };

    const daily = forecastJson.daily;
    if (!daily || !Array.isArray(daily.time)) return null;

    const map = new Map<string, DailyWeather>();
    for (let i = 0; i < daily.time.length; i += 1) {
      const { icon, label } = mapWmoCode(daily.weather_code[i] ?? 0);
      map.set(daily.time[i], {
        date: daily.time[i],
        icon,
        label,
        maxTemp: Math.round(daily.temperature_2m_max[i] ?? 0),
        minTemp: Math.round(daily.temperature_2m_min[i] ?? 0),
      });
    }

    weatherCache.set(cacheKey, map);
    return { placeLabel: match.name, days: map };
  } catch {
    return null;
  }
}
