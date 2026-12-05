import type { SVGProps } from 'react';

interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function baseProps(size = 16, className?: string): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    className: className ? `ui-icon ${className}` : 'ui-icon',
  };
}

export function IconPlus({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconLock({ size = 15, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <rect x="4" y="11" width="16" height="10" rx="2.5" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

export function IconCalendar({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
      <path d="M16 2.5v4M8 2.5v4M3 9.5h18" />
    </svg>
  );
}

export function IconCheckSquare({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="m8.5 12.2 2.4 2.4 4.8-5.1" />
    </svg>
  );
}

export function IconLayers({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z" />
      <path d="m3 12 9 4.5 9-4.5" />
      <path d="m3 16.5 9 4.5 9-4.5" />
    </svg>
  );
}

export function IconUsers({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" />
      <circle cx="10" cy="7.5" r="3.2" />
      <path d="M20 20v-1.5a3.5 3.5 0 0 0-2.4-3.3" />
      <path d="M15.5 4.4a3.2 3.2 0 0 1 0 6.2" />
    </svg>
  );
}

export function IconSettings({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export function IconClock({ size = 15, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.2 2" />
    </svg>
  );
}

export function IconWallet({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3 10h18" />
      <circle cx="16.5" cy="14.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconMapPin({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M12 21s-6.5-5.3-6.5-11a6.5 6.5 0 1 1 13 0c0 5.7-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  );
}

export function IconPin({ size = 13, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M12 17v5" />
      <path d="M8 3h8l-1 5.5 2.5 2.5v2H6.5v-2L9 8.5 8 3Z" />
    </svg>
  );
}

export function IconEdit({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
    </svg>
  );
}

export function IconSun({ size = 16, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

export function IconMoon({ size = 16, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.7 6.7 0 0 0 10.5 10.5Z" />
    </svg>
  );
}

export function IconNote({ size = 12, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <rect x="4" y="3.5" width="16" height="17" rx="2" />
      <path d="M8 8.5h8M8 12.5h8M8 16.5h5" />
    </svg>
  );
}

export function IconFlame({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <path d="M12 3c.5 3.2 4 4.8 4 8.5a4 4 0 1 1-8 0c0-1.7.8-3.2 1.8-4.4.1 1.3.9 2.2 1.8 2.4-.5-2.1-.6-4.1.4-6.5Z" />
    </svg>
  );
}

export function IconSport({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <circle cx="12" cy="12" r="9" />
      <polygon points="12 7.5 15.8 10.3 14.3 14.8 9.7 14.8 8.2 10.3" />
    </svg>
  );
}

export function IconGift({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <rect x="3.5" y="8" width="17" height="4" rx="1" />
      <path d="M5 12v7.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V12M12 8v13" />
      <path d="M12 8H8.8a2 2 0 1 1 0-4C11 4 12 8 12 8Zm0 0h3.2a2 2 0 1 0 0-4C13 4 12 8 12 8Z" />
    </svg>
  );
}

export function IconCompass({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className)} {...rest}>
      <circle cx="12" cy="12" r="9" />
      <polygon points="15.5 8.5 13.7 13.7 8.5 15.5 10.3 10.3" />
    </svg>
  );
}

export function WeatherGlyph({ kind, size = 12 }: { kind: string; size?: number }) {
  if (kind === 'sun') {
    return <IconSun size={size} />;
  }
  if (kind === 'partly-cloudy') {
    return (
      <svg {...baseProps(size)}>
        <path d="M12 4v1.5M5.8 6.8l1 1M4 12h1.5" />
        <path d="M9.2 11a3 3 0 0 1 5.6-.8" />
        <path d="M8.5 19h8.8a3.2 3.2 0 0 0 .3-6.4 4.5 4.5 0 0 0-8.6-1.1A3.3 3.3 0 0 0 8.5 19Z" />
      </svg>
    );
  }
  if (kind === 'fog') {
    return (
      <svg {...baseProps(size)}>
        <path d="M4 9h16M3 13h18M5 17h14" />
      </svg>
    );
  }
  if (kind === 'rain' || kind === 'showers') {
    return (
      <svg {...baseProps(size)}>
        <path d="M7 15h10.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6-1.2A3.6 3.6 0 0 0 7 15Z" />
        <path d="M9 18.5 8 21M13 18.5 12 21M17 18.5 16 21" />
      </svg>
    );
  }
  if (kind === 'snow') {
    return (
      <svg {...baseProps(size)}>
        <path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9" />
      </svg>
    );
  }
  // storm
  return (
    <svg {...baseProps(size)}>
      <path d="M7 14.5h10.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6-1.2A3.6 3.6 0 0 0 7 14.5Z" />
      <path d="m13 14.5-2.5 4h3L11 22" />
    </svg>
  );
}
