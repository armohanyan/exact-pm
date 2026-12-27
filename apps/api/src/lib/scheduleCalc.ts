/**
 * Schedule computations (Ժ-*): effective segment dates (with package inheritance, Ժ-7), critical path and link violations (Ժ-6),
 * delayed works, baseline comparison, party visibility (Կղ-4 … Կղ-6).
 * Used by routes/schedule.ts, the resources demand (Ժ-4) and the dashboard (scheduleOverview).
 */
import { and, asc, eq, inArray } from 'drizzle-orm';
import { criticalPath, diffDays, linkViolations, type Dep } from '@exact/shared';
import { db } from '../db/client';
import { boqItems, projectParties, scheduleBaselines, scheduleDeps, scheduleSegments } from '../db/schema';
import type { ProjectCtx } from './access';
import { loadScope, type ScopeItem } from './projectData';

type Pkg = Awaited<ReturnType<typeof loadScope>>['packages'][number];
type SegRow = typeof scheduleSegments.$inferSelect;

/** A segment with its effective dates: own dates, or the package dates when it has none (Ժ-7). */
export interface EffSeg extends SegRow {
  effStart: string | null;
  effFinish: string | null;
  inherited: boolean;
}

export const effectiveSegment = (s: SegRow, pkg: { plannedStart: string | null; plannedFinish: string | null } | undefined): EffSeg => {
  const inherited = !s.start && !s.finish && !!pkg?.plannedStart && !!pkg?.plannedFinish;
  return {
    ...s,
    effStart: s.start ?? (inherited ? pkg!.plannedStart : null),
    effFinish: s.finish ?? (inherited ? pkg!.plannedFinish : null),
    inherited,
  };
};

/** Contractor-side members (with a party) see their own packages as active; everything else is passive (Կղ-5). */
export const isPartyViewer = (ctx: ProjectCtx) => ctx.side === 'contractor' && !!ctx.partyId;
export function isOwnPackage(ctx: ProjectCtx, pkg: { partyId: string | null }) {
  if (!isPartyViewer(ctx)) return true;
  if (pkg.partyId === ctx.partyId) return true;
  // In a construction project the owner organization is the contractor: packages without a party belong to it.
  return pkg.partyId == null && ctx.project.kind === 'construction';
}
/** Կղ-11: contractors edit dates only of their own packages, the developer side edits everything. */
export const canEditPackage = (ctx: ProjectCtx, pkg: { partyId: string | null }) => ctx.can('schedule', 'edit') && isOwnPackage(ctx, pkg);
/** Կղ-6: a segment hidden from the viewer's party is never sent to them. */
export const hiddenFor = (ctx: ProjectCtx, seg: { hiddenForParties: string[] | null }) => !!ctx.partyId && ctx.side !== 'developer' && (seg.hiddenForParties ?? []).includes(ctx.partyId);

/** Ժ-1: every BOQ line has at least one schedule segment — created automatically when missing. */
export async function ensureSegments(projectId: string) {
  const items = await db.select({ id: boqItems.id, qty: boqItems.qty, sortOrder: boqItems.sortOrder }).from(boqItems).where(eq(boqItems.projectId, projectId));
  if (!items.length) return 0;
  const segs = await db.select({ boqItemId: scheduleSegments.boqItemId }).from(scheduleSegments).where(eq(scheduleSegments.projectId, projectId));
  const has = new Set(segs.map((s) => s.boqItemId));
  const missing = items.filter((i) => !has.has(i.id));
  if (missing.length) await db.insert(scheduleSegments).values(missing.map((i) => ({ projectId, boqItemId: i.id, qty: i.qty, sortOrder: i.sortOrder * 10 })));
  return missing.length;
}

/** Everything the schedule screens need, computed for the whole project (no party filtering). */
export async function loadScheduleModel(projectId: string) {
  const scope = await loadScope(projectId);
  const pkgById = new Map(scope.packages.map((p) => [p.id, p]));
  const deps = await db.select().from(scheduleDeps).where(eq(scheduleDeps.projectId, projectId));
  const lines = scope.items.map((it) => ({ item: it, pkg: pkgById.get(it.packageId)!, segs: it.segments.map((s) => effectiveSegment(s, pkgById.get(it.packageId))) }));
  const allSegs = lines.flatMap((l) => l.segs);
  const bars = allSegs.map((s) => ({ id: s.id, start: s.effStart, finish: s.effFinish }));
  const depList: Dep[] = deps.map((d) => ({ fromId: d.fromId, toId: d.toId, lagDays: d.lagDays }));
  const cp = criticalPath(bars, depList);
  const violatedLinks = linkViolations(bars, depList);
  const violated = new Set(violatedLinks.map((d) => deps.find((x) => x.fromId === d.fromId && x.toId === d.toId)?.id).filter(Boolean) as string[]);
  return { scope, pkgById, lines, deps, cp, violated };
}
export type ScheduleModel = Awaited<ReturnType<typeof loadScheduleModel>>;
export type ScheduleLine = ScheduleModel['lines'][number];

