import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { TRANSACTION_TYPE_LABEL } from '../../constants/finance';
import type { Category, Transaction } from '../../entities/finance';
import { formatDateShort } from '../../utils/date';
import { formatMoney, progressPercent } from '../../utils/money';
import type { CategoryTotal, PeriodSummary } from '../finance/aggregations';
import type { GoalWithProgress } from '../finance/financeService';

/**
 * Generates a print-ready HTML financial report and exports/shares it as PDF
 * (flow.md Section 14).
 */

export interface FinancialReportPayload {
  workspaceName: string;
  periodLabel: string;
  openingBalance?: number;
  summary: PeriodSummary;
  expenseByCategory: CategoryTotal[];
  incomeByCategory: CategoryTotal[];
  categoriesById: ReadonlyMap<string, Category>;
  goals: readonly GoalWithProgress[];
  transactions: readonly Transaction[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildReportHtml(payload: FinancialReportPayload): string {
  const { workspaceName, periodLabel, summary } = payload;
  const openingBalance = payload.openingBalance ?? 0;
  const totalGoals = payload.goals.reduce((acc, g) => acc + g.currentAmount, 0);

  const catRows = (list: CategoryTotal[], total: number): string => {
    if (list.length === 0) return '<tr><td colspan="3" class="muted">Tidak ada data</td></tr>';
    return list
      .map((item) => {
        const name = item.categoryId
          ? (payload.categoriesById.get(item.categoryId)?.name ?? 'Kategori Dihapus')
          : 'Tanpa Kategori';
        const pct = total > 0 ? Math.round((item.total / total) * 100) : 0;
        return `<tr>
          <td>${escapeHtml(name)} (${item.count}x)</td>
          <td class="right">${pct}%</td>
          <td class="right bold">${formatMoney(item.total)}</td>
        </tr>`;
      })
      .join('');
  };

  const goalRows =
    payload.goals.length === 0
      ? '<tr><td colspan="4" class="muted">Belum ada target goals</td></tr>'
      : payload.goals
          .map((g) => {
            const pct = progressPercent(g.currentAmount, g.targetAmount);
            return `<tr>
              <td>${escapeHtml(g.name)}</td>
              <td class="right">${formatMoney(g.currentAmount)}</td>
              <td class="right">${formatMoney(g.targetAmount)}</td>
              <td class="right bold">${pct}%</td>
            </tr>`;
          })
          .join('');

  const txRows =
    payload.transactions.length === 0
      ? '<tr><td colspan="5" class="muted">Tidak ada transaksi pada periode ini</td></tr>'
      : payload.transactions
          .slice(0, 250)
          .map((t) => {
            const cat = t.categoryId ? (payload.categoriesById.get(t.categoryId)?.name ?? '-') : '-';
            return `<tr>
              <td>${formatDateShort(t.transactionDate)}</td>
              <td>${TRANSACTION_TYPE_LABEL[t.type]}</td>
              <td>${escapeHtml(cat)}</td>
              <td>${escapeHtml(t.description || '-')}</td>
              <td class="right bold ${t.type === 'income' ? 'green' : t.type === 'expense' ? 'red' : ''}">${formatMoney(t.amount)}</td>
            </tr>`;
          })
          .join('');

  return `<!DOCTYPE html>
  <html lang="id">
  <head>
    <meta charset="utf-8" />
    <title>Laporan Keuangan - ${escapeHtml(workspaceName)}</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0F172A; margin: 28px; font-size: 12px; }
      h1 { font-size: 20px; margin: 0 0 4px 0; color: #0F766E; }
      h2 { font-size: 14px; margin: 22px 0 8px 0; color: #0F766E; border-bottom: 1px solid #CBD5E1; padding-bottom: 4px; }
      .sub { color: #64748B; margin-bottom: 18px; }
      .cards { display: flex; gap: 12px; margin-bottom: 16px; }
      .card { flex: 1; border: 1px solid #E2E8F0; border-radius: 8px; padding: 10px 12px; background: #F8FAFC; }
      .card .label { color: #64748B; font-size: 11px; }
      .card .value { font-size: 15px; font-weight: 700; margin-top: 4px; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
      th, td { border-bottom: 1px solid #E2E8F0; padding: 6px 8px; text-align: left; }
      th { background: #F1F5F9; font-weight: 600; color: #334155; }
      .right { text-align: right; }
      .bold { font-weight: 600; }
      .muted { color: #94A3B8; }
      .green { color: #16A34A; }
      .red { color: #E11D48; }
      .footer { margin-top: 24px; color: #94A3B8; font-size: 10px; text-align: center; }
    </style>
  </head>
  <body>
    <h1>Laporan Keuangan — ${escapeHtml(workspaceName)}</h1>
    <div class="sub">Periode: ${escapeHtml(periodLabel)} • Dicetak pada ${new Date().toLocaleDateString('id-ID')}</div>

    <div class="cards">
      <div class="card">
        <div class="label">Saldo Awal</div>
        <div class="value">${formatMoney(openingBalance)}</div>
      </div>
      <div class="card">
        <div class="label">Total Pemasukan</div>
        <div class="value green">${formatMoney(summary.income)}</div>
      </div>
      <div class="card">
        <div class="label">Total Pengeluaran</div>
        <div class="value red">${formatMoney(summary.expense)}</div>
      </div>
      <div class="card">
        <div class="label">Selisih Bersih</div>
        <div class="value">${formatMoney(summary.net)}</div>
      </div>
      <div class="card">
        <div class="label">Total Terkumpul Goals</div>
        <div class="value">${formatMoney(totalGoals)}</div>
      </div>
    </div>

    <h2>Pengeluaran per Kategori</h2>
    <table>
      <thead><tr><th>Kategori</th><th class="right">Porsi</th><th class="right">Nominal</th></tr></thead>
      <tbody>${catRows(payload.expenseByCategory, summary.expense)}</tbody>
    </table>

    <h2>Pemasukan per Kategori</h2>
    <table>
      <thead><tr><th>Kategori</th><th class="right">Porsi</th><th class="right">Nominal</th></tr></thead>
      <tbody>${catRows(payload.incomeByCategory, summary.income)}</tbody>
    </table>

    <h2>Progress Target Keuangan (Goals)</h2>
    <table>
      <thead><tr><th>Nama Goal</th><th class="right">Terkumpul</th><th class="right">Target</th><th class="right">Progress</th></tr></thead>
      <tbody>${goalRows}</tbody>
    </table>

    <h2>Detail Transaksi (${payload.transactions.length} transaksi)</h2>
    <table>
      <thead><tr><th>Tanggal</th><th>Jenis</th><th>Kategori</th><th>Deskripsi</th><th class="right">Nominal</th></tr></thead>
      <tbody>${txRows}</tbody>
    </table>

    <div class="footer">Gigan Finance • Data keuangan tersimpan di Google Spreadsheet milik pengguna.</div>
  </body>
  </html>`;
}

/** Generates a PDF file from the report payload and opens the native share/save sheet. */
export async function exportAndSharePdfReport(payload: FinancialReportPayload): Promise<string> {
  const html = buildReportHtml(payload);
  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Laporan Keuangan ${payload.workspaceName}`,
      UTI: 'com.adobe.pdf',
    });
  }
  return uri;
}

export async function previewPdfReport(payload: FinancialReportPayload): Promise<void> {
  const html = buildReportHtml(payload);
  await Print.printAsync({ html });
}

