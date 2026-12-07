import { describe, expect, it } from 'vitest';
import {
  MAX_CARD_MOMENTS,
  MOMENT_SECTION_GAP,
  cardMomentTime,
  cardMomentsHeight,
  layoutCardMoments,
  wrapCardText,
} from '../src/lib/inviteMoments';
import type { JunteMoment } from '../src/types';

const WIDTH = 620;
const measure = (text: string, font: 'time' | 'title' | 'note') => {
  const factor = font === 'time' ? 13 : font === 'title' ? 10 : 9;
  return text.length * factor;
};

function moment(overrides: Partial<JunteMoment>): JunteMoment {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    junte_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    title: 'Torta',
    at_time: '21:30:00',
    note: '',
    created_by: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('tarjeta PNG: momentos que entran y «y más» para el resto', () => {
  it('sin momentos no hay bloque ni texto de reserva', () => {
    const layout = layoutCardMoments([], { maxWidth: WIDTH, measure });
    expect(layout.rows).toEqual([]);
    expect(layout.hiddenCount).toBe(0);
    expect(layout.moreLabel).toBeNull();
    expect(cardMomentsHeight(layout)).toBe(0);
  });

  it('con pocos momentos se ven todos, en orden de hora', () => {
    const layout = layoutCardMoments(
      [
        moment({ id: '1', at_time: '22:00:00', title: 'Foto grupal' }),
        moment({ id: '2', at_time: '20:15:00', title: 'Llegada' }),
      ],
      { maxWidth: WIDTH, measure },
    );
    expect(layout.rows.map((row) => row.time)).toEqual(['20:15', '22:00']);
    expect(layout.rows.map((row) => row.titleLines.join(' '))).toEqual(['Llegada', 'Foto grupal']);
    expect(layout.hiddenCount).toBe(0);
    expect(layout.moreLabel).toBeNull();
  });

  it('con muchos momentos entra el límite y el resto se resume con «y N más»', () => {
    const many = Array.from({ length: 6 }, (_, index) =>
      moment({ id: String(index), at_time: `2${index}:00:00`, title: `Momento ${index}` }),
    );
    const layout = layoutCardMoments(many, { maxWidth: WIDTH, measure });
    expect(layout.rows).toHaveLength(MAX_CARD_MOMENTS);
    expect(layout.hiddenCount).toBe(3);
    expect(layout.moreLabel).toBe('y 3 más en el junte');
    expect(cardMomentsHeight(layout)).toBeGreaterThan(0);
  });

  it('un solo momento oculto se dice en singular', () => {
    const layout = layoutCardMoments(
      Array.from({ length: 4 }, (_, index) => moment({ id: String(index) })),
      { maxWidth: WIDTH, measure },
    );
    expect(layout.moreLabel).toBe('y 1 más en el junte');
  });

  it('textos largos se cortan con elipsis sin salirse del ancho', () => {
    const longTitle =
      'Cumpleaños sorpresa de la abuela con torta, velitas, regalo entre todos y además una piñata y música hasta la madrugada';
    const longNote =
      'La torta la trae Ana y hay que guardarla en la heladera apenas llegamos porque hace calor';
    const layout = layoutCardMoments([moment({ title: longTitle, note: longNote })], {
      maxWidth: WIDTH,
      measure,
    });
    const row = layout.rows[0];
    expect(row.titleLines.length).toBeLessThanOrEqual(2);
    expect(row.titleLines[row.titleLines.length - 1].endsWith('…')).toBe(true);
    expect(row.noteLine?.endsWith('…')).toBe(true);

    const textWidth = WIDTH - row.timeWidth - 18;
    for (const line of row.titleLines) expect(measure(line, 'title')).toBeLessThanOrEqual(textWidth);
    if (row.noteLine) expect(measure(row.noteLine, 'note')).toBeLessThanOrEqual(textWidth);
  });

  it('una sola palabra gigante tampoco desborda', () => {
    const layout = layoutCardMoments([moment({ title: 'x'.repeat(400) })], {
      maxWidth: 300,
      measure,
    });
    const row = layout.rows[0];
    const textWidth = 300 - row.timeWidth - 18;
    expect(measure(row.titleLines[0], 'title')).toBeLessThanOrEqual(textWidth);
    expect(row.titleLines[0].endsWith('…')).toBe(true);
  });

  it('el alto reservado crece con título de dos líneas y con la nota', () => {
    const simple = layoutCardMoments([moment({ title: 'Torta' })], { maxWidth: WIDTH, measure });
    const rich = layoutCardMoments(
      [moment({ title: 'Cumpleaños sorpresa de la abuela con torta, velitas y regalo', note: 'La trae Ana' })],
      { maxWidth: WIDTH, measure },
    );
    expect(rich.rows[0].titleLines.length).toBe(2);
    expect(cardMomentsHeight(rich)).toBeGreaterThan(cardMomentsHeight(simple));
  });

  it('el bloque deja 20 px antes de la sección siguiente', () => {
    expect(MOMENT_SECTION_GAP).toBe(20);
    const withLabel = layoutCardMoments(
      Array.from({ length: 5 }, (_, index) => moment({ id: String(index) })),
      { maxWidth: WIDTH, measure },
    );
    const withoutLabel = layoutCardMoments(
      Array.from({ length: 3 }, (_, index) => moment({ id: `t-${index}` })),
      { maxWidth: WIDTH, measure },
    );
    expect(withLabel.moreLabel).toBe('y 2 más en el junte');
    // Mismas tres filas: el aviso suma solo su línea; el aire final es único.
    expect(cardMomentsHeight(withLabel) - cardMomentsHeight(withoutLabel)).toBe(26);
  });

  it('normaliza horas y espacios sin perder el texto', () => {
    expect(cardMomentTime('9:05:00')).toBe('09:05');
    expect(cardMomentTime('21:30')).toBe('21:30');
    expect(cardMomentTime('')).toBe('');
    expect(wrapCardText('  dos   espacios  ', WIDTH, 1, (t) => measure(t, 'title'))).toEqual([
      'dos espacios',
    ]);
  });
});
