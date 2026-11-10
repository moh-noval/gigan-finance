import * as Crypto from 'expo-crypto';
import type {
  Category,
  CategoryType,
  Goal,
  GoalStatus,
  Receipt,
  Saving,
  Transaction,
  TransactionType,
} from '../../entities/finance';
import {
  getAggregateMap,
  getEntityById,
  listEntities,
  saveLocalEntity,
} from '../../repositories/localRepository';
import { nowIso } from '../../utils/date';
import { AppError } from '../../utils/errors';
import {
  categoryInputSchema,
  goalInputSchema,
  savingInputSchema,
  transactionInputSchema,
} from '../../utils/validation';

/**
 * Business logic layer for financial operations (flow.md Sections 9 & 11).
 * Validates all inputs with Zod, enforces workspace isolation, and writes to
 * local SQLite + Sync Queue so every action works both online and offline.
 */

export interface CreateTransactionInput {
  workspaceId: string;
  userId: string;
  type: TransactionType;
  amount: number;
  categoryId: string | null;
  transactionDate: string;
  description: string;
  savingId?: string | null;
  goalId?: string | null;
  receiptUrl?: string | null;
  localReceiptUri?: string | null;
  localReceiptFileName?: string | null;
}

export async function createTransaction(input: CreateTransactionInput): Promise<Transaction> {
  const parsed = transactionInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError('VALIDATION', parsed.error.issues[0]?.message ?? 'Input tidak valid.');
  }

  const now = nowIso();
  const txId = Crypto.randomUUID();
  const tx: Transaction = {
    id: txId,
    workspaceId: input.workspaceId,
    type: parsed.data.type,
    amount: parsed.data.amount,
    categoryId: parsed.data.categoryId,
    transactionDate: parsed.data.transactionDate,
    description: parsed.data.description,
    receiptUrl: parsed.data.receiptUrl ?? null,
    savingId: parsed.data.savingId ?? null,
    goalId: parsed.data.goalId ?? null,
    createdAt: now,
    updatedAt: now,
    createdBy: input.userId,
    updatedBy: input.userId,
    deletedAt: null,
    version: 1,
    syncStatus: 'pending',
  };

  await saveLocalEntity('transactions', tx);

  if (input.localReceiptUri) {
    const receipt: Receipt = {
      id: Crypto.randomUUID(),
      workspaceId: input.workspaceId,
      transactionId: txId,
      fileName: input.localReceiptFileName ?? `struk_${Date.now()}.jpg`,
      fileUrl: input.receiptUrl ?? null,
      driveFileId: null,
      uploadedAt: null,
      localUri: input.localReceiptUri,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      version: 1,
      syncStatus: 'pending',
    };
    await saveLocalEntity('receipts', receipt);
  }

  return tx;
}

export async function updateTransaction(
  id: string,
  userId: string,
  patch: Partial<Omit<CreateTransactionInput, 'workspaceId' | 'userId'>>,
): Promise<Transaction> {
  const existing = await getEntityById('transactions', id);
  if (!existing) throw new AppError('NOT_FOUND', 'Transaksi tidak ditemukan.');

  const merged = {
    type: patch.type ?? existing.item.type,
    amount: patch.amount ?? existing.item.amount,
    categoryId: patch.categoryId !== undefined ? patch.categoryId : existing.item.categoryId,
    transactionDate: patch.transactionDate ?? existing.item.transactionDate,
    description: patch.description ?? existing.item.description,
    savingId: patch.savingId !== undefined ? patch.savingId : existing.item.savingId,
    goalId: patch.goalId !== undefined ? patch.goalId : existing.item.goalId,
    receiptUrl: patch.receiptUrl !== undefined ? patch.receiptUrl : existing.item.receiptUrl,
  };

  const parsed = transactionInputSchema.safeParse(merged);
  if (!parsed.success) {
    throw new AppError('VALIDATION', parsed.error.issues[0]?.message ?? 'Input tidak valid.');
  }

  const next: Transaction = {
    ...existing.item,
    ...parsed.data,
    savingId: parsed.data.savingId ?? null,
    goalId: parsed.data.goalId ?? null,
    receiptUrl: parsed.data.receiptUrl ?? null,
    updatedBy: userId,
    updatedAt: nowIso(),
  };

  return saveLocalEntity('transactions', next);
}

/** Soft-deletes a transaction so it propagates to Google Sheets without breaking history. */
export async function deleteTransaction(id: string, userId: string): Promise<void> {
  const existing = await getEntityById('transactions', id);
  if (!existing) return;
  const now = nowIso();
  await saveLocalEntity('transactions', {
    ...existing.item,
    deletedAt: now,
    updatedAt: now,
    updatedBy: userId,
  });
}

