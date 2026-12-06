import { useEffect, useRef } from 'react';
import { IS_TURNSTILE_ENABLED, TURNSTILE_SITE_KEY } from '../lib/features';

interface TurnstileApi {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loaderPromise: Promise<void> | null = null;

/** Carga el script de Turnstile una sola vez y sólo si hay site key configurada. */
function loadTurnstile(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (!loaderPromise) {
    loaderPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('TURNSTILE_LOAD_FAILED'));
      document.head.appendChild(script);
    });
  }
  return loaderPromise;
}

interface TurnstileWidgetProps {
  /** Recibe el token cuando la persona resuelve el reto, o null si expira/falla. */
  onToken: (token: string | null) => void;
}

/**
 * Widget de Cloudflare Turnstile.
 *
 * - Sin `VITE_TURNSTILE_SITE_KEY` no renderiza nada (la app sigue funcionando).
 * - El script se carga sólo cuando el formulario se muestra, no en la portada.
 */
export function TurnstileWidget({ onToken }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    if (!IS_TURNSTILE_ENABLED) return;
    let cancelled = false;

    loadTurnstile()
      .then(() => {
        const container = containerRef.current;
        if (cancelled || !container || !window.turnstile) return;
        if (widgetIdRef.current) return;
        widgetIdRef.current = window.turnstile.render(container, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'auto',
          language: 'es',
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => onTokenRef.current(null),
        });
      })
      .catch(() => {
        // Si Cloudflare no carga (bloqueo de red, extensión, etc.) degradamos:
        // no bloqueamos el formulario; Supabase decidirá si exige captcha.
        onTokenRef.current(null);
      });

    return () => {
      cancelled = true;
      const api = window.turnstile;
      if (api && widgetIdRef.current) {
        try {
          api.remove(widgetIdRef.current);
        } catch {
          /* noop */
        }
      }
      widgetIdRef.current = null;
    };
  }, []);

  if (!IS_TURNSTILE_ENABLED) return null;

  return <div className="turnstile-slot" ref={containerRef} aria-label="Verificación anti-bots" />;
}
