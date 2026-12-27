/**
 * Daily log (Վ-5, Վ-6, Ռ-7): one log per date — weather, temperature, work notes, obstacles, photos and entries:
 * labour (package, workers, hours, cost), machinery (package, description, hours, cost), work done (BOQ line, qty — informative).
 * Labour & machinery cost per package is the actual cost read by finance/dashboard (crossModule.actualCostByPackage).
 */
import type { FastifyInstance } from 'fastify';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { WEATHER, monthEnd, round2 } from '@exact/shared';
import { db } from '../db/client';
import { attachments, boqItems, dailyLogEntries, dailyLogs, unitRates, users, workPackages } from '../db/schema';
import { ctxOf, projectGuard, type ProjectCtx } from '../lib/access';
import { audit } from '../lib/audit';
import { badRequest, forbidden, notFound, parse, zDate, zId, zMonth } from '../lib/http';
import { dataDateOf } from '../lib/projectData';
import { isOwnPackage } from '../lib/scheduleCalc';

const P = '/projects/:projectId/daily-log';
const view = projectGuard('execution', 'view', 'actuals');
const edit = projectGuard('execution', 'edit', 'actuals');

/** Fallback hourly rates (project currency) when a package has no priced unit rates. */
const DEFAULT_LABOR_RATE = 2500;
const DEFAULT_MACHINE_RATE = 15000;

type Pkg = typeof workPackages.$inferSelect;
const pkgsOf = (ctx: ProjectCtx) => db.select().from(workPackages).where(eq(workPackages.projectId, ctx.project.id)).orderBy(asc(workPackages.sortOrder));

/**
 * Hourly cost per package derived from the frozen estimate: Σ qty × costLabor / Σ qty × laborHours (same for machinery).
 * Used when the person entering the log may not see costs (site staff): hours are entered, the cost is estimated (Ռ-7).
 */
async function hourlyRates(projectId: string) {
  const rows = await db
    .select({ packageId: boqItems.packageId, qty: boqItems.qty, costLabor: boqItems.costLabor, costMachine: boqItems.costMachine, lh: unitRates.laborHours, mh: unitRates.machineHours })
    .from(boqItems)
    .leftJoin(unitRates, eq(unitRates.id, boqItems.rateId))
    .where(eq(boqItems.projectId, projectId));
  const acc = new Map<string, { lc: number; lh: number; mc: number; mh: number }>();
  for (const r of rows) {
    const a = acc.get(r.packageId) ?? { lc: 0, lh: 0, mc: 0, mh: 0 };
    if (r.lh && r.costLabor) {
      a.lc += r.qty * r.costLabor;
      a.lh += r.qty * r.lh;
    }
    if (r.mh && r.costMachine) {
      a.mc += r.qty * r.costMachine;
      a.mh += r.qty * r.mh;
    }
    acc.set(r.packageId, a);
  }
  return (packageId: string, kind: 'labor' | 'machine') => {
    const a = acc.get(packageId);
    if (kind === 'labor') return a && a.lh > 0 ? a.lc / a.lh : DEFAULT_LABOR_RATE;
    return a && a.mh > 0 ? a.mc / a.mh : DEFAULT_MACHINE_RATE;
  };
}

const entryBody = z.object({
  id: zId.nullish(),
  kind: z.enum(['labor', 'machine', 'work']),
  packageId: zId,
  boqItemId: zId.nullish(),
  description: z.string().trim().max(500).nullish(),
  count: z.number().int().min(0).max(10000).nullish(),
  hours: z.number().min(0).max(100000).nullish(),
  cost: z.number().min(0).nullish(),
  qty: z.number().min(0).nullish(),
});
const logBody = z.object({
  weather: z.enum(WEATHER).nullish(),
  temperature: z.number().int().min(-50).max(60).nullish(),
  notes: z.string().trim().max(5000).nullish(),
  obstacles: z.string().trim().max(5000).nullish(),
  entries: z.array(entryBody).max(300).default([]),
});

function shapeEntry(ctx: ProjectCtx, e: typeof dailyLogEntries.$inferSelect, extra: Record<string, unknown> = {}) {
  return { ...e, cost: ctx.prices.cost ? e.cost : null, ...extra };
}

