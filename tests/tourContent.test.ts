import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOUR_STEPS } from '../src/lib/tourSteps';
import { SHORTCUTS_TOUR_STEP } from '../src/lib/tourShortcuts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const GUIDE = read('../src/components/GuidedTour.tsx');
const WORKSPACE = read('../src/components/JunteWorkspaceView.tsx');
const CALENDAR = read('../src/components/CalendarGrid.tsx');
const PLAN = read('../src/components/PlanHubPanel.tsx');
const BRING = read('../src/components/BringChecklistPanel.tsx');
const SETTINGS = read('../src/components/OwnerSettingsPanel.tsx');

/** Todo el código de componentes, para comprobar que cada ancla existe. */
const COMPONENT_SOURCES = readdirSync(new URL('../src/components', import.meta.url), {
  recursive: true,
  encoding: 'utf8',
})
  .filter((name) => name.endsWith('.tsx'))
  .map((name) => read(`../src/components/${name.split('\\').join('/')}`))
  .join('\n');

const allText = TOUR_STEPS.map((step) => `${step.title} ${step.body}`).join(' ');

describe('guía rápida: contenido real y breve', () => {
  it('mantiene el orden funcional: modos → marcar → detalle → atajos → mejores fechas → invitar → llevar → plan', () => {
    expect(TOUR_STEPS.map((step) => step.id)).toEqual([
      'modes',
      'calendar',
      'detail',
      'shortcuts',
      'best-dates',
      'share',
      'bring',
      'plan',
    ]);
  });

  it('conserva el paso de atajos que abre el menú real', () => {
    expect(TOUR_STEPS.some((step) => step.id === SHORTCUTS_TOUR_STEP)).toBe(true);
    const shortcuts = TOUR_STEPS.find((step) => step.id === 'shortcuts')!;
    expect(shortcuts.alsoSelectors).toContain('[data-tour="shortcuts-menu"]');
    expect(shortcuts.body).toContain('Todos los sábados');
    expect(shortcuts.body).toContain('Limpiar mis votos');
  });

  it('explica que se entra en Detalle y cómo se elige un modo de voto', () => {
    const modes = TOUR_STEPS[0];
    expect(modes.body).toContain('«Detalle»');
    expect(modes.body.toLowerCase()).toContain('no cambia votos');
    expect(modes.body).toContain('Puedo');
    expect(modes.body).toContain('Tal vez');
    expect(modes.body).toContain('No');
    expect(modes.body).toContain('Alternar');
  });

  it('explica los tres estados y que se puede arrastrar y deshacer', () => {
    const mark = TOUR_STEPS.find((step) => step.id === 'calendar')!;
    expect(mark.body).toContain('Puedo');
    expect(mark.body).toContain('Tal vez');
    expect(mark.body).toContain('No');
    expect(mark.body.toLowerCase()).toContain('arrastrar');
    expect(mark.body.toLowerCase()).toContain('quitar');
  });

  it('no promete arrastrar en los modos donde el código no lo permite', () => {
    const mark = TOUR_STEPS.find((step) => step.id === 'calendar')!;
    // Arrastre: solo Puedo y Tal vez; con No, únicamente sin motivo obligatorio.
    expect(mark.body).toContain('Puedes arrastrar con Puedo o Tal vez');
    expect(mark.body).toContain('con No, solo si no se pide motivo');
    // Alternar sigue siendo toque a toque y Detalle no vota.
    expect(mark.body).toMatch(/«Alternar» se marca día por día/);
    expect(mark.body).toContain('«Detalle» no vota');
    // El código lo confirma: el arrastre excluye Alternar, Detalle y el motivo obligatorio.
    const dragBlock = CALENDAR.slice(
      CALENDAR.indexOf('const canDragPaint'),
      CALENDAR.indexOf('useEffect', CALENDAR.indexOf('const canDragPaint')),
    );
    expect(dragBlock).toContain("clickMode === 'available'");
    expect(dragBlock).toContain("clickMode === 'maybe'");
    expect(dragBlock).toContain("clickMode === 'unavailable' && !requireReasonOnUnavailable");
    expect(dragBlock).not.toContain("clickMode === 'cycle'");
    expect(dragBlock).not.toContain("clickMode === 'inspect'");
  });

  it('explica revisar sin votar quién puede y las notas', () => {
    const detail = TOUR_STEPS.find((step) => step.id === 'detail')!;
    expect(detail.body.toLowerCase()).toContain('no cambias tu voto');
    expect(detail.body).toContain('notas');
    expect(detail.body).toContain('quién puede');
  });

  it('explica las mejores fechas sin prometer que vota sola', () => {
    const best = TOUR_STEPS.find((step) => step.id === 'best-dates')!;
    expect(best.body).toContain('Mejores fechas');
    expect(best.body).toContain('quórum');
    expect(best.body.toLowerCase()).toContain('no vota por nadie');
  });

  it('explica cómo invitar con cuenta y sin inventar invitados anónimos', () => {
    const share = TOUR_STEPS.find((step) => step.id === 'share')!;
    expect(share.body).toContain('Copiar enlace');
    expect(share.body).toContain('WhatsApp');
    expect(share.body).toContain('cuenta gratuita');
    expect(share.body).toContain('no hay invitados anónimos');
  });

  it('enmarca Plan y los permisos del organizador según lo que existe', () => {
    const plan = TOUR_STEPS.find((step) => step.id === 'plan')!;
    for (const word of ['Encuestas', 'Vaquita', 'Tareas', 'Notas']) {
      expect(plan.body).toContain(word);
    }
    expect(plan.body).toContain('«Confirmar este día…»');
    expect(plan.body).toContain('«Ajustes»');
    expect(plan.body).toContain('Si organizas');
    // Describe lo que el organizador sí puede hacer, con nombres reales.
    for (const word of ['fechas', 'horario', 'lugar', 'quórum', 'cerrar la votación']) {
      expect(plan.body).toContain(word);
    }
    expect(SETTINGS).toContain('Quórum');
    expect(SETTINGS).toContain('Cerrar votación');
    // Nombres reales en la app.
    expect(PLAN).toContain('Encuestas');
    expect(PLAN).toContain('Vaquita');
    expect(PLAN).toContain('Tareas');
    expect(PLAN).toContain('Notas');
    expect(WORKSPACE).toContain('Confirmar este día…');
    expect(WORKSPACE).toContain("switchTab('settings')");
  });

  it('no dice que los demás solo votan y comentan', () => {
    // Frase falsa retirada: el grupo también participa en Llevar y Plan.
    for (const phrase of [
      'el resto solo vota',
      'solo vota y comenta',
      'los demás solo votan',
      'los demás solo pueden votar',
      'resto solo comenta',
    ]) {
      expect(allText.toLowerCase(), `frase no permitida: ${phrase}`).not.toContain(phrase);
    }
    const plan = TOUR_STEPS.find((step) => step.id === 'plan')!;
    expect(plan.body).not.toMatch(/\bresto\b/i);
    // Tampoco se inventan permisos de los demás: no se habla por ellos.
    expect(plan.body).not.toMatch(/no pueden|solo pueden|no tienen acceso/i);
  });

  it('no promete Google, cuentas anónimas ni funciones que no existen', () => {
    expect(allText.toLowerCase()).not.toContain('google');
    expect(allText.toLowerCase()).not.toContain('sin cuenta');
    expect(allText.toLowerCase()).not.toContain('invitado anónimo');
    expect(allText.toLowerCase()).not.toContain('itinerario');
    // Lo que sí se nombra existe en el código.
    expect(CALENDAR).toContain('Alternar');
    expect(CALENDAR).toContain('dataTour="shortcuts-menu"');
    expect(CALENDAR).toContain('Detalle');
    expect(WORKSPACE).toContain('Mejores fechas');
    expect(WORKSPACE).toContain('Copiar enlace');
    expect(WORKSPACE).toContain('WhatsApp');
    expect(BRING).toContain('Vaquita');
  });

  it('cada paso es breve y tiene título y cuerpo', () => {
    for (const step of TOUR_STEPS) {
      expect(step.title.length).toBeGreaterThan(4);
      expect(step.title.length).toBeLessThanOrEqual(60);
      expect(step.body.length).toBeGreaterThan(40);
      expect(step.body.length).toBeLessThanOrEqual(260);
      expect(step.body.trim().endsWith('.')).toBe(true);
    }
  });

  it('cada ancla existe de verdad en los componentes', () => {
    const anchors = TOUR_STEPS.flatMap((step) => [step.selector, ...(step.alsoSelectors ?? [])]);
    for (const anchor of anchors) {
      const match = anchor.match(/\[data-tour="([^"]+)"\]/);
      expect(match, `ancla con formato inesperado: ${anchor}`).not.toBeNull();
      const value = match![1];
      // Algunos anclajes se pasan como prop (`dataTour="..."`, p. ej. el menú
      // de atajos que se dibuja en un portal).
      const present =
        COMPONENT_SOURCES.includes(`data-tour="${value}"`) ||
        COMPONENT_SOURCES.includes(`dataTour="${value}"`);
      expect(present, `falta el anclaje data-tour="${value}"`).toBe(true);
    }
  });

  it('los pasos con ancla de escritorio y móvil la tienen en los dos lados', () => {
    // Misma ancla en las pestañas de escritorio y en las sub-pestañas móviles.
    expect(WORKSPACE.match(/data-tour="side-tabs"/g)).toHaveLength(2);
    // Plan y Llevar existen en la barra superior y en la barra inferior móvil.
    expect(WORKSPACE.match(/data-tour="plan-tab"/g)).toHaveLength(2);
    expect(WORKSPACE.match(/data-tour="bring-tab"/g)).toHaveLength(2);
  });
});

