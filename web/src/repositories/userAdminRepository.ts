/**
 * @file userAdminRepository.ts
 * @description Administrative backend repository for the Gigan Finance Web Application.
 * Handles Supabase Auth, Profiles, Workspaces, Family Invitations, Members, and Devices.
 * PRIVACY GUARANTEE: Zero financial data (amounts, transactions, goals, savings) is ever sent here.
 */

import type {
  JoinRequest,
  MemberStatus,
  Profile,
  UserDevice,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from '../entities/admin';
import { supabase } from '../services/supabaseClient';
import { AppError, fromSupabaseError } from '../utils/errors';

const DEVICE_ID_KEY = 'gigan_web_device_id';

export function getOrCreateWebDeviceId(): string {
  if (typeof window === 'undefined') return 'web-ssr';
  let id = window.localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.startsWith('08')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export interface CompleteRegistrationInput {
  fullName: string;
  address: string;
  whatsappNumber?: string | null;
  province?: string | null;
  city?: string | null;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface UniquenessCheckResult {
  ok: boolean;
  code: string | null;
  message: string | null;
}

interface WorkspaceMemberRow {
  workspace_id: string;
  role: WorkspaceRole;
  workspaces: {
    id: string;
    name: string;
    type: 'personal' | 'family';
    owner_id: string;
    spreadsheet_id: string | null;
    drive_folder_id: string | null;
    owner_google_email: string | null;
  } | null;
}

export const userAdminRepository = {
  async checkRegistrationUniqueness(params: {
    email: string;
    whatsappNumber: string;
  }): Promise<UniquenessCheckResult> {
    const normWa = normalizeWhatsAppNumber(params.whatsappNumber);
    const deviceId = getOrCreateWebDeviceId();
    const { data, error } = await supabase.rpc('check_registration_uniqueness', {
      p_email: params.email.trim().toLowerCase(),
      p_whatsapp_number: normWa,
      p_device_id: deviceId,
    });
    if (error) {
      if (error.message?.includes('Could not find the function')) {
        return { ok: true, code: null, message: null };
      }
      throw fromSupabaseError(error);
    }
    const row = Array.isArray(data) ? data[0] : data;
    return {
      ok: Boolean(row?.ok ?? true),
      code: row?.code ?? null,
      message: row?.message ?? null,
    };
  },

  async completeRegistration(input: CompleteRegistrationInput): Promise<string> {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) throw new AppError('NOT_AUTHENTICATED', 'Sesi login tidak ditemukan.');

    const normWa = input.whatsappNumber ? normalizeWhatsAppNumber(input.whatsappNumber) : null;
    const deviceId = getOrCreateWebDeviceId();

    const { data: wsId, error } = await supabase.rpc('complete_registration', {
      p_full_name: input.fullName.trim(),
      p_address: input.address.trim(),
      p_whatsapp_number: normWa,
      p_province: input.province?.trim() ?? null,
      p_city: input.city?.trim() ?? null,
      p_district: input.district?.trim() ?? null,
      p_latitude: input.latitude ?? null,
      p_longitude: input.longitude ?? null,
      p_device_id: deviceId,
    });

    if (error) {
      if (/function .*complete_registration.* does not exist/i.test(error.message)) {
        const fallback = await supabase.rpc('complete_registration', {
          p_full_name: input.fullName.trim(),
          p_address: input.address.trim(),
        });
        if (fallback.error) throw fromSupabaseError(fallback.error);
        return String(fallback.data);
      }
      throw fromSupabaseError(error);
    }
    return String(wsId);
  },

  async fetchMyProfile(): Promise<Profile | null> {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select(
        'id, full_name, address, whatsapp_number, province, city, district, latitude, longitude, active_device_id, email, google_email, status, suspended_reason, created_at, last_active_at',
      )
      .eq('id', authData.user.id)
      .maybeSingle();

    if (error) throw fromSupabaseError(error);
    if (!data) return null;

    return {
      id: data.id,
      fullName: data.full_name,
      address: data.address,
      whatsappNumber: data.whatsapp_number ?? null,
      province: data.province ?? null,
      city: data.city ?? null,
      district: data.district ?? null,
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      activeDeviceId: data.active_device_id ?? null,
      email: data.email,
      googleEmail: data.google_email,
      status: data.status,
      suspendedReason: data.suspended_reason ?? null,
      createdAt: data.created_at,
      lastActiveAt: data.last_active_at,
    };
  },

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
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) throw new AppError('NOT_AUTHENTICATED', 'Sesi berakhir.');

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.fullName !== undefined) updates.full_name = patch.fullName.trim();
    if (patch.address !== undefined) updates.address = patch.address.trim();
    if (patch.whatsappNumber !== undefined) {
      updates.whatsapp_number = patch.whatsappNumber ? normalizeWhatsAppNumber(patch.whatsappNumber) : null;
    }
    if (patch.province !== undefined) updates.province = patch.province?.trim() || null;
    if (patch.city !== undefined) updates.city = patch.city?.trim() || null;
    if (patch.latitude !== undefined) updates.latitude = patch.latitude;
    if (patch.longitude !== undefined) updates.longitude = patch.longitude;
    if (patch.googleEmail !== undefined) updates.google_email = patch.googleEmail;

    const { error } = await supabase.from('profiles').update(updates).eq('id', authData.user.id);
    if (error) throw fromSupabaseError(error);
  },

  async registerWebActivity(): Promise<void> {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) return;
    await supabase
      .from('profiles')
      .update({ last_active_at: new Date().toISOString() })
      .eq('id', authData.user.id);
  },

  async listMyDevices(): Promise<UserDevice[]> {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) return [];
    const { data, error } = await supabase
      .from('user_devices')
      .select('id, device_identifier, device_name, platform, app_version, last_active_at')
      .eq('user_id', authData.user.id)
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
  },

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
  },

  async createFamilyWorkspace(name: string): Promise<string> {
    const { data, error } = await supabase.rpc('create_family_workspace', { p_name: name.trim() });
    if (error) throw fromSupabaseError(error);
    return String(data);
  },

  async renameWorkspace(workspaceId: string, name: string): Promise<void> {
    const { error } = await supabase
      .from('workspaces')
      .update({ name: name.trim(), updated_at: new Date().toISOString() })
      .eq('id', workspaceId);
    if (error) throw fromSupabaseError(error);
  },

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
      spreadsheet_id: params.spreadsheetId.trim(),
      drive_folder_id: params.driveFolderId ?? null,
      owner_google_email: params.ownerGoogleEmail ?? null,
      connected_by: userRes.user?.id ?? null,
    });
    if (error) throw fromSupabaseError(error);
  },

  async disconnectWorkspaceDataSource(workspaceId: string): Promise<void> {
    const { error } = await supabase
      .from('workspace_data_sources')
      .delete()
      .eq('workspace_id', workspaceId);
    if (error) throw fromSupabaseError(error);
  },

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
    return String(data);
  },

  async redeemInvitationCode(
    code: string,
  ): Promise<{ status: 'joined' | 'pending' | 'already_member'; workspaceId: string }> {
    const { data, error } = await supabase.rpc('redeem_invitation', { p_code: code.trim() });
    if (error) throw fromSupabaseError(error);
    const res = data as { status: 'joined' | 'pending' | 'already_member'; workspace_id: string };
    return { status: res.status, workspaceId: res.workspace_id };
  },

  async listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    const { data, error } = await supabase
      .from('workspace_members')
      .select('id, user_id, role, status, joined_at, profiles!inner(full_name, email, google_email)')
      .eq('workspace_id', workspaceId)
      .neq('status', 'removed')
      .order('joined_at', { ascending: true });

    if (error) throw fromSupabaseError(error);

    interface MemberRow {
      id: string;
      user_id: string;
      role: WorkspaceRole;
      status: MemberStatus;
      joined_at: string;
      profiles: { full_name: string; email: string | null; google_email: string | null };
    }
    return ((data ?? []) as unknown as MemberRow[]).map((m) => ({
      id: m.id,
      userId: m.user_id,
      fullName: m.profiles.full_name,
      email: m.profiles.email,
      googleEmail: m.profiles.google_email,
      role: m.role,
      status: m.status,
      joinedAt: m.joined_at,
    }));
  },

  async listPendingJoinRequests(workspaceId: string): Promise<JoinRequest[]> {
    const { data, error } = await supabase
      .from('family_join_requests')
      .select('id, user_id, created_at, profiles!inner(full_name, email, google_email)')
      .eq('workspace_id', workspaceId)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });

    if (error) throw fromSupabaseError(error);

    interface RequestRow {
      id: string;
      user_id: string;
      created_at: string;
      profiles: { full_name: string; email: string | null; google_email: string | null };
    }
    return ((data ?? []) as unknown as RequestRow[]).map((r) => ({
      id: r.id,
      userId: r.user_id,
      fullName: r.profiles.full_name,
      email: r.profiles.email,
      googleEmail: r.profiles.google_email,
      createdAt: r.created_at,
    }));
  },

  async decideJoinRequest(requestId: string, approve: boolean): Promise<void> {
    const { error } = await supabase.rpc('decide_join_request', {
      p_request_id: requestId,
      p_approve: approve,
    });
    if (error) throw fromSupabaseError(error);
  },

  async setMemberStatus(memberId: string, status: 'active' | 'inactive' | 'removed'): Promise<void> {
    const { error } = await supabase.rpc('set_member_status', {
      p_member_id: memberId,
      p_status: status,
    });
    if (error) throw fromSupabaseError(error);
  },

  async setMemberRole(memberId: string, role: 'admin' | 'member' | 'viewer'): Promise<void> {
    const { error } = await supabase.rpc('set_member_role', {
      p_member_id: memberId,
      p_role: role,
    });
    if (error) throw fromSupabaseError(error);
  },

  async leaveFamilyWorkspace(workspaceId: string): Promise<void> {
    const { error } = await supabase.rpc('leave_family_workspace', { p_workspace_id: workspaceId });
    if (error) throw fromSupabaseError(error);
  },
};
