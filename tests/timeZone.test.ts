import { describe, expect, it } from 'vitest';
import {
  endsNextDay,
  formatScheduleForViewer,
  formatTimeRange,
  isValidTime,
  localEquivalence,
  normalizeTime,
  parseTimeToMinutes,
  referenceDateISO,
  viewerTimeZone,
} from '../src/lib/timeZone';

describe('horas: validación y rango', () => {
  it('acepta solo HH:MM de 00:00 a 23:59', () => {
    expect(isValidTime('20:00')).toBe(true);
    expect(isValidTime('00:00')).toBe(true);
    expect(isValidTime('23:59')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
    expect(isValidTime('7:30')).toBe(false);
    expect(isValidTime('20:60')).toBe(false);
    expect(isValidTime('')).toBe(false);
    expect(isValidTime(null)).toBe(false);
    expect(normalizeTime(' 20:00 ')).toBe('20:00');
    expect(parseTimeToMinutes('20:30')).toBe(1230);
  });

  it('un fin menor que el inicio significa día siguiente', () => {
    expect(endsNextDay('22:00', '02:00')).toBe(true);
    expect(endsNextDay('20:00', '23:30')).toBe(false);
    expect(endsNextDay('20:00', null)).toBe(false);
    expect(formatTimeRange('22:00', '02:00')).toBe('22:00 – 02:00 (día siguiente)');
    expect(formatTimeRange('20:00', '23:30')).toBe('20:00 – 23:30');
    expect(formatTimeRange('20:00', null)).toBe('20:00');
    expect(formatTimeRange(null, '23:30')).toBe('hasta 23:30');
    expect(formatTimeRange(null, null)).toBeNull();
  });
});

describe('equivalencia local: solo cuando hay zona y es distinta', () => {
  it('convierte La Paz → Madrid y no repite cuando la zona es la misma', () => {
    const madrid = localEquivalence('2026-12-19', '20:00', 'America/La_Paz', 'Europe/Madrid');
    expect(madrid?.place).toBe('20:00');
    expect(madrid?.local).toBe('01:00');

    const same = localEquivalence('2026-12-19', '20:00', 'America/La_Paz', 'America/La_Paz');
    expect(same?.place).toBe('20:00');
    expect(same?.local).toBeNull();
  });

  it('sin zona del lugar no inventa nada', () => {
    expect(localEquivalence('2026-12-19', '20:00', null, 'Europe/Madrid')).toBeNull();
    expect(localEquivalence('2026-12-19', '20:00', 'Zona/Inventada', 'Europe/Madrid')).toBeNull();
    expect(localEquivalence(null, '20:00', 'America/La_Paz', 'Europe/Madrid')).toBeNull();
  });

  it('tolera zonas del navegador desconocidas sin inventar equivalencia', () => {
    const result = localEquivalence('2026-12-19', '20:00', 'America/La_Paz', 'No/Existe');
    expect(result?.place).toBe('20:00');
    expect(result?.local).toBeNull();
  });

  it('arma el texto de la interfaz con etiqueta y equivalencia', () => {
    const view = formatScheduleForViewer({
      dateISO: '2026-12-19',
      start: '20:00',
      end: '23:30',
      placeZone: 'America/La_Paz',
      placeLabel: 'Santa Cruz de la Sierra',
      viewerZone: 'Europe/Madrid',
    });
    expect(view?.place).toBe('20:00 – 23:30 (Santa Cruz de la Sierra)');
    expect(view?.local).toBe('01:00 en tu hora');

    const sinZona = formatScheduleForViewer({
      start: '20:00',
      placeZone: null,
      viewerZone: 'Europe/Madrid',
    });
    expect(sinZona?.place).toBe('20:00');
    expect(sinZona?.local).toBeNull();
  });

  it('la fecha de referencia para el fin que cruza medianoche avanza un día', () => {
    expect(referenceDateISO({ confirmed_date: '2026-12-31', endsNextDay: true })).toBe('2027-01-01');
    expect(referenceDateISO({ date_range_start: '2026-12-10' })).toBe('2026-12-10');
    expect(referenceDateISO({})).toBeNull();
  });

  it('expone una zona de navegador válida o null', () => {
    const zone = viewerTimeZone();
    if (zone !== null) {
      expect(() => new Intl.DateTimeFormat('en-US', { timeZone: zone })).not.toThrow();
    }
  });
});
