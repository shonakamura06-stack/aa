import type { AvatarTone } from '../types';

export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="4"
        width="24"
        height="22"
        rx="3"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <line x1="2" y1="10.5" x2="26" y2="10.5" stroke="currentColor" strokeWidth="1.5" />
      <line x1="9" y1="1.8" x2="9" y2="6.2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <line x1="19" y1="1.8" x2="19" y2="6.2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <rect x="6.5" y="14" width="6" height="6" rx="1" fill="#213629" />
      <rect x="15.5" y="14" width="6" height="6" rx="1" stroke="#992B1E" strokeWidth="1.5" />
    </svg>
  );
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AM';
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
