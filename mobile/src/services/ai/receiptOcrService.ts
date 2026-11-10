import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { getDb } from '../../database/client';
import { nowIso, todayKey } from '../../utils/date';
import { AppError } from '../../utils/errors';
import { notifyDataChanged } from '../../utils/events';
import { supabase } from '../supabase/client';

/**
 * AI / OCR service for shopping receipts (flow.md Section 10).
 *
 * Key rules enforced:
 *  - AI NEVER saves a transaction automatically; results are always shown in a confirmation form.
 *  - When offline, the photo is saved locally in `ocr_queue` and processed once internet returns.
 *  - Multi-layer AI OCR pipeline:
 *      1. Reads `EXPO_PUBLIC_GEMINI_API_KEY` from `.env` (or `gemini_api_key` in Supabase `app_settings`)
 *         and calls Google Gemini Vision API (`gemini-2.0-flash` / `gemini-1.5-flash` / `gemini-2.5-flash`).
 *      2. Falls back to the Supabase Edge Function (`receipt-ocr`) if `EXPO_PUBLIC_GEMINI_API_KEY` is not set in `.env`.
 */

export interface ExtractedReceiptItem {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface ExtractedReceipt {
  storeName: string;
  transactionDate: string;
  transactionTime: string;
  items: ExtractedReceiptItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: string;
  providerName: string;
}

export interface PendingOcrJob {
  id: string;
  workspaceId: string;
  localUri: string;
  status: 'waiting' | 'processing' | 'ready' | 'failed';
  result: ExtractedReceipt | null;
  error: string | null;
  createdAt: string;
}

interface RawAiReceiptResult {
  store_name?: string | null;
  transaction_date?: string | null;
  transaction_time?: string | null;
  items?: { name?: string; quantity?: number; unit_price?: number; total?: number }[];
  subtotal?: number | null;
  tax?: number | null;
  discount?: number | null;
  total?: number | null;
  payment_method?: string | null;
}

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    store_name: { type: 'STRING', nullable: true },
    transaction_date: { type: 'STRING', nullable: true, description: 'YYYY-MM-DD' },
    transaction_time: { type: 'STRING', nullable: true, description: 'HH:mm' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          quantity: { type: 'NUMBER' },
          unit_price: { type: 'INTEGER' },
          total: { type: 'INTEGER' },
        },
        required: ['name', 'quantity', 'unit_price', 'total'],
      },
    },
    subtotal: { type: 'INTEGER', nullable: true },
    tax: { type: 'INTEGER', nullable: true },
    discount: { type: 'INTEGER', nullable: true },
    total: { type: 'INTEGER', nullable: true },
    payment_method: { type: 'STRING', nullable: true },
  },
  required: ['items'],
};

const GEMINI_OCR_PROMPT = `Anda adalah sistem OCR struk belanja Indonesia yang sangat akurat. Ekstrak seluruh informasi dari foto struk belanja ini.
Aturan penting:
1. Semua nominal (unit_price, total, subtotal, tax/PPN, discount, total pembayaran) WAJIB berupa bilangan bulat Rupiah tanpa titik atau koma desimal (contoh: tertulis 15.000 atau 15,000 -> tulis 15000).
2. Jika terdapat daftar barang/item, masukkan masing-masing nama barang, quantity, unit_price, dan total harganya.
3. Tanggal format YYYY-MM-DD (contoh: 2026-11-09). Jika tahun hanya 2 digit (mis. 09.11.26 atau 09/11/26), konversi menjadi YYYY-MM-DD.
4. Waktu format HH:mm (contoh: 18:13).
5. Metode pembayaran contoh: Tunai, QRIS, Debit, Kartu Kredit, Transfer.
6. Jangan mengarang data yang tidak ada di struk.`;

/** Resolves the Gemini API key configured by the developer in `.env` (or `app_settings`). */
async function resolveGeminiApiKey(): Promise<string | null> {
  const envKey = (process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '').trim();
  if (envKey) return envKey;

  try {
    const { data } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', 'gemini_api_key')
      .maybeSingle();
    if (data?.setting_value) {
      const val =
        typeof data.setting_value === 'string'
          ? data.setting_value.trim()
          : typeof (data.setting_value as { key?: string })?.key === 'string'
            ? (data.setting_value as { key: string }).key.trim()
            : '';
      if (val) return val;
    }
  } catch {
    // Ignore lookup failure
  }

  return null;
}

