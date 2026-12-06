/**
 * Tabla WMO (Organización Meteorológica Mundial) que usa Open-Meteo.
 *
 * Regla del proyecto: **si el código no está en la tabla, no se inventa nada**.
 * `describeWmo()` devuelve `null` para códigos desconocidos o ausentes, y la
 * interfaz dice "sin dato" en vez de dibujar un sol optimista.
 */

export type WeatherIcon =
  | 'sun'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'showers'
  | 'snow'
  | 'thunder';

export interface WmoDescriptor {
  code: number;
  icon: WeatherIcon;
  /** Emoji corto para el calendario. Decorativo: nunca es un control. */
  emoji: string;
  label: string;
}

const TABLE: Record<number, Omit<WmoDescriptor, 'code'>> = {
  0: { icon: 'sun', emoji: '☀️', label: 'Despejado' },
  1: { icon: 'partly-cloudy', emoji: '🌤️', label: 'Mayormente despejado' },
  2: { icon: 'partly-cloudy', emoji: '⛅', label: 'Parcialmente nublado' },
  3: { icon: 'cloudy', emoji: '☁️', label: 'Nublado' },
  45: { icon: 'fog', emoji: '🌫️', label: 'Niebla' },
  48: { icon: 'fog', emoji: '🌫️', label: 'Niebla con escarcha' },
  51: { icon: 'drizzle', emoji: '🌦️', label: 'Llovizna ligera' },
  53: { icon: 'drizzle', emoji: '🌦️', label: 'Llovizna moderada' },
  55: { icon: 'drizzle', emoji: '🌧️', label: 'Llovizna densa' },
  56: { icon: 'drizzle', emoji: '🌧️', label: 'Llovizna helada ligera' },
  57: { icon: 'drizzle', emoji: '🌧️', label: 'Llovizna helada densa' },
  61: { icon: 'rain', emoji: '🌦️', label: 'Lluvia ligera' },
  63: { icon: 'rain', emoji: '🌧️', label: 'Lluvia moderada' },
  65: { icon: 'rain', emoji: '🌧️', label: 'Lluvia fuerte' },
  66: { icon: 'rain', emoji: '🌧️', label: 'Lluvia helada ligera' },
  67: { icon: 'rain', emoji: '🌧️', label: 'Lluvia helada fuerte' },
  71: { icon: 'snow', emoji: '🌨️', label: 'Nieve ligera' },
  73: { icon: 'snow', emoji: '🌨️', label: 'Nieve moderada' },
  75: { icon: 'snow', emoji: '❄️', label: 'Nieve fuerte' },
  77: { icon: 'snow', emoji: '❄️', label: 'Granos de nieve' },
  80: { icon: 'showers', emoji: '🌦️', label: 'Chubascos ligeros' },
  81: { icon: 'showers', emoji: '🌧️', label: 'Chubascos moderados' },
  82: { icon: 'showers', emoji: '⛈️', label: 'Chubascos violentos' },
  85: { icon: 'snow', emoji: '🌨️', label: 'Nevada ligera' },
  86: { icon: 'snow', emoji: '❄️', label: 'Nevada fuerte' },
  95: { icon: 'thunder', emoji: '⛈️', label: 'Tormenta' },
  96: { icon: 'thunder', emoji: '⛈️', label: 'Tormenta con granizo ligero' },
  99: { icon: 'thunder', emoji: '⛈️', label: 'Tormenta con granizo fuerte' },
};

/** Códigos que la tabla reconoce (útil para tests y para documentar límites). */
export const KNOWN_WMO_CODES = Object.keys(TABLE)
  .map(Number)
  .sort((a, b) => a - b);

/** Devuelve la descripción del código, o `null` si no hay dato/inventario. */
export function describeWmo(code: number | null | undefined): WmoDescriptor | null {
  if (typeof code !== 'number' || !Number.isFinite(code)) return null;
  const entry = TABLE[code];
  if (!entry) return null;
  return { code, ...entry };
}

/** Los iconos que implican agua en el aire (para textos y avisos). */
export function isWetIcon(icon: WeatherIcon | null): boolean {
  return icon === 'drizzle' || icon === 'rain' || icon === 'showers' || icon === 'thunder';
}

/**
 * La app no predice mosquitos, rayos ni alertas oficiales, así que tampoco
 * expone iconos para eso. Esta lista existe para que el texto pueda reforzar
 * el límite sin que nadie invente un icono nuevo.
 */
export const UNSUPPORTED_FORECASTS = [
  'mosquitos',
  'rayos',
  'alertas oficiales',
  'calidad del aire',
] as const;
