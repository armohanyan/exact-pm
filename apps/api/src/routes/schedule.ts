/**
 * Schedule module (Ժ-1 … Ժ-8, Կղ-4 … Կղ-6, Կղ-11, Կ-7).
 * Rows are the BOQ lines (same names and order); the user enters only start and finish of each segment.
 */
import type { FastifyInstance } from 'fastify';
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import { z } from 'zod';
import ExcelJS from 'exceljs';
import { monthRange, round4, wouldCycle } from '@exact/shared';
import { db } from '../db/client';
import { boqItems, scheduleBaselines, scheduleDeps, scheduleSegments, workPackages } from '../db/schema';
import { ctxOf, projectGuard, type ProjectCtx } from '../lib/access';
import { audit } from '../lib/audit';
import { openGateChecklists } from '../lib/crossModule';
import { badRequest, conflict, forbidden, notFound, parse, zDate, zId } from '../lib/http';
import { dataDateOf, nextNo, settingsOf } from '../lib/projectData';
import { writeOffByNorm } from '../lib/resourceCalc';
import { buildScheduleView, canEditPackage, ensureSegments, hiddenFor, loadScheduleModel, scheduleOverview, segmentsOf } from '../lib/scheduleCalc';

const P = '/projects/:projectId/schedule';
const view = projectGuard('schedule', 'view');
const edit = projectGuard('schedule', 'edit');

async function itemWithPkg(ctx: ProjectCtx, boqItemId: string) {
  const [row] = await db
    .select({ item: boqItems, pkg: workPackages })
    .from(boqItems)
    .innerJoin(workPackages, eq(workPackages.id, boqItems.packageId))
    .where(and(eq(boqItems.id, boqItemId), eq(boqItems.projectId, ctx.project.id)));
  if (!row) throw notFound('boq_item_not_found');
  return row;
}
async function segWithPkg(ctx: ProjectCtx, segId: string) {
  const [row] = await db
    .select({ seg: scheduleSegments, item: boqItems, pkg: workPackages })
    .from(scheduleSegments)
    .innerJoin(boqItems, eq(boqItems.id, scheduleSegments.boqItemId))
    .innerJoin(workPackages, eq(workPackages.id, boqItems.packageId))
    .where(and(eq(scheduleSegments.id, segId), eq(scheduleSegments.projectId, ctx.project.id)));
  if (!row || hiddenFor(ctx, row.seg)) throw notFound('segment_not_found');
  return row;
}
const assertCanEdit = (ctx: ProjectCtx, pkg: { partyId: string | null }) => {
  if (!canEditPackage(ctx, pkg)) throw forbidden('not_your_package'); // Կղ-11
};
const assertDates = (start?: string | null, finish?: string | null) => {
  if (start && finish && finish < start) throw badRequest('finish_before_start');
};

