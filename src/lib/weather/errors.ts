/**
 * Errores del clima, en un solo sitio.
 *
 * La interfaz nunca muestra códigos técnicos: usa `message` (español, con una
 * acción concreta) y `retryable` para decidir si ofrece "Reintentar".
 */

export type WeatherErrorKind =
  | 'aborted'
  | 'offline'
  | 'network'
  | 'timeout'
  | 'rate-limit'
  | 'http'
  | 'invalid-response'
  | 'geocoding-empty'
  | 'geocoding-invalid-query'
  | 'consent-required';

export class WeatherError extends Error {
  readonly kind: WeatherErrorKind;
  readonly status: number | null;

  constructor(kind: WeatherErrorKind, message?: string, status?: number | null) {
    super(message ?? DEFAULT_MESSAGES[kind]);
    this.name = 'WeatherError';
    this.kind = kind;
    this.status = status ?? null;
  }
}

const DEFAULT_MESSAGES: Record<WeatherErrorKind, string> = {
  aborted: 'Se canceló la consulta.',
  offline: 'Parece que no hay internet. Cuando vuelvas a estar en línea, reintenta.',
  network: 'No pudimos conectar con Open-Meteo. Revisa tu conexión y reintenta.',
  timeout: 'Open-Meteo tardó demasiado en responder. Reintenta en un momento.',
  'rate-limit':
    'Open-Meteo pidió esperar: se hicieron muchas consultas seguidas. Reintenta en unos minutos.',
  http: 'Open-Meteo respondió con un error. Reintenta en un momento.',
  'invalid-response': 'Open-Meteo respondió algo que no entendimos. Reintenta en un momento.',
  'geocoding-empty': 'No encontramos esa ciudad. Prueba con el nombre y el país.',
  'geocoding-invalid-query':
    'Escribe solo el nombre de la ciudad (sin direcciones, números ni enlaces).',
  'consent-required': 'Primero hay que aceptar el aviso de privacidad.',
};

const RETRYABLE: Record<WeatherErrorKind, boolean> = {
  aborted: false,
  offline: true,
  network: true,
  timeout: true,
  'rate-limit': true,
  http: true,
  'invalid-response': true,
  'geocoding-empty': false,
  'geocoding-invalid-query': false,
  'consent-required': false,
};

export function isRetryableWeatherError(error: WeatherError): boolean {
  return RETRYABLE[error.kind];
}

export function toWeatherError(error: unknown): WeatherError {
  if (error instanceof WeatherError) return error;
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new WeatherError('aborted');
  }
  if (error && typeof error === 'object' && 'name' in error) {
    const name = String((error as { name?: unknown }).name);
    if (name === 'AbortError') return new WeatherError('aborted');
  }
  return new WeatherError('network');
}
