import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import pagesData from '../src/content/pages.json';
import { SITE_NAME, SITE_TAGLINE, SITE_TITLE, SITE_URL } from '../src/lib/site';
import { migrateLegacyStorage } from '../src/lib/storage';

function readProjectFile(relativePath: string): string {
  return readFileSync(new URL(`../${relativePath}`, import.meta.url), 'utf8');
}

/** Storage en memoria con la misma API que usa la app. */
function createMemoryStorage(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    getItem: (key: string) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
    dump: () => Object.fromEntries(map),
  } as Storage & { dump: () => Record<string, string> };
}

describe('marca Fechaya', () => {
  it('expone nombre, eslogan y título canónicos', () => {
    expect(SITE_NAME).toBe('Fechaya');
    expect(SITE_TAGLINE).toBe('Organiza juntes y eventos con tu grupo');
    expect(SITE_TITLE).toBe('Fechaya · Organiza juntes y eventos con tu grupo');
    expect(SITE_URL.startsWith('https://')).toBe(true);
    expect(SITE_URL.endsWith('/')).toBe(false);
  });

  it('no queda la marca anterior en la UI ni en los metadatos', () => {
    const files = [
      'index.html',
      'public/manifest.webmanifest',
      'public/404.html',
      'src/content/pages.json',
      'src/components/AuthView.tsx',
      'src/components/LegalPageView.tsx',
    ];
    for (const file of files) {
      const content = readProjectFile(file);
      expect(/Junte/.test(content), `${file} todavía menciona Junte`).toBe(false);
    }
  });

  it('la nota del nombre anterior vive solo en la página Sobre', () => {
    const about = readProjectFile('src/components/AboutPageView.tsx');
    expect(about).toContain('antes se conocía como Junte');
    expect(readProjectFile('src/components/LegalPageView.tsx')).not.toContain('conocía como Junte');
    expect(readProjectFile('public/404.html')).not.toContain('conocía como Junte');
  });

  it('el manifest declara Fechaya como nombre y nombre corto', () => {
    const manifest = JSON.parse(readProjectFile('public/manifest.webmanifest'));
    expect(manifest.name).toBe('Fechaya');
    expect(manifest.short_name).toBe('Fechaya');
    expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === 'maskable')).toBe(true);
  });

  it('el resto de la app usa el nombre nuevo en el paquete y en package.json', () => {
    expect(JSON.parse(readProjectFile('package.json')).name).toBe('fechaya');
  });

  it('las páginas de contenido llevan la marca en el title', () => {
    for (const page of (pagesData as { landing: { path: string; title: string }[] }).landing) {
      expect(page.title, page.path).toContain('Fechaya');
    }
  });
});

describe('migración de almacenamiento junte* → fechaya*', () => {
  it('renombra las claves heredadas conservando valores', () => {
    const storage = createMemoryStorage({
      'junte-auth-session': '{"access_token":"abc"}',
      'junte_weather_v1:Cochabamba': '{"ts":1}',
      'junte_theme': 'dark',
      'otra_clave': 'intacta',
    });

    const migrated = migrateLegacyStorage(storage);
    const dump = storage.dump();

    expect(migrated).toHaveLength(3);
    expect(dump['fechaya-auth-session']).toBe('{"access_token":"abc"}');
    expect(dump['fechaya_weather_v1:Cochabamba']).toBe('{"ts":1}');
    expect(dump['fechaya_theme']).toBe('dark');
    expect(dump['junte-auth-session']).toBeUndefined();
    expect(dump['otra_clave']).toBe('intacta');
  });

  it('no pisa un valor nuevo ya escrito', () => {
    const storage = createMemoryStorage({
      'junte-auth-session': 'vieja',
      'fechaya-auth-session': 'nueva',
    });

    migrateLegacyStorage(storage);

    expect(storage.getItem('fechaya-auth-session')).toBe('nueva');
    expect(storage.getItem('junte-auth-session')).toBeNull();
  });

  it('es idempotente y tolera almacenamiento nulo', () => {
    const storage = createMemoryStorage({ 'fechaya_theme': 'light' });
    expect(migrateLegacyStorage(storage)).toHaveLength(0);
    expect(migrateLegacyStorage(null)).toHaveLength(0);
  });
});
