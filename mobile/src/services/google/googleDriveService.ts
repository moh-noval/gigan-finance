import { File } from 'expo-file-system';
import { AppError } from '../../utils/errors';
import { getGoogleAccessToken } from './googleAuth';

/**
 * Google Drive service for:
 *  1. Listing spreadsheets accessible to the user ( under `drive.file` or opened by the app )
 *  2. Uploading receipt images to the user's Google Drive and returning the file URL
 *     so large images are NEVER stored directly inside Google Sheets cells (flow.md 4.D).
 */

const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';

export interface DriveSpreadsheetItem {
  id: string;
  name: string;
  modifiedTime: string;
}

/** Lists spreadsheets visible to the app under the user's Google account. */
export async function listUserSpreadsheets(): Promise<DriveSpreadsheetItem[]> {
  const { accessToken } = await getGoogleAccessToken();
  const q = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
  );
  const res = await fetch(
    `${DRIVE_FILES_URL}?q=${q}&pageSize=30&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { files?: DriveSpreadsheetItem[] };
  return data.files ?? [];
}

/** Extracts a Google Spreadsheet ID from either a full Google Sheets URL or a raw ID string. */
export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,80}$/.test(trimmed)) return trimmed;
  return null;
}

/** Uploads a local receipt image file to Google Drive and returns its metadata and URL. */
export async function uploadReceiptToDrive(params: {
  localUri: string;
  fileName: string;
  folderId?: string | null;
}): Promise<{ fileId: string; fileUrl: string }> {
  const { accessToken } = await getGoogleAccessToken();
  const file = new File(params.localUri);
  const base64 = await file.base64();

  const metadata: Record<string, unknown> = {
    name: params.fileName,
    mimeType: 'image/jpeg',
  };
  if (params.folderId) {
    metadata.parents = [params.folderId];
  }

  const boundary = `gigan_boundary_${Date.now()}`;
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    'Content-Type: image/jpeg\r\n' +
    'Content-Transfer-Encoding: base64\r\n\r\n' +
    `${base64}\r\n` +
    `--${boundary}--`;

  const res = await fetch(DRIVE_UPLOAD_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    throw new AppError('SERVER', `Gagal mengunggah foto struk ke Google Drive (${res.status}).`, true);
  }

  const uploaded = (await res.json()) as { id: string; webViewLink?: string };
  return {
    fileId: uploaded.id,
    fileUrl: uploaded.webViewLink ?? `https://drive.google.com/file/d/${uploaded.id}/view`,
  };
}

