import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import { subscribeSyncProgress, syncWorkspace } from '../services/sync/syncEngine';
import { useActiveWorkspace, useAppStore } from '../stores/appStore';

/**
 * Monitors network connectivity and triggers automatic synchronization
 * whenever the device comes online or the active workspace changes.
 */
export function useAutoSync(): void {
  const setOnline = useAppStore((s) => s.setOnline);
  const setSyncProgress = useAppStore((s) => s.setSyncProgress);
  const setNeedsSyncWarning = useAppStore((s) => s.setNeedsSyncWarning);
  const isOnline = useAppStore((s) => s.isOnline);
  const googleEmail = useAppStore((s) => s.googleEmail);
  const activeWorkspace = useActiveWorkspace();

  useEffect(() => {
    return subscribeSyncProgress((progress) => {
      setSyncProgress(progress);
    });
  }, [setSyncProgress]);

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setOnline(online);
    });
    return () => unsub();
  }, [setOnline]);

  useEffect(() => {
    if (!isOnline || !googleEmail || !activeWorkspace?.spreadsheetId) return;
    void syncWorkspace({
      workspaceId: activeWorkspace.id,
      spreadsheetId: activeWorkspace.spreadsheetId,
      driveFolderId: activeWorkspace.driveFolderId,
    }).then((res) => {
      setNeedsSyncWarning(res.needsSyncWarning);
    });
  }, [
    isOnline,
    googleEmail,
    activeWorkspace?.id,
    activeWorkspace?.spreadsheetId,
    activeWorkspace?.driveFolderId,
    setNeedsSyncWarning,
  ]);
}

