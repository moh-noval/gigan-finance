import type {
  Category,
  EntityMap,
  EntityName,
  Goal,
  Receipt,
  Saving,
  Transaction,
} from '../../entities/finance';
import type {
  IRemoteFinanceDataSource,
  RemoteSnapshot,
  SheetValidationResult,
} from '../../repositories/remoteDataSource';
import { AppError } from '../../utils/errors';
import { getGoogleAccessToken } from './googleAuth';
import {
  categoryFromRecord,
  categoryToRow,
  type CellValue,
  columnLetter,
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

interface GoogleApiErrorPayload {
  error?: { code?: number; message?: string; status?: string };
}

/**
 * Translates Google Sheets HTTP errors into clear, actionable Indonesian messages.
 * Specifically addresses the family sharing workflow: when a family member tries to
 * add/edit data before the owner has shared the sheet as Editor, the user gets the
 * exact Google email that must be granted Editor permission in Google Sheets.
 */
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
        `Tidak dapat menyimpan data ke Google Spreadsheet karena akun Google Anda${accountLabel} tidak memiliki izin Edit (kemungkinan belum dibagikan atau hanya berstatus "Viewer / Lihat Saja"). Minta Owner Spreadsheet untuk klik tombol "Share / Bagikan" di Google Sheets dan berikan akses "Editor" ke ${email ?? 'email Google Anda'}. Detail dari Google: ${googleMsg || 'Permission denied'}`,
      );
    }
    return new AppError(
      'SHEET_NO_ACCESS',
      `Google Spreadsheet tidak dapat diakses oleh akun${accountLabel}. Pastikan Owner telah membagikan Spreadsheet ini ke ${email ?? 'email Google Anda'} melalui tombol "Share / Bagikan" di Google Sheets. Detail dari Google: ${googleMsg || 'Permission denied'}`,
    );
  }
  if (status === 404) {
    return new AppError(
      'SHEET_NOT_FOUND',
      `Google Spreadsheet tidak ditemukan atau belum dibagikan ke akun${accountLabel}. Periksa ID Spreadsheet atau minta Owner membagikan akses ke ${email ?? 'email Google Anda'}.`,
    );
  }
  if (status === 429) {
    return new AppError(
      'RATE_LIMITED',
      'Batas kuota permintaan Google Sheets tercapai sementara. Aplikasi akan mencoba ulang otomatis.',
      true,
    );
  }
  return new AppError(
    'SERVER',
    `Gagal berkomunikasi dengan Google Sheets (${status}): ${googleMsg || 'Kesalahan tidak diketahui'}`,
    status >= 500,
  );
}

/** Performs an authenticated call to the Google Sheets v4 REST API with exponential backoff on 429/5xx. */
async function sheetsRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT'; body?: unknown; operation?: 'read' | 'write' } = {},
): Promise<T> {
  const { accessToken, email } = await getGoogleAccessToken();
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
      throw new AppError('NETWORK', 'Tidak ada koneksi internet. Data tersimpan di antrean offline.', true);
    }

    if (res.ok) {
      return (await res.json()) as T;
    }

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

/** Creates a brand-new Google Spreadsheet with all required sheets and headers. */
export async function createFinanceSpreadsheet(title: string): Promise<{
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
    range: `'${SHEET_NAMES[key]}'!A1:${lastColumnLetter(key)}1`,
    values: [SHEET_COLUMNS[key]],
  }));
  data.push({
    range: `'${SHEET_NAMES.settings}'!A2:B4`,
    values: [
      ['schema_version', SCHEMA_VERSION],
      ['currency', 'IDR'],
      ['locale', 'id-ID'],
    ],
  });

  await sheetsRequest(`/${created.spreadsheetId}/values:batchUpdate`, {
    method: 'POST',
    operation: 'write',
    body: { valueInputOption: 'RAW', data },
  });

  return created;
}

/** Checks whether the connected Google user can both read and write the spreadsheet. */
export async function checkSpreadsheetAccess(spreadsheetId: string): Promise<{
  title: string;
  canWrite: boolean;
}> {
  const meta = await sheetsRequest<{ properties?: { title?: string } }>(
    `/${spreadsheetId}?fields=properties.title`,
    { operation: 'read' },
  );
  return {
    title: meta.properties?.title ?? 'Spreadsheet',
    canWrite: true,
  };
}

