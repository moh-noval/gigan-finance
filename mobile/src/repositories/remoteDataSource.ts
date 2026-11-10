import type {
  Category,
  EntityMap,
  EntityName,
  Goal,
  Receipt,
  Saving,
  Transaction,
} from '../entities/finance';

/**
 * Database abstraction interface (flow.md Section 4.E).
 * Allows replacing Google Sheets with PostgreSQL, Firebase, or another cloud
 * backend in the future without changing application business logic or SyncEngine.
 */
export interface RemoteSnapshot {
  transactions: Transaction[];
  categories: Category[];
  goals: Goal[];
  savings: Saving[];
  receipts: Receipt[];
}

export interface SheetValidationResult {
  valid: boolean;
  missingSheets: string[];
  repairedColumns: string[];
}

export interface IRemoteFinanceDataSource {
  /** Ensures all required sheets/tables and headers exist in the remote store. */
  ensureStructure(spreadsheetId: string): Promise<SheetValidationResult>;

  /** Pulls all records for a workspace from the remote store. */
  pullAll(spreadsheetId: string, workspaceId: string): Promise<RemoteSnapshot>;

  /**
   * Fetches the current remote record by ID (if it exists) to perform
   * idempotency checks and three-way conflict detection before writing.
   */
  fetchById<E extends EntityName>(
    spreadsheetId: string,
    workspaceId: string,
    entity: E,
    id: string,
  ): Promise<{ row: number; record: EntityMap[E] } | null>;

  /**
   * Upserts a batch of records of the same entity type into the remote store.
   * Must be idempotent by `id` (updates existing row if `id` exists, appends otherwise).
   */
  upsertBatch<E extends EntityName>(
    spreadsheetId: string,
    entity: E,
    records: readonly EntityMap[E][],
    derivedAmounts?: ReadonlyMap<string, number>,
  ): Promise<void>;
}

