import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { formatFetchedAt, formatRangeLabel } from '../../lib/weather/forecast';
import { isRetryableWeatherError } from '../../lib/weather/errors';
import { useWeather } from './WeatherContext';
import { WeatherAttribution } from './WeatherAttribution';

/**
 * Panel del clima: aviso de privacidad → ciudad → pronóstico.
 *
 * Es un diálogo modal (foco atrapado, Escape, foco devuelto). Mientras está
 * abierto, el calendario de atrás no recibe clics: consultar el clima nunca
 * puede terminar en un voto sin querer. Además, nada sale a la red hasta que
 * la persona pulsa "Acepto y continúo".
 */
export function WeatherPanel() {
  const weather = useWeather();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sheetRef = useAccessibleModal<HTMLDivElement>(true, () => weather?.actions.closePanel());

  const snapshot = weather?.snapshot;

  useEffect(() => {
    if (!snapshot?.consent) return;
    if (snapshot.phase === 'loading') return;
    inputRef.current?.focus();
  }, [snapshot?.consent, snapshot?.phase]);

  if (!weather || !snapshot) return null;

  const { actions, results } = weather;
  const busy = snapshot.phase === 'geocoding';
  const loading = snapshot.phase === 'loading';
  const error = snapshot.error;

  const dialog = (
    <div
      className="modal-backdrop weather-panel-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) actions.closePanel();
      }}
    >
      <div
        id="clima-panel"
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="clima-title"
        tabIndex={-1}
        className="modal-sheet weather-panel"
      >
        <div className="modal-header">
          <div>
            <p className="section-kicker">Capa opcional</p>
            <h2 id="clima-title" className="modal-title">
              Clima del lugar
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={actions.closePanel}
            aria-label="Cerrar el panel de clima"
          >
            ✕
          </button>
        </div>

        <div className="modal-body weather-panel-body">
          {!snapshot.consent ? (
            <PrivacyStep onAccept={actions.acceptConsent} onCancel={actions.closePanel} />
          ) : loading ? (
            <div className="weather-loading">
              <p role="status" aria-live="polite">
                Consultando el pronóstico de <strong>{snapshot.place?.label ?? 'la ciudad'}</strong>…
              </p>
              <p className="field-hint">
                Una sola petición de 16 días a Open-Meteo. Si cierras, se cancela.
              </p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={actions.closePanel}>
                Cancelar
              </button>
            </div>
          ) : (
            <>
              {snapshot.place && (
                <div className="weather-manage" aria-label="Ciudad y permiso del clima">
                  <p className="weather-manage-place">
                    <strong>{snapshot.place.label}</strong>
                  </p>
                  {snapshot.bundle && (
                    <>
                      <p className="field-hint">
                        {formatRangeLabel(snapshot.bundle.range)} · horas en {snapshot.bundle.timezone}
                      </p>
                      <p className="field-hint">
                        Consultado el{' '}
                        {formatFetchedAt(snapshot.updatedAtIso ?? snapshot.bundle.fetchedAtIso)} (hora
                        de tu dispositivo).
                      </p>
                    </>
                  )}
                  <p className="weather-manage-status" role="status">
                    {snapshot.enabled
                      ? 'Clima visible en el calendario.'
                      : 'Clima oculto: el permiso y esta ciudad siguen guardados en la memoria de esta pestaña.'}
                  </p>
                  <div className="weather-panel-actions">
                    {snapshot.enabled ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={actions.refresh}
                        >
                          Actualizar
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={actions.hide}>
                          Ocultar clima
                        </button>
                      </>
                    ) : (
                      <button type="button" className="btn btn-primary btn-sm" onClick={actions.show}>
                        Mostrar clima
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={actions.changeCity}
                    >
                      Cambiar ciudad
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={actions.revoke}>
                      Retirar permiso y borrar ciudad
                    </button>
                  </div>
                  <p className="field-hint">
                    «Ocultar clima» cancela las consultas y esconde la capa, pero no retira el
                    permiso: puedes volver a mostrarla sin repetir el aviso. «Retirar permiso y
                    borrar ciudad» cancela, borra la caché y la ciudad, y vuelve a pedirte permiso.
                  </p>
                  <hr className="weather-sep" />
                  <p className="weather-panel-sub">Cambiar de ciudad</p>
                </div>
              )}

              <form
                className="weather-search"
                onSubmit={(event) => {
                  event.preventDefault();
                  actions.search();
                }}
              >
                <label className="field-label" htmlFor="clima-ciudad">
                  Ciudad para el pronóstico
                </label>
                <input
                  id="clima-ciudad"
                  ref={inputRef}
                  className="input"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={56}
                  placeholder="Ej. Santa Cruz de la Sierra"
                  value={snapshot.query}
                  onChange={(event) => actions.setQuery(event.target.value)}
                  aria-describedby="clima-ciudad-hint"
                />
                <p id="clima-ciudad-hint" className="field-hint">
                  Escribe solo el nombre de la ciudad, sin dirección ni referencias. El campo
                  arranca vacío a propósito y solo se llena con la ciudad que elijas: el lugar del
                  junte no se usa ni se sugiere. Se envía únicamente lo que escribas al buscador de
                  Open-Meteo.
                </p>

                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={busy || snapshot.query.trim().length < 2}
                >
                  {busy ? 'Buscando…' : 'Buscar ciudad'}
                </button>
              </form>

              <p className="sr-only" role="status" aria-live="polite">
                {busy ? 'Buscando ciudades' : ''}
              </p>

              {error && error.kind !== 'aborted' && (
                <div className="alert weather-error" role="alert">
                  <p>{error.message}</p>
                  {isRetryableWeatherError(error) && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={actions.retry}>
                      Reintentar
                    </button>
                  )}
                </div>
              )}

              {results.length > 0 && (
                <div className="weather-results">
                  <p className="weather-panel-sub">Elige la ciudad correcta</p>
                  <p className="field-hint">
                    Hay ciudades homónimas: revisa la provincia y el país antes de confirmar.
                  </p>
                  <ul className="weather-results-list">
                    {results.map((place) => (
                      <li key={place.id}>
                        <button
                          type="button"
                          className="weather-result-btn"
                          onClick={() => actions.choosePlace(place)}
                        >
                          <span className="weather-result-name">{place.name}</span>
                          <span className="weather-result-meta">
                            {[place.admin1, place.admin2, place.country].filter(Boolean).join(' · ')}
                            {place.timezone ? ` · ${place.timezone}` : ''}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="weather-privacy-recap">
                <p>
                  No se envían el nombre, el título, la dirección completa ni las notas del junte:
                  solo la ciudad que escribes y luego sus coordenadas. Open-Meteo ve tu IP en cada
                  consulta. El permiso y la ciudad quedan <strong>solo en la memoria de esta
                  pestaña</strong>: al recargar, cerrar la pestaña o retirar el permiso se olvidan.
                </p>
                <WeatherAttribution />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  // Portal al body: ninguna animación ni overflow del calendario puede recortar
  // el diálogo ni dejar el fondo pulsable.
  if (typeof document === 'undefined') return dialog;
  return createPortal(dialog, document.body);
}

function PrivacyStep({ onAccept, onCancel }: { onAccept: () => void; onCancel: () => void }) {
  return (
    <div className="weather-privacy">
      <p>
        Para ver el clima, Fechaya consulta dos servicios externos de{' '}
        <strong>Open-Meteo</strong>, y <strong>los dos reciben tu dirección IP</strong>:
      </p>
      <ul>
        <li>
          el <strong>buscador de ciudades</strong> recibe el nombre de la ciudad que escribas y tu
          dirección IP;
        </li>
        <li>
          el <strong>servicio de pronóstico</strong> recibe las coordenadas de esa ciudad y tu
          dirección IP.
        </li>
      </ul>
      <p>
        <strong>No</strong> se envían el nombre del junte, su título, la dirección completa, las
        notas, los votos ni su identificador: el campo de ciudad arranca vacío y lo escribes tú.
        Tampoco se usa tu ubicación del dispositivo.
      </p>
      <p className="field-hint">
        Nada se consulta hasta que aceptes. Si aceptas, el permiso y la ciudad que elijas quedan en
        la memoria de esta pestaña: «Ocultar clima» cancela las consultas y esconde la capa, pero no
        borra ese permiso. Para revocarlo del todo está «Retirar permiso y borrar ciudad», que
        cancela, borra la caché y la ciudad, y vuelve a pedirte permiso. Al cerrar la pestaña se
        olvida igual.
      </p>
      <div className="weather-panel-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={onAccept}>
          Acepto y continúo
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
          Cancelar
        </button>
      </div>
      <WeatherAttribution />
    </div>
  );
}
