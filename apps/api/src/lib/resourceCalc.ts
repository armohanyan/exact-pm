/**
 * Resource computations (Ռ-*):
 *  - demand: BOQ qty × unit-rate norms (man-hours, machine-hours, material norms) spread over the segment dates by month (Ռ-1, Ժ-4) —
 *    recomputed on every request, so moving dates in the schedule moves the demand automatically;
 *  - stock balances with weighted average price (Ռ-3), available quantity checks (stock never negative, Ռ-4);
 *  - planned vs issued material per package (Ռ-6) and the norm-based write-off (Ռ-8).
 */
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { monthRange, monthShare, plannedFraction, round2, round4, toBase, workdaysBetween, monthEnd, type Currency } from '@exact/shared';
import { db } from '../db/client';
import { fxRates, materials, stockMoves, unitRateMaterials, unitRates, warehouses } from '../db/schema';
import type { ProjectCtx, ProjectRow } from './access';
import { calendarOf } from './projectData';
import { isOwnPackage, loadScheduleModel, type ScheduleModel } from './scheduleCalc';

export const UNSCHEDULED = 'unscheduled';

/** AMD per 1 unit of `currency` on or before `date` (Ֆ-27). AMD → 1. null when unknown. */
export async function fxRateOn(currency: string, date: string): Promise<number | null> {
  if (currency === 'AMD') return 1;
  const [r] = await db
    .select()
    .from(fxRates)
    .where(and(eq(fxRates.currency, currency), sql`${fxRates.date} <= ${date}`))
    .orderBy(desc(fxRates.date))
    .limit(1);
  return r?.rate ?? null;
}

/** Converts an amount given in `currency` with a stored rate (AMD per unit) to the project currency. */
export async function toProjectCurrency(project: ProjectRow, amount: number, currency: string, rate: number, date: string) {
  if (currency === project.currency) return round2(amount);
  const baseRate = await fxRateOn(project.currency, date);
  return toBase(amount, currency as Currency, project.currency as Currency, rate, baseRate ?? 1);
}

/** Base (norm-base) price of a material expressed in the project currency — the "estimate price" of Ֆ-20/Ֆ-22. */
export async function basePriceInProject(project: ProjectRow, mat: { price: number; currency: string }, date: string) {
  if (mat.currency === project.currency) return mat.price;
  const r = await fxRateOn(mat.currency, date);
  return toProjectCurrency(project, mat.price, mat.currency, r ?? 1, date);
}

/** Rates, norms and materials referenced by the given BOQ lines. */
async function ratesFor(rateIds: string[]) {
  const rates = rateIds.length ? await db.select().from(unitRates).where(inArray(unitRates.id, rateIds)) : [];
  const norms = rateIds.length ? await db.select().from(unitRateMaterials).where(inArray(unitRateMaterials.rateId, rateIds)) : [];
  const matIds = [...new Set(norms.map((n) => n.materialId))];
  const mats = matIds.length ? await db.select().from(materials).where(inArray(materials.id, matIds)) : [];
  return { rateById: new Map(rates.map((r) => [r.id, r])), norms, matById: new Map(mats.map((m) => [m.id, m])) };
}

type Bucket = Record<string, number>;
const add = (b: Bucket, k: string, v: number) => {
  if (v) b[k] = (b[k] ?? 0) + v;
};

/** Distributes a quantity over the months of [start, finish] (calendar-day linear, same as cash flow). */
function spread(total: number, start: string | null, finish: string | null, into: Bucket) {
  if (!total) return;
  if (!start || !finish) return add(into, UNSCHEDULED, total);
  for (const mk of monthRange(start, finish)) add(into, mk, total * monthShare(start, finish, mk));
}

/**
 * Ռ-1 demand of the project. `visible` limits to packages the viewer may see (Կղ-7: contractors see their own).
 * Every number is derived from BOQ qty × norms and the CURRENT schedule dates (Ժ-4).
 */
