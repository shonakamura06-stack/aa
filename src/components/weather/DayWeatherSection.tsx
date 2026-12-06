import { useEffect, useState } from 'react';
import { todayISODate } from '../../lib/calendar';
import type { DayForecast, ForecastBundle } from '../../lib/weather/forecast';
import { describeWmo } from '../../lib/weather/wmo';
import { DayWeatherDetail } from './DayWeatherDetail';
import { useWeather } from './WeatherContext';

interface DayWeatherSectionProps {
  date: string;
  day: DayForecast | null;
  bundle: ForecastBundle | null;
  todayIso: string;
  open: boolean;
  onToggle: () => void;
  onManage: () => void;
}

/** Línea compacta: emoji y extremos del día, sin empujar los votos hacia abajo. */
export function compactWeatherLine(day: DayForecast | null): string {
  if (!day) return 'Sin pronóstico para esta fecha.';
  const wmo = describeWmo(day.code);
  const temps =
    day.tMax === null && day.tMin === null
      ? ''
      : ` · ${day.tMax !== null ? `${Math.round(day.tMax)}°` : 'máx sin dato'}${
          day.tMin !== null ? ` / ${Math.round(day.tMin)}°` : ' / mín sin dato'
        }`;
  return `${wmo ? wmo.label : 'Sin descripción del cielo en los datos'}${temps}`;
}

/**
 * Bloque de clima del detalle del día.
 *
 * Va **después** de los votos, quiénes pueden y las notas, y arranca cerrado:
 * el detalle normal del día manda. El botón expone `aria-expanded` y controla
 * la región con `aria-controls`, así se abre y cierra con teclado.
 */
export function DayWeatherCollapsible({
  date,
  day,
  bundle,
  todayIso,
  open,
  onToggle,
  onManage,
}: DayWeatherSectionProps) {
  if (!bundle) return null;
  const regionId = `clima-detalle-${date}`;
  const wmo = day ? describeWmo(day.code) : null;

  return (
    <section className="day-weather" aria-label="Clima del día (detalle opcional)">
      <div className="day-weather-bar">
        <p className="day-weather-compact">
          {wmo && (
            <span aria-hidden="true" className="weather-emoji">
              {wmo.emoji}
            </span>
          )}
          {wmo ? ' ' : ''}
          {compactWeatherLine(day)}
        </p>
        <div className="day-weather-bar-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm day-weather-more"
            aria-expanded={open}
            aria-controls={regionId}
            onClick={onToggle}
          >
            {open ? 'Ocultar detalles del clima' : 'Ver más detalles del clima'}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onManage}
            title="Cambiar ciudad o retirar el permiso del clima"
          >
            Cambiar ciudad o permiso
          </button>
        </div>
      </div>

      <div id={regionId} hidden={!open}>
        {open && (
          <DayWeatherDetail
            date={date}
            day={day}
            bundle={bundle}
            todayIso={todayIso}
            showSummary={false}
          />
        )}
      </div>
    </section>
  );
}

/**
 * Puente entre el estado compartido del clima y el detalle del día.
 * Si la capa está apagada (o no hay datos) no dibuja nada: ni un hueco, ni un
 * botón extra. Al cambiar de día vuelve a estar cerrado.
 */
export function DayWeatherSection({ date }: { date: string }) {
  const weather = useWeather();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [date]);

  const snapshot = weather?.snapshot;
  const bundle = snapshot?.enabled ? (snapshot.bundle ?? null) : null;
  if (!weather || !bundle) return null;

  return (
    <DayWeatherCollapsible
      date={date}
      day={bundle.days.get(date) ?? null}
      bundle={bundle}
      todayIso={todayISODate()}
      open={open}
      onToggle={() => setOpen((value) => !value)}
      onManage={weather.actions.openPanel}
    />
  );
}
