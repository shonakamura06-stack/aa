import { afterEach, describe, expect, it } from 'vitest';
import { estimateWidth, installFakeDocument } from './helpers/fakeCanvas';
import { renderConfirmedInviteCanvas } from '../src/lib/inviteCard';
import { BASE } from './scheduleExportFixture';
import type { Fechaya, JunteBringCheck, JunteBringItem, JunteMember, JunteMoment } from '../src/types';

const MEMBERS: JunteMember[] = Array.from({ length: 6 }, (_, index) => ({
  junte_id: BASE.id,
  user_id: `user-${index}`,
  role: index === 0 ? 'owner' : 'member',
  is_required: true,
  joined_at: '2026-12-01T00:00:00Z',
  profile: {
    id: `user-${index}`,
    display_name: `Integrante ${index + 1}`,
    avatar_tone: 'olive',
  },
}));

const ITEMS: JunteBringItem[] = Array.from({ length: 6 }, (_, index) => ({
  id: `item-${index}`,
  junte_id: BASE.id,
  label: `Elemento ${index + 1}`,
  note: '',
  quantity: '1',
  item_type: 'shared',
  max_claims: 1,
  estimated_cents: null,
  estimated_currency: 'BOB',
  sort_order: index,
  created_by: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}));

const CHECKS: JunteBringCheck[] = ITEMS.map((item, index) => ({
  item_id: item.id,
  junte_id: BASE.id,
  user_id: `user-${index}`,
  claim_note: '',
  checked_at: '2026-12-01T00:00:00Z',
}));

function moments(count: number, options: { long?: boolean } = {}): JunteMoment[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `moment-${index}`,
    junte_id: BASE.id,
    title: options.long
      ? `Cumpleaños sorpresa de la abuela con torta, velitas y regalo entre todos (parte ${index + 1})`
      : `Momento ${index + 1}`,
    at_time: `2${index % 4}:${String(index * 7).padStart(2, '0')}:00`,
    note: options.long
      ? 'La torta la trae Ana y hay que guardarla en la heladera apenas llegamos porque hace calor'
      : '',
    created_by: 'user-0',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  }));
}

afterEach(() => {
  (globalThis as { document?: unknown }).document = undefined;
});

interface RenderResult {
  height: number;
  width: number;
  separatorY: number;
  contentTexts: Array<{ text: string; x: number; y: number; font: string; align: string }>;
  footerTexts: Array<{ text: string; x: number; y: number; font: string; align: string }>;
}

async function render(
  overrides: Partial<Fechaya> = {},
  cardOptions: {
    moments?: JunteMoment[];
    bringItems?: JunteBringItem[];
    bringChecks?: JunteBringCheck[];
    closingNote?: string;
  } = {},
): Promise<RenderResult> {
  const { restore, canvases } = installFakeDocument();
  try {
    const canvas = await renderConfirmedInviteCanvas({
      junte: { ...BASE, ...overrides },
      members: MEMBERS,
      bringItems: cardOptions.bringItems ?? ITEMS,
      bringChecks: cardOptions.bringChecks ?? CHECKS,
      closingNote: cardOptions.closingNote ?? 'Nos vemos ahí. Llevá abrigo.',
      moments: cardOptions.moments ?? [],
    });
    const fake = canvases[canvases.length - 1];
    const separator = fake.ops.lines.find(
      (line) => Math.abs(line.y1 - line.y2) < 1 && Math.abs(line.x2 - line.x1) > 500,
    );
    if (!separator) throw new Error('No se dibujó el separador del pie.');
    const texts = fake.ops.texts;
    return {
      height: canvas.height,
      width: canvas.width,
      separatorY: separator.y1,
      contentTexts: texts.filter((text) => text.y < separator.y1),
      footerTexts: texts.filter((text) => text.y >= separator.y1),
    };
  } finally {
    restore();
  }
}

function expectNoOverlap(result: RenderResult) {
  const innerLeft = 56 + 56;
  const innerRight = result.width - innerLeft;

  // 1. Nada del contenido toca el separador ni el pie, y queda aire de sobra.
  const contentYs = result.contentTexts.map((text) => text.y);
  const lowestY = contentYs.length > 0 ? Math.max(...contentYs) : 0;
  const gap = result.separatorY - lowestY;
  expect(gap, `solo ${gap} px entre el contenido y el separador`).toBeGreaterThanOrEqual(40);
  for (const text of result.contentTexts) {
    expect(text.y, `«${text.text}» invade el pie`).toBeLessThanOrEqual(result.separatorY - 40);
  }

  // 2. El pie está donde corresponde y no lo pisa nada más.
  expect(result.separatorY).toBe(result.height - 122);
  for (const text of result.footerTexts) {
    expect(text.y).toBe(result.height - 88);
  }

  // 3. Ningún texto se sale del ancho de la tarjeta.
  for (const text of result.contentTexts) {
    const width = estimateWidth(text.text, text.font);
    if (text.align === 'right') {
      expect(text.x).toBeLessThanOrEqual(innerRight + 1);
      expect(text.x - width).toBeGreaterThanOrEqual(innerLeft - 1);
    } else {
      expect(text.x).toBeGreaterThanOrEqual(innerLeft - 1);
      expect(text.x + width).toBeLessThanOrEqual(innerRight + 1);
    }
  }
}

