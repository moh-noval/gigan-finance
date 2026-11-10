/**
 * @file developerAdminRepository.ts
 * @description Database Abstraction Layer (Repository Pattern) for the Gigan Finance
 * Developer / Main Admin Web Dashboard.
 *
 * Why this layer exists:
 * - Currently, Gigan Finance uses **Supabase** (`SupabaseDeveloperAdminRepository`).
 * - In the future, the administrative backend can be migrated to **PostgreSQL + Express.js**
 *   (`ExpressPostgresDeveloperAdminRepository`) simply by changing
 *   `NEXT_PUBLIC_BACKEND_DRIVER=express` and `NEXT_PUBLIC_API_BASE_URL` in `.env.local`
 *   without changing any UI component or page!
 */

import { resolveUserCoordinates } from '../constants/indonesianRegions';
import type {
  AdminDashboardStats,
  AdminUserRecord,
  RegionCluster,
  UserAccountStatus,
} from '../entities/adminUser';
import { getActiveBackendDriver, supabase } from '../services/supabaseClient';

/**
 * Contract that every administrative backend driver (Supabase or Express.js + PostgreSQL)
 * must implement for the Developer Dashboard.
 */
export interface DeveloperAdminRepository {
  /** Returns the name of the active driver ('supabase' | 'express'). */
  readonly driverName: 'supabase' | 'express';

  /** Lists all registered users along with their region, device binding, and account status. */
  listUsers(): Promise<AdminUserRecord[]>;

  /** Suspends (`suspended`) or reactivates (`active`) a user account with an optional violation reason. */
  setUserStatus(params: {
    userId: string;
    status: 'active' | 'suspended';
    reason?: string | null;
  }): Promise<void>;

  /** Releases the 1-Account-1-Device lock for a user if they legitimately changed phones. */
  resetUserDeviceLock(userId: string): Promise<void>;
}

interface RawUserRow {
  user_id?: string;
  id?: string;
  email?: string | null;
  full_name?: string | null;
  whatsapp_number?: string | null;
  province?: string | null;
  city?: string | null;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  google_email?: string | null;
  active_device_id?: string | null;
  device_name?: string | null;
  platform?: string | null;
  app_version?: string | null;
  status?: UserAccountStatus | null;
  suspended_reason?: string | null;
  suspended_at?: string | null;
  workspace_count?: number | string | null;
  created_at?: string | null;
  last_active_at?: string | null;
}

/**
 * Maps a raw database/API row into a strongly-typed `AdminUserRecord` with resolved coordinates.
 */
function mapRowToAdminUser(row: RawUserRow): AdminUserRecord {
  const coords = resolveUserCoordinates({
    latitude: row.latitude,
    longitude: row.longitude,
    province: row.province,
    city: row.city,
    address: row.address,
  });

  return {
    userId: String(row.user_id ?? row.id ?? ''),
    email: row.email ?? '-',
    fullName: row.full_name ?? 'Tanpa Nama',
    whatsappNumber: row.whatsapp_number ?? null,
    province: row.province || coords.resolvedProvince,
    city: row.city || coords.resolvedCity,
    district: row.district ?? null,
    latitude: coords.latitude,
    longitude: coords.longitude,
    address: row.address ?? '-',
    googleEmail: row.google_email ?? null,
    activeDeviceId: row.active_device_id ?? null,
    deviceName: row.device_name ?? null,
    platform: row.platform ?? null,
    appVersion: row.app_version ?? null,
    status: (row.status as UserAccountStatus) ?? 'active',
    suspendedReason: row.suspended_reason ?? null,
    suspendedAt: row.suspended_at ?? null,
    workspaceCount: Number(row.workspace_count ?? 1),
    createdAt: row.created_at ?? new Date().toISOString(),
    lastActiveAt: row.last_active_at ?? null,
  };
}

// ============================================================================
// 1. SUPABASE IMPLEMENTATION (Currently Active)
// ============================================================================

export class SupabaseDeveloperAdminRepository implements DeveloperAdminRepository {
  public readonly driverName = 'supabase' as const;

  /**
   * Fetches all users via `admin_list_users` RPC, with automatic fallback to
   * direct `profiles` + `user_devices` query if migration 0004 has not been applied yet.
   */
  async listUsers(): Promise<AdminUserRecord[]> {
    const { data: rpcData, error: rpcErr } = await supabase.rpc('admin_list_users');
    if (!rpcErr && Array.isArray(rpcData)) {
      return (rpcData as RawUserRow[]).map(mapRowToAdminUser);
    }

    // Fallback query directly against profiles + user_devices
    const [{ data: profiles, error: profErr }, { data: devices }] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('user_devices').select('*').order('last_active_at', { ascending: false }),
    ]);

    if (profErr) {
      throw new Error(profErr.message);
    }

    const latestDeviceByUser = new Map<
      string,
      { device_id?: string; device_name?: string; platform?: string; app_version?: string; last_active_at?: string }
    >();
    if (Array.isArray(devices)) {
      for (const d of devices as {
        user_id: string;
        device_id?: string;
        device_name?: string;
        platform?: string;
        app_version?: string;
        last_active_at?: string;
      }[]) {
        if (!latestDeviceByUser.has(d.user_id)) {
          latestDeviceByUser.set(d.user_id, d);
        }
      }
    }

    return ((profiles ?? []) as RawUserRow[]).map((p) => {
      const uid = String(p.id ?? p.user_id ?? '');
      const dev = latestDeviceByUser.get(uid);
      return mapRowToAdminUser({
        ...p,
        user_id: uid,
        email: p.email ?? p.google_email ?? '-',
        active_device_id: p.active_device_id ?? dev?.device_id ?? null,
        device_name: dev?.device_name ?? null,
        platform: dev?.platform ?? null,
        app_version: dev?.app_version ?? null,
        last_active_at: dev?.last_active_at ?? p.last_active_at ?? null,
      });
    });
  }

  /**
   * Suspends or reactivates a user account in Supabase.
   */
  async setUserStatus(params: {
    userId: string;
    status: 'active' | 'suspended';
    reason?: string | null;
  }): Promise<void> {
    const { error: rpcErr } = await supabase.rpc('admin_set_user_status', {
      p_user_id: params.userId,
      p_status: params.status,
      p_reason: params.reason ?? null,
    });

    if (!rpcErr) return;

    // Fallback direct update on profiles table
    const { error: updateErr } = await supabase
      .from('profiles')
      .update({
        status: params.status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.userId);

    if (updateErr) {
      throw new Error(updateErr.message);
    }
  }

  /**
   * Resets a user's single-device lock so they can sign in on a new phone.
   */
  async resetUserDeviceLock(userId: string): Promise<void> {
    const { error: rpcErr } = await supabase.rpc('admin_reset_user_device', {
      p_user_id: userId,
    });
    if (!rpcErr) return;

    const { error: delErr } = await supabase
      .from('user_devices')
      .delete()
      .eq('user_id', userId);
    if (delErr) {
      throw new Error(delErr.message);
    }
  }
}

