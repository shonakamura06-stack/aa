import { describe, expect, it } from 'vitest';
import pagesData from '../src/content/pages.json';

interface FaqItem {
  q: string;
  a: string;
}

const homeFaq = (pagesData as { home: { faq: FaqItem[] } }).home.faq;
const guideFaqs = (pagesData as { landing: Array<{ path: string; faq?: FaqItem[] }> }).landing.flatMap(
  (page) => (page.faq ?? []).map((item) => ({ ...item, path: page.path })),
);
const allFaqs = [...homeFaq, ...guideFaqs];

describe('FAQ de invitados', () => {
  const guestFaqs = allFaqs.filter((item) => /invitados/i.test(item.q));

  it('existe al menos una respuesta sobre invitados', () => {
    expect(guestFaqs.length).toBeGreaterThan(0);
  });

  it('no promete votar sin cuenta mientras el acceso anónimo está apagado', () => {
    for (const item of guestFaqs) {
      expect(item.a.startsWith('No para votar')).toBe(false);
      expect(item.a).toMatch(/cuenta/i);
    }
  });

  it('coincide con el copy de portada: crear cuenta es solo para votar, una vez', () => {
    for (const item of guestFaqs) {
      expect(item.a).toMatch(/una sola vez/);
    }
  });
});
