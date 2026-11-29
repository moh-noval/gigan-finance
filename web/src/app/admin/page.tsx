'use client';

/**
 * @file page.tsx
 * @description Main Developer & Admin Dashboard page for Gigan Finance.
 * Orchestrates:
 * 1. Developer/Admin Authentication (via Supabase Auth or Express JWT).
 * 2. KPI Summary Cards (`StatsOverviewCards`).
 * 3. Interactive Indonesia User Distribution Map (`UserDistributionMap`) + Regional Breakdown (`RegionBreakdownPanel`).
 * 4. User Monitoring, Device Lock Reset & Account Suspension Table (`UserManagementTable` + `SuspendUserModal`).
 */

import { AlertCircle, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RegionBreakdownPanel } from '../../components/dashboard/RegionBreakdownPanel';
import { StatsOverviewCards } from '../../components/dashboard/StatsOverviewCards';
import { AdminHeader } from '../../components/layout/AdminHeader';
import { UserDistributionMap } from '../../components/map/UserDistributionMap';
import { SuspendUserModal } from '../../components/users/SuspendUserModal';
import { UserManagementTable } from '../../components/users/UserManagementTable';
import type { AdminUserRecord } from '../../entities/adminUser';
import {
  buildRegionClusters,
  computeDashboardStats,
  developerAdminRepository,
} from '../../repositories/developerAdminRepository';
import { supabase } from '../../services/supabaseClient';

/**
 * Renders the Gigan Finance Developer / Main Admin Web Dashboard.
 */
