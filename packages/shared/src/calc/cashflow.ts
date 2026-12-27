import { addDays, monthKey, monthRange, monthShare } from './calendar';
import { round2 } from './money';

export interface CashBar {
  start: string | null;
  finish: string | null;
  outflow: number; // planned cost of the bar (cost price for contractor, contract value for developer)
  inflow: number; // planned billing (contract value) — contractor projects only
}

export interface CashEntry {
  date: string;
  amount: number; // base currency, positive
  direction: 'in' | 'out';
  planned: boolean;
}

/**
 * Approximate monthly cash flow from estimate + schedule (Ֆ-19), taking into account
 * payment delays and retention (Ֆ-24), plus explicit entries such as loans and sales (Ֆ-25) and actual payments.
 */
export function cashFlow(args: {
  bars: CashBar[];
  entries: CashEntry[];
  from: string;
  to: string;
  paymentDelayDays: number;
  retentionPct: number;
}) {
  const months = monthRange(args.from, args.to);
  const idx = new Map(months.map((m, i) => [m, i]));
  const rows = months.map((m) => ({ month: m, plannedIn: 0, plannedOut: 0, actualIn: 0, actualOut: 0, plannedNet: 0, actualNet: 0, plannedCum: 0, actualCum: 0 }));
  for (const b of args.bars) {
    if (!b.start || !b.finish) continue;
    for (const m of monthRange(b.start, b.finish)) {
      const share = monthShare(b.start, b.finish, m);
      const oi = idx.get(m);
      if (oi != null) rows[oi].plannedOut += b.outflow * share;
      // billing arrives after the month closes + payment delay, minus retention
      const payDate = addDays(`${m}-28`, 3 + args.paymentDelayDays);
      const ii = idx.get(monthKey(payDate));
      if (ii != null) rows[ii].plannedIn += b.inflow * share * (1 - args.retentionPct / 100);
    }
  }
  for (const e of args.entries) {
    const i = idx.get(monthKey(e.date));
    if (i == null) continue;
    const key = `${e.planned ? 'planned' : 'actual'}${e.direction === 'in' ? 'In' : 'Out'}` as 'plannedIn' | 'plannedOut' | 'actualIn' | 'actualOut';
    rows[i][key] += e.amount;
  }
  let pc = 0;
  let ac = 0;
  for (const r of rows) {
    r.plannedIn = round2(r.plannedIn);
    r.plannedOut = round2(r.plannedOut);
    r.actualIn = round2(r.actualIn);
    r.actualOut = round2(r.actualOut);
    r.plannedNet = round2(r.plannedIn - r.plannedOut);
    r.actualNet = round2(r.actualIn - r.actualOut);
    pc += r.plannedNet;
    ac += r.actualNet;
    r.plannedCum = round2(pc);
    r.actualCum = round2(ac);
  }
  return rows;
}

export type CashFlowRow = ReturnType<typeof cashFlow>[number];
