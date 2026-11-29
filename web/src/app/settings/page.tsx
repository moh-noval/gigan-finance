'use client';

/**
 * @file page.tsx (/settings)
 * @description Settings, Profile, Google OAuth, Google Spreadsheet Linking/Creation, and Sync Controls.
 */

import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  RefreshCw,
  ShieldCheck,
  Unlink,
  User,
} from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { useGiganApp } from '../../contexts/GiganAppContext';
import { userAdminRepository } from '../../repositories/userAdminRepository';
import {
  createFinanceSpreadsheetWeb,
  extractSpreadsheetIdFromUrl,
  validateSpreadsheetWeb,
} from '../../services/google/googleSheetsWeb';
import { formatDateTime } from '../../utils/date';
import { errorMessage } from '../../utils/errors';

export default function SettingsPage(): React.JSX.Element {
  const {
    profile,
    activeWorkspace,
    refreshAdminData,
    googleSession,
    connectGoogle,
    disconnectGoogle,
    syncing,
    lastSyncAt,
    pendingCount,
    syncNow,
  } = useGiganApp();

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [sheetInput, setSheetInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setBanner(null);
    try {
      await userAdminRepository.updateMyProfile({ fullName, address });
      await refreshAdminData();
      setBanner({ type: 'ok', text: 'Profil berhasil diperbarui.' });
    } catch (err) {
      setBanner({ type: 'err', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleConnectGoogle = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const sess = await connectGoogle();
      setBanner({
        type: 'ok',
        text: `Berhasil terhubung ke Google (${sess.email ?? 'Akun Google'}).`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSpreadsheet = async () => {
    if (!activeWorkspace) return;
    if (!googleSession) {
      setBanner({
        type: 'err',
        text: 'Hubungkan Akun Google Anda terlebih dahulu pada langkah 1 di atas sebelum membuat Spreadsheet.',
      });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const title = `Gigan Finance — ${activeWorkspace.name}`;
      const created = await createFinanceSpreadsheetWeb(title);
      await userAdminRepository.saveWorkspaceDataSource({
        workspaceId: activeWorkspace.id,
        spreadsheetId: created.spreadsheetId,
        ownerGoogleEmail: googleSession?.email ?? null,
      });
      await refreshAdminData();
      await syncNow();
      setBanner({
        type: 'ok',
        text: `Spreadsheet "${title}" berhasil dibuat dan ditautkan!`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleLinkExistingSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace) {
      setBanner({
        type: 'err',
        text: 'Workspace aktif tidak ditemukan. Coba muat ulang halaman.',
      });
      return;
    }
    if (!googleSession) {
      setBanner({
        type: 'err',
        text: 'Hubungkan Akun Google Anda terlebih dahulu pada langkah 1 di atas sebelum menautkan Spreadsheet.',
      });
      return;
    }
    if (!sheetInput.trim()) {
      setBanner({
        type: 'err',
        text: 'Masukkan URL atau ID Google Spreadsheet terlebih dahulu.',
      });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const id = extractSpreadsheetIdFromUrl(sheetInput);
      const check = await validateSpreadsheetWeb(id);
      if (!check.ok) {
        throw new Error(
          `Struktur sheet tidak lengkap. Sheet yang kurang: ${check.missingSheets.join(', ')}`,
        );
      }
      await userAdminRepository.saveWorkspaceDataSource({
        workspaceId: activeWorkspace.id,
        spreadsheetId: id,
        ownerGoogleEmail: googleSession?.email ?? null,
      });
      setSheetInput('');
      await refreshAdminData();
      await syncNow();
      setBanner({
        type: 'ok',
        text: `Spreadsheet "${check.title ?? id}" berhasil ditautkan dan disinkronkan!`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnectSheet = async () => {
    if (!activeWorkspace) return;
    setBusy(true);
    try {
      await userAdminRepository.disconnectWorkspaceDataSource(activeWorkspace.id);
      await refreshAdminData();
      setBanner({ type: 'ok', text: 'Tautan Google Spreadsheet diputus.' });
    } catch (err) {
      setBanner({ type: 'err', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell
      title="Pengaturan & Sinkronisasi"
      subtitle="Kelola koneksi Google Sheets, biodata akun, dan privasi"
    >
      {banner && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-xs font-semibold ${
            banner.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Google Account & Spreadsheet Section */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Cloud className="h-4 w-4 text-teal-600" /> 1. Koneksi Akun Google
            </h2>
            {googleSession ? (
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <div>
                    <p className="text-xs font-bold text-emerald-900">Terhubung ke Google</p>
                    <p className="text-xs text-emerald-700">
                      {googleSession.email ?? 'Akun Google aktif'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={disconnectGoogle}
                  className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Putuskan
                </button>
              </div>
            ) : (
              <div>
                <p className="mb-3 text-xs text-slate-500">
                  Hubungkan akun Google Anda agar web app dapat membaca &amp; menyimpan data
                  keuangan langsung ke Google Spreadsheet Anda.
                </p>
                <button
                  type="button"
                  onClick={() => void handleConnectGoogle()}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  Hubungkan Akun Google
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <FileSpreadsheet className="h-4 w-4 text-teal-600" /> 2. Google Spreadsheet (
              {activeWorkspace?.name})
            </h2>

            {activeWorkspace?.spreadsheetId ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
                  <p className="font-semibold text-slate-500">Spreadsheet ID Terhubung:</p>
                  <p className="mt-0.5 break-all font-mono font-bold text-slate-800">
                    {activeWorkspace.spreadsheetId}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3">
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${activeWorkspace.spreadsheetId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-teal-600 hover:underline"
                    >
                      Buka di Google Sheets <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleDisconnectSheet()}
                      className="inline-flex items-center gap-1 font-bold text-rose-600 hover:underline"
                    >
                      <Unlink className="h-3.5 w-3.5" /> Putuskan Tautan
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5">
                  <div className="text-xs">
                    <p className="font-bold text-slate-800">
                      Antrean Lokal: {pendingCount} perubahan
                    </p>
                    <p className="text-slate-500">
                      Terakhir sinkron: {lastSyncAt ? formatDateTime(lastSyncAt) : 'Belum pernah'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void syncNow()}
                    disabled={syncing}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {syncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {!googleSession && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                    Hubungkan Akun Google Anda pada <strong>langkah 1 di atas</strong> terlebih
                    dahulu untuk membuat atau menautkan Spreadsheet.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleCreateSpreadsheet()}
                  disabled={busy}
                  className="w-full rounded-xl bg-teal-600 py-2.5 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {busy ? 'Memproses...' : 'Buat Spreadsheet Baru Otomatis'}
                </button>

                <div className="relative flex py-1 items-center">
                  <div className="grow border-t border-slate-200" />
                  <span className="mx-3 shrink text-[11px] font-semibold text-slate-400">
                    ATAU TAUTKAN YANG SUDAH ADA
                  </span>
                  <div className="grow border-t border-slate-200" />
                </div>

                <form onSubmit={handleLinkExistingSheet} className="flex gap-2">
                  <input
                    type="text"
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="Tempel URL atau ID Google Spreadsheet..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Link2 className="h-3.5 w-3.5" /> {busy ? 'Menautkan...' : 'Tautkan'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* Profile & Privacy */}
        <div className="space-y-6">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <User className="h-4 w-4 text-teal-600" /> Biodata Akun
            </h2>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
                <input
                  type="text"
                  value={profile?.email ?? ''}
                  disabled
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Alamat</label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Simpan Biodata
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-5 text-xs text-teal-900">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
              <div>
                <p className="text-sm font-extrabold">Arsitektur Privacy-First Gigan Finance</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-teal-800">
                  <li>
                    Semua data transaksi, saldo, tabungan, dan goals Anda disimpan langsung di
                    Google Spreadsheet pribadi Anda dan cache lokal browser.
                  </li>
                  <li>
                    Server backend (Supabase) hanya menyimpan biodata profil &amp; keanggotaan
                    workspace, tanpa pernah menerima nominal uang Anda.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
