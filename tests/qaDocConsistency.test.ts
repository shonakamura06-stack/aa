import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOUR_STEPS } from '../src/lib/tourSteps';

const DOC = readFileSync(new URL('../docs/QA-VISUAL-ZAPIA.md', import.meta.url), 'utf8');
const TOUR = readFileSync(new URL('../src/components/GuidedTour.tsx', import.meta.url), 'utf8');

describe('encargo de QA visual: sin instrucciones viejas', () => {
  it('habla de las 8 etapas reales, no de cinco', () => {
    expect(TOUR_STEPS).toHaveLength(8);
    expect(DOC).toContain('los **8 pasos**');
    expect(DOC).toContain('Progreso «Paso X de 8»');
    expect(DOC.toLowerCase()).not.toContain('5 pasos');
    expect(DOC.toLowerCase()).not.toContain('cinco pasos');
    // El progreso del componente se calcula con TOUR_STEPS.length, no con un número fijo.
    expect(TOUR).toContain('TOUR_STEPS.length');
  });

  it('ubica los atajos en el paso 4, que es su lugar real', () => {
    expect(TOUR_STEPS[3].id).toBe('shortcuts');
    expect(DOC).toContain('**P20 · Guía, paso 4: atajos reales');
    expect(DOC).toContain('avanza tres veces');
    expect(DOC).toContain('al pasar al paso 5 el menú **se cierra solo**');
    expect(DOC).not.toContain('avanza dos veces');
    expect(DOC).not.toContain('P20 · Guía, paso 3');
  });

  it('describe la política actual del clima al ocultar', () => {
    // Ocultar conserva permiso y ciudad; revocar es aparte y explícito.
    expect(DOC).toContain('se conservan** el permiso y la ciudad en esta');
    expect(DOC).toContain('no** debe pedir permiso ni ciudad otra vez en la misma');
    expect(DOC).toContain('Retirar permiso y');
    expect(DOC).toContain('borrar ciudad»');
    expect(DOC).not.toContain('se pide permiso otra vez');
    expect(DOC).not.toContain('si vuelves a abrir');
  });

  it('no pide una versión ya vieja para el cache-busting', () => {
    expect(DOC).not.toContain('acdb574');
    expect(DOC).toContain('?v=<hash>');
  });

  it('incluye los casos nuevos de modo, guía e inspector', () => {
    for (const id of ['P22 · Modo de inicio', 'P23 · Guía de 8 pasos', 'P24 · Inspector en escritorio']) {
      expect(DOC).toContain(id);
    }
  });

  it('el encargo exige que el paso 8 no invente permisos de los demás', () => {
    expect(DOC).toContain('no** dice que los demás solo votan y comentan');
    const plan = TOUR_STEPS.find((step) => step.id === 'plan')!;
    expect(`${plan.title} ${plan.body}`).not.toMatch(/el resto/i);
    expect(`${plan.title} ${plan.body}`).not.toMatch(/solo (vota|comenta)/i);
  });
});
