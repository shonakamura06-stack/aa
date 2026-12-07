import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildIcsCalendarFile, buildWhatsAppShareText } from '../src/lib/security';
import { BASE } from './scheduleExportFixture';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

const MIGRATION = read('../supabase/migrations/016_schedule_and_moments.sql');
const WRAPPER = read('../supabase/migrations/017_create_junte_with_schedule.sql');
const CARD = read('../src/components/MomentsCard.tsx');
const CREATE = read('../src/components/CreateJunteModal.tsx');
const CONFIRM = read('../src/components/ConfirmDateModal.tsx');
const WORKSPACE = read('../src/components/JunteWorkspaceView.tsx');
const INVITE = read('../src/components/InviteLandingView.tsx');
const API = read('../src/lib/api.ts');
const CARD_RENDER = read('../src/lib/inviteCard.ts');
const SHARE_MODAL = read('../src/components/ShareConfirmedModal.tsx');

describe('base de datos: horario y momentos, aditivo', () => {
  it('agrega columnas nullable sin tocar las viejas', () => {
    expect(MIGRATION).toContain('ADD COLUMN IF NOT EXISTS starts_at time NULL');
    expect(MIGRATION).toContain('ADD COLUMN IF NOT EXISTS ends_at time NULL');
    expect(MIGRATION).toContain('ADD COLUMN IF NOT EXISTS place_timezone text NULL');
    expect(MIGRATION).toContain('ADD COLUMN IF NOT EXISTS place_label text NULL');
    expect(MIGRATION).not.toMatch(/DROP COLUMN/i);
    // Sin relleno masivo: el único UPDATE vive dentro de set_junte_schedule.
    expect(MIGRATION.match(/UPDATE public\.juntes/g)?.length).toBe(1);
  });

  it('los momentos se leen por RLS de integrante y se escriben solo por RPC', () => {
    expect(MIGRATION).toContain('CREATE POLICY moments_select_member');
    expect(MIGRATION).toContain('m.user_id = auth.uid()');
    // Solo una política (SELECT); nada de INSERT/UPDATE/DELETE directos.
    expect(MIGRATION.match(/CREATE POLICY/g)?.length).toBe(1);
    expect(MIGRATION).toContain('upsert_junte_moment');
    expect(MIGRATION).toContain('delete_junte_moment');
    expect(MIGRATION).not.toMatch(/GRANT (INSERT|UPDATE|DELETE)/i);
  });

  it('el organizador manda y el creador conserva sus derechos', () => {
    expect(MIGRATION).toContain('v_created_by <> v_uid AND v_owner <> v_uid');
    expect(MIGRATION).toContain('RAISE EXCEPTION');
    expect(MIGRATION).toContain("ERRCODE = '42501'");
    expect(MIGRATION).toContain('30 momentos');
    expect(MIGRATION).toContain("'junte-moment:' || v_uid::text, 60, 3600");
  });

  it('solo el organizador cambia el horario', () => {
    expect(MIGRATION).toContain('Solo quien organiza puede cambiar el horario');
    expect(MIGRATION).toContain('junte-schedule:');
    expect(MIGRATION).toContain('p_starts_at = p_ends_at');
  });

  it('crear con horario es una sola transacción', () => {
    expect(WRAPPER).toContain('public.create_junte(');
    expect(WRAPPER).toContain('public.set_junte_schedule(');
    expect(WRAPPER).toContain('RETURNS public.juntes');
    expect(WRAPPER).not.toMatch(/COMMIT/i);
  });

  it('la portada pública solo expone horario y momentos', () => {
    expect(MIGRATION).toContain('get_junte_public_schedule');
    expect(MIGRATION).toContain("'moments'");
    const fn = MIGRATION.slice(
      MIGRATION.indexOf('CREATE OR REPLACE FUNCTION public.get_junte_public_schedule'),
    );
    expect(fn).not.toContain('owner_id');
    expect(fn).not.toContain('location_url');
  });
});

