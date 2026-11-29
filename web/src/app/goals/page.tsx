'use client';

/**
 * @file page.tsx (/goals)
 * @description Financial Goals & Savings (including Child Savings) management page.
 */

import { ArrowDownCircle, ArrowUpCircle, PiggyBank, Plus, Target, Trash2, X } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { useGiganApp } from '../../contexts/GiganAppContext';
import { localFinanceStore } from '../../repositories/localFinanceStore';
import { goalBalance, savingBalance } from '../../services/finance/aggregations';
import { todayKey } from '../../utils/date';
import { formatMoney, formatMoneyInput, parseMoneyInput, progressPercent } from '../../utils/money';

export default function GoalsPage(): React.JSX.Element {
  const { activeWorkspace, userId, goals, savings, transactions } = useGiganApp();

  const [createMode, setCreateMode] = useState<'goal' | 'saving' | null>(null);
  const [name, setName] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [initialInput, setInitialInput] = useState('');
  const [ownerLabel, setOwnerLabel] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [description, setDescription] = useState('');

  // Deposit / Withdraw modal state
  const [transferTarget, setTransferTarget] = useState<{
    kind: 'goal' | 'saving';
    direction: 'in' | 'out';
    id: string;
    name: string;
  } | null>(null);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');

  const resetForm = () => {
    setName('');
    setTargetInput('');
    setInitialInput('');
    setOwnerLabel('');
    setTargetDate('');
    setDescription('');
    setCreateMode(null);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace) return;
    const target = parseMoneyInput(targetInput) ?? 0;
    const initial = parseMoneyInput(initialInput) ?? 0;
    if (!name.trim() || target <= 0) return;

    if (createMode === 'goal') {
      localFinanceStore.saveGoal(activeWorkspace.id, {
        name,
        targetAmount: target,
        initialAmount: initial,
        targetDate: targetDate || null,
        description,
      });
    } else if (createMode === 'saving') {
      localFinanceStore.saveSaving(activeWorkspace.id, {
        name,
        targetAmount: target,
        initialAmount: initial,
        ownerLabel,
        description,
      });
    }
    resetForm();
  };

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !userId || !transferTarget) return;
    const amount = parseMoneyInput(transferAmount);
    if (!amount || amount <= 0) return;

    const txType =
      transferTarget.kind === 'goal'
        ? transferTarget.direction === 'in'
          ? 'goal_contribution'
          : 'goal_withdrawal'
        : transferTarget.direction === 'in'
          ? 'saving_deposit'
          : 'saving_withdrawal';

    localFinanceStore.saveTransaction(activeWorkspace.id, userId, {
      type: txType,
      amount,
      categoryId: null,
      goalId: transferTarget.kind === 'goal' ? transferTarget.id : null,
      savingId: transferTarget.kind === 'saving' ? transferTarget.id : null,
      transactionDate: todayKey(),
      description:
        transferNote.trim() ||
        `${transferTarget.direction === 'in' ? 'Setor ke' : 'Tarik dari'} ${transferTarget.name}`,
    });

    setTransferTarget(null);
    setTransferAmount('');
    setTransferNote('');
  };

  return (
    <AppShell
      title="Goals & Tabungan"
      subtitle="Kelola tujuan keuangan, dana darurat, dan tabungan anak"
    >
      <div className="mb-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setCreateMode('goal')}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-teal-700"
        >
          <Plus className="h-4 w-4" /> Buat Goal Baru
        </button>
        <button
          type="button"
          onClick={() => setCreateMode('saving')}
          className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
        >
          <PiggyBank className="h-4 w-4" /> Buat Tabungan / Tabungan Anak
        </button>
      </div>

      {/* Goals Section */}
      <section className="mb-8">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-800">
          <Target className="h-4 w-4 text-teal-600" /> Tujuan Keuangan (Financial Goals)
        </h2>
        {goals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            Belum ada Financial Goal. Klik &quot;Buat Goal Baru&quot; untuk memulai.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {goals.map((g) => {
              const bal = goalBalance(g, transactions);
              const pct = progressPercent(bal, g.targetAmount);
              return (
                <div
                  key={g.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">{g.name}</h3>
                        {g.description && (
                          <p className="mt-0.5 text-xs text-slate-500">{g.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          activeWorkspace && localFinanceStore.deleteGoal(activeWorkspace.id, g.id)
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Hapus Goal"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4">
                      <div className="mb-1 flex justify-between text-xs font-bold">
                        <span className="text-teal-700">{formatMoney(bal)}</span>
                        <span className="text-slate-500">
                          Target {formatMoney(g.targetAmount)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-teal-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        setTransferTarget({ kind: 'goal', direction: 'in', id: g.id, name: g.name })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-50 py-2 text-xs font-bold text-teal-700 hover:bg-teal-100"
                    >
                      <ArrowUpCircle className="h-4 w-4" /> Setor Dana
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setTransferTarget({ kind: 'goal', direction: 'out', id: g.id, name: g.name })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      <ArrowDownCircle className="h-4 w-4" /> Tarik Dana
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Savings Section */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-800">
          <PiggyBank className="h-4 w-4 text-indigo-600" /> Tabungan &amp; Tabungan Anak
        </h2>
        {savings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            Belum ada rekening tabungan. Klik &quot;Buat Tabungan / Tabungan Anak&quot; untuk
            menambahkan.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {savings.map((s) => {
              const bal = savingBalance(s, transactions);
              const pct = progressPercent(bal, s.targetAmount);
              return (
                <div
                  key={s.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-extrabold text-slate-900">{s.name}</h3>
                          {s.ownerLabel && (
                            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                              {s.ownerLabel}
                            </span>
                          )}
                        </div>
                        {s.description && (
                          <p className="mt-0.5 text-xs text-slate-500">{s.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          activeWorkspace &&
                          localFinanceStore.deleteSaving(activeWorkspace.id, s.id)
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Hapus Tabungan"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4">
                      <div className="mb-1 flex justify-between text-xs font-bold">
                        <span className="text-indigo-700">{formatMoney(bal)}</span>
                        <span className="text-slate-500">
                          Target {formatMoney(s.targetAmount)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        setTransferTarget({
                          kind: 'saving',
                          direction: 'in',
                          id: s.id,
                          name: s.name,
                        })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-50 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                    >
                      <ArrowUpCircle className="h-4 w-4" /> Setor
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setTransferTarget({
                          kind: 'saving',
                          direction: 'out',
                          id: s.id,
                          name: s.name,
                        })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      <ArrowDownCircle className="h-4 w-4" /> Tarik
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Create Goal / Saving Modal */}
      {createMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                {createMode === 'goal' ? 'Buat Financial Goal' : 'Buat Tabungan Baru'}
              </h3>
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Nama *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    createMode === 'goal' ? 'Dana Darurat Keluarga' : 'Tabungan Pendidikan Anak'
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                  required
                />
              </div>
              {createMode === 'saving' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Label Pemilik (opsional)
                  </label>
                  <input
                    type="text"
                    value={ownerLabel}
                    onChange={(e) => setOwnerLabel(e.target.value)}
                    placeholder="Contoh: Anak: Budi"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Target (Rp) *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={targetInput}
                    onChange={(e) => setTargetInput(formatMoneyInput(e.target.value))}
                    placeholder="10.000.000"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-teal-500"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Saldo Awal (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={initialInput}
                    onChange={(e) => setInitialInput(formatMoneyInput(e.target.value))}
                    placeholder="0"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
              </div>
              {createMode === 'goal' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Target Tanggal (opsional)
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Catatan</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Deskripsi singkat..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white hover:bg-teal-700"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deposit / Withdraw Modal */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-slate-900">
              {transferTarget.direction === 'in' ? 'Setor Dana ke' : 'Tarik Dana dari'}{' '}
              {transferTarget.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Dana akan dipindahkan antara Kas Berjalan dan{' '}
              {transferTarget.kind === 'goal' ? 'Goal' : 'Tabungan'} ini.
            </p>
            <form onSubmit={handleTransfer} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nominal (Rp) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(formatMoneyInput(e.target.value))}
                  placeholder="500.000"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-teal-500"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Catatan</label>
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Catatan transfer..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white hover:bg-teal-700"
                >
                  Konfirmasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
