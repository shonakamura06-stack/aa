import { useEffect, useLayoutEffect, useState } from 'react';
import { IconLock } from './Icons';

interface GuidedTourProps {
  open: boolean;
  onClose: () => void;
}

interface TourStep {
  id: string;
  selector: string;
  title: string;
  body: string;
  demo: 'cycle' | 'modes' | 'shortcuts' | 'emoji' | 'bring';
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'calendar',
    selector: '[data-tour="calendar-grid"]',
    title: '1. Marca tus días en el calendario',
    body: 'Toca un día para cambiar tu estado: Verde (Puedo), Amarillo (Tal vez) o Rojo (No puedo). Todo se sincroniza en vivo con tu grupo.',
    demo: 'cycle',
  },
  {
    id: 'modes',
    selector: '[data-tour="mode-bar"]',
    title: '2. Modos de toque y botón “Detalle”',
    body: 'Con “Alternar” cada clic cambia tu voto. Con “Puedo / Tal vez / No” pintas rápido incluso arrastrando. Usa “Detalle” para tocar cualquier día y ver quién votó sin cambiar nada.',
    demo: 'modes',
  },
  {
    id: 'shortcuts',
    selector: '[data-tour="bulk-bar"]',
    title: '3. Atajos rápidos del mes',
    body: '¿Puedes todos los sábados o fines de semana? Marca todo el mes de golpe con un solo toque o límpialo al instante.',
    demo: 'shortcuts',
  },
  {
    id: 'emoji',
    selector: '[data-tour="calendar-grid"]',
    title: '4. Pon emojis y asuntos en cada día',
    body: 'Haz doble clic en un día (o usa “Voto / nota”) para agregar un emoji y motivo — por ejemplo 🎓 Fiesta de graduación — y aparecerá directo en la casilla.',
    demo: 'emoji',
  },
  {
    id: 'bring',
    selector: '[data-tour="bring-canvas"]',
    title: '5. Qué llevar en 2 columnas',
    body: 'Izquierda “Para todos” (cada uno marca lo suyo y se ve quién falta). Derecha “¿Quién trae qué?” (quien pica primero se queda el cupo y puede pasarlo a la Vaquita).',
    demo: 'bring',
  },
];

