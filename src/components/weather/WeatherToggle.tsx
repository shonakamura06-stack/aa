import { useWeather } from './WeatherContext';

/**
 * Botón "Mostrar clima / Ocultar clima", arriba a la derecha del calendario.
 *
 * - `aria-pressed` dice el estado, y el texto también ("Mostrar"/"Ocultar"):
 *   no depende solo del color.
 * - Nunca consulta nada por sí solo: abre el aviso de privacidad. Al apagarlo,
 *   revoca el consentimiento y borra los datos de la sesión.
 */
export function WeatherToggle() {
  const weather = useWeather();
  if (!weather) return null;
  const { snapshot, actions } = weather;
  const enabled = snapshot.enabled;

  return (
    <button
      type="button"
      className={`btn btn-ghost btn-sm weather-toggle ${enabled ? 'is-on' : ''}`}
      aria-pressed={enabled}
      aria-expanded={snapshot.panelOpen}
      aria-controls="clima-panel"
      onClick={actions.toggle}
      title={
        enabled
          ? 'Oculta la capa y cancela las consultas; el permiso y la ciudad siguen solo en la memoria de esta pestaña'
          : snapshot.consent && snapshot.place && snapshot.hidden
            ? `Vuelve a mostrar el clima de ${snapshot.place.name} sin repetir el aviso`
            : 'Muestra el pronóstico de Open-Meteo (primero se pide confirmación)'
      }
    >
      <span aria-hidden="true" className="weather-toggle-glyph">
        {enabled ? '🌦️' : '🌤️'}
      </span>
      {enabled ? 'Ocultar clima' : 'Mostrar clima'}
    </button>
  );
}
