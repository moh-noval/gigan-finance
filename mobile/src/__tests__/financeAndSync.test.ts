import { describe, expect, it } from '@jest/globals';
import {
  dailyBuckets,
  goalContribution,
  groupByDay,
  savingContribution,
  summarize,
  totalsByCategory,
} from '../services/finance/aggregations';
import { extractSpreadsheetId } from '../services/google/googleDriveService';
import {
  columnLetter,
  transactionFromRecord,
  transactionToRow,
  valuesToRecords,
} from '../services/google/sheetSchema';
import { threeWayMerge } from '../services/sync/merge';
import {
  formatMoney,
  parseMoneyInput,
  progressPercent,
  sumAmounts,
} from '../utils/money';
import {
  invitationCodeSchema,
  normalizeWhatsAppNumber,
  registerSchema,
  transactionInputSchema,
} from '../utils/validation';
import { findNearestIndonesianRegion } from '../constants/regions';
import { compareVersions, decideUpdate } from '../utils/version';
import type { Transaction } from '../entities/finance';

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    workspaceId: 'ws-personal',
    type: 'expense',
    amount: 50000,
    categoryId: 'cat-food',
    transactionDate: '2026-11-05',
    description: 'Makan siang',
    receiptUrl: null,
    savingId: null,
    goalId: null,
    createdAt: '2026-11-05T03:00:00.000Z',
    updatedAt: '2026-11-05T03:00:00.000Z',
    createdBy: 'user-1',
    updatedBy: 'user-1',
    deletedAt: null,
    version: 1,
    syncStatus: 'synced',
    ...overrides,
  };
}

describe('Money & Integer Rupiah utilities', () => {
  it('formats and parses integer Rupiah without floating point drift', () => {
    expect(parseMoneyInput('Rp 1.250.500')).toBe(1250500);
    expect(parseMoneyInput('abc')).toBeNull();
    expect(sumAmounts([10000, 25000, 500])).toBe(35500);
    expect(formatMoney(1250000)).toContain('1.250.000');
  });

  it('clamps progress percentages between 0 and 100', () => {
    expect(progressPercent(250000, 1000000)).toBe(25);
    expect(progressPercent(1500000, 1000000)).toBe(100);
    expect(progressPercent(100, 0)).toBe(0);
  });
});

describe('Financial Aggregations & Transfer Isolation (flow.md Section 9.D)', () => {
  it('excludes saving deposits/withdrawals and goal contributions from income/expense totals', () => {
    const list: Transaction[] = [
      makeTx({ id: '1', type: 'income', amount: 5_000_000, categoryId: 'cat-salary' }),
      makeTx({ id: '2', type: 'expense', amount: 1_200_000, categoryId: 'cat-food' }),
      makeTx({ id: '3', type: 'saving_deposit', amount: 1_000_000, savingId: 'sav-1' }),
      makeTx({ id: '4', type: 'saving_withdrawal', amount: 200_000, savingId: 'sav-1' }),
      makeTx({ id: '5', type: 'goal_contribution', amount: 500_000, goalId: 'goal-1' }),
      makeTx({
        id: '6',
        type: 'expense',
        amount: 999_999,
        deletedAt: '2026-11-05T04:00:00.000Z',
      }),
    ];

    const s = summarize(list);
    expect(s.income).toBe(5_000_000);
    expect(s.expense).toBe(1_200_000);
    expect(s.net).toBe(3_800_000);
    expect(s.savingIn).toBe(1_000_000);
    expect(s.savingOut).toBe(200_000);
    expect(s.goalIn).toBe(500_000);
    expect(s.count).toBe(5);
  });

  it('computes saving & goal contributions and daily/category breakdowns accurately', () => {
    const deposit = makeTx({ type: 'saving_deposit', amount: 300_000, savingId: 'sav-child' });
    const withdraw = makeTx({ type: 'saving_withdrawal', amount: 50_000, savingId: 'sav-child' });
    const goalTx = makeTx({ type: 'goal_contribution', amount: 400_000, goalId: 'g-1' });
    const goalWithdrawTx = makeTx({ type: 'goal_withdrawal', amount: 150_000, goalId: 'g-1' });

    expect(savingContribution(deposit, 'sav-child')).toBe(300_000);
    expect(savingContribution(withdraw, 'sav-child')).toBe(-50_000);
    expect(goalContribution(goalTx, 'g-1')).toBe(400_000);
    expect(goalContribution(goalWithdrawTx, 'g-1')).toBe(-150_000);

    const byDay = groupByDay([
      makeTx({ id: 'a', transactionDate: '2026-11-04', amount: 20_000 }),
      makeTx({ id: 'b', transactionDate: '2026-11-05', amount: 30_000 }),
    ]);
    expect(byDay[0].date).toBe('2026-11-05');
    expect(byDay[0].expense).toBe(30_000);

    const byCat = totalsByCategory(
      [
        makeTx({ id: 'c1', categoryId: 'food', amount: 40_000 }),
        makeTx({ id: 'c2', categoryId: 'food', amount: 60_000 }),
        makeTx({ id: 'c3', categoryId: 'transport', amount: 25_000 }),
      ],
      'expense',
    );
    expect(byCat[0]).toEqual({ categoryId: 'food', total: 100_000, count: 2 });

    const buckets = dailyBuckets(
      [makeTx({ transactionDate: '2026-11-05', amount: 75_000 })],
      '2026-11-04',
      '2026-11-05',
    );
    expect(buckets).toHaveLength(2);
    expect(buckets[1].expense).toBe(75_000);
  });
});

