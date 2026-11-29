/**
 * @file googleSheetsWeb.ts
 * @description Browser Google Sheets v4 & Google Drive v3 client for Gigan Finance Web.
 * Fully compatible with the mobile app's Google Spreadsheet schema (`sheetSchema.ts`).
 */

import type {
  Category,
  EntityMap,
  EntityName,
  Goal,
  Receipt,
  Saving,
  Transaction,
} from '../../entities/finance';
import { AppError } from '../../utils/errors';
import { getGoogleAccessTokenWeb } from './googleAuthWeb';
import {
  categoryFromRecord,
  categoryToRow,
  type CellValue,
  goalFromRecord,
  goalToRow,
  lastColumnLetter,
  receiptFromRecord,
  receiptToRow,
  savingFromRecord,
  savingToRow,
  SCHEMA_VERSION,
  SHEET_COLUMNS,
  SHEET_NAMES,
  transactionFromRecord,
  transactionToRow,
  valuesToRecords,
} from './sheetSchema';

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface RemoteSnapshot {
  transactions: Transaction[];
  categories: Category[];
  goals: Goal[];
  savings: Saving[];
  receipts: Receipt[];
  rowIndex: Record<EntityName, Map<string, number>>;
}

interface GoogleApiErrorPayload {
  error?: { code?: number; message?: string; status?: string };
}

function mapSheetsHttpError(
  status: number,
  payload: GoogleApiErrorPayload | null,
  operation: 'read' | 'write',
  email: string | null,
): AppError {
  const googleMsg = payload?.error?.message ?? '';
  const accountLabel = email ? ` (${email})` : '';

  if (status === 401) {
    return new AppError(
      'GOOGLE_AUTH_EXPIRED',
      `Sesi Google${accountLabel} telah berakhir. Silakan hubungkan ulang akun Google Anda.`,
    );
  }
  if (status === 403) {
    if (operation === 'write') {
      return new AppError(
        'SHEET_READ_ONLY',
        `Tidak dapat menyimpan data ke Google Spreadsheet karena akun Google Anda${accountLabel} tidak memiliki izin Edit (kemungkinan hanya berstatus "Viewer"). Minta Owner Spreadsheet untuk membagikan akses "Editor" ke ${email ?? 'email Google Anda'}. Detail: ${googleMsg || 'Permission denied'}`,
      );
    }
    return new AppError(
      'SHEET_NO_ACCESS',
      `Google Spreadsheet tidak dapat diakses oleh akun${accountLabel}. Pastikan Owner telah membagikan akses ke ${email ?? 'email Google Anda'}. Detail: ${googleMsg || 'Permission denied'}`,
    );
  }
  if (status === 404) {
    return new AppError(
      'SHEET_NOT_FOUND',
      `Google Spreadsheet tidak ditemukan atau belum dibagikan ke akun${accountLabel}.`,
    );
  }
  if (status === 429) {
    return new AppError(
      'RATE_LIMITED',
      'Batas kuota Google Sheets tercapai sementara. Coba lagi dalam beberapa saat.',
      true,
    );
  }
  return new AppError(
    'SERVER',
    `Gagal berkomunikasi dengan Google Sheets (${status}): ${googleMsg || 'Kesalahan tidak diketahui'}`,
    status >= 500,
  );
}

