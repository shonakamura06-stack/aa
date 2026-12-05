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
      <rect width="64" height="64" rx="16" className="bm-bg" />
      <rect x="14" y="16" width="36" height="34" rx="8" className="bm-stroke" strokeWidth="3.2" />
      <path d="M14 25H50" className="bm-stroke" strokeWidth="2.6" />
      <rect x="21" y="11" width="4" height="9" rx="2" className="bm-fg" />
      <rect x="39" y="11" width="4" height="9" rx="2" className="bm-fg" />
      <rect x="21" y="31" width="6" height="6" rx="2" fill="#22C55E" />
      <rect x="30" y="31" width="6" height="6" rx="2" fill="#3B82F6" />
      <rect x="39" y="31" width="6" height="6" rx="2" className="bm-muted" />
      <rect x="21" y="40" width="6" height="6" rx="2" className="bm-muted" />
      <rect x="30" y="40" width="15" height="6" rx="2" className="bm-fg" />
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
