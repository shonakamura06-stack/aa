/**
 * Estado de la capa de clima, sin React.
 *
 * Se mantiene fuera de los componentes para poder probar lo que importa:
 *  - antes del "sí" no sale ninguna petición;
 *  - el permiso y la ciudad elegida viven en la memoria de la pestaña: "Ocultar
 *    clima" apaga la capa y cancela lo que esté en vuelo, pero NO revoca el
 *    permiso ni borra la ciudad;
 *  - solo "Retirar permiso y borrar ciudad" borra el permiso, la ciudad y la
 *    caché, y vuelve a pedir consentimiento;
 *  - mientras está oculto no se lanza ninguna petición y las respuestas tardías
 *    se descartan;
 *  - si se cambia de ciudad a mitad de camino, la respuesta vieja se descarta;
 *  - nada de esto se guarda en disco: al recargar o cerrar la pestaña se olvida.
 */

import { WeatherError } from './errors';
import type { WeatherClient } from './client';
import type { PlaceResult } from './geocoding';
import { sanitizeCityQuery } from './geocoding';
import type { ForecastBundle, DayForecast } from './forecast';
import { dayForecastFor } from './forecast';

export type WeatherPhase = 'idle' | 'geocoding' | 'loading' | 'error';
export type WeatherRetryAction = 'search' | 'forecast' | null;

/** Cuánto vale el pronóstico ya descargado antes de volver a consultarlo. */
export const FORECAST_FRESH_MS = 30 * 60 * 1000;

export interface WeatherSnapshot {
  /** El panel (aviso / buscador / gestión) está abierto. */
  panelOpen: boolean;
  /** La persona aceptó el aviso de privacidad en esta sesión. */
  consent: boolean;
  /** La capa de clima se está mostrando ahora mismo. */
  enabled: boolean;
  /**
   * Hay permiso y ciudad guardados en memoria, pero la capa está apagada a
   * pedido. Es lo que distingue "Ocultar clima" de "Retirar permiso".
   */
  hidden: boolean;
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
  hidden: false,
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
  /** Permite fijar el reloj en tests. */
  now?: () => number;
}

export class WeatherSession {
  readonly #client: WeatherClient;
  readonly #now: () => number;
  readonly #listeners = new Set<() => void>();
  #snapshot: WeatherSnapshot = INITIAL;
  #controller: AbortController | null = null;
  #token = 0;
  #destroyed = false;
  #lastQuery: string | null = null;
  #lastPlace: PlaceResult | null = null;

  constructor(options: WeatherSessionOptions) {
    this.#client = options.client;
    this.#now = options.now ?? (() => Date.now());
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

  /** ¿El pronóstico guardado sigue dentro de la ventana de frescura? */
  #isFresh(): boolean {
    const iso = this.#snapshot.updatedAtIso;
    if (!iso) return false;
    const at = Date.parse(iso);
    if (Number.isNaN(at)) return false;
    return this.#now() - at < FORECAST_FRESH_MS;
  }

  /* ------------------------------- panel ------------------------------- */

