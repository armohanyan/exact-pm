/**
 * Small queries shared by several modules (finance, resources, execution, dashboard).
 * Keep them here so modules do not import each other's route files.
 */
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/client';
import { checklists, dailyLogEntries, dailyLogs, stockMoves } from '../db/schema';

export interface PackageActuals {
  labor: number;
  machine: number;
  material: number;
}

/**
 * Actual cost per work package (Ֆ-4, Ռ-5, Ռ-7):
 *  - labour & machinery from the daily log entries,
 *  - materials from APPROVED stock issues (qty × unit price). A receipt is not a cost — only the issue is.
 * Optional `until` (YYYY-MM-DD) limits to entries on or before that date.
 */
export async function actualCostByPackage(projectId: string, until?: string): Promise<Map<string, PackageActuals>> {
  const out = new Map<string, PackageActuals>();
  const get = (id: string) => {
    if (!out.has(id)) out.set(id, { labor: 0, machine: 0, material: 0 });
    return out.get(id)!;
  };
  const dl = await db
    .select({ packageId: dailyLogEntries.packageId, kind: dailyLogEntries.kind, cost: sql<number>`sum(${dailyLogEntries.cost})`.mapWith(Number) })
    .from(dailyLogEntries)
    .innerJoin(dailyLogs, eq(dailyLogs.id, dailyLogEntries.logId))
    .where(and(eq(dailyLogEntries.projectId, projectId), until ? sql`${dailyLogs.date} <= ${until}` : sql`true`))
    .groupBy(dailyLogEntries.packageId, dailyLogEntries.kind);
  for (const r of dl) {
    if (r.kind === 'labor') get(r.packageId).labor += r.cost;
    else if (r.kind === 'machine') get(r.packageId).machine += r.cost;
  }
  const iss = await db
    .select({ packageId: stockMoves.packageId, cost: sql<number>`sum(${stockMoves.qty} * ${stockMoves.unitPrice})`.mapWith(Number) })
    .from(stockMoves)
    .where(and(eq(stockMoves.projectId, projectId), eq(stockMoves.type, 'out'), eq(stockMoves.status, 'approved'), until ? sql`${stockMoves.date} <= ${until}` : sql`true`))
    .groupBy(stockMoves.packageId);
  for (const r of iss) if (r.packageId) get(r.packageId).material += r.cost;
  return out;
}

/** Monthly actual costs (YYYY-MM → amount) from daily log + approved stock issues — used by cash flow and S-curves. */
export async function actualCostByMonth(projectId: string): Promise<Map<string, number>> {
  const m = new Map<string, number>();
  const dl = await db
    .select({ month: sql<string>`to_char(${dailyLogs.date}::date, 'YYYY-MM')`, cost: sql<number>`sum(${dailyLogEntries.cost})`.mapWith(Number) })
    .from(dailyLogEntries)
    .innerJoin(dailyLogs, eq(dailyLogs.id, dailyLogEntries.logId))
    .where(eq(dailyLogEntries.projectId, projectId))
    .groupBy(sql`1`);
  for (const r of dl) m.set(r.month, (m.get(r.month) ?? 0) + r.cost);
  const iss = await db
    .select({ month: sql<string>`to_char(${stockMoves.date}::date, 'YYYY-MM')`, cost: sql<number>`sum(${stockMoves.qty} * ${stockMoves.unitPrice})`.mapWith(Number) })
    .from(stockMoves)
    .where(and(eq(stockMoves.projectId, projectId), eq(stockMoves.type, 'out'), eq(stockMoves.status, 'approved')))
    .groupBy(sql`1`);
  for (const r of iss) m.set(r.month, (m.get(r.month) ?? 0) + r.cost);
  return m;
}

/**
 * Quality gate (Վ-15, "Ինչպես է աշխատում ստուգաթերթը"): in tier 3 a BOQ line enters the monthly act only when an
 * APPROVED quality checklist exists for that line or for its work package.
 * Returns the sets of BOQ item ids and package ids that are covered by an approved quality checklist.
 */
export async function approvedQualityCoverage(projectId: string) {
  const rows = await db
    .select({ boqItemId: checklists.boqItemId, packageId: checklists.packageId })
    .from(checklists)
    .where(and(eq(checklists.projectId, projectId), eq(checklists.kind, 'quality'), eq(checklists.status, 'approved')));
  return {
    items: new Set(rows.map((r) => r.boqItemId).filter(Boolean) as string[]),
    packages: new Set(rows.map((r) => r.packageId).filter(Boolean) as string[]),
  };
}

/** Gate checklists ("փակող") not yet approved for the given packages — the next work must not start (schedule warning). */
export async function openGateChecklists(projectId: string, packageIds?: string[]) {
  const conds = [eq(checklists.projectId, projectId), eq(checklists.isGate, true), sql`${checklists.status} <> 'approved'`];
  if (packageIds?.length) conds.push(inArray(checklists.packageId, packageIds));
  return db.select().from(checklists).where(and(...conds));
}
