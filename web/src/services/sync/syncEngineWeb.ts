/**
 * @file syncEngineWeb.ts
 * @description Bidirectional synchronization engine between browser localFinanceStore
 * and the user's Google Spreadsheet. Uses field-level 3-way merge for conflict safety.
 */

import type { EntityMap, EntityName, Goal, Saving, Transaction } from '../../entities/finance';
import { localFinanceStore } from '../../repositories/localFinanceStore';
import { nowIso } from '../../utils/date';
import { errorMessage } from '../../utils/errors';
import { goalBalance, savingBalance } from '../finance/aggregations';
import {
  pullRemoteSnapshotWeb,
  pushEntityUpsertsWeb,
  type RemoteSnapshot,
} from '../google/googleSheetsWeb';
import { threeWayMerge } from './merge';

export interface SyncResult {
  pushed: number;
  pulled: number;
  conflicts: number;
  syncedAt: string;
}

const ALL_ENTITIES: EntityName[] = ['categories', 'goals', 'savings', 'transactions', 'receipts'];

export async function syncWorkspaceWithSheets(
  workspaceId: string,
  spreadsheetId: string,
): Promise<SyncResult> {
  const snapshot = await pullRemoteSnapshotWeb(spreadsheetId, workspaceId);
  const queue = localFinanceStore.getSyncQueue(workspaceId);

  let pushed = 0;
  let conflicts = 0;

  // Group pending items by entity
  for (const entity of ALL_ENTITIES) {
    const items = queue.filter((q) => q.entity === entity);
    if (items.length === 0) continue;

    const remoteMap = new Map<string, EntityMap[typeof entity]>();
    for (const r of snapshot[entity]) {
      remoteMap.set(r.id, r);
    }

    const transactions = localFinanceStore.getAll(workspaceId, 'transactions');
    const batch: {
      queueId: string;
      record: EntityMap[typeof entity];
      row: number | null;
      currentAmount?: number;
    }[] = [];

    for (const item of items) {
      const localRecord = localFinanceStore.getById(workspaceId, entity, item.entityId);
      if (!localRecord) {
        localFinanceStore.markQueueDone(workspaceId, item.id);
        continue;
      }

      const remoteRecord = remoteMap.get(item.entityId) ?? null;
      let recordToPush = localRecord;

      if (remoteRecord && remoteRecord.version > (localRecord.version - 1)) {
        const merged = threeWayMerge(
          (item.baseSnapshot as EntityMap[typeof entity] | null) ?? null,
          localRecord,
          remoteRecord,
        );
        if (merged.conflictingFields.length > 0) {
          conflicts += 1;
        }
        recordToPush = {
          ...merged.merged,
          version: Math.max(localRecord.version, remoteRecord.version) + 1,
          updatedAt: nowIso(),
          syncStatus: 'synced',
        };
      } else {
        recordToPush = {
          ...localRecord,
          syncStatus: 'synced',
        };
      }

      let currentAmount: number | undefined;
      if (entity === 'goals') {
        currentAmount = goalBalance(recordToPush as Goal, transactions as Transaction[]);
      } else if (entity === 'savings') {
        currentAmount = savingBalance(recordToPush as Saving, transactions as Transaction[]);
      }

      batch.push({
        queueId: item.id,
        record: recordToPush,
        row: snapshot.rowIndex[entity].get(item.entityId) ?? null,
        currentAmount,
      });
    }

    if (batch.length > 0) {
      try {
        await pushEntityUpsertsWeb(
          spreadsheetId,
          entity,
          batch.map((b) => ({
            record: b.record,
            row: b.row,
            currentAmount: b.currentAmount,
          })),
        );
        for (const b of batch) {
          localFinanceStore.upsertLocal(workspaceId, entity, b.record, false);
          localFinanceStore.markQueueDone(workspaceId, b.queueId);
          pushed += 1;
        }
      } catch (err) {
        const msg = errorMessage(err);
        for (const b of batch) {
          localFinanceStore.markQueueError(workspaceId, b.queueId, msg);
        }
        throw err;
      }
    }
  }

  // Pull latest remote snapshot after push
  const latestSnapshot: RemoteSnapshot =
    pushed > 0 ? await pullRemoteSnapshotWeb(spreadsheetId, workspaceId) : snapshot;

  let pulled = 0;
  for (const entity of ALL_ENTITIES) {
    const remoteRecords = latestSnapshot[entity];
    localFinanceStore.replaceFromRemote(workspaceId, entity, remoteRecords);
    pulled += remoteRecords.length;
  }

  // Ensure workspace has default categories if completely empty
  if (localFinanceStore.getAll(workspaceId, 'categories').length === 0) {
    localFinanceStore.seedDefaultCategories(workspaceId);
  }

  const syncedAt = nowIso();
  localFinanceStore.setLastSyncAt(workspaceId, syncedAt);
  return { pushed, pulled, conflicts, syncedAt };
}
