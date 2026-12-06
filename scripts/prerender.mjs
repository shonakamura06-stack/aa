#!/usr/bin/env node
/**
 * Prerender ligero para SEO.
 *
 * Por qué existe: Fechaya es una SPA (Vite + React). Google ejecuta JavaScript,
 * pero no todos los rastreadores lo hacen y los enlaces compartidos en
 * WhatsApp necesitan metaetiquetas correctas sin ejecutar nada.
 *
 * Este script, después de `vite build`:
 *   1. Toma `dist/index.html` como plantilla.
 *   2. Genera `dist/<ruta>/index.html` con <title>, description, canonical,
 *      Open Graph, Twitter y JSON-LD propios de cada página.
 *   3. Inyecta el contenido (H1, secciones, FAQ) dentro de `#root`, así el HTML
 *      ya trae texto incluso sin JavaScript. React reemplaza ese contenido al
 *      montar, sin hidratación ni cambios visibles.
 *   4. Genera `sitemap.xml` con `lastmod` real por página.
 *   5. Genera `invite.html`: la vista previa genérica de `/j/:code` (sin datos
 *      privados) que usa el rewrite de Vercel.
 *
 * Fuente única de contenido: `src/content/pages.json` (la misma que usa React).
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, 'dist');
const data = JSON.parse(readFileSync(join(root, 'src/content/pages.json'), 'utf8'));

const siteUrl = (process.env.VITE_SITE_URL || data.siteUrl).replace(/\/+$/, '');
const siteName = data.siteName;
const templatePath = join(dist, 'index.html');

if (!existsSync(templatePath)) {
  console.error('[prerender] No existe dist/index.html. Ejecuta `vite build` primero.');
  process.exit(1);
}

const template = readFileSync(templatePath, 'utf8');

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const absolute = (path) => `${siteUrl}${path === '/' ? '/' : path}`;
const OG_IMAGE = `${siteUrl}/og.png`;

/** Bloques JSON-LD por página. Sólo datos visibles en esa misma página. */
function buildJsonLd({ path, title, description, faq, kind }) {
  const crumbs = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${siteUrl}/` },
      ...(path === '/'
        ? []
        : [{ '@type': 'ListItem', position: 2, name: title, item: absolute(path) }]),
    ],
  };

  const organization = {
    '@type': 'Organization',
    '@id': `${siteUrl}/#organization`,
    name: siteName,
    url: `${siteUrl}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${siteUrl}/icon-512.png`,
      width: 512,
      height: 512,
    },
  };

  const website = {
    '@type': 'WebSite',
    '@id': `${siteUrl}/#website`,
    name: siteName,
    url: `${siteUrl}/`,
    inLanguage: 'es',
    publisher: { '@id': `${siteUrl}/#organization` },
  };

  const graph = [];

  if (kind === 'home') {
    graph.push(organization, website, {
      '@type': 'WebApplication',
      name: siteName,
      url: `${siteUrl}/`,
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'Web',
      inLanguage: 'es',
      description,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      publisher: { '@id': `${siteUrl}/#organization` },
    });
  } else {
    graph.push(organization, website, {
      '@type': 'WebPage',
      '@id': absolute(path),
      url: absolute(path),
      name: title,
      description,
      inLanguage: 'es',
      isPartOf: { '@id': `${siteUrl}/#website` },
      publisher: { '@id': `${siteUrl}/#organization` },
    });
  }

  if (Array.isArray(faq) && faq.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: faq.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a },
      })),
    });
  }

  graph.push(crumbs);

  return { '@context': 'https://schema.org', '@graph': graph };
}

