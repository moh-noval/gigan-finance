import type { Goal, Saving, Transaction } from '../../entities/finance';
import { addDays, addMonths, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from '../../utils/date';

/**
 * Pure financial calculations. Transfers (saving/goal movements) are kept out of
 * income and expense totals so they are never double counted.
 */

export interface PeriodSummary {
  income: number;
  expense: number;
  /** income - expense */
  net: number;
  savingIn: number;
  savingOut: number;
  goalIn: number;
  goalOut: number;
  /** Total dana masuk ke Kas Berjalan (Pemasukan murni + Penarikan dari Kas Tetap) */
  cashIn: number;
  /** Total dana keluar dari Kas Berjalan (Pengeluaran murni + Setoran ke Kas Tetap) */
  cashOut: number;
  /** Selisih bersih Kas Berjalan (cashIn - cashOut) */
  cashNet: number;
  count: number;
}

export const EMPTY_SUMMARY: PeriodSummary = {
  income: 0,
  expense: 0,
  net: 0,
  savingIn: 0,
  savingOut: 0,
  goalIn: 0,
  goalOut: 0,
  cashIn: 0,
  cashOut: 0,
  cashNet: 0,
  count: 0,
};

/** Totals for a list of transactions (soft-deleted rows are ignored). */
export function summarize(transactions: readonly Transaction[]): PeriodSummary {
  const s = { ...EMPTY_SUMMARY };
  for (const t of transactions) {
    if (t.deletedAt) continue;
    s.count += 1;
    switch (t.type) {
      case 'income': s.income += t.amount; break;
      case 'expense': s.expense += t.amount; break;
      case 'saving_deposit': s.savingIn += t.amount; break;
      case 'saving_withdrawal': s.savingOut += t.amount; break;
      case 'goal_contribution': s.goalIn += t.amount; break;
      case 'goal_withdrawal': s.goalOut += t.amount; break;
      default: break;
    }
  }
  s.net = s.income - s.expense;
  s.cashIn = s.income + s.goalOut + s.savingOut;
  s.cashOut = s.expense + s.goalIn + s.savingIn;
  s.cashNet = s.cashIn - s.cashOut;
  return s;
}

export interface DaySummary extends PeriodSummary {
  date: string;
}

/** Groups transactions per day, newest day first. */
export function groupByDay(transactions: readonly Transaction[]): DaySummary[] {
  const map = new Map<string, Transaction[]>();
  for (const t of transactions) {
    if (t.deletedAt) continue;
    const list = map.get(t.transactionDate) ?? [];
    list.push(t);
    map.set(t.transactionDate, list);
  }
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, list]) => ({ date, ...summarize(list) }));
}

export interface CategoryTotal {
  categoryId: string | null;
  total: number;
  count: number;
}

/** Totals per category for one transaction type, largest first. */
export function totalsByCategory(
  transactions: readonly Transaction[],
  type: 'income' | 'expense',
): CategoryTotal[] {
  const map = new Map<string | null, CategoryTotal>();
  for (const t of transactions) {
    if (t.deletedAt || t.type !== type) continue;
    const cur = map.get(t.categoryId) ?? { categoryId: t.categoryId, total: 0, count: 0 };
    cur.total += t.amount;
    cur.count += 1;
    map.set(t.categoryId, cur);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

export interface Bucket {
  label: string;
  from: string;
  to: string;
  income: number;
  expense: number;
}

function bucketize(transactions: readonly Transaction[], ranges: { label: string; from: string; to: string }[]): Bucket[] {
  return ranges.map((r) => {
    const s = summarize(transactions.filter((t) => t.transactionDate >= r.from && t.transactionDate <= r.to));
    return { ...r, income: s.income, expense: s.expense };
  });
}

/** Last `count` weeks (Monday based) ending with the week of `anchor`. */
export function weeklyBuckets(transactions: readonly Transaction[], anchor: string, count = 4): Bucket[] {
  const ranges: { label: string; from: string; to: string }[] = [];
  const current = startOfWeek(anchor);
  for (let i = count - 1; i >= 0; i -= 1) {
    const from = addDays(current, -7 * i);
    ranges.push({ label: `${from.slice(8, 10)}/${from.slice(5, 7)}`, from, to: endOfWeek(from) });
  }
  return bucketize(transactions, ranges);
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Last `count` months ending with the month of `anchor`. */
export function monthlyBuckets(transactions: readonly Transaction[], anchor: string, count = 6): Bucket[] {
  const ranges: { label: string; from: string; to: string }[] = [];
  const current = startOfMonth(anchor);
  for (let i = count - 1; i >= 0; i -= 1) {
    const from = startOfMonth(addMonths(current, -i));
    ranges.push({ label: MONTH_SHORT[Number.parseInt(from.slice(5, 7), 10) - 1], from, to: endOfMonth(from) });
  }
  return bucketize(transactions, ranges);
}

/** Daily buckets inside a range (used for daily/weekly charts). */
export function dailyBuckets(transactions: readonly Transaction[], from: string, to: string): Bucket[] {
  const ranges: { label: string; from: string; to: string }[] = [];
  let cur = from;
  while (cur <= to && ranges.length < 31) {
    ranges.push({ label: cur.slice(8, 10), from: cur, to: cur });
    cur = addDays(cur, 1);
  }
  return bucketize(transactions, ranges);
}

/**
 * Contribution of a single transaction to a saving balance.
 * Deposits increase, withdrawals decrease; deleted rows contribute nothing.
 */
export function savingContribution(t: Pick<Transaction, 'type' | 'amount' | 'savingId' | 'deletedAt'> | null, savingId: string): number {
  if (!t || t.deletedAt || t.savingId !== savingId) return 0;
  if (t.type === 'saving_deposit') return t.amount;
  if (t.type === 'saving_withdrawal') return -t.amount;
  return 0;
}

/**
 * Contribution of a single transaction to a goal balance.
 * `goal_contribution` increases the Goal balance (+amount);
 * `goal_withdrawal` decreases the Goal balance (-amount).
 */
export function goalContribution(
  t: Pick<Transaction, 'type' | 'amount' | 'goalId' | 'deletedAt'> | null,
  goalId: string,
): number {
  if (!t || t.deletedAt || t.goalId !== goalId) return 0;
  if (t.type === 'goal_contribution' || t.type === 'saving_deposit') return t.amount;
  if (t.type === 'goal_withdrawal' || t.type === 'saving_withdrawal') return -t.amount;
  return 0;
}

/** Current balance of a Saving = initialAmount + sum(savingContribution). */
export function savingBalance(saving: Pick<Saving, 'id' | 'initialAmount'>, transactions: readonly Transaction[]): number {
  return saving.initialAmount + transactions.reduce((sum, t) => sum + savingContribution(t, saving.id), 0);
}

/** Current balance of a Goal = initialAmount + sum(goalContribution). */
export function goalBalance(goal: Pick<Goal, 'id' | 'initialAmount'>, transactions: readonly Transaction[]): number {
  return goal.initialAmount + transactions.reduce((sum, t) => sum + goalContribution(t, goal.id), 0);
}