export default function DeveloperAdminDashboardPage(): React.JSX.Element {
  // Authentication state
  const [authChecking, setAuthChecking] = useState(true);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [loginEmail, setLoginEmail] = useState('giganfinance@gmail.com');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Dashboard data state
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Filter & Modal state
  const [selectedProvince, setSelectedProvince] = useState<string>('ALL');
  const [modalTargetUser, setModalTargetUser] = useState<AdminUserRecord | null>(null);
  const [submittingStatus, setSubmittingStatus] = useState(false);

  /**
   * Loads all registered users and their regional/device data through the
   * database-agnostic `developerAdminRepository`.
   */
  const loadDashboardData = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const list = await developerAdminRepository.listUsers();
      setUsers(list);
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal memuat daftar pengguna dari database.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Checks whether the developer/admin is already signed in on page load.
   */
  useEffect(() => {
    async function checkSession(): Promise<void> {
      try {
        if (developerAdminRepository.driverName === 'express') {
          const savedEmail = window.localStorage.getItem('gigan_admin_email');
          if (savedEmail) {
            setAdminEmail(savedEmail);
            await loadDashboardData();
          }
          return;
        }

        const { data } = await supabase.auth.getSession();
        const sessionUser = data.session?.user ?? null;
        if (sessionUser) {
          const email = (sessionUser.email ?? '').trim().toLowerCase();
          const role =
            sessionUser.app_metadata?.role ?? sessionUser.user_metadata?.role ?? '';
          if (email === 'giganfinance@gmail.com' || role === 'superadmin') {
            setAdminEmail(sessionUser.email ?? 'giganfinance@gmail.com');
            await loadDashboardData();
          } else {
            setLoginError(
              'Akun Anda adalah akun pengguna biasa. Gunakan halaman utama (/) untuk masuk ke Gigan Finance, atau masuk dengan akun Super Admin di bawah.',
            );
          }
        }
      } finally {
        setAuthChecking(false);
      }
    }
    void checkSession();
  }, [loadDashboardData]);

  /**
   * Authenticates the developer/main admin.
   */
  const handleAdminLogin = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const normalizedEmail = loginEmail.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: loginPassword,
      });
      if (error) throw error;

      const userRole =
        data.user?.app_metadata?.role ?? data.user?.user_metadata?.role ?? '';
      if (
        normalizedEmail !== 'giganfinance@gmail.com' &&
        userRole !== 'superadmin'
      ) {
        await supabase.auth.signOut().catch(() => undefined);
        throw new Error(
          'Akses Ditolak: Dashboard ini khusus untuk Super Admin / Developer Utama (giganfinance@gmail.com).',
        );
      }

      setAdminEmail(data.user?.email ?? normalizedEmail);
      await loadDashboardData();
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'Login gagal. Periksa email dan kata sandi Super Admin Anda.',
      );
    } finally {
      setLoginLoading(false);
    }
  };

  /**
   * Signs out the developer/main admin session.
   */
  const handleSignOut = async (): Promise<void> => {
    await supabase.auth.signOut().catch(() => undefined);
    setAdminEmail(null);
    setUsers([]);
  };

  /**
   * Handles suspending (`suspended`) or reactivating (`active`) a user account.
   */
  const handleConfirmUserStatus = async (params: {
    userId: string;
    newStatus: 'active' | 'suspended';
    reason: string;
  }): Promise<void> => {
    setSubmittingStatus(true);
    setBannerMessage(null);
    try {
      await developerAdminRepository.setUserStatus({
        userId: params.userId,
        status: params.newStatus,
        reason: params.newStatus === 'suspended' ? params.reason : null,
      });
      setModalTargetUser(null);
      await loadDashboardData();
      setBannerMessage({
        type: 'success',
        text:
          params.newStatus === 'suspended'
            ? 'Akun pengguna berhasil dinonaktifkan karena pelanggaran.'
            : 'Akun pengguna berhasil diaktifkan kembali.',
      });
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memperbarui status akun pengguna.',
      });
    } finally {
      setSubmittingStatus(false);
    }
  };

  /**
   * Resets a user's single-device lock (`active_device_id`) so they can log in on a new phone.
   */
  const handleResetDeviceLock = async (user: AdminUserRecord): Promise<void> => {
    setBannerMessage(null);
    try {
      await developerAdminRepository.resetUserDeviceLock(user.userId);
      await loadDashboardData();
      setBannerMessage({
        type: 'success',
        text: `Kunci perangkat (1-Device Lock) untuk ${user.fullName} berhasil direset.`,
      });
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mereset kunci perangkat.',
      });
    }
  };

  /** Computed regional clusters and KPI metrics. */
  const regionClusters = useMemo(() => buildRegionClusters(users), [users]);
  const dashboardStats = useMemo(() => computeDashboardStats(users), [users]);

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
          <p className="mt-3 text-xs font-semibold text-slate-600">
            Memuat Console Developer Gigan Finance...
          </p>
        </div>
      </div>
    );
  }

  // Admin Login Gate
  if (!adminEmail) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-slate-900 to-slate-800 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-white p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <img
              src="/logo.png"
              alt="Gigan Finance Logo"
              className="h-16 w-16 rounded-2xl object-cover shadow-lg ring-2 ring-teal-500/30"
            />
            <h1 className="mt-3 text-xl font-extrabold text-slate-900">
              Gigan Finance Developer Console
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Masuk dengan akun Developer / Admin Utama untuk memantau data pengguna, peta sebaran
              daerah (Maps), dan menonaktifkan akun yang melanggar aturan.
            </p>
          </div>

          {loginError ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          ) : null}

          <form onSubmit={(e) => void handleAdminLogin(e)} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Email Developer / Admin Utama
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@giganfinance.id"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Kata Sandi</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Masukkan kata sandi admin"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              <span>{loginLoading ? 'Memverifikasi...' : 'Masuk ke Dashboard Admin'}</span>
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="h-4 w-4 text-teal-600" />
            <span>
              Driver Aktif: <strong className="uppercase">{developerAdminRepository.driverName}</strong> •
              Siap Migrasi ke PostgreSQL &amp; Express.js
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <AdminHeader
        driverName={developerAdminRepository.driverName}
        adminEmail={adminEmail}
        loading={loading}
        onRefresh={() => {
          void loadDashboardData();
        }}
        onSignOut={() => {
          void handleSignOut();
        }}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {/* Feedback Banner */}
        {bannerMessage ? (
          <div
            className={`flex items-center justify-between rounded-xl border p-3.5 text-xs font-semibold ${
              bannerMessage.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {bannerMessage.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-600" />
              )}
              <span>{bannerMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="text-xs underline opacity-75 hover:opacity-100"
            >
              Tutup
            </button>
          </div>
        ) : null}

        {/* 1. KPI Summary Cards */}
        <StatsOverviewCards stats={dashboardStats} />

        {/* 2. Interactive Indonesia Map + Regional Origin Ranking */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <UserDistributionMap
              clusters={regionClusters}
              selectedProvince={selectedProvince}
            />
          </div>
          <div className="lg:col-span-1">
            <RegionBreakdownPanel
              clusters={regionClusters}
              totalUsers={users.length}
              selectedProvince={selectedProvince}
              onSelectProvince={setSelectedProvince}
            />
          </div>
        </div>

        {/* 3. User Management, Regional Filter & Violation Enforcement Table */}
        <UserManagementTable
          users={users}
          selectedProvince={selectedProvince}
          onChangeProvince={setSelectedProvince}
          onOpenStatusModal={(user) => setModalTargetUser(user)}
          onResetDeviceLock={handleResetDeviceLock}
        />
      </main>

      {/* Modal for Suspending / Reactivating a User */}
      <SuspendUserModal
        user={modalTargetUser}
        submitting={submittingStatus}
        onClose={() => setModalTargetUser(null)}
        onConfirm={handleConfirmUserStatus}
      />
    </div>
  );
}

