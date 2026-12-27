/**
 * Project indicators for the PM dashboard and the program/portfolio rollups
 * (section "Նախագծի ղեկավարի Dashboard", Վ-1, Վ-3, Վ-4, Վ-14, Մ-4).
 *
 * Perspective follows the viewer's side (Կղ-2, Կղ-7, Կղ-8):
 *  - contractor side that may see cost prices → cost-price EVM, actual cost = daily log + stock issues of its packages;
 *  - developer / client side → contract values; actual cost = approved acts (what is owed to contractors) + other actual outflows.
 */
import { and, eq, sql } from 'drizzle-orm';
import {
  cashFlow,
  criticalPath,
  deviationScore,
  monthKey,
  monthRange,
  plannedFraction,
  projectIndicators,
  round2,
  sum,
  type CashEntry,
} from '@exact/shared';
import { db } from '../db/client';
import { actLines, acts, cashEntries, contracts, invoices, payments, scheduleDeps } from '../db/schema';
import type { ProjectCtx } from './access';
import { actualCostByMonth, actualCostByPackage } from './crossModule';
import { dataDateOf, loadScope, settingsOf, type ScopeItem } from './projectData';

export type Perspective = 'cost' | 'contract';

export const perspectiveOf = (ctx: ProjectCtx): Perspective => (ctx.prices.cost && ctx.side === 'contractor' ? 'cost' : 'contract');

const unitBudget = (i: ScopeItem, p: Perspective) =>
  p === 'cost' ? (i.costLabor ?? 0) + (i.costMaterial ?? 0) + (i.costMachine ?? 0) : (i.contractUnitPrice ?? 0);

/** Approved act value by month (developer's "actual cost"). */
async function approvedActsByMonth(projectId: string, partyId?: string | null) {
  const rows = await db
    .select({ period: acts.period, amount: sql<number>`sum(${actLines.qty} * ${actLines.unitPrice})`.mapWith(Number) })
    .from(actLines)
    .innerJoin(acts, eq(acts.id, actLines.actId))
    .where(and(eq(acts.projectId, projectId), eq(acts.status, 'approved'), partyId ? eq(acts.partyId, partyId) : sql`true`))
    .groupBy(acts.period);
  return new Map(rows.map((r) => [r.period, r.amount]));
}

export async function computeIndicators(ctx: ProjectCtx) {
  const p = ctx.project;
  const perspective = perspectiveOf(ctx);
  const partyFilter = ctx.side === 'contractor' && ctx.partyId && ctx.project.kind === 'development' ? ctx.partyId : null;
  const scope = await loadScope(p.id, { partyId: partyFilter });
  const dataDate = dataDateOf(p);
  const actualsAllowed = ctx.has('actuals'); // Հ-2: tier 1 is plan only

  // Actual cost
  let actualCost = 0;
  let acByMonth = new Map<string, number>();
  if (actualsAllowed) {
    if (perspective === 'cost') {
      const pkgIds = new Set(scope.packages.filter((x) => !partyFilter || x.partyId === partyFilter).map((x) => x.id));
      const byPkg = await actualCostByPackage(p.id, dataDate);
      for (const [pk, v] of byPkg) if (pkgIds.has(pk)) actualCost += v.labor + v.machine + v.material;
      acByMonth = await actualCostByMonth(p.id);
    } else {
      acByMonth = await approvedActsByMonth(p.id, partyFilter);
      actualCost = sum([...acByMonth.values()]);
    }
  }

  const lines = scope.items.map((i) => ({
    id: i.id,
    budget: round2((Number(i.qty) || 0) * unitBudget(i, perspective)),
    qty: Number(i.qty) || 0,
    doneQty: actualsAllowed ? i.doneQty : 0,
    start: i.start,
    finish: i.finish,
  }));
  const ind = projectIndicators({ lines, actualCost, dataDate, plannedStart: p.plannedStart, plannedFinish: p.plannedFinish });

  // S-curve: cumulative PV / EV / AC by month
  const months = monthRange(p.plannedStart.slice(0, 7), p.plannedFinish.slice(0, 7));
  const doneByMonth = await doneValueByMonth(p.id, perspective, scope.items, partyFilter);
  let evCum = 0;
  let acCum = 0;
  const curve = months.map((m) => {
    const end = `${m}-31`;
    const pv = sum(lines.map((l) => l.budget * plannedFraction(l.start, l.finish, end > dataDate && m === monthKey(dataDate) ? dataDate : end)));
    evCum += doneByMonth.get(m) ?? 0;
    acCum += acByMonth.get(m) ?? 0;
    const past = m <= monthKey(dataDate);
    return { month: m, pv: round2(pv), ev: past && actualsAllowed ? round2(evCum) : null, ac: past && actualsAllowed ? round2(acCum) : null };
  });

  return { perspective, dataDate, indicators: ind, curve, scope, lines, actualsAllowed };
}