describe('Google Sheets Schema Serialization & Parsing', () => {
  it('round-trips a Transaction to a sheet row and back', () => {
    const tx = makeTx({
      id: 'uuid-123',
      amount: 175000,
      description: 'Belanja buah',
      version: 3,
    });
    const row = transactionToRow(tx);
    const records = valuesToRecords([
      [
        'id',
        'workspace_id',
        'type',
        'amount',
        'category_id',
        'transaction_date',
        'description',
        'receipt_url',
        'saving_id',
        'goal_id',
        'created_at',
        'updated_at',
        'created_by',
        'updated_by',
        'deleted_at',
        'version',
      ],
      row,
    ]);

    expect(records).toHaveLength(1);
    const parsed = transactionFromRecord(records[0].record, 'ws-personal');
    expect(parsed.id).toBe('uuid-123');
    expect(parsed.amount).toBe(175000);
    expect(parsed.description).toBe('Belanja buah');
    expect(parsed.version).toBe(3);
  });

  it('computes A1 column letters and extracts Spreadsheet IDs from URLs', () => {
    expect(columnLetter(0)).toBe('A');
    expect(columnLetter(15)).toBe('P');
    expect(columnLetter(26)).toBe('AA');
    expect(
      extractSpreadsheetId(
        'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0',
      ),
    ).toBe('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
  });
});

describe('Three-Way Merge Conflict Resolution (flow.md Section 7.E)', () => {
  it('automatically merges non-overlapping edits from two family devices', () => {
    const base = makeTx({ amount: 50000, description: 'Belanja' });
    const local = makeTx({ amount: 50000, description: 'Belanja sayur pasar' }); // changed description
    const remote = makeTx({ amount: 55000, description: 'Belanja', version: 2 }); // changed amount

    const res = threeWayMerge(base, local, remote);
    expect(res.conflictingFields).toEqual([]);
    expect(res.merged.amount).toBe(55000);
    expect(res.merged.description).toBe('Belanja sayur pasar');
  });

  it('flags a conflict when both devices modified the same field to different values', () => {
    const base = makeTx({ amount: 50000 });
    const local = makeTx({ amount: 60000 });
    const remote = makeTx({ amount: 75000, version: 2 });

    const res = threeWayMerge(base, local, remote);
    expect(res.conflictingFields).toContain('amount');
  });
});

describe('Application Version & Update Decision (flow.md Section 16)', () => {
  it('distinguishes none, optional, and mandatory updates accurately', () => {
    expect(compareVersions('1.2.0', '1.1.9')).toBe(1);
    expect(decideUpdate('1.0.0', '1.0.0', '1.0.0', 'optional')).toBe('none');
    expect(decideUpdate('1.0.0', '1.1.0', '1.0.0', 'optional')).toBe('optional');
    expect(decideUpdate('1.0.0', '1.2.0', '1.1.0', 'optional')).toBe('mandatory');
    expect(decideUpdate('1.1.0', '1.2.0', '1.0.0', 'mandatory')).toBe('mandatory');
  });
});

describe('Zod Form Schemas & Region / WhatsApp Utilities', () => {
  it('validates registration (including mandatory WA, region, and 8-char password), transaction, and invitation codes', () => {
    expect(
      registerSchema.safeParse({
        fullName: 'Budi Santoso',
        whatsappNumber: '081234567890',
        province: 'DKI Jakarta',
        city: 'Jakarta Selatan',
        address: 'Jl. Sudirman No. 12 Jakarta',
        email: 'budi@example.com',
        password: 'short7!',
        acceptTerms: true,
      }).success,
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        fullName: 'Budi Santoso',
        whatsappNumber: '081234567890',
        province: 'DKI Jakarta',
        city: 'Jakarta Selatan',
        address: 'Jl. Sudirman No. 12 Jakarta',
        email: 'budi@example.com',
        password: 'secret123',
        acceptTerms: true,
      }).success,
    ).toBe(true);

    expect(normalizeWhatsAppNumber('0812-3456-7890')).toBe('6281234567890');
    const nearest = findNearestIndonesianRegion(-6.2088, 106.8456);
    expect(nearest.province).toBe('DKI Jakarta');

    expect(
      transactionInputSchema.safeParse({
        type: 'expense',
        amount: 25000,
        categoryId: null,
        transactionDate: '2026-11-05',
        description: 'Kopi',
      }).success,
    ).toBe(true);

    expect(invitationCodeSchema.safeParse({ code: 'AB12CD34' }).success).toBe(true);
  });
});
