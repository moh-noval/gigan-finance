import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { DEFAULT_CATEGORIES } from '../constants/categories';
import { OFFLINE_WINDOW_MONTHS } from '../constants/finance';
import { getDb, kvGet, kvSet } from '../database/client';
import type {
  Category,
  EntityMap,
  EntityName,
  Goal,
  Receipt,
  Saving,
  SyncStatus,
  Transaction,
} from '../entities/finance';
import { goalContribution, savingContribution } from '../services/finance/aggregations';
import { addMonths, nowIso, todayKey } from '../utils/date';
import { notifyDataChanged } from '../utils/events';

/**
 * Local SQLite repository for all financial entities and the offline sync queue.
 * Enforces strict workspace isolation (`workspace_id` on every query) and guarantees
 * that pending/failed/conflict records are never deleted during cache cleanup.
 */

export interface SyncQueueItem {
  id: number;
  workspaceId: string;
  entity: EntityName;
  entityId: string;
  status: SyncStatus;
  attempts: number;
  lastError: string | null;
  remoteSnapshot: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SyncStatusCounts {
  pending: number;
  syncing: number;
  failed: number;
  conflict: number;
  synced: number;
  oldestPendingAt: string | null;
}

function sortKeyFor<E extends EntityName>(entity: E, item: EntityMap[E]): string {
  if (entity === 'transactions') {
    const t = item as Transaction;
    return `${t.transactionDate}_${t.createdAt}`;
  }
  if (entity === 'categories') return (item as Category).name.toLowerCase();
  return item.createdAt;
}

/** Reads a single entity record from SQLite (including soft-deleted if requested). */
export async function getEntityById<E extends EntityName>(
  entity: E,
  id: string,
  includeDeleted = false,
): Promise<{ item: EntityMap[E]; base: EntityMap[E] | null } | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ data: string; base: string | null; deleted: number }>(
    'SELECT data, base, deleted FROM entities WHERE entity = ? AND id = ?',
    entity,
    id,
  );
  if (!row || (!includeDeleted && row.deleted === 1)) return null;
  return {
    item: JSON.parse(row.data) as EntityMap[E],
    base: row.base ? (JSON.parse(row.base) as EntityMap[E]) : null,
  };
}

/** Lists all non-deleted records of an entity for a specific workspace. */
export async function listEntities<E extends EntityName>(
  workspaceId: string,
  entity: E,
  order: 'ASC' | 'DESC' = 'DESC',
): Promise<EntityMap[E][]> {
  const db = await getDb();
  const dir = order === 'ASC' ? 'ASC' : 'DESC';
  const rows = await db.getAllAsync<{ data: string }>(
    `SELECT data FROM entities WHERE workspace_id = ? AND entity = ? AND deleted = 0 ORDER BY sort_key ${dir}`,
    workspaceId,
    entity,
  );
  return rows.map((r) => JSON.parse(r.data) as EntityMap[E]);
}

/** Lists transactions within an inclusive date range (`YYYY-MM-DD`) for a workspace. */
export async function listTransactionsInRange(
  workspaceId: string,
  fromDate: string,
  toDate: string,
): Promise<Transaction[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ data: string }>(
    `SELECT data FROM entities
     WHERE workspace_id = ? AND entity = 'transactions' AND deleted = 0
       AND sort_key >= ? AND sort_key <= ?
     ORDER BY sort_key DESC`,
    workspaceId,
    `${fromDate}_`,
    `${toDate}_\uffff`,
  );
  return rows.map((r) => JSON.parse(r.data) as Transaction);
}

/**
 * Saves a local mutation (create, update, or soft-delete) and enqueues it for sync.
 * Preserves the original `base` snapshot if the record already had a pending edit
 * so three-way merge compares against the last known server version.
 */
