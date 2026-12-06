import { describe, expect, it } from 'vitest';
import {
  computeBestDays,
  computeDaySummary,
  explainDisabledDate,
  getMonthGrid,
  isDateSelectable,
} from '../src/lib/calendar';
import type { Fechaya, JunteVote } from '../src/types';

const BASE_JUNTE: Fechaya = {
  id: 'junte-1',
  owner_id: 'u1',
  title: 'Churrasco del grupo',
  description: 'Organizamos comida y música',
  time_hint: '19:30',
  location_hint: '',
  location_address: '',
  location_url: '',
  photos_url: '',
  bring_title: '',
  bring_everyone_title: '',
  invite_code: 'aaaaaaaaaaaaaaaaaaaaaaaa',
  allow_member_share_invite: true,
  allow_member_bring_items: true,
  date_range_start: '2026-12-04',
  date_range_end: '2026-12-31',
  allowed_weekdays: [0, 1, 2, 3, 4, 5, 6],
  red_on_any_unavailable: true,
  require_reason_on_unavailable: false,
  allow_double_click_reason: true,
  voting_locked: false,
  time_mode: 'full_day',
  quorum_mode: 'strict',
  quorum_value: 1,
  voting_deadline: null,
  confirmed_date: null,
  confirmed_time: null,
  confirmed_note: '',
  created_at: '2026-12-04T00:00:00Z',
  updated_at: '2026-12-04T00:00:00Z',
};

function makeVote(
  user_id: string,
  vote_date: string,
  status: JunteVote['status'],
  reason = '',
): JunteVote {
  return {
    id: `${user_id}-${vote_date}`,
    junte_id: BASE_JUNTE.id,
    user_id,
    vote_date,
    time_slot: 'full_day',
    status,
    reason,
    created_at: '2026-12-04T00:00:00Z',
    updated_at: '2026-12-04T00:00:00Z',
  };
}

