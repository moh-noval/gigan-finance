import type {
  AppVersionInfo,
  JoinRequest,
  MemberStatus,
  Profile,
  UserDevice,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from '../entities/admin';
import { supabase } from '../services/supabase/client';
import { AppError, fromSupabaseError } from '../utils/errors';
import { normalizeWhatsAppNumber } from '../utils/validation';

/**
 * ============================================================================
 * DATABASE ABSTRACTION LAYER (AdminBackendRepository)
 * ============================================================================
 * Arsitektur ini memisahkan seluruh logika UI & layanan aplikasi dari database
 * administratif yang digunakan.
 *
 * Saat ini menggunakan `SupabaseAdminBackendRepository` (aktif secara default).
 * Ketika di masa depan beralih ke **PostgreSQL + Express.js REST API**, cukup ubah
 * `EXPO_PUBLIC_BACKEND_DRIVER=express` dan `EXPO_PUBLIC_API_BASE_URL=https://api.giganfinance.com`
 * tanpa perlu mengubah komponen UI atau state management di aplikasi mobile.
 */

export interface CompleteRegistrationInput {
  fullName: string;
  address: string;
  whatsappNumber?: string | null;
  province?: string | null;
  city?: string | null;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  deviceId?: string | null;
}

export interface UniquenessCheckResult {
  ok: boolean;
  code: string | null;
  message: string | null;
}

export interface AdminBackendRepository {
  /** Memeriksa apakah Email, Nomor WhatsApp, dan Device ID belum dipakai akun lain. */
  checkRegistrationUniqueness(params: {
    email: string;
    whatsappNumber: string;
    deviceId: string;
  }): Promise<UniquenessCheckResult>;

  /** Menyelesaikan registrasi biodata dan membuat Personal Workspace secara otomatis. */
  completeRegistration(input: CompleteRegistrationInput): Promise<string>;

  /** Mengambil profil biodata pengguna yang sedang login. */
  fetchMyProfile(): Promise<Profile | null>;

  /** Memperbarui profil biodata pengguna. */
  updateMyProfile(patch: {
    fullName?: string;
    address?: string;
    whatsappNumber?: string | null;
    province?: string | null;
    city?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    googleEmail?: string | null;
  }): Promise<void>;

  /** Mendaftarkan dan memvalidasi kunci 1 Akun = 1 Perangkat serta memperbarui waktu aktif. */
  registerDeviceAndTouchActivity(params: {
    deviceId: string;
    deviceName: string;
    platform: 'android' | 'ios' | 'web';
    appVersion: string;
  }): Promise<void>;

  /** Mengambil daftar perangkat yang terhubung ke akun pengguna. */
  listMyDevices(): Promise<UserDevice[]>;

  /** Mengambil seluruh workspace (Personal & Keluarga) milik pengguna. */
  fetchMyWorkspaces(): Promise<Workspace[]>;

  /** Membuat workspace keluarga baru. */
  createFamilyWorkspace(name: string): Promise<string>;

  /** Mengubah nama workspace keluarga. */
  renameWorkspace(workspaceId: string, name: string): Promise<void>;

  /** Menyimpan metadata ID Google Spreadsheet untuk sebuah workspace. */
  saveWorkspaceDataSource(params: {
    workspaceId: string;
    spreadsheetId: string;
    driveFolderId?: string | null;
    ownerGoogleEmail?: string | null;
  }): Promise<void>;

  /** Memutuskan tautan Google Spreadsheet dari workspace. */
  disconnectWorkspaceDataSource(workspaceId: string): Promise<void>;

  /** Membuat kode undangan keluarga sekali tampil. */
  createInvitationCode(params: {
    workspaceId: string;
    maxUses?: number;
    validHours?: number;
    requiresApproval?: boolean;
  }): Promise<string>;

  /** Menukarkan kode undangan untuk bergabung ke workspace keluarga. */
  redeemInvitationCode(
    code: string,
  ): Promise<{ status: 'joined' | 'pending' | 'already_member'; workspaceId: string }>;

  /** Mengambil daftar anggota keluarga dalam suatu workspace. */
  listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]>;

  /** Mengambil daftar permintaan bergabung yang menunggu persetujuan Owner. */
  listPendingJoinRequests(workspaceId: string): Promise<JoinRequest[]>;

  /** Menyetujui atau menolak permintaan bergabung anggota keluarga. */
  decideJoinRequest(requestId: string, approve: boolean): Promise<void>;

  /** Mengubah status anggota keluarga (active / inactive / removed). */
  setMemberStatus(memberId: string, status: 'active' | 'inactive' | 'removed'): Promise<void>;

  /** Mengubah role anggota keluarga (admin / member / viewer). */
  setMemberRole(memberId: string, role: 'admin' | 'member' | 'viewer'): Promise<void>;

  /** Keluar dari workspace keluarga. */
  leaveFamilyWorkspace(workspaceId: string): Promise<void>;

  /** Mengambil informasi versi aplikasi terbaru untuk pengecekan update. */
  fetchActiveAppVersion(platform: 'android' | 'ios'): Promise<AppVersionInfo | null>;

  /** Menghapus akun pengguna secara permanen dari backend administratif. */
  deleteMyAccount(): Promise<void>;
}

