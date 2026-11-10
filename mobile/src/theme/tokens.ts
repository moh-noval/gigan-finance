/**
 * Design tokens. Deep green primary conveys trust; green = income, coral = expense.
 */
export interface ThemeColors {
  primary: string;
  primaryDark: string;
  primarySoft: string;
  onPrimary: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  saving: string;
  savingSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  skeleton: string;
  overlay: string;
}

export const lightColors: ThemeColors = {
  primary: '#0F766E',
  primaryDark: '#115E59',
  primarySoft: '#CCFBF1',
  onPrimary: '#FFFFFF',
  background: '#F4F7F6',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF2F1',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#64748B',
  income: '#16A34A',
  incomeSoft: '#DCFCE7',
  expense: '#E11D48',
  expenseSoft: '#FFE4E6',
  saving: '#2563EB',
  savingSoft: '#DBEAFE',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  info: '#0369A1',
  infoSoft: '#E0F2FE',
  skeleton: '#E2E8F0',
  overlay: 'rgba(15, 23, 42, 0.45)',
};

export const darkColors: ThemeColors = {
  primary: '#2DD4BF',
  primaryDark: '#14B8A6',
  primarySoft: '#134E4A',
  onPrimary: '#042F2E',
  background: '#0B1120',
  surface: '#111827',
  surfaceAlt: '#1F2937',
  border: '#1F2937',
  text: '#F1F5F9',
  textMuted: '#94A3B8',
  income: '#4ADE80',
  incomeSoft: '#14532D',
  expense: '#FB7185',
  expenseSoft: '#4C0519',
  saving: '#60A5FA',
  savingSoft: '#1E3A8A',
  warning: '#FBBF24',
  warningSoft: '#451A03',
  danger: '#F87171',
  dangerSoft: '#450A0A',
  info: '#38BDF8',
  infoSoft: '#0C4A6E',
  skeleton: '#1F2937',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;
export const fontSize = { xs: 11, sm: 13, md: 15, lg: 17, xl: 20, xxl: 26, display: 32 } as const;

