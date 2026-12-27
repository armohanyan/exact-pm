import type { Currency } from '../enums';

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const round4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000;
export const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + (Number(b) || 0), 0);

/**
 * Converts an amount into the project base currency (Ֆ-27).
 * `rate` is the stored rate of the transaction's currency expressed in AMD per 1 unit;
 * `baseRate` is the same for the base currency on that day.
 */
export function toBase(amount: number, currency: Currency, base: Currency, rate: number, baseRate: number): number {
  if (currency === base) return amount;
  if (!rate || !baseRate) return amount;
  return round2((amount * rate) / baseRate);
}

/** Safe evaluation of a quantity formula such as "217*1.1" or "(12+4)*3.5" (Ծ-7). Returns null if invalid. */
export function evalQtyFormula(formula: string | null | undefined): number | null {
  if (!formula) return null;
  const f = formula.replace(/×/g, '*').replace(/,/g, '.').replace(/\s+/g, '');
  if (!/^[0-9+\-*/().]+$/.test(f)) return null;
  // tiny recursive-descent parser — no eval()
  let i = 0;
  const peek = () => f[i];
  const num = (): number => {
    if (peek() === '(') {
      i++;
      const v = expr();
      if (peek() !== ')') throw new Error('paren');
      i++;
      return v;
    }
    if (peek() === '-') {
      i++;
      return -num();
    }
    const m = /^\d+(\.\d+)?/.exec(f.slice(i));
    if (!m) throw new Error('num');
    i += m[0].length;
    return Number(m[0]);
  };
  const term = (): number => {
    let v = num();
    while (peek() === '*' || peek() === '/') {
      const op = f[i++];
      const r = num();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const expr = (): number => {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const op = f[i++];
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  try {
    const v = expr();
    if (i !== f.length || !Number.isFinite(v)) return null;
    return round4(v);
  } catch {
    return null;
  }
}