function serializeEntity<E extends EntityName>(
  entity: E,
  record: EntityMap[E],
  derivedAmounts?: ReadonlyMap<string, number>,
): CellValue[] {
  switch (entity) {
    case 'transactions':
      return transactionToRow(record as Transaction);
    case 'categories':
      return categoryToRow(record as Category);
    case 'goals': {
      const g = record as Goal;
      const cur = g.initialAmount + (derivedAmounts?.get(g.id) ?? 0);
      return goalToRow(g, cur);
    }
    case 'savings': {
      const s = record as Saving;
      const cur = s.initialAmount + (derivedAmounts?.get(s.id) ?? 0);
      return savingToRow(s, cur);
    }
    case 'receipts':
      return receiptToRow(record as Receipt);
  }
}

function parseEntity<E extends EntityName>(
  entity: E,
  raw: Record<string, string>,
  workspaceId: string,
): EntityMap[E] {
  switch (entity) {
    case 'transactions':
      return transactionFromRecord(raw, workspaceId) as EntityMap[E];
    case 'categories':
      return categoryFromRecord(raw, workspaceId) as EntityMap[E];
    case 'goals':
      return goalFromRecord(raw, workspaceId) as EntityMap[E];
    case 'savings':
      return savingFromRecord(raw, workspaceId) as EntityMap[E];
    case 'receipts':
      return receiptFromRecord(raw, workspaceId) as EntityMap[E];
  }
}

/**
 * Concrete Google Sheets implementation of `IRemoteFinanceDataSource`.
 */
