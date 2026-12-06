import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildWhatsAppShareText } from '../src/lib/security';
import type { Fechaya } from '../src/types';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const MODAL = read('../src/components/ShareConfirmedModal.tsx');
const WORKSPACE = read('../src/components/JunteWorkspaceView.tsx');
const CONFIRM = read('../src/components/ConfirmDateModal.tsx');
const CSS = read('../src/styles/app.css');

const JUNTE: Fechaya = {
  id: '11111111-1111-4111-8111-111111111111',
  owner_id: '22222222-2222-4222-8222-222222222222',
  title: 'Asado del sábado',
  description: 'Cumple de Ana',
  time_hint: 'Desde las 20:00',
  location_hint: 'Quinta Norte',
  location_address: 'Av. Busch #412, portón negro',
  location_url: 'https://maps.google.com/?q=quinta',
  photos_url: '',
  bring_title: 'Qué llevar',
  bring_everyone_title: 'Para todos',
  invite_code: 'abc123abc123abc123abc123',
  allow_member_share_invite: true,
  allow_member_bring_items: true,
  date_range_start: '2026-12-10',
  date_range_end: '2026-12-20',
  allowed_weekdays: [6],
  red_on_any_unavailable: true,
  require_reason_on_unavailable: false,
  allow_double_click_reason: true,
  voting_locked: true,
  time_mode: 'full_day',
  quorum_mode: 'strict',
  quorum_value: 0,
  voting_deadline: null,
  confirmed_date: '2026-12-19',
  confirmed_time: '20:30',
  confirmed_note: 'Llegar 15 minutos antes',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

describe('mensaje de WhatsApp: datos útiles y sin inventos', () => {
  it('incluye fecha, hora, lugar, dirección, mapa y enlace del junte', () => {
    const msg = buildWhatsAppShareText(
      JUNTE,
      'https://fechaya.vercel.app/j/abc123abc123abc123abc123',
      'Sábado, 19 de diciembre',
      [{ label: 'Carbón', note: '2 bolsas' }],
      'Confirmar asistencia',
    );
    expect(msg).toContain('Día: Sábado, 19 de diciembre · 20:30');
    expect(msg).toContain('Lugar: Quinta Norte');
    expect(msg).toContain('Dirección: Av. Busch #412, portón negro');
    expect(msg).toContain('Mapa: https://maps.google.com/?q=quinta');
    expect(msg).toContain('Confirmar asistencia');
    expect(msg).toContain('https://fechaya.vercel.app/j/abc123abc123abc123abc123');
  });

  it('no agrega líneas vacías cuando no hay dirección ni mapa', () => {
    const msg = buildWhatsAppShareText(
      { ...JUNTE, location_address: '', location_url: '' },
      'https://fechaya.vercel.app/j/abc123abc123abc123abc123',
      'Sábado, 19 de diciembre',
    );
    expect(msg).not.toContain('Dirección:');
    expect(msg).not.toContain('Mapa:');
  });
});

describe('compartir: imagen y mensaje por separado, sin prometer de más', () => {
  it('muestra el mensaje exacto antes de enviarlo', () => {
    expect(MODAL).toContain('Mensaje que se enviará');
    expect(MODAL).toContain('share-text-preview');
    expect(CSS).toContain('.share-text-preview');
  });

  it('explica que WhatsApp no adjunta imagen y texto en el mismo envío', () => {
    expect(MODAL).toContain('no permite adjuntar imagen y texto en el mismo envío');
  });

  it('comparte solo el archivo y copia el texto aparte', () => {
    expect(MODAL).toContain('await navigator.share({ title: junte.title, files: [file] })');
    expect(MODAL).not.toContain('text: shareText');
    expect(MODAL).toContain('const copied = await copyShareText()');
    expect(MODAL).toContain('El mensaje quedó copiado');
  });

  it('avisa cuando el enlace está revocado en vez de inventar uno', () => {
    expect(MODAL).toContain('no tiene enlace de invitación activo');
    expect(MODAL).toMatch(/saldrá sin\s+enlace/);
  });

  it('la descarga sigue funcionando si el navegador no comparte archivos', () => {
    expect(MODAL).toContain('Este navegador no comparte archivos');
    expect(MODAL).toContain('handleDownloadPng');
  });
});

describe('confirmar el día lleva a compartirlo', () => {
  it('al confirmar se cierra el modal y se abre la tarjeta', () => {
    expect(WORKSPACE).toContain('setConfirmModalDate(null);');
    expect(WORKSPACE).toContain('setShareModalOpen(true);');
    const fn = WORKSPACE.slice(
      WORKSPACE.indexOf('onConfirm={async (time, loc, note, address, locUrl, schedule)'),
      WORKSPACE.indexOf('onClose={() => setConfirmModalDate(null)}'),
    );
    expect(fn.indexOf('await handleConfirmDateSubmit')).toBeLessThan(
      fn.indexOf('setShareModalOpen(true)'),
    );
  });

  it('la etiqueta de tiempo no dice «final» y avisa de lo que pasa al confirmar', () => {
    expect(CONFIRM).toContain('Inicio');
    expect(CONFIRM).not.toContain('Hora final');
    expect(CONFIRM).toContain('se cierra la votación para todo el grupo');
    expect(CONFIRM).toContain('se abre la tarjeta para');
  });

  it('el menú ya no promete solo un PNG', () => {
    expect(WORKSPACE).toContain('Compartir tarjeta y mensaje');
    expect(WORKSPACE).not.toContain('Descargar tarjeta PNG');
  });
});
