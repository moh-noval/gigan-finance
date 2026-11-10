/**
 * @file adminUser.ts
 * @description Domain entities and Data Transfer Objects (DTOs) for the Gigan Finance
 * Developer / Main Admin Web Dashboard.
 * Note: Financial records (transactions, categories, goals) never enter this layer;
 * they remain strictly in the user's device SQLite & Google Spreadsheet.
 */

export type UserAccountStatus = 'active' | 'suspended' | 'deleted';

/**
 * Represents a registered Gigan Finance user monitored by the main developer/admin.
 */
export interface AdminUserRecord {
  userId: string;
  email: string;
  fullName: string;
  whatsappNumber: string | null;
  province: string | null;
  city: string | null;
  district: string | null;
  latitude: number;
  longitude: number;
  address: string;
  googleEmail: string | null;
  activeDeviceId: string | null;
  deviceName: string | null;
  platform: string | null;
  appVersion: string | null;
  status: UserAccountStatus;
  suspendedReason: string | null;
  suspendedAt: string | null;
  workspaceCount: number;
  createdAt: string;
  lastActiveAt: string | null;
}

/**
 * Aggregated regional cluster for rendering markers and heat circles on the interactive Map.
 */
export interface RegionCluster {
  key: string;
  province: string;
  city: string;
  latitude: number;
  longitude: number;
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  users: AdminUserRecord[];
}

/**
 * High-level KPI metrics displayed at the top of the Developer Admin Dashboard.
 */
export interface AdminDashboardStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  uniqueProvinces: number;
  uniqueCities: number;
  deviceBoundUsers: number;
}

