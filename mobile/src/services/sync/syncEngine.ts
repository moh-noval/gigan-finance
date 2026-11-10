import { SYNC_BATCH_SIZE, SYNC_MAX_ATTEMPTS } from '../../constants/finance';
import type {
  EntityMap,
  EntityName,
  Receipt,
  Transaction,
} from '../../entities/finance';
import {
  appendSyncLog,
  getAggregateMap,
  getEntityById,
  listEntities,
  listSyncQueue,
  markEntitySynced,
  markQueueFailure,
  pruneSyncedCache,
  saveLocalEntity,
} from '../../repositories/localRepository';
import type { IRemoteFinanceDataSource } from '../../repositories/remoteDataSource';
import { nowIso } from '../../utils/date';
import { toAppError } from '../../utils/errors';
import { uploadReceiptToDrive } from '../google/googleDriveService';
import { googleSheetsDataSource } from '../google/googleSheetsDataSource';
import { threeWayMerge } from './merge';

/**
 * Offline-First Synchronization Engine (flow.md Section 7).
 *
 * Guarantees:
 *  - Single-flight per workspace (concurrent sync calls coalesce).
 *  - Idempotent batch push by UUID.
 *  - Optimistic concurrency with `version` + 3-way field merge (`threeWayMerge`)
 *    so non-overlapping concurrent family edits merge automatically and real
 *    field conflicts are surfaced without losing either side's data.
 *  - Pending receipt photos are uploaded to Google Drive before pushing the receipt/transaction.
 *  - Local pending/failed/conflict data is never deleted.
 */

export interface SyncProgress {
  phase: 'idle' | 'validating' | 'uploading_receipts' | 'pushing' | 'pulling' | 'completed' | 'error';
  completed: number;
  total: number;
  message: string;
}

type ProgressListener = (progress: SyncProgress) => void;

const listeners = new Set<ProgressListener>();
let activeSyncPromise: Promise<SyncRunResult> | null = null;

