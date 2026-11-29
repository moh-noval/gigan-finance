/**
 * @file googleAuthWeb.ts
 * @description Browser Google OAuth 2.0 via Google Identity Services (GIS) Token Client.
 * Requests `spreadsheets`, `drive.file`, and `userinfo.email` scopes directly from Google
 * so financial data flows directly between the user's browser and their own Google Account.
 */

import { AppError } from '../../utils/errors';

const GOOGLE_TOKEN_STORAGE_KEY = 'gigan_google_oauth_token';
const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

export interface GoogleSessionInfo {
  accessToken: string;
  email: string | null;
  expiresAt: number;
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: GisTokenResponse) => void;
            error_callback?: (err: { type: string; message?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export function getGoogleClientId(): string {
  return (
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ??
    '305634503943-23g1jighgf5v8gobp1jrbqvq4csn9pid.apps.googleusercontent.com'
  );
}

export function getCachedGoogleSession(): GoogleSessionInfo | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GOOGLE_TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GoogleSessionInfo;
    if (!parsed.accessToken || Date.now() >= parsed.expiresAt - 60_000) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveGoogleSession(session: GoogleSessionInfo): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(GOOGLE_TOKEN_STORAGE_KEY, JSON.stringify(session));
}

export function clearGoogleSession(): void {
  if (typeof window === 'undefined') return;
  const current = getCachedGoogleSession();
  if (current?.accessToken && window.google?.accounts?.oauth2?.revoke) {
    window.google.accounts.oauth2.revoke(current.accessToken);
  }
  window.localStorage.removeItem(GOOGLE_TOKEN_STORAGE_KEY);
}

async function fetchGoogleUserEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { email?: string };
    return data.email ?? null;
  } catch {
    return null;
  }
}

/**
 * Triggers Google OAuth popup via GIS Token Client and returns a valid access token + email.
 */
export async function signInWithGoogleWeb(prompt: '' | 'consent' = 'consent'): Promise<GoogleSessionInfo> {
  if (typeof window === 'undefined') {
    throw new AppError('GOOGLE_NOT_CONNECTED', 'Google OAuth hanya tersedia di browser.');
  }

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new AppError(
      'GOOGLE_NOT_CONNECTED',
      'Layanan Google Identity belum termuat. Periksa koneksi internet lalu muat ulang halaman.',
    );
  }

  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new AppError('GOOGLE_NOT_CONNECTED', 'NEXT_PUBLIC_GOOGLE_CLIENT_ID belum dikonfigurasi.');
  }

  const tokenResp = await new Promise<GisTokenResponse>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new AppError(
              'GOOGLE_NOT_CONNECTED',
              resp.error_description || resp.error || 'Autentikasi Google dibatalkan.',
            ),
          );
          return;
        }
        resolve(resp);
      },
      error_callback: (err) => {
        reject(
          new AppError(
            'GOOGLE_NOT_CONNECTED',
            err.message || 'Popup Google OAuth ditutup atau diblokir oleh browser.',
          ),
        );
      },
    });
    client.requestAccessToken({ prompt });
  });

  const accessToken = tokenResp.access_token!;
  const expiresIn = tokenResp.expires_in ?? 3600;
  const email = await fetchGoogleUserEmail(accessToken);

  const session: GoogleSessionInfo = {
    accessToken,
    email,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  saveGoogleSession(session);
  return session;
}

export async function getGoogleAccessTokenWeb(): Promise<{ accessToken: string; email: string | null }> {
  const cached = getCachedGoogleSession();
  if (cached) {
    return { accessToken: cached.accessToken, email: cached.email };
  }
  throw new AppError(
    'GOOGLE_NOT_CONNECTED',
    'Akun Google belum terhubung atau sesi Google telah berakhir. Klik "Hubungkan Google" di Pengaturan.',
  );
}
