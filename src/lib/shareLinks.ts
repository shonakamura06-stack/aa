/**
 * Enlaces de compartir.
 *
 * Importante (y es la duda que llegó del usuario): **la app nunca envía nada**.
 * Abrir WhatsApp deja el mensaje escrito y el chat *sin elegir*: la persona
 * elige a quién y toca enviar. Copiar solo deja el texto en el portapapeles.
 */

/** URL de WhatsApp con el mensaje ya escrito (sin destinatario). */
export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Abre un enlace externo desde un gesto del usuario.
 *
 * Se usa un `<a target="_blank">` clicado por código en vez de `window.open`:
 * en móvil los bloqueadores tratan igual de mal a los dos, pero el ancla no se
 * pierde cuando el navegador devuelve `null` y mantiene `noopener`.
 */
export function openExternalLink(url: string, target = '_blank'): void {
  if (typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = url;
  link.target = target;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}