// ============================================================================
// 2. EXPRESS.JS + POSTGRESQL IMPLEMENTATION (Prepared for Future Migration)
// ============================================================================

export class ExpressPostgresDeveloperAdminRepository implements DeveloperAdminRepository {
  public readonly driverName = 'express' as const;

  private readonly baseUrl = (
    process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1'
  ).replace(/\/+$/, '');

  /**
   * Helper for authenticated REST calls to the future Express.js + PostgreSQL server.
   */
  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const token =
      typeof window !== 'undefined' ? window.localStorage.getItem('gigan_admin_jwt') : null;
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        (body as { message?: string; error?: string })?.message ??
          (body as { error?: string })?.error ??
          `HTTP ${response.status}`,
      );
    }
    return body as T;
  }

  /**
   * Fetches all users from `GET /api/v1/admin/users` on the Express.js backend.
   */
  async listUsers(): Promise<AdminUserRecord[]> {
    const rows = await this.request<RawUserRow[]>('/admin/users');
    return rows.map(mapRowToAdminUser);
  }

  /**
   * Updates user status (`active` / `suspended`) via `PATCH /api/v1/admin/users/:id/status`.
   */
  async setUserStatus(params: {
    userId: string;
    status: 'active' | 'suspended';
    reason?: string | null;
  }): Promise<void> {
    await this.request(`/admin/users/${params.userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: params.status,
        reason: params.reason ?? null,
      }),
    });
  }

  /**
   * Resets a user's single-device lock via `POST /api/v1/admin/users/:id/reset-device`.
   */
  async resetUserDeviceLock(userId: string): Promise<void> {
    await this.request(`/admin/users/${userId}/reset-device`, {
      method: 'POST',
    });
  }
}

/**
 * Active repository singleton selected automatically by `NEXT_PUBLIC_BACKEND_DRIVER`.
 */
export const developerAdminRepository: DeveloperAdminRepository =
  getActiveBackendDriver() === 'express'
    ? new ExpressPostgresDeveloperAdminRepository()
    : new SupabaseDeveloperAdminRepository();

/**
 * Pure helper function that aggregates a list of `AdminUserRecord`s into
 * regional clusters (`RegionCluster[]`) for the Map and Regional Breakdown panel.
 */
export function buildRegionClusters(users: readonly AdminUserRecord[]): RegionCluster[] {
  const map = new Map<string, RegionCluster>();

  for (const u of users) {
    const province = u.province || 'DKI Jakarta';
    const city = u.city || 'Jakarta Pusat';
    const key = `${province}__${city}`;
    const existing = map.get(key);

    if (!existing) {
      map.set(key, {
        key,
        province,
        city,
        latitude: u.latitude,
        longitude: u.longitude,
        totalUsers: 1,
        activeUsers: u.status === 'active' ? 1 : 0,
        suspendedUsers: u.status === 'suspended' ? 1 : 0,
        users: [u],
      });
    } else {
      existing.totalUsers += 1;
      if (u.status === 'active') existing.activeUsers += 1;
      if (u.status === 'suspended') existing.suspendedUsers += 1;
      existing.users.push(u);
    }
  }

  return Array.from(map.values()).sort((a, b) => b.totalUsers - a.totalUsers);
}

/**
 * Pure helper function that computes `AdminDashboardStats` from a user list.
 */
export function computeDashboardStats(users: readonly AdminUserRecord[]): AdminDashboardStats {
  const provinces = new Set<string>();
  const cities = new Set<string>();
  let activeUsers = 0;
  let suspendedUsers = 0;
  let deviceBoundUsers = 0;

  for (const u of users) {
    if (u.province) provinces.add(u.province);
    if (u.city) cities.add(u.city);
    if (u.status === 'active') activeUsers += 1;
    if (u.status === 'suspended') suspendedUsers += 1;
    if (u.activeDeviceId || u.deviceName) deviceBoundUsers += 1;
  }

  return {
    totalUsers: users.length,
    activeUsers,
    suspendedUsers,
    uniqueProvinces: provinces.size,
    uniqueCities: cities.size,
    deviceBoundUsers,
  };
}

