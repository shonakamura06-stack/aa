import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DayWeatherDetail } from '../src/components/weather/DayWeatherDetail';
import { WeatherAttribution } from '../src/components/weather/WeatherAttribution';
import { normalizeForecast } from '../src/lib/weather/forecast';
import { SANTA_CRUZ, buildForecastPayload } from './weatherFixtures';

const FETCHED_AT = '2026-12-06T14:32:00.000Z';
const TODAY = '2026-12-06';

function bundleFor(nullDays?: Record<number, string[]>) {
  return normalizeForecast(buildForecastPayload({ nullDays }), SANTA_CRUZ, FETCHED_AT)!;
}

describe('detalle del clima (markup)', () => {
  it('muestra resumen, tramos, hora por hora y la fuente con licencia', () => {
    const bundle = bundleFor();
    const html = renderToStaticMarkup(
      <DayWeatherDetail
        date="2026-12-06"
        day={bundle.days.get('2026-12-06') ?? null}
        bundle={bundle}
        todayIso={TODAY}
      />,
    );

    expect(html).toContain('aria-label="Clima del día"');
    expect(html).toContain('Nublado');
    // Los cuatro tramos cubren el día completo, con horas exactas.
    expect(html).toContain('Madrugada');
    expect(html).toContain('00:00–05:59');
    expect(html).toContain('Mañana');
    expect(html).toContain('06:00–11:59');
    expect(html).toContain('Tarde');
    expect(html).toContain('Noche');
    expect(html).toContain('18:00–23:59');
    // El detalle horario cubre el día entero.
    expect(html).toContain('de 00:00 a 23:00');
    // Probabilidad etiquetada como máxima horaria, no como probabilidad del período.
    expect(html).toContain('Máxima probabilidad horaria: 40%');
    expect(html).not.toContain('Lluvia: hasta');
    expect(html).not.toContain('hasta 40%');
    // Agua acumulada solo con tramo completo.
    expect(html).toContain('Agua acumulada: 2.4 mm');
    expect(html).toContain('America/La_Paz');
    expect(html).toContain('https://open-meteo.com/en/licence');
    expect(html).toContain('CC BY 4.0');
    expect(html).toContain('hora de tu dispositivo');
    // Boilerplate de honestidad
    expect(html).toContain('no es la probabilidad de que llueva durante todo el período');
    expect(html).toContain('ni dice cuánta agua va a caer');
    expect(html).toContain('no una garantía');
    expect(html).not.toMatch(/estable/i);
    // Nada de cosas que no tenemos
    expect(html.toLowerCase()).not.toContain('mosquito');
    expect(html.toLowerCase()).not.toContain('alerta oficial');
    expect(html.toLowerCase()).not.toContain('rayos');
  });

  it('con datos incompletos dice "sin dato" y no fabrica ceros', () => {
    const bundle = bundleFor({ 0: ['code', 'tMax', 'prob', 'uv'] });
    const html = renderToStaticMarkup(
      <DayWeatherDetail
        date="2026-12-06"
        day={bundle.days.get('2026-12-06') ?? null}
        bundle={bundle}
        todayIso={TODAY}
      />,
    );
    expect(html).toContain('sin dato');
    expect(html).toContain('Sin descripción del cielo en los datos');
    expect(html).not.toContain('Despejado');
    expect(html).not.toContain('máx 0°');
    // La probabilidad del día falta: no se escribe 0%.
    expect(html).toContain('Máxima probabilidad horaria: sin dato');
    expect(html).toContain('UV máximo: sin dato');
  });

  it('fuera de la ventana de 16 días lo dice sin inventar clima', () => {
    const bundle = bundleFor();
    const html = renderToStaticMarkup(
      <DayWeatherDetail
        date="2027-01-20"
        day={null}
        bundle={bundle}
        todayIso={TODAY}
      />,
    );
    expect(html).toContain('Sin pronóstico para esta fecha');
    expect(html).toContain('el pronóstico cubre 6 – 21 dic 2026');
    expect(html).not.toContain('Hora por hora');
  });

  it('una fecha pasada se marca como pasada, no como "sin datos"', () => {
    const bundle = bundleFor();
    const html = renderToStaticMarkup(
      <DayWeatherDetail date="2026-11-20" day={null} bundle={bundle} todayIso={TODAY} />,
    );
    expect(html).toContain('Esta fecha ya pasó');
  });

  it('con cobertura parcial avisa y no presenta un total falso', () => {
    const bundle = bundleFor();
    const day = bundle.days.get('2026-12-06')!;
    const partial = {
      ...day,
      hourly: day.hourly.map((point) =>
        point.hour === 13 || point.hour === 14 ? { ...point, precipMm: null } : point,
      ),
    };
    const html = renderToStaticMarkup(
      <DayWeatherDetail date="2026-12-06" day={partial} bundle={bundle} todayIso={TODAY} />,
    );
    expect(html).toContain('Agua: sin total (solo 4 de 6 h con dato)');
    // El acumulado falso de la tarde no aparece; los tramos completos siguen mostrando el suyo.
    expect(html).not.toContain('Agua acumulada: 2.4 mm');
  });

  it('la atribución enlaza a Open-Meteo y a la licencia CC BY', () => {
    const html = renderToStaticMarkup(<WeatherAttribution />);
    expect(html).toContain('https://open-meteo.com/');
    expect(html).toContain('https://open-meteo.com/en/licence');
    expect(html).toContain('CC BY 4.0');
  });
});

