import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { createWeatherClient } from '../../lib/weather/client';
import { WeatherSession, type WeatherSnapshot } from '../../lib/weather/session';
import { chooseDistinctPlaces, cityHintFromJunteLocation, type CityHint, type PlaceResult } from '../../lib/weather/geocoding';

export interface WeatherActions {
  toggle: () => void;
  openPanel: () => void;
  closePanel: () => void;
  acceptConsent: () => void;
  setQuery: (query: string) => void;
  search: () => void;
  choosePlace: (place: PlaceResult) => void;
  retry: () => void;
  refresh: () => void;
  disable: () => void;
}

export interface WeatherContextValue {
  snapshot: WeatherSnapshot;
  actions: WeatherActions;
  /** Sugerencia de ciudad sacada del lugar del junte (nunca se envía sola). */
  hint: CityHint;
  results: PlaceResult[];
}

const WeatherContext = createContext<WeatherContextValue | null>(null);

interface WeatherProviderProps {
  /** Texto del lugar escrito en el junte. Solo se usa localmente. */
  locationHint: string | null | undefined;
  children: ReactNode;
}

/**
 * Envuelve el calendario y el detalle del día para compartir un único estado
 * de clima (una sola sesión, una sola caché).
 */
export function WeatherProvider({ locationHint, children }: WeatherProviderProps) {
  const [session] = useState(() => new WeatherSession({ client: createWeatherClient() }));
  const snapshot = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );

  useEffect(() => () => session.abortPending(), [session]);

  const value = useMemo<WeatherContextValue>(() => {
    return {
      snapshot,
      hint: cityHintFromJunteLocation(locationHint),
      results: chooseDistinctPlaces(snapshot.results),
      actions: {
        toggle: () => {
          if (snapshot.enabled) session.disable();
          else session.openPanel();
        },
        openPanel: () => session.openPanel(),
        closePanel: () => session.closePanel(),
        acceptConsent: () => session.acceptConsent(),
        setQuery: (query: string) => session.setQuery(query),
        search: () => {
          void session.search();
        },
        choosePlace: (place: PlaceResult) => {
          void session.choosePlace(place);
        },
        retry: () => {
          void session.retry();
        },
        refresh: () => {
          void session.refresh();
        },
        disable: () => session.disable(),
      },
    };
  }, [session, snapshot, locationHint]);

  return <WeatherContext.Provider value={value}>{children}</WeatherContext.Provider>;
}

export function useWeather(): WeatherContextValue | null {
  return useContext(WeatherContext);
}

/** Variante que no rompe si el componente se usa fuera del proveedor. */
export function useWeatherOptional(): WeatherContextValue | null {
  return useContext(WeatherContext);
}