describe('tarjeta PNG: geometría sin solapes con el pie', () => {
  it('sin momentos no hay bloque de momentos y el pie respira', async () => {
    const result = await render();
    expect(result.height).toBeGreaterThanOrEqual(640);
    expect(result.contentTexts.some((text) => text.text === 'MOMENTOS')).toBe(false);
    expectNoOverlap(result);
  });

  it('con 2 momentos se ven los dos y el pie queda libre', async () => {
    const result = await render({}, { moments: moments(2) });
    expect(result.contentTexts.some((text) => text.text === 'MOMENTOS')).toBe(true);
    expect(result.contentTexts.some((text) => text.text.startsWith('y '))).toBe(false);
    expectNoOverlap(result);
  });

  it('con 4 momentos «y 1 más» no invade el pie', async () => {
    const result = await render({}, { moments: moments(4) });
    const more = result.contentTexts.find((text) => text.text === 'y 1 más en el junte');
    expect(more).toBeTruthy();
    expect(more!.y).toBeLessThanOrEqual(result.separatorY - 20);
    expectNoOverlap(result);
  });

  it('con 6 momentos «y 3 más» no invade el pie', async () => {
    const result = await render({}, { moments: moments(6) });
    const more = result.contentTexts.find((text) => text.text === 'y 3 más en el junte');
    expect(more).toBeTruthy();
    expect(more!.y).toBeLessThanOrEqual(result.separatorY - 20);
    expectNoOverlap(result);
  });

  it('«y N más en el junte» deja aire antes de «QUÉ LLEVAR»', async () => {
    const result = await render({}, { moments: moments(6) });
    const more = result.contentTexts.find((text) => text.text === 'y 3 más en el junte');
    const nextSection = result.contentTexts.find((text) => text.text === 'QUÉ LLEVAR');
    expect(more).toBeTruthy();
    expect(nextSection).toBeTruthy();

    const separation = nextSection!.y - more!.y;
    // Una línea del aviso (26 px) más el aire de sección (20 px).
    expect(separation).toBeGreaterThanOrEqual(34);
    expect(separation).toBeLessThanOrEqual(44);
    expectNoOverlap(result);
  });

  it('textos largos no empujan el contenido contra el separador', async () => {
    const result = await render(
      {
        title: 'Asado de fin de año con toda la familia y los amigos que vienen de lejos',
        description:
          'Nos juntamos en la quinta desde el mediodía. Hay pileta, así que traigan ropa para cambiarse y algo para picar antes del asado.',
        place_label: 'Santa Cruz de la Sierra, Bolivia',
        starts_at: '22:00',
        ends_at: '02:00',
      },
      {
        moments: moments(6, { long: true }),
        closingNote:
          'Si llegás tarde igual te esperamos; avisá por el grupo para guardarte un plato y no dejar la puerta con llave.',
      },
    );
    expectNoOverlap(result);
  });

  it('el peor caso realista entra sin recortar el pie', async () => {
    const longItems = ITEMS.map((item, index) => ({
      ...item,
      label: `Elemento largo número ${index + 1} para compartir entre todos`,
    }));
    const result = await render(
      {
        title: 'Junte grande con mucha gente y un título que ocupa dos líneas completas',
        description:
          'Descripción larga para probar el alto máximo: hay que llevar sillas, hielo, carbón y llegar temprano para armar todo entre todos.',
        location_hint: 'Quinta Norte, kilómetro 12, camino a la represa',
        location_address: 'Av. Principal 1234, entre calle Segunda y calle Tercera, Santa Cruz',
        place_label: 'Santa Cruz de la Sierra',
        starts_at: '22:00',
        ends_at: '02:00',
      },
      {
        moments: moments(6, { long: true }),
        bringItems: longItems,
        closingNote:
          'Nos vemos ahí. Llevá abrigo porque a la noche refresca y avisá si llevás a alguien más.',
      },
    );

    expect(result.height).toBeLessThanOrEqual(1800);
    expectNoOverlap(result);
    // Si el alto máximo obliga a recortar, el aviso tiene que estar.
    const more = result.contentTexts.find((text) => /^y \d+ más en el junte$/.test(text.text));
    if (result.contentTexts.filter((text) => /^\d{2}:\d{2}$/.test(text.text)).length < 3) {
      expect(more).toBeTruthy();
    }
  });

  for (const count of [0, 2, 4, 6]) {
    it(`con ${count} momentos y contenido mínimo el aviso queda lejos del pie`, async () => {
      const result = await render(
        { description: '' },
        { moments: moments(count), bringItems: [], bringChecks: [], closingNote: '' },
      );
      if (count > 3) {
        const more = result.contentTexts.find((text) => text.text === `y ${count - 3} más en el junte`);
        expect(more).toBeTruthy();
        expect(result.separatorY - more!.y).toBeGreaterThanOrEqual(40);
      }
      expectNoOverlap(result);
    });
  }

  it('un junte viejo sin momentos ni horario estructurado sigue sin solapes', async () => {
    const result = await render({
      starts_at: null,
      ends_at: null,
      place_timezone: null,
      place_label: null,
      confirmed_time: '20:00',
    });
    expectNoOverlap(result);
    expect(result.contentTexts.some((text) => text.text.startsWith('Horario:'))).toBe(true);
  });
});