function PointerIcon({ isTouch }: { isTouch: boolean }) {
  if (isTouch) {
    return (
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        className="tour-pointer-svg"
        aria-hidden="true"
      >
        <path
          d="M11 3.5a1.5 1.5 0 0 1 3 0V10h1.2a1.4 1.4 0 0 1 1.4 1.4v.4h.9a1.4 1.4 0 0 1 1.4 1.4v3.1c0 2.9-2.2 5.2-5.2 5.2h-2.3c-2.1 0-3.8-1-4.9-2.7l-2.3-3.6a1.4 1.4 0 0 1 2.1-1.8L9 15.2V3.5a1.5 1.5 0 0 1 2 0Z"
          fill="#ffffff"
          stroke="#0f172a"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      className="tour-pointer-svg"
      aria-hidden="true"
    >
      <path
        d="M5 3.5L18.5 13.2L12.6 14.3L15.4 20.2L12.9 21.4L10.1 15.5L5.8 19.2V3.5Z"
        fill="#ffffff"
        stroke="#0f172a"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StepMiniDemo({ demo, isTouch }: { demo: TourStep['demo']; isTouch: boolean }) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setTick(0);
    const id = window.setInterval(() => {
      setTick((t) => (t + 1) % 4);
    }, 1150);
    return () => window.clearInterval(id);
  }, [demo]);

  if (demo === 'cycle') {
    const states = [
      { cls: 'is-empty', badge: '', label: 'Sin voto' },
      { cls: 'is-ok', badge: '✓1', label: '✓ Puedo' },
      { cls: 'is-maybe', badge: '~1', label: '~ Tal vez' },
      { cls: 'is-no', badge: '✕1', label: '✕ No puedo' },
    ];
    const current = states[tick];
    return (
      <div className="tour-demo-stage">
        <div className={`tour-demo-day ${current.cls}`}>
          <span className="tour-demo-day-num">18</span>
          <span className="tour-demo-day-badge">{current.badge}</span>
          <span key={tick} className="tour-demo-pointer is-center">
            <span className="tour-ripple" />
            <PointerIcon isTouch={isTouch} />
          </span>
        </div>
        <span className="tour-demo-caption">
          {isTouch ? 'Toque' : 'Clic'} #{tick === 0 ? '4 (limpia)' : tick}:{' '}
          <strong>{current.label}</strong>
        </span>
      </div>
    );
  }

  if (demo === 'modes') {
    const inspectActive = tick >= 2;
    return (
      <div className="tour-demo-stage">
        <div className="tour-demo-modes">
          <span className={`tour-mode-pill ${!inspectActive ? 'is-on' : ''}`}>✓ Puedo</span>
          <span className="tour-mode-pill">~ Tal vez</span>
          <span className="tour-mode-pill">✕ No</span>
          <span className={`tour-mode-pill ${inspectActive ? 'is-on' : ''}`}>
            Detalle
            {inspectActive && (
              <span key={tick} className="tour-demo-pointer is-pill">
                <span className="tour-ripple" />
                <PointerIcon isTouch={isTouch} />
              </span>
            )}
          </span>
        </div>
        <span className="tour-demo-caption">
          {inspectActive
            ? 'Modo Detalle: miras los motivos del día sin tocar tu voto'
            : 'Modo Puedo / No: pintas rápido con un toque o arrastrando'}
        </span>
      </div>
    );
  }

  if (demo === 'shortcuts') {
    const lit = tick >= 1;
    return (
      <div className="tour-demo-stage">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <span className={`tour-mode-pill ${lit ? 'is-on' : ''}`} style={{ position: 'relative' }}>
            ✓ Fines de semana
            {tick === 1 && (
              <span className="tour-demo-pointer is-pill">
                <span className="tour-ripple" />
                <PointerIcon isTouch={isTouch} />
              </span>
            )}
          </span>
          <div style={{ display: 'flex', gap: 5 }}>
            {[12, 13, 19, 20].map((d) => (
              <span
                key={d}
                className={`tour-mini-sq ${lit ? 'is-ok' : ''}`}
              >
                {d}
              </span>
            ))}
          </div>
        </div>
        <span className="tour-demo-caption">
          Todos los sábados y domingos del mes se marcan en 1 toque
        </span>
      </div>
    );
  }

  if (demo === 'emoji') {
    const showEmoji = tick >= 1;
    return (
      <div className="tour-demo-stage">
        <div className={`tour-demo-day is-wide ${showEmoji ? 'is-no' : 'is-empty'}`}>
          <span className="tour-demo-day-num">17</span>
          {showEmoji && (
            <span className="day-event-chip" style={{ maxWidth: '100%' }}>
              <span className="day-event-emoji">🎓</span>
              <span className="day-event-text">Fiesta de graduación</span>
            </span>
          )}
          <span key={tick} className="tour-demo-pointer is-center">
            <span className="tour-ripple" />
            <PointerIcon isTouch={isTouch} />
          </span>
        </div>
        <span className="tour-demo-caption">
          {isTouch ? 'Toca en Detalle → Voto / nota' : 'Doble clic en cualquier día para poner emoji y asunto'}
        </span>
      </div>
    );
  }

  const claimed = tick >= 2;
  return (
    <div className="tour-demo-stage">
      <div className="tour-demo-bring">
        <div className="tour-bring-col">
          <strong>Para todos</strong>
          <span className="tour-bring-row">✓ Toalla (faltan 2)</span>
        </div>
        <div className="tour-bring-col" style={{ position: 'relative' }}>
          <strong>Quién trae qué</strong>
          <span className={`tour-bring-row ${claimed ? 'is-claimed' : ''}`}>
            {claimed ? (
              <span className="icon-inline">
                <IconLock size={11} />
                Soda · Tú
              </span>
            ) : (
              '○ Soda · Libre'
            )}
          </span>
          {claimed && (
            <span className="tour-demo-pointer is-pill">
              <span className="tour-ripple" />
              <PointerIcon isTouch={isTouch} />
            </span>
          )}
        </div>
      </div>
      <span className="tour-demo-caption">
        {claimed ? '¡Tomaste Soda! Nadie más puede pisar tu elección' : 'Cada columna coordina sin confusiones'}
      </span>
    </div>
  );
}

