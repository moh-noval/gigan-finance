'use client';

/**
 * @file StatsOverviewCards.tsx
 * @description KPI Summary Cards component for the Developer / Main Admin Dashboard.
 * Displays Total Users, Active Users, Suspended Users, Regional Spread (Provinces & Cities),
 * and Single-Device Bound accounts.
 */

import { MapPin, ShieldAlert, Smartphone, UserCheck, Users } from 'lucide-react';
import React from 'react';
import type { AdminDashboardStats } from '../../entities/adminUser';

export interface StatsOverviewCardsProps {
  /** Computed dashboard statistics. */
  stats: AdminDashboardStats;
}

/**
 * Renders 5 responsive KPI cards summarizing the Gigan Finance user base.
 */
export function StatsOverviewCards({ stats }: StatsOverviewCardsProps): React.JSX.Element {
  const cards = [
    {
      label: 'Total Pengguna Terdaftar',
      value: stats.totalUsers,
      sub: 'Seluruh akun Gigan Finance',
      icon: Users,
      iconBg: 'bg-teal-50 text-teal-700',
    },
    {
      label: 'Pengguna Status Aktif',
      value: stats.activeUsers,
      sub: 'Berjalan normal tanpa pelanggaran',
      icon: UserCheck,
      iconBg: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Pengguna Dinonaktifkan',
      value: stats.suspendedUsers,
      sub: 'Ditangguhkan karena pelanggaran',
      icon: ShieldAlert,
      iconBg: 'bg-rose-50 text-rose-700',
    },
    {
      label: 'Sebaran Daerah & Kota',
      value: `${stats.uniqueProvinces} Prov / ${stats.uniqueCities} Kota`,
      sub: 'Titik wilayah asal pengguna',
      icon: MapPin,
      iconBg: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Perangkat Terikat (1-Device)',
      value: stats.deviceBoundUsers,
      sub: '1 Akun = 1 HP, 1 WA, 1 Email',
      icon: Smartphone,
      iconBg: 'bg-amber-50 text-amber-700',
    },
  ];

  return (
    <section aria-label="Ringkasan Statistik Pengguna" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.label}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">{c.label}</span>
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${c.iconBg}`}>
                <Icon className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-extrabold tracking-tight text-slate-900">{c.value}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">{c.sub}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}

