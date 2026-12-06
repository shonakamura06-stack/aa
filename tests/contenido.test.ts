import { describe, expect, it } from 'vitest';
import pagesData from '../src/content/pages.json';
import { validateLocationUrl } from '../src/lib/security';

interface LandingPage {
  path: string;
  title: string;
  description: string;
  h1: string;
  lead: string;
  sections: { h2: string; paragraphs: string[] }[];
  faq: { q: string; a: string }[];
  related: string[];
}

const landing = (pagesData as { landing: LandingPage[] }).landing;

function wordCount(page: LandingPage): number {
  const sectionWords = page.sections.reduce(
    (total, section) =>
      total +
      section.h2.split(/\s+/).length +
      section.paragraphs.reduce((sum, paragraph) => sum + paragraph.split(/\s+/).length, 0),
    0,
  );
  const faqWords = page.faq.reduce(
    (total, item) => total + item.q.split(/\s+/).length + item.a.split(/\s+/).length,
    0,
  );
  return page.lead.split(/\s+/).length + sectionWords + faqWords;
}

describe('validación de enlaces del lugar', () => {
  it('acepta enlaces https de mapas conocidos', () => {
    expect(validateLocationUrl('')).toBeNull();
    expect(validateLocationUrl('https://maps.google.com/?q=-17.78,-63.18')).toBeNull();
    expect(validateLocationUrl('https://maps.app.goo.gl/abc123')).toBeNull();
    expect(validateLocationUrl('https://www.openstreetmap.org/#map=18/-17.78/-63.18')).toBeNull();
    expect(validateLocationUrl('https://waze.com/ul/abc')).toBeNull();
  });

  it('rechaza http, dominios desconocidos y credenciales embebidas', () => {
    expect(validateLocationUrl('http://maps.google.com/?q=x')).toContain('https://');
    expect(validateLocationUrl('https://ejemplo.com/lugar')).toContain('Google Maps');
    expect(validateLocationUrl('https://user:pass@maps.google.com/?q=x')).toContain(
      'usuario ni contraseña',
    );
    expect(validateLocationUrl('javascript:alert(1)')).toContain('https://');
  });

  it('rechaza enlaces desmesuradamente largos', () => {
    expect(validateLocationUrl(`https://maps.google.com/?q=${'a'.repeat(600)}`)).toContain(
      'demasiado largo',
    );
  });
});

describe('páginas de contenido (SEO)', () => {
  it('cada página tiene al menos 600 palabras', () => {
    for (const page of landing) {
      expect(wordCount(page), page.path).toBeGreaterThanOrEqual(600);
    }
  });

  it('títulos y descripciones caben en los límites de Google', () => {
    for (const page of landing) {
      expect(page.title.length, page.path).toBeLessThanOrEqual(60);
      expect(page.description.length, page.path).toBeLessThanOrEqual(160);
      expect(page.description.length, page.path).toBeGreaterThanOrEqual(70);
    }
  });

  it('usa URLs limpias, en minúsculas y con guiones', () => {
    for (const page of landing) {
      expect(page.path, page.path).toMatch(/^\/[a-z0-9-]+$/);
    }
  });

  it('cada página enlaza a otras páginas existentes', () => {
    const paths = new Set(landing.map((page) => page.path));
    for (const page of landing) {
      expect(page.related.length, page.path).toBeGreaterThanOrEqual(2);
      for (const href of page.related) {
        expect(paths.has(href), `${page.path} → ${href}`).toBe(true);
      }
    }
  });

  it('no repite títulos ni descripciones entre páginas', () => {
    expect(new Set(landing.map((page) => page.title)).size).toBe(landing.length);
    expect(new Set(landing.map((page) => page.description)).size).toBe(landing.length);
  });
});