  openPanel() {
    if (this.#destroyed) return;
    this.#patch({ panelOpen: true });
  }

  /**
   * Cerrar el panel no revoca nada: el permiso y la ciudad elegida siguen en
   * memoria. Lo único que se cancela es una consulta en curso, para no dejar
   * trabajo vivo detrás de un panel cerrado.
   */
  closePanel() {
    if (this.#destroyed) return;
    this.#abort();
    this.#patch({ panelOpen: false, phase: 'idle', error: null, results: [] });
  }

  /* ----------------------------- consentimiento ------------------------ */

  /** Botón "Acepto y continúo": recién aquí se puede geocodificar. */
  acceptConsent() {
    if (this.#destroyed) return;
    this.#patch({ consent: true, hidden: false, error: null, phase: 'idle' });
  }

  /* ------------------------------ búsqueda ----------------------------- */

  setQuery(query: string) {
    if (this.#destroyed) return;
    this.#patch({ query, results: [], error: null, phase: 'idle', retryAction: null });
  }

  /** "Cambiar ciudad": deja el campo listo y el panel abierto, sin borrar la ciudad actual. */
  changeCity() {
    if (this.#destroyed) return;
    this.#abort();
    this.#patch({
      panelOpen: true,
      query: '',
      results: [],
      error: null,
      phase: 'idle',
      retryAction: null,
    });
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

  /**
   * Descarga (o reutiliza) el pronóstico de un lugar ya elegido.
   * `openPanelOnError` deja el panel abierto para que se vea el error cuando la
   * consulta la disparó "Mostrar clima" y no el propio panel.
   */
  async #load(place: PlaceResult, openPanelOnError: boolean): Promise<void> {
    const { controller, token } = this.#nextController();
    this.#patch({
      place,
      phase: 'loading',
      error: null,
      retryAction: 'forecast',
      bundle: null,
      updatedAtIso: null,
    });

    try {
      const bundle = await this.#client.loadForecast(place, controller.signal);
      if (token !== this.#token || this.#destroyed) return;
      this.#patch({
        bundle,
        enabled: true,
        hidden: false,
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
      this.#patch({
        phase: 'error',
        error: weatherError,
        bundle: null,
        enabled: false,
        panelOpen: this.#snapshot.panelOpen || openPanelOnError,
      });
    }
  }

  async choosePlace(place: PlaceResult): Promise<void> {
    if (this.#destroyed) return;
    if (!this.#snapshot.consent) {
      this.#patch({ error: new WeatherError('consent-required'), phase: 'error' });
      return;
    }
    this.#lastPlace = place;
    this.#patch({
      place,
      results: [],
      query: place.name,
      hidden: false,
      // Cambiar de ciudad apaga lo anterior: nunca se mezclan dos lugares.
      bundle: null,
      updatedAtIso: null,
    });
    await this.#load(place, false);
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
    if (!this.#snapshot.enabled || !this.#snapshot.place) return;
    this.#client.clear();
    await this.choosePlace(this.#snapshot.place);
  }

  /* --------------------------- mostrar / ocultar ----------------------- */

  /**
   * "Mostrar clima".
   *
   * - Sin permiso previo: abre el aviso; nunca sale una petición de aquí.
   * - Con permiso y ciudad en memoria: reutiliza el pronóstico si sigue fresco
   *   (sin red), o vuelve a consultarlo sin pedir permiso otra vez.
   * - Sin ciudad elegida: abre el panel en el buscador.
   */
  show() {
    if (this.#destroyed) return;
    if (!this.#snapshot.consent) {
      this.#patch({ panelOpen: true, hidden: false });
      return;
    }
    const place = this.#snapshot.place;
    if (!place) {
      this.#patch({ panelOpen: true, hidden: false });
      return;
    }
    if (this.#snapshot.bundle && this.#isFresh()) {
      this.#patch({
        enabled: true,
        hidden: false,
        panelOpen: false,
        phase: 'idle',
        error: null,
        retryAction: null,
      });
      return;
    }
    this.#patch({
      enabled: true,
      hidden: false,
      panelOpen: false,
      phase: 'loading',
      error: null,
    });
    void this.#load(place, true);
  }

  /**
   * "Ocultar clima": apaga la capa y cancela lo que esté en vuelo.
   *
   * Conserva el permiso, la ciudad y el pronóstico en memoria para que
   * "Mostrar clima" no vuelva a preguntar ni a hacer escribir la ciudad. No
   * revoca nada: para eso está `revoke()`.
   */
  hide() {
    if (this.#destroyed) return;
    this.#abort();
    this.#lastQuery = null;
    this.#patch({
      enabled: false,
      hidden: this.#snapshot.consent,
      panelOpen: false,
      phase: 'idle',
      error: null,
      retryAction: null,
      results: [],
    });
  }

  /**
   * "Retirar permiso y borrar ciudad": cancela, limpia la caché, olvida el
   * permiso y la ciudad, y deja el aviso abierto para pedirlo de nuevo.
   */
  revoke() {
    if (this.#destroyed) return;
    this.#abort();
    this.#lastPlace = null;
    this.#lastQuery = null;
    this.#client.clear();
    this.#patch({ ...INITIAL, panelOpen: true });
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