/** Done share of a line: approved executed quantity (acts), or 100% when every part has an actual finish. */
export function donePctOf(item: ScopeItem) {
  const byQty = item.qty > 0 ? Math.min(1, item.doneQty / item.qty) : 0;
  const allFinished = item.segments.length > 0 && item.segments.every((s) => !!s.actualFinish);
  return allFinished ? 1 : byQty;
}

export interface LineStatus {
  plannedStart: string | null;
  plannedFinish: string | null;
  actualStart: string | null;
  donePct: number;
  delayed: boolean;
  daysLate: number;
  lateStart: boolean;
}

/** Delay status of a line at the data date: planned finish passed but not done, or started late. */
export function lineStatus(l: ScheduleLine, dataDate: string): LineStatus {
  const starts = l.segs.map((s) => s.effStart).filter(Boolean) as string[];
  const finishes = l.segs.map((s) => s.effFinish).filter(Boolean) as string[];
  const plannedStart = starts.length ? starts.sort()[0] : null;
  const plannedFinish = finishes.length ? finishes.sort().at(-1)! : null;
  const acts = l.segs.map((s) => s.actualStart).filter(Boolean) as string[];
  const actualStart = acts.length ? acts.sort()[0] : null;
  const donePct = donePctOf(l.item);
  let daysLate = 0;
  let lateStart = false;
  if (donePct < 1) {
    if (plannedFinish && plannedFinish < dataDate) daysLate = Math.max(daysLate, diffDays(dataDate, plannedFinish));
    if (plannedStart && plannedStart < dataDate) {
      if (actualStart && actualStart > plannedStart) {
        lateStart = true;
        daysLate = Math.max(daysLate, diffDays(actualStart, plannedStart));
      } else if (!actualStart && donePct === 0) {
        lateStart = true;
        daysLate = Math.max(daysLate, diffDays(dataDate, plannedStart));
      }
    }
  }
  return { plannedStart, plannedFinish, actualStart, donePct, delayed: daysLate > 0, daysLate, lateStart };
}

/**
 * Dashboard helper: delayed works (planned finish before the data date and not 100% done, or started late),
 * critical segment ids, unscheduled lines (Ժ-3) and lines waiting for new dates after a change request (Կ-7).
 */
export async function scheduleOverview(projectId: string, dataDate: string) {
  const m = await loadScheduleModel(projectId);
  const delayed: Array<{ boqItemId: string; code: string; name: string; packageName: string; plannedFinish: string | null; donePct: number; critical: boolean; daysLate: number }> = [];
  let unscheduledCount = 0;
  let needsRescheduleCount = 0;
  for (const l of m.lines) {
    if (l.segs.some((s) => !s.effStart || !s.effFinish)) unscheduledCount++;
    if (l.item.needsReschedule) needsRescheduleCount++;
    const st = lineStatus(l, dataDate);
    if (st.delayed) {
      delayed.push({
        boqItemId: l.item.id,
        code: l.item.code,
        name: l.item.name,
        packageName: l.item.packageName,
        plannedFinish: st.plannedFinish,
        donePct: st.donePct,
        critical: l.segs.some((s) => m.cp.critical.has(s.id)),
        daysLate: st.daysLate,
      });
    }
  }
  delayed.sort((a, b) => Number(b.critical) - Number(a.critical) || b.daysLate - a.daysLate);
  return { delayed, criticalIds: [...m.cp.critical], unscheduledCount, needsRescheduleCount };
}

/** Slip in days per segment against a baseline (+ = later than the baseline finish). */
export async function baselineMap(projectId: string, baselineId?: string | null) {
  const rows = baselineId
    ? await db.select().from(scheduleBaselines).where(and(eq(scheduleBaselines.projectId, projectId), eq(scheduleBaselines.id, baselineId)))
    : await db.select().from(scheduleBaselines).where(eq(scheduleBaselines.projectId, projectId)).orderBy(asc(scheduleBaselines.no));
  const b = baselineId ? rows[0] : rows.at(-1);
  if (!b) return null;
  return { baseline: b, bySeg: new Map(b.snapshot.map((s) => [s.id, s])) };
}

