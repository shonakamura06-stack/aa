import { describe, expect, it, vi } from 'vitest';
import { createWeatherClient, type WeatherFetch } from '../src/lib/weather/client';
import { WeatherError } from '../src/lib/weather/errors';
import { SANTA_CRUZ, buildForecastPayload } from './weatherFixtures';

type JsonResponse = { ok: boolean; status: number; json: () => Promise<unknown> };

function jsonResponse(payload: unknown, status = 200): JsonResponse {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

function makeFetch(...responses: JsonResponse[]) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error('llamada inesperada');
    return next;
  });
  return { fetchImpl: fetchImpl as unknown as WeatherFetch, calls, spy: fetchImpl };
}

const GEO = {
  results: [
    {
      id: 3904906,
      name: 'Santa Cruz de la Sierra',
      latitude: -17.78629,
      longitude: -63.18117,
      country: 'Bolivia',
      country_code: 'BO',
      admin1: 'Departamento de Santa Cruz',
      timezone: 'America/La_Paz',
    },
  ],
};

async function expectKind(promise: Promise<unknown>, kind: string) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e as WeatherError,
  );
  expect(error).toBeInstanceOf(WeatherError);
  expect(error!.kind).toBe(kind);
}

describe('cliente del clima', () => {
  it('la búsqueda manda solo el nombre de la ciudad', async () => {
    const { fetchImpl, calls } = makeFetch(jsonResponse(GEO));
    const client = createWeatherClient({ fetchImpl });

    const places = await client.searchPlaces('Santa Cruz de la Sierra');
    expect(places).toHaveLength(1);
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0].url);
    expect(url.searchParams.get('name')).toBe('Santa Cruz de la Sierra');
    expect(calls[0].url).not.toMatch(/junte|018b51f9|cumple|notas/i);
    // Sin cookies y sin referrer hacia el tercero.
    expect(calls[0].init?.credentials).toBe('omit');
    expect(calls[0].init?.referrerPolicy).toBe('no-referrer');
  });

  it('rechaza direcciones antes de tocar la red', async () => {
    const { fetchImpl, calls } = makeFetch();
    const client = createWeatherClient({ fetchImpl });
    await expectKind(client.searchPlaces('Av. Moscú 123'), 'geocoding-invalid-query');
    expect(calls).toHaveLength(0);
  });

  it('avisa cuando no hay ciudades', async () => {
    const { fetchImpl } = makeFetch(jsonResponse({ results: [] }));
    const client = createWeatherClient({ fetchImpl });
    await expectKind(client.searchPlaces('Atlantis'), 'geocoding-empty');
  });

  it('una sola petición de 16 días, cacheada en memoria', async () => {
    const { fetchImpl, calls } = makeFetch(
      jsonResponse(buildForecastPayload()),
      jsonResponse(buildForecastPayload()),
    );
    const client = createWeatherClient({ fetchImpl });

    const first = await client.loadForecast(SANTA_CRUZ);
    const second = await client.loadForecast(SANTA_CRUZ);

    expect(calls).toHaveLength(1);
    expect(new URL(calls[0].url).searchParams.get('forecast_days')).toBe('16');
    expect(first.days.size).toBe(16);
    expect(second).toBe(first);
  });

  it('deduplica llamadas simultáneas a la misma ciudad', async () => {
    const { fetchImpl, calls } = makeFetch(jsonResponse(buildForecastPayload()));
    const client = createWeatherClient({ fetchImpl });

    const [a, b] = await Promise.all([
      client.loadForecast(SANTA_CRUZ),
      client.loadForecast(SANTA_CRUZ),
    ]);
    expect(calls).toHaveLength(1);
    expect(a).toBe(b);
  });

  it('clear() olvida todo (se usa al revocar el consentimiento)', async () => {
    const { fetchImpl, calls } = makeFetch(
      jsonResponse(buildForecastPayload()),
      jsonResponse(buildForecastPayload()),
    );
    const client = createWeatherClient({ fetchImpl });
    await client.loadForecast(SANTA_CRUZ);
    client.clear();
    await client.loadForecast(SANTA_CRUZ);
    expect(calls).toHaveLength(2);
  });

  it('traduce el 429 a un mensaje de espera', async () => {
    const { fetchImpl } = makeFetch(jsonResponse({}, 429));
    const client = createWeatherClient({ fetchImpl });
    const error = await client.loadForecast(SANTA_CRUZ).then(
      () => null,
      (e: unknown) => e as WeatherError,
    );
    expect(error).toBeInstanceOf(WeatherError);
    expect(error!.kind).toBe('rate-limit');
    expect(error!.message).toMatch(/esperar|muchas consultas/i);
  });

  it('sin internet no intenta la petición', async () => {
    const { fetchImpl, calls } = makeFetch();
    const client = createWeatherClient({ fetchImpl, isOnline: () => false });
    await expectKind(client.loadForecast(SANTA_CRUZ), 'offline');
    expect(calls).toHaveLength(0);
  });

  it('cancela de verdad cuando se apaga o se cambia de ciudad', async () => {
    let innerSignal: AbortSignal | undefined;
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          innerSignal = init?.signal ?? undefined;
          innerSignal?.addEventListener('abort', () => {
            const error = new Error('aborted');
            error.name = 'AbortError';
            reject(error);
          });
        }),
    ) as unknown as WeatherFetch;

    const client = createWeatherClient({ fetchImpl });
    const controller = new AbortController();
    const promise = client.loadForecast(SANTA_CRUZ, controller.signal);
    controller.abort();

    const error = await promise.then(
      () => null,
      (e: unknown) => e as WeatherError,
    );
    expect(error!.kind).toBe('aborted');
    expect(innerSignal?.aborted).toBe(true);
  });

  it('corta por lentitud en vez de dejar la consulta colgada', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const error = new Error('aborted');
            error.name = 'AbortError';
            reject(error);
          });
        }),
    ) as unknown as WeatherFetch;

    const client = createWeatherClient({ fetchImpl, timeoutMs: 10 });
    await expectKind(client.loadForecast(SANTA_CRUZ), 'timeout');
  });

  it('una respuesta que no se entiende no se muestra como clima', async () => {
    const { fetchImpl } = makeFetch(jsonResponse({ nada: true }));
    const client = createWeatherClient({ fetchImpl });
    await expectKind(client.loadForecast(SANTA_CRUZ), 'invalid-response');
  });

  it('un error de red se informa como error de red', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as WeatherFetch;
    const client = createWeatherClient({ fetchImpl });
    await expectKind(client.loadForecast(SANTA_CRUZ), 'network');
  });
});
