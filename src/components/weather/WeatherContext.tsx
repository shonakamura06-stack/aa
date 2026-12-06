import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { createWeatherClient } from '../../lib/weather/client';
import { WeatherSession, type WeatherSnapshot } from '../../lib/weather/session';
import { chooseDistinctPlaces, type PlaceResult } from '../../lib/weather/geocoding';

export interface WeatherActions {
  /** "Mostrar clima" / "Ocultar clima". Ocultar no revoca el permiso. */
  toggle: () => void;
  show: () => void;
  hide: () => void;
  openPanel: () => void;
  closePanel: () => void;
  acceptConsent: () => void;
  /** "Retirar permiso y borrar ciudad": cancela, limpia y vuelve a pedir permiso. */
  revoke: () => void;
  /** "Cambiar ciudad": abre el buscador sin borrar la ciudad actual. */
  changeCity: () => void;
  setQuery: (query: string) => void;
  search: () => void;
  choosePlace: (place: PlaceResult) => void;
  retry: () => void;
  refresh: () => void;
}

export interface WeatherContextValue {
  snapshot: WeatherSnapshot;
  actions: WeatherActions;
  results: PlaceResult[];
}

const WeatherContext = createContext<WeatherContextValue | null>(null);

interface WeatherProviderProps {
  children: ReactNode;
  /**
   * Sesión ya construida. Solo para pruebas de interfaz: permite renderizar el
   * calendario en estados concretos (visible / oculto) sin navegador. En la app
   * el proveedor siempre crea su propia sesión en memoria.
   */
  session?: WeatherSession;
}

/**
 * Envuelve el calendario y el detalle del día para compartir un único estado
 * de clima (una sola sesión, una sola caché).
 *
 * No recibe el lugar del junte a propósito: ni el nombre ni la dirección del
 * evento se usan para prellenar nada. La ciudad la escribe la persona.
 */
export function WeatherProvider({ children, session: injectedSession }: WeatherProviderProps) {
  const [session] = useState(
    () => injectedSession ?? new WeatherSession({ client: createWeatherClient() }),
  );
  const snapshot = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );

  useEffect(() => () => session.abortPending(), [session]);

  const value = useMemo<WeatherContextValue>(() => {
    return {
      snapshot,
      results: chooseDistinctPlaces(snapshot.results),
      actions: {
        toggle: () => {
          if (snapshot.enabled) session.hide();
          else session.show();
        },
        show: () => session.show(),
        hide: () => session.hide(),
        openPanel: () => session.openPanel(),
        closePanel: () => session.closePanel(),
        acceptConsent: () => session.acceptConsent(),
        revoke: () => session.revoke(),
        changeCity: () => session.changeCity(),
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
      },
    };
  }, [session, snapshot]);

  return <WeatherContext.Provider value={value}>{children}</WeatherContext.Provider>;
}

/**
 * Devuelve `null` fuera del proveedor, así los componentes que la usan no
 * rompen si algún día se montan sueltos (tests, otra pantalla).
 */
export function useWeather(): WeatherContextValue | null {
  return useContext(WeatherContext);
}