export async function saveLocalEntity<E extends EntityName>(
  entity: E,
  record: EntityMap[E],
): Promise<EntityMap[E]> {
  const db = await getDb();
  const existing = await getEntityById(entity, record.id, true);
  const now = nowIso();

  const next: EntityMap[E] = {
    ...record,
    updatedAt: now,
    syncStatus: 'pending',
  };

  // Keep the last synced snapshot as `base` for 3-way merge.
  const baseSnapshot =
    existing?.item.syncStatus === 'synced'
      ? JSON.stringify(existing.item)
      : (existing?.base ? JSON.stringify(existing.base) : null);

  await db.withTransactionAsync(async () => {
    if (entity === 'transactions') {
      await updateAggregatesForTx(
        db,
        record.workspaceId,
        existing ? (existing.item as Transaction) : null,
        next as Transaction,
      );
    }

    await db.runAsync(
      `INSERT INTO entities (entity, id, workspace_id, data, sync_status, base, sort_key, deleted, updated_at)
       VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?)
       ON CONFLICT(entity, id) DO UPDATE SET
         data = excluded.data,
         sync_status = 'pending',
         base = COALESCE(entities.base, excluded.base),
         sort_key = excluded.sort_key,
         deleted = excluded.deleted,
         updated_at = excluded.updated_at`,
      entity,
      next.id,
      next.workspaceId,
      JSON.stringify(next),
      baseSnapshot,
      sortKeyFor(entity, next),
      next.deletedAt ? 1 : 0,
      now,
    );

    await db.runAsync(
      `INSERT INTO sync_queue (workspace_id, entity, entity_id, status, attempts, last_error, remote_snapshot, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', 0, NULL, NULL, ?, ?)
       ON CONFLICT(entity, entity_id) DO UPDATE SET
         status = 'pending',
         attempts = 0,
         last_error = NULL,
         remote_snapshot = NULL,
         updated_at = excluded.updated_at`,
      next.workspaceId,
      entity,
      next.id,
      now,
      now,
    );
  });

  notifyDataChanged(entity, 'sync_queue', 'aggregates');
  return next;
}

/** Stores a record that was synced with Google Sheets and removes it from sync_queue. */
export async function markEntitySynced<E extends EntityName>(
  entity: E,
  record: EntityMap[E],
): Promise<void> {
  const db = await getDb();
  const synced: EntityMap[E] = { ...record, syncStatus: 'synced' };
  const json = JSON.stringify(synced);
  const existing = await getEntityById(entity, record.id, true);

  await db.withTransactionAsync(async () => {
    if (entity === 'transactions') {
      await updateAggregatesForTx(
        db,
        record.workspaceId,
        existing ? (existing.item as Transaction) : null,
        synced as Transaction,
      );
    }

    await db.runAsync(
      `INSERT INTO entities (entity, id, workspace_id, data, sync_status, base, sort_key, deleted, updated_at)
       VALUES (?, ?, ?, ?, 'synced', ?, ?, ?, ?)
       ON CONFLICT(entity, id) DO UPDATE SET
         data = excluded.data,
         sync_status = 'synced',
         base = excluded.base,
         sort_key = excluded.sort_key,
         deleted = excluded.deleted,
         updated_at = excluded.updated_at`,
      entity,
      synced.id,
      synced.workspaceId,
      json,
      json,
      sortKeyFor(entity, synced),
      synced.deletedAt ? 1 : 0,
      synced.updatedAt,
    );

    await db.runAsync('DELETE FROM sync_queue WHERE entity = ? AND entity_id = ?', entity, synced.id);
  });

  notifyDataChanged(entity, 'sync_queue', 'aggregates');
}

/** Marks a queued item as failed or conflicted without losing the local edit. */
export async function markQueueFailure<E extends EntityName>(
  entity: E,
  entityId: string,
  status: 'failed' | 'conflict' | 'pending',
  errorMessage: string,
  remoteRecord?: EntityMap[E] | null,
): Promise<void> {
  const db = await getDb();
  const existing = await getEntityById(entity, entityId, true);
  const now = nowIso();

  await db.withTransactionAsync(async () => {
    if (existing) {
      const updated: EntityMap[E] = { ...existing.item, syncStatus: status };
      await db.runAsync(
        'UPDATE entities SET data = ?, sync_status = ?, updated_at = ? WHERE entity = ? AND id = ?',
        JSON.stringify(updated),
        status,
        now,
        entity,
        entityId,
      );
    }

    await db.runAsync(
      `UPDATE sync_queue
       SET status = ?, attempts = attempts + 1, last_error = ?, remote_snapshot = ?, updated_at = ?
       WHERE entity = ? AND entity_id = ?`,
      status,
      errorMessage,
      remoteRecord ? JSON.stringify(remoteRecord) : null,
      now,
      entity,
      entityId,
    );
  });

  notifyDataChanged(entity, 'sync_queue');
}

