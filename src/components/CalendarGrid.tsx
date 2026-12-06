import { useEffect, useMemo, useRef, useState } from 'react';
import { IconNote } from './Icons';
import {
  buildMonthMatrix,
  formatMonthHeading,
  monthKeyFromISO,
  parseISODate,
  todayISODate,
} from '../lib/calendar';
import type { CalendarClickMode, DaySummary, TimeMode, TimeSlot } from '../types';
import { isGridNavKey, resolveFocusIndex } from '../lib/calendarKeyboard';
import { AnchoredMenu } from './AnchoredMenu';
import { isTourDrivingShortcuts, nextShortcutsMenuState } from '../lib/tourShortcuts';
import { useWeather } from './weather/WeatherContext';
import { WeatherToggle } from './weather/WeatherToggle';
import { WeatherPanel } from './weather/WeatherPanel';
import { describeWmo } from '../lib/weather/wmo';
import { buildWeatherAriaLabel } from '../lib/weather/segments';
import { formatFetchedAt, formatRangeLabel } from '../lib/weather/forecast';

interface CalendarGridProps {
  year: number;
  month: number;
  selectedDate: string | null;
  clickMode: CalendarClickMode;
  timeMode: TimeMode;
  activeSlot: TimeSlot;
  votingLocked: boolean;
  allowDoubleClickReason: boolean;
  requireReasonOnUnavailable: boolean;
  daySummaries: Map<string, DaySummary>;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onJumpToday: () => void;
  onChangeMode: (mode: CalendarClickMode) => void;
  onChangeSlot: (slot: TimeSlot) => void;
  onPrimaryDayAction: (dateISO: string) => void;
  /** Mueve el día activo con el teclado sin votar (solo selecciona). */
  onFocusDay?: (dateISO: string) => void;
  onDoubleClickDay: (dateISO: string) => void;
  onBulkAction: (
    dates: string[],
    status: 'available' | 'maybe' | 'unavailable' | 'clear',
  ) => Promise<void>;
  explainDisabledDay?: (dateISO: string) => string | null;
  onDisabledDayClick?: (reason: string) => void;
  /** Paso activo de la guía: en "shortcuts" se abre el menú real de atajos. */
  tourStepId?: string | null;
}

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const TIME_SLOT_OPTIONS: Array<{ id: TimeSlot; label: string }> = [
  { id: 'morning', label: 'Mañana' },
  { id: 'afternoon', label: 'Tarde' },
  { id: 'night', label: 'Noche' },
];

