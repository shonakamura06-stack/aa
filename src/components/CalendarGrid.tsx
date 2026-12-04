import { useRef } from 'react';
import { Check, ChevronLeft, ChevronRight, MessageSquareText, X } from 'lucide-react';
import {
  computeDaySummary,
  formatFullDateEs,
  formatMonthYearEs,
  getMonthGrid,
  getTodayISO,
  WEEKDAY_HEADERS_MON_FIRST,
} from '../lib/calendar';
import type { CalendarClickMode, DaySummary, Junte, JunteVote } from '../types';

interface CalendarGridProps {
  junte: Junte;
  votesByDate: Map<string, JunteVote[]>;
  currentUserId: string;
  totalMembers: number;
  viewYear: number;
  viewMonth: number;
  canPrevMonth: boolean;
  canNextMonth: boolean;
  selectedDate: string | null;
  clickMode: CalendarClickMode;
  onChangeClickMode: (mode: CalendarClickMode) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectDate: (iso: string) => void;
  onSingleClickAction: (summary: DaySummary) => void;
  onDoubleClickDate: (summary: DaySummary) => void;
}

export function CalendarGrid({
  junte,
  votesByDate,
  currentUserId,
  totalMembers,
  viewYear,
  viewMonth,
  canPrevMonth,
  canNextMonth,
  selectedDate,
  clickMode,
  onChangeClickMode,
  onPrevMonth,
  onNextMonth,
  onSelectDate,
  onSingleClickAction,
  onDoubleClickDate,
}: CalendarGridProps) {
  const todayISO = getTodayISO();
  const cells = getMonthGrid(viewYear, viewMonth);
  const clickTimerRef = useRef<{ iso: string; timer: number } | null>(null);

  const handleCellClick = (summary: DaySummary) => {
    if (!summary.selectable) {
      onSelectDate(summary.date);
      return;
    }

    onSelectDate(summary.date);

    // If double-click reason is disabled or voting is locked, handle immediately
    if (!junte.allow_double_click_reason || junte.voting_locked || clickMode === 'inspect') {
      if (clickMode !== 'inspect' && !junte.voting_locked) {
        onSingleClickAction(summary);
      }
      return;
    }

    // Disambiguate single-click vote vs double-click reason dialog cleanly (210ms)
    if (clickTimerRef.current && clickTimerRef.current.iso === summary.date) {
      window.clearTimeout(clickTimerRef.current.timer);
      clickTimerRef.current = null;
      onDoubleClickDate(summary);
      return;
    }

    if (clickTimerRef.current) {
      window.clearTimeout(clickTimerRef.current.timer);
      clickTimerRef.current = null;
    }

    const timer = window.setTimeout(() => {
      clickTimerRef.current = null;
      onSingleClickAction(summary);
    }, 210);

    clickTimerRef.current = { iso: summary.date, timer };
  };

  return (
    <section className="calendar-shell" aria-label="Calendario para acordar día">
      <div className="calendar-toolbar">
        <div className="calendar-month-nav">
          <button
            type="button"
            className="btn-icon"
            onClick={onPrevMonth}
            disabled={!canPrevMonth}
            aria-label="Mes anterior"
          >
            <ChevronLeft size={18} />
          </button>
          <h2 className="calendar-month-label">{formatMonthYearEs(viewYear, viewMonth)}</h2>
          <button
            type="button"
            className="btn-icon"
            onClick={onNextMonth}
            disabled={!canNextMonth}
            aria-label="Mes siguiente"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="calendar-mode-bar" role="group" aria-label="Acción al tocar un día">
          <button
            type="button"
            className={`mode-btn ${clickMode === 'cycle' ? 'is-active' : ''}`}
            onClick={() => onChangeClickMode('cycle')}
            title="Alterna entre Puedo, No puedo y Quitar voto"
          >
            Alternar
          </button>
          <button
            type="button"
            className={`mode-btn ${clickMode === 'available' ? 'is-active-go' : ''}`}
            onClick={() => onChangeClickMode('available')}
            title="Marca rápido los días que puedes en verde"
          >
            Puedo
          </button>
          <button
            type="button"
            className={`mode-btn ${clickMode === 'unavailable' ? 'is-active-block' : ''}`}
            onClick={() => onChangeClickMode('unavailable')}
            title="Marca rápido los días que no puedes en rojo"
          >
            No puedo
          </button>
          <button
            type="button"
            className={`mode-btn ${clickMode === 'inspect' ? 'is-active' : ''}`}
            onClick={() => onChangeClickMode('inspect')}
            title="Solo selecciona el día para leer votos sin cambiar tu voto"
          >
            Ver
          </button>
        </div>
      </div>

      <div className="calendar-legend">
        <div className="legend-items">
          <span className="legend-item">
            <span className="legend-swatch legend-swatch-go" aria-hidden="true" />
            Pueden
          </span>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch-block" aria-hidden="true" />
            {junte.red_on_any_unavailable ? 'Alguien no puede' : 'Nadie puede'}
          </span>
          {!junte.red_on_any_unavailable && (
            <span className="legend-item">
              <span className="legend-swatch legend-swatch-warn" aria-hidden="true" />
              Parcial
            </span>
          )}
          {junte.confirmed_date && (
            <span className="legend-item">
              <span className="legend-swatch legend-swatch-confirmed" aria-hidden="true" />
              Fijado
            </span>
          )}
        </div>

        {junte.allow_double_click_reason && !junte.voting_locked && (
          <span className="calendar-hint">Doble clic en un día = anotar motivo</span>
        )}
      </div>

      <div className="calendar-weekdays" aria-hidden="true">
        {WEEKDAY_HEADERS_MON_FIRST.map((day) => (
          <div key={day} className="calendar-weekday">
            {day}
          </div>
        ))}
      </div>

      <div className="calendar-grid" role="grid" aria-label={formatMonthYearEs(viewYear, viewMonth)}>
        {cells.map((cell) => {
          const dayVotes = votesByDate.get(cell.iso) ?? [];
          const summary = computeDaySummary(
            cell.iso,
            junte,
            dayVotes,
            currentUserId,
            totalMembers,
            todayISO,
          );
          const isSelected = selectedDate === cell.iso;
          const isToday = cell.iso === todayISO;
          const firstReason = summary.reasons[0]?.reason ?? '';

          const classes = [
            'cal-cell',
            `state-${summary.visualState}`,
            summary.visualState === 'available' ? `level-${summary.intensityLevel}` : '',
            !cell.inCurrentMonth ? 'is-outside' : '',
            isSelected ? 'is-selected' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const ariaStatus =
            summary.visualState === 'confirmed'
              ? 'Fecha confirmada'
              : summary.visualState === 'disabled'
                ? 'No habilitado'
                : summary.visualState === 'blocked'
                  ? `En rojo: ${summary.unavailableVotes.length} no pueden, ${summary.availableVotes.length} pueden`
                  : summary.visualState === 'conflict'
                    ? `Conflicto parcial: ${summary.availableVotes.length} pueden, ${summary.unavailableVotes.length} no pueden`
                    : summary.visualState === 'available'
                      ? `En verde: ${summary.availableVotes.length} pueden`
                      : summary.visualState === 'noted'
                        ? 'Tiene un aviso del grupo'
                        : 'Sin votos';

          return (
            <button
              key={cell.iso}
              type="button"
              className={classes}
              disabled={!summary.selectable && summary.visualState !== 'confirmed'}
              aria-label={`${formatFullDateEs(cell.iso)}. ${ariaStatus}${firstReason ? `. Motivo: ${firstReason}` : ''}`}
              aria-pressed={isSelected}
              onClick={() => handleCellClick(summary)}
            >
              <div className="cal-cell-top">
                <span className={`cal-day-num ${isToday ? 'is-today' : ''}`}>{cell.dayNumber}</span>
                {summary.myVote && (
                  <span
                    className={`cal-my-dot ${
                      summary.myVote.status === 'available'
                        ? 'is-go'
                        : summary.myVote.status === 'unavailable'
                          ? 'is-block'
                          : 'is-note'
                    }`}
                    title={
                      summary.myVote.status === 'available'
                        ? 'Tu voto: Puedo'
                        : summary.myVote.status === 'unavailable'
                          ? 'Tu voto: No puedo'
                          : 'Tu nota en este día'
                    }
                  />
                )}
              </div>

              <div className="cal-cell-body">
                {summary.visualState === 'confirmed' && (
                  <span className="cal-confirmed-tag">Fijado</span>
                )}

                {(summary.availableVotes.length > 0 ||
                  summary.unavailableVotes.length > 0 ||
                  Boolean(firstReason)) && (
                  <div className="cal-counts">
                    {summary.availableVotes.length > 0 && (
                      <span className="cal-count-go">
                        <Check size={11} strokeWidth={2.5} />
                        {summary.availableVotes.length}
                      </span>
                    )}
                    {summary.unavailableVotes.length > 0 && (
                      <span className="cal-count-block">
                        <X size={11} strokeWidth={2.5} />
                        {summary.unavailableVotes.length}
                      </span>
                    )}
                    {firstReason && (
                      <span className="cal-mobile-note-icon" aria-hidden="true">
                        <MessageSquareText size={10} />
                      </span>
                    )}
                  </div>
                )}

                {firstReason && (
                  <div className="cal-reason-preview" title={firstReason}>
                    <MessageSquareText size={10} style={{ flexShrink: 0 }} />
                    <span>{firstReason}</span>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
