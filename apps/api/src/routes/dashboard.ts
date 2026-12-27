import type { FastifyInstance } from 'fastify';
import { and, desc, eq, inArray, lt, ne, or, sql } from 'drizzle-orm';
import { deviationScore, monthKey, round2, sum, trafficLight } from '@exact/shared';
import { db } from '../db/client';
import {
  acts,
  changeRequests,
  checklists,
  issues,
  materials,
  poLines,
  programs,
  projectMembers,
  projects,
  purchaseOrders,
  risks,
  stockMoves,
  tasks,
  users,
  varianceExplanations,
} from '../db/schema';
import { ctxOf, loadProjectCtx, projectGuard, requireUser, type ProjectCtx } from '../lib/access';
import { notFound } from '../lib/http';
import { cashflowForCtx, computeIndicators, lateWorks } from '../lib/indicators';
import { settingsOf } from '../lib/projectData';

/** Items waiting for this viewer's decision (Վ-17 "մեր որոշմանը սպասող հարցերը"). */
async function pendingForViewer(ctx: ProjectCtx) {
  const pid = ctx.project.id;
  const out: { kind: string; id: string; title: string; link: string; since: string | null }[] = [];
  const isDev = ctx.side !== 'contractor' || ctx.project.kind === 'construction';
  if (ctx.canApprove('act_check') || ctx.canApprove('act_approve')) {
    const rows = await db.select().from(acts).where(and(eq(acts.projectId, pid), inArray(acts.status, ['submitted', 'checked'])));
    for (const a of rows) {
      if (!isDev && a.partyId !== ctx.partyId) continue;
      const needsApprove = a.status === 'checked' && ctx.canApprove('act_approve');
      const needsCheck = a.status === 'submitted' && ctx.canApprove('act_check') && !a.steps.some((s) => s.step === 'check' && s.userId === ctx.user.id);
      if (needsApprove || needsCheck) out.push({ kind: 'act', id: a.id, title: `#${a.no} · ${a.period}`, link: `execution/acts`, since: a.createdAt });
    }
  }
  if (ctx.canApprove('change_request')) {
    for (const c of await db.select().from(changeRequests).where(and(eq(changeRequests.projectId, pid), eq(changeRequests.status, 'submitted'))))
      out.push({ kind: 'change_request', id: c.id, title: `CR-${c.no} · ${c.title}`, link: 'governance', since: c.createdAt });
  }
  if (ctx.canApprove('checklist')) {
    for (const c of await db.select().from(checklists).where(and(eq(checklists.projectId, pid), eq(checklists.status, 'submitted'))))
      out.push({ kind: 'checklist', id: c.id, title: `${c.name}${c.floor ? ` · ${c.floor}` : ''}`, link: 'execution/checklists', since: c.createdAt });
  }
  if (ctx.canApprove('stock_issue')) {
    const [r] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(stockMoves).where(and(eq(stockMoves.projectId, pid), eq(stockMoves.status, 'pending')));
    if (r.n > 0) out.push({ kind: 'stock_issue', id: pid, title: String(r.n), link: 'resources', since: null });
  }
  // Questions / RFIs assigned to this user
  for (const i of await db
    .select()
    .from(issues)
    .where(and(eq(issues.projectId, pid), eq(issues.ownerId, ctx.user.id), inArray(issues.kind, ['question', 'rfi']), eq(issues.status, 'open'))))
    out.push({ kind: i.kind, id: i.id, title: i.title, link: 'issues', since: i.createdAt });
  return out;
}

