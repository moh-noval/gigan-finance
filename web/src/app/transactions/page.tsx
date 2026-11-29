'use client';

/**
 * @file page.tsx (/transactions)
 * @description Full Transactions list with search, type/category/month filters, and add/edit modal.
 */

import { Download, Filter, Plus, Search } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { TransactionModal } from '../../components/transactions/TransactionModal';
import { TRANSACTION_TYPE_LABEL } from '../../constants/finance';
import { useGiganApp } from '../../contexts/GiganAppContext';
import type { Transaction, TransactionType } from '../../entities/finance';
import { summarize } from '../../services/finance/aggregations';
import { formatDateShort } from '../../utils/date';
import { formatMoney } from '../../utils/money';

export default function TransactionsPage(): React.JSX.Element {
  const { transactions, categories } = useGiganApp();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TransactionType>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const categoryMap = useMemo(() => {
    const m = new Map<string, string>();
    categories.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
      if (categoryFilter !== 'ALL' && t.categoryId !== categoryFilter) return false;
      if (monthFilter && !t.transactionDate.startsWith(monthFilter)) return false;
      if (q) {
        const catName = t.categoryId ? (categoryMap.get(t.categoryId) ?? '') : '';
        const match =
          t.description.toLowerCase().includes(q) ||
          catName.toLowerCase().includes(q) ||
          TRANSACTION_TYPE_LABEL[t.type].toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [transactions, typeFilter, categoryFilter, monthFilter, search, categoryMap]);

  const summary = useMemo(() => summarize(filtered), [filtered]);

  const exportCsv = () => {
    const header = ['Tanggal', 'Jenis', 'Kategori', 'Nominal', 'Deskripsi', 'Status Sinkron'];
    const rows = filtered.map((t) => [
      t.transactionDate,
      TRANSACTION_TYPE_LABEL[t.type],
      t.categoryId ? (categoryMap.get(t.categoryId) ?? '') : '',
      String(t.amount),
      `"${t.description.replace(/"/g, '""')}"`,
      t.syncStatus,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gigan-finance-transaksi-${monthFilter || 'semua'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      title="Daftar Transaksi"
      subtitle={`${filtered.length} transaksi ditampilkan`}
      onQuickAdd={() => {
        setEditingTx(null);
        setModalOpen(true);
      }}
    >
      {/* Filters */}
      <div className="mb-5 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari catatan atau kategori..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-teal-500"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'ALL' | TransactionType)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium outline-none focus:border-teal-500"
        >
          <option value="ALL">Semua Jenis</option>
          <option value="income">Pemasukan</option>
          <option value="expense">Pengeluaran</option>
          <option value="goal_contribution">Setor ke Goal</option>
          <option value="goal_withdrawal">Tarik dari Goal</option>
          <option value="saving_deposit">Setor Tabungan</option>
          <option value="saving_withdrawal">Tarik Tabungan</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium outline-none focus:border-teal-500"
        >
          <option value="ALL">Semua Kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
          />
          <button
            type="button"
            onClick={exportCsv}
            title="Ekspor CSV"
            className="shrink-0 rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="mb-5 grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
          <p className="text-[11px] font-semibold text-emerald-700">Total Pemasukan</p>
          <p className="text-sm font-extrabold text-emerald-800 sm:text-base">
            {formatMoney(summary.income)}
          </p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
          <p className="text-[11px] font-semibold text-rose-700">Total Pengeluaran</p>
          <p className="text-sm font-extrabold text-rose-800 sm:text-base">
            {formatMoney(summary.expense)}
          </p>
        </div>
        <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3">
          <p className="text-[11px] font-semibold text-teal-700">Selisih Bersih</p>
          <p className="text-sm font-extrabold text-teal-800 sm:text-base">
            {formatMoney(summary.net)}
          </p>
        </div>
      </div>

      {/* Table / List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="py-12 text-center">
            <Filter className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-600">
              Tidak ada transaksi yang cocok
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" /> Tambah Transaksi
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((tx) => {
              const isIn =
                tx.type === 'income' ||
                tx.type === 'goal_withdrawal' ||
                tx.type === 'saving_withdrawal';
              const catName = tx.categoryId ? categoryMap.get(tx.categoryId) : null;
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => {
                    setEditingTx(tx);
                    setModalOpen(true);
                  }}
                  className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {tx.description || TRANSACTION_TYPE_LABEL[tx.type]}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDateShort(tx.transactionDate)} ·{' '}
                      <span className="font-medium text-slate-700">
                        {catName || TRANSACTION_TYPE_LABEL[tx.type]}
                      </span>
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-extrabold ${
                        isIn ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {isIn ? '+' : '-'}
                      {formatMoney(tx.amount)}
                    </p>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        tx.syncStatus === 'synced'
                          ? 'bg-teal-50 text-teal-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {tx.syncStatus === 'synced' ? 'Tersinkron' : 'Antrean Sync'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <TransactionModal
        open={modalOpen}
        initialTx={editingTx}
        onClose={() => setModalOpen(false)}
      />
    </AppShell>
  );
}
