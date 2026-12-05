import type { AvatarTone } from '../types';

export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="brand-mark-svg"
    >
      {/* Minimal monochrome slate/graphite calendar tile */}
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
      {/* Subtle monochrome grid dots + confirmed check bar */}
      <circle cx="24" cy="34" r="2.2" className="bm-muted" />
      <circle cx="32" cy="34" r="2.2" className="bm-muted" />
      <circle cx="40" cy="34" r="2.2" className="bm-fg" />
      <rect x="22" y="40.5" width="20" height="3.2" rx="1.6" className="bm-fg" />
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