/**
 * ============================================================================
 * 1. IMPLEMENTASI SUPABASE (Aktif Saat Ini)
 * ============================================================================
 */
export class SupabaseAdminBackendRepository implements AdminBackendRepository {
  async checkRegistrationUniqueness(params: {
    email: string;
    whatsappNumber: string;
    deviceId: string;
  }): Promise<UniquenessCheckResult> {
    const normWa = normalizeWhatsAppNumber(params.whatsappNumber);
    const { data, error } = await supabase.rpc('check_registration_uniqueness', {
      p_email: params.email.trim().toLowerCase(),
      p_whatsapp_number: normWa,
      p_device_id: params.deviceId,
    });

    if (error) {
      // Fallback if migration 0004 hasn't been executed yet on remote Supabase
      if (/function .* does not exist/i.test(error.message)) {
        return { ok: true, code: null, message: null };
      }
      throw fromSupabaseError(error);
    }

    const res = data as { ok: boolean; code: string | null; message: string | null } | null;
    return res ?? { ok: true, code: null, message: null };
  }

  async completeRegistration(input: CompleteRegistrationInput): Promise<string> {
    const normWa = input.whatsappNumber ? normalizeWhatsAppNumber(input.whatsappNumber) : null;
    const { data, error } = await supabase.rpc('complete_registration', {
      p_full_name: input.fullName.trim(),
      p_address: input.address.trim(),
      p_whatsapp_number: normWa,
      p_province: input.province?.trim() ?? null,
      p_city: input.city?.trim() ?? null,
      p_district: input.district?.trim() ?? null,
      p_latitude: input.latitude ?? null,
      p_longitude: input.longitude ?? null,
      p_device_id: input.deviceId ?? null,
    });

    if (error) {
      // Fallback to 2-argument RPC if migration 0004 hasn't been executed yet
      if (/function .*complete_registration.* does not exist/i.test(error.message)) {
        const fallback = await supabase.rpc('complete_registration', {
          p_full_name: input.fullName.trim(),
          p_address: input.address.trim(),
        });
        if (fallback.error) throw fromSupabaseError(fallback.error);
        return fallback.data as string;
      }
      throw fromSupabaseError(error);
    }
    return data as string;
  }

  async fetchMyProfile(): Promise<Profile | null> {
    const { data: userRes } = await supabase.auth.getUser();
    const uid = userRes.user?.id;
    if (!uid) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();
    if (error) throw fromSupabaseError(error);
    if (!data) return null;

    const row = data as Record<string, unknown>;
    return {
      id: String(row.id),
      fullName: String(row.full_name ?? ''),
      address: String(row.address ?? ''),
      whatsappNumber: row.whatsapp_number ? String(row.whatsapp_number) : null,
      province: row.province ? String(row.province) : null,
      city: row.city ? String(row.city) : null,
      district: row.district ? String(row.district) : null,
      latitude: typeof row.latitude === 'number' ? row.latitude : null,
      longitude: typeof row.longitude === 'number' ? row.longitude : null,
      activeDeviceId: row.active_device_id ? String(row.active_device_id) : null,
      email: row.email ? String(row.email) : null,
      googleEmail: row.google_email ? String(row.google_email) : null,
      status: String(row.status ?? 'active'),
      suspendedReason: row.suspended_reason ? String(row.suspended_reason) : null,
      createdAt: String(row.created_at ?? ''),
      lastActiveAt: String(row.last_active_at ?? ''),
    };
  }

