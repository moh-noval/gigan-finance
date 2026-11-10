import * as Application from 'expo-application';
import * as Linking from 'expo-linking';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import type { AppVersionInfo } from '../../entities/admin';
import { decideUpdate, type UpdateDecision } from '../../utils/version';
import { fetchActiveAppVersion } from '../supabase/adminService';

/**
 * Application update checker (flow.md Section 16).
 *
 * Rules enforced:
 *  - Compares native app version against `app_versions` in Supabase.
 *  - Suppresses repeated optional update prompts within the same app session.
 *  - Supports OTA updates via Expo EAS Update when compatible, and falls back to
 *    Google Play Store / Apple App Store for native updates.
 *  - Never touches SQLite or the offline sync queue during an update.
 */

let optionalPromptDismissedInSession = false;

export interface UpdateCheckStatus {
  currentVersion: string;
  decision: UpdateDecision;
  remoteInfo: AppVersionInfo | null;
}

export function getCurrentAppVersion(): string {
  return Application.nativeApplicationVersion ?? '1.0.0';
}

export async function checkForAppUpdate(): Promise<UpdateCheckStatus> {
  const currentVersion = getCurrentAppVersion();
  try {
    const info = await fetchActiveAppVersion();
    if (!info) {
      return { currentVersion, decision: 'none', remoteInfo: null };
    }
    const rawDecision = decideUpdate(
      currentVersion,
      info.latestVersion,
      info.minimumSupportedVersion,
      info.updateType,
    );
    if (rawDecision === 'optional' && optionalPromptDismissedInSession) {
      return { currentVersion, decision: 'none', remoteInfo: info };
    }
    return { currentVersion, decision: rawDecision, remoteInfo: info };
  } catch {
    return { currentVersion, decision: 'none', remoteInfo: null };
  }
}

export function dismissOptionalUpdateForSession(): void {
  optionalPromptDismissedInSession = true;
}

/**
 * Attempts a compatible EAS OTA update first; if not applicable or if a store URL
 * is required, opens the Google Play Store or Apple App Store page.
 */
export async function performAppUpdate(remoteInfo: AppVersionInfo | null): Promise<void> {
  if (!__DEV__ && Updates.isEnabled) {
    try {
      const check = await Updates.checkForUpdateAsync();
      if (check.isAvailable) {
        await Updates.fetchUpdateAsync();
        await Updates.reloadAsync();
        return;
      }
    } catch {
      // Fall back to store URL when OTA is unavailable or incompatible with native runtime.
    }
  }

  const defaultStoreUrl =
    Platform.OS === 'ios'
      ? 'https://apps.apple.com'
      : 'https://play.google.com/store/apps/details?id=com.gigan.finance';
  const targetUrl = remoteInfo?.updateUrl || defaultStoreUrl;
  await Linking.openURL(targetUrl);
}