describe('aplicación: crear, confirmar y mostrar', () => {
  it('al crear se piden inicio, fin y zona, con aviso de privacidad', () => {
    expect(CREATE).toContain('lookupPlaceZone');
    expect(CREATE).toContain('Al buscar se envía el nombre de la ciudad a Open-Meteo');
    expect(CREATE).toContain('starts_at: isValidTime(startsAt) ? startsAt : null');
    expect(CREATE).toContain('ends_at: isValidTime(endsAt) ? endsAt : null');
    expect(CREATE).toContain('Si el fin es antes del inicio, el evento termina al día siguiente.');
  });

  it('al confirmar se ajustan las horas y se guarda el horario aparte', () => {
    expect(CONFIRM).toContain('schedule: {');
    expect(CONFIRM).toContain('starts_at: isValidTime(time) ? time.trim() : null');
    expect(WORKSPACE).toContain('setJunteSchedule(junte.id, schedule)');
    expect(WORKSPACE).toContain('La fecha se confirmó, pero el horario no se pudo guardar');
  });

  it('el dueño puede editar todos y cada cual los suyos', () => {
    expect(CARD).toContain('const canEdit = isOwner || moment.created_by === currentUserId;');
    expect(CARD).toContain('no son franjas de voto');
    expect(CARD).toContain('upsertJunteMoment');
    expect(CARD).toContain('deleteJunteMoment');
    expect(CARD).not.toContain('service_role');
  });

  it('los momentos se ven en detalle, resumen, calendario y portada', () => {
    expect(WORKSPACE).toContain('<MomentsCard');
    expect(WORKSPACE).toContain('buildIcsCalendarFile(junte, momentLines)');
    expect(WORKSPACE).toContain('buildGoogleCalendarUrl(junte, momentLines)');
    expect(WORKSPACE).toContain('buildFullEventWhatsAppSummary');
    expect(INVITE).toContain('schedule.moments');
    expect(API).toContain('getJuntePublicSchedule');
  });

  it('la app usa las columnas nuevas al leer el junte', () => {
    expect(API).toContain('starts_at, ends_at, place_timezone, place_label');
    expect(API).toContain('moments: (momentsRes.data ?? [])');
  });
});

describe('tarjeta PNG: unos pocos momentos y «y más»', () => {
  it('la tarjeta usa el recorte con límite y el resumen de los que no entran', () => {
    expect(CARD_RENDER).toContain('layoutCardMoments');
    expect(CARD_RENDER).toContain("'MOMENTOS'");
    expect(CARD_RENDER).toContain('momentLayout.moreLabel');
    expect(CARD_RENDER).toContain('MAX_CARD_HEIGHT');
    expect(CARD_RENDER).not.toContain('moments.length > MAX');
  });

  it('el modal le pasa los momentos al lienzo y re-renderiza si cambian', () => {
    expect(SHARE_MODAL).toContain('moments: latestDataRef.current.moments');
    expect(SHARE_MODAL).toMatch(/momentsSig[\s\S]{0,140}closingNote/);
  });

  it('el detalle, WhatsApp y el calendario conservan TODOS los momentos', () => {
    const all = Array.from({ length: 6 }, (_, index) => ({
      at_time: `2${index}:00:00`,
      title: `Momento ${index}`,
      note: `Nota ${index}`,
    }));
    const ics = buildIcsCalendarFile({ ...BASE }, all) ?? '';
    const text = buildWhatsAppShareText(
      { ...BASE },
      'https://fechaya.vercel.app/j/abc123abc123abc123abc123',
      'Sábado, 19 de diciembre',
      [],
      '',
      all,
    );
    // El .ics se pliega cada 75 octetos: se compara sin los saltos de plegado.
    const unfoldedIcs = ics.replace(/\r\n\s?/g, '');
    for (const moment of all) {
      expect(unfoldedIcs).toContain(moment.title);
      expect(text).toContain(moment.title);
    }
  });
});