export async function computeDemand(project: ProjectRow, opts: { packageFilter?: (pkg: { id: string; partyId: string | null }) => boolean; model?: ScheduleModel } = {}) {
  const m = opts.model ?? (await loadScheduleModel(project.id));
  const lines = m.lines.filter((l) => !opts.packageFilter || opts.packageFilter(l.pkg));
  const { rateById, norms, matById } = await ratesFor([...new Set(lines.map((l) => l.item.rateId).filter(Boolean) as string[])]);
  const normsByRate = new Map<string, typeof norms>();
  for (const n of norms) normsByRate.set(n.rateId, [...(normsByRate.get(n.rateId) ?? []), n]);

  const labor: Bucket = {};
  const machine: Bucket = {};
  const matBuckets = new Map<string, Bucket>();
  const outLines = [];
  for (const l of lines) {
    const rate = l.item.rateId ? rateById.get(l.item.rateId) : undefined;
    const segQtyTotal = l.segs.reduce((a, s) => a + (s.qty || 0), 0);
    const lineLabor: Bucket = {};
    const lineMachine: Bucket = {};
    const lineMats = new Map<string, number>();
    for (const s of l.segs) {
      const q = segQtyTotal > 0 ? s.qty || 0 : l.item.qty / Math.max(1, l.segs.length);
      if (!rate || !q) continue;
      spread(q * (rate.laborHours ?? 0), s.effStart, s.effFinish, lineLabor);
      spread(q * (rate.machineHours ?? 0), s.effStart, s.effFinish, lineMachine);
      for (const n of normsByRate.get(rate.id) ?? []) {
        if (!matBuckets.has(n.materialId)) matBuckets.set(n.materialId, {});
        spread(q * n.norm, s.effStart, s.effFinish, matBuckets.get(n.materialId)!);
        lineMats.set(n.materialId, (lineMats.get(n.materialId) ?? 0) + q * n.norm);
      }
    }
    for (const [k, v] of Object.entries(lineLabor)) add(labor, k, v);
    for (const [k, v] of Object.entries(lineMachine)) add(machine, k, v);
    const sumB = (b: Bucket) => Object.values(b).reduce((a, x) => a + x, 0);
    outLines.push({
      boqItemId: l.item.id,
      code: l.item.code,
      name: l.item.name,
      unit: l.item.unit,
      qty: l.item.qty,
      packageId: l.pkg.id,
      packageCode: l.pkg.code,
      packageName: l.pkg.name,
      start: l.segs.map((s) => s.effStart).filter(Boolean).sort()[0] ?? null,
      finish: l.segs.map((s) => s.effFinish).filter(Boolean).sort().at(-1) ?? null,
      hasRate: !!rate,
      laborHours: round2(sumB(lineLabor)),
      machineHours: round2(sumB(lineMachine)),
      laborByMonth: roundBucket(lineLabor),
      machineByMonth: roundBucket(lineMachine),
      materials: [...lineMats.entries()].map(([materialId, qty]) => {
        const mat = matById.get(materialId)!;
        return { materialId, code: mat.code, name: mat.name, unit: mat.unit, qty: round4(qty), price: mat.price, cost: round2(qty * mat.price) };
      }),
    });
  }

  const allKeys = new Set<string>([...Object.keys(labor), ...Object.keys(machine), ...[...matBuckets.values()].flatMap((b) => Object.keys(b))]);
  allKeys.delete(UNSCHEDULED);
  const sorted = [...allKeys].sort();
  const months = sorted.length ? monthRange(sorted[0], sorted.at(-1)!) : [];
  const cal = calendarOf(project);
  const workdays = Object.fromEntries(months.map((mk) => [mk, workdaysBetween(`${mk}-01`, monthEnd(mk), cal)]));
  const workers = Object.fromEntries(months.map((mk) => [mk, round2((labor[mk] ?? 0) / (8 * Math.max(1, workdays[mk])))]));
  const mats = [...matBuckets.entries()]
    .map(([id, b]) => {
      const mat = matById.get(id)!;
      const total = Object.values(b).reduce((a, x) => a + x, 0);
      return {
        materialId: id,
        code: mat.code,
        name: mat.name,
        unit: mat.unit,
        price: mat.price,
        total: round4(total),
        cost: round2(total * mat.price),
        byMonth: roundBucket(b, 4),
        costByMonth: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, round2(v * mat.price)])),
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
  const materialCostByMonth: Bucket = {};
  for (const mt of mats) for (const [k, v] of Object.entries(mt.costByMonth)) add(materialCostByMonth, k, v);
  return {
    months,
    workdays,
    labor: { total: round2(Object.values(labor).reduce((a, x) => a + x, 0)), byMonth: roundBucket(labor), workers },
    machine: { total: round2(Object.values(machine).reduce((a, x) => a + x, 0)), byMonth: roundBucket(machine) },
    materials: mats,
    materialCostByMonth: roundBucket(materialCostByMonth),
    materialCostTotal: round2(mats.reduce((a, x) => a + x.cost, 0)),
    lines: outLines,
  };
}
export type Demand = Awaited<ReturnType<typeof computeDemand>>;

const roundBucket = (b: Bucket, d = 2) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, d === 4 ? round4(v) : round2(v)]));

/**
 * Planned material per package × material: total (qty × norm) and planned-to-date (by the schedule at the data date).
 * Key `${packageId}|${materialId}`.
 */