  async updateMyProfile(patch: {
    fullName?: string;
    address?: string;
    whatsappNumber?: string | null;
    province?: string | null;
    city?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    googleEmail?: string | null;
  }): Promise<void> {
    const { data: userRes } = await supabase.auth.getUser();
    const uid = userRes.user?.id;
    if (!uid) throw new AppError('NOT_AUTHENTICATED', 'Silakan masuk terlebih dahulu.');

    const updateRow: Record<string, unknown> = {};
    if (patch.fullName !== undefined) updateRow.full_name = patch.fullName.trim();
    if (patch.address !== undefined) updateRow.address = patch.address.trim();
    if (patch.whatsappNumber !== undefined) {
      updateRow.whatsapp_number = patch.whatsappNumber
        ? normalizeWhatsAppNumber(patch.whatsappNumber)
        : null;
    }
    if (patch.province !== undefined) updateRow.province = patch.province?.trim() || null;
    if (patch.city !== undefined) updateRow.city = patch.city?.trim() || null;
    if (patch.latitude !== undefined) updateRow.latitude = patch.latitude;
    if (patch.longitude !== undefined) updateRow.longitude = patch.longitude;
    if (patch.googleEmail !== undefined) updateRow.google_email = patch.googleEmail;

    const { error } = await supabase.from('profiles').update(updateRow).eq('id', uid);
    if (error) throw fromSupabaseError(error);
  }

  async registerDeviceAndTouchActivity(params: {
    deviceId: string;
    deviceName: string;
    platform: 'android' | 'ios' | 'web';
    appVersion: string;
  }): Promise<void> {
    await supabase.rpc('touch_activity');
    const { error } = await supabase.rpc('register_device', {
      p_identifier: params.deviceId,
      p_name: params.deviceName,
      p_platform: params.platform,
      p_app_version: params.appVersion,
    });
    if (error) throw fromSupabaseError(error);
  }

  async listMyDevices(): Promise<UserDevice[]> {
    const { data, error } = await supabase
      .from('user_devices')
      .select('id, device_identifier, device_name, platform, app_version, last_active_at')
      .order('last_active_at', { ascending: false });
    if (error) throw fromSupabaseError(error);
    return (data ?? []).map((d) => ({
      id: d.id,
      deviceIdentifier: d.device_identifier,
      deviceName: d.device_name,
      platform: d.platform,
      appVersion: d.app_version,
      lastActiveAt: d.last_active_at,
    }));
  }