describe('garantías del calendario', () => {
  const calendarCss = readFileSync(new URL('../src/styles/calendar.css', import.meta.url), 'utf8');
  const gridSource = readFileSync(
    new URL('../src/components/CalendarGrid.tsx', import.meta.url),
    'utf8',
  );
  const toggleSource = readFileSync(
    new URL('../src/components/weather/WeatherToggle.tsx', import.meta.url),
    'utf8',
  );

  it('el emoji del clima no puede capturar el clic (no crea votos)', () => {
    const block = calendarCss.slice(calendarCss.indexOf('.day-weather-emoji'));
    expect(block).toContain('pointer-events: none');
    const emojiMarkup = gridSource.slice(gridSource.indexOf('day-weather-emoji'));
    const span = emojiMarkup.slice(0, emojiMarkup.indexOf('</span>'));
    expect(span).toContain('aria-hidden="true"');
    expect(span).not.toContain('onClick');
    expect(span).not.toContain('role=');
  });

  it('el estilo de mi voto se conserva separado del emoji', () => {
    expect(calendarCss).toContain('.day-my-tag');
    expect(calendarCss).toContain('margin-left: auto');
  });

  it('el botón del clima dice su estado con texto, no solo con color', () => {
    expect(toggleSource).toContain("'Ocultar clima'");
    expect(toggleSource).toContain("'Mostrar clima'");
    expect(toggleSource).toContain('aria-pressed={enabled}');
    expect(toggleSource).toContain('aria-expanded={snapshot.panelOpen}');
  });

  it('nada del lugar del junte se precarga ni se sugiere', () => {
    const contextSource = readFileSync(
      new URL('../src/components/weather/WeatherContext.tsx', import.meta.url),
      'utf8',
    );
    const panelSource = readFileSync(
      new URL('../src/components/weather/WeatherPanel.tsx', import.meta.url),
      'utf8',
    );
    const geocodeSource = readFileSync(
      new URL('../src/lib/weather/geocoding.ts', import.meta.url),
      'utf8',
    );
    for (const source of [contextSource, panelSource]) {
      expect(source).not.toContain('location_hint');
      expect(source).not.toContain('locationHint');
    }
    expect(panelSource).not.toContain('Usar «');
    expect(geocodeSource).not.toContain('cityHintFromJunteLocation');
    // El campo arranca vacío y lo dice.
    expect(panelSource).toContain('El campo');
    expect(panelSource).toContain('empieza vacío a propósito');
    // El aviso deja claro que los dos servicios ven la IP.
    expect(panelSource).toContain('los dos reciben tu dirección IP');
  });

  it('la capa de clima no se dibuja dentro de la cuadrícula de votos', () => {
    // El emoji va en `day-top`, junto al número; los votos y notas siguen intactos.
    expect(gridSource).toContain('className="day-weather-emoji"');
    expect(gridSource).toContain('day-events-wrap');
    expect(gridSource).not.toContain('fetchForecastForLocation');
  });
});