function buildSeoBlock({ path, title, description, faq, kind }) {
  const url = absolute(path);
  const jsonLd = JSON.stringify(buildJsonLd({ path, title, description, faq, kind }), null, 2);

  return `<!-- seo:start (generado por scripts/prerender.mjs) -->
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${siteName}" />
    <meta property="og:locale" content="es_BO" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${OG_IMAGE}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(
      title.includes(siteName) ? title : `${siteName}: ${title}`,
    )}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${OG_IMAGE}" />
    <script type="application/ld+json">
${jsonLd}
    </script>
    <!-- seo:end -->`;
}

const P = 'margin:0 0 14px;font-size:17px;line-height:1.65;color:#44403c';
const H2 = 'margin:34px 0 10px;font-family:\'Fraunces Variable\',Georgia,serif;font-size:23px;line-height:1.25;color:#1c1917';
const H1 = 'margin:10px 0 14px;font-family:\'Fraunces Variable\',Georgia,serif;font-size:34px;line-height:1.12;color:#1c1917';
const LEAD = 'margin:0 0 22px;font-size:19px;line-height:1.6;color:#57534e';

function heroHtml({ h1, lead }) {
  return `<div style="max-width:820px;margin:0 auto;padding:56px 20px 40px">
      <p style="margin:0;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#78716c">${siteName}</p>
      <h1 style="${H1}">${escapeHtml(h1)}</h1>
      <p style="${LEAD}">${escapeHtml(lead)}</p>`;
}

function landingBody(page) {
  const sections = page.sections
    .map(
      (section) => `      <h2 style="${H2}">${escapeHtml(section.h2)}</h2>
${section.paragraphs.map((text) => `      <p style="${P}">${escapeHtml(text)}</p>`).join('\n')}`,
    )
    .join('\n');

  const faq = page.faq.length
    ? `      <h2 style="${H2}">Preguntas frecuentes</h2>
${page.faq
  .map(
    (item) => `      <h3 style="margin:22px 0 6px;font-size:17px;color:#1c1917">${escapeHtml(item.q)}</h3>
      <p style="${P}">${escapeHtml(item.a)}</p>`,
  )
  .join('\n')}`
    : '';

  const related = page.related?.length
    ? `      <h2 style="${H2}">Sigue leyendo</h2>
      <ul style="margin:0 0 18px;padding-left:20px;font-size:16px;line-height:1.8;color:#44403c">
${page.related
  .map((href) => {
    const target = data.landing.find((item) => item.path === href);
    return `        <li><a href="${href}" style="color:#8a5a2b">${escapeHtml(target ? target.h1 : href)}</a></li>`;
  })
  .join('\n')}
      </ul>`
    : '';

  return `${heroHtml(page)}
${sections}
${faq}
${related}
      <p style="margin:30px 0 0"><a href="/" style="display:inline-block;padding:12px 18px;border-radius:12px;background:#1c1917;color:#f6f3ee;text-decoration:none;font-weight:600">Crear mi junte gratis</a></p>
    </div>`;
}

function staticBody(page) {
  const legacyNote =
    page.path === '/sobre'
      ? `      <p style="${P}">Fechaya es el nombre actual del proyecto; antes se conocía como Junte. Los enlaces <code>/j/…</code> que ya compartiste siguen funcionando igual.</p>\n`
      : '';
  return `${heroHtml({ h1: page.h1, lead: 'Información de ${siteName}, la agenda gratuita para organizar juntes y eventos en grupo.' })}
${legacyNote}      <p style="${P}">Esta página forma parte de ${siteName}. El contenido completo se muestra al cargar la aplicación.</p>
      <p style="${P}"><a href="/" style="color:#8a5a2b">Volver a Fechaya</a> · <a href="/soporte" style="color:#8a5a2b">Soporte</a></p>
    </div>`;
}

