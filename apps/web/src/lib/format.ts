import i18n from 'i18next';
import type { Traffic } from '@exact/shared';

const intlLocale = () => ({ hy: 'hy-AM', ru: 'ru-RU', en: 'en-GB' })[i18n.language as 'hy' | 'ru' | 'en'] ?? 'en-GB';

export const CURRENCY_SYMBOL: Record<string, string> = { AMD: '֏', USD: '$', EUR: '€', RUB: '₽' };

/** 1 234 567 — grouping without decimals unless needed. */
export function fmtNum(n: number | null | undefined, digits = 2) {
  if (n == null || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: digits }).format(n);
}

export function fmtMoney(n: number | null | undefined, currency = 'AMD', opts: { compact?: boolean } = {}) {
  if (n == null || Number.isNaN(n)) return '—';
  const sym = CURRENCY_SYMBOL[currency] ?? currency;
  if (opts.compact) {
    const a = Math.abs(n);
    const unit = a >= 1e9 ? ['bn', 1e9] : a >= 1e6 ? ['M', 1e6] : a >= 1e3 ? ['K', 1e3] : null;
    if (unit) {
      const label = { hy: { bn: 'մլրդ', M: 'մլն', K: 'հզ' }, ru: { bn: 'млрд', M: 'млн', K: 'тыс' }, en: { bn: 'bn', M: 'M', K: 'K' } }[i18n.language as 'hy'] ?? { bn: 'bn', M: 'M', K: 'K' };
      return `${fmtNum(n / (unit[1] as number), 2)} ${label[unit[0] as 'bn']} ${sym}`;
    }
  }
  return `${fmtNum(n, currency === 'AMD' ? 0 : 2)} ${sym}`;
}

export const fmtPct = (r: number | null | undefined, digits = 1) => (r == null ? '—' : `${fmtNum(r * 100, digits)}%`);

export function fmtDate(d: string | null | undefined) {
  if (!d) return '—';
  const [y, m, day] = d.slice(0, 10).split('-');
  return `${day}.${m}.${y}`;
}
export function fmtDateTime(d: string | null | undefined) {
  if (!d) return '—';
  const x = new Date(d);
  return `${fmtDate(x.toISOString())} ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
}
export function fmtMonth(mk: string) {
  const [y, m] = mk.split('-').map(Number);
  return new Intl.DateTimeFormat(intlLocale(), { month: 'short', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/** Վ-14 colours. */
export const trafficClass: Record<Traffic, string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  yellow: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  red: 'bg-rose-50 text-rose-700 ring-rose-600/20',
};
export const trafficDot: Record<Traffic, string> = { green: 'bg-emerald-500', yellow: 'bg-amber-500', red: 'bg-rose-500' };

export const today = () => new Date().toISOString().slice(0, 10);
