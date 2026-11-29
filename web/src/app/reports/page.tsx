'use client';

/**
 * @file page.tsx (/reports)
 * @description Financial Reports & Category Breakdown with period filter, Print/PDF, and CSV export.
 */

import { Download, Printer } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { useGiganApp } from '../../contexts/GiganAppContext';
import { summarize, totalsByCategory } from '../../services/finance/aggregations';
import {
  addMonths,
  endOfMonth,
  endOfWeek,
  formatDateShort,
  startOfMonth,
  startOfWeek,
  todayKey,
} from '../../utils/date';
import { formatMoney } from '../../utils/money';

type PeriodKey = 'today' | 'week' | 'month' | '6months' | 'all';

export default function ReportsPage(): React.JSX.Element {
  const { transactions, categories } = useGiganApp();
  const [period, setPeriod] = useState<PeriodKey>('month');

  const today = todayKey();
  const range = useMemo(() => {
    switch (period) {
      case 'today':
        return { from: today, to: today, label: `Hari Ini (${formatDateShort(today)})` };
      case 'week':
        return { from: startOfWeek(today), to: endOfWeek(today), label: 'Minggu Ini' };
      case 'month':
        return { from: startOfMonth(today), to: endOfMonth(today), label: 'Bulan Ini' };
      case '6months':
        return {
          from: startOfMonth(addMonths(today, -5)),
          to: endOfMonth(today),
          label: '6 Bulan Terakhir',
        };
      case 'all':
        return { from: '1900-01-01', to: '2999-12-31', label: 'Semua Waktu' };
    }
  }, [period, today]);

  const scoped = useMemo(
    () =>
      transactions.filter(
        (t) => t.transactionDate >= range.from && t.transactionDate <= range.to,
      ),
    [transactions, range],
  );

  const summary = useMemo(() => summarize(scoped), [scoped]);
  const incomeBreakdown = useMemo(() => totalsByCategory(scoped, 'income'), [scoped]);
  const expenseBreakdown = useMemo(() => totalsByCategory(scoped, 'expense'), [scoped]);

  const catInfo = useMemo(() => {
    const m = new Map<string, { name: string; color: string }>();
    categories.forEach((c) => m.set(c.id, { name: c.name, color: c.color }));
    return m;
  }, [categories]);

  const exportCsv = () => {
    const lines = [
      `Laporan Keuangan Gigan Finance (${range.label})`,
      `Total Pemasukan,${summary.income}`,
      `Total Pengeluaran,${summary.expense}`,
      `Selisih Bersih,${summary.net}`,
      '',
      'Kategori Pengeluaran,Total,Jumlah Transaksi',
      ...expenseBreakdown.map((item) => {
        const name = item.categoryId ? (catInfo.get(item.categoryId)?.name ?? 'Lainnya') : 'Tanpa Kategori';
        return `"${name}",${item.total},${item.count}`;
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-gigan-finance-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell title="Laporan Keuangan" subtitle={`Periode: ${range.label}`}>
      {/* Controls */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['today', 'Hari Ini'],
              ['week', 'Minggu Ini'],
              ['month', 'Bulan Ini'],
              ['6months', '6 Bulan'],
              ['all', 'Semua'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                period === key
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Ekspor CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" /> Cetak / PDF
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Pemasukan</p>
          <p className="mt-2 text-2xl font-extrabold text-emerald-600">
            {formatMoney(summary.income)}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Pengeluaran</p>
          <p className="mt-2 text-2xl font-extrabold text-rose-600">
            {formatMoney(summary.expense)}
          </p>
        </div>
        <div className="rounded-2xl border border-teal-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Surplus / Defisit</p>
          <p
            className={`mt-2 text-2xl font-extrabold ${
              summary.net >= 0 ? 'text-teal-700' : 'text-rose-700'
            }`}
          >
            {formatMoney(summary.net)}
          </p>
        </div>
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-sm font-extrabold text-slate-900">
            Pengeluaran per Kategori
          </h2>
          {expenseBreakdown.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Belum ada pengeluaran pada periode ini.
            </p>
          ) : (
            <div className="space-y-3">
              {expenseBreakdown.map((item) => {
                const info = item.categoryId ? catInfo.get(item.categoryId) : null;
                const pct =
                  summary.expense > 0 ? Math.round((item.total / summary.expense) * 100) : 0;
                return (
                  <div key={item.categoryId ?? 'none'}>
                    <div className="mb-1 flex justify-between text-xs font-bold">
                      <span className="text-slate-700">
                        {info?.name ?? 'Tanpa Kategori'} ({item.count}x)
                      </span>
                      <span className="text-slate-900">
                        {formatMoney(item.total)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: info?.color ?? '#EF4444',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-sm font-extrabold text-slate-900">
            Pemasukan per Kategori
          </h2>
          {incomeBreakdown.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Belum ada pemasukan pada periode ini.
            </p>
          ) : (
            <div className="space-y-3">
              {incomeBreakdown.map((item) => {
                const info = item.categoryId ? catInfo.get(item.categoryId) : null;
                const pct =
                  summary.income > 0 ? Math.round((item.total / summary.income) * 100) : 0;
                return (
                  <div key={item.categoryId ?? 'none'}>
                    <div className="mb-1 flex justify-between text-xs font-bold">
                      <span className="text-slate-700">
                        {info?.name ?? 'Tanpa Kategori'} ({item.count}x)
                      </span>
                      <span className="text-slate-900">
                        {formatMoney(item.total)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: info?.color ?? '#16A34A',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