async function sheetsRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown; operation?: 'read' | 'write' } = {},
): Promise<T> {
  const { accessToken, email } = await getGoogleAccessTokenWeb();
  const method = options.method ?? 'GET';
  const operation = options.operation ?? (method === 'GET' ? 'read' : 'write');

  let lastError: AppError | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let res: Response;
    try {
      res = await fetch(`${SHEETS_BASE}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
    } catch {
      throw new AppError('NETWORK', 'Tidak ada koneksi internet. Data tersimpan lokal di browser.', true);
    }

    if (res.ok) return (await res.json()) as T;

    let payload: GoogleApiErrorPayload | null = null;
    try {
      payload = (await res.json()) as GoogleApiErrorPayload;
    } catch {
      payload = null;
    }
    lastError = mapSheetsHttpError(res.status, payload, operation, email);
    if (!lastError.retryable || attempt === 2) throw lastError;
    await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
  }
  throw lastError ?? new AppError('UNKNOWN', 'Permintaan Google Sheets gagal.');
}

function sheetRange(entity: EntityName | 'settings', range = ''): string {
  const title = SHEET_NAMES[entity].replace(/'/g, "''");
  return range ? `'${title}'!${range}` : `'${title}'`;
}

export async function createFinanceSpreadsheetWeb(title: string): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
}> {
  const sheetOrder: (EntityName | 'settings')[] = [
    'transactions',
    'categories',
    'goals',
    'savings',
    'receipts',
    'settings',
  ];

  const created = await sheetsRequest<{ spreadsheetId: string; spreadsheetUrl: string }>('', {
    method: 'POST',
    operation: 'write',
    body: {
      properties: { title },
      sheets: sheetOrder.map((key) => ({
        properties: {
          title: SHEET_NAMES[key],
          gridProperties: { frozenRowCount: 1 },
        },
      })),
    },
  });

  const data = sheetOrder.map((key) => ({
    range: sheetRange(key, `A1:${lastColumnLetter(key)}1`),
    values: [[...SHEET_COLUMNS[key]]],
  }));
  data.push({
    range: sheetRange('settings', 'A2:B3'),
    values: [
      ['schema_version', SCHEMA_VERSION],
      ['currency', 'IDR'],
    ],
  });

  await sheetsRequest(`/${created.spreadsheetId}/values:batchUpdate`, {
    method: 'POST',
    operation: 'write',
    body: { valueInputOption: 'RAW', data },
  });

  return created;
}

export async function validateSpreadsheetWeb(spreadsheetId: string): Promise<{
  ok: boolean;
  title?: string;
  missingSheets: string[];
}> {
  const meta = await sheetsRequest<{
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  }>(`/${spreadsheetId}?fields=properties.title,sheets.properties.title`, { operation: 'read' });

  const existing = new Set((meta.sheets ?? []).map((s) => s.properties?.title ?? ''));
  const required = Object.values(SHEET_NAMES);
  const missingSheets = required.filter((name) => !existing.has(name));
  return { ok: missingSheets.length === 0, title: meta.properties?.title, missingSheets };
}

export async function pullRemoteSnapshotWeb(
  spreadsheetId: string,
  workspaceId: string,
): Promise<RemoteSnapshot> {
  const entities: EntityName[] = ['transactions', 'categories', 'goals', 'savings', 'receipts'];
  const ranges = entities
    .map((e) => `ranges=${encodeURIComponent(sheetRange(e, `A1:${lastColumnLetter(e)}`))}`)
    .join('&');

  const res = await sheetsRequest<{ valueRanges?: { values?: unknown[][] }[] }>(
    `/${spreadsheetId}/values:batchGet?${ranges}`,
    { operation: 'read' },
  );

  const rangesOut = res.valueRanges ?? [];
  const rowIndex: Record<EntityName, Map<string, number>> = {
    transactions: new Map(),
    categories: new Map(),
    goals: new Map(),
    savings: new Map(),
    receipts: new Map(),
  };

  const parse = <K extends EntityName>(
    idx: number,
    entity: K,
    mapper: (r: Record<string, string>, ws: string) => EntityMap[K],
  ): EntityMap[K][] => {
    const values = rangesOut[idx]?.values ?? [];
    const records = valuesToRecords(values);
    return records.map(({ row, record }) => {
      const parsed = mapper(record, workspaceId);
      rowIndex[entity].set(parsed.id, row);
      return parsed;
    });
  };

  return {
    transactions: parse(0, 'transactions', transactionFromRecord),
    categories: parse(1, 'categories', categoryFromRecord),
    goals: parse(2, 'goals', goalFromRecord),
    savings: parse(3, 'savings', savingFromRecord),
    receipts: parse(4, 'receipts', receiptFromRecord),
    rowIndex,
  };
}

export async function pushEntityUpsertsWeb<K extends EntityName>(
  spreadsheetId: string,
  entity: K,
  items: { record: EntityMap[K]; row: number | null; currentAmount?: number }[],
): Promise<void> {
  if (items.length === 0) return;

  const toRow = (item: { record: EntityMap[K]; currentAmount?: number }): CellValue[] => {
    switch (entity) {
      case 'transactions':
        return transactionToRow(item.record as Transaction);
      case 'categories':
        return categoryToRow(item.record as Category);
      case 'goals':
        return goalToRow(item.record as Goal, item.currentAmount ?? 0);
      case 'savings':
        return savingToRow(item.record as Saving, item.currentAmount ?? 0);
      case 'receipts':
        return receiptToRow(item.record as Receipt);
    }
  };

  const updates = items.filter((i) => i.row !== null);
  const appends = items.filter((i) => i.row === null);
  const endCol = lastColumnLetter(entity);

  if (updates.length > 0) {
    await sheetsRequest(`/${spreadsheetId}/values:batchUpdate`, {
      method: 'POST',
      operation: 'write',
      body: {
        valueInputOption: 'RAW',
        data: updates.map((u) => ({
          range: sheetRange(entity, `A${u.row}:${endCol}${u.row}`),
          values: [toRow(u)],
        })),
      },
    });
  }

  if (appends.length > 0) {
    await sheetsRequest(
      `/${spreadsheetId}/values/${encodeURIComponent(sheetRange(entity, `A:${endCol}`))}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        operation: 'write',
        body: { values: appends.map(toRow) },
      },
    );
  }
}

export function extractSpreadsheetIdFromUrl(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed;
}
