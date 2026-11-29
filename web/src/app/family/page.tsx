'use client';

/**
 * @file page.tsx (/family)
 * @description Family Workspace management matching mobile (`family.tsx`):
 * - Daftar Workspace Anda (Personal & Family, click to switch)
 * - Buat Workspace Keluarga & Gabung dengan Kode Undangan
 * - Permintaan Bergabung (Terima / Tolak)
 * - Anggota Keluarga (Ubah Role, Aktif/Nonaktif, Keluarkan)
 * - Ubah Nama Keluarga & Keluar dari Keluarga
 */

import {
  Check,
  Copy,
  Edit3,
  KeyRound,
  LogOut,
  Plus,
  Share2,
  Shield,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { useGiganApp } from '../../contexts/GiganAppContext';
import type { JoinRequest, WorkspaceMember } from '../../entities/admin';
import { userAdminRepository } from '../../repositories/userAdminRepository';
import { errorMessage } from '../../utils/errors';

export default function FamilyPage(): React.JSX.Element {
  const { userId, workspaces, activeWorkspace, refreshAdminData, setActiveWorkspaceId } =
    useGiganApp();

  const [newFamilyName, setNewFamilyName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isFamily = activeWorkspace?.type === 'family';
  const canManage =
    activeWorkspace?.role === 'owner' || activeWorkspace?.role === 'admin';
  const isOwner = activeWorkspace?.role === 'owner';

  const loadFamilyData = useCallback(async () => {
    if (!activeWorkspace || activeWorkspace.type !== 'family') {
      setMembers([]);
      setRequests([]);
      return;
    }
    try {
      const [m, r] = await Promise.all([
        userAdminRepository.listWorkspaceMembers(activeWorkspace.id),
        canManage
          ? userAdminRepository.listPendingJoinRequests(activeWorkspace.id)
          : Promise.resolve([]),
      ]);
      setMembers(m);
      setRequests(r);
    } catch (err) {
      setMessage({ type: 'err', text: errorMessage(err) });
    }
  }, [activeWorkspace, canManage]);

  useEffect(() => {
    void loadFamilyData();
  }, [loadFamilyData]);

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFamilyName.trim()) return;
    setLoading(true);
    setMessage(null);
    try {
      const wsId = await userAdminRepository.createFamilyWorkspace(newFamilyName);
      setNewFamilyName('');
      await refreshAdminData();
      setActiveWorkspaceId(wsId);
      setMessage({ type: 'ok', text: 'Workspace keluarga berhasil dibuat!' });
    } catch (err) {
      setMessage({ type: 'err', text: errorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  const handleJoinFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await userAdminRepository.redeemInvitationCode(joinCode);
      setJoinCode('');
      await refreshAdminData();
      if (res.status === 'joined' || res.status === 'already_member') {
        setActiveWorkspaceId(res.workspaceId);
        setMessage({ type: 'ok', text: 'Berhasil bergabung ke workspace keluarga!' });
      } else {
        setMessage({
          type: 'ok',
          text: 'Permintaan bergabung terkirim. Menunggu persetujuan Owner.',
        });
      }
    } catch (err) {
      setMessage({ type: 'err', text: errorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateInvite = async () => {
    if (!activeWorkspace) return;
    setLoading(true);
    setMessage(null);
    try {
      const code = await userAdminRepository.createInvitationCode({
        workspaceId: activeWorkspace.id,
        maxUses: 5,
        validHours: 72,
        requiresApproval: true,
      });
      setInviteCode(code);
    } catch (err) {
      setMessage({ type: 'err', text: errorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!inviteCode) return;
    await navigator.clipboard.writeText(inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDecideRequest = async (reqId: string, approve: boolean) => {
    setLoading(true);
    setMessage(null);
    try {
      await userAdminRepository.decideJoinRequest(reqId, approve);
      await Promise.all([loadFamilyData(), refreshAdminData()]);
      setMessage({
        type: 'ok',
        text: approve
          ? 'Permintaan disetujui. Jangan lupa bagikan akses Editor Google Sheets ke anggota baru.'
          : 'Permintaan bergabung ditolak.',
      });
    } catch (err) {
      setMessage({ type: 'err', text: errorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  const handleCycleRole = async (m: WorkspaceMember) => {
    const nextRole =
      m.role === 'member' ? 'admin' : m.role === 'admin' ? 'viewer' : 'member';
    try {
      await userAdminRepository.setMemberRole(m.id, nextRole);
      await loadFamilyData();
    } catch (err) {
      setMessage({ type: 'err', text: errorMessage(err) });
    }
  };

  const handleToggleStatus = async (m: WorkspaceMember) => {
    const nextStatus = m.status === 'active' ? 'inactive' : 'active';
    try {
      await userAdminRepository.setMemberStatus(m.id, nextStatus);
      await loadFamilyData();
    } catch (err) {
      setMessage({ type: 'err', text: errorMessage(err) });
    }
  };

  const handleRemoveMember = async (m: WorkspaceMember) => {
    try {
      await userAdminRepository.setMemberStatus(m.id, 'removed');
      await Promise.all([loadFamilyData(), refreshAdminData()]);
      setMessage({ type: 'ok', text: `${m.fullName} telah dikeluarkan dari keluarga.` });
    } catch (err) {
      setMessage({ type: 'err', text: errorMessage(err) });
    }
  };

  const handleRenameFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !renameValue.trim()) return;
    try {
      await userAdminRepository.renameWorkspace(activeWorkspace.id, renameValue);
      setRenameOpen(false);
      await refreshAdminData();
      setMessage({ type: 'ok', text: 'Nama keluarga berhasil diperbarui.' });
    } catch (err) {
      setMessage({ type: 'err', text: errorMessage(err) });
    }
  };

  const handleLeaveFamily = async () => {
    if (!activeWorkspace) return;
    try {
      await userAdminRepository.leaveFamilyWorkspace(activeWorkspace.id);
      await refreshAdminData();
      setMessage({ type: 'ok', text: 'Anda telah keluar dari workspace keluarga.' });
    } catch (err) {
      setMessage({ type: 'err', text: errorMessage(err) });
    }
  };

  return (
    <AppShell
      title="Workspace & Keluarga"
      subtitle="Kelola daftar workspace, undangan, pengajuan bergabung, dan anggota keluarga"
    >
      {message && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-xs font-semibold ${
            message.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Daftar Workspace Anda (Personal & Keluarga) */}
      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-extrabold text-slate-900">
          Daftar Workspace Anda ({workspaces.length})
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Klik workspace untuk berpindah. Data personal dan keluarga terpisah sepenuhnya.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((ws) => {
            const isActive = ws.id === activeWorkspace?.id;
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => setActiveWorkspaceId(ws.id)}
                className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition ${
                  isActive
                    ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-600'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0 pr-2">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {ws.type === 'family' ? '👨‍👩‍👧 ' : '👤 '}
                    {ws.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {ws.type === 'family' ? 'Keluarga' : 'Personal'} · Role:{' '}
                    <span className="font-semibold uppercase">{ws.role}</span> · {ws.memberCount}{' '}
                    anggota
                  </p>
                </div>
                {isActive && (
                  <span className="shrink-0 rounded-full bg-teal-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    Aktif
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Create or Join Family Cards */}
      <div className="mb-6 grid grid-cols-1 gap-6 md:grid-cols-2">
        <form
          onSubmit={handleCreateFamily}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="mb-2 flex items-center gap-2">
            <Users className="h-4 w-4 text-teal-600" />
            <h2 className="text-sm font-extrabold text-slate-900">Buat Workspace Keluarga Baru</h2>
          </div>
          <p className="mb-3 text-xs text-slate-500">
            Cocok untuk mencatat keuangan rumah tangga bersama pasangan atau anggota keluarga.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newFamilyName}
              onChange={(e) => setNewFamilyName(e.target.value)}
              placeholder="Contoh: Keluarga Budi & Ani"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
              required
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> Buat
            </button>
          </div>
        </form>

        <form
          onSubmit={handleJoinFamily}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="mb-2 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-extrabold text-slate-900">Gabung dengan Kode Undangan</h2>
          </div>
          <p className="mb-3 text-xs text-slate-500">
            Masukkan kode undangan yang diberikan oleh Owner workspace keluarga.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Contoh: AB12CD34"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs uppercase outline-none focus:border-indigo-500"
              required
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" /> Gabung
            </button>
          </div>
        </form>
      </div>

      {/* Active Family Workspace Details */}
      {!isFamily ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-bold text-slate-700">
            Workspace aktif saat ini adalah Personal ({activeWorkspace?.name})
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Pilih salah satu workspace keluarga di bagian &quot;Daftar Workspace Anda&quot; di atas
            untuk mengelola undangan, pengajuan bergabung, dan anggota keluarga.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Family Header Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div>
              <p className="text-xs font-semibold text-slate-400">Keluarga Aktif</p>
              <h3 className="text-base font-extrabold text-slate-900">{activeWorkspace?.name}</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    setRenameValue(activeWorkspace?.name ?? '');
                    setRenameOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Ubah Nama
                </button>
              )}
              {!isOwner && (
                <button
                  type="button"
                  onClick={() => void handleLeaveFamily()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  <LogOut className="h-3.5 w-3.5" /> Keluar dari Keluarga
                </button>
              )}
            </div>
          </div>

          {renameOpen && (
            <form
              onSubmit={handleRenameFamily}
              className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                placeholder="Nama keluarga baru"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
                required
              />
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
              >
                Simpan Nama
              </button>
            </form>
          )}

          {/* Google Sheets Sharing Guide */}
          <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-teal-900">
            <div className="flex items-start gap-2.5">
              <Share2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <div>
                <p className="font-bold">Cara Berbagi Akses Data Keuangan Keluarga</p>
                <p className="mt-1 text-teal-800">
                  Owner cukup membuka Google Spreadsheet workspace ini dan klik tombol{' '}
                  <strong>Share / Bagikan</strong> ke email Google setiap anggota sebagai{' '}
                  <strong>Editor</strong> (agar bisa mencatat) atau <strong>Viewer</strong> (hanya
                  melihat).
                </p>
              </div>
            </div>
          </div>

          {/* Invite Code Generator */}
          {canManage && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Undang Anggota ke {activeWorkspace?.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Buat kode undangan sekali tampil (berlaku 72 jam, maks 5 orang).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateInvite}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
                >
                  <KeyRound className="h-4 w-4" /> Buat Kode Undangan
                </button>
              </div>

              {inviteCode && (
                <div className="mt-4 flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-3">
                  <div>
                    <p className="text-[11px] font-semibold text-teal-700">Kode Undangan Aktif:</p>
                    <p className="font-mono text-lg font-extrabold tracking-wider text-teal-900">
                      {inviteCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-teal-700 shadow-xs hover:bg-teal-100"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copied ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Pending Join Requests (Terima / Tolak) */}
          {canManage && (
            <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-extrabold text-slate-900">
                Pengajuan Bergabung ({requests.length})
              </h3>
              {requests.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Belum ada pengajuan bergabung yang menunggu persetujuan.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {requests.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-800">{r.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {r.email} {r.googleEmail ? `· Google: ${r.googleEmail}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void handleDecideRequest(r.id, true)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" /> Terima
                        </button>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void handleDecideRequest(r.id, false)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" /> Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Members List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Shield className="h-4 w-4 text-teal-600" /> Anggota Keluarga ({members.length})
            </h3>
            <div className="divide-y divide-slate-100">
              {members.map((m) => {
                const isSelf = m.userId === userId;
                const canEditMember = canManage && m.role !== 'owner' && !isSelf;
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {m.fullName} {isSelf ? '(Anda)' : ''}
                      </p>
                      <p className="text-xs text-slate-500">
                        {m.email} {m.googleEmail ? `· Google: ${m.googleEmail}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold uppercase text-slate-700">
                        {m.role}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          m.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {m.status === 'active' ? 'Aktif' : 'Nonaktif'}
                      </span>

                      {canEditMember && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleCycleRole(m)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                          >
                            Ubah Role
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(m)}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 hover:bg-amber-100"
                          >
                            {m.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveMember(m)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                          >
                            <UserMinus className="h-3 w-3" /> Keluarkan
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
