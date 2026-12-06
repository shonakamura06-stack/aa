import { WEEKDAY_LABELS_SHORT, formatMonthYearEs, shiftMonth, toISODate } from './calendar';

export interface DemoMonthDay {
  day: number;
  weekday: string;
  iso: string;
}

export interface DemoMonth {
  year: number;
  month: number;
  /** Etiqueta ya formateada, p. ej. "Febrero 2027 · Asado del sábado". */
  label: string;
  days: DemoMonthDay[];
}

/**
 * Construye la muestra de calendario de la portada (días 9 → 22).
 *
 * Se usa un mes REAL en el que el día 14 cae sábado, de modo que los rótulos
 * "Sáb 14", "Jue 12" y las columnas L M X J V S D coinciden con un calendario
 * de verdad. Si el mes elegido no tuviera esa propiedad, la muestra mentiría
 * (por ejemplo, octubre de 2026 tiene el 14 en miércoles).
 */
function buildDemoMonth(year: number, month: number): DemoMonth {
  const days: DemoMonthDay[] = [];
  for (let day = 9; day <= 22; day += 1) {
    const date = new Date(Date.UTC(year, month, day));
    days.push({
      day,
      weekday: WEEKDAY_LABELS_SHORT[date.getUTCDay()],
      iso: toISODate(new Date(year, month, day, 12, 0, 0)),
    });
  }
  return {
    year,
    month,
    label: `${formatMonthYearEs(year, month)} · Asado del sábado`,
    days,
  };
}

/**
 * Primer mes (a partir de `from`, inclusive) cuyo día 14 cae en sábado.
 * En un calendario gregoriano eso ocurre en 1 a 12 meses, así que el bucle
 * acotado a 24 siempre encuentra una respuesta.
 */
export function getDemoMonth(from: Date = new Date()): DemoMonth {
  const startYear = from.getFullYear();
  const startMonth = from.getMonth();

  for (let offset = 0; offset < 24; offset += 1) {
    const { year, month } = shiftMonth(startYear, startMonth, offset);
    const fourteenth = new Date(Date.UTC(year, month, 14));
    if (fourteenth.getUTCDay() === 6) {
      return buildDemoMonth(year, month);
    }
  }

  // Inalcanzable en el calendario gregoriano; se devuelve un mes coherente igualmente.
  const { year, month } = shiftMonth(startYear, startMonth, 0);
  return buildDemoMonth(year, month);
}
