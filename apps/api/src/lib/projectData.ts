import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import { DEFAULT_CALENDAR, type ProjectMarkups, type WorkCalendar } from '@exact/shared';
import { db } from '../db/client';
import { actLines, acts, boqItems, buildings, scheduleSegments, workPackages, type ProjectSettings } from '../db/schema';
import type { ProjectRow } from './access';

export const DEFAULT_SETTINGS: ProjectSettings = {
  materialFactor: 1,
  overheadPct: 0,
  profitPct: 0,
  contingencyPct: 0,
  vatPct: 20,
  paymentDelayDays: 30,
  retentionPct: 5,
  advanceRecoveryPct: 0,
  varianceThresholdPct: 10,
  autoWriteOff: false,
  workdays: DEFAULT_CALENDAR.workdays,
  holidays: DEFAULT_CALENDAR.holidays,
};

export const settingsOf = (p: ProjectRow): ProjectSettings => ({ ...DEFAULT_SETTINGS, ...(p.settings ?? {}) });
export const markupsOf = (p: ProjectRow): ProjectMarkups => {
  const s = settingsOf(p);
  return { materialFactor: s.materialFactor, overheadPct: s.overheadPct, profitPct: s.profitPct, contingencyPct: s.contingencyPct, vatPct: s.vatPct };
};
export const calendarOf = (p: ProjectRow): WorkCalendar => {
  const s = settingsOf(p);
  return { workdays: s.workdays, holidays: s.holidays };
};
/** Data date: the project's status date or today. */
export const dataDateOf = (p: ProjectRow) => p.statusDate ?? new Date().toISOString().slice(0, 10);

/**
 * Approved cumulative executed quantities per BOQ line (from approved monthly acts).
 * `beforePeriod` (YYYY-MM) limits to acts of earlier periods.
 */
export async function approvedQtyByItem(projectId: string, opts: { beforePeriod?: string; partyId?: string | null } = {}) {
  const conds = [eq(acts.projectId, projectId), eq(acts.status, 'approved')];
  if (opts.beforePeriod) conds.push(sql`${acts.period} < ${opts.beforePeriod}`);
  if (opts.partyId) conds.push(eq(acts.partyId, opts.partyId));
  const rows = await db
    .select({ boqItemId: actLines.boqItemId, qty: sql<number>`sum(${actLines.qty})`.mapWith(Number) })
    .from(actLines)
    .innerJoin(acts, eq(acts.id, actLines.actId))
    .where(and(...conds))
    .groupBy(actLines.boqItemId);
  return new Map(rows.map((r) => [r.boqItemId, r.qty]));
}

/**
 * BOQ lines with building/package and schedule segments — the common input of estimate, schedule,
 * resource demand, cash flow and dashboard computations.
 */
export async function loadScope(projectId: string, opts: { partyId?: string | null } = {}) {
  const pk = await db
    .select({ pkg: workPackages, building: buildings })
    .from(workPackages)
    .innerJoin(buildings, eq(buildings.id, workPackages.buildingId))
    .where(eq(workPackages.projectId, projectId))
    .orderBy(asc(buildings.sortOrder), asc(workPackages.sortOrder));
  const pkgIds = pk.filter((x) => !opts.partyId || x.pkg.partyId === opts.partyId).map((x) => x.pkg.id);
  const items = pkgIds.length
    ? await db.select().from(boqItems).where(and(eq(boqItems.projectId, projectId), inArray(boqItems.packageId, pkgIds))).orderBy(asc(boqItems.sortOrder), asc(boqItems.code))
    : [];
  const segs = items.length
    ? await db.select().from(scheduleSegments).where(eq(scheduleSegments.projectId, projectId)).orderBy(asc(scheduleSegments.sortOrder))
    : [];
  const done = await approvedQtyByItem(projectId);
  const pkgById = new Map(pk.map((x) => [x.pkg.id, x]));
  return {
    packages: pk.map((x) => ({ ...x.pkg, buildingName: x.building.name, buildingCode: x.building.code })),
    items: items.map((i) => {
      const p = pkgById.get(i.packageId)!;
      const s = segs.filter((g) => g.boqItemId === i.id);
      const starts = s.map((g) => g.start).filter(Boolean) as string[];
      const finishes = s.map((g) => g.finish).filter(Boolean) as string[];
      return {
        ...i,
        packageName: p.pkg.name,
        packageCode: p.pkg.code,
        buildingName: p.building.name,
        partyId: p.pkg.partyId,
        segments: s,
        start: starts.length ? starts.sort()[0] : (p.pkg.plannedStart ?? null),
        finish: finishes.length ? finishes.sort().at(-1)! : (p.pkg.plannedFinish ?? null),
        doneQty: done.get(i.id) ?? 0,
      };
    }),
  };
}
export type ScopeItem = Awaited<ReturnType<typeof loadScope>>['items'][number];

/** Next sequential number within a project for a table with a `no` integer column. */
export async function nextNo(table: PgTable & { projectId: AnyPgColumn; no: AnyPgColumn }, projectId: string): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`coalesce(max(${table.no}), 0)`.mapWith(Number) })
    .from(table as PgTable)
    .where(eq(table.projectId, projectId));
  return (rows[0]?.n ?? 0) + 1;
}
