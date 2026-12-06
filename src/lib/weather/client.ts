/**
 * Cliente HTTP del clima.
 *
 *  - Solo se habla con Open-Meteo (geocodificador y pronóstico).
 *  - Caché y deduplicación **en memoria**: una petición por ciudad aunque haya
 *    varias llamadas seguidas o simultáneas. Nada se guarda en disco, así que
 *    al cerrar la pestaña no queda rastro de la ciudad consultada.
 *  - Cada llamada acepta `AbortSignal`: apagar el clima o cambiar de ciudad
 *    cancela la petición de verdad.
 *  - `credentials: 'omit'` y `referrerPolicy: 'no-referrer'`: no viajan cookies
 *    ni la URL del junte hacia Open-Meteo.
 */

import { WeatherError, toWeatherError } from './errors';
import {
  buildGeocodeUrl,
  normalizeGeocodeResults,
  sanitizeCityQuery,
  type PlaceResult,
} from './geocoding';
import { buildForecastUrl, normalizeForecast, type ForecastBundle } from './forecast';

export type WeatherFetch = typeof fetch;

export interface WeatherClientOptions {
  fetchImpl?: WeatherFetch;
  now?: () => number;
  /** Cuánto vale una búsqueda de ciudad en memoria (10 min). */
  geocodeTtlMs?: number;
  /** Cuánto vale un pronóstico en memoria (30 min). */
  forecastTtlMs?: number;
  /** Corte por lentitud (12 s). */
  timeoutMs?: number;
  /** Permite simular "sin internet" en tests. */
  isOnline?: () => boolean;
}

export interface WeatherClient {
  searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceResult[]>;
  loadForecast(place: PlaceResult, signal?: AbortSignal): Promise<ForecastBundle>;
  /** Borra caché y peticiones pendientes (se usa al revocar el consentimiento). */
  clear(): void;
}

interface CacheEntry<T> {
  at: number;
  value: T;
}

interface Inflight<T> {
  controller: AbortController;
  promise: Promise<T>;
  consumers: number;
}

const DEFAULT_GEOCODE_TTL = 10 * 60 * 1000;
const DEFAULT_FORECAST_TTL = 30 * 60 * 1000;
const DEFAULT_TIMEOUT = 12_000;

export function createWeatherClient(options: WeatherClientOptions = {}): WeatherClient {
  const fetchImpl: WeatherFetch = options.fetchImpl ?? ((...args) => fetch(...args));
  const now = options.now ?? (() => Date.now());
  const geocodeTtl = options.geocodeTtlMs ?? DEFAULT_GEOCODE_TTL;
  const forecastTtl = options.forecastTtlMs ?? DEFAULT_FORECAST_TTL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT;
  const isOnline =
    options.isOnline ??
    (() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));

  const geocodeCache = new Map<string, CacheEntry<PlaceResult[]>>();
  const forecastCache = new Map<string, CacheEntry<ForecastBundle>>();
  const inflight = new Map<string, Inflight<unknown>>();

  async function requestJson(url: string, signal: AbortSignal | undefined): Promise<unknown> {
    if (!isOnline()) throw new WeatherError('offline');

    const controller = new AbortController();
    let timedOut = false;
    const abortListener = () => controller.abort();
    if (signal) {
      if (signal.aborted) throw new WeatherError('aborted');
      signal.addEventListener('abort', abortListener, { once: true });
    }
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        signal: controller.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: { Accept: 'application/json' },
      });
      if (response.status === 429) throw new WeatherError('rate-limit');
      if (!response.ok) throw new WeatherError('http', undefined, response.status);
      try {
        return (await response.json()) as unknown;
      } catch {
        throw new WeatherError('invalid-response');
      }
    } catch (error) {
      if (timedOut) throw new WeatherError('timeout');
      if (controller.signal.aborted) {
        throw new WeatherError(signal?.aborted ? 'aborted' : 'timeout');
      }
      if (!isOnline()) throw new WeatherError('offline');
      throw toWeatherError(error);
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', abortListener);
    }
  }

  function shared<T>(
    key: string,
    cache: Map<string, CacheEntry<T>>,
    ttl: number,
    run: (signal: AbortSignal) => Promise<T>,
    signal: AbortSignal | undefined,
  ): Promise<T> {
    const cached = cache.get(key);
    if (cached && now() - cached.at < ttl) return Promise.resolve(cached.value);
    if (signal?.aborted) return Promise.reject(new WeatherError('aborted'));

    let entry = inflight.get(key) as Inflight<T> | undefined;
    if (!entry) {
      const controller = new AbortController();
      const created: Inflight<T> = {
        controller,
        consumers: 0,
        promise: Promise.resolve(null as unknown as T),
      };
      created.promise = run(controller.signal)
        .then((value) => {
          cache.set(key, { at: now(), value });
          return value;
        })
        .finally(() => {
          if (inflight.get(key) === (created as unknown)) inflight.delete(key);
        });
      inflight.set(key, created as unknown as Inflight<unknown>);
      entry = created;
    }

    const current = entry;
    current.consumers += 1;

    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const release = () => {
        current.consumers = Math.max(0, current.consumers - 1);
        if (current.consumers === 0 && inflight.get(key) === (current as unknown)) {
          inflight.delete(key);
          current.controller.abort();
        }
      };
      const onAbort = () => {
        if (settled) return;
        settled = true;
        release();
        reject(new WeatherError('aborted'));
      };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });

      current.promise.then(
        (value) => {
          if (settled) return;
          settled = true;
          current.consumers = Math.max(0, current.consumers - 1);
          if (signal) signal.removeEventListener('abort', onAbort);
          resolve(value);
        },
        (error: unknown) => {
          if (settled) return;
          settled = true;
          current.consumers = Math.max(0, current.consumers - 1);
          if (signal) signal.removeEventListener('abort', onAbort);
          reject(toWeatherError(error));
        },
      );
    });
  }

  async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
    const clean = sanitizeCityQuery(query);
    if (!clean) throw new WeatherError('geocoding-invalid-query');

    const payload = await shared(
      `geo:${clean.toLowerCase()}`,
      geocodeCache,
      geocodeTtl,
      (innerSignal) => requestJson(buildGeocodeUrl(clean), innerSignal),
      signal,
    );

    const places = normalizeGeocodeResults(payload);
    if (places.length === 0) throw new WeatherError('geocoding-empty');
    return places;
  }

  async function loadForecast(place: PlaceResult, signal?: AbortSignal): Promise<ForecastBundle> {
    const key = `fc:${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`;
    const fetchedAtIso = new Date(now()).toISOString();

    // La caché guarda el bundle tal cual (incluida su hora de consulta): así el
    // texto "consultado a las…" dice la verdad y no se refresca al releer.
    return shared(
      key,
      forecastCache,
      forecastTtl,
      async (innerSignal) => {
        const payload = await requestJson(buildForecastUrl(place), innerSignal);
        const bundle = normalizeForecast(payload, place, fetchedAtIso);
        if (!bundle) throw new WeatherError('invalid-response');
        return bundle;
      },
      signal,
    );
  }

  function clear() {
    for (const entry of inflight.values()) entry.controller.abort();
    inflight.clear();
    geocodeCache.clear();
    forecastCache.clear();
  }

  return { searchPlaces, loadForecast, clear };
}
