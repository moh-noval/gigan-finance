'use client';

/**
 * @file page.tsx (/categories)
 * @description Category Management page: view, add, and toggle active status of income, expense, and goal categories.
 */

import { Plus, Tags } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { CATEGORY_COLORS, CATEGORY_TYPE_LABEL } from '../../constants/categories';
import { useGiganApp } from '../../contexts/GiganAppContext';
import type { CategoryType } from '../../entities/finance';
import { localFinanceStore } from '../../repositories/localFinanceStore';

export default function CategoriesPage(): React.JSX.Element {
  const { activeWorkspace, categories } = useGiganApp();
  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>('expense');
  const [color, setColor] = useState<string>(CATEGORY_COLORS[0]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || name.trim().length < 2) return;
    localFinanceStore.saveCategory(activeWorkspace.id, {
      name,
      type,
      icon: 'pricetag',
      color,
      isActive: true,
    });
    setName('');
  };

  return (
    <AppShell
      title="Kelola Kategori"
      subtitle="Tambah atau aktif/nonaktifkan kategori pemasukan, pengeluaran, dan goals"
    >
      {/* Add Category Form */}
      <form
        onSubmit={handleAdd}
        className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Tags className="h-4 w-4 text-teal-600" /> Tambah Kategori Baru
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama kategori (mis. Kopi)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500 sm:col-span-2"
            required
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as CategoryType)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-teal-500"
          >
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
            <option value="goal">Goals</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" /> Tambah
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-500">Warna:</span>
          {CATEGORY_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className={`h-5 w-5 rounded-full transition ${
                color === c ? 'ring-2 ring-slate-900 ring-offset-2' : ''
              }`}
              style={{ backgroundColor: c }}
              aria-label={`Warna ${c}`}
            />
          ))}
        </div>
      </form>

      {/* Categories Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {(['expense', 'income', 'goal'] as const).map((catType) => {
          const list = categories.filter((c) => c.type === catType);
          return (
            <div
              key={catType}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <h3 className="mb-3 text-sm font-extrabold text-slate-900">
                {CATEGORY_TYPE_LABEL[catType]} ({list.length})
              </h3>
              <div className="space-y-2">
                {list.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: c.color }}
                      />
                      <span
                        className={`text-xs font-semibold ${
                          c.isActive ? 'text-slate-800' : 'text-slate-400 line-through'
                        }`}
                      >
                        {c.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        activeWorkspace &&
                        localFinanceStore.saveCategory(activeWorkspace.id, {
                          id: c.id,
                          name: c.name,
                          type: c.type,
                          icon: c.icon,
                          color: c.color,
                          isActive: !c.isActive,
                        })
                      }
                      className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                        c.isActive
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      {c.isActive ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </AppShell>
  );
}