describe('Calendar Consensus & Owner Rules Engine', () => {
  it('turns day green when someone can attend, then red the instant another friend cannot (owner red rule ON)', () => {
    const green = computeDaySummary(
      '2026-12-12',
      BASE_JUNTE,
      [makeVote('u1', '2026-12-12', 'available')],
      'u1',
      4,
      '2026-12-04',
    );
    expect(green.visualState).toBe('available');
    expect(green.intensityLevel).toBe(1);

    const red = computeDaySummary(
      '2026-12-12',
      BASE_JUNTE,
      [
        makeVote('u1', '2026-12-12', 'available'),
        makeVote('u2', '2026-12-12', 'unavailable', 'Tenemos nuestra graduación'),
      ],
      'u1',
      4,
      '2026-12-04',
    );
    expect(red.visualState).toBe('blocked');
    expect(red.reasons[0]?.reason).toBe('Tenemos nuestra graduación');
  });

  it('uses amber partial conflict when owner disables automatic red', () => {
    const amberJunte = { ...BASE_JUNTE, red_on_any_unavailable: false };
    const summary = computeDaySummary(
      '2026-12-12',
      amberJunte,
      [
        makeVote('u1', '2026-12-12', 'available'),
        makeVote('u2', '2026-12-12', 'unavailable', 'Trabajo'),
      ],
      'u1',
      4,
      '2026-12-04',
    );
    expect(summary.visualState).toBe('conflict');
  });

  it('enforces weekday filter and rejects past dates', () => {
    const monFriJunte = { ...BASE_JUNTE, allowed_weekdays: [1, 2, 3, 4, 5] };
    // 2026-12-04 is Friday, 2026-12-05 is Saturday, 2026-12-06 is Sunday
    expect(isDateSelectable(monFriJunte, '2026-12-04', '2026-12-04')).toBe(true);
    expect(isDateSelectable(monFriJunte, '2026-12-05', '2026-12-04')).toBe(false);
    expect(isDateSelectable(monFriJunte, '2026-12-06', '2026-12-04')).toBe(false);
    expect(isDateSelectable(monFriJunte, '2026-12-03', '2026-12-04')).toBe(false);
  });

  it('ranks unanimous green days strictly above days with conflicts', () => {
    const votes = [
      // Dec 12: 3 available, 1 unavailable
      makeVote('u1', '2026-12-12', 'available'),
      makeVote('u2', '2026-12-12', 'available'),
      makeVote('u3', '2026-12-12', 'available'),
      makeVote('u4', '2026-12-12', 'unavailable', 'Graduación'),
      // Dec 19: 2 available, 0 unavailable (pure green!)
      makeVote('u1', '2026-12-19', 'available'),
      makeVote('u2', '2026-12-19', 'available'),
    ];
    const best = computeBestDays(BASE_JUNTE, votes, '2026-12-04');
    expect(best[0].date).toBe('2026-12-19');
    expect(best[0].isUnanimousGreen).toBe(true);
    expect(best[1].date).toBe('2026-12-12');
    expect(best[1].isUnanimousGreen).toBe(false);
  });

  it('generates complete Monday-first calendar grids divisible by 7', () => {
    const grid = getMonthGrid(2026, 11); // December 2026
    expect(grid.length % 7).toBe(0);
    expect(grid.filter((c) => c.inCurrentMonth)).toHaveLength(31);
  });

  it('evaluates maybe votes, percentage/min_count quorum, and required VIP members', () => {
    const pctJunte: Fechaya = { ...BASE_JUNTE, quorum_mode: 'percentage', quorum_value: 50 };
    const maybeOnly = computeDaySummary(
      '2026-12-15',
      pctJunte,
      [makeVote('u1', '2026-12-15', 'maybe', 'Depende del vuelo')],
      'u1',
      4,
      '2026-12-04',
    );
    expect(maybeOnly.visualState).toBe('maybe');
    expect(maybeOnly.meetsQuorum).toBe(false);

    const vipMet = computeDaySummary(
      '2026-12-16',
      pctJunte,
      [makeVote('u1', '2026-12-16', 'available'), makeVote('u2', '2026-12-16', 'available')],
      'u1',
      4,
      '2026-12-04',
      ['u1'],
    );
    expect(vipMet.meetsQuorum).toBe(true);
    expect(vipMet.missingVipCount).toBe(0);

    const vipBlocked = computeDaySummary(
      '2026-12-17',
      { ...pctJunte, red_on_any_unavailable: false },
      [
        makeVote('u1', '2026-12-17', 'available'),
        makeVote('u2', '2026-12-17', 'available'),
        makeVote('u3', '2026-12-17', 'unavailable', 'Turno'),
      ],
      'u1',
      4,
      '2026-12-04',
      ['u3'],
    );
    expect(vipBlocked.visualState).toBe('blocked');
    expect(vipBlocked.meetsQuorum).toBe(false);
  });

  it('prevents false quorum when only one member has voted', () => {
    const soloDay = computeDaySummary(
      '2026-12-19',
      { ...BASE_JUNTE, quorum_mode: 'strict' },
      [makeVote('u1', '2026-12-19', 'available')],
      'u1',
      1,
      '2026-12-04',
    );
    expect(soloDay.meetsQuorum).toBe(false);
  });

  it('explains why disabled dates cannot be voted on', () => {
    const weekendOnly: Fechaya = {
      ...BASE_JUNTE,
      date_range_start: '2026-12-05',
      date_range_end: '2026-12-20',
      allowed_weekdays: [5, 6, 0],
    };
    expect(explainDisabledDate(weekendOnly, '2026-12-01', '2026-12-04')).toContain('pasó');
    expect(explainDisabledDate(weekendOnly, '2026-12-25', '2026-12-04')).toContain('Fuera del rango');
    expect(explainDisabledDate(weekendOnly, '2026-12-08', '2026-12-04')).toContain('no habilitado');
    expect(explainDisabledDate(weekendOnly, '2026-12-12', '2026-12-04')).toBeNull();
  });
});