export async function upsertCategory(params: {
  id?: string;
  workspaceId: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  isActive: boolean;
}): Promise<Category> {
  const parsed = categoryInputSchema.safeParse(params);
  if (!parsed.success) {
    throw new AppError('VALIDATION', parsed.error.issues[0]?.message ?? 'Kategori tidak valid.');
  }

  const now = nowIso();
  if (params.id) {
    const existing = await getEntityById('categories', params.id);
    if (!existing) throw new AppError('NOT_FOUND', 'Kategori tidak ditemukan.');
    return saveLocalEntity('categories', {
      ...existing.item,
      ...parsed.data,
      updatedAt: now,
    });
  }

  const created: Category = {
    id: Crypto.randomUUID(),
    workspaceId: params.workspaceId,
    ...parsed.data,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    version: 1,
    syncStatus: 'pending',
  };
  return saveLocalEntity('categories', created);
}

/**
 * Soft-deletes / archives a category (flow.md Section 11):
 * Historical transactions referencing this category keep their `categoryId` intact.
 */
export async function deleteCategory(id: string): Promise<void> {
  const existing = await getEntityById('categories', id);
  if (!existing) return;
  const now = nowIso();
  await saveLocalEntity('categories', {
    ...existing.item,
    isActive: false,
    deletedAt: now,
    updatedAt: now,
  });
}

export async function upsertGoal(params: {
  id?: string;
  workspaceId: string;
  name: string;
  targetAmount: number;
  initialAmount: number;
  startDate: string;
  targetDate: string | null;
  categoryId: string | null;
  description: string;
  status?: GoalStatus;
}): Promise<Goal> {
  const parsed = goalInputSchema.safeParse(params);
  if (!parsed.success) {
    throw new AppError('VALIDATION', parsed.error.issues[0]?.message ?? 'Data goal tidak valid.');
  }
  const now = nowIso();
  if (params.id) {
    const existing = await getEntityById('goals', params.id);
    if (!existing) throw new AppError('NOT_FOUND', 'Tujuan keuangan tidak ditemukan.');
    return saveLocalEntity('goals', {
      ...existing.item,
      ...parsed.data,
      updatedAt: now,
    });
  }
  const goal: Goal = {
    id: Crypto.randomUUID(),
    workspaceId: params.workspaceId,
    ...parsed.data,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    version: 1,
    syncStatus: 'pending',
  };
  return saveLocalEntity('goals', goal);
}

export async function deleteGoal(id: string): Promise<void> {
  const existing = await getEntityById('goals', id);
  if (!existing) return;
  const now = nowIso();
  await saveLocalEntity('goals', {
    ...existing.item,
    deletedAt: now,
    updatedAt: now,
  });
}

export async function upsertSaving(params: {
  id?: string;
  workspaceId: string;
  name: string;
  targetAmount: number;
  initialAmount: number;
  ownerLabel: string;
  description: string;
}): Promise<Saving> {
  const parsed = savingInputSchema.safeParse(params);
  if (!parsed.success) {
    throw new AppError('VALIDATION', parsed.error.issues[0]?.message ?? 'Data tabungan tidak valid.');
  }
  const now = nowIso();
  if (params.id) {
    const existing = await getEntityById('savings', params.id);
    if (!existing) throw new AppError('NOT_FOUND', 'Tabungan tidak ditemukan.');
    return saveLocalEntity('savings', {
      ...existing.item,
      ...parsed.data,
      updatedAt: now,
    });
  }
  const saving: Saving = {
    id: Crypto.randomUUID(),
    workspaceId: params.workspaceId,
    ...parsed.data,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    version: 1,
    syncStatus: 'pending',
  };
  return saveLocalEntity('savings', saving);
}

export async function deleteSaving(id: string): Promise<void> {
  const existing = await getEntityById('savings', id);
  if (!existing) return;
  const now = nowIso();
  await saveLocalEntity('savings', {
    ...existing.item,
    deletedAt: now,
    updatedAt: now,
  });
}

export interface GoalWithProgress extends Goal {
  currentAmount: number;
}

export interface SavingWithBalance extends Saving {
  currentAmount: number;
}

export async function listGoalsWithProgress(workspaceId: string): Promise<GoalWithProgress[]> {
  const [goals, agg] = await Promise.all([
    listEntities(workspaceId, 'goals'),
    getAggregateMap(workspaceId, 'goal'),
  ]);
  return goals.map((g) => ({
    ...g,
    currentAmount: Math.max(0, g.initialAmount + (agg.get(g.id) ?? 0)),
  }));
}

export async function listSavingsWithBalance(workspaceId: string): Promise<SavingWithBalance[]> {
  const [savings, agg] = await Promise.all([
    listEntities(workspaceId, 'savings'),
    getAggregateMap(workspaceId, 'saving'),
  ]);
  return savings.map((s) => ({
    ...s,
    currentAmount: Math.max(0, s.initialAmount + (agg.get(s.id) ?? 0)),
  }));
}