function renderPage({ path, title, description, faq, kind, body }) {
  let html = template.replace(
    /<!-- seo:start[\s\S]*?<!-- seo:end -->/,
    buildSeoBlock({ path, title, description, faq, kind }),
  );

  html = html.replace(
    /<div id="root"><\/div>/,
    `<div id="root">${body}</div>`,
  );

  // El HTML ya trae el contenido real: el <noscript> del shell sobra (y
  // duplicaba un H1 con el copy de la portada en todas las rutas).
  html = html.replace(/\s*<noscript>[\s\S]*?<\/noscript>/, '');

  const outDir = path === '/' ? dist : join(dist, path.slice(1));
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'index.html'), html, 'utf8');
  return path;
}

const written = [];

// Home
written.push(
  renderPage({
    path: '/',
    title: data.home.title,
    description: data.home.description,
    faq: data.home.faq,
    kind: 'home',
    body: landingBody({ ...data.home, sections: [], related: [] }),
  }),
);

// Páginas institucionales
for (const page of data.static) {
  written.push(
    renderPage({
      path: page.path,
      title: page.title,
      description: page.description,
      kind: 'static',
      body: staticBody(page),
    }),
  );
}

// Páginas de contenido (SEO)
for (const page of data.landing) {
  written.push(
    renderPage({
      path: page.path,
      title: page.title,
      description: page.description,
      faq: page.faq,
      kind: 'landing',
      body: landingBody(page),
    }),
  );
}

// Vista previa genérica de invitación: /j/:code y /junte/:id la usan por rewrite.
const inviteHtml = template
  .replace(
    /<!-- seo:start[\s\S]*?<!-- seo:end -->/,
    `<!-- seo:start (invite preview) -->
    <title>Te invitaron a un junte · ${siteName}</title>
    <meta name="description" content="Abre el enlace para ver los días disponibles y votar cuándo puedes. Gratis y privado." />
    <meta name="robots" content="noindex, nofollow" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${siteName}" />
    <meta property="og:locale" content="es_BO" />
    <meta property="og:title" content="Te invitaron a un junte" />
    <meta property="og:description" content="Entra con tu nombre, marca los días que puedes y listo. Sin instalar nada." />
    <meta property="og:url" content="${siteUrl}/" />
    <meta property="og:image" content="${OG_IMAGE}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Te invitaron a un junte" />
    <meta name="twitter:description" content="Entra con tu nombre, marca los días que puedes y listo." />
    <meta name="twitter:image" content="${OG_IMAGE}" />
    <!-- seo:end -->`,
  )
  .replace(
    /<div id="root"><\/div>/,
    `<div id="root">${heroHtml({
      h1: 'Te invitaron a un junte',
      lead: 'Abre el enlace para ver los días disponibles y votar cuándo puedes. Sin instalar nada.',
    })}</div>`,
  );
writeFileSync(join(dist, 'invite.html'), inviteHtml, 'utf8');

// Sitemap con lastmod real por página
const today = new Date().toISOString().slice(0, 10);
const entries = [
  { path: '/', updated: data.static?.[0]?.updated ?? today },
  ...data.static.map((page) => ({ path: page.path, updated: page.updated ?? today })),
  ...data.landing.map((page) => ({ path: page.path, updated: page.updated ?? today })),
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (entry) => `  <url>
    <loc>${absolute(entry.path)}</loc>
    <lastmod>${entry.updated}</lastmod>
    <changefreq>${entry.path === '/' ? 'weekly' : 'monthly'}</changefreq>
    <priority>${entry.path === '/' ? '1.0' : '0.7'}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;
writeFileSync(join(dist, 'sitemap.xml'), sitemap, 'utf8');

// robots.txt también sale de SITE_URL: así el Sitemap nunca apunta a un
// dominio viejo (era el caso de junte-agenda.vercel.app).
const robots = `User-agent: *
Allow: /
Disallow: /j/
Disallow: /junte/

Sitemap: ${absolute('/sitemap.xml')}
`;
writeFileSync(join(dist, 'robots.txt'), robots, 'utf8');

console.log(
  `[prerender] ${written.length} páginas + invite.html + sitemap.xml (${entries.length} URLs) + robots.txt`,
);
