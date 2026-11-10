'use client';

/**
 * @file SuspendUserModal.tsx
 * @description Modal dialog component allowing the Developer / Main Admin to suspend
 * (`suspended`) a user who commits a violation (with a mandatory or custom violation reason)
 * or reactivate (`active`) a previously suspended user.
 */

import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { AdminUserRecord } from '../../entities/adminUser';

export interface SuspendUserModalProps {
  /** Target user to suspend or reactivate, or null when closed. */
  user: AdminUserRecord | null;
  /** Whether the status update request is currently in flight. */
  submitting: boolean;
  /** Callback to close the modal. */
  onClose: () => void;
  /** Callback invoked when the admin confirms the status change. */
  onConfirm: (params: {
    userId: string;
    newStatus: 'active' | 'suspended';
    reason: string;
  }) => Promise<void>;
}

const VIOLATION_PRESETS = [
  'Pelanggaran Ketentuan Layanan (Penyalahgunaan Akun / Spam)',
  'Indikasi Berbagi Akun Ilegal / Bypass Kunci 1 Perangkat',
  'Data Registrasi / Nomor WhatsApp Tidak Valid',
  'Aktivitas Mencurigakan yang Mengganggu Keamanan Sistem',
] as const;

/**
 * Renders a confirmation modal to suspend or reactivate a Gigan Finance user account.
 */
export function SuspendUserModal({
  user,
  submitting,
  onClose,
  onConfirm,
}: SuspendUserModalProps): React.JSX.Element | null {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (user) {
      setReason(
        user.suspendedReason ??
          'Pelanggaran Ketentuan Layanan (Penyalahgunaan Akun / Spam)',
      );
    }
  }, [user]);

  if (!user) return null;

  const isCurrentlySuspended = user.status === 'suspended';
  const targetStatus: 'active' | 'suspended' = isCurrentlySuspended ? 'active' : 'suspended';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                isCurrentlySuspended
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-rose-50 text-rose-600'
              }`}
            >
              {isCurrentlySuspended ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {isCurrentlySuspended
                  ? 'Aktifkan Kembali Akun Pengguna'
                  : 'Nonaktifkan Pengguna (Tindak Pelanggaran)'}
              </h3>
              <p className="text-xs text-slate-500">
                {user.fullName} ({user.email})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
          <p>
            <strong>Daerah Asal:</strong> {user.city ?? '-'}, {user.province ?? '-'}
          </p>
          <p className="mt-1">
            <strong>Nomor WhatsApp:</strong> {user.whatsappNumber ?? '-'}
          </p>
          <p className="mt-1">
            <strong>Perangkat Terikat:</strong> {user.deviceName ?? 'Belum ada'} (
            {user.activeDeviceId ?? '-'})
          </p>
        </div>

        {!isCurrentlySuspended ? (
          <div className="mt-4">
            <label className="block text-xs font-bold text-slate-700">
              Pilih atau Tulis Alasan Pelanggaran *
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {VIOLATION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    reason === preset
                      ? 'border-rose-600 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Tuliskan alasan penonaktifan akun..."
              className="mt-2.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-rose-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Saat dinonaktifkan, pengguna otomatis dikeluarkan dari aplikasi mobile dan melihat
              alasan pelanggaran ini saat mencoba login.
            </p>
          </div>
        ) : (
          <p className="mt-4 text-xs leading-relaxed text-slate-600">
            Pengguna ini sebelumnya dinonaktifkan dengan alasan:{' '}
            <span className="font-semibold text-rose-600">
              &ldquo;{user.suspendedReason ?? 'Pelanggaran ketentuan layanan'}&rdquo;
            </span>
            . Setelah diaktifkan kembali, pengguna dapat kembali masuk ke aplikasi Gigan Finance.
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={submitting || (!isCurrentlySuspended && reason.trim().length < 4)}
            onClick={() => {
              void onConfirm({
                userId: user.userId,
                newStatus: targetStatus,
                reason: reason.trim(),
              });
            }}
            className={`rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm transition disabled:opacity-50 ${
              isCurrentlySuspended
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {submitting
              ? 'Memproses...'
              : isCurrentlySuspended
                ? 'Ya, Aktifkan Kembali User'
                : 'Nonaktifkan Akun Sekarang'}
          </button>
        </div>
      </div>
    </div>
  );
}

