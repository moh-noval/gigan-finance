'use client';

/**
 * @file UserManagementTable.tsx
 * @description Searchable and filterable table component for monitoring all Gigan Finance
 * users, their regional origin (Province, City, Address), WhatsApp number, 1-Device Lock
 * status, and administrative actions (Suspend/Reactivate user & Reset Device Lock).
 */

import {
  Ban,
  CheckCircle,
  MapPin,
  Phone,
  RotateCcw,
  Search,
  Smartphone,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { AdminUserRecord } from '../../entities/adminUser';

export interface UserManagementTableProps {
  /** Complete list of users fetched from the repository. */
  users: readonly AdminUserRecord[];
  /** Currently selected province filter ('ALL' or province name). */
  selectedProvince: string;
  /** Callback to update the province filter. */
  onChangeProvince: (province: string) => void;
  /** Opens the Suspend/Reactivate modal for the chosen user. */
  onOpenStatusModal: (user: AdminUserRecord) => void;
  /** Resets the single-device lock (`active_device_id`) for a user. */
  onResetDeviceLock: (user: AdminUserRecord) => Promise<void>;
}

/**
 * Renders the main user monitoring table with search, status/region filters, and violation actions.
 */
export function UserManagementTable({
  users,
  selectedProvince,
  onChangeProvince,
  onOpenStatusModal,
  onResetDeviceLock,
}: UserManagementTableProps): React.JSX.Element {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'active' | 'suspended'>('ALL');
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);

  /** Distinct list of provinces present in the user dataset. */
  const availableProvinces = useMemo(() => {
    const set = new Set<string>();
    for (const u of users) {
      if (u.province) set.add(u.province);
    }
    return Array.from(set).sort();
  }, [users]);

  /** Filtered users matching search query, province filter, and account status filter. */
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (selectedProvince !== 'ALL' && u.province !== selectedProvince) return false;
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.whatsappNumber ?? '').toLowerCase().includes(q) ||
        (u.city ?? '').toLowerCase().includes(q) ||
        (u.province ?? '').toLowerCase().includes(q) ||
        u.address.toLowerCase().includes(q)
      );
    });
  }, [users, selectedProvince, statusFilter, searchQuery]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {/* Header & Filter Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Daftar Pengguna &amp; Kontrol Kepatuhan ({filteredUsers.length} dari {users.length} User)
          </h2>
          <p className="text-xs text-slate-500">
            Pantau biodata, nomor WhatsApp, titik daerah asal, kunci 1 perangkat, dan tindak akun
            yang melanggar aturan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative min-w-[240px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, email, WA, kota..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Province Select */}
          <select
            aria-label="Filter Provinsi"
            value={selectedProvince}
            onChange={(e) => onChangeProvince(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            <option value="ALL">Semua Provinsi ({availableProvinces.length})</option>
            {availableProvinces.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>

          {/* Status Select */}
          <select
            aria-label="Filter Status Akun"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | 'active' | 'suspended')
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            <option value="ALL">Semua Status</option>
            <option value="active">Status: Aktif</option>
            <option value="suspended">Status: Suspended (Pelanggaran)</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-3.5 py-3">Pengguna &amp; Kontak</th>
              <th className="px-3.5 py-3">Daerah Asal &amp; Alamat</th>
              <th className="px-3.5 py-3">Kunci 1 Perangkat (Device Lock)</th>
              <th className="px-3.5 py-3">Status Akun</th>
              <th className="px-3.5 py-3 text-right">Tindakan Admin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-sm text-slate-400">
                  Tidak ada data pengguna yang cocok dengan filter pencarian.
                </td>
              </tr>
            ) : (
              filteredUsers.map((user) => {
                const isSuspended = user.status === 'suspended';
                return (
                  <tr
                    key={user.userId}
                    className={`transition hover:bg-slate-50/80 ${
                      isSuspended ? 'bg-rose-50/30' : ''
                    }`}
                  >
                    {/* Column 1: User Identity & WhatsApp */}
                    <td className="px-3.5 py-3.5 align-top">
                      <p className="font-bold text-slate-900">{user.fullName}</p>
                      <p className="text-slate-500">{user.email}</p>
                      <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <Phone className="h-3 w-3" />
                        <span>{user.whatsappNumber ?? 'Belum diisi'}</span>
                      </div>
                    </td>

                    {/* Column 2: Region & Address */}
                    <td className="px-3.5 py-3.5 align-top">
                      <div className="inline-flex items-center gap-1 font-bold text-teal-700">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          {user.city ?? '-'}, {user.province ?? '-'}
                        </span>
                      </div>
                      <p className="mt-1 max-w-xs text-slate-600">{user.address}</p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        Koordinat: {user.latitude.toFixed(4)}, {user.longitude.toFixed(4)}
                      </p>
                    </td>

                    {/* Column 3: 1-Account-1-Device Info */}
                    <td className="px-3.5 py-3.5 align-top">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <Smartphone className="h-3.5 w-3.5 text-slate-500" />
                        <span>
                          {user.deviceName ?? (user.platform ? user.platform.toUpperCase() : 'Belum Login HP')}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                        ID: {user.activeDeviceId ? `${user.activeDeviceId.slice(0, 18)}...` : '-'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Aktif: {formatDateTimeId(user.lastActiveAt)} • {user.workspaceCount} Workspace
                      </p>
                    </td>

                    {/* Column 4: Status Badge */}
                    <td className="px-3.5 py-3.5 align-top">
                      {isSuspended ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                            <Ban className="h-3 w-3" />
                            Nonaktif (Suspended)
                          </span>
                          {user.suspendedReason ? (
                            <p className="mt-1 max-w-[200px] text-[11px] font-medium text-rose-600">
                              Alasan: {user.suspendedReason}
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          <CheckCircle className="h-3 w-3" />
                          Aktif
                        </span>
                      )}
                    </td>

                    {/* Column 5: Actions */}
                    <td className="px-3.5 py-3.5 text-right align-top">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {user.activeDeviceId ? (
                          <button
                            type="button"
                            disabled={resettingUserId === user.userId}
                            onClick={async () => {
                              setResettingUserId(user.userId);
                              try {
                                await onResetDeviceLock(user);
                              } finally {
                                setResettingUserId(null);
                              }
                            }}
                            title="Buka kunci perangkat jika user ganti HP resmi"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reset HP</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => onOpenStatusModal(user)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white shadow-xs transition ${
                            isSuspended
                              ? 'bg-emerald-600 hover:bg-emerald-700'
                              : 'bg-rose-600 hover:bg-rose-700'
                          }`}
                        >
                          {isSuspended ? (
                            <>
                              <CheckCircle className="h-3 w-3" />
                              <span>Aktifkan</span>
                            </>
                          ) : (
                            <>
                              <Ban className="h-3 w-3" />
                              <span>Nonaktifkan</span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * Formats an ISO timestamp into a readable Indonesian date-time string.
 */
function formatDateTimeId(iso: string | null): string {
  if (!iso) return 'Belum tercatat';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