/** Normalizes raw JSON output from Gemini into `ExtractedReceipt`. */
function normalizeReceiptPayload(
  r: RawAiReceiptResult,
  providerLabel: string,
): ExtractedReceipt {
  const items: ExtractedReceiptItem[] = (r.items ?? []).map((it) => {
    const qty = Number(it.quantity ?? 1) || 1;
    const unit = Math.max(0, Math.round(Number(it.unit_price ?? 0)));
    const tot = Math.max(0, Math.round(Number(it.total ?? qty * unit)));
    return {
      name: String(it.name ?? 'Item').trim(),
      quantity: qty,
      unitPrice: unit,
      total: tot,
    };
  });

  const computedSubtotal = items.reduce((acc, it) => acc + it.total, 0);
  const subtotal = Math.max(0, Math.round(Number(r.subtotal ?? computedSubtotal)));
  const tax = Math.max(0, Math.round(Number(r.tax ?? 0)));
  const discount = Math.max(0, Math.round(Number(r.discount ?? 0)));
  const rawTotal = Math.max(0, Math.round(Number(r.total ?? 0)));
  const total = rawTotal > 0 ? rawTotal : Math.max(0, subtotal + tax - discount);

  const dateCandidate = (r.transaction_date ?? '').slice(0, 10);
  const transactionDate = /^\d{4}-\d{2}-\d{2}$/.test(dateCandidate) ? dateCandidate : todayKey();

  return {
    storeName: (r.store_name ?? '').trim() || 'Toko / Merchant',
    transactionDate,
    transactionTime: (r.transaction_time ?? '').trim(),
    items,
    subtotal: subtotal > 0 ? subtotal : total,
    tax,
    discount,
    total,
    paymentMethod: (r.payment_method ?? '').trim() || 'Tunai',
    providerName: providerLabel,
  };
}

/** Calls Google Gemini Vision API directly using `EXPO_PUBLIC_GEMINI_API_KEY`, trying available Flash models. */
async function callGeminiDirect(base64Image: string, apiKey: string): Promise<ExtractedReceipt> {
  const modelsToTry = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-2.5-flash'];
  let lastErrorMsg = 'Gagal menghubungi layanan Google Gemini API.';

  for (const model of modelsToTry) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: GEMINI_OCR_PROMPT },
                  { inline_data: { mime_type: 'image/jpeg', data: base64Image } },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: GEMINI_RESPONSE_SCHEMA,
              temperature: 0,
            },
          }),
        },
      );

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          error?: { message?: string; status?: string };
        };
        const detail = errJson?.error?.message ?? `HTTP ${res.status}`;
        if (res.status === 400 && /API_KEY_INVALID|API key not valid/i.test(detail)) {
          throw new AppError(
            'VALIDATION',
            'EXPO_PUBLIC_GEMINI_API_KEY di file .env tidak valid. Periksa kembali API Key Anda di Google AI Studio.',
          );
        }
        if (res.status === 429) {
          throw new AppError(
            'RATE_LIMITED',
            'Kuota pemindaian AI Gemini sedang penuh (Rate Limit). Coba lagi beberapa saat.',
          );
        }
        lastErrorMsg = detail;
        continue;
      }

      const aiJson = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        lastErrorMsg = 'Respons AI kosong.';
        continue;
      }

      const parsed = JSON.parse(text) as RawAiReceiptResult;
      return normalizeReceiptPayload(parsed, `Google Gemini (${model})`);
    } catch (err) {
      if (err instanceof AppError) throw err;
      lastErrorMsg = err instanceof Error ? err.message : String(err);
    }
  }

  throw new AppError('SERVER', `Gagal membaca struk dengan AI: ${lastErrorMsg}`);
}

/** Compresses and copies a captured receipt photo into the app's persistent document directory. */
export async function persistReceiptImage(sourceUri: string): Promise<{
  localUri: string;
  fileName: string;
  base64: string;
}> {
  const manipulated = await ImageManipulator.manipulateAsync(
    sourceUri,
    [{ resize: { width: 1280 } }],
    { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG, base64: true },
  );

  const fileName = `struk_${Date.now()}.jpg`;
  const srcFile = new File(manipulated.uri);
  const destFile = new File(Paths.document, fileName);
  srcFile.copy(destFile);

  return {
    localUri: destFile.uri,
    fileName,
    base64: manipulated.base64 ?? '',
  };
}

/**
 * Scans a receipt image online:
 *  1. Uses `EXPO_PUBLIC_GEMINI_API_KEY` from `.env` if configured.
 *  2. Otherwise calls the Supabase Edge Function (`receipt-ocr`).
 */
