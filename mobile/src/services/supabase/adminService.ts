import * as Application from 'expo-application';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type {
  AppVersionInfo,
  JoinRequest,
  Profile,
  UserDevice,
  Workspace,
  WorkspaceMember,
} from '../../entities/admin';
import {
  adminBackendRepository,
  type CompleteRegistrationInput,
  type UniquenessCheckResult,
} from '../../repositories/adminBackendRepository';

/**
 * Administrative service facade.
 * Delegates all database operations through `adminBackendRepository` so the app
 * works with Supabase today and can switch to Express.js + PostgreSQL anytime.
 * PRIVACY GUARANTEE: Never accepts or transmits financial numbers or transactions.
 */

const DEVICE_ID_KEY = 'gigan_device_identifier';

/** Mengambil atau membuat ID instalasi unik untuk perangkat fisik ini (1 Akun = 1 Perangkat). */
export async function getOrCreateDeviceId(): Promise<string> {
  if (Platform.OS === 'web') return 'web-browser';
  let id = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (!id) {
    id = Crypto.randomUUID();
    await SecureStore.setItemAsync(DEVICE_ID_KEY, id);
  }
  return id;
}

/** Memeriksa ketersediaan Email, Nomor WhatsApp, dan Perangkat sebelum mendaftar akun baru. */
export async function checkRegistrationUniqueness(params: {
  email: string;
  whatsappNumber: string;
}): Promise<UniquenessCheckResult> {
  const deviceId = await getOrCreateDeviceId();
  return adminBackendRepository.checkRegistrationUniqueness({
    email: params.email,
    whatsappNumber: params.whatsappNumber,
    deviceId,
  });
}

/** Menyelesaikan registrasi biodata pengguna & membuat Personal Workspace. */
export async function completeRegistration(
  fullNameOrInput: string | CompleteRegistrationInput,
  address?: string,
): Promise<string> {
  const deviceId = await getOrCreateDeviceId();
  if (typeof fullNameOrInput === 'string') {
    return adminBackendRepository.completeRegistration({
      fullName: fullNameOrInput,
      address: address ?? '',
      deviceId,
    });
  }
  return adminBackendRepository.completeRegistration({
    ...fullNameOrInput,
    deviceId: fullNameOrInput.deviceId ?? deviceId,
  });
}

/** Mengambil profil biodata pengguna yang sedang login. */
export async function fetchMyProfile(): Promise<Profile | null> {
  return adminBackendRepository.fetchMyProfile();
}

/** Memperbarui biodata pengguna (Nama, Alamat, Nomor WA, Provinsi/Kota, Email Google). */
export async function updateMyProfile(patch: {
  fullName?: string;
  address?: string;
  whatsappNumber?: string | null;
  province?: string | null;
  city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  googleEmail?: string | null;
}): Promise<void> {
  return adminBackendRepository.updateMyProfile(patch);
}

/** Mendaftarkan perangkat ini (enforce 1 Akun = 1 Perangkat) dan memperbarui `last_active_at`. */
export async function recordDeviceAndActivity(): Promise<void> {
  const deviceId = await getOrCreateDeviceId();
  const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
  const appVersion = Application.nativeApplicationVersion ?? '1.0.0';
  const deviceName = Device.modelName ?? Device.deviceName ?? Platform.OS;

  await adminBackendRepository.registerDeviceAndTouchActivity({
    deviceId,
    deviceName,
    platform,
    appVersion,
  });
}

/** Mengambil daftar perangkat yang terhubung ke akun pengguna. */
export async function listMyDevices(): Promise<UserDevice[]> {
  return adminBackendRepository.listMyDevices();
}

/** Mengambil daftar seluruh workspace aktif milik pengguna. */
export async function fetchMyWorkspaces(): Promise<Workspace[]> {
  return adminBackendRepository.fetchMyWorkspaces();
}

/** Membuat workspace keluarga baru. */
export async function createFamilyWorkspace(name: string): Promise<string> {
  return adminBackendRepository.createFamilyWorkspace(name);
}

/** Mengubah nama workspace keluarga. */
export async function renameWorkspace(workspaceId: string, name: string): Promise<void> {
  return adminBackendRepository.renameWorkspace(workspaceId, name);
}

/** Menyimpan metadata ID Google Spreadsheet untuk sebuah workspace. */
export async function saveWorkspaceDataSource(params: {
  workspaceId: string;
  spreadsheetId: string;
  driveFolderId?: string | null;
  ownerGoogleEmail?: string | null;
}): Promise<void> {
  return adminBackendRepository.saveWorkspaceDataSource(params);
}

/** Memutuskan tautan Google Spreadsheet dari workspace. */
export async function disconnectWorkspaceDataSource(workspaceId: string): Promise<void> {
  return adminBackendRepository.disconnectWorkspaceDataSource(workspaceId);
}

/** Membuat kode undangan keluarga. */
export async function createInvitationCode(params: {
  workspaceId: string;
  maxUses?: number;
  validHours?: number;
  requiresApproval?: boolean;
}): Promise<string> {
  return adminBackendRepository.createInvitationCode(params);
}

/** Menukarkan kode undangan keluarga. */
export async function redeemInvitationCode(
  code: string,
): Promise<{ status: 'joined' | 'pending' | 'already_member'; workspaceId: string }> {
  return adminBackendRepository.redeemInvitationCode(code);
}

/** Mengambil daftar anggota keluarga dalam suatu workspace. */
export async function listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  return adminBackendRepository.listWorkspaceMembers(workspaceId);
}

/** Mengambil daftar permintaan bergabung keluarga yang masih pending. */
export async function listPendingJoinRequests(workspaceId: string): Promise<JoinRequest[]> {
  return adminBackendRepository.listPendingJoinRequests(workspaceId);
}

/** Menyetujui atau menolak permintaan bergabung keluarga. */
export async function decideJoinRequest(requestId: string, approve: boolean): Promise<void> {
  return adminBackendRepository.decideJoinRequest(requestId, approve);
}

/** Mengubah status anggota keluarga. */
export async function setMemberStatus(
  memberId: string,
  status: 'active' | 'inactive' | 'removed',
): Promise<void> {
  return adminBackendRepository.setMemberStatus(memberId, status);
}

/** Mengubah role anggota keluarga. */
export async function setMemberRole(
  memberId: string,
  role: 'admin' | 'member' | 'viewer',
): Promise<void> {
  return adminBackendRepository.setMemberRole(memberId, role);
}

/** Keluar dari workspace keluarga. */
export async function leaveFamilyWorkspace(workspaceId: string): Promise<void> {
  return adminBackendRepository.leaveFamilyWorkspace(workspaceId);
}

/** Mengambil konfigurasi versi aplikasi terbaru. */
export async function fetchActiveAppVersion(): Promise<AppVersionInfo | null> {
  const platform: 'android' | 'ios' = Platform.OS === 'ios' ? 'ios' : 'android';
  return adminBackendRepository.fetchActiveAppVersion(platform);
}

/** Menghapus akun pengguna secara permanen. */
export async function deleteMyAccount(): Promise<void> {
  return adminBackendRepository.deleteMyAccount();
}
