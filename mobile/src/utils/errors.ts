/**
 * Application error model. Every service throws AppError so screens can show
 * a clear, human-readable Indonesian message.
 */

export type AppErrorCode =
  | 'NETWORK'
  | 'NOT_AUTHENTICATED'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'GOOGLE_NOT_CONNECTED'
  | 'GOOGLE_AUTH_EXPIRED'
  | 'SHEET_NO_ACCESS'
  | 'SHEET_READ_ONLY'
  | 'SHEET_NOT_FOUND'
  | 'SHEET_INVALID_STRUCTURE'
  | 'RATE_LIMITED'
  | 'SERVER'
  | 'UNKNOWN';

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly retryable: boolean;

  constructor(code: AppErrorCode, message: string, retryable = false) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.retryable = retryable;
  }
}

/** Normalises any thrown value into an AppError. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof TypeError && /network|fetch/i.test(error.message)) {
    return new AppError('NETWORK', 'Tidak ada koneksi internet. Data tetap tersimpan di perangkat.', true);
  }
  if (error instanceof Error) return new AppError('UNKNOWN', error.message || 'Terjadi kesalahan.', false);
  return new AppError('UNKNOWN', 'Terjadi kesalahan yang tidak diketahui.');
}

/** Returns a user-facing message for any error. */
export function errorMessage(error: unknown): string {
  return toAppError(error).message;
}

/** Maps Supabase RPC exception codes (raised in SQL) to friendly messages. */
const RPC_MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: 'Sesi Anda berakhir. Silakan masuk kembali.',
  FORBIDDEN: 'Anda tidak memiliki izin untuk tindakan ini.',
  PROFILE_REQUIRED: 'Lengkapi biodata terlebih dahulu.',
  INVITATION_NOT_FOUND: 'Kode undangan tidak ditemukan. Periksa kembali kodenya.',
  INVITATION_INACTIVE: 'Kode undangan sudah tidak aktif.',
  INVITATION_EXPIRED: 'Kode undangan sudah kedaluwarsa. Minta kode baru ke owner.',
  INVITATION_EXHAUSTED: 'Kode undangan sudah mencapai batas penggunaan.',
  REMOVED_BY_OWNER: 'Anda telah dikeluarkan dari keluarga ini. Hubungi owner untuk bergabung kembali.',
  PERSONAL_WORKSPACE_CANNOT_INVITE: 'Workspace personal tidak dapat mengundang anggota.',
  REQUEST_NOT_FOUND: 'Permintaan tidak ditemukan.',
  REQUEST_ALREADY_DECIDED: 'Permintaan ini sudah diproses.',
  MEMBER_NOT_FOUND: 'Anggota tidak ditemukan.',
  CANNOT_CHANGE_OWNER: 'Status owner tidak dapat diubah.',
  OWNER_CANNOT_LEAVE: 'Owner tidak dapat keluar dari keluarganya sendiri.',
  INVALID_STATUS: 'Status tidak valid.',
  INVALID_ROLE: 'Role tidak valid.',
  WHATSAPP_ALREADY_REGISTERED:
    'Nomor WhatsApp ini sudah terdaftar pada akun lain (1 nomor WA hanya untuk 1 akun).',
  DEVICE_ALREADY_REGISTERED:
    'Perangkat ini sudah terhubung dengan akun lain (1 perangkat hanya diizinkan untuk 1 akun).',
  ACCOUNT_LOCKED_TO_OTHER_DEVICE:
    'Akun ini sudah terikat pada perangkat lain (1 akun hanya diizinkan pada 1 perangkat aktif). Hubungi Admin jika Anda berganti HP.',
  ACCOUNT_SUSPENDED:
    'Akun Anda telah dinonaktifkan oleh Administrator karena pelanggaran kebijakan.',
};

export function fromSupabaseError(error: { message?: string; code?: string } | null): AppError {
  const msg = error?.message ?? '';
  const key = Object.keys(RPC_MESSAGES).find((k) => msg.includes(k));
  if (key) return new AppError(key === 'FORBIDDEN' ? 'FORBIDDEN' : 'VALIDATION', RPC_MESSAGES[key]);
  if (/network|fetch|Failed to fetch/i.test(msg)) {
    return new AppError('NETWORK', 'Tidak dapat terhubung ke server. Periksa koneksi internet.', true);
  }
  if (/Invalid login credentials/i.test(msg)) return new AppError('VALIDATION', 'Email atau kata sandi salah.');
  if (/Email not confirmed/i.test(msg)) {
    return new AppError('VALIDATION', 'Email belum dikonfirmasi. Cek kotak masuk email Anda.');
  }
  if (/already registered/i.test(msg)) return new AppError('VALIDATION', 'Email sudah terdaftar. Silakan masuk.');
  if (/JWT|session/i.test(msg)) return new AppError('NOT_AUTHENTICATED', RPC_MESSAGES.NOT_AUTHENTICATED);
  return new AppError('SERVER', msg || 'Terjadi kesalahan pada server.', true);
}