  async fetchMyWorkspaces(): Promise<Workspace[]> {
    const { data, error } = await supabase.rpc('get_my_workspaces');
    if (error) throw fromSupabaseError(error);
    const rows = (data ?? []) as {
      id: string;
      name: string;
      type: 'personal' | 'family';
      owner_id: string;
      role: WorkspaceRole;
      spreadsheet_id: string | null;
      drive_folder_id: string | null;
      owner_google_email: string | null;
      member_count: number;
    }[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      ownerId: r.owner_id,
      role: r.role,
      spreadsheetId: r.spreadsheet_id,
      driveFolderId: r.drive_folder_id,
      ownerGoogleEmail: r.owner_google_email,
      memberCount: Number(r.member_count ?? 1),
    }));
  }

  async createFamilyWorkspace(name: string): Promise<string> {
    const { data, error } = await supabase.rpc('create_family_workspace', { p_name: name });
    if (error) throw fromSupabaseError(error);
    return data as string;
  }

  async renameWorkspace(workspaceId: string, name: string): Promise<void> {
    const { error } = await supabase
      .from('workspaces')
      .update({ name: name.trim() })
      .eq('id', workspaceId);
    if (error) throw fromSupabaseError(error);
  }

  async saveWorkspaceDataSource(params: {
    workspaceId: string;
    spreadsheetId: string;
    driveFolderId?: string | null;
    ownerGoogleEmail?: string | null;
  }): Promise<void> {
    const { data: userRes } = await supabase.auth.getUser();
    const { error } = await supabase.from('workspace_data_sources').upsert({
      workspace_id: params.workspaceId,
      provider: 'google_sheets',
      spreadsheet_id: params.spreadsheetId,
      drive_folder_id: params.driveFolderId ?? null,
      owner_google_email: params.ownerGoogleEmail ?? null,
      connected_by: userRes.user?.id ?? null,
    });
    if (error) throw fromSupabaseError(error);
  }

  async disconnectWorkspaceDataSource(workspaceId: string): Promise<void> {
    const { error } = await supabase
      .from('workspace_data_sources')
      .delete()
      .eq('workspace_id', workspaceId);
    if (error) throw fromSupabaseError(error);
  }

  async createInvitationCode(params: {
    workspaceId: string;
    maxUses?: number;
    validHours?: number;
    requiresApproval?: boolean;
  }): Promise<string> {
    const { data, error } = await supabase.rpc('create_invitation', {
      p_workspace: params.workspaceId,
      p_max_uses: params.maxUses ?? 5,
      p_valid_hours: params.validHours ?? 72,
      p_requires_approval: params.requiresApproval ?? true,
    });
    if (error) throw fromSupabaseError(error);
    return data as string;
  }

  async redeemInvitationCode(
    code: string,
  ): Promise<{ status: 'joined' | 'pending' | 'already_member'; workspaceId: string }> {
    const { data, error } = await supabase.rpc('redeem_invitation', { p_code: code });
    if (error) throw fromSupabaseError(error);
    const res = data as { status: 'joined' | 'pending' | 'already_member'; workspace_id: string };
    return { status: res.status, workspaceId: res.workspace_id };
  }

  async listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    const { data, error } = await supabase.rpc('get_workspace_members', { p_workspace: workspaceId });
    if (error) throw fromSupabaseError(error);
    const rows = (data ?? []) as {
      id: string;
      user_id: string;
      full_name: string;
      email: string | null;
      google_email: string | null;
      role: WorkspaceRole;
      status: MemberStatus;
      joined_at: string;
    }[];
    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      fullName: r.full_name,
      email: r.email,
      googleEmail: r.google_email,
      role: r.role,
      status: r.status,
      joinedAt: r.joined_at,
    }));
  }

  async listPendingJoinRequests(workspaceId: string): Promise<JoinRequest[]> {
    const { data, error } = await supabase.rpc('get_pending_requests', { p_workspace: workspaceId });
    if (error) throw fromSupabaseError(error);
    const rows = (data ?? []) as {
      id: string;
      user_id: string;
      full_name: string;
      email: string | null;
      google_email: string | null;
      created_at: string;
    }[];
    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      fullName: r.full_name,
      email: r.email,
      googleEmail: r.google_email,
      createdAt: r.created_at,
    }));
  }

  async decideJoinRequest(requestId: string, approve: boolean): Promise<void> {
    const { error } = await supabase.rpc('decide_join_request', {
      p_request: requestId,
      p_approve: approve,
    });
    if (error) throw fromSupabaseError(error);
  }

  async setMemberStatus(
    memberId: string,
    status: 'active' | 'inactive' | 'removed',
  ): Promise<void> {
    const { error } = await supabase.rpc('set_member_status', {
      p_member: memberId,
      p_status: status,
    });
    if (error) throw fromSupabaseError(error);
  }

  async setMemberRole(
    memberId: string,
    role: 'admin' | 'member' | 'viewer',
  ): Promise<void> {
    const { error } = await supabase.rpc('set_member_role', {
      p_member: memberId,
      p_role: role,
    });
    if (error) throw fromSupabaseError(error);
  }

  async leaveFamilyWorkspace(workspaceId: string): Promise<void> {
    const { error } = await supabase.rpc('leave_workspace', { p_workspace: workspaceId });
    if (error) throw fromSupabaseError(error);
  }

  async fetchActiveAppVersion(platform: 'android' | 'ios'): Promise<AppVersionInfo | null> {
    const { data: settingRow } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', 'update_notifications_enabled')
      .maybeSingle();

    if (settingRow && settingRow.setting_value === false) return null;

    const { data, error } = await supabase
      .from('app_versions')
      .select('platform, latest_version, minimum_supported_version, release_notes, update_url, update_type')
      .eq('platform', platform)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !data) return null;
    return {
      platform: data.platform,
      latestVersion: data.latest_version,
      minimumSupportedVersion: data.minimum_supported_version,
      releaseNotes: data.release_notes,
      updateUrl: data.update_url,
      updateType: data.update_type,
    };
  }

  async deleteMyAccount(): Promise<void> {
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) throw fromSupabaseError(error);
    await supabase.auth.signOut();
  }
}

/**
 * ============================================================================
 * 2. IMPLEMENTASI EXPRESS.JS + POSTGRESQL (Siap Pakai untuk Migrasi Mendatang)
 * ============================================================================
 * Menembak endpoint REST API standar (`/api/v1/...`) ketika variabel environment
 * `EXPO_PUBLIC_BACKEND_DRIVER=express` diaktifkan.
 */
