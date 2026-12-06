import type { CalendarClickMode, VoteStatus } from '../types';

/**
 * Qué hace un toque en un día, según el modo elegido.
 *
 * Vive fuera del componente para poder probarlo: lo importante es que con
 * «Detalle» (`inspect`) o con la votación cerrada **nunca** salga una escritura,
 * se cual sea el voto que ya exista.
 */
export type DayTapAction =
  | { kind: 'inspect' }
  | { kind: 'set'; status: VoteStatus }
  | { kind: 'clear' }
  | { kind: 'reason'; status: VoteStatus };

export interface DayTapInput {
  mode: CalendarClickMode;
  myVote: VoteStatus | null;
  votingLocked: boolean;
  requireReasonOnUnavailable: boolean;
}

export function resolveDayTap({
  mode,
  myVote,
  votingLocked,
  requireReasonOnUnavailable,
}: DayTapInput): DayTapAction {
  if (mode === 'inspect' || votingLocked) return { kind: 'inspect' };

  if (mode === 'available') {
    return myVote === 'available' ? { kind: 'clear' } : { kind: 'set', status: 'available' };
  }

  if (mode === 'maybe') {
    return myVote === 'maybe' ? { kind: 'clear' } : { kind: 'set', status: 'maybe' };
  }

  if (mode === 'unavailable') {
    if (myVote === 'unavailable') return { kind: 'clear' };
    return requireReasonOnUnavailable
      ? { kind: 'reason', status: 'unavailable' }
      : { kind: 'set', status: 'unavailable' };
  }

  // «Alternar»: sin voto → Puedo → Tal vez → No → quitar.
  if (!myVote) return { kind: 'set', status: 'available' };
  if (myVote === 'available') return { kind: 'set', status: 'maybe' };
  if (myVote === 'maybe') {
    return requireReasonOnUnavailable
      ? { kind: 'reason', status: 'unavailable' }
      : { kind: 'set', status: 'unavailable' };
  }
  return { kind: 'clear' };
}
