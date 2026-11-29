import type {
  Category,
  CategoryType,
  EntityName,
  Goal,
  GoalStatus,
  Receipt,
  Saving,
  Transaction,
  TransactionType,
} from '../../entities/finance';

/**
 * Google Sheets layout. Row 1 of every sheet is the header row.
 * Values are written with valueInputOption=RAW so user text is never interpreted
 * as a formula (prevents formula injection).
 */

export type CellValue = string | number;
export type RawRecord = Record<string, string>;

export const SHEET_NAMES: Record<EntityName | 'settings', string> = {
  transactions: 'Transactions',
  categories: 'Categories',
  goals: 'Financial Goals',
  savings: 'Savings',
  receipts: 'Receipts',
  settings: 'Settings',
};

export const SCHEMA_VERSION = '1';

export const SHEET_COLUMNS: Record<EntityName | 'settings', readonly string[]> = {
  transactions: [
    'id', 'workspace_id', 'type', 'amount', 'category_id', 'transaction_date', 'description',
    'receipt_url', 'saving_id', 'goal_id', 'created_at', 'updated_at', 'created_by', 'updated_by',
    'deleted_at', 'version',
  ],
  categories: [
    'id', 'name', 'type', 'icon', 'color', 'is_active', 'is_default', 'created_at', 'updated_at',
    'deleted_at', 'version',
  ],
  goals: [
    'id', 'name', 'target_amount', 'current_amount', 'initial_amount', 'start_date', 'target_date',
    'category_id', 'description', 'status', 'created_at', 'updated_at', 'deleted_at', 'version',
  ],
  savings: [
    'id', 'name', 'target_amount', 'current_amount', 'initial_amount', 'description', 'owner_label',
    'created_at', 'updated_at', 'deleted_at', 'version',
  ],
  receipts: [
    'id', 'transaction_id', 'file_name', 'file_url', 'drive_file_id', 'uploaded_at', 'created_at',
    'updated_at', 'deleted_at', 'version',
  ],
  settings: ['key', 'value'],
};

/** Converts a 0-based column index into A1 letters (0 -> A, 26 -> AA). */
export function columnLetter(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function lastColumnLetter(entity: EntityName | 'settings'): string {
  return columnLetter(SHEET_COLUMNS[entity].length - 1);
}

const str = (v: string | undefined): string => (v ?? '').toString();
const nullable = (v: string | undefined): string | null => {
  const s = str(v).trim();
  return s === '' ? null : s;
};
const int = (v: string | undefined, fallback = 0): number => {
  const n = Number.parseInt(str(v).replace(/[^\d-]/g, ''), 10);
  return Number.isFinite(n) ? n : fallback;
};
const bool = (v: string | undefined, fallback: boolean): boolean => {
  const s = str(v).trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'ya') return true;
  if (s === 'false' || s === '0' || s === 'tidak') return false;
  return fallback;
};

const TX_TYPES: readonly TransactionType[] = [
  'income',
  'expense',
  'saving_deposit',
  'saving_withdrawal',
  'goal_contribution',
  'goal_withdrawal',
];
const CAT_TYPES: readonly CategoryType[] = ['income', 'expense', 'saving', 'goal', 'other'];
const GOAL_STATUS: readonly GoalStatus[] = ['active', 'achieved', 'cancelled'];

function pick<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  const s = str(value).trim() as T;
  return allowed.includes(s) ? s : fallback;
}

/** Maps a sheet row (header -> value) into a Transaction. */
export function transactionFromRecord(r: RawRecord, workspaceId: string): Transaction {
  return {
    id: str(r.id),
    workspaceId,
    type: pick(r.type, TX_TYPES, 'expense'),
    amount: Math.abs(int(r.amount)),
    categoryId: nullable(r.category_id),
    transactionDate: str(r.transaction_date).slice(0, 10),
    description: str(r.description),
    receiptUrl: nullable(r.receipt_url),
    savingId: nullable(r.saving_id),
    goalId: nullable(r.goal_id),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    createdBy: str(r.created_by),
    updatedBy: str(r.updated_by),
    deletedAt: nullable(r.deleted_at),
    version: int(r.version, 1),
    syncStatus: 'synced',
  };
}

export function transactionToRow(t: Transaction): CellValue[] {
  return [
    t.id, t.workspaceId, t.type, t.amount, t.categoryId ?? '', t.transactionDate, t.description,
    t.receiptUrl ?? '', t.savingId ?? '', t.goalId ?? '', t.createdAt, t.updatedAt, t.createdBy,
    t.updatedBy, t.deletedAt ?? '', t.version,
  ];
}

