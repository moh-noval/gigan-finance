'use client';

/**
 * @file AdminHeader.tsx
 * @description Top navigation header for the Gigan Finance Developer / Main Admin Web Console.
 * Displays the active database driver badge (`Supabase` or `Express.js + PostgreSQL`),
 * admin session info, refresh trigger, and logout button.
 */

import { Database, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import React from 'react';

export interface AdminHeaderProps {
  /** Currently active backend database driver ('supabase' | 'express'). */
  driverName: 'supabase' | 'express';
  /** Logged-in developer/admin email address, if authenticated. */
  adminEmail: string | null;
  /** Whether data is currently refreshing. */
  loading: boolean;
  /** Callback to reload user and regional data from the repository. */
  onRefresh: () => void;
  /** Callback to sign out from the admin session. */
  onSignOut?: () => void;
}

/**
 * Renders the top navigation bar for the Gigan Finance Developer Admin Console.
 */
export function AdminHeader({
  driverName,
  adminEmail,
  loading,
  onRefresh,
  onSignOut,
}: AdminHeaderProps): React.JSX.Element {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand Identity (Logo Bunga Gigantea + Uang) */}
        <div className="flex items-center gap-3">
          <img
            src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/logo.png`}
            alt="Gigan Finance Logo"
            className="h-11 w-11 rounded-xl object-cover shadow-sm ring-1 ring-teal-600/20"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                Gigan Finance
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700 ring-1 ring-inset ring-teal-600/20">
                <ShieldCheck className="h-3.5 w-3.5" />
                Developer &amp; Main Admin
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Pusat Pemantauan Pengguna, Sebaran Daerah (Maps), &amp; Penindakan Pelanggaran
            </p>
          </div>
        </div>

        {/* Right Controls: Database Driver Badge + Refresh + Admin Account */}
        <div className="flex items-center gap-3">
          <div
            title="Arsitektur Repository siap beralih antara Supabase dan PostgreSQL + Express.js"
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 sm:flex"
          >
            <Database className="h-3.5 w-3.5 text-teal-600" />
            <span>Database Driver:</span>
            <span className="rounded bg-teal-600 px-1.5 py-0.5 text-[11px] font-bold uppercase text-white">
              {driverName === 'supabase' ? 'Supabase (PG Ready)' : 'Express.js + PostgreSQL'}
            </span>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-teal-600' : ''}`} />
            <span>Muat Ulang Data</span>
          </button>

          {adminEmail && onSignOut ? (
            <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
              <span className="hidden text-xs font-medium text-slate-600 md:inline">
                {adminEmail}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