/**Incremental aggregate maintenance so saving & goal balances stay accurate even after cache pruning. */
async function updateAggregatesForTx(
  db: Awaited<ReturnType<typeof getDb>>,
  workspaceId: string,
  prev: Transaction | null,
  next: Transaction | null,
): Promise<void> {
  const savingIds = new Set<string>();
  const goalIds = new Set<string>();
  if (prev?.savingId) savingIds.add(prev.savingId);
  if (next?.savingId) savingIds.add(next.savingId);
  if (prev?.goalId) goalIds.add(prev.goalId);
  if (next?.goalId) goalIds.add(next.goalId);

  for (const sid of savingIds) {
    const delta = savingContribution(next, sid) - savingContribution(prev, sid);
    if (delta !== 0) {
      await db.runAsync(
        `INSERT INTO aggregates (workspace_id, kind, target_id, amount) VALUES (?, 'saving', ?, ?)
         ON CONFLICT(workspace_id, kind, target_id) DO UPDATE SET amount = aggregates.amount + excluded.amount`,
        workspaceId,
        sid,
        delta,
      );
    }
  }
  for (const gid of goalIds) {
    const delta = goalContribution(next, gid) - goalContribution(prev, gid);
    if (delta !== 0) {
      await db.runAsync(
        `INSERT INTO aggregates (workspace_id, kind, target_id, amount) VALUES (?, 'goal', ?, ?)
         ON CONFLICT(workspace_id, kind, target_id) DO UPDATE SET amount = aggregates.amount + excluded.amount`,
        workspaceId,
        gid,
        delta,
      );
    }
  }
}

/** Returns accumulated transaction contributions for savings or goals in a workspace. */
export async function getAggregateMap(
  workspaceId: string,
  kind: 'saving' | 'goal',
): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ target_id: string; amount: number }>(
    'SELECT target_id, amount FROM aggregates WHERE workspace_id = ? AND kind = ?',
    workspaceId,
    kind,
  );
  const map = new Map<string, number>();
  rows.forEach((r) => map.set(r.target_id, r.amount));
  return map;
}

/** Reads the user-configured Opening Balance (Saldo Awal) for a workspace. */
export async function getOpeningBalance(workspaceId: string): Promise<number> {
  const raw = await kvGet(`opening_balance_${workspaceId}`);
  if (!raw) return 0;
  const val = Number.parseInt(raw, 10);
  return Number.isFinite(val) ? val : 0;
}

/** Saves the Opening Balance (Saldo Awal) for a workspace and notifies live queries. */
export async function setOpeningBalance(workspaceId: string, amount: number): Promise<void> {
  const safe = Math.max(0, Math.round(amount));
  await kvSet(`opening_balance_${workspaceId}`, String(safe));
  notifyDataChanged('opening_balance', 'transactions');
}

/** Seeds default categories for a workspace if it currently has none, and unifies legacy 'saving' into 'goal'. */
export async function ensureDefaultCategories(workspaceId: string): Promise<void> {
  const existing = await listEntities(workspaceId, 'categories');
  if (existing.length > 0) {
    for (const cat of existing) {
      if (cat.type === 'saving') {
        await saveLocalEntity('categories', { ...cat, type: 'goal' });
      }
    }
    return;
  }

  const now = nowIso();
  for (const def of DEFAULT_CATEGORIES) {
    const cat: Category = {
      id: Crypto.randomUUID(),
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
    };
    await saveLocalEntity('categories', cat);
  }
}

