import type { AvatarTone } from '../types';

export function BrandMark({ size = 40, title }: { size?: number; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
      className="brand-mark-svg"
    >
      {/* Icono de Fechaya: calendario con punto de fecha y check de confirmación */}
      <rect width="64" height="64" rx="15" className="bm-bg" />
      <rect
        x="15"
        y="17"
        width="34"
        height="32"
        rx="7"
        className="bm-stroke"
        strokeWidth="2.8"
      />
      <path d="M15 26H49" className="bm-stroke" strokeWidth="2.4" />
      <path
        d="M24 12.5V19.5M40 12.5V19.5"
        className="bm-stroke"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="23.5" cy="31.5" r="2.2" className="bm-muted" />
      <circle cx="31.5" cy="31.5" r="2.2" className="bm-muted" />
      <path
        d="M21.5 40.5L28.5 46.5L42 35.5"
        className="bm-fg"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'JN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({ name, tone = 'olive' }: { name: string; tone?: AvatarTone }) {
  return (
    <span className={`avatar avatar-${tone}`} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}