export default async function dailyLogRoutes(app: FastifyInstance) {
  /** Lookups for the entry form (packages active for the viewer, BOQ lines, weather list). */
  app.get(`${P}/meta`, { preHandler: view }, async (req) => {
    const ctx = ctxOf(req);
    const pk = await pkgsOf(ctx);
    const own = pk.filter((p) => isOwnPackage(ctx, p));
    const items = own.length
      ? await db.select({ id: boqItems.id, code: boqItems.code, name: boqItems.name, unit: boqItems.unit, packageId: boqItems.packageId }).from(boqItems).where(and(eq(boqItems.projectId, ctx.project.id), inArray(boqItems.packageId, own.map((p) => p.id)))).orderBy(asc(boqItems.sortOrder))
      : [];
    return {
      packages: own.map((p) => ({ id: p.id, code: p.code, name: p.name })),
      items,
      weather: WEATHER,
      dataDate: dataDateOf(ctx.project),
      currency: ctx.project.currency,
      pricesCost: ctx.prices.cost,
      canEdit: ctx.can('execution', 'edit'),
    };
  });

  /** Logs of a month (or a date range) with totals per day — the list / calendar view. */
  app.get(P, { preHandler: view }, async (req) => {
    const ctx = ctxOf(req);
    const q = parse(z.object({ month: zMonth.optional(), from: zDate.optional(), to: zDate.optional() }), req.query);
    const from = q.month ? `${q.month}-01` : (q.from ?? '1900-01-01');
    const to = q.month ? monthEnd(q.month) : (q.to ?? '2999-12-31');
    const logs = await db
      .select()
      .from(dailyLogs)
      .where(and(eq(dailyLogs.projectId, ctx.project.id), sql`${dailyLogs.date} >= ${from}`, sql`${dailyLogs.date} <= ${to}`))
      .orderBy(asc(dailyLogs.date));
    if (!logs.length) return [];
    const ids = logs.map((l) => l.id);
    const pk = new Map((await pkgsOf(ctx)).map((p) => [p.id, p]));
    const entries = (await db.select().from(dailyLogEntries).where(inArray(dailyLogEntries.logId, ids))).filter((e) => isOwnPackage(ctx, pk.get(e.packageId) ?? { partyId: null }));
    const photos = await db
      .select({ entityId: attachments.entityId, n: sql<number>`count(*)`.mapWith(Number) })
      .from(attachments)
      .where(and(eq(attachments.projectId, ctx.project.id), eq(attachments.entity, 'daily_log'), inArray(attachments.entityId, ids)))
      .groupBy(attachments.entityId);
    const photoBy = new Map(photos.map((p) => [p.entityId, p.n]));
    return logs.map((l) => {
      const es = entries.filter((e) => e.logId === l.id);
      const lab = es.filter((e) => e.kind === 'labor');
      const mac = es.filter((e) => e.kind === 'machine');
      return {
        ...l,
        workers: lab.reduce((a, e) => a + (e.count ?? 0), 0),
        laborHours: round2(lab.reduce((a, e) => a + (e.hours ?? 0), 0)),
        machineHours: round2(mac.reduce((a, e) => a + (e.hours ?? 0), 0)),
        laborCost: ctx.prices.cost ? round2(lab.reduce((a, e) => a + e.cost, 0)) : null,
        machineCost: ctx.prices.cost ? round2(mac.reduce((a, e) => a + e.cost, 0)) : null,
        workEntries: es.filter((e) => e.kind === 'work').length,
        entryCount: es.length,
        photoCount: photoBy.get(l.id) ?? 0,
      };
    });
  });

  /** One day's log (null when nothing is recorded yet). */
  app.get(`${P}/by-date/:date`, { preHandler: view }, async (req) => {
    const ctx = ctxOf(req);
    const { date } = parse(z.object({ date: zDate }), req.params);
    const [log] = await db.select().from(dailyLogs).where(and(eq(dailyLogs.projectId, ctx.project.id), eq(dailyLogs.date, date)));
    if (!log) return { log: null, entries: [] };
    const pk = new Map((await pkgsOf(ctx)).map((p) => [p.id, p]));
    const es = await db
      .select({ e: dailyLogEntries, boqCode: boqItems.code, boqName: boqItems.name, unit: boqItems.unit })
      .from(dailyLogEntries)
      .leftJoin(boqItems, eq(boqItems.id, dailyLogEntries.boqItemId))
      .where(eq(dailyLogEntries.logId, log.id));
    const [author] = log.createdBy ? await db.select({ name: users.name }).from(users).where(eq(users.id, log.createdBy)) : [];
    return {
      log: { ...log, createdByName: author?.name ?? null },
      entries: es
        .filter((x) => isOwnPackage(ctx, pk.get(x.e.packageId) ?? { partyId: null }))
        .map((x) => {
          const p = pk.get(x.e.packageId);
          return shapeEntry(ctx, x.e, { packageCode: p?.code ?? null, packageName: p?.name ?? null, boqCode: x.boqCode, boqName: x.boqName, unit: x.unit });
        }),
    };
  });

  /** Create or replace a day's log. Entries of packages the viewer cannot see are kept untouched (Կղ-7). */
  app.put(`${P}/by-date/:date`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { date } = parse(z.object({ date: zDate }), req.params);
    const body = parse(logBody, req.body);
    const pkgs = await pkgsOf(ctx);
    const pkById = new Map(pkgs.map((p) => [p.id, p]));
    const visible = (id: string) => {
      const p = pkById.get(id);
      return !!p && isOwnPackage(ctx, p);
    };
    for (const e of body.entries) {
      if (!pkById.has(e.packageId)) throw badRequest('package_not_found');
      if (!visible(e.packageId)) throw forbidden('not_your_package');
      if (e.kind === 'work' && !e.boqItemId) throw badRequest('work_entry_needs_boq_line');
    }
    const boqIds = [...new Set(body.entries.map((e) => e.boqItemId).filter(Boolean) as string[])];
    if (boqIds.length) {
      const its = await db.select({ id: boqItems.id, packageId: boqItems.packageId }).from(boqItems).where(and(eq(boqItems.projectId, ctx.project.id), inArray(boqItems.id, boqIds)));
      const byId = new Map(its.map((i) => [i.id, i]));
      for (const e of body.entries) if (e.boqItemId && byId.get(e.boqItemId)?.packageId !== e.packageId) throw badRequest('boq_item_not_in_package');
    }
    const { entries, ...head } = body;
    const [existing] = await db.select().from(dailyLogs).where(and(eq(dailyLogs.projectId, ctx.project.id), eq(dailyLogs.date, date)));
    const log = existing
      ? (await db.update(dailyLogs).set(head).where(eq(dailyLogs.id, existing.id)).returning())[0]
      : (await db.insert(dailyLogs).values({ ...head, projectId: ctx.project.id, date, createdBy: ctx.user.id }).returning())[0];
    const old = existing ? await db.select().from(dailyLogEntries).where(eq(dailyLogEntries.logId, log.id)) : [];
    const oldById = new Map(old.map((e) => [e.id, e]));
    const rate = await hourlyRates(ctx.project.id);
    // Cost: entered (if the viewer sees costs), kept/rescaled from the previous version, or estimated from hours × package rate.
    const costOf = (e: z.infer<typeof entryBody>) => {
      if (e.kind === 'work') return 0;
      if (ctx.prices.cost && e.cost != null) return round2(e.cost);
      const prev = e.id ? oldById.get(e.id) : undefined;
      if (prev && prev.kind === e.kind) {
        if ((prev.hours ?? 0) === (e.hours ?? 0) || !prev.hours) return prev.cost;
        return round2((prev.cost * (e.hours ?? 0)) / prev.hours);
      }
      return round2((e.hours ?? 0) * rate(e.packageId, e.kind));
    };
    const replaceable = old.filter((e) => visible(e.packageId)).map((e) => e.id);
    if (replaceable.length) await db.delete(dailyLogEntries).where(inArray(dailyLogEntries.id, replaceable));
    if (entries.length) {
      await db.insert(dailyLogEntries).values(
        entries.map((e) => ({
          logId: log.id,
          projectId: ctx.project.id,
          packageId: e.packageId,
          boqItemId: e.boqItemId ?? null,
          kind: e.kind,
          description: e.description ?? null,
          count: e.count ?? null,
          hours: e.kind === 'work' ? null : (e.hours ?? (e.count ? e.count * 8 : 0)),
          cost: costOf(e),
          qty: e.kind === 'work' ? (e.qty ?? 0) : null,
        })),
      );
    }
    await audit(ctx, 'daily_log', log.id, existing ? 'update' : 'create', `${date}: ${entries.length}`);
    return { id: log.id, date: log.date };
  });

  app.delete(`${P}/logs/:id`, { preHandler: edit }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const [log] = await db.select().from(dailyLogs).where(and(eq(dailyLogs.id, id), eq(dailyLogs.projectId, ctx.project.id)));
    if (!log) throw notFound();
    const es = await db.select().from(dailyLogEntries).where(eq(dailyLogEntries.logId, id));
    const pk = new Map((await pkgsOf(ctx)).map((p) => [p.id, p]));
    if (es.some((e) => !isOwnPackage(ctx, pk.get(e.packageId) ?? { partyId: null }))) throw forbidden('log_has_other_party_entries');
    await db.delete(dailyLogs).where(eq(dailyLogs.id, id));
    await audit(ctx, 'daily_log', id, 'delete', log.date);
    return { ok: true };
  });

  /** Monthly totals per package: labour & machine hours and cost (Ռ-7), plus work-done quantities by BOQ line. */
  app.get(`${P}/summary`, { preHandler: view }, async (req) => {
    const ctx = ctxOf(req);
    const q = parse(z.object({ month: zMonth.optional() }), req.query);
    const month = q.month ?? dataDateOf(ctx.project).slice(0, 7);
    const rows = await db
      .select({
        packageId: dailyLogEntries.packageId,
        kind: dailyLogEntries.kind,
        count: sql<number>`coalesce(sum(${dailyLogEntries.count}), 0)`.mapWith(Number),
        hours: sql<number>`coalesce(sum(${dailyLogEntries.hours}), 0)`.mapWith(Number),
        cost: sql<number>`coalesce(sum(${dailyLogEntries.cost}), 0)`.mapWith(Number),
        days: sql<number>`count(distinct ${dailyLogs.date})`.mapWith(Number),
      })
      .from(dailyLogEntries)
      .innerJoin(dailyLogs, eq(dailyLogs.id, dailyLogEntries.logId))
      .where(and(eq(dailyLogEntries.projectId, ctx.project.id), sql`to_char(${dailyLogs.date}::date, 'YYYY-MM') = ${month}`))
      .groupBy(dailyLogEntries.packageId, dailyLogEntries.kind);
    const pkgs = (await pkgsOf(ctx)).filter((p) => isOwnPackage(ctx, p));
    const byPkg = (p: Pkg) => {
      const lab = rows.find((r) => r.packageId === p.id && r.kind === 'labor');
      const mac = rows.find((r) => r.packageId === p.id && r.kind === 'machine');
      return {
        packageId: p.id,
        code: p.code,
        name: p.name,
        workerDays: lab?.count ?? 0,
        laborHours: round2(lab?.hours ?? 0),
        laborCost: ctx.prices.cost ? round2(lab?.cost ?? 0) : null,
        machineHours: round2(mac?.hours ?? 0),
        machineCost: ctx.prices.cost ? round2(mac?.cost ?? 0) : null,
        days: Math.max(lab?.days ?? 0, mac?.days ?? 0),
      };
    };
    const packages = pkgs.map(byPkg).filter((r) => r.laborHours || r.machineHours || r.workerDays);
    const work = await db
      .select({ boqItemId: dailyLogEntries.boqItemId, code: boqItems.code, name: boqItems.name, unit: boqItems.unit, packageId: dailyLogEntries.packageId, qty: sql<number>`coalesce(sum(${dailyLogEntries.qty}), 0)`.mapWith(Number) })
      .from(dailyLogEntries)
      .innerJoin(dailyLogs, eq(dailyLogs.id, dailyLogEntries.logId))
      .innerJoin(boqItems, eq(boqItems.id, dailyLogEntries.boqItemId))
      .where(and(eq(dailyLogEntries.projectId, ctx.project.id), eq(dailyLogEntries.kind, 'work'), sql`to_char(${dailyLogs.date}::date, 'YYYY-MM') = ${month}`))
      .groupBy(dailyLogEntries.boqItemId, boqItems.code, boqItems.name, boqItems.unit, dailyLogEntries.packageId);
    const ownIds = new Set(pkgs.map((p) => p.id));
    const sum = (k: 'laborHours' | 'machineHours' | 'workerDays') => round2(packages.reduce((a, r) => a + r[k], 0));
    const sumC = (k: 'laborCost' | 'machineCost') => (ctx.prices.cost ? round2(packages.reduce((a, r) => a + (r[k] ?? 0), 0)) : null);
    return {
      month,
      packages,
      work: work.filter((w) => ownIds.has(w.packageId)).sort((a, b) => a.code.localeCompare(b.code)),
      totals: { workerDays: sum('workerDays'), laborHours: sum('laborHours'), machineHours: sum('machineHours'), laborCost: sumC('laborCost'), machineCost: sumC('machineCost') },
    };
  });
}
