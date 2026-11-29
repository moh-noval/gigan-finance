'use client';

/**
 * @file AppShell.tsx
 * @description Responsive Sidebar + Header layout for the Gigan Finance Web Application.
 * Includes Workspace Switcher, Google Sheets Sync status & button, Quick Transaction CTA, and navigation.
 */

import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  ChevronDown,
  Cloud,
  CloudOff,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Settings,
  Tags,
  Target,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useGiganApp } from '../../contexts/GiganAppContext';
import { formatDateTime } from '../../utils/date';
import { AuthView } from '../auth/AuthView';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/transactions', label: 'Transaksi', icon: ArrowLeftRight },
  { href: '/calendar', label: 'Kalender', icon: CalendarDays },
  { href: '/goals', label: 'Goals & Tabungan', icon: Target },
  { href: '/reports', label: 'Laporan', icon: BarChart3 },
  { href: '/family', label: 'Keluarga', icon: Users },
  { href: '/categories', label: 'Kategori', icon: Tags },
  { href: '/settings', label: 'Pengaturan', icon: Settings },
] as const;

export interface AppShellProps {
  title: string;
  subtitle?: string;
  onQuickAdd?: () => void;
  children: React.ReactNode;
}

export function AppShell({
  title,
  subtitle,
  onQuickAdd,
  children,
}: AppShellProps): React.JSX.Element {
  const pathname = usePathname();
  const router = useRouter();
  const {
    authLoading,
    userId,
    isSuperAdmin,
    profile,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    googleSession,
    syncing,
    syncError,
    lastSyncAt,
    pendingCount,
    syncNow,
    signOut,
  } = useGiganApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && isSuperAdmin) {
      router.replace('/admin');
    }
  }, [authLoading, isSuperAdmin, router]);

  if (authLoading || isSuperAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <img src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/logo.png`} alt="Gigan Finance" className="h-14 w-14 animate-pulse rounded-2xl" />
          <p className="text-sm font-medium text-slate-500">
            {isSuperAdmin ? 'Mengalihkan ke Console Admin...' : 'Memuat Gigan Finance...'}
          </p>
        </div>
      </div>
    );
  }

  if (!userId || !profile) {
    return <AuthView />;
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-3 py-5">
      <div>
        <div className="mb-6 flex items-center gap-3 px-2">
          <img
            src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/logo.png`}
            alt="Gigan Finance"
            className="h-10 w-10 rounded-xl object-cover shadow-sm ring-1 ring-teal-600/20"
          />
          <div>
            <p className="text-base font-extrabold tracking-tight text-slate-900">Gigan Finance</p>
            <p className="text-[11px] font-medium text-teal-700">Personal &amp; Family Web</p>
          </div>
        </div>

        {/* Workspace Switcher */}
        <div className="mb-5 px-1">
          <label className="mb-1 block px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Workspace Aktif
          </label>
          <div className="relative">
            <select
              value={activeWorkspace?.id ?? ''}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
              className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 py-2 pl-3 pr-8 text-xs font-bold text-slate-800 outline-none focus:border-teal-500"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.type === 'family' ? '👨‍👩‍👧 ' : '👤 '}
                  {ws.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
          </div>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/15'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-teal-600' : 'text-slate-400'}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-slate-100 pt-4">
        <div className="rounded-xl bg-slate-50 px-3 py-2.5">
          <p className="truncate text-xs font-bold text-slate-800">{profile.fullName}</p>
          <p className="truncate text-[11px] text-slate-500">{profile.email}</p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw] bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
                aria-label="Buka menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">{title}</h1>
                {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* Sync Status & Button */}
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={syncing}
                title={
                  lastSyncAt
                    ? `Terakhir sinkron: ${formatDateTime(lastSyncAt)}`
                    : 'Sinkronkan dengan Google Spreadsheet'
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  activeWorkspace?.spreadsheetId && googleSession
                    ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {syncing ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-teal-600" />
                ) : activeWorkspace?.spreadsheetId && googleSession ? (
                  <Cloud className="h-3.5 w-3.5 text-teal-600" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span className="hidden sm:inline">
                  {syncing
                    ? 'Menyinkronkan...'
                    : pendingCount > 0
                      ? `Sync (${pendingCount} antrean)`
                      : activeWorkspace?.spreadsheetId
                        ? 'Sinkronkan Sheets'
                        : 'Sheets Belum Terhubung'}
                </span>
                {pendingCount > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white sm:hidden">
                    {pendingCount}
                  </span>
                )}
              </button>

              {onQuickAdd && (
                <button
                  type="button"
                  onClick={onQuickAdd}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Catat Transaksi</span>
                  <span className="sm:hidden">Catat</span>
                </button>
              )}
            </div>
          </div>

          {syncError && (
            <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800 sm:px-6">
              {syncError}
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
