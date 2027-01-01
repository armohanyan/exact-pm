/**
 * Finance computations used by the finance routes and imported by the dashboard module.
 *  - estimateSummary(ctx): BAC (contract / cost), unpriced count (Ֆ-2, Ֆ-3, Ֆ-9)
 *  - estimateView(ctx): totals by package & line, markups, plan vs actual by package (Ֆ-4)
 *  - cashflowRows(ctx) / cashflowData(ctx): monthly cash flow (Ֆ-19, Ֆ-24, Ֆ-25, Կղ-8)
 */
import { and, eq, inArray, sql } from 'drizzle-orm';
import { addDays, applyMarkups, cashFlow, estimateTotals, round2, sum, type CashEntry, type CashFlowRow } from '@exact/shared';
import { db } from '../db/client';
import { cashEntries, contracts, dailyLogEntries, dailyLogs, invoices, payments } from '../db/schema';
import type { ProjectCtx } from './access';
import { actualCostByMonth, actualCostByPackage } from './crossModule';
import { contractVisible, directionFor, isOwnerOrg, makeConverter, packageVisible, paymentDirectionFor } from './financeLib';
import { loadScope, markupsOf, settingsOf, type ScopeItem } from './projectData';

const costUnitOf = (i: Pick<ScopeItem, 'costLabor' | 'costMaterial' | 'costMachine'>) =>
  i.costLabor != null || i.costMaterial != null || i.costMachine != null ? { labor: i.costLabor ?? 0, material: i.costMaterial ?? 0, machine: i.costMachine ?? 0 } : null;

/** Scope lines visible to the viewer (party filter, Կղ-7). */
export async function visibleScope(ctx: ProjectCtx) {
  const s = await loadScope(ctx.project.id);
  const packages = s.packages.filter((p) => packageVisible(ctx, p));
  const ids = new Set(packages.map((p) => p.id));
  return { packages, items: s.items.filter((i) => ids.has(i.packageId)) };
}

/** Multiplier from direct contract amount to the total with overhead → profit → contingency → VAT (Ֆ-9). */
export const markupFactor = (ctx: ProjectCtx) => applyMarkups(1_000_000, markupsOf(ctx.project)).total / 1_000_000;

/** BAC for the dashboard: contract (with markups) and cost price, plus the count of unpriced lines (Ֆ-3). */
export async function estimateSummary(ctx: ProjectCtx) {
  const { items } = await visibleScope(ctx);
  const est = estimateTotals(
    items.map((i) => ({ id: i.id, qty: i.qty, contractUnitPrice: i.contractUnitPrice, costUnit: costUnitOf(i) })),
    markupsOf(ctx.project),
  );
  return {
    bacContract: ctx.prices.contract ? est.contract.total : null,
    bacContractDirect: ctx.prices.contract ? est.contract.direct : null,
    bacCost: ctx.prices.cost ? est.cost.total : null,
    unpriced: est.unpriced.length,
    lines: items.length,
  };
}

/** Estimate by package & line with markups and plan-vs-actual (Ֆ-2 … Ֆ-9). */
export async function estimateView(ctx: ProjectCtx) {
  const { packages, items } = await visibleScope(ctx);
  const m = markupsOf(ctx.project);
  const est = estimateTotals(
    items.map((i) => ({ id: i.id, qty: i.qty, contractUnitPrice: i.contractUnitPrice, costUnit: costUnitOf(i) })),
    m,
  );
  const lineRes = new Map(est.lines.map((l) => [l.id, l]));
  const actuals = ctx.prices.cost ? await actualCostByPackage(ctx.project.id) : null;
  const pk = packages.map((p) => {
    const lines = items.filter((i) => i.packageId === p.id);
    const res = lines.map((l) => lineRes.get(l.id)!);
    const cost = {
      labor: round2(sum(res.map((r) => r.cost.labor))),
      material: round2(sum(res.map((r) => r.cost.material))),
      machine: round2(sum(res.map((r) => r.cost.machine))),
    };
    const a = actuals?.get(p.id) ?? { labor: 0, material: 0, machine: 0 };
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      buildingName: p.buildingName,
      partyId: p.partyId,
      contract: ctx.prices.contract ? round2(sum(res.map((r) => r.contractAmount))) : null,
      cost: ctx.prices.cost ? { ...cost, total: round2(cost.labor + cost.material + cost.machine) } : null,
      actual: actuals ? { ...a, total: round2(a.labor + a.material + a.machine) } : null,
      unpriced: res.filter((r) => !r.priced).length,
      lines: lines.map((l) => {
        const r = lineRes.get(l.id)!;
        return {
          id: l.id,
          code: l.code,
          name: l.name,
          unit: l.unit,
          qty: l.qty,
          status: l.status,
          priced: r.priced,
          contractUnitPrice: ctx.prices.contract ? l.contractUnitPrice : null,
          contractAmount: ctx.prices.contract ? r.contractAmount : null,
          cost: ctx.prices.cost ? r.cost : null,
        };
      }),
    };
  });
  return {
    currency: ctx.project.currency,
    markups: m,
    prices: ctx.prices,
    packages: pk,
    unpriced: est.unpriced.length,
    contract: ctx.prices.contract ? est.contract : null,
    cost: ctx.prices.cost ? est.cost : null,
    actual: actuals
      ? (() => {
          const t = { labor: 0, material: 0, machine: 0 };
          for (const p of pk) {
            if (!p.actual) continue;
            t.labor += p.actual.labor;
            t.material += p.actual.material;
            t.machine += p.actual.machine;
          }
          return { labor: round2(t.labor), material: round2(t.material), machine: round2(t.machine), total: round2(t.labor + t.material + t.machine) };
        })()
      : null,
  };
}