export function GuidedTour({ open, onClose }: GuidedTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouch(mq.matches);
  }, []);

  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open]);

  const step = TOUR_STEPS[stepIndex];

  useLayoutEffect(() => {
    if (!open || !step) return;

    function updatePosition(shouldScroll: boolean) {
      const target = document.querySelector(step.selector) as HTMLElement | null;
      if (!target) {
        setRect(null);
        return;
      }
      if (shouldScroll) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const measure = () => {
        const r = target.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          setRect(r);
        } else {
          setRect(null);
        }
      };
      measure();
      const t1 = window.setTimeout(measure, 320);
      const t2 = window.setTimeout(measure, 650);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    const cleanupTimers = updatePosition(true);
    const onResizeOrScroll = () => {
      const target = document.querySelector(step.selector) as HTMLElement | null;
      if (!target) return;
      const r = target.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setRect(r);
    };
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);

    return () => {
      if (cleanupTimers) cleanupTimers();
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [open, stepIndex, step]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') {
        setStepIndex((i) => (i < TOUR_STEPS.length - 1 ? i + 1 : i));
      }
      if (e.key === 'ArrowLeft') {
        setStepIndex((i) => (i > 0 ? i - 1 : i));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !step) return null;

  const isLast = stepIndex === TOUR_STEPS.length - 1;

  // Smart rectangular bubble placement so it never overlaps the spotlight target
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const bubbleMaxW = Math.min(370, viewportW - 24);
  let bubbleTop = Math.max(16, viewportH / 2 - 150);
  let bubbleLeft = Math.max(12, (viewportW - bubbleMaxW) / 2);

  if (rect) {
    const spaceBelow = viewportH - rect.bottom;
    const spaceAbove = rect.top;
    if (spaceBelow >= 270) {
      bubbleTop = Math.min(viewportH - 280, rect.bottom + 14);
    } else if (spaceAbove >= 270) {
      bubbleTop = Math.max(14, rect.top - 280);
    } else {
      bubbleTop = Math.max(14, viewportH - 290);
    }
    bubbleLeft = Math.max(
      12,
      Math.min(viewportW - bubbleMaxW - 12, rect.left + rect.width / 2 - bubbleMaxW / 2),
    );
  }

  return (
    <div className="tour-overlay" role="dialog" aria-modal="true" aria-label="Guía rápida de Junte">
      {/* Click outside closes */}
      <div className="tour-backdrop-click" onClick={onClose} />

      {/* Glowing spotlight cutout around the live target */}
      {rect && (
        <div
          className="tour-spotlight"
          style={{
            top: Math.max(4, rect.top - 6),
            left: Math.max(4, rect.left - 6),
            width: Math.min(viewportW - 8, rect.width + 12),
            height: Math.min(viewportH - 8, rect.height + 12),
          }}
        />
      )}

      {/* Rectangular game-style tutorial bubble */}
      <div
        className="tour-bubble"
        style={{
          top: bubbleTop,
          left: bubbleLeft,
          width: bubbleMaxW,
        }}
      >
        <div className="tour-bubble-head">
          <span className="badge badge-brand tabular-nums">
            Guía · {stepIndex + 1}/{TOUR_STEPS.length}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
          >
            Saltar ✕
          </button>
        </div>

        <h3 className="tour-bubble-title">{step.title}</h3>
        <p className="tour-bubble-body">{step.body}</p>

        <StepMiniDemo demo={step.demo} isTouch={isTouch} />

        <div className="tour-bubble-footer">
          <div className="tour-dots" aria-hidden="true">
            {TOUR_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`tour-dot ${idx === stepIndex ? 'is-active' : ''}`}
              />
            ))}
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            {stepIndex > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setStepIndex((i) => i - 1)}
              >
                Atrás
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setStepIndex((i) => i + 1);
                }
              }}
            >
              {isLast ? '¡Entendido!' : 'Siguiente →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
