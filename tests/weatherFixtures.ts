import type { PlaceResult } from '../src/lib/weather/geocoding';

export const SANTA_CRUZ: PlaceResult = {
  id: '-17.7863,-63.1812',
  name: 'Santa Cruz de la Sierra',
  admin1: 'Departamento de Santa Cruz',
  admin2: null,
  country: 'Bolivia',
  countryCode: 'BO',
  latitude: -17.78629,
  longitude: -63.18117,
  timezone: 'America/La_Paz',
  population: 1831434,
  label: 'Santa Cruz de la Sierra, Departamento de Santa Cruz, Bolivia',
};

interface PayloadOptions {
  days?: number;
  startDate?: string;
  /** Días con huecos: índice → variables que van a null. */
  nullDays?: Record<number, string[]>;
  hourlyPerDay?: number;
}

/**
 * Respuesta con la misma forma que devuelve Open-Meteo hoy (verificado contra
 * la API real con Santa Cruz genérico), con series deterministas.
 */
export function buildForecastPayload(options: PayloadOptions = {}) {
  const days = options.days ?? 16;
  const startDate = options.startDate ?? '2026-12-06';
  const hourlyPerDay = options.hourlyPerDay ?? 24;
  const start = new Date(`${startDate}T00:00:00Z`);

  const dailyTime: string[] = [];
  const weatherCode: Array<number | null> = [];
  const tMax: Array<number | null> = [];
  const tMin: Array<number | null> = [];
  const precipProb: Array<number | null> = [];
  const windMax: Array<number | null> = [];
  const uvMax: Array<number | null> = [];
  const sunrise: string[] = [];
  const sunset: string[] = [];

  const hourlyTime: string[] = [];
  const hourlyTemp: Array<number | null> = [];
  const hourlyProb: Array<number | null> = [];
  const hourlyPrecip: Array<number | null> = [];
  const hourlyCode: Array<number | null> = [];
  const hourlyWind: Array<number | null> = [];
  const hourlyUv: Array<number | null> = [];

  for (let d = 0; d < days; d += 1) {
    const date = new Date(start.getTime() + d * 86_400_000).toISOString().slice(0, 10);
    const blanks = new Set(options.nullDays?.[d] ?? []);
    dailyTime.push(date);
    weatherCode.push(blanks.has('code') ? null : d % 4 === 3 ? 95 : 3);
    tMax.push(blanks.has('tMax') ? null : 30 + d);
    tMin.push(blanks.has('tMin') ? null : 20 + d);
    precipProb.push(blanks.has('prob') ? null : 10 * (d % 9));
    windMax.push(blanks.has('wind') ? null : 20 + d);
    uvMax.push(blanks.has('uv') ? null : 9.5);
    sunrise.push(`${date}T05:29`);
    sunset.push(`${date}T18:38`);

    for (let h = 0; h < hourlyPerDay; h += 1) {
      const hour = String(h).padStart(2, '0');
      hourlyTime.push(`${date}T${hour}:00`);
      hourlyTemp.push(blanks.has('hourly') ? null : 21 + Math.round(8 * Math.sin((h / 24) * Math.PI * 2)));
      // Probabilidad por hora: sube por la tarde para poder comprobar "máximo, no suma".
      hourlyProb.push(blanks.has('hourly') ? null : h >= 12 && h <= 17 ? 40 : 5);
      hourlyPrecip.push(blanks.has('hourly') ? null : h >= 12 && h <= 17 ? 0.4 : 0);
      hourlyCode.push(blanks.has('hourly') ? null : 3);
      hourlyWind.push(blanks.has('hourly') ? null : 10 + h);
      hourlyUv.push(blanks.has('hourly') ? null : h >= 8 && h <= 16 ? 6 : 0);
    }
  }

  return {
    latitude: SANTA_CRUZ.latitude,
    longitude: SANTA_CRUZ.longitude,
    generationtime_ms: 12,
    utc_offset_seconds: -14400,
    timezone: 'America/La_Paz',
    timezone_abbreviation: 'GMT-4',
    elevation: 419,
    daily_units: { time: 'iso8601', weather_code: 'wmo code' },
    daily: {
      time: dailyTime,
      weather_code: weatherCode,
      temperature_2m_max: tMax,
      temperature_2m_min: tMin,
      precipitation_probability_max: precipProb,
      wind_speed_10m_max: windMax,
      uv_index_max: uvMax,
      sunrise,
      sunset,
    },
    hourly_units: { time: 'iso8601' },
    hourly: {
      time: hourlyTime,
      temperature_2m: hourlyTemp,
      precipitation_probability: hourlyProb,
      precipitation: hourlyPrecip,
      weather_code: hourlyCode,
      wind_speed_10m: hourlyWind,
      uv_index: hourlyUv,
    },
  };
}

/** Segunda ciudad, para probar carreras y "nunca mezclar lugares". */
export const LA_PAZ: PlaceResult = {
  id: '-16.5000,-68.1500',
  name: 'La Paz',
  admin1: 'Departamento de La Paz',
  admin2: null,
  country: 'Bolivia',
  countryCode: 'BO',
  latitude: -16.5,
  longitude: -68.15,
  timezone: 'America/La_Paz',
  population: 812799,
  label: 'La Paz, Departamento de La Paz, Bolivia',
};

/**
 * Respuesta **real** de Open-Meteo capturada el 2026-12-04 para el punto
 * genérico de Santa Cruz de la Sierra (-17.78629, -63.18117), sin ningún dato
 * de personas. Solo se transcribieron las claves que usa la app; sirve como
 * prueba de contrato con la API viva (nombres de campos, unidades, fechas).
 */
export const REAL_OPEN_METEO_DAYS = {
  latitude: -17.820738,
  longitude: -63.200775,
  generationtime_ms: 0.20170211791992188,
  utc_offset_seconds: -14400,
  timezone: 'America/La_Paz',
  timezone_abbreviation: 'GMT-4',
  elevation: 419,
  daily_units: {
    time: 'iso8601',
    weather_code: 'wmo code',
    temperature_2m_max: '°C',
    temperature_2m_min: '°C',
    precipitation_probability_max: '%',
    wind_speed_10m_max: 'km/h',
    uv_index_max: '',
    sunrise: 'iso8601',
    sunset: 'iso8601',
  },
  daily: {
    time: ['2026-12-06', '2026-12-07', '2026-12-08'],
    weather_code: [51, 53, 95],
    temperature_2m_max: [29.8, 30.6, 28.8],
    temperature_2m_min: [21.6, 23.9, 22.4],
    precipitation_probability_max: [67, 71, 80],
    wind_speed_10m_max: [32.4, 24.0, 26.9],
    uv_index_max: [9.7, 9.75, 9.2],
    sunrise: ['2026-12-06T05:29', '2026-12-07T05:29', '2026-12-08T05:29'],
    sunset: ['2026-12-06T18:38', '2026-12-07T18:39', '2026-12-08T18:39'],
  },
} as const;
