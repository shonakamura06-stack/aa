import { useMemo, useState } from 'react';
import {
  addDaysISO,
  buildMonthMatrix,
  formatMonthHeading,
  formatShortDate,
  monthKeyFromISO,
  parseDateParts,
  shiftMonth,
  toISODate,
  todayISODate,
} from '../lib/calendar';

interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  onChange: (start: string, end: string) => void;
}

const DOW = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function DateRangePicker({ startDate, endDate, onChange }: DateRangePickerProps) {
  const today = todayISODate();
  const initialMonth = parseDateParts(startDate || today);
  const [viewYear, setViewYear] = useState(initialMonth.year);
  const [viewMonth, setViewMonth] = useState(initialMonth.month);
  const [pickingEnd, setPickingEnd] = useState(false);

  const cells = useMemo(() => buildMonthMatrix(viewYear, viewMonth), [viewYear, viewMonth]);

  function applyPreset(daysOffsetEnd: number, mode?: 'this-week' | 'this-month') {
    const start = today;
    let end = addDaysISO(start, daysOffsetEnd);

    if (mode === 'this-week') {
      const now = new Date();
      const dow = now.getDay(); // 0=Sun
      const daysToSunday = dow === 0 ? 7 : 7 - dow;
      end = addDaysISO(start, Math.max(daysToSunday, 3));
    } else if (mode === 'this-month') {
      const { year, month } = parseDateParts(today);
      const lastDay = new Date(year, month + 1, 0);
      const candidate = toISODate(lastDay);
      end = candidate > addDaysISO(start, 4) ? candidate : addDaysISO(start, 21);
    }

    onChange(start, end);
    setPickingEnd(false);
    const parsed = parseDateParts(start);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
  }

  function handleDayClick(iso: string) {
    if (!pickingEnd) {
      if (iso > endDate) {
        onChange(iso, addDaysISO(iso, 14));
      } else {
        onChange(iso, endDate);
      }
      setPickingEnd(true);
      return;
    }

    if (iso < startDate) {
      onChange(iso, startDate);
    } else {
      onChange(startDate, iso);
    }
    setPickingEnd(false);
  }

  function handleShift(delta: number) {
    const next = shiftMonth(viewYear, viewMonth, delta);
    setViewYear(next.year);
    setViewMonth(next.month);
  }

  const currentMonthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  return (
    <div className="drp-wrap">
      <div className="drp-presets">
        <button type="button" className="drp-preset-btn" onClick={() => applyPreset(7, 'this-week')}>
          Esta semana
        </button>
        <button type="button" className="drp-preset-btn" onClick={() => applyPreset(14)}>
          Próximas 2 semanas
        </button>
        <button type="button" className="drp-preset-btn" onClick={() => applyPreset(30, 'this-month')}>
          Este mes
        </button>
        <button type="button" className="drp-preset-btn" onClick={() => applyPreset(45)}>
          Próximos 45 días
        </button>
      </div>

      <div className="drp-summary">
        <span>
          {formatShortDate(startDate)} — {formatShortDate(endDate)}
        </span>
        <span className="field-hint">
          {pickingEnd ? 'Ahora elige la fecha final' : 'Toca una fecha para ajustar el rango'}
        </span>
      </div>

      <div className="drp-nav">
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          onClick={() => handleShift(-1)}
          aria-label="Mes anterior"
        >
          ←
        </button>
        <strong style={{ fontSize: 13.5, textTransform: 'capitalize' }}>
          {formatMonthHeading(viewYear, viewMonth)}
        </strong>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          onClick={() => handleShift(1)}
          aria-label="Mes siguiente"
        >
          →
        </button>
      </div>

      <div className="drp-grid">
        {DOW.map((label) => (
          <div key={label} className="demo-dow">
            {label}
          </div>
        ))}
        {cells.map((iso) => {
          const isOutside = monthKeyFromISO(iso) !== currentMonthKey;
          const isEdge = iso === startDate || iso === endDate;
          const isInRange = iso > startDate && iso < endDate;
          const dayNum = Number(iso.slice(8, 10));
          return (
            <button
              key={iso}
              type="button"
              className={`drp-day ${isOutside ? 'is-outside' : ''} ${isInRange ? 'is-in-range' : ''} ${
                isEdge ? 'is-edge' : ''
              }`}
              onClick={() => handleDayClick(iso)}
            >
              {dayNum}
            </button>
          );
        })}
      </div>
    </div>
  );
}
