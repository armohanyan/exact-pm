/**
 * Risks (Ռս-1 … Ռս-5): register, 5×5 heat map, reserve in money and days, response action → task, AI suggestions
 * that enter the register only after a human approves.
 */
import type { FastifyInstance } from 'fastify';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { RISK_STATUS, estimateTotals } from '@exact/shared';
import { db } from '../db/client';
import { boqItems, risks, tasks, users } from '../db/schema';
import { ctxOf, projectGuard, type ProjectCtx } from '../lib/access';
import { audit, notify } from '../lib/audit';
import { badRequest, conflict, notFound, parse, zDate, zId } from '../lib/http';
import { dataDateOf, markupsOf } from '../lib/projectData';
import { impactLevel, riskReserve, riskScore, suggestRisks } from '../lib/risk';
import { createTask, onlyPresent } from '../lib/tasks';

const RESPONSE_TYPES = ['avoid', 'mitigate', 'transfer', 'accept'] as const;
const riskBody = z.object({
  title: z.string().trim().min(2).max(300),
  description: z.string().trim().max(5000).nullish(),
  category: z.string().trim().max(60).nullish(),
  probability: z.coerce.number().int().min(1).max(5),
  impactMoney: z.coerce.number().min(0).default(0),
  impactDays: z.coerce.number().int().min(0).default(0),
  ownerId: zId.nullish(),
  responseType: z.enum(RESPONSE_TYPES).nullish(),
  response: z.string().trim().max(5000).nullish(),
  status: z.enum(RISK_STATUS).optional(),
});

async function loadRisk(ctx: ProjectCtx, id: string) {
  const [r] = await db.select().from(risks).where(and(eq(risks.id, id), eq(risks.projectId, ctx.project.id)));
  if (!r) throw notFound();
  return r;
}

async function nextCode(projectId: string) {
  const rows = await db.select({ code: risks.code }).from(risks).where(eq(risks.projectId, projectId));
  const max = rows.reduce((a, r) => Math.max(a, Number(/(\d+)$/.exec(r.code)?.[1] ?? 0)), 0);
  return (n = 0) => `R-${String(max + 1 + n).padStart(2, '0')}`;
}

/** Approximate contract budget (direct) — used to scale rule-library suggestions. */
async function budgetOf(ctx: ProjectCtx) {
  const items = await db.select().from(boqItems).where(eq(boqItems.projectId, ctx.project.id));
  const t = estimateTotals(
    items.map((i) => ({ id: i.id, qty: Number(i.qty), contractUnitPrice: i.contractUnitPrice, costUnit: null })),
    markupsOf(ctx.project),
  );
  return t.contract.direct;
}

