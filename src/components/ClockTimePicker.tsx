import { useEffect, useMemo, useRef, useState } from 'react';
import { IconClock } from './Icons';

interface ClockTimePickerProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  datePreview?: string;
  id?: string;
}

type ClockPhase = 'hours' | 'minutes';
type ClockFormat = '24h' | '12h';

function parseTimeString(raw: string): { hour24: number; minute: number } {
  const m = raw.match(/(\d{1,2})\s*:\s*(\d{2})\s*(am|pm)?/i);
  if (!m) return { hour24: 20, minute: 0 };
  let h = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  const meridiem = m[3]?.toLowerCase();
  if (meridiem === 'pm' && h < 12) h += 12;
  if (meridiem === 'am' && h === 12) h = 0;
  return { hour24: h, minute: min };
}

function formatTimeOutput(hour24: number, minute: number, fmt: ClockFormat): string {
  const mm = String(minute).padStart(2, '0');
  if (fmt === '24h') {
    return `${String(hour24).padStart(2, '0')}:${mm}`;
  }
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(h12).padStart(2, '0')}:${mm} ${period}`;
}

export function ClockTimePicker({
  value,
  onChange,
  placeholder = 'Ej. 20:00',
  datePreview,
  id,
}: ClockTimePickerProps) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<ClockPhase>('hours');
  const [format, setFormat] = useState<ClockFormat>(() =>
    /am|pm/i.test(value) ? '12h' : '24h',
  );
  const initial = useMemo(() => parseTimeString(value), [value]);
  const [hour24, setHour24] = useState(initial.hour24);
  const [minute, setMinute] = useState(initial.minute);

  const dialRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    const parsed = parseTimeString(value);
    setHour24(parsed.hour24);
    setMinute(parsed.minute);
    setPhase('hours');
  }, [open, value]);

  const isPM = hour24 >= 12;
  const displayHour =
    format === '24h'
      ? String(hour24).padStart(2, '0')
      : String(hour24 % 12 === 0 ? 12 : hour24 % 12).padStart(2, '0');
  const displayMin = String(minute).padStart(2, '0');

  function setPeriod(nextPM: boolean) {
    setHour24((h) => {
      if (nextPM && h < 12) return h + 12;
      if (!nextPM && h >= 12) return h - 12;
      return h;
    });
  }

  function computeFromPointer(clientX: number, clientY: number, isFinal: boolean) {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const radius = rect.width / 2;

    // Angle 0 at 12 o'clock, clockwise [0, 360)
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (angle < 0) angle += 360;

    if (phase === 'hours') {
      const step = Math.round(angle / 30) % 12; // 0..11 (0 = 12 o'clock)
      if (format === '24h') {
        const inner = dist < radius * 0.64;
        if (inner) {
          // inner ring: 00 at top, 13..23
          const h = step === 0 ? 0 : step + 12;
          setHour24(h);
        } else {
          // outer ring: 12 at top, 1..11
          const h = step === 0 ? 12 : step;
          setHour24(h);
        }
      } else {
        const h12 = step === 0 ? 12 : step;
        const h24 = isPM ? (h12 === 12 ? 12 : h12 + 12) : h12 === 12 ? 0 : h12;
        setHour24(h24);
      }
      if (isFinal) {
        setPhase('minutes');
      }
    } else {
      const m = Math.round(angle / 6) % 60;
      setMinute(m);
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    computeFromPointer(e.clientX, e.clientY, false);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    computeFromPointer(e.clientX, e.clientY, false);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    computeFromPointer(e.clientX, e.clientY, true);
  }

  // Hand angle & length
  const handAngle =
    phase === 'hours' ? (hour24 % 12) * 30 : minute * 6;
  const isInner24Hour =
    phase === 'hours' && format === '24h' && (hour24 === 0 || hour24 >= 13);
  const handLengthPct = isInner24Hour ? 28 : 40;

  const outerHours = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const innerHours = [0, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
  const minuteMarks = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  function posStyle(index12: number, radiusPct: number) {
    const rad = ((index12 * 30 - 90) * Math.PI) / 180;
    const x = 50 + Math.cos(rad) * radiusPct;
    const y = 50 + Math.sin(rad) * radiusPct;
    return { left: `${x}%`, top: `${y}%` };
  }

  return (
    <div className="clock-input-wrap">
      <input
        id={id}
        className="input"
        type="text"
        maxLength={60}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      <button
        type="button"
        className="btn btn-secondary btn-sm clock-trigger-btn"
        onClick={() => setOpen(true)}
        title="Elegir hora con reloj"
        aria-label="Abrir selector de reloj"
      >
        <span className="icon-inline">
          <IconClock size={14} />
          Reloj
        </span>
      </button>

      {open && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 90 }}
          role="dialog"
          aria-modal="true"
          aria-label="Selector de hora"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="clock-modal">
            <div className="clock-modal-header">
              {datePreview && <div className="clock-modal-date">{datePreview}</div>}
              <div className="clock-digital-row">
                <div className="clock-digital-time tabular-nums">
                  <button
                    type="button"
                    className={`clock-seg-btn ${phase === 'hours' ? 'is-active' : ''}`}
                    onClick={() => setPhase('hours')}
                  >
                    {displayHour}
                  </button>
                  <span className="clock-colon">:</span>
                  <button
                    type="button"
                    className={`clock-seg-btn ${phase === 'minutes' ? 'is-active' : ''}`}
                    onClick={() => setPhase('minutes')}
                  >
                    {displayMin}
                  </button>
                </div>

                <div className="clock-mode-controls">
                  {format === '12h' && (
                    <div className="clock-ampm-stack">
                      <button
                        type="button"
                        className={`clock-ampm-btn ${!isPM ? 'is-active' : ''}`}
                        onClick={() => setPeriod(false)}
                      >
                        AM
                      </button>
                      <button
                        type="button"
                        className={`clock-ampm-btn ${isPM ? 'is-active' : ''}`}
                        onClick={() => setPeriod(true)}
                      >
                        PM
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    className="clock-fmt-toggle"
                    onClick={() => setFormat((f) => (f === '24h' ? '12h' : '24h'))}
                    title="Cambiar entre formato 24 horas y AM/PM"
                  >
                    {format === '24h' ? '24h' : '12h'}
                  </button>
                </div>
              </div>
              <div className="clock-phase-hint">
                {phase === 'hours' ? 'Toca o arrastra para elegir la hora' : 'Ahora elige los minutos'}
              </div>
            </div>

            <div className="clock-dial-wrap">
              <div
                ref={dialRef}
                className="clock-dial"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => {
                  draggingRef.current = false;
                }}
              >
                <div className="clock-center-dot" />
                <div
                  className="clock-hand"
                  style={{
                    height: `${handLengthPct}%`,
                    transform: `translate(-50%, -100%) rotate(${handAngle}deg)`,
                  }}
                >
                  <div className="clock-hand-thumb" />
                </div>

                {phase === 'hours' ? (
                  <>
                    {outerHours.map((h, idx) => {
                      const active =
                        format === '24h'
                          ? hour24 === h
                          : (hour24 % 12 === 0 ? 12 : hour24 % 12) === h;
                      return (
                        <span
                          key={`o-${h}`}
                          className={`clock-num ${active ? 'is-selected' : ''}`}
                          style={posStyle(idx, 40)}
                        >
                          {h}
                        </span>
                      );
                    })}
                    {format === '24h' &&
                      innerHours.map((h, idx) => {
                        const active = hour24 === h;
                        return (
                          <span
                            key={`i-${h}`}
                            className={`clock-num clock-num-inner ${active ? 'is-selected' : ''}`}
                            style={posStyle(idx, 27)}
                          >
                            {String(h).padStart(2, '0')}
                          </span>
                        );
                      })}
                  </>
                ) : (
                  minuteMarks.map((m, idx) => {
                    const active = minute === m;
                    return (
                      <span
                        key={`m-${m}`}
                        className={`clock-num ${active ? 'is-selected' : ''}`}
                        style={posStyle(idx, 40)}
                      >
                        {String(m).padStart(2, '0')}
                      </span>
                    );
                  })
                )}
              </div>
            </div>

            <div className="clock-modal-footer">
              {value && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                >
                  Quitar
                </button>
              )}
              <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    onChange(formatTimeOutput(hour24, minute, format));
                    setOpen(false);
                  }}
                >
                  Ok
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