export class ExpressPostgresAdminBackendRepository implements AdminBackendRepository {
  private readonly baseUrl: string;
  private authToken: string | null = null;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  setAuthToken(token: string | null): void {
    this.authToken = token;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };
    if (this.authToken) {
      headers.Authorization = `Bearer ${this.authToken}`;
    }
    const res = await fetch(`${this.baseUrl}${path}`, { ...options, headers });
    const json = (await res.json().catch(() => ({}))) as { message?: string; data?: T };
    if (!res.ok) {
      throw new AppError('SERVER', json.message ?? `HTTP Error ${res.status}`);
    }
    return (json.data ?? (json as unknown)) as T;
  }

  async checkRegistrationUniqueness(params: {
    email: string;
    whatsappNumber: string;
    deviceId: string;
  }): Promise<UniquenessCheckResult> {
    return this.request<UniquenessCheckResult>('/api/v1/auth/check-uniqueness', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  async completeRegistration(input: CompleteRegistrationInput): Promise<string> {
    const res = await this.request<{ workspaceId: string }>('/api/v1/auth/complete-registration', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.workspaceId;
  }

  async fetchMyProfile(): Promise<Profile | null> {
    return this.request<Profile | null>('/api/v1/profile/me');
  }

  async updateMyProfile(patch: Record<string, unknown>): Promise<void> {
    await this.request('/api/v1/profile/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async registerDeviceAndTouchActivity(params: {
    deviceId: string;
    deviceName: string;
    platform: 'android' | 'ios' | 'web';
    appVersion: string;
  }): Promise<void> {
    await this.request('/api/v1/devices/register', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  async listMyDevices(): Promise<UserDevice[]> {
    return this.request<UserDevice[]>('/api/v1/devices');
  }

  async fetchMyWorkspaces(): Promise<Workspace[]> {
    return this.request<Workspace[]>('/api/v1/workspaces');
  }

  async createFamilyWorkspace(name: string): Promise<string> {
    const res = await this.request<{ id: string }>('/api/v1/workspaces/family', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
    return res.id;
  }

  async renameWorkspace(workspaceId: string, name: string): Promise<void> {
    await this.request(`/api/v1/workspaces/${workspaceId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  }

  async saveWorkspaceDataSource(params: {
    workspaceId: string;
    spreadsheetId: string;
    driveFolderId?: string | null;
    ownerGoogleEmail?: string | null;
  }): Promise<void> {
    await this.request(`/api/v1/workspaces/${params.workspaceId}/data-source`, {
      method: 'PUT',
      body: JSON.stringify(params),
    });
  }

  async disconnectWorkspaceDataSource(workspaceId: string): Promise<void> {
    await this.request(`/api/v1/workspaces/${workspaceId}/data-source`, {
      method: 'DELETE',
    });
  }

  async createInvitationCode(params: {
    workspaceId: string;
    maxUses?: number;
    validHours?: number;
    requiresApproval?: boolean;
  }): Promise<string> {
    const res = await this.request<{ code: string }>(
      `/api/v1/workspaces/${params.workspaceId}/invitations`,
      {
        method: 'POST',
        body: JSON.stringify(params),
      },
    );
    return res.code;
  }

  async redeemInvitationCode(
    code: string,
  ): Promise<{ status: 'joined' | 'pending' | 'already_member'; workspaceId: string }> {
    return this.request('/api/v1/invitations/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  }

  async listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    return this.request<WorkspaceMember[]>(`/api/v1/workspaces/${workspaceId}/members`);
  }

  async listPendingJoinRequests(workspaceId: string): Promise<JoinRequest[]> {
    return this.request<JoinRequest[]>(`/api/v1/workspaces/${workspaceId}/join-requests`);
  }

  async decideJoinRequest(requestId: string, approve: boolean): Promise<void> {
    await this.request(`/api/v1/join-requests/${requestId}/decide`, {
      method: 'POST',
      body: JSON.stringify({ approve }),
    });
  }

  async setMemberStatus(
    memberId: string,
    status: 'active' | 'inactive' | 'removed',
  ): Promise<void> {
    await this.request(`/api/v1/members/${memberId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  async setMemberRole(
    memberId: string,
    role: 'admin' | 'member' | 'viewer',
  ): Promise<void> {
    await this.request(`/api/v1/members/${memberId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
  }

  async leaveFamilyWorkspace(workspaceId: string): Promise<void> {
    await this.request(`/api/v1/workspaces/${workspaceId}/leave`, { method: 'POST' });
  }

  async fetchActiveAppVersion(platform: 'android' | 'ios'): Promise<AppVersionInfo | null> {
    return this.request<AppVersionInfo | null>(`/api/v1/app-versions/${platform}`);
  }

  async deleteMyAccount(): Promise<void> {
    await this.request('/api/v1/profile/me', { method: 'DELETE' });
  }
}

/**
 * Factory singleton yang memilih driver database berdasarkan `EXPO_PUBLIC_BACKEND_DRIVER`.
 * Default: `'supabase'`.
 */
const backendDriver = process.env.EXPO_PUBLIC_BACKEND_DRIVER ?? 'supabase';
const expressApiUrl = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:4000';

export const adminBackendRepository: AdminBackendRepository =
  backendDriver === 'express'
    ? new ExpressPostgresAdminBackendRepository(expressApiUrl)
    : new SupabaseAdminBackendRepository();

