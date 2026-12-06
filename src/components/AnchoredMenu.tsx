import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { resolveMenuPlacement } from '../lib/menuPlacement';

interface AnchoredMenuProps {
  open: boolean;
  /** Botón que abre el menú (se usa para medir y para devolver el foco). */
  anchor: HTMLElement | null;
  onClose: () => void;
  label?: string;
  className?: string;
  /** Por encima del velo de la guía (que vive en z-index 120). */
  elevated?: boolean;
  /** Foco automático en la primera opción (se apaga cuando lo abre la guía). */
  autoFocus?: boolean;
  /** Cerrar con clic fuera o Tab (la guía se encarga cuando lo abre ella). */
  dismissible?: boolean;
  /** Marca el nodo para que la guía lo pueda medir. */
  dataTour?: string;
  children: ReactNode;
}

/**
 * Menú flotante de los botones "▾" (Más, Atajos).
 *
 * - Se dibuja en un portal sobre `document.body`: ningún contenedor con
 *   `overflow` o `transform` lo puede recortar.
 * - Su posición sale de `resolveMenuPlacement`, que siempre lo deja dentro del
 *   viewport (móvil incluido).
 * - Cierra con Escape, con clic/toque fuera y al hacer Tab; Escape devuelve el
 *   foco al botón. Las flechas recorren las opciones.
 */
export function AnchoredMenu({
  open,
  anchor,
  onClose,
  label,
  className = '',
  elevated = false,
  autoFocus = true,
  dismissible = true,
  dataTour,
  children,
}: AnchoredMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [style, setStyle] = useState<CSSProperties | null>(null);

  const reposition = useCallback(() => {
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const measured = menuRef.current?.offsetHeight ?? 0;
    const placement = resolveMenuPlacement({
      trigger: {
        top: rect.top,
        left: rect.left,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      estimatedHeight: measured > 0 ? measured : 240,
    });
    setStyle({
      position: 'fixed',
      top: placement.top,
      left: placement.left,
      width: placement.width,
      maxHeight: Math.max(placement.maxHeight, 120),
      visibility: 'visible',
    });
  }, [anchor]);

  // Primero se pinta oculto para medir, y en el cuadro siguiente se coloca.
  useLayoutEffect(() => {
    if (!open) {
      setStyle(null);
      return;
    }
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      reposition();
      inner = window.requestAnimationFrame(reposition);
    });
    return () => {
      window.cancelAnimationFrame(outer);
      if (inner) window.cancelAnimationFrame(inner);
    };
  }, [open, reposition]);

  useEffect(() => {
    if (!open) return;
    const onViewportChange = () => reposition();
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, reposition]);

  useEffect(() => {
    if (!open) return;

    const items = () =>
      Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [],
      );

    // El teclado entra directo en el menú; el ratón no pierde el hilo porque el
    // foco se ve dentro de la lista y Escape lo devuelve al botón. Cuando lo
    // abre la guía, el foco se queda donde está y la guía manda.
    const focusTimer = autoFocus ? window.setTimeout(() => items()[0]?.focus(), 0) : 0;

    const onPointerDown = (event: PointerEvent) => {
      if (!dismissible) return;
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (anchor?.contains(target)) return; // el botón se encarga de su propio toggle
      onClose();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (!dismissible) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        anchor?.focus();
        return;
      }
      if (event.key === 'Tab') {
        onClose();
        return;
      }
      const list = items();
      if (list.length === 0) return;
      const current = list.indexOf(document.activeElement as HTMLElement);
      const move = (index: number) => {
        event.preventDefault();
        list[(index + list.length) % list.length]?.focus();
      };
      if (event.key === 'ArrowDown') move(current + 1);
      else if (event.key === 'ArrowUp') move(current - 1);
      else if (event.key === 'Home') move(0);
      else if (event.key === 'End') move(list.length - 1);
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, anchor, onClose, autoFocus, dismissible]);

  if (!open) return null;
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      className={`popover-menu is-anchored ${elevated ? 'is-elevated' : ''} ${className}`.trim()}
      role="menu"
      aria-label={label}
      data-tour={dataTour}
      style={style ?? { position: 'fixed', top: 0, left: 0, visibility: 'hidden' }}
    >
      {children}
    </div>,
    document.body,
  );
}
