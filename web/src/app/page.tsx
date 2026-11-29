'use client';

/**
 * @file page.tsx
 * @description Main Dashboard for the Gigan Finance Web Application.
 */

import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  PiggyBank,
  Plus,
  Sheet,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/layout/AppShell';
import { TransactionModal } from '../components/transactions/TransactionModal';
import { TRANSACTION_TYPE_LABEL } from '../constants/finance';
import { useGiganApp } from '../contexts/GiganAppContext';
import type { Transaction } from '../entities/finance';
import {
  goalBalance,
  monthlyBuckets,
  savingBalance,
  summarize,
} from '../services/finance/aggregations';
import { endOfMonth, formatDateShort, startOfMonth, todayKey } from '../utils/date';
import { formatMoney, formatMoneyShort, progressPercent } from '../utils/money';

export default function DashboardPage(): React.JSX.Element {
  const { activeWorkspace, transactions, categories, goals, savings, googleSession } =
    useGiganApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const today = todayKey();
  const monthFrom = startOfMonth(today);
  const monthTo = endOfMonth(today);

  const allTimeSummary = useMemo(() => summarize(transactions), [transactions]);
  const monthSummary = useMemo(
    () =>
      summarize(
        transactions.filter((t) => t.transactionDate >= monthFrom && t.transactionDate <= monthTo),
      ),
    [transactions, monthFrom, monthTo],
  );

  const buckets = useMemo(() => monthlyBuckets(transactions, today, 6), [transactions, today]);
  const maxBucket = useMemo(
    () => Math.max(1, ...buckets.map((b) => Math.max(b.income, b.expense))),
    [buckets],
  );

  const totalGoalAndSavingBalance = useMemo(() => {
    const gTotal = goals.reduce((acc, g) => acc + goalBalance(g, transactions), 0);
    const sTotal = savings.reduce((acc, s) => acc + savingBalance(s, transactions), 0);
    return gTotal + sTotal;
  }, [goals, savings, transactions]);

  const categoryMap = useMemo(() => {
    const m = new Map<string, string>();
    categories.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [categories]);

  const recentTransactions = useMemo(() => transactions.slice(0, 8), [transactions]);

  return (
    <AppShell
      title="Dashboard Keuangan"
      subtitle={
        activeWorkspace
          ? `${activeWorkspace.type === 'family' ? 'Workspace Keluarga' : 'Workspace Personal'}: ${activeWorkspace.name}`
          : undefined
      }
      onQuickAdd={() => {
        setEditingTx(null);
        setModalOpen(true);
      }}
    >
      {/* Google Sheets Setup Banner */}
      {activeWorkspace && (!activeWorkspace.spreadsheetId || !googleSession) && (
        <div className="mb-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/80 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Sheet className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
            <div>
              <p className="text-sm font-bold text-teal-900">
                {!googleSession
                  ? 'Hubungkan Akun Google Anda'
                  : 'Tautkan Google Spreadsheet Workspace'}
              </p>
              <p className="text-xs text-teal-800">
                Data Anda tersimpan aman di browser dan akan disinkronkan ke Google Spreadsheet
                milik Anda sendiri.
              </p>
            </div>
          </div>
          <Link
            href="/settings"
            className="shrink-0 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-700"
          >
            Atur Google Sheets
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Saldo Kas Berjalan</span>
            <span className="rounded-xl bg-teal-50 p-2 text-teal-600">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
            {formatMoney(allTimeSummary.cashNet)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Akumulasi kas bersih aktif</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pemasukan Bulan Ini</span>
            <span className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tracking-tight text-emerald-700">
            {formatMoney(monthSummary.income)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{monthSummary.count} transaksi bulan ini</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pengeluaran Bulan Ini</span>
            <span className="rounded-xl bg-rose-50 p-2 text-rose-600">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tracking-tight text-rose-700">
            {formatMoney(monthSummary.expense)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Selisih bulan ini: {formatMoney(monthSummary.net)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Goals &amp; Tabungan</span>
            <span className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
              <PiggyBank className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-extrabold tracking-tight text-indigo-700">
            {formatMoney(totalGoalAndSavingBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {goals.length} goal · {savings.length} tabungan
          </p>
        </div>
      </div>

      {/* Main Grid: 6-Month Chart + Goals Summary */}
      <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 6-Month Trend Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-teal-600" />
              <h2 className="text-sm font-bold text-slate-900">Arus Kas 6 Bulan Terakhir</h2>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" /> Pemasukan
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" /> Pengeluaran
              </span>
            </div>
          </div>

          <div className="flex h-52 items-end gap-3 pt-4">
            {buckets.map((b) => {
              const incH = Math.max(4, Math.round((b.income / maxBucket) * 100));
              const expH = Math.max(4, Math.round((b.expense / maxBucket) * 100));
              return (
                <div key={b.from} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-40 w-full items-end justify-center gap-1.5">
                    <div
                      title={`Pemasukan ${b.label}: ${formatMoney(b.income)}`}
                      style={{ height: `${b.income > 0 ? incH : 2}%` }}
                      className="w-4 rounded-t-md bg-emerald-500 transition-all sm:w-6"
                    />
                    <div
                      title={`Pengeluaran ${b.label}: ${formatMoney(b.expense)}`}
                      style={{ height: `${b.expense > 0 ? expH : 2}%` }}
                      className="w-4 rounded-t-md bg-rose-500 transition-all sm:w-6"
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-bold text-slate-700">{b.label}</p>
                    <p className="hidden text-[10px] text-slate-400 sm:block">
                      {formatMoneyShort(b.income - b.expense)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Goals & Savings Preview */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">Goals &amp; Tabungan</h2>
            </div>
            <Link
              href="/goals"
              className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:text-teal-700"
            >
              Lihat Semua <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {goals.length === 0 && savings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
              <p className="text-xs text-slate-500">Belum ada Goal atau Tabungan.</p>
              <Link
                href="/goals"
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Buat Goal Pertama
              </Link>
            </div>
          ) : (
            <div className="space-y-3.5">
              {goals.slice(0, 3).map((g) => {
                const bal = goalBalance(g, transactions);
                const pct = progressPercent(bal, g.targetAmount);
                return (
                  <div key={g.id} className="rounded-xl bg-slate-50 p-3">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span className="truncate">{g.name}</span>
                      <span className="text-teal-700">{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-teal-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {formatMoney(bal)} / {formatMoney(g.targetAmount)}
                    </p>
                  </div>
                );
              })}
              {savings.slice(0, 2).map((s) => {
                const bal = savingBalance(s, transactions);
                const pct = progressPercent(bal, s.targetAmount);
                return (
                  <div key={s.id} className="rounded-xl bg-indigo-50/60 p-3">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span className="truncate">
                        {s.name} {s.ownerLabel ? `(${s.ownerLabel})` : ''}
                      </span>
                      <span className="text-indigo-700">{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-indigo-100">
                      <div
                        className="h-full rounded-full bg-indigo-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {formatMoney(bal)} / {formatMoney(s.targetAmount)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Transaksi Terbaru</h2>
          <Link
            href="/transactions"
            className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:text-teal-700"
          >
            Semua Transaksi <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
            <p className="text-sm font-semibold text-slate-600">Belum ada transaksi tercatat</p>
            <p className="mt-1 text-xs text-slate-400">
              Mulai catat pemasukan, pengeluaran, atau setoran tabungan Anda.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" /> Catat Transaksi Pertama
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentTransactions.map((tx) => {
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
                  className="flex w-full items-center justify-between gap-3 py-3 text-left transition hover:bg-slate-50/80"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {tx.description || TRANSACTION_TYPE_LABEL[tx.type]}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDateShort(tx.transactionDate)} ·{' '}
                      {catName || TRANSACTION_TYPE_LABEL[tx.type]}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-bold ${
                        isIn ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {isIn ? '+' : '-'}
                      {formatMoney(tx.amount)}
                    </p>
                    <p className="text-[10px] font-medium text-slate-400">
                      {tx.syncStatus === 'synced' ? 'Tersinkron' : 'Lokal / Antrean'}
                    </p>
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