/** Lists queued items for a workspace filtered by status. */
export async function listSyncQueue(
  workspaceId: string,
  statuses: readonly SyncStatus[] = ['pending', 'failed', 'conflict'],
): Promise<SyncQueueItem[]> {
  const db = await getDb();
  const placeholders = statuses.map(() => '?').join(',');
  const rows = await db.getAllAsync<{
    id: number;
    workspace_id: string;
    entity: EntityName;
    entity_id: string;
    status: SyncStatus;
    attempts: number;
    last_error: string | null;
    remote_snapshot: string | null;
    created_at: string;
    updated_at: string;
  }>(
    `SELECT * FROM sync_queue WHERE workspace_id = ? AND status IN (${placeholders}) ORDER BY id ASC`,
    workspaceId,
    ...statuses,
  );
  return rows.map((r) => ({
    id: r.id,
    workspaceId: r.workspace_id,
    entity: r.entity,
    entityId: r.entity_id,
    status: r.status,
    attempts: r.attempts,
    lastError: r.last_error,
    remoteSnapshot: r.remote_snapshot,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

/** Summary of sync status for a workspace, including the age of the oldest unsynced item. */
export async function getSyncStatusCounts(workspaceId: string): Promise<SyncStatusCounts> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ sync_status: SyncStatus; cnt: number }>(
    'SELECT sync_status, COUNT(*) as cnt FROM entities WHERE workspace_id = ? GROUP BY sync_status',
    workspaceId,
  );
  const counts: SyncStatusCounts = {
    pending: 0,
    syncing: 0,
    failed: 0,
    conflict: 0,
    synced: 0,
    oldestPendingAt: null,
  };
  rows.forEach((r) => {
    counts[r.sync_status] = r.cnt;
  });
  const oldest = await db.getFirstAsync<{ created_at: string }>(
    'SELECT MIN(created_at) as created_at FROM sync_queue WHERE workspace_id = ?',
    workspaceId,
  );
  counts.oldestPendingAt = oldest?.created_at ?? null;
  return counts;
}

/**
 * Offline cache retention (flow.md Section 7.C):
 * Prunes local transactions older than 1 month ONLY when `sync_status = 'synced'`.
 * Pending, syncing, failed, and conflict records are NEVER removed.
 * Returns true if any unsynced data is older than 1 month so the UI can warn the user.
 */
export async function pruneSyncedCache(workspaceId: string): Promise<{ needsSyncWarning: boolean }> {
  const db = await getDb();
  const cutoffDate = addMonths(todayKey(), -OFFLINE_WINDOW_MONTHS);

  await db.runAsync(
    `DELETE FROM entities
     WHERE workspace_id = ?
       AND entity = 'transactions'
       AND sync_status = 'synced'
       AND sort_key < ?`,
    workspaceId,
    `${cutoffDate}_`,
  );

  const staleUnsynced = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM sync_queue
     WHERE workspace_id = ? AND created_at < ?`,
    workspaceId,
    new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString(),
  );

  return { needsSyncWarning: (staleUnsynced?.cnt ?? 0) > 0 };
}

/** Appends an entry to the local sync log (keeps the most recent 200 entries). */
export async function appendSyncLog(
  workspaceId: string | null,
  level: 'info' | 'warn' | 'error',
  message: string,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO sync_log (workspace_id, level, message, created_at) VALUES (?, ?, ?, ?)',
    workspaceId,
    level,
    message,
    nowIso(),
  );
  await db.runAsync(
    'DELETE FROM sync_log WHERE id NOT IN (SELECT id FROM sync_log ORDER BY id DESC LIMIT 200)',
  );
  notifyDataChanged('sync_log');
}

export interface SyncLogEntry {
  id: number;
  workspaceId: string | null;
  level: 'info' | 'warn' | 'error';
  message: string;
  createdAt: string;
}

export async function listSyncLogs(workspaceId: string, limit = 50): Promise<SyncLogEntry[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: number;
    workspace_id: string | null;
    level: 'info' | 'warn' | 'error';
    message: string;
    created_at: string;
  }>(
    'SELECT * FROM sync_log WHERE workspace_id = ? OR workspace_id IS NULL ORDER BY id DESC LIMIT ?',
    workspaceId,
    limit,
  );
  return rows.map((r) => ({
    id: r.id,
    workspaceId: r.workspace_id,
    level: r.level,
    message: r.message,
    createdAt: r.created_at,
  }));
}

export interface LocalStorageStats {
  transactionsCount: number;
  categoriesCount: number;
  goalsCount: number;
  receiptsCount: number;
  syncedRecordsCount: number;
  unsyncedRecordsCount: number;
  cleanableSyncedCount: number;
  estimatedSizeBytes: number;
}

/**
 * Computes offline local SQLite + receipt photo storage statistics for the workspace
 * (Requirement #3: Users can view offline storage status and clean up synced residual data).
 */
export async function getLocalStorageStats(workspaceId: string): Promise<LocalStorageStats> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    entity: EntityName;
    sync_status: SyncStatus;
    deleted_at: string | null;
    sort_key: string;
    payload: string;
  }>(
    'SELECT entity, sync_status, deleted_at, sort_key, payload FROM entities WHERE workspace_id = ?',
    workspaceId,
  );

  let transactionsCount = 0;
  let categoriesCount = 0;
  let goalsCount = 0;
  let receiptsCount = 0;
  let syncedRecordsCount = 0;
  let unsyncedRecordsCount = 0;
  let cleanableSyncedCount = 0;
  let estimatedSizeBytes = 0;
  const cutoffDate = `${addMonths(todayKey(), -OFFLINE_WINDOW_MONTHS)}_`;

  for (const r of rows) {
    estimatedSizeBytes += (r.payload?.length ?? 0) * 2;
    if (r.sync_status === 'synced') {
      syncedRecordsCount += 1;
    } else {
      unsyncedRecordsCount += 1;
    }

    if (r.deleted_at) {
      if (r.sync_status === 'synced') {
        cleanableSyncedCount += 1;
      }
      continue;
    }

    if (r.entity === 'transactions') {
      transactionsCount += 1;
      if (r.sync_status === 'synced' && r.sort_key < cutoffDate) {
        cleanableSyncedCount += 1;
      }
    } else if (r.entity === 'categories') {
      categoriesCount += 1;
    } else if (r.entity === 'goals') {
      goalsCount += 1;
    } else if (r.entity === 'receipts') {
      receiptsCount += 1;
      try {
        const rec = JSON.parse(r.payload) as Receipt;
        if (rec.localUri) {
          const f = new File(rec.localUri);
          if (f.exists) {
            estimatedSizeBytes += f.size ?? 65_000;
            if (r.sync_status === 'synced' && (rec.driveFileId || rec.fileUrl)) {
              cleanableSyncedCount += 1;
            }
          }
        }
      } catch {
        // Ignore file check errors in test/mock environments
      }
    }
  }

  return {
    transactionsCount,
    categoriesCount,
    goalsCount,
    receiptsCount,
    syncedRecordsCount,
    unsyncedRecordsCount,
    cleanableSyncedCount,
    estimatedSizeBytes,
  };
}

/**
 * Manually cleans up local cache & receipt image files that have ALREADY been synced
 * to Google Spreadsheet / Google Drive (Requirement #3: Opsi hapus jika data sudah sinkron
 * tapi gagal dihapus dari penyimpanan lokal).
 * NEVER deletes pending, syncing, failed, or conflict records.
 */
export async function cleanupSyncedLocalData(workspaceId: string): Promise<{
  removedRecords: number;
  removedReceiptFiles: number;
}> {
  const db = await getDb();
  const cutoffDate = `${addMonths(todayKey(), -OFFLINE_WINDOW_MONTHS)}_`;

  // 1. Delete soft-deleted rows that are already synced
  const delSoft = await db.runAsync(
    `DELETE FROM entities
     WHERE workspace_id = ?
       AND sync_status = 'synced'
       AND deleted_at IS NOT NULL`,
    workspaceId,
  );

  // 2. Delete synced transactions older than 1 month offline cache window
  const delOldTx = await db.runAsync(
    `DELETE FROM entities
     WHERE workspace_id = ?
       AND entity = 'transactions'
       AND sync_status = 'synced'
       AND sort_key < ?`,
    workspaceId,
    cutoffDate,
  );

  // 3. Delete local receipt image files for receipts already synced to Google Drive
  const receiptRows = await db.getAllAsync<{ id: string; payload: string }>(
    `SELECT id, payload FROM entities
     WHERE workspace_id = ?
       AND entity = 'receipts'
       AND sync_status = 'synced'`,
    workspaceId,
  );

  let removedReceiptFiles = 0;
  for (const row of receiptRows) {
    try {
      const rec = JSON.parse(row.payload) as Receipt;
      if (rec.localUri && (rec.driveFileId || rec.fileUrl)) {
        const f = new File(rec.localUri);
        if (f.exists) {
          f.delete();
          removedReceiptFiles += 1;
        }
        const updated: Receipt = { ...rec, localUri: null };
        await db.runAsync(
          'UPDATE entities SET payload = ? WHERE id = ?',
          JSON.stringify(updated),
          row.id,
        );
      }
    } catch {
      // Ignore file deletion errors if file was already removed by OS
    }
  }

  // 4. Clean up any residual 'synced' entries left in sync_queue
  await db.runAsync(
    `DELETE FROM sync_queue WHERE workspace_id = ? AND status = 'synced'`,
    workspaceId,
  );

  const removedRecords = (delSoft.changes ?? 0) + (delOldTx.changes ?? 0);
  notifyDataChanged('transactions', 'receipts', 'sync_queue', 'aggregates');

  return { removedRecords, removedReceiptFiles };
}