export function CalendarGrid({
  year,
  month,
  selectedDate,
  clickMode,
  timeMode,
  activeSlot,
  votingLocked,
  allowDoubleClickReason,
  requireReasonOnUnavailable,
  daySummaries,
  onPrevMonth,
  onNextMonth,
  onJumpToday,
  onChangeMode,
  onChangeSlot,
  onPrimaryDayAction,
  onFocusDay,
  onDoubleClickDay,
  onBulkAction,
  explainDisabledDay,
  onDisabledDayClick,
  tourStepId = null,
}: CalendarGridProps) {
  const weatherLayer = useWeather();
  /**
   * Solo cuando la capa está encendida. `snapshot.bundle` sigue en memoria al
   * ocultar (para reutilizarlo y no repetir el aviso), pero mientras está
   * oculto no debe quedar ni un emoji, ni un texto de clima, ni rastro en
   * `title`/`aria-label` de las celdas.
   */
  const weatherBundle = weatherLayer?.snapshot.enabled
    ? (weatherLayer.snapshot.bundle ?? null)
    : null;
  const [today, setToday] = useState(() => todayISODate());
  const [dragDates, setDragDates] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const shortcutsBtnRef = useRef<HTMLButtonElement | null>(null);
  const shortcutsRestoreRef = useRef<boolean | null>(null);
  const shortcutsOpenRef = useRef(shortcutsOpen);
  shortcutsOpenRef.current = shortcutsOpen;
  const tourDrivesShortcuts = isTourDrivingShortcuts(tourStepId);

  // La guía abre el menú para mostrar qué hay dentro y, al salir del paso (o
  // cerrar la guía), lo devuelve a como lo tenía la persona. Nunca ejecuta un
  // atajo: solo abre y cierra.
  useEffect(() => {
    const current = {
      open: shortcutsOpenRef.current,
      restoreTo: shortcutsRestoreRef.current,
    };
    const next = nextShortcutsMenuState(current, tourStepId);
    if (next.open === current.open && next.restoreTo === current.restoreTo) return;
    shortcutsRestoreRef.current = next.restoreTo;
    if (next.open !== current.open) setShortcutsOpen(next.open);
  }, [tourStepId]);

  const dragActiveRef = useRef(false);
  const dragDatesRef = useRef<string[]>([]);
  const suppressNextClickRef = useRef(false);
  const pendingClickRef = useRef<{ timer: number; dateISO: string } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = todayISODate();
      setToday((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (pendingClickRef.current) {
        window.clearTimeout(pendingClickRef.current.timer);
      }
    };
  }, []);

  const cells = useMemo(() => buildMonthMatrix(year, month), [year, month]);
  const activeMonthKey = `${year}-${String(month + 1).padStart(2, '0')}`;

  const canDragPaint =
    !votingLocked &&
    (clickMode === 'available' ||
      clickMode === 'maybe' ||
      (clickMode === 'unavailable' && !requireReasonOnUnavailable));

  useEffect(() => {
    function finishDrag() {
      if (!dragActiveRef.current) return;
      dragActiveRef.current = false;
      const painted = [...dragDatesRef.current];
      dragDatesRef.current = [];
      setDragDates([]);

      if (painted.length >= 2 && (clickMode === 'available' || clickMode === 'maybe' || clickMode === 'unavailable')) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 120);
        void onBulkAction(painted, clickMode);
      }
    }

    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [clickMode, onBulkAction]);

  function handlePointerDown(iso: string, selectable: boolean) {
    if (!canDragPaint || !selectable) return;
    dragActiveRef.current = true;
    dragDatesRef.current = [iso];
    setDragDates([iso]);
  }

  function handlePointerEnter(iso: string, selectable: boolean) {
    if (!dragActiveRef.current || !selectable) return;
    if (!dragDatesRef.current.includes(iso)) {
      const next = [...dragDatesRef.current, iso];
      dragDatesRef.current = next;
      setDragDates(next);
    }
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (!dragActiveRef.current || e.touches.length === 0) return;
    const touch = e.touches[0];
    const el = document.elementFromPoint(touch.clientX, touch.clientY) as HTMLElement | null;
    const btn = el?.closest<HTMLElement>('[data-iso]');
    const iso = btn?.dataset.iso;
    if (iso && daySummaries.get(iso)?.selectable && !dragDatesRef.current.includes(iso)) {
      const next = [...dragDatesRef.current, iso];
      dragDatesRef.current = next;
      setDragDates(next);
    }
  }

  function handleCellClick(dateISO: string) {
    if (suppressNextClickRef.current) return;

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
    }, 190);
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

  async function runShortcut(kind: 'saturdays' | 'weekends' | 'clear') {
    if (votingLocked || bulkBusy) return;
    const monthSelectable = cells.filter(
      (iso) => monthKeyFromISO(iso) === activeMonthKey && daySummaries.get(iso)?.selectable,
    );
    let targets: string[] = [];
    if (kind === 'saturdays') {
      targets = monthSelectable.filter((iso) => parseISODate(iso).getDay() === 6);
    } else if (kind === 'weekends') {
      targets = monthSelectable.filter((iso) => {
        const d = parseISODate(iso).getDay();
        return d === 5 || d === 6 || d === 0;
      });
    } else {
      targets = monthSelectable.filter((iso) => Boolean(daySummaries.get(iso)?.myVote));
    }

    if (targets.length === 0) return;
    setBulkBusy(true);
    try {
      await onBulkAction(targets, kind === 'clear' ? 'clear' : 'available');
    } finally {
      setBulkBusy(false);
    }
  }

  const dragSet = useMemo(() => new Set(dragDates), [dragDates]);

  /**
   * Navegación con teclado: ←/→ un día, ↑/↓ una semana, Inicio/Fin a los
   * extremos y Re Pág/Av Pág para cambiar de mes. Solo se enfocan días
   * utilizables (la lista ya excluye los deshabilitados).
   */
  /** Un día es navegable si está en el mes actual y no está marcado como deshabilitado. */
  function isNavigableCell(node: HTMLElement) {
    if ((node as HTMLButtonElement).disabled) return false;
    return node.getAttribute('aria-disabled') !== 'true';
  }

  function handleGridKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const dayElement = (event.target as HTMLElement).closest<HTMLElement>('.day-cell');
    if (!dayElement) return;

    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'PageUp') onPrevMonth();
      else onNextMonth();
      const grid = event.currentTarget;
      window.setTimeout(() => {
        const firstEnabled = Array.from(
          grid.querySelectorAll<HTMLElement>('.day-cell'),
        ).find(isNavigableCell);
        if (!firstEnabled) return;
        firstEnabled.focus();
        const iso = firstEnabled.dataset.iso;
        if (iso) onFocusDay?.(iso);
      }, 80);
      return;
    }

    if (!isGridNavKey(event.key)) return;

    const dayCells = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('.day-cell'),
    ).filter(isNavigableCell);
    const index = dayCells.indexOf(dayElement);
    const nextIndex = resolveFocusIndex(event.key, index, dayCells.length);

    // Siempre frenamos el evento: si no, el atajo global cambiaría de mes.
    event.stopPropagation();
    if (nextIndex === null) return;
    event.preventDefault();
    const nextCell = dayCells[nextIndex];
    if (!nextCell) return;
    nextCell.focus();
    const iso = nextCell.dataset.iso;
    if (iso) onFocusDay?.(iso);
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

        <div className="mode-bar" role="group" aria-label="Modo de votación" data-tour="mode-bar">
          <button
            type="button"
            className={`mode-btn ${clickMode === 'cycle' ? 'is-active' : ''}`}
            aria-pressed={clickMode === 'cycle'}
            onClick={() => onChangeMode('cycle')}
            title="Cada clic cambia: Puedo → Tal vez → No → Quitar"
          >
            Alternar
          </button>
          <button
            type="button"
            className={`mode-btn ${clickMode === 'available' ? 'is-active' : ''}`}
            aria-pressed={clickMode === 'available'}
            onClick={() => onChangeMode('available')}
            title="Pinta días como Puedo (puedes arrastrar)"
          >
            ✓ Puedo
          </button>
          <button
            type="button"
            className={`mode-btn ${clickMode === 'maybe' ? 'is-active' : ''}`}
            aria-pressed={clickMode === 'maybe'}
            onClick={() => onChangeMode('maybe')}
            title="Pinta días como Tal vez"
          >
            ~ Tal vez
          </button>
          <button
            type="button"
            className={`mode-btn ${clickMode === 'unavailable' ? 'is-active' : ''}`}
            aria-pressed={clickMode === 'unavailable'}
            onClick={() => onChangeMode('unavailable')}
            title="Pinta días como No puedo"
          >
            ✕ No
          </button>
          <button
            type="button"
            data-tour="mode-detail"
            className={`mode-btn ${clickMode === 'inspect' ? 'is-active' : ''}`}
            aria-pressed={clickMode === 'inspect'}
            onClick={() => onChangeMode('inspect')}
            title="Toca cualquier día para ver motivos y votos sin cambiar tu voto"
          >
            Detalle
          </button>
        </div>

        {!votingLocked && (
          <div className="popover-wrap" data-tour="bulk-bar">
            <button
              type="button"
              ref={shortcutsBtnRef}
              className={`btn btn-secondary btn-sm ${shortcutsOpen ? 'is-open' : ''}`}
              disabled={bulkBusy}
              aria-expanded={shortcutsOpen}
              aria-haspopup="menu"
              onClick={() => setShortcutsOpen((v) => !v)}
            >
              Atajos ▾
            </button>
            <AnchoredMenu
              open={shortcutsOpen}
              anchor={shortcutsBtnRef.current}
              onClose={() => setShortcutsOpen(false)}
              label="Atajos del mes"
              dataTour="shortcuts-menu"
              elevated={tourDrivesShortcuts}
              autoFocus={!tourDrivesShortcuts}
              dismissible={!tourDrivesShortcuts}
            >
                <button
              type="button"
              role="menuitem"
              className="popover-item"
              disabled={bulkBusy}
              onClick={() => {
                setShortcutsOpen(false);
                runShortcut('saturdays');
              }}
            >
              ✓ Todos los sábados del mes
            </button>
            <button
              type="button"
              role="menuitem"
              className="popover-item"
              disabled={bulkBusy}
              onClick={() => {
                setShortcutsOpen(false);
                runShortcut('weekends');
              }}
            >
              ✓ Todos los fines de semana
            </button>
            <button
              type="button"
              role="menuitem"
              className="popover-item is-danger"
              disabled={bulkBusy}
              onClick={() => {
                setShortcutsOpen(false);
                runShortcut('clear');
              }}
            >
              Limpiar mis votos del mes
            </button>
          {canDragPaint && (
            <div className="popover-hint">
              Tip: arrastra sobre varios días para pintar rápido.
            </div>
          )}
            </AnchoredMenu>
          </div>
        )}

        <WeatherToggle />
      </div>

      {weatherLayer?.snapshot.panelOpen && <WeatherPanel />}

      {timeMode === 'slots' && (
        <div className="slot-bar" role="tablist" aria-label="Franja horaria">
          <span className="field-hint" style={{ fontWeight: 500 }}>
            Franja:
          </span>
          {TIME_SLOT_OPTIONS.map((slot) => (
            <button
              key={slot.id}
              type="button"
              role="tab"
              aria-selected={activeSlot === slot.id}
              className={`drp-preset-btn ${activeSlot === slot.id ? 'is-slot-active' : ''}`}
              onClick={() => onChangeSlot(slot.id)}
            >
              {slot.label}
            </button>
          ))}
        </div>
      )}

      <div className="calendar-weekdays">
        {WEEKDAY_HEADERS.map((label) => (
          <div key={label} className="calendar-weekday">
            {label}
          </div>
        ))}
      </div>

      <div
        className="calendar-grid"
        data-tour="calendar-grid"
        onKeyDown={handleGridKeyDown}
        style={{ touchAction: canDragPaint ? 'none' : 'auto' }}
        onTouchMove={handleTouchMove}
      >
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
          const maybeCount = summary?.maybeVotes.length ?? 0;
          const unavailCount = summary?.unavailableVotes.length ?? 0;
          const reasons = summary?.reasons ?? [];
          const hasNotes = reasons.length > 0;
          const dayNumber = Number(iso.slice(8, 10));
          const weatherDay = weatherBundle?.days.get(iso) ?? null;
          const weatherWmo = describeWmo(weatherDay?.code ?? null);
          const weatherTitle = buildWeatherAriaLabel(weatherDay);
          const isDragged = dragSet.has(iso) && dragDates.length >= 2;
          const notesTooltip = reasons
            .map((r) => `${r.emoji ? `${r.emoji} ` : ''}${r.reason}`.trim())
            .filter(Boolean)
            .join(' · ');

          const classes = [
            'day-cell',
            isOutside ? 'is-outside' : '',
            isToday ? 'is-today' : '',
            isSelected ? 'is-selected' : '',
            isDragged ? 'is-drag-preview' : '',
            !selectable ? 'is-disabled' : `state-${visualState}`,
            visualState === 'available' && level > 0 ? `level-${level}` : '',
          ]
            .filter(Boolean)
            .join(' ');

          const disabledReason = !selectable ? explainDisabledDay?.(iso) ?? 'Día no disponible para votar' : null;

          return (
            <button
              key={iso}
              type="button"
              data-iso={iso}
              aria-disabled={!selectable || undefined}
              className={classes}
              title={
                [disabledReason, notesTooltip, weatherTitle].filter(Boolean).join(' · ') || undefined
              }
              onPointerDown={() => handlePointerDown(iso, selectable)}
              onPointerEnter={() => handlePointerEnter(iso, selectable)}
              onClick={() => {
                if (!selectable) {
                  if (disabledReason) onDisabledDayClick?.(disabledReason);
                  return;
                }
                handleCellClick(iso);
              }}
              onDoubleClick={() => {
                if (!selectable) return;
                handleCellDoubleClick(iso);
              }}
              aria-label={
                (!selectable
                  ? `Día ${dayNumber} no seleccionable: ${disabledReason}`
                  : `Día ${dayNumber}: ${availCount} disponibles, ${maybeCount} tal vez, ${unavailCount} no pueden`) +
                (weatherTitle ? `. ${weatherTitle}` : '')
              }
            >
              <span className="day-top">
                <span className="day-num">{dayNumber}</span>
                {weatherWmo && (
                  <span className="day-weather-emoji" aria-hidden="true">
                    {weatherWmo.emoji}
                  </span>
                )}
                {myVote && (
                  <span
                    className={`day-my-tag ${
                      myVote.status === 'available'
                        ? 'is-ok'
                        : myVote.status === 'maybe'
                          ? 'is-maybe'
                          : myVote.status === 'unavailable'
                            ? 'is-no'
                            : 'is-note'
                    }`}
                  >
                    {myVote.status === 'available'
                      ? '✓'
                      : myVote.status === 'maybe'
                        ? '~'
                        : myVote.status === 'unavailable'
                          ? '✕'
                          : '•'}
                  </span>
                )}
              </span>

              {hasNotes && selectable && (
                <span className="day-events-wrap">
                  {reasons.length === 1 ? (
                    <span className="day-event-chip">
                      {reasons[0].emoji && (
                        <span className="day-event-emoji">{reasons[0].emoji}</span>
                      )}
                      {reasons[0].reason && (
                        <span className="day-event-text">{reasons[0].reason}</span>
                      )}
                    </span>
                  ) : (
                    <span className="day-emoji-row">
                      {reasons.slice(0, 4).map((r, idx) => (
                        <span key={`${r.userId}-${idx}`} className="day-emoji-pill">
                          {r.emoji || <IconNote size={11} />}
                        </span>
                      ))}
                      {reasons.length > 4 && (
                        <span className="day-emoji-more">+{reasons.length - 4}</span>
                      )}
                    </span>
                  )}
                </span>
              )}

              <span className="day-bottom">
                <span className="day-counts">
                  {availCount > 0 && <span className="day-count-ok">✓{availCount}</span>}
                  {maybeCount > 0 && <span className="day-count-maybe">~{maybeCount}</span>}
                  {unavailCount > 0 && <span className="day-count-no">✕{unavailCount}</span>}
                </span>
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
            <span className="legend-swatch conflict" />
            Tal vez / Mixto
          </span>
          <span className="legend-item">
            <span className="legend-swatch no" />
            Bloqueado
          </span>
          <span className="legend-item">
            <span className="legend-swatch confirmed" />
            Confirmado
          </span>
        </div>
        {weatherBundle ? (
          <span className="calendar-weather-credit">
            Clima · {weatherBundle.place.name} · {formatRangeLabel(weatherBundle.range)} ·
            consultado {formatFetchedAt(weatherBundle.fetchedAtIso)}
            {weatherLayer && (
              <>
                {' · '}
                <button
                  type="button"
                  className="link-button"
                  onClick={weatherLayer.actions.openPanel}
                >
                  cambiar ciudad
                </button>
              </>
            )}
          </span>
        ) : (
          <span>{votingLocked ? 'Votación cerrada' : 'Doble clic para nota'}</span>
        )}
      </div>
    </section>
  );
}
