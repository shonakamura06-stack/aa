import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Regresión del bug de QA visual: en el inspector del calendario, al pasar a
 * «Mejores fechas» la barra de pestañas se aplastaba hasta casi desaparecer.
 *
 * Causa: `.side-panel` era un flex column con altura fija y `overflow-y: auto`;
 * `.desktop-side-tabs` tiene `overflow-x: auto` (overflow-y computa a auto), así
 * que su altura mínima automática es 0 y el flexbox la comprimía cuando el
 * contenido crecía.
 *
 * No hay motor de layout en este entorno (sin navegador ni jsdom), así que se
 * comprueban los invariantes de CSS que impiden exactamente esa compresión y la
 * estructura del DOM que los hace aplicables.
 */
/** Los comentarios también hablan de `overflow-y: auto`: fuera antes de comparar. */
function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

const APP_CSS = stripComments(
  readFileSync(new URL('../src/styles/app.css', import.meta.url), 'utf8'),
);
const WORKSPACE = readFileSync(
  new URL('../src/components/JunteWorkspaceView.tsx', import.meta.url),
  'utf8',
);

/** Devuelve el cuerpo de la primera regla cuyo selector coincide exactamente. */
function ruleBody(css: string, selector: string): string {
  const needle = `\n${selector} {`;
  const start = css.indexOf(needle);
  if (start === -1) throw new Error(`No encontré la regla ${selector}`);
  const bodyStart = start + needle.length;
  const end = css.indexOf('}', bodyStart);
  return css.slice(bodyStart, end);
}

/** Todas las apariciones (incluidas las de dentro de @media). */
function ruleBodies(css: string, selector: string): string[] {
  const needle = `\n${selector} {`;
  const bodies: string[] = [];
  let index = css.indexOf(needle);
  while (index !== -1) {
    const bodyStart = index + needle.length;
    const end = css.indexOf('}', bodyStart);
    bodies.push(css.slice(bodyStart, end));
    index = css.indexOf(needle, end);
  }
  return bodies;
}

/** El bloque completo de un `@media` por su condición. */
function mediaBlock(css: string, condition: string): string {
  const start = css.indexOf(`@media ${condition} {`);
  if (start === -1) throw new Error(`No encontré @media ${condition}`);
  let depth = 0;
  for (let i = start; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(start, i + 1);
    }
  }
  throw new Error('Bloque @media sin cerrar');
}

