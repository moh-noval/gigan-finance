/**
 * Administrative entities stored in the administrative backend (Supabase or Express.js + PostgreSQL).
 * PRIVACY GUARANTEE: Contains zero financial data.
 */

export type WorkspaceType = 'personal' | 'family';
export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer';
export type MemberStatus = 'active' | 'inactive' | 'left' | 'removed';

export interface Profile {
  id: string;
  fullName: string;
  address: string;
  whatsappNumber: string | null;
  province: string | null;
  city: string | null;
  district: string | null;
  latitude: number | null;
  longitude: number | null;
  activeDeviceId: string | null;
  email: string | null;
  googleEmail: string | null;
  status: string;
  suspendedReason: string | null;
  createdAt: string;
  lastActiveAt: string;
}

export interface RegistrationPayload {
  fullName: string;
  address: string;
  whatsappNumber: string;
  province: string;
  city: string;
  district?: string;
  latitude: number | null;
  longitude: number | null;
  email: string;
  password: string;
}

export interface Workspace {
  id: string;
  name: string;
  type: WorkspaceType;
  ownerId: string;
  role: WorkspaceRole;
  spreadsheetId: string | null;
  driveFolderId: string | null;
  ownerGoogleEmail: string | null;
  memberCount: number;
}

export interface WorkspaceMember {
  id: string;
  userId: string;
  fullName: string;
  email: string | null;
  googleEmail: string | null;
  role: WorkspaceRole;
  status: MemberStatus;
  joinedAt: string;
}

export interface JoinRequest {
  id: string;
  userId: string;
  fullName: string;
  email: string | null;
  googleEmail: string | null;
  createdAt: string;
}

export interface AppVersionInfo {
  platform: 'android' | 'ios';
  latestVersion: string;
  minimumSupportedVersion: string;
  releaseNotes: string | null;
  updateUrl: string | null;
  updateType: 'optional' | 'mandatory';
}

export interface UserDevice {
  id: string;
  deviceIdentifier: string;
  deviceName: string | null;
  platform: string;
  appVersion: string | null;
  lastActiveAt: string;
}
