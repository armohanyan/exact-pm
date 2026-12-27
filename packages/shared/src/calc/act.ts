import { applyMarkups, type ProjectMarkups } from './estimate';
import { round2, sum } from './money';

/**
 * Monthly act (կատարողական) — mirrors today's Excel form ("Կատարողականի ձևը"):
 *  Contract (qty, unit price, total) · Current month (qty, total) · Since start (qty, total) · Remainder (qty, total).
 * The user enters only the current-month quantity; everything else is computed.
 */
export interface ActLineInput {
  boqItemId: string;
  code: string;
  name: string;
  unit: string;
  building: string;
  workPackage: string;
  contractQty: number;
  unitPrice: number;
  prevQty: number; // approved cumulative quantity before this act
  currentQty: number;
}

export interface ActDeductions {
  advanceRecoveryPct: number; // % of the act amount withheld to recover the advance (Ֆ-12)
  advanceRemaining: number; // how much advance is still unrecovered (cap)
  retentionPct: number;
  other: number;
}

export function computeAct(lines: ActLineInput[], markups: ProjectMarkups, ded: ActDeductions) {
  const rows = lines.map((l) => {
    const cumQty = l.prevQty + l.currentQty;
    return {
      ...l,
      contractTotal: round2(l.contractQty * l.unitPrice),
      currentTotal: round2(l.currentQty * l.unitPrice),
      cumQty,
      cumTotal: round2(cumQty * l.unitPrice),
      remainQty: round2(l.contractQty - cumQty),
      remainTotal: round2((l.contractQty - cumQty) * l.unitPrice),
      overContract: cumQty > l.contractQty + 1e-9, // needs an approved change request
    };
  });
  // Group by building → work package with subtotals.
  const groups = new Map<string, Map<string, typeof rows>>();
  for (const r of rows) {
    if (!groups.has(r.building)) groups.set(r.building, new Map());
    const g = groups.get(r.building)!;
    g.set(r.workPackage, [...(g.get(r.workPackage) ?? []), r]);
  }
  const grouped = [...groups.entries()].map(([building, pk]) => ({
    building,
    subtotal: round2(sum([...pk.values()].flat().map((r) => r.currentTotal))),
    packages: [...pk.entries()].map(([workPackage, rs]) => ({ workPackage, rows: rs, subtotal: round2(sum(rs.map((r) => r.currentTotal))) })),
  }));
  const direct = round2(sum(rows.map((r) => r.currentTotal)));
  const m = applyMarkups(direct, markups);
  const advance = round2(Math.min(ded.advanceRemaining, m.total * (ded.advanceRecoveryPct / 100)));
  const retention = round2(m.total * (ded.retentionPct / 100));
  const deductions = round2(advance + retention + (ded.other || 0));
  return {
    rows,
    grouped,
    totals: { ...m, advance, retention, otherDeductions: ded.other || 0, deductions, payable: round2(m.total - deductions) },
    overContract: rows.filter((r) => r.overContract).map((r) => r.boqItemId),
  };
}
