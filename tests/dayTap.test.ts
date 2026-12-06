import { describe, expect, it } from 'vitest';
import { resolveDayTap } from '../src/lib/dayTap';
import { DEFAULT_CLICK_MODE, MARKING_MODES, isMarkingMode } from '../src/lib/voteMode';
import type { CalendarClickMode, VoteStatus } from '../src/types';

const VOTES: Array<VoteStatus | null> = [null, 'available', 'maybe', 'unavailable', 'note'];

function tap(mode: CalendarClickMode, myVote: VoteStatus | null, extra?: Partial<{ votingLocked: boolean; requireReasonOnUnavailable: boolean }>) {
  return resolveDayTap({
    mode,
    myVote,
    votingLocked: extra?.votingLocked ?? false,
    requireReasonOnUnavailable: extra?.requireReasonOnUnavailable ?? false,
  });
}

describe('modo por defecto: Detalle', () => {
  it('el modo de entrada es «inspect» (Detalle) y no es un modo que marque', () => {
    expect(DEFAULT_CLICK_MODE).toBe('inspect');
    expect(isMarkingMode(DEFAULT_CLICK_MODE)).toBe(false);
    expect(MARKING_MODES).toEqual(['cycle', 'available', 'maybe', 'unavailable']);
    expect(MARKING_MODES).not.toContain(DEFAULT_CLICK_MODE);
  });

  it('en Detalle, tocar un día nunca escribe, con cualquier voto previo', () => {
    for (const myVote of VOTES) {
      expect(tap('inspect', myVote)).toEqual({ kind: 'inspect' });
    }
  });

  it('en Detalle, tocar tampoco escribe si el día ya estaba marcado por mí', () => {
    for (const status of ['available', 'maybe', 'unavailable'] as VoteStatus[]) {
      expect(tap('inspect', status)).toEqual({ kind: 'inspect' });
    }
  });

  it('con la votación cerrada tampoco se escribe, aunque el modo sea de voto', () => {
    for (const mode of ['cycle', 'available', 'maybe', 'unavailable'] as CalendarClickMode[]) {
      for (const myVote of VOTES) {
        expect(tap(mode, myVote, { votingLocked: true })).toEqual({ kind: 'inspect' });
      }
    }
  });
});

describe('modos de voto: marcar y desmarcar', () => {
  it('✓ Puedo marca y, si ya estaba, quita', () => {
    expect(tap('available', null)).toEqual({ kind: 'set', status: 'available' });
    expect(tap('available', 'maybe')).toEqual({ kind: 'set', status: 'available' });
    expect(tap('available', 'available')).toEqual({ kind: 'clear' });
  });

  it('~ Tal vez marca y, si ya estaba, quita', () => {
    expect(tap('maybe', null)).toEqual({ kind: 'set', status: 'maybe' });
    expect(tap('maybe', 'available')).toEqual({ kind: 'set', status: 'maybe' });
    expect(tap('maybe', 'maybe')).toEqual({ kind: 'clear' });
  });

  it('✕ No marca; con motivo obligatorio abre el formulario en vez de escribir', () => {
    expect(tap('unavailable', null)).toEqual({ kind: 'set', status: 'unavailable' });
    expect(tap('unavailable', 'unavailable')).toEqual({ kind: 'clear' });
    expect(tap('unavailable', null, { requireReasonOnUnavailable: true })).toEqual({
      kind: 'reason',
      status: 'unavailable',
    });
  });

  it('«Alternar» rota Puedo → Tal vez → No → quitar', () => {
    expect(tap('cycle', null)).toEqual({ kind: 'set', status: 'available' });
    expect(tap('cycle', 'available')).toEqual({ kind: 'set', status: 'maybe' });
    expect(tap('cycle', 'maybe')).toEqual({ kind: 'set', status: 'unavailable' });
    expect(tap('cycle', 'unavailable')).toEqual({ kind: 'clear' });
    expect(tap('cycle', 'note')).toEqual({ kind: 'clear' });
  });

  it('«Alternar» con motivo obligatorio pide motivo al llegar a No', () => {
    expect(tap('cycle', 'maybe', { requireReasonOnUnavailable: true })).toEqual({
      kind: 'reason',
      status: 'unavailable',
    });
  });
});
