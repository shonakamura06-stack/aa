import { describe, expect, it } from 'vitest';
import {
  buildGeocodeUrl,
  cityHintFromJunteLocation,
  normalizeGeocodeResults,
  sanitizeCityQuery,
} from '../src/lib/weather/geocoding';

describe('sanitizeCityQuery', () => {
  it('acepta nombres de ciudad normales', () => {
    expect(sanitizeCityQuery('Santa Cruz de la Sierra')).toBe('Santa Cruz de la Sierra');
    expect(sanitizeCityQuery('  La   Paz ')).toBe('La Paz');
    expect(sanitizeCityQuery('Sucre')).toBe('Sucre');
    expect(sanitizeCityQuery("O'Higgins")).toBe("O'Higgins");
  });

  it('rechaza direcciones con números, enlaces o marcas de calle', () => {
    expect(sanitizeCityQuery('Av. Moscú 123')).toBeNull();
    expect(sanitizeCityQuery('Calle 4 #12-34')).toBeNull();
    expect(sanitizeCityQuery('https://maps.app.goo.gl/abc')).toBeNull();
    expect(sanitizeCityQuery('Casa de Ana, 2do piso')).toBeNull();
    expect(sanitizeCityQuery('Zona Sur, calle Los Olivos')).toBeNull();
    expect(sanitizeCityQuery('frente a la plaza')).toBeNull();
    expect(sanitizeCityQuery('a@b.com')).toBeNull();
  });

  it('rechaza textos que no son un nombre (muy largos o con muchas palabras)', () => {
    expect(sanitizeCityQuery('')).toBeNull();
    expect(sanitizeCityQuery('a')).toBeNull();
    expect(sanitizeCityQuery('x'.repeat(80))).toBeNull();
    expect(
      sanitizeCityQuery('nos vemos en la casa de la abuela el sábado temprano'),
    ).toBeNull();
  });

  it('limpia saltos de línea y tabulaciones', () => {
    expect(sanitizeCityQuery('Santa\nCruz\tde la Sierra')).toBe('Santa Cruz de la Sierra');
  });
});

describe('cityHintFromJunteLocation', () => {
  it('ofrece sugerencia cuando el lugar es solo una ciudad', () => {
    expect(cityHintFromJunteLocation('Santa Cruz de la Sierra')).toEqual({
      city: 'Santa Cruz de la Sierra',
      reason: 'clean',
    });
  });

  it('toma el último tramo limpio de un texto compuesto', () => {
    expect(cityHintFromJunteLocation('Casa de Ana, Cochabamba')).toEqual({
      city: 'Cochabamba',
      reason: 'clean',
    });
  });

  it('no ofrece nada si hay dirección, números o texto libre', () => {
    expect(cityHintFromJunteLocation('Av. Moscú 123, Santa Cruz')).toEqual({
      city: null,
      reason: 'address-or-free-text',
    });
    expect(cityHintFromJunteLocation('frente a la plaza principal')).toEqual({
      city: null,
      reason: 'address-or-free-text',
    });
  });

  it('distingue el junte sin lugar', () => {
    expect(cityHintFromJunteLocation('').reason).toBe('empty');
    expect(cityHintFromJunteLocation(null).reason).toBe('empty');
    expect(cityHintFromJunteLocation(undefined).city).toBeNull();
  });
});

describe('buildGeocodeUrl', () => {
  it('solo manda el nombre de la ciudad y los parámetros fijos', () => {
    const url = new URL(buildGeocodeUrl('Santa Cruz de la Sierra'));
    expect(url.origin + url.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search');
    expect([...url.searchParams.keys()].sort()).toEqual(['count', 'format', 'language', 'name']);
    expect(url.searchParams.get('name')).toBe('Santa Cruz de la Sierra');
    expect(url.searchParams.get('count')).toBe('6');
  });
});

describe('normalizeGeocodeResults', () => {
  const payload = {
    results: [
      {
        id: 3904906,
        name: 'Santa Cruz de la Sierra',
        latitude: -17.78629,
        longitude: -63.18117,
        country_code: 'BO',
        country: 'Bolivia',
        admin1: 'Departamento de Santa Cruz',
        timezone: 'America/La_Paz',
        population: 1831434,
      },
      {
        id: 2511179,
        name: 'Santa Cruz de la Sierra',
        latitude: 39.33635,
        longitude: -5.84561,
        country_code: 'ES',
        country: 'España',
        admin1: 'Comunidad Autónoma de Extremadura',
        admin2: 'Provincia de Cáceres',
        timezone: 'Europe/Madrid',
        population: 311,
      },
    ],
  };

  it('conserva provincia y país para distinguir homónimas', () => {
    const places = normalizeGeocodeResults(payload);
    expect(places).toHaveLength(2);
    expect(places[0].label).toBe('Santa Cruz de la Sierra, Departamento de Santa Cruz, Bolivia');
    expect(places[1].label).toBe(
      'Santa Cruz de la Sierra, Comunidad Autónoma de Extremadura, España',
    );
    expect(places[1].admin2).toBe('Provincia de Cáceres');
    expect(places[0].timezone).toBe('America/La_Paz');
    expect(places[0].id).toBe('-17.7863,-63.1812');
  });

  it('deduplica por coordenadas y descarta resultados incompletos', () => {
    const places = normalizeGeocodeResults({
      results: [
        { name: 'Duplicada', latitude: -17.78629, longitude: -63.18117 },
        { name: 'Duplicada', latitude: -17.78629, longitude: -63.18117 },
        { name: 'Sin coords' },
        { latitude: 1, longitude: 2 },
      ],
    });
    expect(places).toHaveLength(1);
    expect(places[0].label).toBe('Duplicada');
  });

  it('devuelve lista vacía si la respuesta no tiene resultados', () => {
    expect(normalizeGeocodeResults({})).toEqual([]);
    expect(normalizeGeocodeResults({ results: [] })).toEqual([]);
    expect(normalizeGeocodeResults(null)).toEqual([]);
    expect(normalizeGeocodeResults('texto')).toEqual([]);
  });
});