describe('guía rápida: navegación y no bloqueo', () => {
  it('muestra progreso real y un punto por paso', () => {
    expect(GUIDE).toContain('Paso {stepIndex + 1} de {TOUR_STEPS.length}');
    expect(GUIDE).toContain('TOUR_STEPS.map((s, idx)');
  });

  it('conserva atrás, siguiente, saltar y cierre', () => {
    expect(GUIDE).toContain('Saltar ✕');
    expect(GUIDE).toContain('Atrás');
    expect(GUIDE).toContain('Siguiente →');
    expect(GUIDE).toContain('¡Entendido!');
    expect(GUIDE).toContain('onClose()');
  });

  it('sigue sin bloquear la app y admite teclado', () => {
    expect(GUIDE).toContain('aria-modal="false"');
    expect(GUIDE).toContain("e.key === 'ArrowRight'");
    expect(GUIDE).toContain("e.key === 'ArrowLeft'");
    expect(GUIDE).toContain("e.key === 'Escape'");
    expect(GUIDE).toContain('tour-backdrop-click');
  });

  it('no emite votos ni modifica datos por su cuenta', () => {
    expect(GUIDE).not.toContain('saveVote');
    expect(GUIDE).not.toContain('clearVote');
    expect(GUIDE).not.toContain('setConfirmedDate');
    expect(GUIDE).not.toContain('supabase');
    for (const step of TOUR_STEPS) {
      expect(step.body).not.toMatch(/marca por ti|vota por ti/i);
    }
  });

  it('la guía se abre sola solo la primera vez y se puede reabrir', () => {
    expect(WORKSPACE).toContain('shouldAutoOpenTour');
    expect(WORKSPACE).toContain('markTourSeen');
    // Reabrir desde el menú "Más" sigue disponible.
    expect(WORKSPACE).toContain('setTourOpen(true)');
  });
});
