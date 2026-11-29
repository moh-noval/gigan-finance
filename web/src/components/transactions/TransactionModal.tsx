'use client';

/**
 * @file TransactionModal.tsx
 * @description Modal to create or edit a financial transaction (Income, Expense, Goal/Saving Transfer),
 * with optional AI Receipt OCR scan via Supabase Edge Function `receipt-ocr`.
 */

import { Camera, Sparkles, Trash2, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useGiganApp } from '../../contexts/GiganAppContext';
import type { Transaction, TransactionType } from '../../entities/finance';
import { localFinanceStore } from '../../repositories/localFinanceStore';
import { supabase } from '../../services/supabaseClient';
import { todayKey } from '../../utils/date';
import { formatMoneyInput, parseMoneyInput } from '../../utils/money';

export interface TransactionModalProps {
  open: boolean;
  initialTx?: Transaction | null;
  defaultDate?: string;
  defaultType?: TransactionType;
  onClose: () => void;
}

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: 'expense', label: 'Pengeluaran' },
  { value: 'income', label: 'Pemasukan' },
  { value: 'goal_contribution', label: 'Setor ke Goal' },
  { value: 'goal_withdrawal', label: 'Tarik dari Goal' },
  { value: 'saving_deposit', label: 'Setor Tabungan' },
  { value: 'saving_withdrawal', label: 'Tarik Tabungan' },
];

export function TransactionModal({
  open,
  initialTx,
  defaultDate,
  defaultType = 'expense',
  onClose,
}: TransactionModalProps): React.JSX.Element | null {
  const { activeWorkspace, userId, categories, goals, savings } = useGiganApp();

  const [type, setType] = useState<TransactionType>(defaultType);
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [goalId, setGoalId] = useState<string>('');
  const [savingId, setSavingId] = useState<string>('');
  const [date, setDate] = useState(defaultDate ?? todayKey());
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialTx) {
      setType(initialTx.type);
      setAmountInput(formatMoneyInput(String(initialTx.amount)));
      setCategoryId(initialTx.categoryId ?? '');
      setGoalId(initialTx.goalId ?? '');
      setSavingId(initialTx.savingId ?? '');
      setDate(initialTx.transactionDate);
      setDescription(initialTx.description);
    } else {
      setType(defaultType);
      setAmountInput('');
      setCategoryId('');
      setGoalId('');
      setSavingId('');
      setDate(defaultDate ?? todayKey());
      setDescription('');
    }
  }, [open, initialTx, defaultDate, defaultType]);

  const filteredCategories = useMemo(() => {
    const targetType =
      type === 'income'
        ? 'income'
        : type === 'expense'
          ? 'expense'
          : 'goal';
    return categories.filter((c) => c.isActive && c.type === targetType);
  }, [categories, type]);

  if (!open || !activeWorkspace || !userId) return null;

  const isGoalTransfer = type === 'goal_contribution' || type === 'goal_withdrawal';
  const isSavingTransfer = type === 'saving_deposit' || type === 'saving_withdrawal';

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    setError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result ?? '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const { data, error: fnErr } = await supabase.functions.invoke('receipt-ocr', {
        body: { imageBase64: base64, mimeType: file.type || 'image/jpeg' },
      });
      if (fnErr) throw fnErr;

      const parsed = data as {
        amount?: number;
        date?: string;
        merchant?: string;
        description?: string;
      } | null;

      if (parsed?.amount && parsed.amount > 0) {
        setAmountInput(formatMoneyInput(String(Math.round(parsed.amount))));
      }
      if (parsed?.date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
        setDate(parsed.date);
      }
      if (parsed?.merchant || parsed?.description) {
        setDescription(parsed.description || parsed.merchant || '');
      }
    } catch {
      setError('Gagal membaca struk otomatis. Silakan isi nominal secara manual.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const amount = parseMoneyInput(amountInput);
    if (!amount || amount <= 0) {
      setError('Nominal wajib lebih dari Rp 0.');
      return;
    }
    if (isGoalTransfer && !goalId) {
      setError('Pilih tujuan keuangan (Goal) terlebih dahulu.');
      return;
    }
    if (isSavingTransfer && !savingId) {
      setError('Pilih rekening tabungan terlebih dahulu.');
      return;
    }

    localFinanceStore.saveTransaction(activeWorkspace.id, userId, {
      id: initialTx?.id,
      type,
      amount,
      categoryId: !isGoalTransfer && !isSavingTransfer ? categoryId || null : null,
      goalId: isGoalTransfer ? goalId : null,
      savingId: isSavingTransfer ? savingId : null,
      transactionDate: date,
      description: description.trim() || TYPE_OPTIONS.find((t) => t.value === type)?.label || '',
    });
    onClose();
  };

  const handleDelete = () => {
    if (!initialTx) return;
    localFinanceStore.deleteTransaction(activeWorkspace.id, userId, initialTx.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-slate-900">
            {initialTx ? 'Edit Transaksi' : 'Catat Transaksi Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* AI Scan Struk */}
        {!initialTx && (
          <label className="mb-4 flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-teal-300 bg-teal-50/70 px-4 py-2.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100/70">
            <span className="flex items-center gap-2">
              {ocrLoading ? (
                <Sparkles className="h-4 w-4 animate-spin text-teal-600" />
              ) : (
                <Camera className="h-4 w-4 text-teal-600" />
              )}
              {ocrLoading ? 'Membaca struk dengan AI...' : 'Scan Foto Struk Belanja (AI OCR)'}
            </span>
            <span className="rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-teal-700 shadow-xs">
              Pilih Gambar
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleReceiptUpload}
              disabled={ocrLoading}
              className="hidden"
            />
          </label>
        )}

        {error && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Jenis Transaksi
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setType(opt.value)}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                    type === opt.value
                      ? 'border-teal-600 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nominal (Rp) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={amountInput}
                onChange={(e) => setAmountInput(formatMoneyInput(e.target.value))}
                placeholder="150.000"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-teal-500"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal *</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                required
              />
            </div>
          </div>

          {!isGoalTransfer && !isSavingTransfer && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Kategori</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="">-- Pilih Kategori --</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isGoalTransfer && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tujuan Keuangan (Goal) *
              </label>
              <select
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                required
              >
                <option value="">-- Pilih Goal --</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isSavingTransfer && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tabungan *
              </label>
              <select
                value={savingId}
                onChange={(e) => setSavingId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                required
              >
                <option value="">-- Pilih Tabungan --</option>
                {savings.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.ownerLabel ? `(${s.ownerLabel})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Catatan / Deskripsi
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Belanja bulanan supermarket"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {initialTx ? (
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-4 w-4" />
                Hapus
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
              >
                Simpan Transaksi
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
