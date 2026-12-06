import { describe, expect, it, vi } from 'vitest';
import { WeatherSession } from '../src/lib/weather/session';
import type { WeatherClient } from '../src/lib/weather/client';
import { normalizeForecast, type ForecastBundle } from '../src/lib/weather/forecast';
import type { PlaceResult } from '../src/lib/weather/geocoding';
import { LA_PAZ, SANTA_CRUZ, buildForecastPayload } from './weatherFixtures';

const FETCHED_AT = '2026-12-06T14:32:00.000Z';

function bundleFor(place: PlaceResult): ForecastBundle {
  return normalizeForecast(buildForecastPayload({ days: 3 }), place, FETCHED_AT)!;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeClient() {
  const searchPlaces = vi.fn(async (_query: string) => [SANTA_CRUZ, LA_PAZ]);
  const loadForecast = vi.fn(async (place: PlaceResult) => bundleFor(place));
  const clear = vi.fn();
  const client: WeatherClient = { searchPlaces, loadForecast, clear };
  return { client, searchPlaces, loadForecast, clear };
}

describe('sesión del clima', () => {
  it('arranca apagada: ni panel, ni permiso, ni datos', () => {
    const { client, searchPlaces, loadForecast } = makeClient();
    const session = new WeatherSession({ client });
    const snapshot = session.getSnapshot();
    expect(snapshot.panelOpen).toBe(false);
    expect(snapshot.consent).toBe(false);
    expect(snapshot.enabled).toBe(false);
    expect(snapshot.bundle).toBeNull();
    expect(searchPlaces).not.toHaveBeenCalled();
    expect(loadForecast).not.toHaveBeenCalled();
  });

  it('abrir el panel todavía no consulta nada', () => {
    const { client, searchPlaces, loadForecast } = makeClient();
    const session = new WeatherSession({ client });
    session.openPanel();
    expect(session.getSnapshot().panelOpen).toBe(true);
    expect(searchPlaces).not.toHaveBeenCalled();
    expect(loadForecast).not.toHaveBeenCalled();
  });

  it('buscar sin aceptar el aviso no sale a la red', async () => {
    const { client, searchPlaces } = makeClient();
    const session = new WeatherSession({ client });
    session.openPanel();
    session.setQuery('Santa Cruz');
    await session.search();
    expect(searchPlaces).not.toHaveBeenCalled();
    expect(session.getSnapshot().error?.kind).toBe('consent-required');
  });

  it('después del sí busca y deja elegir entre homónimas', async () => {
    const { client, searchPlaces } = makeClient();
    const session = new WeatherSession({ client });
    session.openPanel();
    session.acceptConsent();
    session.setQuery('Santa Cruz');
    await session.search();
    expect(searchPlaces).toHaveBeenCalledTimes(1);
    expect(searchPlaces).toHaveBeenCalledWith('Santa Cruz', expect.anything());
    expect(session.getSnapshot().results).toHaveLength(2);
    expect(session.getSnapshot().phase).toBe('idle');
  });

  it('elegir ciudad enciende la capa y cierra el panel', async () => {
    const { client, loadForecast } = makeClient();
    const session = new WeatherSession({ client });
    session.openPanel();
    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);

    const snapshot = session.getSnapshot();
    expect(loadForecast).toHaveBeenCalledTimes(1);
    expect(snapshot.enabled).toBe(true);
    expect(snapshot.panelOpen).toBe(false);
    expect(snapshot.bundle?.place.name).toBe('Santa Cruz de la Sierra');
    expect(snapshot.updatedAtIso).toBe(FETCHED_AT);
    expect(session.dayFor('2026-12-06')?.date).toBe('2026-12-06');
    expect(session.dayFor('2026-12-30')).toBeNull();
  });

  it('cerrar el panel sin elegir ciudad no consulta nada; el permiso se retira aparte', async () => {
    const { client, searchPlaces, loadForecast } = makeClient();
    const session = new WeatherSession({ client });
    session.openPanel();
    session.acceptConsent();
    session.setQuery('Santa Cruz');
    session.closePanel();

    const snapshot = session.getSnapshot();
    expect(snapshot.panelOpen).toBe(false);
    // Aceptar el aviso es un permiso explícito: cerrar el panel no lo revoca.
    expect(snapshot.consent).toBe(true);
    expect(snapshot.enabled).toBe(false);
    expect(snapshot.place).toBeNull();
    expect(searchPlaces).not.toHaveBeenCalled();
    expect(loadForecast).not.toHaveBeenCalled();

    session.revoke();
    expect(session.getSnapshot().consent).toBe(false);
    await session.search();
    expect(searchPlaces).not.toHaveBeenCalled();
  });

  it('ocultar cancela lo pendiente, conserva permiso y ciudad, y descarta la respuesta tardía', async () => {
    const { client, loadForecast, clear } = makeClient();
    const pending = deferred<ForecastBundle>();
    loadForecast.mockReturnValueOnce(pending.promise);
    const session = new WeatherSession({ client });

    session.acceptConsent();
    const loading = session.choosePlace(SANTA_CRUZ);
    session.hide();

    // Ocultar no es revocar: la caché no se borra y la ciudad sigue en memoria.
    expect(clear).not.toHaveBeenCalled();
    expect(session.getSnapshot().bundle).toBeNull();
    expect(session.getSnapshot().enabled).toBe(false);
    expect(session.getSnapshot().hidden).toBe(true);
    expect(session.getSnapshot().consent).toBe(true);
    expect(session.getSnapshot().place?.name).toBe('Santa Cruz de la Sierra');

    pending.resolve(bundleFor(SANTA_CRUZ));
    await loading;
    expect(session.getSnapshot().bundle).toBeNull();
    expect(session.getSnapshot().enabled).toBe(false);
  });

  it('cambiar de ciudad a mitad de camino descarta la respuesta vieja', async () => {
    const { client, loadForecast } = makeClient();
    const slow = deferred<ForecastBundle>();
    loadForecast.mockReturnValueOnce(slow.promise);
    loadForecast.mockImplementationOnce(async () => bundleFor(LA_PAZ));
    const session = new WeatherSession({ client });

    session.acceptConsent();
    const firstCall = session.choosePlace(SANTA_CRUZ);
    await session.choosePlace(LA_PAZ);

    expect(session.getSnapshot().bundle?.place.name).toBe('La Paz');

    slow.resolve(bundleFor(SANTA_CRUZ));
    await firstCall;

    expect(session.getSnapshot().bundle?.place.name).toBe('La Paz');
    expect(session.getSnapshot().place?.name).toBe('La Paz');
  });

  it('abrir el panel con la capa encendida conserva los datos', async () => {
    const { client } = makeClient();
    const session = new WeatherSession({ client });
    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);
    session.openPanel();
    expect(session.getSnapshot().panelOpen).toBe(true);
    expect(session.getSnapshot().bundle).not.toBeNull();
    session.closePanel();
    expect(session.getSnapshot().bundle).not.toBeNull();
    expect(session.getSnapshot().enabled).toBe(true);
  });

  it('un error deja reintentar y el reintento vuelve a pedir', async () => {
    const { client, loadForecast } = makeClient();
    loadForecast.mockRejectedValueOnce(new Error('sin red'));
    const session = new WeatherSession({ client });
    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);
    expect(session.getSnapshot().phase).toBe('error');
    expect(session.getSnapshot().retryAction).toBe('forecast');

    await session.retry();
    expect(loadForecast).toHaveBeenCalledTimes(2);
    expect(session.getSnapshot().enabled).toBe(true);
  });

  it('actualizar pide datos frescos sin cambiar de ciudad', async () => {
    const { client, loadForecast, clear } = makeClient();
    const session = new WeatherSession({ client });
    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);
    await session.refresh();
    expect(clear).toHaveBeenCalled();
    expect(loadForecast).toHaveBeenCalledTimes(2);
    expect(session.getSnapshot().place?.name).toBe('Santa Cruz de la Sierra');
  });

  it('notifica a quien escucha y deja de hacerlo al desuscribirse', async () => {
    const { client } = makeClient();
    const session = new WeatherSession({ client });
    const listener = vi.fn();
    const unsubscribe = session.subscribe(listener);
    session.openPanel();
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    session.closePanel();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('destroy cancela lo pendiente y no revienta', async () => {
    const { client, loadForecast } = makeClient();
    const pending = deferred<ForecastBundle>();
    loadForecast.mockReturnValueOnce(pending.promise);
    const session = new WeatherSession({ client });
    session.acceptConsent();
    const loading = session.choosePlace(SANTA_CRUZ);
    session.destroy();
    pending.resolve(bundleFor(SANTA_CRUZ));
    await loading;
    expect(session.getSnapshot().enabled).toBe(false);
  });
});
