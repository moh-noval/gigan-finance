/**
 * @file localFinanceStore.ts
 * @description Offline-First local cache for financial data in the browser (localStorage per workspaceId).
 * Stores transactions, categories, goals, savings, receipts, and sync queue.
 * PRIVACY GUARANTEE: Financial data lives only on the user's browser and their own Google Spreadsheet.
 */

import { DEFAULT_CATEGORIES } from '../constants/categories';
import type {
  Category,
  EntityMap,
  EntityName,
  Goal,
  Receipt,
  Saving,
  Transaction,
} from '../entities/finance';
import { nowIso, todayKey } from '../utils/date';

export interface SyncQueueItem {
  id: string;
  workspaceId: string;
  entity: EntityName;
  entityId: string;
  operation: 'upsert' | 'delete';
  baseSnapshot: unknown | null;
  attempts: number;
  lastError: string | null;
  createdAt: string;
}

interface WorkspaceCache {
  transactions: Transaction[];
  categories: Category[];
  goals: Goal[];
  savings: Saving[];
  receipts: Receipt[];
  syncQueue: SyncQueueItem[];
  lastSyncAt: string | null;
}

const STORAGE_PREFIX = 'gigan_finance_ws_';
const listeners = new Set<() => void>();

function emptyCache(): WorkspaceCache {
  return {
    transactions: [],
    categories: [],
    goals: [],
    savings: [],
    receipts: [],
    syncQueue: [],
    lastSyncAt: null,
  };
}

