import type { TransactionType } from '../entities/finance';

export const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  income: 'Pemasukan (Kas Berjalan)',
  expense: 'Pengeluaran (Kas Berjalan)',
  goal_contribution: 'Setor ke Kas Tetap (Goal)',
  goal_withdrawal: 'Tarik dari Kas Tetap (Goal)',
  saving_deposit: 'Setor ke Kas Tetap (Goal)',
  saving_withdrawal: 'Tarik dari Kas Tetap (Goal)',
};

/** Types that count as real income/expense in reports. Transfers to Goals are excluded. */
export const REPORTABLE_TYPES: readonly TransactionType[] = ['income', 'expense'];

/**
 * Effect of a transaction on the cash balance (+1 increases, -1 decreases).
 * Contributions to Goals move money from cash balance into the Goal; withdrawals return it.
 */
export const CASH_EFFECT: Record<TransactionType, 1 | -1> = {
  income: 1,
  expense: -1,
  goal_contribution: -1,
  goal_withdrawal: 1,
  saving_deposit: -1,
  saving_withdrawal: 1,
};

/** Offline cache window: synced data older than this may be pruned locally. */
export const OFFLINE_WINDOW_MONTHS = 1;

/** Max operations pushed to Google Sheets per sync batch. */
export const SYNC_BATCH_SIZE = 50;

/** Max automatic retries before an item is marked failed (manual retry still allowed). */
export const SYNC_MAX_ATTEMPTS = 5;