describe('inspector del calendario: la barra de pestañas no se aplasta', () => {
  it('la barra de pestañas y la tarjeta de mejor opción no se comprimen', () => {
    const body = ruleBody(
      APP_CSS,
      '.side-panel > .desktop-side-tabs,\n.side-panel > .side-top-pick',
    );
    expect(body).toContain('flex: 0 0 auto');
  });

  it('el panel no es el scroller: el scroll vive en el contenido del inspector', () => {
    const pcFit = mediaBlock(APP_CSS, '(min-width: 961px)');
    const panel = ruleBody(
      pcFit,
      '  .ws-shell.is-calendar-tab .ws-layout.is-pc-fit .side-panel',
    );
    // El bug original era este `overflow-y: auto` en el panel entero.
    expect(panel).not.toContain('overflow-y: auto');
    expect(panel).toContain('overflow: hidden');

    const section = ruleBody(
      pcFit,
      '  .ws-shell.is-calendar-tab .ws-layout.is-pc-fit .side-panel > .inspector-section',
    );
    expect(section).toContain('flex: 1 1 auto');
    expect(section).toContain('min-height: 0');
    expect(section).toContain('overflow-y: auto');
    expect(section).toContain('overscroll-behavior: contain');
  });

  it('el inspector puede scrollear con listas largas sin recortar botones', () => {
    const body = ruleBody(APP_CSS, '.side-panel > .inspector-section');
    expect(body).toContain('flex: 1 1 auto');
    expect(body).toContain('min-height: 0');
    expect(body).toContain('overflow-y: auto');
    // Sin max-height: el scroll llega hasta el final de la lista.
    expect(body).not.toContain('max-height');

    const children = ruleBody(APP_CSS, '.side-panel > .inspector-section > *');
    expect(children).toContain('flex: 0 0 auto');
  });

  it('deja constancia del disparador: la barra tiene overflow-x auto y por eso necesita protección', () => {
    const tabs = ruleBody(APP_CSS, '.desktop-side-tabs');
    expect(tabs).toContain('overflow-x: auto');
    expect(tabs).toContain('display: flex');
    // Con overflow-x distinto de visible la altura mínima automática es 0,
    // así que la única defensa posible es no dejar que encoja.
    const guard = ruleBody(
      APP_CSS,
      '.side-panel > .desktop-side-tabs,\n.side-panel > .side-top-pick',
    );
    expect(guard).toContain('flex: 0 0 auto');
  });

  it('otros contenedores con scroll interno no comprimen sus bloques', () => {
    const sheet = ruleBody(APP_CSS, '.mobile-day-sheet');
    expect(sheet).toContain('overflow-y: auto');
    expect(sheet).toContain('min-height: 0');
    expect(ruleBody(APP_CSS, '.mobile-day-sheet > *')).toContain('flex: 0 0 auto');

    const composer = ruleBody(APP_CSS, '.composer-sheet');
    expect(composer).toContain('overflow: hidden');
    expect(ruleBody(APP_CSS, '.composer-body')).toContain('overflow-y: auto');

    // El modal usa scroll de bloque (no flex), así que su cabecera no puede
    // encogerse por reparto de flex.
    const modal = readFileSync(new URL('../src/styles/base.css', import.meta.url), 'utf8');
    const modalSheet = ruleBody(modal, '.modal-sheet');
    expect(modalSheet).toContain('overflow-y: auto');
    expect(modalSheet).not.toContain('display: flex');
  });

  it('la hoja móvil del día no mezcla dos scrollers', () => {
    const bodies = ruleBodies(APP_CSS, '.mobile-day-sheet');
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) {
      expect(body).toContain('overflow-y: auto');
    }
    expect(APP_CSS).toContain('max-height: 82dvh');
  });
});

describe('estructura del inspector: las pestañas van arriba y el contenido scrollea', () => {
  function asideMarkup(): string {
    const start = WORKSPACE.indexOf('<aside className={`side-panel');
    expect(start).toBeGreaterThan(-1);
    const end = WORKSPACE.indexOf('</aside>', start);
    return WORKSPACE.slice(start, end);
  }

  it('las pestañas son hermanas del contenido, antes de él', () => {
    const aside = asideMarkup();
    const tabs = aside.indexOf('className="desktop-side-tabs"');
    const firstSection = aside.indexOf('className="inspector-section"');
    expect(tabs).toBeGreaterThan(-1);
    expect(firstSection).toBeGreaterThan(tabs);
  });

  it('«Mejores fechas» renderiza la lista completa dentro del área que scrollea', () => {
    const aside = asideMarkup();
    const topSectionStart = aside.indexOf('{calendarSideTab === \'top\'');
    expect(topSectionStart).toBeGreaterThan(-1);
    const topSection = aside.slice(topSectionStart);
    expect(topSection).toContain('className="inspector-section"');
    expect(topSection).toContain('rankedDates.map');
    // Sin recortes por altura en la lista de fechas.
    expect(topSection).not.toContain('maxHeight');
  });

  it('el detalle del día sigue vivo detrás de la pestaña, sin datos duplicados', () => {
    const aside = asideMarkup();
    expect(aside).toContain('{calendarSideTab === \'detail\'');
    expect(aside).toContain('{calendarSideTab === \'top\'');
    // Una sola sección visible a la vez por condición, no por recorte visual.
    expect(aside).toContain('role="tab"');
    expect(aside).toContain('aria-selected={calendarSideTab === \'detail\'}');
    expect(aside).toContain('aria-selected={calendarSideTab === \'top\'}');
  });
});
