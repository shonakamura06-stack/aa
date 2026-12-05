import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildMonthMatrix,
  formatMonthHeading,
  monthKeyFromISO,
  todayISODate,
} from '../lib/calendar';
import type { CalendarClickMode, DaySummary } from '../types';

interface CalendarGridProps {
  year: number;
  month: number;
  selectedDate: string | null;
  clickMode: CalendarClickMode;
  votingLocked: boolean;
  allowDoubleClickReason: boolean;
  daySummaries: Map<string, DaySummary>;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onChangeMode: (mode: CalendarClickMode) => void;
  onPrimaryDayAction: (dateISO: string) => void;
  onDoubleClickDay: (dateISO: string) => void;
}

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function CalendarGrid({
  year,
  month,
  selectedDate,
  clickMode,
  votingLocked,
  allowDoubleClickReason,
  daySummaries,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onChangeMode,
  onPrimaryDayAction,
  onDoubleClickDay,
}: CalendarGridProps) {
  const [today, setToday] = useState(() => todayISODate());

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = todayISODate();
      setToday((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const cells = useMemo(() => buildMonthMatrix(year, month), [year, month]);
  const activeMonthKey = `${year}-${String(month + 1).padStart(2, '0')}`;

  const pendingClickRef = useRef<{ timer: number; dateISO: string } | null>(null);

  useEffect(() => {
    return () => {
      if (pendingClickRef.current) {
        window.clearTimeout(pendingClickRef.current.timer);
      }
    };
  }, []);

  function handleCellClick(dateISO: string) {
    if (clickMode !== 'cycle' || !allowDoubleClickReason || votingLocked) {
      if (pendingClickRef.current) {
        window.clearTimeout(pendingClickRef.current.timer);
        pendingClickRef.current = null;
      }
      onPrimaryDayAction(dateISO);
      return;
    }

    if (pendingClickRef.current) {
      const prev = pendingClickRef.current;
      window.clearTimeout(prev.timer);
      pendingClickRef.current = null;
      if (prev.dateISO === dateISO) {
        return;
      }
      onPrimaryDayAction(prev.dateISO);
    }

    const timer = window.setTimeout(() => {
      pendingClickRef.current = null;
      onPrimaryDayAction(dateISO);
    }, 200);
    pendingClickRef.current = { timer, dateISO };
  }

  function handleCellDoubleClick(dateISO: string) {
    if (!allowDoubleClickReason || votingLocked) return;
    if (pendingClickRef.current) {
      window.clearTimeout(pendingClickRef.current.timer);
      pendingClickRef.current = null;
    }
    onDoubleClickDay(dateISO);
  }

  return (
    <section className="calendar-panel" aria-label="Calendario del grupo">
      <div className="calendar-toolbar">
        <div className="calendar-month-nav">
          <button
            type="button"
            className="btn btn-secondary btn-icon btn-sm"
            onClick={onPrevMonth}
            aria-label="Mes anterior"
          >
            ←
          </button>
          <h2 className="calendar-month-title">{formatMonthHeading(year, month)}</h2>
          <button
            type="button"
            className="btn btn-secondary btn-icon btn-sm"
            onClick={onNextMonth}
            aria-label="Mes siguiente"
          >
            →
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onJumpToday}>
            Hoy
          </button>
        </div>

        <div className="mode-bar" role="group" aria-label="Modo de clic en el calendario">
          <button
            type="button"
            className={`mode-btn ${clickMode === 'cycle' ? 'is-active' : ''}`}
            onClick={() => onChangeMode('cycle')}
          >
            Alternar
          </button>
          <button
            type="button"
            className={`mode-btn ${clickMode === 'available' ? 'is-active' : ''}`}
            onClick={() => onChangeMode('available')}
          >
            ✓ Puedo
          </button>
          <button
            type="button"
            className={`mode-btn ${clickMode === 'unavailable' ? 'is-active' : ''}`}
            onClick={() => onChangeMode('unavailable')}
          >
            ✕ No puedo
          </button>
          <button
            type="button"
            className={`mode-btn ${clickMode === 'inspect' ? 'is-active' : ''}`}
            onClick={() => onChangeMode('inspect')}
          >
            Ver detalle
          </button>
        </div>
      </div>

      <div className="calendar-weekdays">
        {WEEKDAY_HEADERS.map((label) => (
          <div key={label} className="calendar-weekday">
            {label}
          </div>
        ))}
      </div>

      <div className="calendar-grid">
        {cells.map((iso) => {
          const summary = daySummaries.get(iso);
          const isOutside = monthKeyFromISO(iso) !== activeMonthKey;
          const isToday = iso === today;
          const isSelected = iso === selectedDate;
          const selectable = summary?.selectable ?? false;
          const visualState = summary?.visualState ?? 'disabled';
          const level = summary?.intensityLevel ?? 0;
          const myVote = summary?.myVote;
          const availCount = summary?.availableVotes.length ?? 0;
          const unavailCount = summary?.unavailableVotes.length ?? 0;
          const hasNotes = (summary?.reasons.length ?? 0) > 0;
          const dayNumber = Number(iso.slice(8, 10));

          const classes = [
            'day-cell',
            isOutside ? 'is-outside' : '',
            isToday ? 'is-today' : '',
            isSelected ? 'is-selected' : '',
            !selectable ? 'is-disabled' : `state-${visualState}`,
            visualState === 'available' && level > 0 ? `level-${level}` : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={iso}
              type="button"
              disabled={!selectable}
              className={classes}
              onClick={() => handleCellClick(iso)}
              onDoubleClick={() => handleCellDoubleClick(iso)}
              aria-label={`Día ${dayNumber}: ${availCount} disponibles, ${unavailCount} no pueden`}
            >
              <span className="day-top">
                <span className="day-num">{dayNumber}</span>
                {myVote && (
                  <span
                    className={`day-my-tag ${
                      myVote.status === 'available'
                        ? 'is-ok'
                        : myVote.status === 'unavailable'
                          ? 'is-no'
                          : 'is-note'
                    }`}
                  >
                    {myVote.status === 'available'
                      ? '✓'
                      : myVote.status === 'unavailable'
                        ? '✕'
                        : '•'}
                  </span>
                )}
              </span>

              <span className="day-bottom">
                <span className="day-counts">
                  {availCount > 0 && <span className="day-count-ok">✓{availCount}</span>}
                  {unavailCount > 0 && <span className="day-count-no">✕{unavailCount}</span>}
                </span>
                {hasNotes && <span className="day-note-dot" title="Tiene nota o motivo" />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="calendar-legend">
        <div className="legend-items">
          <span className="legend-item">
            <span className="legend-swatch ok" />
            Pueden
          </span>
          <span className="legend-item">
            <span className="legend-swatch no" />
            Bloqueado
          </span>
          <span className="legend-item">
            <span className="legend-swatch conflict" />
            Mixto
          </span>
          <span className="legend-item">
            <span className="legend-swatch confirmed" />
            Confirmado
          </span>
        </div>
        <span>
          {votingLocked
            ? 'Votación cerrada por el organizador'
            : allowDoubleClickReason
              ? 'Doble clic en un día para dejar nota o motivo'
              : 'Toca un día para votar'}
        </span>
      </div>
    </section>
  );
}
