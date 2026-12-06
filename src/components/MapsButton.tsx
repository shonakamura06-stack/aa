interface MapsButtonProps {
  /** Texto del lugar tal como lo escribió quien organiza. */
  place: string;
  /** compact = versión de una línea para el encabezado del junte. */
  compact?: boolean;
}

/**
 * Botón "Google Maps" para el lugar del junte.
 * Abre una búsqueda de Google Maps en una pestaña nueva. No usa la API de
 * Google (que se cobra): es un enlace normal, así que es gratis y no necesita
 * clave ni cookies de terceros.
 */
export function MapsButton({ place, compact = false }: MapsButtonProps) {
  const trimmed = place.trim();
  if (!trimmed) return null;

  // Si la persona pegó un enlace de Maps, se respeta; si escribió el lugar, se busca.
  const isUrl = /^https?:\/\//i.test(trimmed);
  const href = isUrl
    ? trimmed
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;

  return (
    <a
      className={`maps-btn ${compact ? 'is-compact' : ''}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Abrir ${trimmed} en Google Maps`}
    >
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">
        <path
          d="M12 2.2c-3.7 0-6.7 3-6.7 6.7 0 5 6.7 12.9 6.7 12.9s6.7-7.9 6.7-12.9c0-3.7-3-6.7-6.7-6.7Zm0 9.2a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z"
          fill="currentColor"
        />
      </svg>
      <span>{compact ? 'Google Maps' : 'Ver en Google Maps'}</span>
    </a>
  );
}
