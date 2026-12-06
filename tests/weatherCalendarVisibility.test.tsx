import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalendarGrid } from '../src/components/CalendarGrid';
import { WeatherProvider } from '../src/components/weather/WeatherContext';
import { WeatherSession } from '../src/lib/weather/session';
import type { WeatherClient } from '../src/lib/weather/client';
import { normalizeForecast, type ForecastBundle } from '../src/lib/weather/forecast';
import type { PlaceResult } from '../src/lib/weather/geocoding';
import { SANTA_CRUZ, buildForecastPayload } from './weatherFixtures';

const FETCHED_AT = '2026-12-06T14:32:00.000Z';
const FETCHED_MS = Date.parse(FETCHED_AT);

function bundleFor(place: PlaceResult): ForecastBundle {
  return normalizeForecast(buildForecastPayload({ days: 3 }), place, FETCHED_AT)!;
}

function makeClient() {
  const searchPlaces = vi.fn(async (_query: string) => [SANTA_CRUZ]);
  const loadForecast = vi.fn(async (place: PlaceResult) => bundleFor(place));
  const clear = vi.fn();
  const client: WeatherClient = { searchPlaces, loadForecast, clear };
  return { client, searchPlaces, loadForecast, clear };
}

/**
 * Trozos de HTML de las celdas del calendario (`data-iso`), que es donde vivía
 * el bug: emoji visible y textos de clima en `title`/`aria-label`.
 */
function dayCells(html: string): string[] {
  return html
    .split('<button')
    .filter((chunk) => chunk.includes('data-iso='))
    .map((chunk) => chunk.split('</button>')[0] ?? chunk);
}

function renderWith(session: WeatherSession) {
  return renderToStaticMarkup(
    <WeatherProvider session={session}>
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

describe('regresión: ocultar el clima limpia el calendario', () => {
  it('encendido → oculto → encendido: no queda ni emoji ni texto accesible mientras está oculto', async () => {
    const { client, loadForecast } = makeClient();
    const session = new WeatherSession({ client, now: () => FETCHED_MS + 60_000 });
    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);

    const visible = renderWith(session);
    // Con la capa encendida hay emoji en la celda y clima en la etiqueta accesible.
    expect(visible).toContain('day-weather-emoji');
    expect(visible).toContain('Clima: Nublado');
    expect(visible).toContain('calendar-weather-credit');
    expect(visible).toContain('Ocultar clima');

    session.hide();
    const hidden = renderWith(session);

    // El bug: los emojis y los textos de clima seguían visibles en las celdas.
    expect(hidden).not.toContain('day-weather-emoji');
    expect(hidden).not.toContain('calendar-weather-credit');
    expect(hidden).not.toContain('Clima:');
    const hiddenCells = dayCells(hidden);
    expect(hiddenCells.length).toBeGreaterThan(20);
    for (const cell of hiddenCells) {
      expect(cell.toLowerCase()).not.toContain('clima');
      expect(cell).not.toContain('☁️');
    }
    // El botón sí cambia de estado y los datos siguen guardados en memoria.
    expect(hidden).toContain('Mostrar clima');
    expect(hidden).toContain('aria-pressed="false"');
    expect(session.getSnapshot().consent).toBe(true);
    expect(session.getSnapshot().place?.name).toBe('Santa Cruz de la Sierra');
    expect(session.getSnapshot().bundle).not.toBeNull();

    session.show();
    const again = renderWith(session);
    expect(again).toContain('day-weather-emoji');
    expect(again).toContain('Clima: Nublado');
    expect(again).toContain('Ocultar clima');
    // Reaparece con la caché: no se repitió la consulta ni el aviso.
    expect(loadForecast).toHaveBeenCalledTimes(1);
    expect(session.getSnapshot().consent).toBe(true);
  });

  it('la revocación borra también lo que se ve en el calendario', async () => {
    const { client, clear, loadForecast } = makeClient();
    const session = new WeatherSession({ client, now: () => FETCHED_MS });
    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);

    session.revoke();
    const html = renderWith(session);

    expect(clear).toHaveBeenCalledTimes(1);
    expect(html).not.toContain('day-weather-emoji');
    expect(html).not.toContain('Clima:');
    expect(html).not.toContain('calendar-weather-credit');
    for (const cell of dayCells(html)) {
      expect(cell.toLowerCase()).not.toContain('clima');
      expect(cell).not.toContain('☁️');
    }
    // Pide permiso otra vez: el aviso está delante.
    expect(html).toContain('Acepto y continúo');
    expect(loadForecast).toHaveBeenCalledTimes(1);
  });

  it('los votos y sus etiquetas no cambian al ocultar el clima', async () => {
    const { client } = makeClient();
    const session = new WeatherSession({ client, now: () => FETCHED_MS });
    session.acceptConsent();
    await session.choosePlace(SANTA_CRUZ);
    session.hide();

    const hidden = renderWith(session);
    expect(hidden).toContain('class="calendar-grid"');
    expect(hidden).toContain('data-iso="2026-12-06"');
    expect(hidden).toContain('day-bottom');
    expect(hidden).toContain('day-counts');
    expect(hidden).toContain('Día 6');
  });
});
