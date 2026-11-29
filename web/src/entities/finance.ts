/**
 * Domain entities for financial data.
 * These objects live in SQLite (cache/offline) and Google Sheets (cloud source of truth).
 * They are NEVER sent to Supabase.
 */

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';

/**
 * income / expense affect income-expense reports.
 * saving_deposit / saving_withdrawal / goal_contribution are internal transfers:
 * they move money between cash balance and savings/goals and are NOT counted
 * as income or expense.
 */
export type TransactionType =
  | 'income'
  | 'expense'
  | 'saving_deposit'
  | 'saving_withdrawal'
  | 'goal_contribution'
  | 'goal_withdrawal';

export type CategoryType = 'income' | 'expense' | 'saving' | 'goal' | 'other';

export type GoalStatus = 'active' | 'achieved' | 'cancelled';

/** Fields shared by every synced entity. */
export interface SyncedEntity {
  id: string;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  /** Monotonic version used for optimistic concurrency against Google Sheets. */
  version: number;
  syncStatus: SyncStatus;
}

export interface Transaction extends SyncedEntity {
  type: TransactionType;
  /** Integer rupiah — never a float. */
  amount: number;
  categoryId: string | null;
  /** Local calendar date, format YYYY-MM-DD. */
  transactionDate: string;
  description: string;
  receiptUrl: string | null;
  savingId: string | null;
  goalId: string | null;
  createdBy: string;
  updatedBy: string;
}

export interface Category extends SyncedEntity {
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  isActive: boolean;
  isDefault: boolean;
}

export interface Goal extends SyncedEntity {
  name: string;
  targetAmount: number;
  /** Opening amount entered when the goal was created (before any contribution). */
  initialAmount: number;
  startDate: string;
  targetDate: string | null;
  categoryId: string | null;
  description: string;
  status: GoalStatus;
}

export interface Saving extends SyncedEntity {
  name: string;
  targetAmount: number;
  /** Opening balance entered when the saving was created. */
  initialAmount: number;
  description: string;
  /** Free text such as "Anak: Budi" to support child savings. */
  ownerLabel: string;
}

export interface Receipt extends SyncedEntity {
  transactionId: string;
  fileName: string;
  fileUrl: string | null;
  driveFileId: string | null;
  uploadedAt: string | null;
  /** Local file path while the photo is not yet uploaded. */
  localUri: string | null;
}

export type EntityName = 'transactions' | 'categories' | 'goals' | 'savings' | 'receipts';

export interface EntityMap {
  transactions: Transaction;
  categories: Category;
  goals: Goal;
  savings: Saving;
  receipts: Receipt;
}

export type AnyEntity = EntityMap[EntityName];