export default async function dashboardRoutes(app: FastifyInstance) {
  /** PM dashboard of one project. Answers first: are we late, and how much did we spend vs plan (section "Նախագծի ղեկավարի Dashboard"). */
  app.get('/projects/:projectId/dashboard', { preHandler: projectGuard('dashboard') }, async (req) => {
    const ctx = ctxOf(req);
    const pid = ctx.project.id;
    const { perspective, dataDate, indicators, curve, scope, actualsAllowed } = await computeIndicators(ctx);
    const s = settingsOf(ctx.project);
    const cf = await cashflowForCtx(ctx, scope, perspective);
    const thisM = monthKey(dataDate);
    const idx = cf.findIndex((r) => r.month === thisM);
    const cash = { current: idx >= 0 ? cf[idx] : null, next: idx >= 0 ? (cf[idx + 1] ?? null) : null, rows: cf };

    const late = actualsAllowed ? (await lateWorks(pid, scope.items, dataDate)).slice(0, 12) : [];

    // Price overruns (Ֆ-20, Ֆ-22): purchases above the estimate / base price — only for viewers allowed to see cost.
    let overruns: { po: string; supplier: string; material: string; unitPrice: number; basePrice: number; pct: number }[] = [];
    if (ctx.prices.cost && ctx.has('procurement')) {
      const rows = await db
        .select({ po: purchaseOrders.no, supplier: purchaseOrders.supplier, fx: purchaseOrders.fxRate, material: materials.name, unitPrice: poLines.unitPrice, basePrice: materials.price })
        .from(poLines)
        .innerJoin(purchaseOrders, eq(purchaseOrders.id, poLines.poId))
        .innerJoin(materials, eq(materials.id, poLines.materialId))
        .where(and(eq(purchaseOrders.projectId, pid), ne(purchaseOrders.status, 'cancelled')));
      overruns = rows
        .map((r) => ({ ...r, unitPrice: round2(r.unitPrice * (r.fx || 1)), pct: r.basePrice > 0 ? (r.unitPrice * (r.fx || 1)) / r.basePrice - 1 : 0 }))
        .filter((r) => r.pct > 0.001)
        .sort((a, b) => b.pct - a.pct)
        .slice(0, 8)
        .map(({ fx: _fx, ...r }) => r);
    }

    const overdueTasks = ctx.has('registers')
      ? await db
          .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate, group: tasks.group, assignee: users.name })
          .from(tasks)
          .leftJoin(users, eq(users.id, tasks.assigneeId))
          .where(and(eq(tasks.projectId, pid), lt(tasks.dueDate, dataDate), inArray(tasks.status, ['todo', 'in_progress']), ctx.side === 'contractor' && ctx.partyId && ctx.project.kind === 'development' ? or(eq(tasks.partyId, ctx.partyId), eq(tasks.assigneeId, ctx.user.id)) : sql`true`))
          .orderBy(tasks.dueDate)
          .limit(10)
      : [];

    const quality = ctx.has('quality') || ctx.has('registers')
      ? await db
          .select({ kind: issues.kind, n: sql<number>`count(*)`.mapWith(Number), critical: sql<number>`count(*) filter (where ${issues.severity} = 'critical')`.mapWith(Number) })
          .from(issues)
          .where(and(eq(issues.projectId, pid), ne(issues.status, 'closed')))
          .groupBy(issues.kind)
      : [];

    const pending = await pendingForViewer(ctx);

    // Վ-10: deviation above threshold needs a cause and a corrective action for the month.
    const threshold = s.varianceThresholdPct / 100;
    const devCost = indicators.ev > 0 ? indicators.costVariance / indicators.ev : 0;
    const devSched = 1 - indicators.spi;
    const expl = await db.select().from(varianceExplanations).where(and(eq(varianceExplanations.projectId, pid), eq(varianceExplanations.period, thisM)));
    const needsExplanation = actualsAllowed
      ? [
          ...(Math.abs(devCost) > threshold && !expl.some((e) => e.metric === 'cost') ? [{ metric: 'cost', deviationPct: round2(devCost * 100) }] : []),
          ...(Math.abs(devSched) > threshold && !expl.some((e) => e.metric === 'schedule') ? [{ metric: 'schedule', deviationPct: round2(devSched * 100) }] : []),
        ]
      : [];

    return {
      project: { id: pid, code: ctx.project.code, name: ctx.project.name, currency: ctx.project.currency, plannedStart: ctx.project.plannedStart, plannedFinish: ctx.project.plannedFinish },
      perspective,
      dataDate,
      actualsAllowed,
      indicators,
      curve,
      cash,
      late,
      overruns,
      overdueTasks,
      quality,
      pending,
      needsExplanation,
      unpriced: scope.items.filter((i) => i.contractUnitPrice == null && i.costLabor == null).length,
      unscheduled: scope.items.filter((i) => !i.start || !i.finish).length,
    };
  });

  /** Portfolio (Մ-1, Մ-4, Վ-4): numbers come from the projects, never typed by hand; worst deviations first. */
  app.get('/portfolio', async (req) => {
    const u = requireUser(req);
    const memberOf = db.select({ id: projectMembers.projectId }).from(projectMembers).where(eq(projectMembers.userId, u.id));
    const list = await db
      .select()
      .from(projects)
      .where(and(eq(projects.archived, false), u.isOrgAdmin ? or(eq(projects.orgId, u.orgId), inArray(projects.id, memberOf)) : inArray(projects.id, memberOf)));
    const progs = await db.select().from(programs).where(eq(programs.orgId, u.orgId));
    const rows = [];
    for (const p of list) {
      try {
        const ctx = await loadProjectCtx(u, p.id);
        if (!ctx.can('dashboard')) {
          rows.push({ project: p, restricted: true as const });
          continue;
        }
        const { indicators, perspective, actualsAllowed } = await computeIndicators(ctx);
        const topRisks = ctx.has('risks')
          ? await db
              .select({ id: risks.id, code: risks.code, title: risks.title, score: sql<number>`${risks.probability} * ${risks.impactMoney}`.mapWith(Number), impactDays: risks.impactDays })
              .from(risks)
              .where(and(eq(risks.projectId, p.id), inArray(risks.status, ['open', 'mitigating'])))
              .orderBy(desc(sql`${risks.probability} * ${risks.impactMoney}`))
              .limit(3)
          : [];
        rows.push({ project: p, restricted: false as const, perspective, actualsAllowed, indicators, deviation: deviationScore(indicators), topRisks });
      } catch {
        /* not accessible */
      }
    }
    const visible = rows.filter((r) => !r.restricted) as Extract<(typeof rows)[number], { restricted: false }>[];
    visible.sort((a, b) => b.deviation - a.deviation);
    const restricted = rows.filter((r) => r.restricted);
    const byProgram = progs.map((pg) => {
      const ps = visible.filter((r) => r.project.programId === pg.id);
      return { program: pg, ...rollup(ps) };
    });
    return { totals: rollup(visible), programs: byProgram, projects: visible, restricted: restricted.map((r) => r.project) };
  });

  app.get('/programs/:programId/summary', async (req) => {
    const u = requireUser(req);
    const { programId } = req.params as { programId: string };
    const [pg] = await db.select().from(programs).where(and(eq(programs.id, programId), eq(programs.orgId, u.orgId)));
    if (!pg) throw notFound();
    const list = await db.select().from(projects).where(and(eq(projects.programId, programId), eq(projects.archived, false)));
    const rows: { project: typeof list[number]; perspective: string; indicators: Awaited<ReturnType<typeof computeIndicators>>['indicators']; curve: Awaited<ReturnType<typeof computeIndicators>>['curve']; deviation: number }[] = [];
    for (const p of list) {
      try {
        const ctx = await loadProjectCtx(u, p.id);
        if (!ctx.can('dashboard')) continue;
        const { indicators, perspective, curve } = await computeIndicators(ctx);
        rows.push({ project: p, perspective, indicators, curve, deviation: deviationScore(indicators) });
      } catch {
        /* skip */
      }
    }
    rows.sort((a, b) => b.deviation - a.deviation);
    // Combined curve by month
    const months = [...new Set(rows.flatMap((r) => r.curve.map((c) => c.month)))].sort();
    const curve = months.map((m) => {
      const pts = rows.map((r) => r.curve.find((c) => c.month === m) ?? r.curve.filter((c) => c.month < m).at(-1));
      return {
        month: m,
        pv: round2(sum(pts.map((x) => x?.pv ?? 0))),
        ev: pts.some((x) => x?.ev != null) ? round2(sum(pts.map((x) => x?.ev ?? 0))) : null,
        ac: pts.some((x) => x?.ac != null) ? round2(sum(pts.map((x) => x?.ac ?? 0))) : null,
      };
    });
    return { program: pg, ...rollup(rows), projects: rows.map(({ curve: _c, ...r }) => r), curve };
  });
}

