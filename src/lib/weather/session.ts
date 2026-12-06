/**
 * Estado de la capa de clima, sin React.
 *
 * Se mantiene fuera de los componentes para poder probar lo que importa:
 *  - antes del "sí" no sale ninguna petición;
 *  - después de "no" / "ocultar" no queda nada vivo ni se aplican respuestas
 *    tardías;
 *  - si se cambia de ciudad a mitad de camino, la respuesta vieja se descarta;
 *  - el estado es de la sesión: no se guarda en disco.
 */

import { WeatherError } from './errors';
import type { WeatherClient } from './client';
import type { PlaceResult } from './geocoding';
import { sanitizeCityQuery } from './geocoding';
import type { ForecastBundle, DayForecast } from './forecast';
import { dayForecastFor } from './forecast';

export type WeatherPhase = 'idle' | 'geocoding' | 'loading' | 'error';
export type WeatherRetryAction = 'search' | 'forecast' | null;

export interface WeatherSnapshot {
  /** El panel (aviso / buscador / gestión) está abierto. */
  panelOpen: boolean;
  /** La persona aceptó el aviso de privacidad en esta sesión. */
  consent: boolean;
  /** La capa de clima está encendida (hay consentimiento + pronóstico). */
  enabled: boolean;
  query: string;
  results: PlaceResult[];
  place: PlaceResult | null;
  bundle: ForecastBundle | null;
  phase: WeatherPhase;
  error: WeatherError | null;
  retryAction: WeatherRetryAction;
  updatedAtIso: string | null;
}

const INITIAL: WeatherSnapshot = {
  panelOpen: false,
  consent: false,
  enabled: false,
  query: '',
  results: [],
  place: null,
  bundle: null,
  phase: 'idle',
  error: null,
  retryAction: null,
  updatedAtIso: null,
};

export interface WeatherSessionOptions {
  client: WeatherClient;
  /** Permite fijarlo en tests. */
  today?: () => string;
}

export class WeatherSession {
  readonly #client: WeatherClient;
  readonly #listeners = new Set<() => void>();
  #snapshot: WeatherSnapshot = INITIAL;
  #controller: AbortController | null = null;
  #token = 0;
  #destroyed = false;
  #lastQuery: string | null = null;
  #lastPlace: PlaceResult | null = null;

  constructor(options: WeatherSessionOptions) {
    this.#client = options.client;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  getSnapshot = (): WeatherSnapshot => this.#snapshot;

  /** Día concreto del bundle actual (o `null`). */
  dayFor = (iso: string): DayForecast | null => dayForecastFor(this.#snapshot.bundle, iso);

  #patch(partial: Partial<WeatherSnapshot>) {
    if (this.#destroyed) return;
    this.#snapshot = { ...this.#snapshot, ...partial };
    for (const listener of this.#listeners) listener();
  }

  #abort() {
    this.#token += 1;
    if (this.#controller) {
      this.#controller.abort();
      this.#controller = null;
    }
  }

  #nextController(): { controller: AbortController; token: number } {
    this.#abort();
    const controller = new AbortController();
    this.#controller = controller;
    return { controller, token: this.#token };
  }

  /* ------------------------------- panel ------------------------------- */

  openPanel() {
    if (this.#destroyed) return;
    this.#patch({ panelOpen: true });
  }

  /** Cerrar sin haber encendido = rechazar: no queda permiso guardado. */
  closePanel() {
    if (this.#destroyed) return;
    if (this.#snapshot.enabled) {
      this.#patch({ panelOpen: false });
      return;
    }
    this.#abort();
    this.#patch({
      ...INITIAL,
      enabled: false,
      bundle: null,
      place: null,
    });
  }

  /* ----------------------------- consentimiento ------------------------ */

  /** Botón "Acepto y continúo": recién aquí se puede geocodificar. */
  acceptConsent() {
    if (this.#destroyed) return;
    this.#patch({ consent: true, error: null, phase: 'idle' });
  }

  /* ------------------------------ búsqueda ----------------------------- */

  setQuery(query: string) {
    if (this.#destroyed) return;
    this.#patch({ query, results: [], error: null, phase: 'idle', retryAction: null });
  }

  async search(): Promise<void> {
    if (this.#destroyed) return;
    if (!this.#snapshot.consent) {
      this.#patch({ error: new WeatherError('consent-required'), phase: 'error' });
      return;
    }
    const clean = sanitizeCityQuery(this.#snapshot.query);
    if (!clean) {
      this.#patch({
        error: new WeatherError('geocoding-invalid-query'),
        phase: 'error',
        retryAction: null,
      });
      return;
    }

    this.#lastQuery = clean;
    const { controller, token } = this.#nextController();
    this.#patch({ phase: 'geocoding', error: null, results: [], retryAction: 'search' });

    try {
      const places = await this.#client.searchPlaces(clean, controller.signal);
      if (token !== this.#token || this.#destroyed) return;
      this.#patch({ phase: 'idle', results: places, error: null });
    } catch (error) {
      if (token !== this.#token || this.#destroyed) return;
      const weatherError = error instanceof WeatherError ? error : new WeatherError('network');
      if (weatherError.kind === 'aborted') return;
      this.#patch({ phase: 'error', error: weatherError, results: [] });
    }
  }

  /* ----------------------------- pronóstico ---------------------------- */

  async choosePlace(place: PlaceResult): Promise<void> {
    if (this.#destroyed) return;
    this.#lastPlace = place;
    const { controller, token } = this.#nextController();
    this.#patch({
      place,
      results: [],
      query: place.name,
      phase: 'loading',
      error: null,
      retryAction: 'forecast',
      // Cambiar de ciudad apaga lo anterior: nunca se mezclan dos lugares.
      bundle: null,
      updatedAtIso: null,
    });

    try {
      const bundle = await this.#client.loadForecast(place, controller.signal);
      if (token !== this.#token || this.#destroyed) return;
      this.#patch({
        bundle,
        enabled: true,
        panelOpen: false,
        phase: 'idle',
        error: null,
        retryAction: null,
        updatedAtIso: bundle.fetchedAtIso,
      });
    } catch (error) {
      if (token !== this.#token || this.#destroyed) return;
      const weatherError = error instanceof WeatherError ? error : new WeatherError('network');
      if (weatherError.kind === 'aborted') return;
      this.#patch({ phase: 'error', error: weatherError, bundle: null, enabled: false });
    }
  }

  async retry(): Promise<void> {
    if (this.#snapshot.retryAction === 'forecast' && this.#lastPlace) {
      await this.choosePlace(this.#lastPlace);
      return;
    }
    if (this.#lastQuery) {
      this.#patch({ query: this.#lastQuery });
      await this.search();
    }
  }

  /** "Actualizar": se salta la caché para traer datos frescos. */
  async refresh(): Promise<void> {
    if (!this.#snapshot.place) return;
    this.#client.clear();
    await this.choosePlace(this.#snapshot.place);
  }

  /* ------------------------------ apagado ------------------------------ */

  /** "Ocultar clima": revoca el consentimiento y borra todo. */
  disable() {
    this.#abort();
    this.#lastPlace = null;
    this.#lastQuery = null;
    this.#client.clear();
    this.#patch({ ...INITIAL });
  }

  /**
   * Cancela lo que esté en vuelo sin matar la sesión. Se usa al desmontar:
   * en desarrollo React monta, desmonta y vuelve a montar (StrictMode), y
   * `destroy()` dejaría la sesión inservible para siempre.
   */
  abortPending() {
    this.#abort();
  }

  destroy() {
    this.#destroyed = true;
    this.#abort();
    this.#listeners.clear();
  }
}
