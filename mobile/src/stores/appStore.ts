import { create } from 'zustand';
import { kvGet, kvSet } from '../database/client';
import type { AppVersionInfo, Profile, Workspace } from '../entities/admin';
import { ensureDefaultCategories } from '../repositories/localRepository';
import { getConnectedGoogleEmail } from '../services/google/googleAuth';
import {
  completeRegistration,
  fetchMyProfile,
  fetchMyWorkspaces,
  recordDeviceAndActivity,
} from '../services/supabase/adminService';
import { supabase } from '../services/supabase/client';
import type { SyncProgress } from '../services/sync/syncEngine';
import { errorMessage } from '../utils/errors';
import type { UpdateDecision } from '../utils/version';

const ACTIVE_WORKSPACE_KV = 'active_workspace_id';
const PRIVACY_SEEN_KV = 'privacy_notice_accepted';
const THEME_MODE_KV = 'theme_mode_preference';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppState {
  initialized: boolean;
  isOnline: boolean;
  themeMode: ThemeMode;
  privacyAccepted: boolean;
  userId: string | null;
  userEmail: string | null;
  profile: Profile | null;
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  googleEmail: string | null;
  syncProgress: SyncProgress;
  needsSyncWarning: boolean;
  updateDecision: UpdateDecision;
  updateInfo: AppVersionInfo | null;
  toast: ToastMessage | null;

  setOnline: (online: boolean) => void;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setPrivacyAccepted: (accepted: boolean) => Promise<void>;
  setGoogleEmail: (email: string | null) => void;
  setSyncProgress: (progress: SyncProgress) => void;
  setNeedsSyncWarning: (warn: boolean) => void;
  setUpdateStatus: (decision: UpdateDecision, info: AppVersionInfo | null) => void;
  showToast: (type: ToastMessage['type'], text: string) => void;
  clearToast: () => void;

  bootstrapSession: () => Promise<void>;
  refreshWorkspaces: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  isOnline: true,
  themeMode: 'system',
  privacyAccepted: false,
  userId: null,
  userEmail: null,
  profile: null,
  workspaces: [],
  activeWorkspaceId: null,
  googleEmail: null,
  syncProgress: { phase: 'idle', completed: 0, total: 0, message: '' },
  needsSyncWarning: false,
  updateDecision: 'none',
  updateInfo: null,
  toast: null,

  setOnline: (isOnline) => set({ isOnline }),

  setThemeMode: async (themeMode) => {
    set({ themeMode });
    await kvSet(THEME_MODE_KV, themeMode).catch(() => undefined);
  },

  setPrivacyAccepted: async (accepted) => {
    await kvSet(PRIVACY_SEEN_KV, accepted ? '1' : '0');
    set({ privacyAccepted: accepted });
  },

  setGoogleEmail: (googleEmail) => set({ googleEmail }),

  setSyncProgress: (syncProgress) => set({ syncProgress }),

  setNeedsSyncWarning: (needsSyncWarning) => set({ needsSyncWarning }),

  setUpdateStatus: (updateDecision, updateInfo) => set({ updateDecision, updateInfo }),

  showToast: (type, text) => set({ toast: { id: Date.now(), type, text } }),

  clearToast: () => set({ toast: null }),

  bootstrapSession: async () => {
    try {
      const [privacyFlag, savedWorkspaceId, googleEmail, savedTheme] = await Promise.all([
        kvGet(PRIVACY_SEEN_KV).catch(() => null),
        kvGet(ACTIVE_WORKSPACE_KV).catch(() => null),
        getConnectedGoogleEmail().catch(() => null),
        kvGet(THEME_MODE_KV).catch(() => null),
      ]);
      const themeMode: ThemeMode =
        savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system'
          ? savedTheme
          : 'system';

      const { data: sessionRes } = await supabase.auth
        .getSession()
        .catch(() => ({ data: { session: null } }));
      const user = sessionRes.session?.user ?? null;

      if (!user) {
        set({
          initialized: true,
          themeMode,
          privacyAccepted: privacyFlag === '1',
          userId: null,
          userEmail: null,
          profile: null,
          workspaces: [],
          activeWorkspaceId: null,
          googleEmail,
        });
        return;
      }

      let profile: Profile | null = null;
      let workspaces: Workspace[] = [];
      const isSuperAdmin =
        (user.email ?? '').toLowerCase() === 'giganfinance@gmail.com' ||
        user.app_metadata?.role === 'superadmin' ||
        user.user_metadata?.role === 'superadmin';

      if (isSuperAdmin) {
        profile = {
          id: user.id,
          fullName: 'Super Admin Gigan Finance',
          address: 'Kantor Pusat Gigan Finance',
          email: user.email ?? 'giganfinance@gmail.com',
          googleEmail: googleEmail ?? null,
          whatsappNumber: null,
          province: 'DKI Jakarta',
          city: 'Jakarta Pusat',
          district: null,
          latitude: -6.1805,
          longitude: 106.8284,
          activeDeviceId: null,
          status: 'active',
          suspendedReason: null,
          createdAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
        };
        workspaces = [
          {
            id: 'ws-superadmin-personal',
            name: 'Super Admin Workspace',
            type: 'personal',
            ownerId: user.id,
            role: 'owner',
            spreadsheetId: null,
            driveFolderId: null,
            ownerGoogleEmail: googleEmail ?? null,
            memberCount: 1,
          },
        ];
      } else {
        try {
          [profile, workspaces] = await Promise.all([fetchMyProfile(), fetchMyWorkspaces()]);
        if (!profile) {
          const metaName =
            typeof user.user_metadata?.full_name === 'string'
              ? user.user_metadata.full_name
              : '';
          const metaAddr =
            typeof user.user_metadata?.address === 'string' ? user.user_metadata.address : '';
          const metaWa =
            typeof user.user_metadata?.whatsapp_number === 'string'
              ? user.user_metadata.whatsapp_number
              : undefined;
          const metaProv =
            typeof user.user_metadata?.province === 'string'
              ? user.user_metadata.province
              : undefined;
          const metaCity =
            typeof user.user_metadata?.city === 'string' ? user.user_metadata.city : undefined;
          const metaLat =
            typeof user.user_metadata?.latitude === 'number'
              ? user.user_metadata.latitude
              : null;
          const metaLon =
            typeof user.user_metadata?.longitude === 'number'
              ? user.user_metadata.longitude
              : null;
          if (metaName.length >= 2 && metaAddr.length >= 5) {
            await completeRegistration({
              fullName: metaName,
              address: metaAddr,
              whatsappNumber: metaWa,
              province: metaProv,
              city: metaCity,
              latitude: metaLat,
              longitude: metaLon,
            });
            [profile, workspaces] = await Promise.all([fetchMyProfile(), fetchMyWorkspaces()]);
          }
        }
        await recordDeviceAndActivity();
      } catch (err) {
        const msg = String((err as { message?: string })?.message ?? err ?? '');
        if (
          msg.includes('ACCOUNT_SUSPENDED') ||
          msg.includes('ACCOUNT_LOCKED_TO_OTHER_DEVICE') ||
          msg.includes('DEVICE_ALREADY_REGISTERED')
        ) {
          await supabase.auth.signOut().catch(() => undefined);
          set({
            initialized: true,
            themeMode,
            userId: null,
            userEmail: null,
            profile: null,
            workspaces: [],
            activeWorkspaceId: null,
            toast: { id: Date.now(), type: 'error', text: errorMessage(err) },
          });
          return;
        }
          // Offline startup: load last cached profile & workspaces from SQLite kv.
          const cachedProfile = await kvGet('cached_profile').catch(() => null);
          const cachedWorkspaces = await kvGet('cached_workspaces').catch(() => null);
          if (cachedProfile) profile = JSON.parse(cachedProfile) as Profile;
          if (cachedWorkspaces) workspaces = JSON.parse(cachedWorkspaces) as Workspace[];
        }
      }

      if (profile) await kvSet('cached_profile', JSON.stringify(profile)).catch(() => undefined);
      if (workspaces.length > 0) {
        await kvSet('cached_workspaces', JSON.stringify(workspaces)).catch(() => undefined);
      }

      const preferred =
        workspaces.find((w) => w.id === savedWorkspaceId) ??
        workspaces.find((w) => w.type === 'personal') ??
        workspaces[0] ??
        null;

      if (preferred) {
        await kvSet(ACTIVE_WORKSPACE_KV, preferred.id).catch(() => undefined);
        await ensureDefaultCategories(preferred.id).catch(() => undefined);
      }

      set({
        initialized: true,
        themeMode,
        privacyAccepted: true,
        userId: user.id,
        userEmail: user.email ?? null,
        profile,
        workspaces,
        activeWorkspaceId: preferred?.id ?? null,
        googleEmail: googleEmail ?? profile?.googleEmail ?? null,
      });
    } catch {
      set({ initialized: true });
    }
  },

  refreshWorkspaces: async () => {
    const [profile, workspaces] = await Promise.all([fetchMyProfile(), fetchMyWorkspaces()]);
    if (profile) await kvSet('cached_profile', JSON.stringify(profile));
    await kvSet('cached_workspaces', JSON.stringify(workspaces));

    const currentId = get().activeWorkspaceId;
    const stillMember = workspaces.find((w) => w.id === currentId);
    const chosen =
      stillMember ?? workspaces.find((w) => w.type === 'personal') ?? workspaces[0] ?? null;

    if (chosen) {
      await kvSet(ACTIVE_WORKSPACE_KV, chosen.id);
      await ensureDefaultCategories(chosen.id);
    }

    set({
      profile,
      workspaces,
      activeWorkspaceId: chosen?.id ?? null,
    });
  },

  switchWorkspace: async (workspaceId) => {
    const target = get().workspaces.find((w) => w.id === workspaceId);
    if (!target) return;
    await kvSet(ACTIVE_WORKSPACE_KV, target.id);
    await ensureDefaultCategories(target.id);
    set({ activeWorkspaceId: target.id });
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set({
      userId: null,
      userEmail: null,
      profile: null,
      workspaces: [],
      activeWorkspaceId: null,
    });
  },
}));

/** Selector returning the currently active workspace object. */
export function useActiveWorkspace(): Workspace | null {
  return useAppStore(
    (s) => s.workspaces.find((w) => w.id === s.activeWorkspaceId) ?? null,
  );
}

