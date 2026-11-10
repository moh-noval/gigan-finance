import { z } from 'zod';
import { isValidDateKey } from './date';

/**
 * Zod validation schemas used across all forms in the application.
 * Ensures every user input is validated before reaching repositories or APIs.
 */

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email wajib diisi.').email('Format email tidak valid.'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.'),
});

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.startsWith('08')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter.')
    .max(120, 'Nama lengkap maksimal 120 karakter.'),
  whatsappNumber: z
    .string()
    .trim()
    .transform(normalizeWhatsAppNumber)
    .refine((v) => /^628[0-9]{7,13}$/.test(v), 'Nomor WhatsApp tidak valid (contoh: 081234567890).'),
  province: z.string().trim().min(2, 'Provinsi / Daerah wajib dipilih.'),
  city: z.string().trim().min(2, 'Kota / Kabupaten wajib dipilih.'),
  address: z
    .string()
    .trim()
    .min(5, 'Alamat lengkap minimal 5 karakter.')
    .max(500, 'Alamat lengkap maksimal 500 karakter.'),
  email: z.string().trim().min(1, 'Email wajib diisi.').email('Format email tidak valid.'),
  password: z.string().min(8, 'Kata sandi wajib minimal 8 karakter.'),
  acceptTerms: z.literal(true, {
    message: 'Anda wajib menyetujui Kebijakan Privasi & Ketentuan Layanan.',
  }),
});

export const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter.')
    .max(120, 'Nama lengkap maksimal 120 karakter.'),
  whatsappNumber: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? normalizeWhatsAppNumber(v) : ''))
    .refine((v) => !v || /^628[0-9]{7,13}$/.test(v), 'Format Nomor WhatsApp tidak valid.'),
  province: z.string().trim().optional(),
  city: z.string().trim().optional(),
  address: z
    .string()
    .trim()
    .min(5, 'Alamat lengkap minimal 5 karakter.')
    .max(500, 'Alamat lengkap maksimal 500 karakter.'),
});

export const transactionInputSchema = z.object({
  type: z.enum([
    'income',
    'expense',
    'saving_deposit',
    'saving_withdrawal',
    'goal_contribution',
    'goal_withdrawal',
  ]),
  amount: z
    .number({ message: 'Nominal wajib berupa angka.' })
    .int('Nominal harus bilangan bulat Rupiah.')
    .positive('Nominal harus lebih dari Rp 0.')
    .max(1_000_000_000_000, 'Nominal terlalu besar.'),
  categoryId: z.string().nullable(),
  transactionDate: z.string().refine(isValidDateKey, 'Tanggal transaksi tidak valid (YYYY-MM-DD).'),
  description: z.string().trim().max(300, 'Deskripsi maksimal 300 karakter.'),
  savingId: z.string().nullable().optional(),
  goalId: z.string().nullable().optional(),
  receiptUrl: z.string().nullable().optional(),
});

export const categoryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama kategori minimal 2 karakter.')
    .max(60, 'Nama kategori maksimal 60 karakter.'),
  type: z.enum(['income', 'expense', 'saving', 'goal', 'other']),
  icon: z.string().trim().min(1, 'Pilih ikon kategori.'),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Warna kategori tidak valid.'),
  isActive: z.boolean(),
});

export const goalInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama tujuan minimal 2 karakter.')
    .max(80, 'Nama tujuan maksimal 80 karakter.'),
  targetAmount: z
    .number()
    .int()
    .positive('Target nominal harus lebih dari Rp 0.')
    .max(1_000_000_000_000, 'Target terlalu besar.'),
  initialAmount: z.number().int().min(0, 'Saldo awal tidak boleh negatif.'),
  startDate: z.string().refine(isValidDateKey, 'Tanggal mulai tidak valid.'),
  targetDate: z
    .string()
    .nullable()
    .refine((v) => !v || isValidDateKey(v), 'Target tanggal tidak valid.'),
  categoryId: z.string().nullable(),
  description: z.string().trim().max(300, 'Deskripsi maksimal 300 karakter.'),
  status: z.enum(['active', 'achieved', 'cancelled']).default('active'),
});

export const savingInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama tabungan minimal 2 karakter.')
    .max(80, 'Nama tabungan maksimal 80 karakter.'),
  targetAmount: z.number().int().min(0, 'Target tidak boleh negatif.'),
  initialAmount: z.number().int().min(0, 'Saldo awal tidak boleh negatif.'),
  ownerLabel: z.string().trim().max(60, 'Label pemilik maksimal 60 karakter.'),
  description: z.string().trim().max(300, 'Deskripsi maksimal 300 karakter.'),
});

export const familyNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama keluarga minimal 2 karakter.')
    .max(80, 'Nama keluarga maksimal 80 karakter.'),
});

export const invitationCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, 'Kode undangan minimal 6 karakter.')
    .max(16, 'Kode undangan maksimal 16 karakter.'),
});