/** Full schedule view for one viewer, with party visibility rules applied server-side. */
export async function buildScheduleView(ctx: ProjectCtx, opts: { partyId?: string | null; baselineId?: string | null; dataDate: string }) {
  const m = await loadScheduleModel(ctx.project.id);
  const bl = await baselineMap(ctx.project.id, opts.baselineId);
  const parties = await db.select({ id: projectParties.id, name: projectParties.name, side: projectParties.side }).from(projectParties).where(eq(projectParties.projectId, ctx.project.id));
  const partyName = new Map(parties.map((p) => [p.id, p.name]));
  const dev = !isPartyViewer(ctx);
  const visiblePkg = (p: Pkg) => !opts.partyId || p.partyId === opts.partyId; // Կղ-4 developer party filter
  const visibleSegIds = new Set<string>();

  const rows = m.lines
    .filter((l) => visiblePkg(l.pkg))
    .map((l) => {
      const segs = l.segs.filter((s) => !hiddenFor(ctx, s));
      if (!segs.length) return null; // Կղ-6: the whole line is hidden for this party
      for (const s of segs) visibleSegIds.add(s.id);
      const st = lineStatus({ ...l, segs }, opts.dataDate);
      const active = isOwnPackage(ctx, l.pkg);
      return {
        boqItemId: l.item.id,
        code: l.item.code,
        name: l.item.name,
        unit: l.item.unit,
        qty: l.item.qty,
        floor: l.item.floor,
        note: l.item.note,
        needsReschedule: l.item.needsReschedule,
        packageId: l.pkg.id,
        doneQty: l.item.doneQty,
        ...st,
        active,
        canEdit: canEditPackage(ctx, l.pkg),
        critical: segs.some((s) => m.cp.critical.has(s.id)),
        slipDays: null as number | null,
        segments: segs.map((s) => {
          const b = bl?.bySeg.get(s.id);
          const slip = b?.finish && s.effFinish ? diffDays(s.effFinish, b.finish) : null;
          return {
            id: s.id,
            label: s.label,
            qty: s.qty,
            start: s.start,
            finish: s.finish,
            effStart: s.effStart,
            effFinish: s.effFinish,
            inherited: s.inherited,
            actualStart: s.actualStart,
            actualFinish: s.actualFinish,
            hiddenForParties: dev ? s.hiddenForParties : undefined,
            critical: m.cp.critical.has(s.id),
            float: m.cp.float.get(s.id) ?? null,
            baselineStart: b?.start ?? null,
            baselineFinish: b?.finish ?? null,
            slipDays: slip,
          };
        }),
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .map((r) => {
      const slips = r.segments.map((s) => s.slipDays).filter((x): x is number => x != null);
      return { ...r, slipDays: slips.length ? Math.max(...slips) : null };
    });

  const usedPkg = new Set(rows.map((r) => r.packageId));
  const packages = m.scope.packages
    .filter((p) => visiblePkg(p) && usedPkg.has(p.id))
    .map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      buildingId: p.buildingId,
      buildingName: p.buildingName,
      partyId: p.partyId,
      partyName: p.partyId ? (partyName.get(p.partyId) ?? null) : null,
      plannedStart: p.plannedStart,
      plannedFinish: p.plannedFinish,
      active: isOwnPackage(ctx, p),
      canEdit: canEditPackage(ctx, p),
    }));
  const deps = m.deps
    .filter((d) => visibleSegIds.has(d.fromId) && visibleSegIds.has(d.toId))
    .map((d) => ({ ...d, violated: m.violated.has(d.id) }));
  const allDates = rows.flatMap((r) => r.segments.flatMap((s) => [s.effStart, s.effFinish, s.actualStart, s.actualFinish, s.baselineStart, s.baselineFinish])).filter(Boolean) as string[];
  return {
    dataDate: opts.dataDate,
    range: { from: allDates.length ? allDates.sort()[0] : ctx.project.plannedStart, to: allDates.length ? allDates.sort().at(-1)! : ctx.project.plannedFinish },
    packages,
    rows,
    deps,
    criticalIds: [...m.cp.critical].filter((id) => visibleSegIds.has(id)),
    projectFinish: m.cp.projectFinish,
    unscheduled: rows.filter((r) => r.segments.some((s) => !s.effStart || !s.effFinish)).map((r) => r.boqItemId),
    needsReschedule: rows.filter((r) => r.needsReschedule).map((r) => r.boqItemId),
    baseline: bl ? { id: bl.baseline.id, no: bl.baseline.no, reason: bl.baseline.reason, createdAt: bl.baseline.createdAt } : null,
    parties: dev ? parties.filter((p) => p.side === 'contractor') : parties.filter((p) => p.id === ctx.partyId),
    viewer: { partyId: ctx.partyId, partyView: isPartyViewer(ctx), canEdit: ctx.can('schedule', 'edit'), developer: dev },
  };
}

/** Segments of the given BOQ lines (helper for split/merge). */
export const segmentsOf = (projectId: string, boqItemId: string) =>
  db.select().from(scheduleSegments).where(and(eq(scheduleSegments.projectId, projectId), eq(scheduleSegments.boqItemId, boqItemId))).orderBy(asc(scheduleSegments.sortOrder));

export const segmentsByIds = (projectId: string, ids: string[]) =>
  ids.length ? db.select().from(scheduleSegments).where(and(eq(scheduleSegments.projectId, projectId), inArray(scheduleSegments.id, ids))) : Promise.resolve([] as SegRow[]);
