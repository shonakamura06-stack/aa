import { describe, expect, it } from 'vitest';
import {
  buildFullEventWhatsAppSummary,
  buildGoogleCalendarUrl,
  buildIcsCalendarFile,
  buildWhatsAppShareText,
} from '../src/lib/security';
import { BASE } from './scheduleExportFixture';

const MOMENTS = [{ at_time: '21:30', title: 'Torta', note: 'La trae Ana' }];

describe('calendario: hora del lugar, no solo día completo', () => {
  it('exporta un evento con hora y zona cuando hay inicio', () => {
    const ics = buildIcsCalendarFile(BASE, MOMENTS);
    expect(ics).toContain('DTSTART;TZID=America/La_Paz:20261219T200000');
    expect(ics).toContain('DTEND;TZID=America/La_Paz:20261219T233000');
    expect(ics).not.toContain('DTSTART;VALUE=DATE');
    expect(ics).toContain('21:30 · Torta (La trae Ana)');
  });

  it('si el fin cruza medianoche, termina al día siguiente', () => {
    const ics = buildIcsCalendarFile({ ...BASE, ends_at: '02:00' });
    expect(ics).toContain('DTSTART;TZID=America/La_Paz:20261219T200000');
    expect(ics).toContain('DTEND;TZID=America/La_Paz:20261220T020000');
  });

  it('sin fin mantiene el inicio y no inventa una duración', () => {
    const ics = buildIcsCalendarFile({ ...BASE, ends_at: null });
    expect(ics).toContain('DTSTART;TZID=America/La_Paz:20261219T200000');
    expect(ics).not.toContain('DTEND');
  });

  it('sin zona vuelve al evento de día completo', () => {
    const ics = buildIcsCalendarFile({ ...BASE, place_timezone: null });
    expect(ics).toContain('DTSTART;VALUE=DATE:20261219');
    expect(ics).toContain('DTEND;VALUE=DATE:20261220');
    expect(ics).not.toContain('TZID=');
  });

  it('el enlace de Google Calendar solo lleva hora si hay inicio, fin y zona', () => {
    const timed = buildGoogleCalendarUrl(BASE, MOMENTS);
    expect(timed).toContain('dates=20261219T200000%2F20261219T233000');
    expect(timed).toContain('ctz=America%2FLa_Paz');

    const partial = buildGoogleCalendarUrl({ ...BASE, ends_at: null });
    expect(partial).toContain('dates=20261219%2F20261220');
    expect(partial).not.toContain('ctz=');
  });
});

describe('textos: rango, etiqueta del lugar y momentos', () => {
  it('el mensaje de WhatsApp usa el rango y agrega los momentos', () => {
    const text = buildWhatsAppShareText(
      BASE,
      'https://fechaya.vercel.app/j/abc123abc123abc123abc123',
      'Sábado, 19 de diciembre',
      [],
      '',
      MOMENTS,
    );
    expect(text).toContain('20:00 – 23:30 (Santa Cruz de la Sierra)');
    expect(text).toContain('*Momentos:*');
    expect(text).toContain('- 21:30 · Torta (La trae Ana)');
  });

  it('el resumen completo también los incluye', () => {
    const summary = buildFullEventWhatsAppSummary({
      junte: BASE,
      formattedDate: 'Sábado, 19 de diciembre',
      goingNames: [],
      everyoneItems: [],
      sharedItems: [],
      moments: MOMENTS,
    });
    expect(summary).toContain('20:00 – 23:30 (Santa Cruz de la Sierra)');
    expect(summary).toContain('21:30 · Torta');
  });

  it('un junte anterior sin horario estructurado conserva su texto', () => {
    const legacy = { ...BASE, starts_at: null, ends_at: null, place_timezone: null };
    const text = buildWhatsAppShareText(
      legacy,
      'https://fechaya.vercel.app/j/abc123abc123abc123abc123',
      'Sábado, 19 de diciembre',
    );
    expect(text).toContain('Día: Sábado, 19 de diciembre · 20:00');
    expect(text).not.toContain('(Santa Cruz');
  });
});
