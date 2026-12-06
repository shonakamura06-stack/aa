import { useMemo } from 'react';
import pagesData from '../content/pages.json';

interface SeoPage {
  path: string;
  title: string;
  description: string;
  h1: string;
  updated: string;
  lead: string;
  sections: { h2: string; paragraphs: string[] }[];
  faq: { q: string; a: string }[];
  related: string[];
}

const LANDING_PAGES = (pagesData as { landing: SeoPage[] }).landing;

export function getSeoPage(path: string): SeoPage | null {
  const clean = path.replace(/\/+$/, '') || '/';
  return LANDING_PAGES.find((page) => page.path === clean) ?? null;
}

export const SEO_PAGE_PATHS = LANDING_PAGES.map((page) => page.path);

interface SeoPageViewProps {
  page: SeoPage;
  onBack: () => void;
  onNavigate: (path: string) => void;
}

/**
 * Página de contenido (SEO) renderizada desde `src/content/pages.json`.
 *
 * El mismo JSON alimenta `scripts/prerender.mjs`, así el HTML que recibe Google
 * y el que ve la persona al cargar la app salen de una sola fuente.
 */
export function SeoPageView({ page, onBack, onNavigate }: SeoPageViewProps) {
  const related = useMemo(
    () =>
      page.related
        .map((href) => LANDING_PAGES.find((item) => item.path === href))
        .filter((item): item is SeoPage => Boolean(item)),
    [page.related],
  );

  const go = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <main className="prose-shell">
      <div className="prose-toolbar">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
          ← Volver a Fechaya
        </button>
      </div>

      <article className="prose-card">
        <p className="section-kicker">Guía de Fechaya</p>
        <h1>{page.h1}</h1>
        <p className="prose-lead">{page.lead}</p>

        {page.sections.map((section) => (
          <section key={section.h2}>
            <h2>{section.h2}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 48)}>{paragraph}</p>
            ))}
          </section>
        ))}

        {page.faq.length > 0 && (
          <section>
            <h2>Preguntas frecuentes</h2>
            {page.faq.map((item) => (
              <div key={item.q} className="faq-item">
                <h3>{item.q}</h3>
                <p>{item.a}</p>
              </div>
            ))}
          </section>
        )}

        {related.length > 0 && (
          <section>
            <h2>Sigue leyendo</h2>
            <ul className="seo-related-list">
              {related.map((item) => (
                <li key={item.path}>
                  <a href={item.path} className="text-link" onClick={(e) => go(e, item.path)}>
                    {item.h1}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="seo-cta">
          <a href="/" className="btn btn-primary" onClick={(e) => go(e, '/')}>
            Crear mi junte gratis
          </a>
        </div>

        <p className="prose-meta">Actualizado el {page.updated}</p>
      </article>
    </main>
  );
}
