import { describe, expect, it } from 'vitest';
import { computeVaquitaSettlements, formatMoneyCents } from '../src/lib/expenses';
import type { JunteExpense } from '../src/types';

function makeExpense(
  id: string,
  paid_by: string,
  amount_cents: number,
  split_between: string[],
  currency: JunteExpense['currency'] = 'BOB',
): JunteExpense {
  return {
    id,
    junte_id: 'j1',
    paid_by,
    title: `Gasto ${id}`,
    amount_cents,
    currency,
    split_between,
    created_at: '2026-12-04T00:00:00Z',
  };
}

describe('Vaquita Net-Balance & Minimal-Transfers Engine', () => {
  it('computes exact zero-sum balances and minimal transfers for uneven splits (100 / 3)', () => {
    const res = computeVaquitaSettlements([
      makeExpense('1', 'alice', 10000, ['alice', 'bob', 'carol']),
    ]);
    expect(res).toHaveLength(1);
    const [bobSet] = res;
    expect(bobSet.totalCents).toBe(10000);

    const sumNet = bobSet.balances.reduce((acc, b) => acc + b.netCents, 0);
    expect(sumNet).toBe(0);

    expect(bobSet.transfers).toHaveLength(2);
    const totalTransferred = bobSet.transfers.reduce((acc, t) => acc + t.amountCents, 0);
    expect(totalTransferred).toBe(6666); // bob 3333 + carol 3333 -> alice paid 10000, owed 3334
    expect(bobSet.transfers.every((t) => t.toUserId === 'alice')).toBe(true);
  });

  it('reduces multi-payer debts to minimal transfers across subgroups', () => {
    const res = computeVaquitaSettlements([
      makeExpense('1', 'alice', 12000, ['alice', 'bob', 'carol', 'diego']), // 3000 each
      makeExpense('2', 'bob', 4000, ['alice', 'bob', 'carol', 'diego']),    // 1000 each
      makeExpense('3', 'carol', 4000, ['carol', 'diego']),                  // 2000 each
    ]);
    const [set] = res;
    // Total: alice paid 12000, owed 4000 -> +8000
    //        bob paid 4000, owed 4000 -> 0
    //        carol paid 4000, owed 6000 -> -2000
    //        diego paid 0, owed 6000 -> -6000
    expect(set.balances.find((b) => b.userId === 'alice')?.netCents).toBe(8000);
    expect(set.balances.find((b) => b.userId === 'bob')?.netCents).toBe(0);
    expect(set.balances.find((b) => b.userId === 'carol')?.netCents).toBe(-2000);
    expect(set.balances.find((b) => b.userId === 'diego')?.netCents).toBe(-6000);

    // Only 2 transfers needed: diego -> alice (6000), carol -> alice (2000)
    expect(set.transfers).toEqual([
      { fromUserId: 'diego', toUserId: 'alice', amountCents: 6000 },
      { fromUserId: 'carol', toUserId: 'alice', amountCents: 2000 },
    ]);
  });

  it('reduces remaining transfers when paid settlements are recorded', () => {
    const res = computeVaquitaSettlements(
      [makeExpense('1', 'alice', 10000, ['alice', 'bob'])],
      [
        {
          id: 's1',
          junte_id: 'j1',
          from_user_id: 'bob',
          to_user_id: 'alice',
          amount_cents: 5000,
          currency: 'BOB',
          paid_by_actor: 'bob',
          created_at: '2026-12-04T01:00:00Z',
        },
      ],
    );
    expect(res[0].transfers).toHaveLength(0);
    expect(res[0].balances.every((b) => b.netCents === 0)).toBe(true);
  });

  it('keeps distinct currencies isolated and formats money cleanly', () => {
    const res = computeVaquitaSettlements([
      makeExpense('1', 'alice', 5000, ['alice', 'bob'], 'BOB'),
      makeExpense('2', 'bob', 2000, ['alice', 'bob'], 'USD'),
    ]);
    expect(res).toHaveLength(2);
    expect(formatMoneyCents(15000, 'BOB')).toBe('Bs 150');
    expect(formatMoneyCents(1250, 'USD')).toBe('US$ 12.50');
  });
});
