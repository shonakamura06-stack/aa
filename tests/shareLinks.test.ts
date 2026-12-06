import { describe, expect, it } from 'vitest';
import { buildWhatsAppShareUrl } from '../src/lib/shareLinks';
import { buildInviteUrl, buildWhatsAppShareText } from '../src/lib/security';
import type { Fechaya } from '../src/types';

const JUNTE = {
  id: 'p1',
  title: 'Asado del sábado',
  description: 'Traer abrigo',
  invite_code: '0123456789abcdef01234567',
  confirmed_date: null,
  time_hint: '20:00',
  location_hint: 'Zona Norte',
} as unknown as Fechaya;

const CODE = '0123456789abcdef01234567';

describe('buildWhatsAppShareUrl', () => {
  it('apunta a wa.me con el texto codificado y sin destinatario', () => {
    const url = buildWhatsAppShareUrl('Hola mundo');
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(url).not.toContain('phone=');
    expect(url).toContain('Hola%20mundo');
  });

  it('el texto viaja intacto (saltos de línea, acentos, emoji, % y &)', () => {
    const text = '*Asado* — sábado 20:00\nMarca aquí:\nhttps://fechaya.vercel.app/j/abc?x=1&y=2 🎉 100%';
    const url = buildWhatsAppShareUrl(text);
    expect(decodeURIComponent(url.split('text=')[1])).toBe(text);
    expect(url).not.toContain('\n');
    expect(url.match(/%26/g)?.length).toBe(1);
  });
});

describe('enlace de invitación y mensaje', () => {
  it('buildInviteUrl arma una URL absoluta con el código', () => {
    const url = buildInviteUrl(CODE);
    expect(url).toMatch(/^https:\/\//);
    expect(url.endsWith(`/j/${CODE}`)).toBe(true);
  });

  it('el mensaje de compartir incluye título y enlace absoluto', () => {
    const url = buildInviteUrl(CODE);
    const text = buildWhatsAppShareText(JUNTE, url);
    expect(text).toContain('*Asado del sábado*');
    expect(text).toContain(url);
    expect(text).toContain('Marca qué días puedes aquí:');
  });

  it('el enlace dentro del mensaje sobrevive a la codificación de wa.me', () => {
    const url = buildInviteUrl(CODE);
    const text = buildWhatsAppShareText(JUNTE, url);
    const wa = buildWhatsAppShareUrl(text);
    const restored = decodeURIComponent(wa.split('text=')[1]);
    expect(restored).toBe(text);
    expect(restored).toContain(url);
  });
});
