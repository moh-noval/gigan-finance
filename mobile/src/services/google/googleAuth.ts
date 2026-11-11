import * as SecureStore from 'expo-secure-store';
import { Platform, TurboModuleRegistry } from 'react-native';
import { AppError } from '../../utils/errors';

/**
 * Google OAuth helper.
 *
 * Uses `TurboModuleRegistry.get('RNGoogleSignin')` (non-enforcing) to check whether
 * the native Google Sign-In module is compiled into the binary BEFORE ever requiring
 * `@react-native-google-signin/google-signin`. This guarantees that running inside
 * Expo Go never triggers `TurboModuleRegistry.getEnforcing('RNGoogleSignin')`.
 */

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
];

const GOOGLE_EMAIL_KEY = 'gigan_google_email';
const GOOGLE_TOKEN_KEY = 'gigan_google_access_token';
let configured = false;

/** Returns true only when the native RNGoogleSignin TurboModule is present in the binary. */
export function hasNativeGoogleModule(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    return TurboModuleRegistry.get('RNGoogleSignin') != null;
  } catch {
    return false;
  }
}

interface GoogleSigninModule {
  GoogleSignin: {
    configure: (opts: {
      scopes: string[];
      webClientId?: string;
      iosClientId?: string;
      offlineAccess?: boolean;
    }) => void;
    hasPlayServices: (opts: { showPlayServicesUpdateDialog: boolean }) => Promise<boolean>;
    signIn: () => Promise<{ data?: { user?: { email?: string; name?: string | null } } }>;
    signInSilently: () => Promise<unknown>;
    signOut: () => Promise<void>;
    getCurrentUser: () => { user?: { email?: string; name?: string | null } } | null;
    getTokens: () => Promise<{ accessToken?: string }>;
  };
}

function getNativeGoogleSignin(): GoogleSigninModule['GoogleSignin'] {
  if (!hasNativeGoogleModule()) {
    const buildLabel =
      Platform.OS === 'ios'
        ? 'Aplikasi iOS (TestFlight / IPA / Development Build)'
        : 'APK / Development Build';
    throw new AppError(
      'GOOGLE_NOT_CONNECTED',
      `Login Google satu-klik memerlukan ${buildLabel}. Di Expo Go, Anda tetap dapat menggunakan seluruh fitur pencatatan keuangan secara offline/lokal di perangkat.`,
    );
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('@react-native-google-signin/google-signin') as GoogleSigninModule;
  if (!configured) {
    const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || undefined;
    const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || webClientId || undefined;
    if (Platform.OS === 'ios' && !iosClientId) {
      throw new AppError(
        'GOOGLE_NOT_CONNECTED',
        'Konfigurasi EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID belum diisi untuk iOS. Silakan tambahkan OAuth Client ID tipe iOS (Bundle ID: com.gigan.finance) di Google Cloud Console.',
      );
    }
    mod.GoogleSignin.configure({
      scopes: GOOGLE_SCOPES,
      webClientId,
      iosClientId,
      offlineAccess: false,
    });
    configured = true;
  }
  return mod.GoogleSignin;
}

export interface GoogleAccountInfo {
  email: string;
  name: string | null;
}

/** Prompts the user to pick a Google account and grants Spreadsheet + Drive File scopes. */
export async function signInWithGoogle(): Promise<GoogleAccountInfo> {
  const GoogleSignin = getNativeGoogleSignin();
  if (Platform.OS === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }
  const response = await GoogleSignin.signIn();
  const user = response.data?.user;
  if (!user?.email) {
    throw new AppError('GOOGLE_NOT_CONNECTED', 'Login Google dibatalkan atau gagal.');
  }
  const tokens = await GoogleSignin.getTokens();
  await SecureStore.setItemAsync(GOOGLE_EMAIL_KEY, user.email);
  if (tokens.accessToken) {
    await SecureStore.setItemAsync(GOOGLE_TOKEN_KEY, tokens.accessToken);
  }
  return { email: user.email, name: user.name ?? null };
}

/** Signs out from the connected Google account and clears cached email & token. */
export async function disconnectGoogleAccount(): Promise<void> {
  if (hasNativeGoogleModule()) {
    try {
      const GoogleSignin = getNativeGoogleSignin();
      await GoogleSignin.signOut();
    } catch {
      // Ignore if user is not signed in.
    }
  }
  if (Platform.OS !== 'web') {
    await SecureStore.deleteItemAsync(GOOGLE_EMAIL_KEY).catch(() => undefined);
    await SecureStore.deleteItemAsync(GOOGLE_TOKEN_KEY).catch(() => undefined);
  }
}

/** Returns the currently connected Google email, or null if not connected. */
export async function getConnectedGoogleEmail(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  if (hasNativeGoogleModule()) {
    try {
      const GoogleSignin = getNativeGoogleSignin();
      const current = GoogleSignin.getCurrentUser();
      if (current?.user?.email) return current.user.email;
    } catch {
      // Fallback to SecureStore below.
    }
  }
  try {
    return await SecureStore.getItemAsync(GOOGLE_EMAIL_KEY);
  } catch {
    return null;
  }
}

/** Returns a fresh OAuth access token for calling Google Sheets & Drive APIs directly. */
export async function getGoogleAccessToken(): Promise<{ accessToken: string; email: string | null }> {
  const email = await getConnectedGoogleEmail();

  if (hasNativeGoogleModule()) {
    try {
      const GoogleSignin = getNativeGoogleSignin();
      const current = GoogleSignin.getCurrentUser();
      if (!current) {
        await GoogleSignin.signInSilently();
      }
      const tokens = await GoogleSignin.getTokens();
      if (tokens.accessToken) {
        await SecureStore.setItemAsync(GOOGLE_TOKEN_KEY, tokens.accessToken);
        return { accessToken: tokens.accessToken, email };
      }
    } catch {
      // Fall through to cached token check below.
    }
  }

  if (Platform.OS !== 'web') {
    const cachedToken = await SecureStore.getItemAsync(GOOGLE_TOKEN_KEY).catch(() => null);
    if (cachedToken) {
      return { accessToken: cachedToken, email };
    }
  }

  throw new AppError(
    'GOOGLE_NOT_CONNECTED',
    'Akun Google belum terhubung atau sesi telah berakhir. Buka menu Google Spreadsheet untuk menghubungkan akun Google.',
  );
}
