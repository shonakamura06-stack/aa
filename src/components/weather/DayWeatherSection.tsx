import { todayISODate } from '../../lib/calendar';
import { DayWeatherDetail } from './DayWeatherDetail';
import { useWeather } from './WeatherContext';

/**
 * Puente entre el estado compartido del clima y el detalle del día.
 * Si la capa está apagada no dibuja nada: ni un hueco, ni un botón extra.
 */
export function DayWeatherSection({ date }: { date: string }) {
  const weather = useWeather();
  const bundle = weather?.snapshot.bundle ?? null;
  if (!bundle) return null;
  return (
    <DayWeatherDetail
      date={date}
      day={bundle.days.get(date) ?? null}
      bundle={bundle}
      todayIso={todayISODate()}
    />
  );
}
