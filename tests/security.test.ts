import { describe, expect, it } from 'vitest';
import {
  buildGoogleCalendarUrl,
  buildIcsCalendarFile,
  buildWhatsAppShareText,
  escapeIcsText,
  extractInviteCode,
  friendlyErrorMessage,
  isAccessLostError,
  isValidInviteCode,
  sanitizeText,
} from '../src/lib/security';
import type { Fechaya } from '../src/types';

const SAMPLE_JUNTE: Fechaya = {
  id: '11111111-1111-4111-8111-111111111111',
  owner_id: '22222222-2222-4222-8222-222222222222',
  title: 'Asado de fin de año',
  description: 'Llevar bebidas y carbón',
  time_hint: '20:00',
  location_hint: 'Quinta Norte',
  location_address: 'Av. Busch #412',
  location_url: '',
  photos_url: '',
  bring_title: '',
  bring_everyone_title: '',
  invite_code: '0123456789abcdef01234567',
  allow_member_share_invite: true,
  allow_member_bring_items: true,
  date_range_start: '2026-12-04',
  date_range_end: '2027-01-15',
  allowed_weekdays: [0, 1, 2, 3, 4, 5, 6],
  red_on_any_unavailable: true,
  require_reason_on_unavailable: false,
  allow_double_click_reason: true,
  voting_locked: false,
  time_mode: 'full_day',
  quorum_mode: 'strict',
  quorum_value: 1,
  voting_deadline: null,
  confirmed_date: '2026-12-18',
  confirmed_time: '20:30',
  confirmed_note: 'Traer abrigo',
  created_at: '2026-12-04T00:00:00Z',
  updated_at: '2026-12-04T00:00:00Z',
};

describe('Security & Anti-Hack Defenses', () => {
  it('strips Unicode BiDi Trojan-Source overrides and control characters', () => {
    const poisoned = 'Cena \u202Egpj.exe\u202C\x07\x00 grupal';
    const clean = sanitizeText(poisoned, false);
    expect(clean).toBe('Cena gpj.exe grupal');
    expect(clean).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/);
  });

  it('validates 24-hex invite codes and rejects SQLi, XSS, path traversal, and open redirects', () => {
    expect(extractInviteCode('0123456789abcdef01234567')).toBe('0123456789abcdef01234567');
    expect(
      extractInviteCode('https://junte.app/j/0123456789ABCDEF01234567?utm=wa'),
    ).toBe('0123456789abcdef01234567');

    // Attack vectors
    expect(extractInviteCode("' OR '1'='1")).toBeNull();
    expect(extractInviteCode('../../etc/passwd')).toBeNull();
    expect(extractInviteCode('javascript:alert(1)')).toBeNull();
    expect(extractInviteCode('<script>alert(1)</script>')).toBeNull();
    expect(extractInviteCode('https://evil.com/redirect?to=http://phish.test')).toBeNull();
    expect(isValidInviteCode('0123456789abcdef0123456')).toBe(false); // 23 chars
    expect(isValidInviteCode('0123456789abcdef012345678')).toBe(false); // 25 chars
  });

  it('prevents RFC 5545 ICS calendar property injection (CRLF smuggling)', () => {
    const maliciousJunte: Fechaya = {
      ...SAMPLE_JUNTE,
      title: 'Fechaya\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:PWNED',
      location_hint: 'Casa;ATTENDEE:mailto:victim@test.com',
    };
    const ics = buildIcsCalendarFile(maliciousJunte);
    expect(ics).not.toBeNull();
    // Injected VALARM must NEVER appear as a standalone line
    expect(ics!).not.toMatch(/\r\nBEGIN:VALARM\r\n/);
    expect(ics!).toContain('SUMMARY:Fechaya\\nBEGIN:VALARM\\nACTION:DISPLAY\\nDESCRIPTION:PWNED');
    expect(ics!).toContain('LOCATION:Casa\\;ATTENDEE:mailto:victim@test.com');
    expect(escapeIcsText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  });

  it('masks raw PostgreSQL/internal error details while preserving safe user messages', () => {
    expect(friendlyErrorMessage(new Error('RATE_LIMITED: Demasiados intentos.'))).toBe(
      'Demasiados intentos.',
    );
    expect(
      friendlyErrorMessage(new Error('REASON_REQUIRED: Escribe el motivo cuando no puedes.')),
    ).toBe('Escribe el motivo cuando no puedes.');
    // Internal Postgres leak must be scrubbed
    const scrubbed = friendlyErrorMessage(
      new Error('relation "private.rate_limits" violates constraint fk_secret_123'),
    );
    expect(scrubbed).not.toContain('private.rate_limits');
    expect(scrubbed).not.toContain('fk_secret_123');
    expect(friendlyErrorMessage(new Error('LIMIT_REACHED: Máximo 60 cosas recomendadas.'))).toBe(
      'Máximo 60 cosas recomendadas.',
    );
    expect(
      friendlyErrorMessage(new Error('new row violates check constraint "chk_confirmed_date_in_range"')),
    ).toContain('fecha confirmada queda fuera del nuevo rango');
    expect(isAccessLostError({ code: 'PGRST116', message: 'The result contains 0 rows' })).toBe(true);
    expect(isAccessLostError({ code: '42501', message: 'permission denied' })).toBe(true);
    expect(isAccessLostError(new Error('NetworkError failed to fetch'))).toBe(false);
  });

  it('formats confirmed WhatsApp message including bring checklist and closing message', () => {
    const msg = buildWhatsAppShareText(
      SAMPLE_JUNTE,
      'https://junte-agenda.vercel.app/j/0123456789abcdef01234567',
      'Viernes, 18 de diciembre',
      [
        { label: 'Carbón', note: '2 bolsas' },
        { label: 'Hielo', note: '' },
      ],
      'Los esperamos a todos.',
    );
    expect(msg).toContain('*Asado de fin de año* — Fecha confirmada');
    expect(msg).toContain('*Qué llevar:*');
    expect(msg).toContain('- Carbón (2 bolsas)');
    expect(msg).toContain('- Hielo');
    expect(msg).toContain('Los esperamos a todos.');

    const gcal = buildGoogleCalendarUrl(SAMPLE_JUNTE);
    expect(gcal).toContain('https://calendar.google.com/calendar/render?');
    expect(gcal).toContain('dates=20261218%2F20261219');
    expect(gcal).toContain('Traer+abrigo');
  });
});
