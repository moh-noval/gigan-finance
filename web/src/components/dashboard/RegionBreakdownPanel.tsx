'use client';

/**
 * @file RegionBreakdownPanel.tsx
 * @description Sidebar panel component displaying the ranking of Indonesian regions
 * (City & Province) where Gigan Finance users originate, with interactive click-to-filter.
 */

import { MapPin } from 'lucide-react';
import React from 'react';
import type { RegionCluster } from '../../entities/adminUser';

export interface RegionBreakdownPanelProps {
  /** Ranked list of regional clusters. */
  clusters: readonly RegionCluster[];
  /** Total number of registered users for computing percentage bars. */
  totalUsers: number;
  /** Currently selected province filter, or 'ALL'. */
  selectedProvince: string;
  /** Callback when a region row is clicked to focus/filter the map and table. */
  onSelectProvince: (province: string) => void;
}

/**
 * Displays the breakdown of users by City and Province alongside the interactive Map.
 */
export function RegionBreakdownPanel({
  clusters,
  totalUsers,
  selectedProvince,
  onSelectProvince,
}: RegionBreakdownPanelProps): React.JSX.Element {
  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Sebaran Daerah Asal User</h2>
          <p className="text-xs text-slate-500">
            Klik daerah untuk memfilter peta &amp; tabel pengguna
          </p>
        </div>
        {selectedProvince !== 'ALL' ? (
          <button
            type="button"
            onClick={() => onSelectProvince('ALL')}
            className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700 hover:bg-teal-100"
          >
            Reset ({selectedProvince})
          </button>
        ) : null}
      </div>

      {clusters.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
          <MapPin className="h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-600">Belum Ada Data Daerah</p>
          <p className="text-xs text-slate-400">
            Titik daerah akan muncul otomatis saat pengguna mendaftar.
          </p>
        </div>
      ) : (
        <div className="mt-3 max-h-[380px] flex-1 space-y-3 overflow-y-auto pr-1">
          {clusters.map((cluster) => {
            const pct = totalUsers > 0 ? Math.round((cluster.totalUsers / totalUsers) * 100) : 0;
            const isSelected = selectedProvince === cluster.province;

            return (
              <button
                key={cluster.key}
                type="button"
                onClick={() =>
                  onSelectProvince(isSelected ? 'ALL' : cluster.province)
                }
                className={`w-full rounded-xl border p-3 text-left transition ${
                  isSelected
                    ? 'border-teal-600 bg-teal-50/70'
                    : 'border-slate-100 bg-slate-50/60 hover:border-slate-200 hover:bg-slate-100/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-600/10 text-teal-700">
                      <MapPin className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-slate-900">{cluster.city}</p>
                      <p className="text-[11px] text-slate-500">{cluster.province}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-extrabold text-teal-700">
                      {cluster.totalUsers} User
                    </span>
                    <span className="ml-1.5 text-[11px] text-slate-400">({pct}%)</span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all"
                    style={{ width: `${Math.max(pct, 6)}%` }}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
                  <span>Aktif: {cluster.activeUsers}</span>
                  {cluster.suspendedUsers > 0 ? (
                    <span className="font-semibold text-rose-600">
                      Suspended: {cluster.suspendedUsers}
                    </span>
                  ) : (
                    <span>Koordinat: {cluster.latitude.toFixed(2)}, {cluster.longitude.toFixed(2)}</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