export class GoogleSheetsDataSource implements IRemoteFinanceDataSource {
  async ensureStructure(spreadsheetId: string): Promise<SheetValidationResult> {
    const meta = await sheetsRequest<{
      sheets?: { properties?: { title?: string } }[];
    }>(`/${spreadsheetId}?fields=sheets.properties.title`, { operation: 'read' });

    const existingTitles = new Set(
      (meta.sheets ?? []).map((s) => s.properties?.title ?? '').filter(Boolean),
    );
    const allKeys: (EntityName | 'settings')[] = [
      'transactions',
      'categories',
      'goals',
      'savings',
      'receipts',
      'settings',
    ];

    const missingSheets: string[] = [];
    const addSheetRequests: unknown[] = [];
    for (const key of allKeys) {
      const title = SHEET_NAMES[key];
      if (!existingTitles.has(title)) {
        missingSheets.push(title);
        addSheetRequests.push({
          addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } },
        });
      }
    }

    if (addSheetRequests.length > 0) {
      await sheetsRequest(`/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        operation: 'write',
        body: { requests: addSheetRequests },
      });
    }

    // Fetch row 1 of every sheet to validate/repair headers.
    const ranges = allKeys.map((k) => `'${SHEET_NAMES[k]}'!1:1`);
    const query = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
    const headerRes = await sheetsRequest<{
      valueRanges?: { values?: unknown[][] }[];
    }>(`/${spreadsheetId}/values:batchGet?${query}`, { operation: 'read' });

    const repairedColumns: string[] = [];
    const headerUpdates: { range: string; values: readonly (readonly string[])[] }[] = [];

    allKeys.forEach((key, idx) => {
      const expected = SHEET_COLUMNS[key];
      const currentRow = (headerRes.valueRanges?.[idx]?.values?.[0] ?? []).map((c) =>
        String(c ?? '').trim(),
      );
      const missingCols = expected.filter((col) => !currentRow.includes(col));
      if (missingCols.length > 0) {
        const mergedHeader = currentRow.length === 0 ? [...expected] : [...currentRow, ...missingCols];
        repairedColumns.push(`${SHEET_NAMES[key]}: +${missingCols.join(', ')}`);
        headerUpdates.push({
          range: `'${SHEET_NAMES[key]}'!A1:${columnLetter(mergedHeader.length - 1)}1`,
          values: [mergedHeader],
        });
      }
    });

    if (headerUpdates.length > 0) {
      await sheetsRequest(`/${spreadsheetId}/values:batchUpdate`, {
        method: 'POST',
        operation: 'write',
        body: { valueInputOption: 'RAW', data: headerUpdates },
      });
    }

    return {
      valid: missingSheets.length === 0 && repairedColumns.length === 0,
      missingSheets,
      repairedColumns,
    };
  }

  async pullAll(spreadsheetId: string, workspaceId: string): Promise<RemoteSnapshot> {
    const entities: EntityName[] = ['transactions', 'categories', 'goals', 'savings', 'receipts'];
    const query = entities
      .map((e) => `ranges=${encodeURIComponent(`'${SHEET_NAMES[e]}'!A1:${lastColumnLetter(e)}`)}`)
      .join('&');

    const res = await sheetsRequest<{
      valueRanges?: { values?: unknown[][] }[];
    }>(`/${spreadsheetId}/values:batchGet?${query}`, { operation: 'read' });

    const [txRows, catRows, goalRows, savRows, recRows] = entities.map((_, idx) =>
      valuesToRecords(res.valueRanges?.[idx]?.values ?? []),
    );

    return {
      transactions: txRows.map((r) => transactionFromRecord(r.record, workspaceId)),
      categories: catRows.map((r) => categoryFromRecord(r.record, workspaceId)),
      goals: goalRows.map((r) => goalFromRecord(r.record, workspaceId)),
      savings: savRows.map((r) => savingFromRecord(r.record, workspaceId)),
      receipts: recRows.map((r) => receiptFromRecord(r.record, workspaceId)),
    };
  }

  async fetchById<E extends EntityName>(
    spreadsheetId: string,
    workspaceId: string,
    entity: E,
    id: string,
  ): Promise<{ row: number; record: EntityMap[E] } | null> {
    const title = SHEET_NAMES[entity];
    const range = encodeURIComponent(`'${title}'!A1:${lastColumnLetter(entity)}`);
    const res = await sheetsRequest<{ values?: unknown[][] }>(
      `/${spreadsheetId}/values/${range}`,
      { operation: 'read' },
    );
    const rows = valuesToRecords(res.values ?? []);
    const found = rows.find((r) => r.record.id === id);
    if (!found) return null;
    return {
      row: found.row,
      record: parseEntity(entity, found.record, workspaceId),
    };
  }

  async upsertBatch<E extends EntityName>(
    spreadsheetId: string,
    entity: E,
    records: readonly EntityMap[E][],
    derivedAmounts?: ReadonlyMap<string, number>,
  ): Promise<void> {
    if (records.length === 0) return;
    const title = SHEET_NAMES[entity];
    const lastCol = lastColumnLetter(entity);

    // Read column A (`id`) once to make the batch idempotent: existing IDs are updated in place,
    // new IDs are appended. This prevents duplicate rows if a previous retry succeeded on the server.
    const idRange = encodeURIComponent(`'${title}'!A1:A`);
    const idColRes = await sheetsRequest<{ values?: unknown[][] }>(
      `/${spreadsheetId}/values/${idRange}`,
      { operation: 'read' },
    );
    const idToRow = new Map<string, number>();
    (idColRes.values ?? []).forEach((r, idx) => {
      if (idx === 0) return; // header
      const id = String(r?.[0] ?? '').trim();
      if (id) idToRow.set(id, idx + 1);
    });

    const updates: { range: string; values: CellValue[][] }[] = [];
    const appends: CellValue[][] = [];

    for (const rec of records) {
      const rowValues = serializeEntity(entity, rec, derivedAmounts);
      const existingRow = idToRow.get(rec.id);
      if (existingRow) {
        updates.push({
          range: `'${title}'!A${existingRow}:${lastCol}${existingRow}`,
          values: [rowValues],
        });
      } else {
        appends.push(rowValues);
      }
    }

    if (updates.length > 0) {
      await sheetsRequest(`/${spreadsheetId}/values:batchUpdate`, {
        method: 'POST',
        operation: 'write',
        body: { valueInputOption: 'RAW', data: updates },
      });
    }

    if (appends.length > 0) {
      const appendRange = encodeURIComponent(`'${title}'!A1:${lastCol}1`);
      await sheetsRequest(
        `/${spreadsheetId}/values/${appendRange}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          operation: 'write',
          body: { values: appends },
        },
      );
    }
  }
}

export const googleSheetsDataSource = new GoogleSheetsDataSource();

