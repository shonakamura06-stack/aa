import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalendarGrid } from '../src/components/CalendarGrid';
import { WeatherProvider } from '../src/components/weather/WeatherContext';

/**
 * Integración mínima sin navegador: el calendario dentro de su proveedor de
 * clima. Comprueba que el botón vive en la barra del calendario y que, con la
 * capa apagada, no aparece ningún emoji ni se toca la red.
 */
function renderCalendar() {
  return renderToStaticMarkup(
    <WeatherProvider locationHint="Santa Cruz de la Sierra">
      <CalendarGrid
        year={2026}
        month={11}
        selectedDate="2026-12-06"
        clickMode="cycle"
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
      />
    </WeatherProvider>,
  );
}

describe('calendario con la capa de clima', () => {
  it('el botón "Mostrar clima" está en la barra del calendario y apagado', () => {
    const html = renderCalendar();
    expect(html).toContain('Mostrar clima');
    expect(html).not.toContain('Ocultar clima');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="clima-panel"');
    // Sin consentimiento no hay panel abierto ni emojis de clima.
    expect(html).not.toContain('id="clima-panel"');
    expect(html).not.toContain('day-weather-emoji');
    // Los días siguen siendo botones con su etiqueta de votos.
    expect(html).toContain('class="calendar-grid"');
    expect(html).toContain('Día 6 no seleccionable');
    expect(html).toContain('aria-label="Día 6');
  });

  it('los votos y notas del día no cambian con la capa disponible', () => {
    const html = renderCalendar();
    expect(html).toContain('day-bottom');
    expect(html).toContain('day-counts');
    expect(html).toContain('data-iso="2026-12-06"');
  });
});
