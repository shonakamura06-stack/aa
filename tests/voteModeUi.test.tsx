import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalendarGrid } from '../src/components/CalendarGrid';
import { DEFAULT_CLICK_MODE } from '../src/lib/voteMode';
import type { CalendarClickMode } from '../src/types';

const WORKSPACE = readFileSync(
  new URL('../src/components/JunteWorkspaceView.tsx', import.meta.url),
  'utf8',
);
const CALENDAR = readFileSync(new URL('../src/components/CalendarGrid.tsx', import.meta.url), 'utf8');

function renderGrid(clickMode: CalendarClickMode) {
  return renderToStaticMarkup(
    <CalendarGrid
      year={2026}
      month={11}
      selectedDate="2026-12-06"
      clickMode={clickMode}
      timeMode="full_day"
      activeSlot="full_day"
      votingLocked={false}
      allowDoubleClickReason
      requireReasonOnUnavailable={false}
      daySummaries={new Map()}
      onPrevMonth={vi.fn()}
      onNextMonth={vi.fn()}
      onJumpToday={vi.fn()}
      onChangeMode={vi.fn()}
      onChangeSlot={vi.fn()}
      onPrimaryDayAction={vi.fn()}
      onDoubleClickDay={vi.fn()}
      onBulkAction={vi.fn(async () => {})}
    />,
  );
}

/** Botón del modo por su texto, para leer sus atributos. */
function modeButton(html: string, label: string): string {
  const chunks = html.split('<button').filter((chunk) => chunk.includes(`>${label}</button>`));
  expect(chunks.length, `no encontré el botón ${label}`).toBeGreaterThan(0);
  return chunks[0];
}

describe('barra de modos: Detalle es el modo de entrada', () => {
  it('el estado inicial del junte es Detalle, no Alternar', () => {
    expect(DEFAULT_CLICK_MODE).toBe('inspect');
    expect(WORKSPACE).toContain('useState<CalendarClickMode>(DEFAULT_CLICK_MODE)');
    expect(WORKSPACE).not.toContain("useState<CalendarClickMode>('cycle')");
  });

  it('al cambiar de junte vuelve a Detalle', () => {
    expect(WORKSPACE).toContain('setClickMode(DEFAULT_CLICK_MODE)');
    expect(WORKSPACE).toMatch(/useEffect\(\(\) => \{\s*setClickMode\(DEFAULT_CLICK_MODE\);\s*\}, \[junteId\]\);/);
  });

  it('el modo no se guarda en el navegador: cada entrada empieza en Detalle', () => {
    // Sin persistencia del modo (ni localStorage ni sessionStorage).
    const modeLines = WORKSPACE.split('\n').filter((line) => line.includes('clickMode'));
    for (const line of modeLines) {
      expect(line).not.toContain('localStorage');
      expect(line).not.toContain('sessionStorage');
    }
    expect(WORKSPACE).not.toContain('click_mode');
  });

  it('con Detalle activo, el botón lo anuncia y los demás no', () => {
    const html = renderGrid('inspect');
    expect(modeButton(html, 'Detalle')).toContain('aria-pressed="true"');
    expect(modeButton(html, 'Detalle')).toContain('is-active');
    for (const other of ['Alternar', '✓ Puedo', '~ Tal vez', '✕ No']) {
      expect(modeButton(html, other)).toContain('aria-pressed="false"');
      expect(modeButton(html, other)).not.toContain('is-active');
    }
  });

  it('los cinco modos siguen disponibles y anuncian su estado', () => {
    const html = renderGrid('available');
    expect(modeButton(html, '✓ Puedo')).toContain('aria-pressed="true"');
    expect(modeButton(html, 'Detalle')).toContain('aria-pressed="false"');
    const bar = html.slice(html.indexOf('data-tour="mode-bar"'));
    for (const label of ['Alternar', '✓ Puedo', '~ Tal vez', '✕ No', 'Detalle']) {
      expect(bar).toContain(label);
    }
  });

  it('la barra de modos explica qué hace Detalle', () => {
    expect(CALENDAR).toContain('Toca cualquier día para ver motivos y votos sin cambiar tu voto');
    expect(CALENDAR).toContain('Cada clic cambia: Puedo → Tal vez → No → Quitar');
  });

  it('el toque del día pasa por una sola decisión y Detalle no escribe', () => {
    expect(WORKSPACE).toContain('resolveDayTap(');
    expect(WORKSPACE).toContain("if (action.kind === 'set')");
    expect(WORKSPACE).toContain("if (action.kind === 'clear')");
    // La rama de inspección sale antes de cualquier escritura.
    const inspectBranch = WORKSPACE.slice(
      WORKSPACE.indexOf("if (clickMode === 'inspect' || effectiveVotingLocked)"),
      WORKSPACE.indexOf('const myVote = daySummaries.get(dateISO)?.myVote ?? null;'),
    );
    expect(inspectBranch).toContain('return;');
    expect(inspectBranch).not.toContain('saveVote');
    expect(inspectBranch).not.toContain('clearVote');
  });
});
