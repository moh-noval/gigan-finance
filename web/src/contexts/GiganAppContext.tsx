'use client';

/**
 * @file GiganAppContext.tsx
 * @description Global state provider for Gigan Finance Web Application.
 * Manages Supabase Auth, Profile, Workspaces, Google OAuth, and reactive localFinanceStore data.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Profile, Workspace } from '../entities/admin';
import type { Category, Goal, Saving, Transaction } from '../entities/finance';
import {
  localFinanceStore,
  subscribeFinanceStore,
} from '../repositories/localFinanceStore';
import { userAdminRepository } from '../repositories/userAdminRepository';
import {
  clearGoogleSession,
  getCachedGoogleSession,
  type GoogleSessionInfo,
  signInWithGoogleWeb,
} from '../services/google/googleAuthWeb';
import { supabase } from '../services/supabaseClient';
import { syncWorkspaceWithSheets, type SyncResult } from '../services/sync/syncEngineWeb';
import { errorMessage } from '../utils/errors';

const ACTIVE_WORKSPACE_KEY = 'gigan_active_workspace_id';

interface GiganAppContextValue {
  authLoading: boolean;
  userId: string | null;
  userEmail: string | null;
  isSuperAdmin: boolean;
  profile: Profile | null;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  setActiveWorkspaceId: (id: string) => void;
  refreshAdminData: () => Promise<void>;
  signOut: () => Promise<void>;

  // Google OAuth & Sync
  googleSession: GoogleSessionInfo | null;
  connectGoogle: () => Promise<GoogleSessionInfo>;
  disconnectGoogle: () => void;
  syncing: boolean;
  syncError: string | null;
  lastSyncResult: SyncResult | null;
  lastSyncAt: string | null;
  pendingCount: number;
  syncNow: () => Promise<SyncResult | null>;

  // Reactive Finance Data for Active Workspace
  transactions: Transaction[];
  categories: Category[];
  goals: Goal[];
  savings: Saving[];
}

const GiganAppContext = createContext<GiganAppContextValue | null>(null);

export function GiganAppProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const [authLoading, setAuthLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(null);

  const [googleSession, setGoogleSession] = useState<GoogleSessionInfo | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<SyncResult | null>(null);
  const [storeTick, setStoreTick] = useState(0);
  const syncedOnSessionRef = useRef<Set<string>>(new Set());
  const syncingRef = useRef(false);

  const loadAdminSession = useCallback(async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user ?? null;
      if (!user) {
        setUserId(null);
        setUserEmail(null);
        setIsSuperAdmin(false);
        setProfile(null);
        setWorkspaces([]);
        setActiveWorkspaceIdState(null);
        return;
      }

      const normalizedEmail = (user.email ?? '').trim().toLowerCase();
      const role = user.app_metadata?.role ?? user.user_metadata?.role ?? '';
      const superAdmin =
        normalizedEmail === 'giganfinance@gmail.com' || role === 'superadmin';

      setUserId(user.id);
      setUserEmail(user.email ?? null);
      setIsSuperAdmin(superAdmin);

      if (superAdmin) {
        setProfile(null);
        setWorkspaces([]);
        setActiveWorkspaceIdState(null);
        return;
      }

      const [prof, wsList] = await Promise.all([
        userAdminRepository.fetchMyProfile().catch(() => null),
        userAdminRepository.fetchMyWorkspaces().catch(() => []),
      ]);
      setProfile(prof);
      setWorkspaces(wsList);

      if (wsList.length > 0) {
        const savedId =
          typeof window !== 'undefined' ? window.localStorage.getItem(ACTIVE_WORKSPACE_KEY) : null;
        const matched = wsList.find((w) => w.id === savedId) ?? wsList[0];
        setActiveWorkspaceIdState(matched.id);
        localFinanceStore.seedDefaultCategories(matched.id);
      } else {
        setActiveWorkspaceIdState(null);
      }

      void userAdminRepository.registerWebActivity().catch(() => {});
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    setGoogleSession(getCachedGoogleSession());
    void loadAdminSession();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setUserId(null);
        setUserEmail(null);
        setIsSuperAdmin(false);
        setProfile(null);
        setWorkspaces([]);
        setActiveWorkspaceIdState(null);
        setAuthLoading(false);
      } else {
        void loadAdminSession();
      }
    });

    const unsubStore = subscribeFinanceStore(() => {
      setStoreTick((t) => t + 1);
    });

    return () => {
      sub.subscription.unsubscribe();
      unsubStore();
    };
  }, [loadAdminSession]);

  const setActiveWorkspaceId = useCallback((id: string) => {
    setActiveWorkspaceIdState(id);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ACTIVE_WORKSPACE_KEY, id);
    }
    localFinanceStore.seedDefaultCategories(id);
    setSyncError(null);
    setStoreTick((t) => t + 1);
  }, []);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId],
  );

  const connectGoogle = useCallback(async () => {
    const sess = await signInWithGoogleWeb('consent');
    setGoogleSession(sess);
    if (sess.email && userId) {
      await userAdminRepository.updateMyProfile({ googleEmail: sess.email }).catch(() => {});
      setProfile((p) => (p ? { ...p, googleEmail: sess.email } : p));
    }
    return sess;
  }, [userId]);

  const disconnectGoogle = useCallback(() => {
    clearGoogleSession();
    setGoogleSession(null);
  }, []);

  const syncNow = useCallback(async (): Promise<SyncResult | null> => {
    if (!activeWorkspace) return null;
    if (!activeWorkspace.spreadsheetId) {
      setSyncError('Workspace belum terhubung ke Google Spreadsheet.');
      return null;
    }
    if (syncingRef.current) return null;
    syncingRef.current = true;
    setSyncing(true);
    setSyncError(null);
    try {
      const res = await syncWorkspaceWithSheets(
        activeWorkspace.id,
        activeWorkspace.spreadsheetId,
      );
      setLastSyncResult(res);
      return res;
    } catch (err) {
      setSyncError(errorMessage(err));
      return null;
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [activeWorkspace]);

  // Auto-sync on every page refresh / workspace switch when Google is connected
  useEffect(() => {
    if (!activeWorkspace?.spreadsheetId || !googleSession) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const key = `${activeWorkspace.id}:${activeWorkspace.spreadsheetId}`;
    if (syncedOnSessionRef.current.has(key)) return;
    syncedOnSessionRef.current.add(key);
    void syncNow();
  }, [activeWorkspace?.id, activeWorkspace?.spreadsheetId, googleSession, syncNow]);

  // Auto-sync when browser comes back online
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => {
      if (activeWorkspace?.spreadsheetId && googleSession) {
        void syncNow();
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [activeWorkspace?.spreadsheetId, googleSession, syncNow]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    clearGoogleSession();
    setGoogleSession(null);
    setUserId(null);
    setUserEmail(null);
    setIsSuperAdmin(false);
    setProfile(null);
    setWorkspaces([]);
    setActiveWorkspaceIdState(null);
  }, []);

  const financeData = useMemo(() => {
    void storeTick;
    if (!activeWorkspace) {
      return {
        transactions: [] as Transaction[],
        categories: [] as Category[],
        goals: [] as Goal[],
        savings: [] as Saving[],
        pendingCount: 0,
        lastSyncAt: null as string | null,
      };
    }
    return {
      transactions: localFinanceStore
        .getAll(activeWorkspace.id, 'transactions')
        .sort((a, b) => (a.transactionDate < b.transactionDate ? 1 : a.transactionDate > b.transactionDate ? -1 : b.createdAt.localeCompare(a.createdAt))),
      categories: localFinanceStore.getAll(activeWorkspace.id, 'categories'),
      goals: localFinanceStore.getAll(activeWorkspace.id, 'goals'),
      savings: localFinanceStore.getAll(activeWorkspace.id, 'savings'),
      pendingCount: localFinanceStore.getPendingCount(activeWorkspace.id),
      lastSyncAt: localFinanceStore.getLastSyncAt(activeWorkspace.id),
    };
  }, [activeWorkspace, storeTick]);

  // Debounced auto-sync when local changes are queued (matching mobile useAutoSync)
  useEffect(() => {
    if (!activeWorkspace?.spreadsheetId || !googleSession) return;
    if (financeData.pendingCount === 0) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const timer = window.setTimeout(() => {
      void syncNow();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [activeWorkspace?.spreadsheetId, googleSession, financeData.pendingCount, syncNow]);

  const value: GiganAppContextValue = {
    authLoading,
    userId,
    userEmail,
    isSuperAdmin,
    profile,
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    refreshAdminData: loadAdminSession,
    signOut,
    googleSession,
    connectGoogle,
    disconnectGoogle,
    syncing,
    syncError,
    lastSyncResult,
    lastSyncAt: financeData.lastSyncAt,
    pendingCount: financeData.pendingCount,
    syncNow,
    transactions: financeData.transactions,
    categories: financeData.categories,
    goals: financeData.goals,
    savings: financeData.savings,
  };

  return <GiganAppContext.Provider value={value}>{children}</GiganAppContext.Provider>;
}

export function useGiganApp(): GiganAppContextValue {
  const ctx = useContext(GiganAppContext);
  if (!ctx) throw new Error('useGiganApp must be used inside GiganAppProvider');
  return ctx;
}