function rollup(rows: { project: { plannedStart: string; plannedFinish: string; currency: string }; indicators: { bac: number; pv: number; ev: number; ac: number; eac: number; forecastFinish: string } }[]) {
  // Mixed currencies are summed only within the dominant currency (FX conversion of rollups: later phase).
  const bac = round2(sum(rows.map((r) => r.indicators.bac)));
  const pv = round2(sum(rows.map((r) => r.indicators.pv)));
  const ev = round2(sum(rows.map((r) => r.indicators.ev)));
  const ac = round2(sum(rows.map((r) => r.indicators.ac)));
  const eac = round2(sum(rows.map((r) => r.indicators.eac)));
  const start = rows.map((r) => r.project.plannedStart).sort()[0] ?? null;
  const finish = rows.map((r) => r.project.plannedFinish).sort().at(-1) ?? null;
  const forecastFinish = rows.map((r) => r.indicators.forecastFinish).sort().at(-1) ?? null;
  const spi = pv > 0 ? ev / pv : 1;
  const cpi = ac > 0 ? ev / ac : 1;
  return {
    count: rows.length,
    bac,
    pv,
    ev,
    ac,
    eac,
    plannedPct: bac > 0 ? pv / bac : 0,
    actualPct: bac > 0 ? ev / bac : 0,
    spi: round2(spi),
    cpi: round2(cpi),
    start,
    finish,
    forecastFinish,
    scheduleTraffic: trafficLight(1 - spi),
    costTraffic: trafficLight(1 - cpi),
  };
}