export default async function scheduleRoutes(app: FastifyInstance) {
  /** Full schedule (Ժ-1): rows grouped Building › Package, Gantt data, critical path, baseline comparison, party filter (Կղ-4). */
  app.get(P, { preHandler: view }, async (req) => {
    const ctx = ctxOf(req);
    const q = parse(z.object({ partyId: zId.optional().or(z.literal('')), baselineId: zId.optional().or(z.literal('')) }), req.query);
    await ensureSegments(ctx.project.id);
    const v = await buildScheduleView(ctx, { partyId: q.partyId || null, baselineId: q.baselineId || null, dataDate: dataDateOf(ctx.project) });
    // Gate checklists not yet approved → the next work must not start (Վ-15)
    const gates = await openGateChecklists(ctx.project.id, v.packages.map((p) => p.id));
    return { ...v, gates: gates.map((g) => ({ id: g.id, name: g.name, packageId: g.packageId, boqItemId: g.boqItemId, status: g.status, date: g.date })) };
  });

  /** Dashboard/overview: delayed works, critical ids, unscheduled & needs-reschedule counts. */
  app.get(`${P}/overview`, { preHandler: view }, async (req) => {
    const ctx = ctxOf(req);
    const ov = await scheduleOverview(ctx.project.id, dataDateOf(ctx.project));
    if (ctx.side === 'contractor' && ctx.partyId) {
      // Կղ-5: contractors get the list limited to the lines they can see
      const v = await buildScheduleView(ctx, { dataDate: dataDateOf(ctx.project) });
      const ids = new Set(v.rows.map((r) => r.boqItemId));
      return { ...ov, delayed: ov.delayed.filter((d) => ids.has(d.boqItemId)), criticalIds: v.criticalIds };
    }
    return ov;
  });

  /** Ժ-2: the user enters start & finish (and actual dates). Actual finish with auto write-off (Ռ-8) issues materials by norm. */
  app.patch(`${P}/segments/:id`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(
      z.object({ start: zDate.nullable(), finish: zDate.nullable(), actualStart: zDate.nullable(), actualFinish: zDate.nullable(), label: z.string().trim().max(200).nullable() }).partial(),
      req.body,
    );
    const { seg, item, pkg } = await segWithPkg(ctx, id);
    assertCanEdit(ctx, pkg);
    const start = body.start !== undefined ? body.start : seg.start;
    const finish = body.finish !== undefined ? body.finish : seg.finish;
    assertDates(start, finish);
    const aStart = body.actualStart !== undefined ? body.actualStart : seg.actualStart;
    const aFinish = body.actualFinish !== undefined ? body.actualFinish : seg.actualFinish;
    if ((body.actualStart !== undefined || body.actualFinish !== undefined) && !ctx.has('actuals')) {
      // Actual dates belong to tier 2+ (Հ-3)
      throw badRequest('plan_upgrade_required', 'actuals');
    }
    assertDates(aStart, aFinish);
    if (aFinish && !aStart) throw badRequest('actual_finish_without_start');
    const [s] = await db.update(scheduleSegments).set(body).where(eq(scheduleSegments.id, id)).returning();
    await audit(ctx, 'schedule_segment', id, 'update', `${item.code} ${item.name}`, body);
    let writeOff = null;
    if (body.actualFinish && !seg.actualFinish && settingsOf(ctx.project).autoWriteOff && ctx.has('procurement')) {
      // Ռ-8 automatic write-off: for a split line only that part's norm, otherwise the line's remaining norm
      const segs = await segmentsOf(ctx.project.id, item.id);
      writeOff = await writeOffByNorm(ctx, { boqItemId: item.id, segmentId: segs.length > 1 ? id : null, date: body.actualFinish, auto: true });
      if (writeOff.moves.length) await audit(ctx, 'stock_move', null, 'auto_write_off', `${item.code}: ${writeOff.moves.length}`);
    }
    return { segment: s, writeOff: writeOff && { moves: writeOff.moves.length, shortfalls: writeOff.shortfalls } };
  });

  /** Ժ-8 line note ("weather dependent") — the schedule may edit only this field of the BOQ line. */
  app.patch(`${P}/items/:id`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ note: z.string().trim().max(500).nullable() }), req.body);
    const { pkg } = await itemWithPkg(ctx, id);
    assertCanEdit(ctx, pkg);
    const [it] = await db.update(boqItems).set({ note: body.note || null }).where(eq(boqItems.id, id)).returning();
    await audit(ctx, 'boq_item', id, 'note', body.note ?? '');
    return { id: it.id, note: it.note };
  });

  /** Կ-7: after a change request changed the qty, the planner confirms (or corrects) the dates; single segment qty follows the line. */
  app.post(`${P}/items/:id/confirm-dates`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const { item, pkg } = await itemWithPkg(ctx, id);
    assertCanEdit(ctx, pkg);
    const segs = await segmentsOf(ctx.project.id, id);
    if (segs.length === 1 && segs[0].qty !== item.qty) await db.update(scheduleSegments).set({ qty: item.qty }).where(eq(scheduleSegments.id, segs[0].id));
    const segSum = round4(segs.reduce((a, s) => a + s.qty, 0));
    if (segs.length > 1 && Math.abs(segSum - item.qty) > 1e-4) throw badRequest('split_qty_mismatch', undefined, { lineQty: item.qty, partsQty: segSum });
    await db.update(boqItems).set({ needsReschedule: false }).where(eq(boqItems.id, id));
    await audit(ctx, 'boq_item', id, 'confirm_dates', `${item.code} ${item.name}`);
    return { ok: true };
  });

  /** Ժ-5 split a line into parts (e.g. per floor), each with its own qty and dates. Parts' qty must sum to the line qty. */
  app.post(`${P}/items/:id/split`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(
      z.object({
        parts: z
          .array(z.object({ label: z.string().trim().max(200).nullish(), qty: z.number().positive(), start: zDate.nullish(), finish: zDate.nullish() }))
          .min(2)
          .max(50),
      }),
      req.body,
    );
    const { item, pkg } = await itemWithPkg(ctx, id);
    assertCanEdit(ctx, pkg);
    const total = round4(body.parts.reduce((a, p) => a + p.qty, 0));
    if (Math.abs(total - item.qty) > 1e-4) throw badRequest('split_qty_mismatch', `Parts ${total} ≠ line ${item.qty}`, { lineQty: item.qty, partsQty: total });
    for (const p of body.parts) assertDates(p.start, p.finish);
    const segs = await segmentsOf(ctx.project.id, id);
    if (segs.some((s) => hiddenFor(ctx, s))) throw forbidden();
    const base = segs[0]?.sortOrder ?? item.sortOrder * 10;
    // Keep the first segment (its dependencies and baseline stay attached), replace the rest.
    const [first, ...rest] = body.parts;
    let firstId: string;
    if (segs[0]) {
      firstId = segs[0].id;
      await db.update(scheduleSegments).set({ label: first.label ?? null, qty: first.qty, start: first.start ?? null, finish: first.finish ?? null }).where(eq(scheduleSegments.id, firstId));
    } else {
      firstId = (await db.insert(scheduleSegments).values({ projectId: ctx.project.id, boqItemId: id, label: first.label ?? null, qty: first.qty, start: first.start ?? null, finish: first.finish ?? null, sortOrder: base }).returning())[0].id;
    }
    const extra = segs.slice(1).map((s) => s.id);
    if (extra.length) {
      await db.update(scheduleDeps).set({ fromId: firstId }).where(inArray(scheduleDeps.fromId, extra));
      await db.update(scheduleDeps).set({ toId: firstId }).where(inArray(scheduleDeps.toId, extra));
      await db.delete(scheduleSegments).where(inArray(scheduleSegments.id, extra));
      await cleanupDeps(ctx.project.id);
    }
    for (const [k, p] of rest.entries()) {
      await db.insert(scheduleSegments).values({ projectId: ctx.project.id, boqItemId: id, label: p.label ?? null, qty: p.qty, start: p.start ?? null, finish: p.finish ?? null, sortOrder: base + k + 1, hiddenForParties: segs[0]?.hiddenForParties ?? [] });
    }
    await audit(ctx, 'boq_item', id, 'split', `${item.code}: ${body.parts.length} parts`, body);
    return { ok: true, parts: body.parts.length };
  });

  /** Ժ-5 merge parts back into one segment covering all of them. */
  app.post(`${P}/items/:id/merge`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const { item, pkg } = await itemWithPkg(ctx, id);
    assertCanEdit(ctx, pkg);
    const segs = await segmentsOf(ctx.project.id, id);
    if (segs.length < 2) return { ok: true };
    if (segs.some((s) => hiddenFor(ctx, s))) throw forbidden();
    const min = (xs: (string | null)[]) => (xs.filter(Boolean) as string[]).sort()[0] ?? null;
    const max = (xs: (string | null)[]) => (xs.filter(Boolean) as string[]).sort().at(-1) ?? null;
    const [keep, ...drop] = segs;
    const dropIds = drop.map((s) => s.id);
    await db.update(scheduleDeps).set({ fromId: keep.id }).where(inArray(scheduleDeps.fromId, dropIds));
    await db.update(scheduleDeps).set({ toId: keep.id }).where(inArray(scheduleDeps.toId, dropIds));
    await db.delete(scheduleSegments).where(inArray(scheduleSegments.id, dropIds));
    await db
      .update(scheduleSegments)
      .set({
        label: null,
        qty: item.qty,
        start: min(segs.map((s) => s.start)),
        finish: max(segs.map((s) => s.finish)),
        actualStart: min(segs.map((s) => s.actualStart)),
        actualFinish: segs.every((s) => s.actualFinish) ? max(segs.map((s) => s.actualFinish)) : null,
      })
      .where(eq(scheduleSegments.id, keep.id));
    await cleanupDeps(ctx.project.id);
    await audit(ctx, 'boq_item', id, 'merge', `${item.code}`);
    return { ok: true };
  });

  /** Ժ-7 dates on the whole package; lines without own dates inherit them (display). */
  app.patch(`${P}/packages/:id`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ plannedStart: zDate.nullable(), plannedFinish: zDate.nullable() }).partial(), req.body);
    const [pkg] = await db.select().from(workPackages).where(and(eq(workPackages.id, id), eq(workPackages.projectId, ctx.project.id)));
    if (!pkg) throw notFound();
    assertCanEdit(ctx, pkg);
    assertDates(body.plannedStart !== undefined ? body.plannedStart : pkg.plannedStart, body.plannedFinish !== undefined ? body.plannedFinish : pkg.plannedFinish);
    const [p] = await db.update(workPackages).set(body).where(eq(workPackages.id, id)).returning();
    await audit(ctx, 'work_package', id, 'dates', `${p.code}`, body);
    return p;
  });

  /** Ժ-7 "apply to lines": writes the package dates into segments without dates (or all of them with overwrite). */
  app.post(`${P}/packages/:id/apply-dates`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ overwrite: z.boolean().default(false) }), req.body ?? {});
    const [pkg] = await db.select().from(workPackages).where(and(eq(workPackages.id, id), eq(workPackages.projectId, ctx.project.id)));
    if (!pkg) throw notFound();
    assertCanEdit(ctx, pkg);
    if (!pkg.plannedStart || !pkg.plannedFinish) throw badRequest('package_has_no_dates');
    const items = await db.select({ id: boqItems.id }).from(boqItems).where(eq(boqItems.packageId, id));
    if (!items.length) return { updated: 0 };
    const segs = await db.select().from(scheduleSegments).where(inArray(scheduleSegments.boqItemId, items.map((i) => i.id)));
    const target = segs.filter((s) => !hiddenFor(ctx, s) && (body.overwrite || (!s.start && !s.finish)));
    if (target.length) await db.update(scheduleSegments).set({ start: pkg.plannedStart, finish: pkg.plannedFinish }).where(inArray(scheduleSegments.id, target.map((s) => s.id)));
    await audit(ctx, 'work_package', id, 'apply_dates', `${pkg.code}: ${target.length}`);
    return { updated: target.length };
  });

  /** Ժ-6 optional finish-to-start dependency with lag; cycles are rejected. */
  app.post(`${P}/deps`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(z.object({ fromId: zId, toId: zId, lagDays: z.number().int().min(-365).max(365).default(0) }), req.body);
    const a = await segWithPkg(ctx, body.fromId);
    const b = await segWithPkg(ctx, body.toId);
    if (!canEditPackage(ctx, a.pkg) && !canEditPackage(ctx, b.pkg)) throw forbidden('not_your_package');
    const deps = await db.select().from(scheduleDeps).where(eq(scheduleDeps.projectId, ctx.project.id));
    if (deps.some((d) => d.fromId === body.fromId && d.toId === body.toId)) throw conflict('dependency_exists');
    if (wouldCycle(deps, body.fromId, body.toId)) throw conflict('dependency_cycle', 'The link would create a cycle');
    const [d] = await db.insert(scheduleDeps).values({ projectId: ctx.project.id, ...body }).returning();
    await audit(ctx, 'schedule_dep', d.id, 'create', `${a.item.code} → ${b.item.code}`);
    return d;
  });
  app.patch(`${P}/deps/:id`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ lagDays: z.number().int().min(-365).max(365) }), req.body);
    const [d] = await db.update(scheduleDeps).set(body).where(and(eq(scheduleDeps.id, id), eq(scheduleDeps.projectId, ctx.project.id))).returning();
    if (!d) throw notFound();
    return d;
  });
  app.delete(`${P}/deps/:id`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const [d] = await db.select().from(scheduleDeps).where(and(eq(scheduleDeps.id, id), eq(scheduleDeps.projectId, ctx.project.id)));
    if (!d) throw notFound();
    const a = await segWithPkg(ctx, d.fromId);
    const b = await segWithPkg(ctx, d.toId);
    if (!canEditPackage(ctx, a.pkg) && !canEditPackage(ctx, b.pkg)) throw forbidden('not_your_package');
    await db.delete(scheduleDeps).where(eq(scheduleDeps.id, id));
    await audit(ctx, 'schedule_dep', id, 'delete');
    return { ok: true };
  });

  /** Կղ-6: the developer hides works that do not concern a contractor from that contractor. */
  app.patch(`${P}/segments/:id/visibility`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    if (ctx.side !== 'developer') throw forbidden('developer_only');
    const { id } = req.params as { id: string };
    const body = parse(z.object({ hiddenForParties: z.array(zId).max(50) }), req.body);
    await segWithPkg(ctx, id);
    const [s] = await db.update(scheduleSegments).set({ hiddenForParties: [...new Set(body.hiddenForParties)] }).where(eq(scheduleSegments.id, id)).returning();
    await audit(ctx, 'schedule_segment', id, 'visibility', body.hiddenForParties.join(','));
    return { id: s.id, hiddenForParties: s.hiddenForParties };
  });

  /* ── Baselines: snapshot + comparison (Կ-*: approved change → new baseline) ── */
  app.get(`${P}/baselines`, { preHandler: view }, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db.select().from(scheduleBaselines).where(eq(scheduleBaselines.projectId, ctx.project.id)).orderBy(asc(scheduleBaselines.no));
    return rows.map(({ snapshot, ...b }) => ({ ...b, segments: snapshot.length }));
  });
  app.post(`${P}/baselines`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    if (ctx.side === 'contractor' && ctx.partyId && ctx.project.kind === 'development') throw forbidden('developer_only');
    const body = parse(z.object({ reason: z.string().trim().max(1000).nullish() }), req.body ?? {});
    const m = await loadScheduleModel(ctx.project.id);
    const snapshot = m.lines.flatMap((l) => l.segs.map((s) => ({ id: s.id, start: s.effStart, finish: s.effFinish })));
    const no = await nextNo(scheduleBaselines, ctx.project.id);
    const [b] = await db.insert(scheduleBaselines).values({ projectId: ctx.project.id, no, reason: body.reason ?? null, snapshot, createdBy: ctx.user.id }).returning();
    await audit(ctx, 'schedule_baseline', b.id, 'create', `#${no} ${body.reason ?? ''}`);
    return { id: b.id, no: b.no, reason: b.reason, createdAt: b.createdAt, segments: snapshot.length };
  });

  /** Excel export of the schedule (rows + a month grid with filled bars). */
  app.get(`${P}/export.xlsx`, { preHandler: view }, async (req, reply) => {
    const ctx = ctxOf(req);
    const q = parse(z.object({ partyId: zId.optional().or(z.literal('')) }), req.query);
    const v = await buildScheduleView(ctx, { partyId: q.partyId || null, dataDate: dataDateOf(ctx.project) });
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Exact PM';
    const ws = wb.addWorksheet('Schedule', { views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }] });
    const months = monthRange(v.range.from, v.range.to);
    const head = ['Code', 'Work', 'Part', 'Unit', 'Qty', 'Start', 'Finish', 'Actual start', 'Actual finish', 'Done %', 'Critical', 'Slip (days)', 'Note', ...months];
    ws.addRow(head).font = { bold: true };
    ws.columns.forEach((c, i) => (c.width = i === 1 ? 42 : i < 13 ? 12 : 8));
    const pkgById = new Map(v.packages.map((p) => [p.id, p]));
    let lastPkg = '';
    for (const r of v.rows) {
      if (r.packageId !== lastPkg) {
        lastPkg = r.packageId;
        const p = pkgById.get(r.packageId)!;
        const gr = ws.addRow([p.code, `${p.buildingName} › ${p.name}${p.partyName ? ` (${p.partyName})` : ''}`, '', '', '', p.plannedStart ?? '', p.plannedFinish ?? '']);
        gr.font = { bold: true };
        gr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      }
      for (const s of r.segments) {
        const row = ws.addRow([
          r.code, r.name, s.label ?? '', r.unit, s.qty, s.effStart ?? '', s.effFinish ?? '', s.actualStart ?? '', s.actualFinish ?? '',
          Math.round(r.donePct * 100), s.critical ? 'yes' : '', s.slipDays ?? '', r.note ?? '',
        ]);
        if (s.effStart && s.effFinish) {
          months.forEach((mk, i) => {
            if (mk >= s.effStart!.slice(0, 7) && mk <= s.effFinish!.slice(0, 7)) {
              row.getCell(14 + i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: s.critical ? 'FFE11D48' : r.active ? 'FF3B66F5' : 'FFCBD5E1' } };
            }
          });
        }
      }
    }
    const buf = await wb.xlsx.writeBuffer();
    reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    reply.header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`${ctx.project.code}_schedule.xlsx`)}`);
    return reply.send(Buffer.from(buf));
  });
}

/** Removes self-links and duplicate links left after merging/splitting segments. */
async function cleanupDeps(projectId: string) {
  const deps = await db.select().from(scheduleDeps).where(eq(scheduleDeps.projectId, projectId));
  const seen = new Set<string>();
  const drop: string[] = [];
  for (const d of deps) {
    const k = `${d.fromId}|${d.toId}`;
    if (d.fromId === d.toId || seen.has(k)) drop.push(d.id);
    seen.add(k);
  }
  if (drop.length) await db.delete(scheduleDeps).where(or(...drop.map((id) => eq(scheduleDeps.id, id))));
}

