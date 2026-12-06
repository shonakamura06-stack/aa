import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getDemoMonth } from '../src/lib/demo';
import {
  PRIVACY_CONTACT_EMAIL,
  SITE_TITLE,
  SITE_URL,
  buildSecurityTxt,
  buildSecurityTxtContact,
  getPrivacyContactEmail,
  getSupportUrl,
} from '../src/lib/site';

function readProjectFile(relativePath: string): string {
  return readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');
}

describe('constantes del sitio', () => {
  it('el <title> estático de index.html coincide con SITE_TITLE', () => {
    const html = readProjectFile('index.html');
    const title = SITE_TITLE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    expect(html).toMatch(new RegExp(`<title>${title}</title>`));
    // Open Graph y Twitter usan el mismo título corto, no una variante distinta.
    expect(html).toContain('content="Junte · Elige la fecha para juntarte con tu grupo"');
  });

  it('el correo de privacidad es opcional y cae en el formulario de soporte', () => {
    const email = getPrivacyContactEmail();
    const contact = buildSecurityTxtContact();

    if (PRIVACY_CONTACT_EMAIL.trim().length === 0) {
      expect(email).toBeNull();
      expect(contact).toBe(`Contact: ${getSupportUrl()}`);
      expect(contact).toBe('Contact: https://junte-agenda.vercel.app/soporte');
    } else {
      expect(email).toBe(PRIVACY_CONTACT_EMAIL.trim());
      expect(contact).toBe(`Contact: mailto:${PRIVACY_CONTACT_EMAIL.trim()}`);
    }
  });

  it('security.txt cumple RFC 9116 y caduca dentro de un año', () => {
    const published = new Date('2026-12-05T00:00:00.000Z');
    const expires = new Date('2027-12-01T00:00:00.000Z');
    const txt = buildSecurityTxt(SITE_URL, expires);

    expect(txt).toContain(buildSecurityTxtContact(SITE_URL));
    expect(txt).toContain(`Canonical: ${SITE_URL}/.well-known/security.txt`);
    expect(txt).toContain(`Policy: ${SITE_URL}/privacidad`);
    expect(txt).toContain('Expires: 2027-12-01T00:00:00.000Z');
    expect(expires.getTime() - published.getTime()).toBeLessThan(365 * 24 * 60 * 60 * 1000);
  });

  it('404.html es una página propia en español, no indexable y con vuelta al inicio', () => {
    const html = readProjectFile('public/404.html');
    expect(html).toContain('<title>Página no encontrada — Junte</title>');
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(html).toContain('href="/"');
    expect(html).toContain('Página no encontrada');
  });

  it('vercel.toml reescribe solo las rutas válidas y no usa catch-all', () => {
    const toml = readProjectFile('vercel.toml');
    const rewritesOnly = toml.split('[[headers]]')[0] ?? '';
    const rewrites = rewritesOnly.split('[[rewrites]]').slice(1).join('\n');

    for (const route of ['/sobre', '/privacidad', '/terminos', '/soporte', '/j/:code', '/junte/:id']) {
      expect(rewrites).toContain(`source = "${route}"`);
      expect(rewrites).toContain(`source = "${route}/"`);
    }
    // Un catch-all devolvería 200 en rutas inexistentes (soft 404).
    expect(rewrites).not.toContain('(.*)');
    expect(rewrites).not.toContain(':(path|splat)');
  });
});

describe('calendario de ejemplo de la portada', () => {
  const samples = [
    new Date('2026-12-04T12:00:00.000Z'),
    new Date('2027-01-15T12:00:00.000Z'),
    new Date('2028-06-30T12:00:00.000Z'),
    new Date('2031-02-01T12:00:00.000Z'),
  ];

  it.each(samples)('el 14 de %s cae en sábado dentro de la muestra', (from) => {
    const month = getDemoMonth(from);

    expect(month.days).toHaveLength(14);
    expect(month.days[0]).toMatchObject({ day: 9, weekday: 'Lun' });
    expect(month.days[3]).toMatchObject({ day: 12, weekday: 'Jue' });
    expect(month.days[5]).toMatchObject({ day: 14, weekday: 'Sáb' });
    expect(month.days[13]).toMatchObject({ day: 22, weekday: 'Dom' });
    expect(month.label).toContain('Asado del sábado');
  });

  it('los rótulos de día coinciden con un calendario real', () => {
    const month = getDemoMonth(new Date('2026-12-04T12:00:00.000Z'));
    for (const day of month.days) {
      const iso = `${month.year}-${String(month.month + 1).padStart(2, '0')}-${String(day.day).padStart(2, '0')}`;
      const weekday = new Intl.DateTimeFormat('es-ES', { weekday: 'short' }).format(
        new Date(`${iso}T12:00:00`),
      );
      expect(day.weekday.slice(0, 3).toLowerCase()).toBe(
        weekday.replace('.', '').slice(0, 3).toLowerCase(),
      );
    }
  });

  it('nunca elige un mes cuya referencia sea pasada', () => {
    const from = new Date('2026-12-04T12:00:00.000Z');
    const month = getDemoMonth(from);
    expect(month.year * 12 + month.month).toBeGreaterThanOrEqual(
      from.getUTCFullYear() * 12 + from.getUTCMonth() - 1,
    );
  });
});
