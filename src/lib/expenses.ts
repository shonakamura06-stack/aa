import type { ExpenseCurrency, JunteExpense, JunteExpenseSettlement } from '../types';

export interface MemberBalance {
  userId: string;
  paidCents: number;
  owedCents: number;
  netCents: number; // positive = should receive, negative = owes
}

export interface SettlementTransfer {
  fromUserId: string;
  toUserId: string;
  amountCents: number;
}

export interface CurrencySettlement {
  currency: ExpenseCurrency;
  totalCents: number;
  balances: MemberBalance[];
  transfers: SettlementTransfer[];
}

const CURRENCY_SYMBOLS: Record<ExpenseCurrency, string> = {
  BOB: 'Bs',
  USD: 'US$',
  ARS: 'AR$',
  CLP: 'CL$',
  PEN: 'S/',
  MXN: 'MX$',
  EUR: '€',
};

export function formatMoneyCents(cents: number, currency: ExpenseCurrency): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const units = (abs / 100).toFixed(abs % 100 === 0 ? 0 : 2);
  return `${sign}${CURRENCY_SYMBOLS[currency] ?? currency} ${units}`;
}

/**
 * Computes exact net balances and minimal greedy settlement transfers per currency
 * using integer cents, accounting for already-paid settlements ("Pagado ✓").
 */
export function computeVaquitaSettlements(
  expenses: JunteExpense[],
  paidSettlements: JunteExpenseSettlement[] = [],
): CurrencySettlement[] {
  const currencies = new Set<ExpenseCurrency>();
  for (const exp of expenses) currencies.add(exp.currency);
  for (const s of paidSettlements) currencies.add(s.currency);

  const results: CurrencySettlement[] = [];

  for (const currency of currencies) {
    const list = expenses.filter((e) => e.currency === currency);
    const settledList = paidSettlements.filter((s) => s.currency === currency);

    const paidMap = new Map<string, number>();
    const owedMap = new Map<string, number>();
    let totalCents = 0;

    for (const exp of list) {
      if (exp.amount_cents <= 0 || exp.split_between.length === 0) continue;
      totalCents += exp.amount_cents;
      paidMap.set(exp.paid_by, (paidMap.get(exp.paid_by) ?? 0) + exp.amount_cents);

      const participants = [...new Set(exp.split_between)].sort();
      const baseShare = Math.floor(exp.amount_cents / participants.length);
      const remainder = exp.amount_cents - baseShare * participants.length;

      participants.forEach((uid, idx) => {
        const share = baseShare + (idx < remainder ? 1 : 0);
        owedMap.set(uid, (owedMap.get(uid) ?? 0) + share);
      });
    }

    // Apply recorded settlements: from_user_id paid amount_cents to to_user_id
    for (const s of settledList) {
      if (s.amount_cents <= 0) continue;
      paidMap.set(s.from_user_id, (paidMap.get(s.from_user_id) ?? 0) + s.amount_cents);
      owedMap.set(s.to_user_id, (owedMap.get(s.to_user_id) ?? 0) + s.amount_cents);
    }

    const allUsers = [...new Set([...paidMap.keys(), ...owedMap.keys()])].sort();
    const balances: MemberBalance[] = allUsers.map((userId) => {
      const paidCents = paidMap.get(userId) ?? 0;
      const owedCents = owedMap.get(userId) ?? 0;
      return {
        userId,
        paidCents,
        owedCents,
        netCents: paidCents - owedCents,
      };
    });

    // Greedy minimal transfers: match largest debtor with largest creditor
    const debtors = balances
      .filter((b) => b.netCents < 0)
      .map((b) => ({ userId: b.userId, remaining: -b.netCents }))
      .sort((a, b) => b.remaining - a.remaining || a.userId.localeCompare(b.userId));

    const creditors = balances
      .filter((b) => b.netCents > 0)
      .map((b) => ({ userId: b.userId, remaining: b.netCents }))
      .sort((a, b) => b.remaining - a.remaining || a.userId.localeCompare(b.userId));

    const transfers: SettlementTransfer[] = [];
    let dIdx = 0;
    let cIdx = 0;

    while (dIdx < debtors.length && cIdx < creditors.length) {
      const debtor = debtors[dIdx];
      const creditor = creditors[cIdx];
      const settled = Math.min(debtor.remaining, creditor.remaining);

      if (settled > 0) {
        transfers.push({
          fromUserId: debtor.userId,
          toUserId: creditor.userId,
          amountCents: settled,
        });
      }

      debtor.remaining -= settled;
      creditor.remaining -= settled;

      if (debtor.remaining === 0) dIdx += 1;
      if (creditor.remaining === 0) cIdx += 1;
    }

    results.push({ currency, totalCents, balances, transfers });
  }

  return results;
}