/** Earned value per month from approved acts (by act period). */
async function doneValueByMonth(projectId: string, perspective: Perspective, items: ScopeItem[], partyId: string | null) {
  const unit = new Map(items.map((i) => [i.id, unitBudget(i, perspective)]));
  const rows = await db
    .select({ period: acts.period, boqItemId: actLines.boqItemId, qty: sql<number>`sum(${actLines.qty})`.mapWith(Number) })
    .from(actLines)
    .innerJoin(acts, eq(acts.id, actLines.actId))
    .where(and(eq(acts.projectId, projectId), eq(acts.status, 'approved'), partyId ? eq(acts.partyId, partyId) : sql`true`))
    .groupBy(acts.period, actLines.boqItemId);
  const out = new Map<string, number>();
  for (const r of rows) if (unit.has(r.boqItemId)) out.set(r.period, (out.get(r.period) ?? 0) + r.qty * unit.get(r.boqItemId)!);
  return out;
}

/** Late works (Վ-17 "Ուշացող աշխատանքներ"): planned to be finished/started by the data date but behind, critical ones first. */
export async function lateWorks(projectId: string, items: ScopeItem[], dataDate: string) {
  const deps = await db.select().from(scheduleDeps).where(eq(scheduleDeps.projectId, projectId));
  const segs = items.flatMap((i) => i.segments.map((s) => ({ id: s.id, start: s.start, finish: s.finish, itemId: i.id })));
  const cp = criticalPath(segs, deps.map((d) => ({ fromId: d.fromId, toId: d.toId, lagDays: d.lagDays })));
  const criticalItems = new Set(segs.filter((s) => cp.critical.has(s.id)).map((s) => s.itemId));
  return items
    .filter((i) => i.start && i.finish && i.qty > 0)
    .map((i) => {
      const planned = plannedFraction(i.start, i.finish, dataDate);
      const done = Math.min(1, i.doneQty / i.qty);
      return { id: i.id, code: i.code, name: i.name, packageName: i.packageName, finish: i.finish, planned, done, gap: planned - done, critical: criticalItems.has(i.id) };
    })
    .filter((x) => x.gap > 0.05)
    .sort((a, b) => Number(b.critical) - Number(a.critical) || b.gap - a.gap);
}

/** Cash flow rows for this viewer (Ֆ-19, Ֆ-24, Ֆ-25) — inflows/outflows by month. */
export async function cashflowForCtx(ctx: ProjectCtx, scope: Awaited<ReturnType<typeof loadScope>>, perspective: Perspective) {
  const p = ctx.project;
  const s = settingsOf(p);
  const isDeveloperView = perspective === 'contract' && ctx.side !== 'contractor';
  const bars = scope.items.map((i) => {
    const contract = (Number(i.qty) || 0) * (i.contractUnitPrice ?? 0);
    const cost = (Number(i.qty) || 0) * ((i.costLabor ?? 0) + (i.costMaterial ?? 0) + (i.costMachine ?? 0));
    return { start: i.start, finish: i.finish, outflow: perspective === 'cost' ? cost : contract, inflow: isDeveloperView ? 0 : contract };
  });
  const entries: CashEntry[] = [];
  const pay = await db
    .select({ p: payments, c: contracts })
    .from(payments)
    .innerJoin(contracts, eq(contracts.id, payments.contractId))
    .where(eq(payments.projectId, p.id));
  for (const { p: x, c } of pay) {
    if (ctx.side === 'contractor' && ctx.partyId && c.partyId && c.partyId !== ctx.partyId && p.kind === 'development') continue;
    // For the contractor the client's payment is an inflow; for the developer it is an outflow.
    const dir: 'in' | 'out' = ctx.side === 'contractor' && p.kind === 'development' ? (x.direction === 'out' ? 'in' : 'out') : (x.direction as 'in' | 'out');
    entries.push({ date: x.date, amount: x.amount * (x.fxRate || 1), direction: dir, planned: false });
  }
  if (isDeveloperView) {
    for (const e of await db.select().from(cashEntries).where(eq(cashEntries.projectId, p.id)))
      entries.push({ date: e.date, amount: e.amount * (e.fxRate || 1), direction: e.direction as 'in' | 'out', planned: e.planned });
  } else if (ctx.has('actuals')) {
    for (const inv of await db.select().from(invoices).where(and(eq(invoices.projectId, p.id), eq(invoices.status, 'paid'))))
      entries.push({ date: inv.paidAt ?? inv.date, amount: inv.amount * (inv.fxRate || 1), direction: 'out', planned: false });
  }
  return cashFlow({ bars, entries, from: p.plannedStart, to: p.plannedFinish, paymentDelayDays: s.paymentDelayDays, retentionPct: isDeveloperView ? 0 : s.retentionPct });
}

export const deviationOf = deviationScore;
