import type { DayForecast, ForecastBundle } from '../../lib/weather/forecast';
import { formatFetchedAt, formatHourLabel, formatRangeLabel, uncertaintyForDay } from '../../lib/weather/forecast';
import { describeWmo } from '../../lib/weather/wmo';
import {
  PROBABILITY_NOTE,
  RAIN_TOTAL_NOTE,
  SAFETY_NOTE,
  accumulatedRainLabel,
  formatHourRange,
  maxHourlyProbabilityLabel,
  summarizeSegments,
  uvLabel,
  windLabel,
} from '../../lib/weather/segments';
import { WeatherAttribution } from './WeatherAttribution';

interface DayWeatherDetailProps {
  date: string;
  day: DayForecast | null;
  bundle: ForecastBundle | null;
  todayIso: string;
  /** El bloque de clima ya muestra la línea compacta: no repetir el resumen. */
  showSummary?: boolean;
}

/**
 * Detalle del clima de un día dentro del panel "Detalle del día".
 *
 * Todo lo que muestra viene de los datos que sí llegaron: cuando falta un
 * valor se dice "sin dato" y nunca se completa con 0. No hay mosquitos,
 * alertas oficiales ni predicción de rayos.
 */
export function DayWeatherDetail({
  date,
  day,
  bundle,
  todayIso,
  showSummary = true,
}: DayWeatherDetailProps) {
  if (!bundle) return null;

  const uncertainty = uncertaintyForDay(date, todayIso);

  if (!day) {
    const range = bundle.range;
    const message =
      uncertainty.level === 'past'
        ? 'Esta fecha ya pasó: Open-Meteo no entrega pronóstico histórico en esta vista.'
        : range
          ? `Sin pronóstico para esta fecha: el pronóstico cubre ${formatRangeLabel(range)}.`
          : 'Sin pronóstico para esta fecha.';
    return (
      <section className="day-weather-detail is-missing" aria-label="Clima del día">
        <h4 className="weather-detail-title">Clima</h4>
        <p className="field-hint">{message}</p>
        <WeatherAttribution compact />
      </section>
    );
  }

  const wmo = describeWmo(day.code);
  const segments = summarizeSegments(day);

  return (
    <section className="day-weather-detail" aria-label="Clima del día">
      <div className="weather-detail-head">
        <h4 className="weather-detail-title">Clima</h4>
        <span className="weather-detail-place">{bundle.place.label}</span>
      </div>

      {showSummary && (
        <p className="weather-detail-summary">
          {wmo ? (
            <>
              <span aria-hidden="true" className="weather-emoji">
                {wmo.emoji}
              </span>{' '}
              {wmo.label}
            </>
          ) : (
            'Sin descripción del cielo en los datos'
          )}
          {(day.tMax !== null || day.tMin !== null) && (
            <>
              {' · '}
              {day.tMax !== null ? `máx ${Math.round(day.tMax)}°` : 'máx sin dato'}
              {day.tMin !== null ? ` / mín ${Math.round(day.tMin)}°` : ' / mín sin dato'}
            </>
          )}
        </p>
      )}

      <ul className="weather-facts">
        <li>{maxHourlyProbabilityLabel(day.precipProbMax)}</li>
        <li>Viento máximo: {windLabel(day.windMaxKmh)}</li>
        <li>
          {day.uvMax !== null ? `${uvLabel(day.uvMax)} máximo del día` : 'UV máximo: sin dato'}
        </li>
      </ul>

      <div className="weather-segments">
        {segments.map((segment) => {
          const segmentWmo = describeWmo(segment.code);
          return (
            <div key={segment.id} className="weather-segment">
              <p className="weather-segment-title">
                {segmentWmo ? (
                  <span aria-hidden="true">{segmentWmo.emoji}</span>
                ) : (
                  <span aria-hidden="true">•</span>
                )}{' '}
                {segment.label}
                <span className="weather-segment-hours">
                  {formatHourRange(segment.fromHour, segment.toHour)}
                </span>
              </p>
              {segment.hoursWithData === 0 ? (
                <p className="field-hint">Sin datos para este tramo.</p>
              ) : (
                <ul className="weather-segment-lines">
                  <li>
                    {segment.tMax !== null ? `${Math.round(segment.tMax)}°` : 'sin dato'}
                    {segment.tMin !== null ? ` / ${Math.round(segment.tMin)}°` : ''}
                  </li>
                  <li>{maxHourlyProbabilityLabel(segment.precipProbMax)}</li>
                  {(segment.precipHoursWithData > 0 || segment.precipMm !== null) && (
                    <li>
                      {accumulatedRainLabel(
                        segment.precipMm,
                        segment.precipHoursWithData,
                        segment.expectedHours,
                      )}
                    </li>
                  )}
                  <li>Viento máximo: {windLabel(segment.windMaxKmh)}</li>
                  {segment.uvMax !== null && <li>{uvLabel(segment.uvMax)}</li>}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <details className="weather-hourly">
        <summary>
          Hora por hora ({day.hourly.length} h
          {day.hourly.length > 0
            ? `, de ${formatHourLabel(day.hourly[0].hour)} a ${formatHourLabel(
                day.hourly[day.hourly.length - 1].hour,
              )}`
            : ''}
          )
        </summary>
        {day.hourly.length === 0 ? (
          <p className="field-hint">No llegaron datos horarios para este día.</p>
        ) : (
          <div className="weather-hourly-scroll">
            <table className="weather-hourly-table">
              <caption className="sr-only">
                Detalle hora por hora de {bundle.place.label}, horas en {bundle.timezone}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Hora</th>
                  <th scope="col">Cielo</th>
                  <th scope="col">Temp.</th>
                  <th scope="col">Prob. lluvia</th>
                  <th scope="col">Viento</th>
                  <th scope="col">UV</th>
                </tr>
              </thead>
              <tbody>
                {day.hourly.map((point) => {
                  const pointWmo = describeWmo(point.code);
                  return (
                    <tr key={point.timeIso}>
                      <th scope="row">{formatHourLabel(point.hour)}</th>
                      <td>
                        {pointWmo ? (
                          <>
                            <span aria-hidden="true">{pointWmo.emoji}</span> {pointWmo.label}
                          </>
                        ) : (
                          'sin dato'
                        )}
                      </td>
                      <td>{point.temp !== null ? `${Math.round(point.temp)}°` : 'sin dato'}</td>
                      <td>
                        {point.precipProb !== null
                          ? `${Math.round(point.precipProb)}%`
                          : 'sin dato'}
                        {point.precipMm !== null ? ` · ${point.precipMm.toFixed(1)} mm` : ''}
                      </td>
                      <td>{point.windKmh !== null ? `${Math.round(point.windKmh)} km/h` : 'sin dato'}</td>
                      <td>{point.uv !== null ? point.uv.toFixed(1) : 'sin dato'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </details>

      <p className="weather-note">{PROBABILITY_NOTE}</p>
      <p className="weather-note">{RAIN_TOTAL_NOTE}</p>
      <p className="weather-note">{uncertainty.text}</p>
      <p className="weather-note">{SAFETY_NOTE}</p>

      <p className="weather-updated">
        Consultado el {formatFetchedAt(bundle.fetchedAtIso)} (hora de tu dispositivo). Horas en{' '}
        {bundle.timezone}.
      </p>
      <WeatherAttribution />
    </section>
  );
}
