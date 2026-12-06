import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { IconLock } from './Icons';
import { HINT_CYCLE_MS, hintStageAt } from '../lib/tourHint';
import { unionRects } from '../lib/tourTarget';

interface TourStep {
  id: string;
  /** Elemento que se señala con el puntero y con el foco. */
  selector: string;
  /** Elementos que también hay que iluminar (p. ej. el menú que se abre). */
  alsoSelectors?: string[];
  title: string;
  body: string;
  /** Mini-demostración dentro de la tarjeta; `none` si ya se ve en la app. */
  demo: 'cycle' | 'modes' | 'emoji' | 'bring' | 'none';
}

interface GuidedTourProps {
  open: boolean;
  onClose: () => void;
  /** Avisa qué paso está activo (o `null` al cerrar) para coordinar la app. */
  onStepChange?: (stepId: string | null) => void;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'calendar',
    selector: '[data-tour="calendar-grid"]',
    title: 'Marca tus días en el calendario',
    body: 'Toca un día para cambiar tu estado: Verde (Puedo), Amarillo (Tal vez) o Rojo (No puedo). Todo se sincroniza en vivo con tu grupo.',
    demo: 'cycle',
  },
  {
    id: 'modes',
    selector: '[data-tour="mode-bar"]',
    title: 'Modos de toque y botón “Detalle”',
    body: 'Con “Alternar” cada clic cambia tu voto. Con “Puedo / Tal vez / No” pintas rápido incluso arrastrando. “Detalle” abre el día sin cambiar nada.',
    demo: 'modes',
  },
  {
    id: 'shortcuts',
    selector: '[data-tour="bulk-bar"]',
    alsoSelectors: ['[data-tour="shortcuts-menu"]'],
    title: 'Atajos del mes, en el calendario',
    body: 'Este es el botón “Atajos ▾”, aquí arriba del calendario. Lo abrimos para mostrarte lo que hay dentro: “Todos los sábados del mes”, “Todos los fines de semana” y “Limpiar mis votos del mes”. Solo cambian tus votos cuando los tocas tú; ahora están abiertos de muestra.',
    demo: 'none',
  },
  {
    id: 'emoji',
    selector: '[data-tour="calendar-grid"]',
    title: 'Emojis y asuntos en cada día',
    body: 'Doble clic en un día (o “Voto / nota”) para agregar un emoji y un motivo — por ejemplo 🎓 Fiesta de graduación — y aparece en la casilla.',
    demo: 'emoji',
  },
  {
    id: 'bring',
    selector: '[data-tour="bring-tab"]',
    title: 'Qué llevar: para todos y repartido',
    body: 'En “Llevar” organizas qué trae cada uno: izquierda “Para todos”, derecha “¿Quién trae qué?” con cupo y pase a la Vaquita.',
    demo: 'bring',
  },
];

interface Layout {
  top: number;
  left: number;
  width: number;
  maxHeight?: number;
  placement: 'side' | 'top' | 'bottom' | 'float';
}

function PointerIcon({ isTouch }: { isTouch: boolean }) {
  if (isTouch) {
    return (
      <svg
        width="32"
        height="32"
        viewBox="0 0 24 24"
        fill="none"
        className="tour-pointer-svg"
        aria-hidden="true"
      >
        <path
          d="M11 3.5a1.5 1.5 0 0 1 3 0V10h1.2a1.4 1.4 0 0 1 1.4 1.4v.4h.9a1.4 1.4 0 0 1 1.4 1.4v3.1c0 2.9-2.2 5.2-5.2 5.2h-2.3c-2.1 0-3.8-1-4.9-2.7l-2.3-3.6a1.4 1.4 0 0 1 2.1-1.8L9 15.2V3.5a1.5 1.5 0 0 1 2 0Z"
          fill="#fbf8f2"
          stroke="#1a1815"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 24 24"
      fill="none"
      className="tour-pointer-svg"
      aria-hidden="true"
    >
      <path
        d="M5 3.5L18.5 13.2L12.6 14.3L15.4 20.2L12.9 21.4L10.1 15.5L5.8 19.2V3.5Z"
        fill="#fbf8f2"
        stroke="#1a1815"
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
    }, 1400);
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
          {isTouch
            ? 'Toca en Detalle → Voto / nota'
            : 'Doble clic en cualquier día para poner emoji y asunto'}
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
        {claimed
          ? '¡Tomaste Soda! Nadie más puede pisar tu elección'
          : 'Cada columna coordina sin confusiones'}
      </span>
    </div>
  );
}