function readCache(workspaceId: string): WorkspaceCache {
  if (typeof window === 'undefined' || !workspaceId) return emptyCache();
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${workspaceId}`);
    if (!raw) return emptyCache();
    const parsed = JSON.parse(raw) as Partial<WorkspaceCache>;
    return {
      transactions: parsed.transactions ?? [],
      categories: parsed.categories ?? [],
      goals: parsed.goals ?? [],
      savings: parsed.savings ?? [],
      receipts: parsed.receipts ?? [],
      syncQueue: parsed.syncQueue ?? [],
      lastSyncAt: parsed.lastSyncAt ?? null,
    };
  } catch {
    return emptyCache();
  }
}

function writeCache(workspaceId: string, cache: WorkspaceCache): void {
  if (typeof window === 'undefined' || !workspaceId) return;
  window.localStorage.setItem(`${STORAGE_PREFIX}${workspaceId}`, JSON.stringify(cache));
  listeners.forEach((fn) => fn());
}

export function subscribeFinanceStore(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const localFinanceStore = {
  getAll<K extends EntityName>(workspaceId: string, entity: K): EntityMap[K][] {
    const cache = readCache(workspaceId);
    return (cache[entity] as EntityMap[K][]).filter((item) => !item.deletedAt);
  },

  getAllIncludingDeleted<K extends EntityName>(workspaceId: string, entity: K): EntityMap[K][] {
    const cache = readCache(workspaceId);
    return cache[entity] as EntityMap[K][];
  },

  getById<K extends EntityName>(workspaceId: string, entity: K, id: string): EntityMap[K] | null {
    const list = readCache(workspaceId)[entity] as EntityMap[K][];
    return list.find((item) => item.id === id) ?? null;
  },

  getLastSyncAt(workspaceId: string): string | null {
    return readCache(workspaceId).lastSyncAt;
  },

  setLastSyncAt(workspaceId: string, iso: string): void {
    const cache = readCache(workspaceId);
    cache.lastSyncAt = iso;
    writeCache(workspaceId, cache);
  },

  getSyncQueue(workspaceId: string): SyncQueueItem[] {
    return readCache(workspaceId).syncQueue;
  },

  getPendingCount(workspaceId: string): number {
    return readCache(workspaceId).syncQueue.length;
  },

  enqueue(
    workspaceId: string,
    entity: EntityName,
    entityId: string,
    operation: 'upsert' | 'delete',
    baseSnapshot: unknown | null,
  ): void {
    const cache = readCache(workspaceId);
    const existingIdx = cache.syncQueue.findIndex(
      (q) => q.entity === entity && q.entityId === entityId,
    );
    if (existingIdx >= 0) {
      cache.syncQueue[existingIdx] = {
        ...cache.syncQueue[existingIdx],
        operation,
        attempts: 0,
        lastError: null,
      };
    } else {
      cache.syncQueue.push({
        id: generateUuid(),
        workspaceId,
        entity,
        entityId,
        operation,
        baseSnapshot,
        attempts: 0,
        lastError: null,
        createdAt: nowIso(),
      });
    }
    writeCache(workspaceId, cache);
  },

  markQueueDone(workspaceId: string, queueId: string): void {
    const cache = readCache(workspaceId);
    cache.syncQueue = cache.syncQueue.filter((q) => q.id !== queueId);
    writeCache(workspaceId, cache);
  },

  markQueueError(workspaceId: string, queueId: string, message: string): void {
    const cache = readCache(workspaceId);
    cache.syncQueue = cache.syncQueue.map((q) =>
      q.id === queueId ? { ...q, attempts: q.attempts + 1, lastError: message } : q,
    );
    writeCache(workspaceId, cache);
  },

  upsertLocal<K extends EntityName>(
    workspaceId: string,
    entity: K,
    record: EntityMap[K],
    queueForSync = true,
  ): EntityMap[K] {
    const cache = readCache(workspaceId);
    const list = [...(cache[entity] as EntityMap[K][])];
    const idx = list.findIndex((item) => item.id === record.id);
    const previous = idx >= 0 ? list[idx] : null;
    const baseSnapshot = previous && previous.syncStatus === 'synced' ? { ...previous } : null;

    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.unshift(record);
    }
    (cache[entity] as EntityMap[K][]) = list;
    writeCache(workspaceId, cache);

    if (queueForSync) {
      this.enqueue(
        workspaceId,
        entity,
        record.id,
        record.deletedAt ? 'delete' : 'upsert',
        baseSnapshot,
      );
    }
    return record;
  },

  replaceFromRemote<K extends EntityName>(
    workspaceId: string,
    entity: K,
    records: EntityMap[K][],
  ): void {
    const cache = readCache(workspaceId);
    const localList = cache[entity] as EntityMap[K][];
    const pendingIds = new Set(
      cache.syncQueue.filter((q) => q.entity === entity).map((q) => q.entityId),
    );
    const mergedMap = new Map<string, EntityMap[K]>();
    for (const r of records) {
      mergedMap.set(r.id, r);
    }
    // Preserve any local unsynced changes
    for (const local of localList) {
      if (pendingIds.has(local.id)) {
        mergedMap.set(local.id, local);
      }
    }
    (cache[entity] as EntityMap[K][]) = [...mergedMap.values()];
    writeCache(workspaceId, cache);
  },

  seedDefaultCategories(workspaceId: string): Category[] {
    const existing = this.getAllIncludingDeleted(workspaceId, 'categories');
    if (existing.length > 0) return existing.filter((c) => !c.deletedAt);

    const now = nowIso();
    const created: Category[] = DEFAULT_CATEGORIES.map((def) => ({
      id: generateUuid(),
      workspaceId,
      name: def.name,
      type: def.type,
      icon: def.icon,
      color: def.color,
      isActive: true,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      version: 1,
      syncStatus: 'pending',
    }));

    const cache = readCache(workspaceId);
    cache.categories = created;
    for (const cat of created) {
      cache.syncQueue.push({
        id: generateUuid(),
        workspaceId,
        entity: 'categories',
        entityId: cat.id,
        operation: 'upsert',
        baseSnapshot: null,
        attempts: 0,
        lastError: null,
        createdAt: now,
      });
    }
    writeCache(workspaceId, cache);
    return created;
  },

  saveTransaction(
    workspaceId: string,
    userId: string,
    input: {
      id?: string;
      type: Transaction['type'];
      amount: number;
      categoryId: string | null;
      transactionDate?: string;
      description: string;
      receiptUrl?: string | null;
      savingId?: string | null;
      goalId?: string | null;
    },
  ): Transaction {
    const existing = input.id ? this.getById(workspaceId, 'transactions', input.id) : null;
    const now = nowIso();
    const tx: Transaction = {
      id: existing?.id ?? generateUuid(),
      workspaceId,
      type: input.type,
      amount: Math.round(Math.abs(input.amount)),
      categoryId: input.categoryId,
      transactionDate: input.transactionDate ?? todayKey(),
      description: input.description.trim(),
      receiptUrl: input.receiptUrl ?? existing?.receiptUrl ?? null,
      savingId: input.savingId ?? null,
      goalId: input.goalId ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
      createdBy: existing?.createdBy ?? userId,
      updatedBy: userId,
      version: (existing?.version ?? 0) + 1,
      syncStatus: 'pending',
    };
    return this.upsertLocal(workspaceId, 'transactions', tx, true);
  },

  deleteTransaction(workspaceId: string, userId: string, id: string): void {
    const existing = this.getById(workspaceId, 'transactions', id);
    if (!existing) return;
    const now = nowIso();
    this.upsertLocal(
      workspaceId,
      'transactions',
      {
        ...existing,
        deletedAt: now,
        updatedAt: now,
        updatedBy: userId,
        version: existing.version + 1,
        syncStatus: 'pending',
      },
      true,
    );
  },

  saveCategory(
    workspaceId: string,
    input: {
      id?: string;
      name: string;
      type: Category['type'];
      icon: string;
      color: string;
      isActive?: boolean;
    },
  ): Category {
    const existing = input.id ? this.getById(workspaceId, 'categories', input.id) : null;
    const now = nowIso();
    const cat: Category = {
      id: existing?.id ?? generateUuid(),
      workspaceId,
      name: input.name.trim(),
      type: input.type,
      icon: input.icon,
      color: input.color,
      isActive: input.isActive ?? existing?.isActive ?? true,
      isDefault: existing?.isDefault ?? false,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      syncStatus: 'pending',
    };
    return this.upsertLocal(workspaceId, 'categories', cat, true);
  },

  saveGoal(
    workspaceId: string,
    input: {
      id?: string;
      name: string;
      targetAmount: number;
      initialAmount?: number;
      startDate?: string;
      targetDate?: string | null;
      categoryId?: string | null;
      description?: string;
      status?: Goal['status'];
    },
  ): Goal {
    const existing = input.id ? this.getById(workspaceId, 'goals', input.id) : null;
    const now = nowIso();
    const goal: Goal = {
      id: existing?.id ?? generateUuid(),
      workspaceId,
      name: input.name.trim(),
      targetAmount: Math.round(Math.abs(input.targetAmount)),
      initialAmount: Math.round(Math.abs(input.initialAmount ?? existing?.initialAmount ?? 0)),
      startDate: input.startDate ?? existing?.startDate ?? todayKey(),
      targetDate: input.targetDate ?? existing?.targetDate ?? null,
      categoryId: input.categoryId ?? existing?.categoryId ?? null,
      description: (input.description ?? existing?.description ?? '').trim(),
      status: input.status ?? existing?.status ?? 'active',
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      syncStatus: 'pending',
    };
    return this.upsertLocal(workspaceId, 'goals', goal, true);
  },

  deleteGoal(workspaceId: string, id: string): void {
    const existing = this.getById(workspaceId, 'goals', id);
    if (!existing) return;
    const now = nowIso();
    this.upsertLocal(
      workspaceId,
      'goals',
      {
        ...existing,
        deletedAt: now,
        updatedAt: now,
        version: existing.version + 1,
        syncStatus: 'pending',
      },
      true,
    );
  },

  saveSaving(
    workspaceId: string,
    input: {
      id?: string;
      name: string;
      targetAmount: number;
      initialAmount?: number;
      description?: string;
      ownerLabel?: string;
    },
  ): Saving {
    const existing = input.id ? this.getById(workspaceId, 'savings', input.id) : null;
    const now = nowIso();
    const saving: Saving = {
      id: existing?.id ?? generateUuid(),
      workspaceId,
      name: input.name.trim(),
      targetAmount: Math.round(Math.abs(input.targetAmount)),
      initialAmount: Math.round(Math.abs(input.initialAmount ?? existing?.initialAmount ?? 0)),
      description: (input.description ?? existing?.description ?? '').trim(),
      ownerLabel: (input.ownerLabel ?? existing?.ownerLabel ?? '').trim(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      syncStatus: 'pending',
    };
    return this.upsertLocal(workspaceId, 'savings', saving, true);
  },

  deleteSaving(workspaceId: string, id: string): void {
    const existing = this.getById(workspaceId, 'savings', id);
    if (!existing) return;
    const now = nowIso();
    this.upsertLocal(
      workspaceId,
      'savings',
      {
        ...existing,
        deletedAt: now,
        updatedAt: now,
        version: existing.version + 1,
        syncStatus: 'pending',
      },
      true,
    );
  },
};
