'use client';

/**
 * @file page.tsx (/calendar)
 * @description Monthly Financial Calendar showing daily income/expense totals and day detail drawer.
 */

import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { TransactionModal } from '../../components/transactions/TransactionModal';
import { TRANSACTION_TYPE_LABEL } from '../../constants/finance';
import { useGiganApp } from '../../contexts/GiganAppContext';
import type { Transaction } from '../../entities/finance';
import { summarize } from '../../services/finance/aggregations';
import {
  addMonths,
  formatDateLong,
  formatMonthYear,
  startOfMonth,
  toDateKey,
  todayKey,
  WEEKDAY_SHORT,
} from '../../utils/date';
import { formatMoney, formatMoneyShort } from '../../utils/money';

export default function CalendarPage(): React.JSX.Element {
  const { transactions, categories } = useGiganApp();
  const [monthCursor, setMonthCursor] = useState(() => startOfMonth(todayKey()));
  const [selectedDate, setSelectedDate] = useState<string>(() => todayKey());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const categoryMap = useMemo(() => {
    const m = new Map<string, string>();
    categories.forEach((c) => m.set(c.id, c.name));
    return m;
  }, [categories]);

  const byDate = useMemo(() => {
    const map = new Map<string, { income: number; expense: number; list: Transaction[] }>();
    for (const t of transactions) {
      const entry = map.get(t.transactionDate) ?? { income: 0, expense: 0, list: [] };
      entry.list.push(t);
      if (t.type === 'income') entry.income += t.amount;
      if (t.type === 'expense') entry.expense += t.amount;
      map.set(t.transactionDate, entry);
    }
    return map;
  }, [transactions]);

  const calendarCells = useMemo(() => {
    const first = new Date(
      Number.parseInt(monthCursor.slice(0, 4), 10),
      Number.parseInt(monthCursor.slice(5, 7), 10) - 1,
      1,
    );
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < startOffset; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(toDateKey(new Date(first.getFullYear(), first.getMonth(), d)));
    }
    return cells;
  }, [monthCursor]);

  const selectedDayTransactions = useMemo(
    () => byDate.get(selectedDate)?.list ?? [],
    [byDate, selectedDate],
  );
  const selectedDaySummary = useMemo(
    () => summarize(selectedDayTransactions),
    [selectedDayTransactions],
  );

  return (
    <AppShell
      title="Kalender Keuangan"
      subtitle="Pantau pemasukan dan pengeluaran harian secara visual"
      onQuickAdd={() => {
        setEditingTx(null);
        setModalOpen(true);
      }}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Calendar Grid */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-extrabold capitalize text-slate-900">
              {formatMonthYear(monthCursor)}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMonthCursor((m) => addMonths(m, -1))}
                className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const t = todayKey();
                  setMonthCursor(startOfMonth(t));
                  setSelectedDate(t);
                }}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => setMonthCursor((m) => addMonths(m, 1))}
                className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-slate-400">
            {WEEKDAY_SHORT.map((d) => (
              <div key={d} className="py-1.5">
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {calendarCells.map((dateKey, idx) => {
              if (!dateKey) {
                return <div key={`empty-${idx}`} className="h-20 rounded-xl bg-slate-50/40" />;
              }
              const dayData = byDate.get(dateKey);
              const isSelected = dateKey === selectedDate;
              const isToday = dateKey === todayKey();
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDate(dateKey)}
                  className={`flex h-20 flex-col items-start justify-between rounded-xl border p-1.5 text-left transition ${
                    isSelected
                      ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-600'
                      : isToday
                        ? 'border-teal-300 bg-white'
                        : 'border-slate-100 bg-white hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`text-xs font-bold ${
                      isSelected || isToday ? 'text-teal-700' : 'text-slate-700'
                    }`}
                  >
                    {Number.parseInt(dateKey.slice(8, 10), 10)}
                  </span>
                  <div className="w-full space-y-0.5 overflow-hidden text-[10px] font-semibold">
                    {dayData && dayData.income > 0 && (
                      <p className="truncate text-emerald-600">
                        +{formatMoneyShort(dayData.income)}
                      </p>
                    )}
                    {dayData && dayData.expense > 0 && (
                      <p className="truncate text-rose-600">
                        -{formatMoneyShort(dayData.expense)}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Details */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-400">Detail Tanggal</p>
              <h3 className="text-sm font-extrabold text-slate-900">
                {formatDateLong(selectedDate)}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
              className="rounded-xl bg-teal-600 p-2 text-white hover:bg-teal-700"
              title="Tambah transaksi di tanggal ini"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-emerald-50 p-2.5">
              <p className="text-[10px] font-semibold text-emerald-700">Pemasukan</p>
              <p className="text-xs font-extrabold text-emerald-800">
                {formatMoney(selectedDaySummary.income)}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 p-2.5">
              <p className="text-[10px] font-semibold text-rose-700">Pengeluaran</p>
              <p className="text-xs font-extrabold text-rose-800">
                {formatMoney(selectedDaySummary.expense)}
              </p>
            </div>
          </div>

          {selectedDayTransactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
              Tidak ada transaksi pada tanggal ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {selectedDayTransactions.map((tx) => {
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
                    className="flex w-full items-center justify-between py-2.5 text-left hover:bg-slate-50"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-xs font-bold text-slate-800">
                        {tx.description || TRANSACTION_TYPE_LABEL[tx.type]}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {catName || TRANSACTION_TYPE_LABEL[tx.type]}
                      </p>
                    </div>
                    <p
                      className={`shrink-0 text-xs font-extrabold ${
                        isIn ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {isIn ? '+' : '-'}
                      {formatMoney(tx.amount)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <TransactionModal
        open={modalOpen}
        initialTx={editingTx}
        defaultDate={selectedDate}
        onClose={() => setModalOpen(false)}
      />
    </AppShell>
  );
}
