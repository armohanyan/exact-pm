import { round2, sum } from './money';

/** One material norm inside a unit rate: `norm` units of material per 1 unit of work. */
export interface MaterialNorm {
  materialId: string;
  norm: number;
  price: number; // single material price (Ֆ-10)
}

/** Unit-rate components (Ֆ-7): labour, materials, machinery. */
export interface UnitRateInput {
  laborCost: number; // per unit of work
  machineCost: number; // per unit of work
  materials: MaterialNorm[];
  /** Explicit material cost per unit used when the rate has no material norms (e.g. imported lump value). */
  materialCostOverride?: number | null;
  contractPrice?: number | null; // contract (selling) price per unit — Ֆ-6
}

export interface ProjectMarkups {
  materialFactor: number; // Ֆ-8, e.g. 1.02 for waste / transport
  overheadPct: number;
  profitPct: number;
  contingencyPct: number;
  vatPct: number;
}

export const DEFAULT_MARKUPS: ProjectMarkups = { materialFactor: 1, overheadPct: 0, profitPct: 0, contingencyPct: 0, vatPct: 20 };

/** Ֆ-8: material value = norm × price × factor. */
export function materialCostPerUnit(rate: UnitRateInput, factor: number): number {
  if (rate.materials.length === 0) return round2((rate.materialCostOverride ?? 0) * 1);
  return round2(sum(rate.materials.map((m) => m.norm * m.price)) * (factor || 1));
}

/** Cost price (ինքնարժեք) of one unit of work, split in three parts (Ֆ-7). */
export function unitCost(rate: UnitRateInput, factor: number) {
  const material = materialCostPerUnit(rate, factor);
  const labor = round2(rate.laborCost || 0);
  const machine = round2(rate.machineCost || 0);
  return { labor, material, machine, total: round2(labor + material + machine) };
}

export interface EstimateLineInput {
  id: string;
  qty: number;
  /** Frozen contract unit price (Ֆ-5); null = not priced (Ֆ-3). */
  contractUnitPrice: number | null;
  /** Frozen cost-price breakdown per unit; null = not priced. */
  costUnit: { labor: number; material: number; machine: number } | null;
}

export interface EstimateLineResult {
  id: string;
  priced: boolean;
  contractAmount: number;
  cost: { labor: number; material: number; machine: number; total: number };
}

export function estimateLine(l: EstimateLineInput): EstimateLineResult {
  const q = Number(l.qty) || 0;
  const cu = l.costUnit;
  const labor = round2(q * (cu?.labor ?? 0));
  const material = round2(q * (cu?.material ?? 0));
  const machine = round2(q * (cu?.machine ?? 0));
  return {
    id: l.id,
    priced: l.contractUnitPrice != null || cu != null,
    contractAmount: round2(q * (l.contractUnitPrice ?? 0)),
    cost: { labor, material, machine, total: round2(labor + material + machine) },
  };
}

/** Ֆ-9: overhead, profit, contingency and VAT are added one after another. */
export function applyMarkups(direct: number, m: ProjectMarkups) {
  const overhead = round2(direct * (m.overheadPct / 100));
  const afterOverhead = direct + overhead;
  const profit = round2(afterOverhead * (m.profitPct / 100));
  const afterProfit = afterOverhead + profit;
  const contingency = round2(afterProfit * (m.contingencyPct / 100));
  const beforeVat = afterProfit + contingency;
  const vat = round2(beforeVat * (m.vatPct / 100));
  return { direct: round2(direct), overhead, profit, contingency, beforeVat: round2(beforeVat), vat, total: round2(beforeVat + vat) };
}

export function estimateTotals(lines: EstimateLineInput[], m: ProjectMarkups) {
  const res = lines.map(estimateLine);
  const contractDirect = sum(res.map((r) => r.contractAmount));
  const cost = {
    labor: round2(sum(res.map((r) => r.cost.labor))),
    material: round2(sum(res.map((r) => r.cost.material))),
    machine: round2(sum(res.map((r) => r.cost.machine))),
  };
  return {
    lines: res,
    unpriced: res.filter((r) => !r.priced).map((r) => r.id), // Ֆ-3 — flagged, never ignored silently
    contract: applyMarkups(contractDirect, m),
    cost: { ...cost, total: round2(cost.labor + cost.material + cost.machine) },
  };
}
