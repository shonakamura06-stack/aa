import { useEffect, useState } from 'react';

/**
 * Contador público: cuántos juntes se crearon en Fechaya.
 *
 * Es el único dato agregado que se muestra; no expone nada de los juntes.
 * Se pide directamente al endpoint REST de Supabase con `fetch` (sin cargar
 * `@supabase/supabase-js`) para que la portada siga liviana.
 * Si el número no llega, no renderiza nada: nunca un "0" falso ni un salto.
 */
const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const SUPABASE_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export function JunteCounter() {
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    if (!SUPABASE_URL || !SUPABASE_KEY) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    fetch(`${SUPABASE_URL}/rest/v1/rpc/public_junte_count`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((value) => {
        const parsed = typeof value === 'number' ? value : Number(value);
        if (Number.isFinite(parsed) && parsed > 0) setTotal(parsed);
      })
      .catch(() => {
        /* silencio: el contador es opcional */
      })
      .finally(() => clearTimeout(timer));

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  if (total === null || total < 1) return null;

  const label = total === 1 ? '1 junte creado' : `${total.toLocaleString('es-BO')} juntes creados`;
  return <span className="footer-stat">{label} en Fechaya</span>;
}
