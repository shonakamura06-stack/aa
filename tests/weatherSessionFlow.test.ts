import { describe, expect, it, vi } from 'vitest';
import { WeatherSession, FORECAST_FRESH_MS } from '../src/lib/weather/session';
import type { WeatherClient } from '../src/lib/weather/client';
import { normalizeForecast, type ForecastBundle } from '../src/lib/weather/forecast';
import type { PlaceResult } from '../src/lib/weather/geocoding';
import { LA_PAZ, SANTA_CRUZ, buildForecastPayload } from './weatherFixtures';

const FETCHED_AT = '2026-12-06T14:32:00.000Z';
const FETCHED_MS = Date.parse(FETCHED_AT);

function bundleFor(place: PlaceResult, fetchedAtIso = FETCHED_AT): ForecastBundle {
  return normalizeForecast(buildForecastPayload({ days: 3 }), place, fetchedAtIso)!;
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

/** Deja correr las promesas pendientes sin depender del DOM. */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function makeClient() {
  const searchPlaces = vi.fn(async (_query: string) => [SANTA_CRUZ, LA_PAZ]);
  const loadForecast = vi.fn(async (place: PlaceResult) => bundleFor(place));
  const clear = vi.fn();
  const client: WeatherClient = { searchPlaces, loadForecast, clear };
  return { client, searchPlaces, loadForecast, clear };
}

describe('sesión del clima: mostrar, ocultar y retirar permiso', () => {
  it('sin permiso, «Mostrar clima» abre el aviso y no toca la red', () => {
    const { client, searchPlaces, loadForecast } = makeClient();
    const session = new WeatherSession({ client });

    session.show();

    const snapshot = session.getSnapshot();
    expect(snapshot.panelOpen).toBe(true);
    expect(snapshot.consent).toBe(false);
    expect(snapshot.enabled).toBe(false);
    expect(searchPlaces).not.toHaveBeenCalled();
    expect(loadForecast).not.toHaveBeenCalled();
  });

  it('con permiso pero sin ciudad, «Mostrar clima» abre el buscador y no consulta', () => {
    const { client, searchPlaces, loadForecast } = makeClient();
    const session = new WeatherSession({ client });

    session.acceptConsent();
    session.show();

    expect(session.getSnapshot().panelOpen).toBe(true);
    expect(session.getSnapshot().enabled).toBe(false);
    expect(searchPlaces).not.toHaveBeenCalled();
    expect(loadForecast).not.toHaveBeenCalled();
  });

  it('ocultar y volver a mostrar reutiliza ciudad y pronóstico fresco sin red', async () => {
    const { client, searchPlaces, loadForecast } = makeClient();
    const session = new WeatherSession({ client, now: () => FETCHED_MS + 60_000 });

    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);
    expect(loadForecast).toHaveBeenCalledTimes(1);

    session.hide();
    expect(session.getSnapshot().enabled).toBe(false);
    expect(session.getSnapshot().hidden).toBe(true);
    expect(session.getSnapshot().query).toBe('Santa Cruz de la Sierra');

    session.show();
    await flush();

    // Vuelve a estar visible, con los mismos datos y sin repetir el aviso.
    expect(session.getSnapshot().enabled).toBe(true);
    expect(session.getSnapshot().hidden).toBe(false);
    expect(session.getSnapshot().consent).toBe(true);
    expect(session.getSnapshot().bundle?.place.name).toBe('Santa Cruz de la Sierra');
    expect(loadForecast).toHaveBeenCalledTimes(1);
    expect(searchPlaces).toHaveBeenCalledTimes(0);
  });

  it('si el pronóstico guardado está viejo, al mostrar consulta de nuevo una sola vez', async () => {
    const { client, loadForecast } = makeClient();
    const session = new WeatherSession({
      client,
      now: () => FETCHED_MS + FORECAST_FRESH_MS + 60_000,
    });

    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);
    session.hide();
    session.show();
    await flush();

    expect(loadForecast).toHaveBeenCalledTimes(2);
    expect(session.getSnapshot().enabled).toBe(true);
    expect(session.getSnapshot().place?.name).toBe('Santa Cruz de la Sierra');
  });

  it('mientras está oculto no sale ninguna petición, ni al actualizar', async () => {
    const { client, searchPlaces, loadForecast, clear } = makeClient();
    const session = new WeatherSession({ client, now: () => FETCHED_MS });

    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);
    session.hide();

    await session.refresh();
    await session.retry();
    session.setQuery('La Paz');
    await flush();

    expect(loadForecast).toHaveBeenCalledTimes(1);
    expect(searchPlaces).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
    expect(session.getSnapshot().enabled).toBe(false);
  });

  it('ocultar durante una consulta aborta y la respuesta no se aplica', async () => {
    const { client, loadForecast } = makeClient();
    const slow = deferred<ForecastBundle>();
    loadForecast.mockReturnValueOnce(slow.promise);
    const session = new WeatherSession({ client });

    session.acceptConsent();
    const pending = session.choosePlace(SANTA_CRUZ);
    session.hide();

    slow.resolve(bundleFor(SANTA_CRUZ));
    await pending;

    const snapshot = session.getSnapshot();
    expect(snapshot.enabled).toBe(false);
    expect(snapshot.bundle).toBeNull();
    expect(snapshot.consent).toBe(true);
    expect(snapshot.place?.name).toBe('Santa Cruz de la Sierra');
  });

  it('retirar permiso cancela, borra caché, ciudad y permiso, y vuelve a pedir aviso', async () => {
    const { client, searchPlaces, loadForecast, clear } = makeClient();
    const session = new WeatherSession({ client });

    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);
    session.hide();
    session.revoke();

    const snapshot = session.getSnapshot();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(snapshot.consent).toBe(false);
    expect(snapshot.enabled).toBe(false);
    expect(snapshot.hidden).toBe(false);
    expect(snapshot.place).toBeNull();
    expect(snapshot.bundle).toBeNull();
    expect(snapshot.query).toBe('');
    // El aviso vuelve a estar delante.
    expect(snapshot.panelOpen).toBe(true);

    // Sin nuevo consentimiento no se geocodifica ni se pide pronóstico.
    session.setQuery('La Paz');
    await session.search();
    await session.choosePlace(LA_PAZ);
    expect(searchPlaces).not.toHaveBeenCalled();
    expect(loadForecast).toHaveBeenCalledTimes(1);
    expect(session.getSnapshot().error?.kind).toBe('consent-required');
  });

  it('«Cambiar ciudad» abre el buscador con el campo vacío y no borra la ciudad actual', async () => {
    const { client, loadForecast } = makeClient();
    const session = new WeatherSession({ client });

    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);
    session.changeCity();

    const snapshot = session.getSnapshot();
    expect(snapshot.panelOpen).toBe(true);
    expect(snapshot.query).toBe('');
    // La ciudad anterior sigue activa hasta elegir otra.
    expect(snapshot.place?.name).toBe('Santa Cruz de la Sierra');
    expect(snapshot.bundle).not.toBeNull();
    expect(loadForecast).toHaveBeenCalledTimes(1);
  });

  it('cambiar de ciudad desde el buscador reemplaza los datos, no los mezcla', async () => {
    const { client, loadForecast } = makeClient();
    const session = new WeatherSession({ client });

    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);
    session.changeCity();
    await session.search();
    await session.choosePlace(LA_PAZ);

    const snapshot = session.getSnapshot();
    expect(snapshot.place?.name).toBe('La Paz');
    expect(snapshot.bundle?.place.name).toBe('La Paz');
    expect(snapshot.query).toBe('La Paz');
    expect(loadForecast).toHaveBeenCalledTimes(2);
    expect(snapshot.panelOpen).toBe(false);
  });

  it('la caché y el permiso viven solo en memoria: una sesión nueva arranca en cero', () => {
    const { client } = makeClient();
    const first = new WeatherSession({ client });
    first.acceptConsent();
    first.hide();

    const second = new WeatherSession({ client: makeClient().client });
    const snapshot = second.getSnapshot();
    expect(snapshot.consent).toBe(false);
    expect(snapshot.place).toBeNull();
    expect(snapshot.query).toBe('');
    expect(snapshot.hidden).toBe(false);
  });

  it('aceptar el aviso dos veces no dispara consultas por sí solo', async () => {
    const { client, searchPlaces, loadForecast } = makeClient();
    const session = new WeatherSession({ client });
    session.acceptConsent();
    session.acceptConsent();
    await flush();
    expect(searchPlaces).not.toHaveBeenCalled();
    expect(loadForecast).not.toHaveBeenCalled();
  });
});