export async function scanReceiptOnline(base64Image: string): Promise<ExtractedReceipt> {
  const resolvedKey = await resolveGeminiApiKey();
  if (resolvedKey) {
    return callGeminiDirect(base64Image, resolvedKey);
  }

  const { data, error } = await supabase.functions.invoke('receipt-ocr', {
    body: { image_base64: base64Image, mime_type: 'image/jpeg' },
  });

  if (error) {
    let serverErrorCode = '';
    try {
      const ctx = (error as { context?: Response })?.context;
      if (ctx && typeof ctx.json === 'function') {
        const errBody = (await ctx.json()) as { error?: string; message?: string };
        serverErrorCode = errBody?.error ?? errBody?.message ?? '';
      }
    } catch {
      // Ignore context parse failure
    }

    if (
      serverErrorCode === 'AI_NOT_CONFIGURED' ||
      /non-2xx|FunctionsFetchError|RelayError|not found|404|500|502/i.test(error.message ?? '')
    ) {
      throw new AppError(
        'VALIDATION',
        'Layanan AI belum aktif (EXPO_PUBLIC_GEMINI_API_KEY belum diisi di .env atau GEMINI_API_KEY belum diset di Supabase Edge Function). Silakan isi nominal struk di bawah secara manual.',
      );
    }

    if (serverErrorCode === 'AI_RATE_LIMITED') {
      throw new AppError(
        'RATE_LIMITED',
        'Batas pemakaian AI tercapai. Silakan tunggu beberapa detik lalu coba lagi.',
      );
    }

    throw new AppError(
      'SERVER',
      `Gagal memproses struk (${serverErrorCode || error.message}). Anda tetap dapat mengisi form di bawah secara manual.`,
    );
  }

  const payload = data as {
    provider?: string;
    result?: RawAiReceiptResult;
    error?: string;
  };

  if (!payload?.result) {
    throw new AppError('SERVER', 'Layanan AI tidak mengembalikan hasil pembacaan struk.');
  }

  return normalizeReceiptPayload(
    payload.result,
    payload.provider ?? 'Google Gemini Vision OCR',
  );
}

/** Saves a receipt photo in the offline OCR queue to be scanned when internet is available. */
export async function enqueueOfflineReceipt(
  workspaceId: string,
  localUri: string,
): Promise<PendingOcrJob> {
  const db = await getDb();
  const job: PendingOcrJob = {
    id: Crypto.randomUUID(),
    workspaceId,
    localUri,
    status: 'waiting',
    result: null,
    error: null,
    createdAt: nowIso(),
  };
  await db.runAsync(
    `INSERT INTO ocr_queue (id, workspace_id, local_uri, status, result, error, created_at)
     VALUES (?, ?, ?, 'waiting', NULL, NULL, ?)`,
    job.id,
    job.workspaceId,
    job.localUri,
    job.createdAt,
  );
  notifyDataChanged('ocr_queue');
  return job;
}

export async function listOfflineOcrJobs(workspaceId: string): Promise<PendingOcrJob[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    workspace_id: string;
    local_uri: string;
    status: 'waiting' | 'processing' | 'ready' | 'failed';
    result: string | null;
    error: string | null;
    created_at: string;
  }>('SELECT * FROM ocr_queue WHERE workspace_id = ? ORDER BY created_at DESC', workspaceId);

  return rows.map((r) => ({
    id: r.id,
    workspaceId: r.workspace_id,
    localUri: r.local_uri,
    status: r.status,
    result: r.result ? (JSON.parse(r.result) as ExtractedReceipt) : null,
    error: r.error,
    createdAt: r.created_at,
  }));
}

export async function processQueuedOcrJob(jobId: string): Promise<ExtractedReceipt> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ local_uri: string }>(
    'SELECT local_uri FROM ocr_queue WHERE id = ?',
    jobId,
  );
  if (!row) throw new AppError('NOT_FOUND', 'Foto struk antrean tidak ditemukan.');

  await db.runAsync("UPDATE ocr_queue SET status = 'processing', error = NULL WHERE id = ?", jobId);
  notifyDataChanged('ocr_queue');

  try {
    const file = new File(row.local_uri);
    const base64 = await file.base64();
    const extracted = await scanReceiptOnline(base64);
    await db.runAsync(
      "UPDATE ocr_queue SET status = 'ready', result = ?, error = NULL WHERE id = ?",
      JSON.stringify(extracted),
      jobId,
    );
    notifyDataChanged('ocr_queue');
    return extracted;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal memproses struk.';
    await db.runAsync("UPDATE ocr_queue SET status = 'failed', error = ? WHERE id = ?", msg, jobId);
    notifyDataChanged('ocr_queue');
    throw err;
  }
}

export async function deleteOcrJob(jobId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM ocr_queue WHERE id = ?', jobId);
  notifyDataChanged('ocr_queue');
}