export async function plannedMaterial(project: ProjectRow, dataDate: string, model?: ScheduleModel) {
  const m = model ?? (await loadScheduleModel(project.id));
  const { rateById, norms } = await ratesFor([...new Set(m.lines.map((l) => l.item.rateId).filter(Boolean) as string[])]);
  const out = new Map<string, { packageId: string; materialId: string; planned: number; plannedToDate: number; byItem: Map<string, number> }>();
  for (const l of m.lines) {
    const rate = l.item.rateId ? rateById.get(l.item.rateId) : undefined;
    if (!rate) continue;
    const segQtyTotal = l.segs.reduce((a, s) => a + (s.qty || 0), 0);
    for (const n of norms.filter((x) => x.rateId === rate.id)) {
      const key = `${l.pkg.id}|${n.materialId}`;
      if (!out.has(key)) out.set(key, { packageId: l.pkg.id, materialId: n.materialId, planned: 0, plannedToDate: 0, byItem: new Map() });
      const o = out.get(key)!;
      o.planned += l.item.qty * n.norm;
      o.byItem.set(l.item.id, (o.byItem.get(l.item.id) ?? 0) + l.item.qty * n.norm);
      for (const s of l.segs) {
        const q = segQtyTotal > 0 ? s.qty || 0 : l.item.qty / Math.max(1, l.segs.length);
        o.plannedToDate += q * n.norm * plannedFraction(s.effStart, s.effFinish, dataDate);
      }
    }
  }
  return out;
}

/** Issued quantity per package × material (approved and pending separately). Key `${packageId}|${materialId}`. */
export async function issuedByPackage(projectId: string) {
  const rows = await db
    .select({ packageId: stockMoves.packageId, materialId: stockMoves.materialId, status: stockMoves.status, qty: sql<number>`sum(${stockMoves.qty})`.mapWith(Number), value: sql<number>`sum(${stockMoves.qty} * ${stockMoves.unitPrice})`.mapWith(Number) })
    .from(stockMoves)
    .where(and(eq(stockMoves.projectId, projectId), eq(stockMoves.type, 'out')))
    .groupBy(stockMoves.packageId, stockMoves.materialId, stockMoves.status);
  const out = new Map<string, { approved: number; pending: number; value: number }>();
  for (const r of rows) {
    if (!r.packageId) continue;
    const k = `${r.packageId}|${r.materialId}`;
    if (!out.has(k)) out.set(k, { approved: 0, pending: 0, value: 0 });
    const o = out.get(k)!;
    if (r.status === 'approved') {
      o.approved += r.qty;
      o.value += r.value;
    } else if (r.status === 'pending') o.pending += r.qty;
  }
  return out;
}

export interface Balance {
  warehouseId: string;
  materialId: string;
  inQty: number;
  outQty: number;
  pendingOut: number;
  balance: number;
  available: number;
  avgPrice: number;
  value: number;
}

/**
 * Ռ-3 stock per warehouse × material. Balance = approved receipts − approved issues ± adjustments;
 * available = balance − pending issues (reserved). Average price = weighted average of receipts.
 */
export async function stockBalances(projectId: string, filter: { warehouseId?: string; materialId?: string } = {}) {
  const conds = [eq(stockMoves.projectId, projectId)];
  if (filter.warehouseId) conds.push(eq(stockMoves.warehouseId, filter.warehouseId));
  if (filter.materialId) conds.push(eq(stockMoves.materialId, filter.materialId));
  const rows = await db
    .select({
      warehouseId: stockMoves.warehouseId,
      materialId: stockMoves.materialId,
      type: stockMoves.type,
      status: stockMoves.status,
      qty: sql<number>`sum(${stockMoves.qty})`.mapWith(Number),
      value: sql<number>`sum(${stockMoves.qty} * ${stockMoves.unitPrice})`.mapWith(Number),
    })
    .from(stockMoves)
    .where(and(...conds))
    .groupBy(stockMoves.warehouseId, stockMoves.materialId, stockMoves.type, stockMoves.status);
  const map = new Map<string, Balance & { inValue: number }>();
  for (const r of rows) {
    const k = `${r.warehouseId}|${r.materialId}`;
    if (!map.has(k)) map.set(k, { warehouseId: r.warehouseId, materialId: r.materialId, inQty: 0, outQty: 0, pendingOut: 0, balance: 0, available: 0, avgPrice: 0, value: 0, inValue: 0 });
    const b = map.get(k)!;
    if (r.status === 'rejected') continue;
    if (r.type === 'in' && r.status === 'approved') {
      b.inQty += r.qty;
      b.inValue += r.value;
    } else if (r.type === 'out' && r.status === 'approved') b.outQty += r.qty;
    else if (r.type === 'out' && r.status === 'pending') b.pendingOut += r.qty;
    else if (r.type === 'adjust' && r.status === 'approved') b.inQty += r.qty;
  }
  return [...map.values()].map(({ inValue, ...b }) => {
    const balance = round4(b.inQty - b.outQty);
    const avgPrice = b.inQty > 0 ? round2(inValue / b.inQty) : 0;
    return { ...b, inQty: round4(b.inQty), outQty: round4(b.outQty), pendingOut: round4(b.pendingOut), balance, available: round4(balance - b.pendingOut), avgPrice, value: round2(balance * avgPrice) };
  });
}