export function categoryFromRecord(r: RawRecord, workspaceId: string): Category {
  return {
    id: str(r.id),
    workspaceId,
    name: str(r.name),
    type: pick(r.type, CAT_TYPES, 'other'),
    icon: str(r.icon) || 'pricetag',
    color: str(r.color) || '#64748B',
    isActive: bool(r.is_active, true),
    isDefault: bool(r.is_default, false),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: nullable(r.deleted_at),
    version: int(r.version, 1),
    syncStatus: 'synced',
  };
}

export function categoryToRow(c: Category): CellValue[] {
  return [
    c.id, c.name, c.type, c.icon, c.color, c.isActive ? 'TRUE' : 'FALSE', c.isDefault ? 'TRUE' : 'FALSE',
    c.createdAt, c.updatedAt, c.deletedAt ?? '', c.version,
  ];
}

export function goalFromRecord(r: RawRecord, workspaceId: string): Goal {
  return {
    id: str(r.id),
    workspaceId,
    name: str(r.name),
    targetAmount: int(r.target_amount),
    initialAmount: int(r.initial_amount),
    startDate: str(r.start_date).slice(0, 10),
    targetDate: nullable(r.target_date),
    categoryId: nullable(r.category_id),
    description: str(r.description),
    status: pick(r.status, GOAL_STATUS, 'active'),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: nullable(r.deleted_at),
    version: int(r.version, 1),
    syncStatus: 'synced',
  };
}

/** currentAmount is informational for people reading the sheet; the app derives it from transactions. */
export function goalToRow(g: Goal, currentAmount: number): CellValue[] {
  return [
    g.id, g.name, g.targetAmount, currentAmount, g.initialAmount, g.startDate, g.targetDate ?? '',
    g.categoryId ?? '', g.description, g.status, g.createdAt, g.updatedAt, g.deletedAt ?? '', g.version,
  ];
}

export function savingFromRecord(r: RawRecord, workspaceId: string): Saving {
  return {
    id: str(r.id),
    workspaceId,
    name: str(r.name),
    targetAmount: int(r.target_amount),
    initialAmount: int(r.initial_amount),
    description: str(r.description),
    ownerLabel: str(r.owner_label),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: nullable(r.deleted_at),
    version: int(r.version, 1),
    syncStatus: 'synced',
  };
}

export function savingToRow(s: Saving, currentAmount: number): CellValue[] {
  return [
    s.id, s.name, s.targetAmount, currentAmount, s.initialAmount, s.description, s.ownerLabel,
    s.createdAt, s.updatedAt, s.deletedAt ?? '', s.version,
  ];
}

export function receiptFromRecord(r: RawRecord, workspaceId: string): Receipt {
  return {
    id: str(r.id),
    workspaceId,
    transactionId: str(r.transaction_id),
    fileName: str(r.file_name),
    fileUrl: nullable(r.file_url),
    driveFileId: nullable(r.drive_file_id),
    uploadedAt: nullable(r.uploaded_at),
    localUri: null,
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    deletedAt: nullable(r.deleted_at),
    version: int(r.version, 1),
    syncStatus: 'synced',
  };
}

export function receiptToRow(r: Receipt): CellValue[] {
  return [
    r.id, r.transactionId, r.fileName, r.fileUrl ?? '', r.driveFileId ?? '', r.uploadedAt ?? '',
    r.createdAt, r.updatedAt, r.deletedAt ?? '', r.version,
  ];
}

/**
 * Converts the raw 2D values of a sheet into header-keyed records.
 * Row numbers are 1-based sheet rows (header is row 1, first data row is 2).
 */
export function valuesToRecords(values: readonly (readonly unknown[])[]): { row: number; record: RawRecord }[] {
  if (values.length === 0) return [];
  const header = values[0].map((h) => String(h ?? '').trim());
  const out: { row: number; record: RawRecord }[] = [];
  for (let i = 1; i < values.length; i += 1) {
    const raw = values[i];
    const record: RawRecord = {};
    header.forEach((h, idx) => {
      if (h) record[h] = raw[idx] === undefined || raw[idx] === null ? '' : String(raw[idx]);
    });
    if (record.id) out.push({ row: i + 1, record });
  }
  return out;
}

