/**
 * Atribución obligatoria de Open-Meteo (licencia CC BY 4.0).
 * Aparece junto a los datos, no escondida en un pie de página.
 */
export const OPEN_METEO_LICENCE_URL = 'https://open-meteo.com/en/licence';
export const OPEN_METEO_URL = 'https://open-meteo.com/';

export function WeatherAttribution({ compact = false }: { compact?: boolean }) {
  return (
    <p className={compact ? 'weather-credit is-compact' : 'weather-credit'}>
      Datos de{' '}
      <a href={OPEN_METEO_URL} target="_blank" rel="noreferrer noopener">
        Open-Meteo.com
      </a>{' '}
      · licencia{' '}
      <a href={OPEN_METEO_LICENCE_URL} target="_blank" rel="noreferrer noopener">
        CC BY 4.0
      </a>
      {compact ? null : ' · pronóstico abierto, sin garantía de exactitud'}
    </p>
  );
}