export default async function riskRoutes(app: FastifyInstance) {
  const view = { preHandler: projectGuard('risks', 'view', 'risks') };
  const edit = { preHandler: projectGuard('risks', 'edit', 'risks') };

  app.get('/projects/:projectId/risks', view, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db
      .select({ r: risks, ownerName: users.name })
      .from(risks)
      .leftJoin(users, eq(users.id, risks.ownerId))
      .where(eq(risks.projectId, ctx.project.id))
      .orderBy(asc(risks.code));
    const taskIds = rows.map((r) => r.r.taskId).filter(Boolean) as string[];
    const ts = taskIds.length ? await db.select({ id: tasks.id, status: tasks.status, dueDate: tasks.dueDate }).from(tasks).where(inArray(tasks.id, taskIds)) : [];
    const items = rows.map((r) => ({
      ...r.r,
      impactMoney: ctx.prices.contract ? r.r.impactMoney : null,
      ownerName: r.ownerName,
      impactLevel: impactLevel(Number(r.r.impactMoney), r.r.impactDays),
      score: riskScore(r.r),
      task: ts.find((t) => t.id === r.r.taskId) ?? null,
    }));
    // 5×5 heat map of active risks: heat[probability-1][impact-1] = count
    const heat = Array.from({ length: 5 }, () => Array(5).fill(0) as number[]);
    for (const r of items) if (r.status === 'open' || r.status === 'mitigating') heat[r.probability - 1][r.impactLevel - 1]++;
    const reserve = riskReserve(rows.map((r) => r.r));
    return { items, heat, reserve: { ...reserve, money: ctx.prices.contract ? reserve.money : null }, currency: ctx.project.currency };
  });

  app.post('/projects/:projectId/risks', edit, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(riskBody, req.body);
    const code = (await nextCode(ctx.project.id))();
    const [r] = await db.insert(risks).values({ ...body, status: body.status ?? 'open', code, projectId: ctx.project.id, source: 'manual' }).returning();
    await audit(ctx, 'risk', r.id, 'create', `${r.code} ${r.title}`);
    return r;
  });

  app.patch('/projects/:projectId/risks/:id', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const r0 = await loadRisk(ctx, id);
    const body = onlyPresent(parse(riskBody.partial(), req.body), req.body);
    const [r] = await db.update(risks).set(body).where(eq(risks.id, r0.id)).returning();
    await audit(ctx, 'risk', r.id, 'update', r.code, body);
    return r;
  });

  app.delete('/projects/:projectId/risks/:id', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const r = await loadRisk(ctx, id);
    await db.delete(risks).where(eq(risks.id, r.id));
    await audit(ctx, 'risk', r.id, 'delete', r.code);
    return { ok: true };
  });

  /** Ռս-3: a proposed (AI) risk enters the register only after a human approves it. */
  app.post('/projects/:projectId/risks/:id/approve', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const r0 = await loadRisk(ctx, id);
    if (r0.status !== 'proposed') throw conflict('not_proposed');
    const body = onlyPresent(parse(riskBody.partial(), req.body ?? {}), req.body);
    const [r] = await db.update(risks).set({ ...body, status: 'open' }).where(eq(risks.id, r0.id)).returning();
    await audit(ctx, 'risk', r.id, 'approve', `${r.code} ${r.title}`);
    return r;
  });

  app.post('/projects/:projectId/risks/:id/reject', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const r0 = await loadRisk(ctx, id);
    if (r0.status !== 'proposed') throw conflict('not_proposed');
    const [r] = await db.update(risks).set({ status: 'rejected' }).where(eq(risks.id, r0.id)).returning();
    await audit(ctx, 'risk', r.id, 'reject', r.code);
    return r;
  });

  /** Ռս-5: the response action becomes a task. */
  app.post('/projects/:projectId/risks/:id/task', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const r = await loadRisk(ctx, id);
    if (r.status === 'proposed' || r.status === 'rejected') throw conflict('risk_not_in_register');
    const body = parse(z.object({ assigneeId: zId.nullish(), dueDate: zDate.nullish(), group: z.enum(['site', 'office']).default('office') }), req.body ?? {});
    if (!r.response) throw badRequest('response_required');
    const assigneeId = body.assigneeId ?? r.ownerId ?? ctx.user.id;
    const due = body.dueDate ?? (() => {
      const d = new Date(`${dataDateOf(ctx.project)}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 14);
      return d.toISOString().slice(0, 10);
    })();
    const t = await createTask({
      projectId: ctx.project.id, group: body.group, title: `${r.code}: ${r.response}`.slice(0, 300), description: r.title, assigneeId, dueDate: due,
      priority: r.probability >= 4 ? 'high' : 'normal', source: 'risk', sourceId: r.id, createdBy: ctx.user.id,
    });
    const [u] = await db.update(risks).set({ taskId: t.id, status: r.status === 'open' ? 'mitigating' : r.status }).where(eq(risks.id, r.id)).returning();
    await audit(ctx, 'risk', r.id, 'task', t.title);
    if (assigneeId !== ctx.user.id) await notify([assigneeId], ctx.project.id, `Ռիսկի արձագանք՝ ${t.title}`, `/p/${ctx.project.id}/tasks`);
    return { risk: u, task: t };
  });

  /** Ռս-2: AI suggestions (Claude when configured, else the built-in library) stored as `proposed`. */
  app.post('/projects/:projectId/risks/suggest', edit, async (req) => {
    const ctx = ctxOf(req);
    const existing = await db.select({ title: risks.title }).from(risks).where(eq(risks.projectId, ctx.project.id));
    const titles = new Set(existing.map((e) => e.title.trim().toLowerCase()));
    const res = await suggestRisks(ctx.project.id, await budgetOf(ctx), existing.map((e) => e.title));
    const fresh = res.items.filter((s) => !titles.has(s.title.trim().toLowerCase())).slice(0, 8);
    const code = await nextCode(ctx.project.id);
    const created = fresh.length
      ? await db
          .insert(risks)
          .values(fresh.map((s, i) => ({ ...s, code: code(i), projectId: ctx.project.id, status: 'proposed', source: 'ai' })))
          .returning()
      : [];
    await audit(ctx, 'risk', null, 'suggest', `${res.source}: ${created.length}`);
    return { source: res.source, created: created.length, items: created };
  });
}