export function subscribeSyncProgress(listener: ProgressListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitProgress(progress: SyncProgress): void {
  listeners.forEach((l) => l(progress));
}

export interface SyncRunResult {
  pushed: number;
  pulled: number;
  conflicts: number;
  failed: number;
  needsSyncWarning: boolean;
  errorMessage: string | null;
}

/**
 * Runs a full push + pull synchronization cycle for the given workspace and spreadsheet.
 */
export async function syncWorkspace(params: {
  workspaceId: string;
  spreadsheetId: string;
  driveFolderId?: string | null;
  includeFailed?: boolean;
  remote?: IRemoteFinanceDataSource;
}): Promise<SyncRunResult> {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = executeSync(params).finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}

async function executeSync(params: {
  workspaceId: string;
  spreadsheetId: string;
  driveFolderId?: string | null;
  includeFailed?: boolean;
  remote?: IRemoteFinanceDataSource;
}): Promise<SyncRunResult> {
  const { workspaceId, spreadsheetId, driveFolderId } = params;
  const remote = params.remote ?? googleSheetsDataSource;

  let pushed = 0;
  let pulled = 0;
  let conflicts = 0;
  let failed = 0;

  try {
    emitProgress({
      phase: 'validating',
      completed: 0,
      total: 1,
      message: 'Memvalidasi struktur Google Spreadsheet...',
    });
    await remote.ensureStructure(spreadsheetId);

    const statuses = params.includeFailed ? (['pending', 'failed'] as const) : (['pending'] as const);
    const queue = await listSyncQueue(workspaceId, statuses);

    // 1. Upload any pending local receipt photos to Google Drive first.
    emitProgress({
      phase: 'uploading_receipts',
      completed: 0,
      total: queue.length,
      message: 'Mengunggah foto struk ke Google Drive...',
    });
    await uploadPendingReceipts(workspaceId, driveFolderId ?? null);

    // 2. Pull current remote snapshot so we can detect concurrent changes before pushing.
    emitProgress({
      phase: 'pushing',
      completed: 0,
      total: queue.length,
      message: 'Menyinkronkan perubahan lokal ke Google Sheets...',
    });
    const remoteSnapshot = await remote.pullAll(spreadsheetId, workspaceId);
    const remoteByEntity = indexSnapshot(remoteSnapshot);

    const savingAgg = await getAggregateMap(workspaceId, 'saving');
    const goalAgg = await getAggregateMap(workspaceId, 'goal');

    const toUpsertByEntity: { [E in EntityName]: EntityMap[E][] } = {
      categories: [],
      savings: [],
      goals: [],
      transactions: [],
      receipts: [],
    };

    for (let i = 0; i < queue.length; i += 1) {
      const q = queue[i];
      if (!params.includeFailed && q.attempts >= SYNC_MAX_ATTEMPTS) continue;

      const localEntry = await getEntityById(q.entity, q.entityId, true);
      if (!localEntry) continue;

      const localItem = localEntry.item;
      const baseItem = localEntry.base;
      const remoteItem = remoteByEntity[q.entity].get(q.entityId) as EntityMap[typeof q.entity] | undefined;

      if (remoteItem && (!baseItem || remoteItem.version > baseItem.version)) {
        // Remote changed since our base snapshot -> run 3-way merge.
        const { merged, conflictingFields } = threeWayMerge(baseItem, localItem, remoteItem);
        if (conflictingFields.length > 0) {
          conflicts += 1;
          await markQueueFailure(
            q.entity,
            q.entityId,
            'conflict',
            `Konflik pada kolom: ${conflictingFields.join(', ')}`,
            remoteItem,
          );
          await appendSyncLog(
            workspaceId,
            'warn',
            `Konflik terdeteksi pada ${q.entity} (${q.entityId}): ${conflictingFields.join(', ')}`,
          );
          continue;
        }
        const nextMerged = {
          ...merged,
          version: remoteItem.version + 1,
          updatedAt: nowIso(),
          syncStatus: 'synced' as const,
        };
        (toUpsertByEntity[q.entity] as EntityMap[typeof q.entity][]).push(nextMerged);
      } else {
        const nextVersion = remoteItem ? remoteItem.version + 1 : localItem.version;
        const ready = {
          ...localItem,
          version: nextVersion,
          syncStatus: 'synced' as const,
        };
        (toUpsertByEntity[q.entity] as EntityMap[typeof q.entity][]).push(ready);
      }

      emitProgress({
        phase: 'pushing',
        completed: i + 1,
        total: queue.length,
        message: `Menyiapkan item ${i + 1} dari ${queue.length}...`,
      });
    }

    // Push in dependency order, batched by SYNC_BATCH_SIZE.
    const entityOrder: EntityName[] = ['categories', 'savings', 'goals', 'transactions', 'receipts'];
    for (const entity of entityOrder) {
      const list = toUpsertByEntity[entity];
      const derived = entity === 'savings' ? savingAgg : entity === 'goals' ? goalAgg : undefined;

      for (let offset = 0; offset < list.length; offset += SYNC_BATCH_SIZE) {
        const batch = list.slice(offset, offset + SYNC_BATCH_SIZE);
        try {
          await remote.upsertBatch(spreadsheetId, entity, batch, derived);
          for (const item of batch) {
            await markEntitySynced(entity, item);
            pushed += 1;
          }
        } catch (err) {
          const appErr = toAppError(err);
          for (const item of batch) {
            failed += 1;
            await markQueueFailure(entity, item.id, 'failed', appErr.message);
          }
          await appendSyncLog(workspaceId, 'error', appErr.message);
          throw appErr;
        }
      }
    }

    // 3. Pull remote changes into local SQLite cache (without overwriting any unresolved local queue item).
    emitProgress({
      phase: 'pulling',
      completed: 0,
      total: entityOrder.length,
      message: 'Mengambil pembaruan terbaru dari Google Sheets...',
    });

    const freshSnapshot = pushed > 0 ? await remote.pullAll(spreadsheetId, workspaceId) : remoteSnapshot;
    const remainingQueue = await listSyncQueue(workspaceId, ['pending', 'failed', 'conflict']);
    const lockedKeys = new Set(remainingQueue.map((q) => `${q.entity}:${q.entityId}`));

    for (let idx = 0; idx < entityOrder.length; idx += 1) {
      const entity = entityOrder[idx];
      const remoteList = freshSnapshot[entity] as EntityMap[typeof entity][];
      for (const remoteRec of remoteList) {
        if (lockedKeys.has(`${entity}:${remoteRec.id}`)) continue;
        const local = await getEntityById(entity, remoteRec.id, true);
        if (
          !local ||
          local.item.version !== remoteRec.version ||
          local.item.updatedAt !== remoteRec.updatedAt ||
          local.item.deletedAt !== remoteRec.deletedAt
        ) {
          await markEntitySynced(entity, remoteRec);
          pulled += 1;
        }
      }
      emitProgress({
        phase: 'pulling',
        completed: idx + 1,
        total: entityOrder.length,
        message: `Memperbarui data lokal (${idx + 1}/${entityOrder.length})...`,
      });
    }

    const { needsSyncWarning } = await pruneSyncedCache(workspaceId);
    await appendSyncLog(
      workspaceId,
      'info',
      `Sinkronisasi selesai: ${pushed} dikirim, ${pulled} diterima, ${conflicts} konflik.`,
    );

    emitProgress({
      phase: 'completed',
      completed: 1,
      total: 1,
      message: 'Sinkronisasi berhasil.',
    });

    return {
      pushed,
      pulled,
      conflicts,
      failed,
      needsSyncWarning,
      errorMessage: null,
    };
  } catch (err) {
    const appErr = toAppError(err);
    await appendSyncLog(workspaceId, 'error', appErr.message);
    emitProgress({
      phase: 'error',
      completed: 0,
      total: 1,
      message: appErr.message,
    });
    const { needsSyncWarning } = await pruneSyncedCache(workspaceId);
    return {
      pushed,
      pulled,
      conflicts,
      failed,
      needsSyncWarning,
      errorMessage: appErr.message,
    };
  }
}

/** Resolves a conflict by choosing either the local edit or the remote Google Sheets version. */
export async function resolveConflict<E extends EntityName>(params: {
  entity: E;
  entityId: string;
  resolution: 'keep_local' | 'use_remote';
  remoteRecord: EntityMap[E];
}): Promise<void> {
  const local = await getEntityById(params.entity, params.entityId, true);
  if (!local) return;

  if (params.resolution === 'use_remote') {
    await markEntitySynced(params.entity, params.remoteRecord);
    return;
  }

  // Keep local: rebase onto remote version so the next sync pushes cleanly.
  const rebased: EntityMap[E] = {
    ...local.item,
    version: params.remoteRecord.version,
    updatedAt: nowIso(),
  };
  await markEntitySynced(params.entity, params.remoteRecord);
  await saveLocalEntity(params.entity, rebased);
}

function indexSnapshot(snapshot: {
  transactions: Transaction[];
  categories: EntityMap['categories'][];
  goals: EntityMap['goals'][];
  savings: EntityMap['savings'][];
  receipts: Receipt[];
}): { [E in EntityName]: Map<string, EntityMap[E]> } {
  return {
    transactions: new Map(snapshot.transactions.map((i) => [i.id, i])),
    categories: new Map(snapshot.categories.map((i) => [i.id, i])),
    goals: new Map(snapshot.goals.map((i) => [i.id, i])),
    savings: new Map(snapshot.savings.map((i) => [i.id, i])),
    receipts: new Map(snapshot.receipts.map((i) => [i.id, i])),
  };
}

/** Uploads any local receipt photo whose `fileUrl` is still empty and updates the linked transaction. */
async function uploadPendingReceipts(
  workspaceId: string,
  driveFolderId: string | null,
): Promise<void> {
  const receipts = await listEntities(workspaceId, 'receipts');
  for (const r of receipts) {
    if (r.fileUrl || !r.localUri) continue;
    try {
      const uploaded = await uploadReceiptToDrive({
        localUri: r.localUri,
        fileName: r.fileName,
        folderId: driveFolderId,
      });
      const updatedReceipt: Receipt = {
        ...r,
        fileUrl: uploaded.fileUrl,
        driveFileId: uploaded.fileId,
        uploadedAt: nowIso(),
      };
      await saveLocalEntity('receipts', updatedReceipt);

      const txEntry = await getEntityById('transactions', r.transactionId, true);
      if (txEntry) {
        await saveLocalEntity('transactions', {
          ...txEntry.item,
          receiptUrl: uploaded.fileUrl,
        });
      }
    } catch {
      // Leave localUri intact; it will retry on the next sync.
    }
  }
}

