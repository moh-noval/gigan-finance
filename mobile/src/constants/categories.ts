import type { CategoryType } from '../entities/finance';

/**
 * Default categories created for every new workspace.
 * Users have full management over all categories (add, edit, icon, color, toggle, archive)
 * via the Category Management screen (`/categories`).
 */
export interface DefaultCategory {
  key: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  // Pemasukan (income)
  { key: 'salary', name: 'Gaji', type: 'income', icon: 'briefcase', color: '#16A34A' },
  { key: 'bonus', name: 'Bonus', type: 'income', icon: 'gift', color: '#22C55E' },
  { key: 'business', name: 'Hasil Usaha', type: 'income', icon: 'storefront', color: '#0EA5E9' },
  { key: 'side', name: 'Pendapatan Tambahan', type: 'income', icon: 'trending-up', color: '#14B8A6' },
  { key: 'present', name: 'Hadiah', type: 'income', icon: 'heart', color: '#EC4899' },
  { key: 'income_other', name: 'Pemasukan Lainnya', type: 'income', icon: 'add-circle', color: '#64748B' },

  // Pengeluaran (expense)
  { key: 'groceries', name: 'Belanja Rumah', type: 'expense', icon: 'cart', color: '#F97316' },
  { key: 'food', name: 'Makanan', type: 'expense', icon: 'restaurant', color: '#EF4444' },
  { key: 'transport', name: 'Transportasi', type: 'expense', icon: 'car', color: '#3B82F6' },
  { key: 'education', name: 'Pendidikan', type: 'expense', icon: 'school', color: '#8B5CF6' },
  { key: 'health', name: 'Kesehatan', type: 'expense', icon: 'medkit', color: '#10B981' },
  { key: 'bills', name: 'Tagihan', type: 'expense', icon: 'receipt', color: '#EAB308' },
  { key: 'entertainment', name: 'Hiburan', type: 'expense', icon: 'game-controller', color: '#D946EF' },
  { key: 'expense_other', name: 'Pengeluaran Lainnya', type: 'expense', icon: 'ellipsis-horizontal-circle', color: '#64748B' },

  // Goals (tujuan keuangan, tabungan anak, dana darurat, dll.)
  { key: 'goal_personal', name: 'Tabungan Pribadi', type: 'goal', icon: 'wallet', color: '#0F766E' },
  { key: 'goal_child', name: 'Tabungan Anak', type: 'goal', icon: 'happy', color: '#F59E0B' },
  { key: 'goal_education', name: 'Dana Pendidikan', type: 'goal', icon: 'library', color: '#6366F1' },
  { key: 'goal_holiday', name: 'Dana Liburan', type: 'goal', icon: 'airplane', color: '#06B6D4' },
  { key: 'goal_emergency', name: 'Dana Darurat', type: 'goal', icon: 'shield-checkmark', color: '#DC2626' },
  { key: 'goal_general', name: 'Tujuan Keuangan Lainnya', type: 'goal', icon: 'flag', color: '#7C3AED' },
];

/** Icon choices offered in the category form. */
export const CATEGORY_ICONS: readonly string[] = [
  'briefcase', 'gift', 'storefront', 'trending-up', 'heart', 'add-circle', 'cart', 'restaurant',
  'car', 'school', 'medkit', 'receipt', 'game-controller', 'wallet', 'happy', 'library', 'airplane',
  'shield-checkmark', 'flag', 'home', 'cafe', 'shirt', 'phone-portrait', 'wifi', 'flash', 'water',
  'paw', 'barbell', 'film', 'book', 'bus', 'bicycle', 'construct', 'people', 'card', 'cash',
];

export const CATEGORY_COLORS: readonly string[] = [
  '#16A34A', '#22C55E', '#14B8A6', '#0EA5E9', '#3B82F6', '#6366F1', '#8B5CF6', '#D946EF',
  '#EC4899', '#EF4444', '#F97316', '#F59E0B', '#EAB308', '#10B981', '#0F766E', '#64748B',
];

export const CATEGORY_TYPE_LABEL: Record<CategoryType, string> = {
  income: 'Pemasukan',
  expense: 'Pengeluaran',
  goal: 'Goals',
  saving: 'Goals',
  other: 'Lainnya',
};
