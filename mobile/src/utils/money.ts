/**
 * Money helpers. All amounts are integer rupiah to avoid floating point errors.
 */

const DEFAULT_LOCALE = 'id-ID';
const DEFAULT_CURRENCY = 'IDR';

/** Formats an integer rupiah amount for display, e.g. 1250000 -> "Rp 1.250.000". */
export function formatMoney(amount: number, locale = DEFAULT_LOCALE, currency = DEFAULT_CURRENCY): string {
  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(Math.round(amount));
  // Normalise non-breaking spaces produced by Intl so tests and layouts are stable.
  return formatted.replace(/\u00a0/g, ' ');
}

/** Short format for charts: 1.250.000 -> "1,3 jt". */
export function formatMoneyShort(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)} rb`;
  return `${sign}${abs}`;
}

/**
 * Parses user input such as "Rp 1.250.000" or "1250000" into integer rupiah.
 * Returns null when the input contains no digits.
 */
export function parseMoneyInput(input: string): number | null {
  const digits = input.replace(/[^\d]/g, '');
  if (!digits) return null;
  const value = Number.parseInt(digits, 10);
  return Number.isSafeInteger(value) ? value : null;
}

/** Formats raw digits with thousand separators while typing: "1250000" -> "1.250.000". */
export function formatMoneyInput(input: string): string {
  const value = parseMoneyInput(input);
  if (value === null) return '';
  return new Intl.NumberFormat(DEFAULT_LOCALE, { maximumFractionDigits: 0 }).format(value).replace(/\u00a0/g, ' ');
}

/** Safe integer sum. */
export function sumAmounts(values: readonly number[]): number {
  return values.reduce((acc, v) => acc + Math.round(v), 0);
}

/** Percentage 0..100 (clamped), returns 0 when target is not positive. */
export function progressPercent(current: number, target: number): number {
  if (target <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((current / target) * 100)));
}