/** Labour + machinery from the daily log by month (cash paid for work). */
async function dailyLogCostByMonth(projectId: string) {
  const rows = await db
    .select({ month: sql<string>`to_char(${dailyLogs.date}::date, 'YYYY-MM')`, cost: sql<number>`sum(${dailyLogEntries.cost})`.mapWith(Number) })
    .from(dailyLogEntries)
    .innerJoin(dailyLogs, eq(dailyLogs.id, dailyLogEntries.logId))
    .where(and(eq(dailyLogEntries.projectId, projectId), inArray(dailyLogEntries.kind, ['labor', 'machine'])))
    .groupBy(sql`1`);
  return new Map(rows.map((r) => [r.month, r.cost]));
}

export interface CashflowData {
  mode: 'developer' | 'contractor';
  currency: string;
  from: string;
  to: string;
  paymentDelayDays: number;
  retentionPct: number;
  rows: CashFlowRow[];
  /** Actual entries by source for the detail table. */
  sources: { month: string; source: string; direction: 'in' | 'out'; planned: boolean; amount: number }[];
}

/**
 * Monthly cash flow (Ֆ-19): planned from estimate × schedule bars, delays & retention (Ֆ-24), entries for all sources (Ֆ-25).
 * Developer side: outflow = contract value of every contractor's work, inflow = loans, sales, equity … (Կղ-8).
 * Contractor side: outflow = cost price of own work, inflow = billing to the client; actual costs from the daily log & paid invoices.
 */
export async function cashflowData(ctx: ProjectCtx): Promise<CashflowData> {
  const mode: CashflowData['mode'] = ctx.side === 'contractor' ? 'contractor' : 'developer';
  const s = settingsOf(ctx.project);
  const conv = makeConverter(ctx.project.currency);
  const { items } = await visibleScope(ctx);
  const factor = markupFactor(ctx);
  const allContracts = (await db.select().from(contracts).where(eq(contracts.projectId, ctx.project.id))).filter((c) => contractVisible(ctx, c));
  const incomeContract = allContracts.find((c) => directionFor(ctx, c) === 'income');
  const paymentDelayDays = mode === 'contractor' && incomeContract ? incomeContract.paymentDelayDays : s.paymentDelayDays;
  const retentionPct = mode === 'contractor' && incomeContract ? Number(incomeContract.retentionPct) : s.retentionPct;

  const bars = items.map((i) => {
    const cu = costUnitOf(i);
    const contractValue = i.qty * (i.contractUnitPrice ?? 0) * factor;
    const costValue = cu ? i.qty * (cu.labor + cu.material + cu.machine) : 0;
    return mode === 'contractor'
      ? { start: i.start, finish: i.finish, outflow: costValue, inflow: contractValue }
      : { start: i.start, finish: i.finish, outflow: contractValue, inflow: 0 };
  });

  const entries: CashEntry[] = [];
  const sources: CashflowData['sources'] = [];
  const push = (date: string, amount: number, direction: 'in' | 'out', planned: boolean, source: string) => {
    if (!amount) return;
    entries.push({ date, amount, direction, planned });
    sources.push({ month: date.slice(0, 7), source, direction, planned, amount: round2(amount) });
  };

  // Actual payments on contracts (Ֆ-14), seen from the viewer's side.
  const cIds = allContracts.map((c) => c.id);
  if (cIds.length) {
    const pays = await db.select().from(payments).where(and(eq(payments.projectId, ctx.project.id), inArray(payments.contractId, cIds)));
    const byId = new Map(allContracts.map((c) => [c.id, c]));
    for (const p of pays) {
      const c = byId.get(p.contractId)!;
      const dir = paymentDirectionFor(ctx, c, p.direction);
      push(p.date, await conv(p.amount, p.currency, p.fxRate, p.date), dir, false, dir === 'in' ? 'client_payment' : 'subcontract');
    }
  }
  // Ֆ-25: loans, sales, equity … — owner organization only.
  if (isOwnerOrg(ctx)) {
    const ce = await db.select().from(cashEntries).where(eq(cashEntries.projectId, ctx.project.id));
    for (const e of ce) push(e.date, await conv(e.amount, e.currency, e.fxRate, e.date), e.direction === 'in' ? 'in' : 'out', e.planned, e.source);
  }
  // Contractor side: what was actually spent on the work.
  if (mode === 'contractor') {
    const inv = await db.select().from(invoices).where(and(eq(invoices.projectId, ctx.project.id), eq(invoices.status, 'paid')));
    for (const i of inv) {
      const d = i.paidAt ?? i.date;
      push(d, await conv(i.amount, i.currency, i.fxRate, d), 'out', false, 'materials');
    }
    // With paid supplier invoices, materials are counted when paid; otherwise use issued materials as the cost.
    const byMonth = inv.length ? await dailyLogCostByMonth(ctx.project.id) : await actualCostByMonth(ctx.project.id);
    for (const [mk, cost] of byMonth) push(`${mk}-15`, cost, 'out', false, inv.length ? 'labor' : 'actual_cost');
  }

  const dates = [ctx.project.plannedStart, ...entries.map((e) => e.date)].sort();
  const endDates = [addDays(ctx.project.plannedFinish, paymentDelayDays + 45), ...entries.map((e) => e.date)].sort();
  const from = dates[0];
  const to = endDates[endDates.length - 1];
  const rows = cashFlow({ bars, entries, from, to, paymentDelayDays, retentionPct });
  return { mode, currency: ctx.project.currency, from, to, paymentDelayDays, retentionPct, rows, sources };
}

/** Monthly cash-flow rows for the dashboard (planned vs actual in/out, net and cumulative). */
export async function cashflowRows(ctx: ProjectCtx): Promise<CashFlowRow[]> {
  return (await cashflowData(ctx)).rows;
}