export async function balanceOf(projectId: string, warehouseId: string, materialId: string) {
  const [b] = await stockBalances(projectId, { warehouseId, materialId });
  return b ?? { warehouseId, materialId, inQty: 0, outQty: 0, pendingOut: 0, balance: 0, available: 0, avgPrice: 0, value: 0 };
}

/** Ռ-6 warning: cumulative issued (approved + pending + this one) above planned qty × norm for the package. */
export async function overPlanWarning(project: ProjectRow, dataDate: string, packageId: string, materialId: string, extraQty: number) {
  const planned = (await plannedMaterial(project, dataDate)).get(`${packageId}|${materialId}`);
  const issued = (await issuedByPackage(project.id)).get(`${packageId}|${materialId}`);
  const total = (issued?.approved ?? 0) + (issued?.pending ?? 0) + extraQty;
  const plan = planned?.planned ?? 0;
  if (total > plan + 1e-6) return { code: 'over_plan', planned: round4(plan), issued: round4(total), over: round4(total - plan) };
  return null;
}

/**
 * Ռ-8 write-off by norm for a BOQ line (or one of its segments): remaining = qty × norm − already issued for that line.
 * Takes stock from the project's warehouses that have it (never negative). Returns created moves and shortfalls.
 */
export async function writeOffByNorm(ctx: ProjectCtx, args: { boqItemId: string; segmentId?: string | null; date: string; auto: boolean; warehouseId?: string | null }) {
  const project = ctx.project;
  const model = await loadScheduleModel(project.id);
  const line = model.lines.find((l) => l.item.id === args.boqItemId);
  if (!line || !line.item.rateId) return { moves: [], shortfalls: [] as { materialId: string; qty: number }[] };
  if (!isOwnPackage(ctx, line.pkg) && ctx.side === 'contractor') return { moves: [], shortfalls: [] };
  const norms = await db.select().from(unitRateMaterials).where(eq(unitRateMaterials.rateId, line.item.rateId));
  const segQty = args.segmentId ? (line.segs.find((s) => s.id === args.segmentId)?.qty ?? 0) : line.item.qty;
  const whs = args.warehouseId
    ? [args.warehouseId]
    : (await db.select({ id: warehouses.id }).from(warehouses).where(eq(warehouses.projectId, project.id))).map((w) => w.id);
  const approve = ctx.canApprove('stock_issue');
  const moves: (typeof stockMoves.$inferSelect)[] = [];
  const shortfalls: { materialId: string; qty: number }[] = [];
  for (const n of norms) {
    const target = args.segmentId ? segQty * n.norm : line.item.qty * n.norm;
    const already = await db
      .select({ q: sql<number>`coalesce(sum(${stockMoves.qty}), 0)`.mapWith(Number) })
      .from(stockMoves)
      .where(and(eq(stockMoves.projectId, project.id), eq(stockMoves.type, 'out'), eq(stockMoves.boqItemId, line.item.id), eq(stockMoves.materialId, n.materialId), inArray(stockMoves.status, ['approved', 'pending'])));
    // For a single segment we write off that part's norm, otherwise the line's remaining norm quantity.
    let remaining = round4(args.segmentId ? Math.min(target, line.item.qty * n.norm - (already[0]?.q ?? 0)) : target - (already[0]?.q ?? 0));
    if (remaining <= 1e-6) continue;
    for (const wh of whs) {
      if (remaining <= 1e-6) break;
      const b = await balanceOf(project.id, wh, n.materialId);
      const take = round4(Math.min(remaining, b.available));
      if (take <= 1e-6) continue;
      const [mv] = await db
        .insert(stockMoves)
        .values({
          projectId: project.id,
          warehouseId: wh,
          materialId: n.materialId,
          type: 'out',
          qty: take,
          unitPrice: b.avgPrice,
          date: args.date,
          packageId: line.pkg.id,
          boqItemId: line.item.id,
          status: approve ? 'approved' : 'pending',
          auto: true,
          note: args.auto ? 'auto: norm write-off on actual finish' : 'norm write-off',
          createdBy: ctx.user.id,
          approvedBy: approve ? ctx.user.id : null,
        })
        .returning();
      moves.push(mv);
      remaining = round4(remaining - take);
    }
    if (remaining > 1e-6) shortfalls.push({ materialId: n.materialId, qty: remaining });
  }
  return { moves, shortfalls };
}
