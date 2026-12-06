import { useEffect, useState } from 'react';
import { fetchPublicJunteCount } from '../lib/api';

/**
 * Contador público: cuántos juntes se crearon en Fechaya.
 * Es el único dato agregado que se muestra; no expone nada de los juntes.
 * Si el número aún no llegó (o la función SQL no existe), no renderiza nada:
 * así nunca aparece un "0" falso ni un salto de maquetación.
 */
export function JunteCounter() {
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetchPublicJunteCount().then((value) => {
      if (alive) setTotal(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (total === null || total < 1) return null;

  const label = total === 1 ? '1 junte creado' : `${total.toLocaleString('es-BO')} juntes creados`;
  return <span className="footer-stat">{label} en Fechaya</span>;
}