export function GuidedTour({ open, onClose, onStepChange }: GuidedTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [hintElapsed, setHintElapsed] = useState(0);
  const bubbleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouch(mq.matches);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduceMotion(mq.matches);
    const onChange = () => setReduceMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open]);

  // La app necesita saber qué paso está activo (el 3 abre el menú de atajos).
  useEffect(() => {
    onStepChange?.(open ? (TOUR_STEPS[stepIndex]?.id ?? null) : null);
  }, [open, stepIndex, onStepChange]);

  useEffect(() => {
    return () => onStepChange?.(null);
  }, [onStepChange]);

  const step = TOUR_STEPS[stepIndex];

  // Clave estable del objetivo: evita reiniciar el puntero en cada re-render.
  const rectKey = rect
    ? `${Math.round(rect.top)}:${Math.round(rect.left)}:${Math.round(rect.width)}:${Math.round(rect.height)}`
    : 'none';

  /**
   * El puntero se mueve con una etapa controlada por JS (ver lib/tourHint):
   * llega, hace clic y vuelve a empezar. Así el movimiento existe incluso si
   * el navegador bloquea animaciones CSS.
   */
  useEffect(() => {
    if (!open || !rect) {
      setHintElapsed(0);
      return;
    }
    const started = performance.now();
    setHintElapsed(0);
    const id = window.setInterval(() => {
      setHintElapsed((performance.now() - started) % HINT_CYCLE_MS);
    }, 110);
    return () => window.clearInterval(id);
  }, [open, rectKey, stepIndex]);

  const hintStage = hintStageAt(hintElapsed, reduceMotion);

  // Solo con ?tourdebug=1, para poder verificar el ciclo desde la consola sin
  // ensuciar la consola de quien usa la app normalmente.
  const debugRef = useRef(false);
  if (typeof window !== 'undefined') {
    debugRef.current = new URLSearchParams(window.location.search).has('tourdebug');
  }
  useEffect(() => {
    if (!debugRef.current) return;
    console.info(`[guía] paso ${stepIndex + 1} ${step?.id ?? ''} · puntero: ${hintStage}`);
  }, [hintStage, stepIndex, step?.id]);

  // Mide el elemento real que se está explicando.
  useLayoutEffect(() => {
    if (!open || !step) return;

    function pickTarget(): HTMLElement | null {
      const nodes = Array.from(document.querySelectorAll(step.selector)) as HTMLElement[];
      for (const node of nodes) {
        const r = node.getBoundingClientRect();
        if (r.width > 24 && r.height > 12) return node;
      }
      return nodes[0] ?? null;
    }

    function measure() {
      const target = pickTarget();
      if (!target) {
        setRect(null);
        setAnchorRect(null);
        return;
      }
      const r = target.getBoundingClientRect();
      const usable = r.width > 24 && r.height > 12 && r.bottom > 0 && r.top < window.innerHeight;
      setAnchorRect(usable ? r : null);

      // El resaltado cubre el botón y, cuando el paso abre un menú, también el
      // menú: así lo que se explica no queda a oscuras ni tapado.
      const parts: Array<DOMRect | null> = [usable ? r : null];
      for (const selector of step.alsoSelectors ?? []) {
        const extra = document.querySelector<HTMLElement>(selector);
        if (extra) {
          const er = extra.getBoundingClientRect();
          if (er.width > 8 && er.height > 8) parts.push(er);
        }
      }
      const merged = unionRects(parts);
      setRect(
        merged
          ? ({
              top: merged.top,
              left: merged.left,
              right: merged.right,
              bottom: merged.bottom,
              width: merged.width,
              height: merged.height,
              x: merged.left,
              y: merged.top,
              toJSON: () => merged,
            } as DOMRect)
          : null,
      );
    }

    measure();
    const t1 = window.setTimeout(measure, 140);
    // El menú del paso 3 se abre con animación: se vuelve a medir al terminar.
    const t2 = window.setTimeout(measure, 340);

    // El menú se dibuja en un portal y puede abrirse o cerrarse solo: si el DOM
    // cambia mientras la guía está abierta, se vuelve a medir.
    let pending = 0;
    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            window.clearTimeout(pending);
            pending = window.setTimeout(measure, 120);
          })
        : null;
    observer?.observe(document.body, { childList: true, subtree: true });

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(pending);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, stepIndex, step]);

  // Coloca la tarjeta en el espacio libre: nunca encima de lo que explica.
  useLayoutEffect(() => {
    if (!open) return;

    const compute = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const narrow = vw < 900;
      const cardW = Math.min(340, vw - 20);
      const cardH = Math.min(bubbleRef.current?.offsetHeight ?? 300, vh * 0.52);
      const margin = 12;

      if (!rect) {
        setLayout({
          top: vh - cardH - margin,
          left: narrow ? margin : margin,
          width: cardW,
          placement: 'float',
        });
        return;
      }

      if (narrow) {
        const freeBelow = vh - rect.bottom - margin * 2;
        const freeAbove = rect.top - margin * 2;
        if (freeBelow >= cardH) {
          setLayout({ top: vh - cardH - margin, left: margin, width: cardW, placement: 'bottom' });
        } else if (freeAbove >= cardH) {
          setLayout({ top: margin, left: margin, width: cardW, placement: 'top' });
        } else if (freeBelow >= freeAbove) {
          // No entra entera: se ancla abajo con la altura que sí hay, y hace scroll.
          const height = Math.max(158, freeBelow);
          setLayout({
            top: vh - height - margin,
            left: margin,
            width: cardW,
            maxHeight: height,
            placement: 'bottom',
          });
        } else {
          const height = Math.max(158, freeAbove);
          setLayout({ top: margin, left: margin, width: cardW, maxHeight: height, placement: 'top' });
        }
        return;
      }

      // Barras anchas (fila de modos, atajos): la tarjeta va debajo o encima de
      // la barra, nunca al costado, para no tapar las filas del calendario.
      if (rect.width > vw * 0.55) {
        const below = vh - rect.bottom - margin * 2;
        const above = rect.top - margin * 2;
        if (below >= cardH) {
          setLayout({ top: rect.bottom + margin, left: margin * 2, width: cardW, placement: 'bottom' });
          return;
        }
        if (above >= cardH) {
          setLayout({ top: Math.max(margin, rect.top - cardH - margin), left: margin * 2, width: cardW, placement: 'top' });
          return;
        }
        const height = Math.max(158, Math.max(below, above));
        setLayout(
          below >= above
            ? { top: vh - height - margin, left: margin * 2, width: cardW, maxHeight: height, placement: 'bottom' }
            : { top: margin, left: margin * 2, width: cardW, maxHeight: height, placement: 'top' },
        );
        return;
      }

      const spaceRight = vw - rect.right - margin * 2;
      const spaceLeft = rect.left - margin * 2;
      if (spaceRight >= cardW) {
        setLayout({
          top: Math.min(Math.max(margin, rect.top), vh - cardH - margin),
          left: rect.right + margin * 2,
          width: cardW,
          placement: 'side',
        });
      } else if (spaceLeft >= cardW) {
        setLayout({
          top: Math.min(Math.max(margin, rect.top), vh - cardH - margin),
          left: rect.left - cardW - margin * 2,
          width: cardW,
          placement: 'side',
        });
      } else {
        setLayout({
          top: vh - cardH - margin * 2,
          left: margin * 2,
          width: cardW,
          placement: 'bottom',
        });
      }
    };

    compute();
    const t = window.setTimeout(compute, 60);
    window.addEventListener('resize', compute);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', compute);
    };
  }, [open, rect, stepIndex]);

  // Lleva el elemento explicado a una zona cómoda de la pantalla.
  useEffect(() => {
    if (!open || !step) return;
    const target =
      (Array.from(document.querySelectorAll(step.selector)) as HTMLElement[]).find((node) => {
        const r = node.getBoundingClientRect();
        return r.width > 24 && r.height > 12;
      }) ?? null;
    if (!target) return;
    const r = target.getBoundingClientRect();
    const vh = window.innerHeight;
    const comfortable = r.top > vh * 0.12 && r.bottom < vh * 0.68;
    if (!comfortable) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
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
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  // Dónde late el cursor animado: centro si el bloque es grande, esquina si es un botón.
  const hintSource = anchorRect ?? rect;
  const hint = hintSource
    ? hintSource.width > 200
      ? { left: hintSource.left + hintSource.width / 2 - 14, top: hintSource.top + hintSource.height / 2 - 16 }
      : { left: hintSource.left + hintSource.width / 2 - 14, top: hintSource.bottom - 26 }
    : null;

  return (
    <div className="tour-overlay" role="dialog" aria-modal="false" aria-label="Guía rápida de Fechaya">
      <div className="tour-backdrop-click" onClick={onClose} />

      {rect && (
        <div
          className={`tour-spotlight ${hintStage === 'press' ? 'is-press' : ''}`}
          style={{
            top: Math.max(2, rect.top - 5),
            left: Math.max(2, rect.left - 5),
            width: Math.min(vw - 4, rect.width + 10),
            height: Math.min(vh - 4, rect.height + 10),
          }}
        />
      )}

      {hint && (
        <span
          className={`tour-hint is-${hintStage}`}
          data-tour-hint={step.id}
          data-stage={hintStage}
          style={{ left: hint.left, top: hint.top }}
          aria-hidden="true"
        >
          <span className="tour-hint-ripple" />
          <span className="tour-hint-press">
            <PointerIcon isTouch={isTouch} />
          </span>
        </span>
      )}

      <div
        key={stepIndex}
        ref={bubbleRef}
        className={`tour-bubble is-${layout?.placement ?? 'float'}`}
        style={
          layout
            ? {
                top: layout.top,
                left: layout.left,
                width: layout.width,
                maxHeight: layout.maxHeight,
              }
            : { visibility: 'hidden' }
        }
      >
        <div className="tour-bubble-head">
          <span className="tour-step-badge">
            Paso {stepIndex + 1} de {TOUR_STEPS.length}
          </span>
          <button type="button" className="tour-skip" onClick={onClose}>
            Saltar ✕
          </button>
        </div>

        <h3 className="tour-bubble-title">{step.title}</h3>
        <p className="tour-bubble-body">{step.body}</p>

        {step.demo !== 'none' && <StepMiniDemo demo={step.demo} isTouch={isTouch} />}

        <div className="tour-bubble-footer">
          <div className="tour-dots" aria-hidden="true">
            {TOUR_STEPS.map((s, idx) => (
              <span key={s.id} className={`tour-dot ${idx === stepIndex ? 'is-active' : ''}`} />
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
