/**
 * Stakeholders (Շ-1 … Շ-4): register with relationship, influence/interest grid, reporting obligations that become
 * recurring tasks and stay linked to them.
 */
import type { FastifyInstance } from 'fastify';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { RECURRENCE } from '@exact/shared';
import { db } from '../db/client';
import { stakeholderReports, stakeholders, tasks, users } from '../db/schema';
import { ctxOf, projectGuard, type ProjectCtx } from '../lib/access';
import { audit, notify } from '../lib/audit';
import { notFound, parse, zDate, zId } from '../lib/http';
import { createTask, onlyPresent, OPEN_TASK_STATUSES } from '../lib/tasks';

const shBody = z.object({
  name: z.string().trim().min(2).max(300),
  type: z.string().trim().min(2).max(60), // Շ-1: default list + custom types
  organization: z.string().trim().max(300).nullish(),
  contact: z.string().trim().max(500).nullish(),
  relationship: z.string().trim().max(2000).nullish(),
  influence: z.coerce.number().int().min(1).max(5).default(3),
  interest: z.coerce.number().int().min(1).max(5).default(3),
  notes: z.string().trim().max(5000).nullish(),
});
const FREQ = RECURRENCE.filter((r) => r !== 'none') as unknown as [string, ...string[]];
const reportBody = z.object({
  title: z.string().trim().min(2).max(300),
  frequency: z.enum(FREQ),
  ownerId: zId.nullish(),
  nextDue: zDate,
});

async function loadStakeholder(ctx: ProjectCtx, id: string) {
  const [s] = await db.select().from(stakeholders).where(and(eq(stakeholders.id, id), eq(stakeholders.projectId, ctx.project.id)));
  if (!s) throw notFound();
  return s;
}

export default async function stakeholderRoutes(app: FastifyInstance) {
  const view = { preHandler: projectGuard('stakeholders', 'view', 'stakeholders') };
  const edit = { preHandler: projectGuard('stakeholders', 'edit', 'stakeholders') };

  app.get('/projects/:projectId/stakeholders', view, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db.select().from(stakeholders).where(eq(stakeholders.projectId, ctx.project.id)).orderBy(asc(stakeholders.createdAt));
    const reps = await db
      .select({ r: stakeholderReports, ownerName: users.name })
      .from(stakeholderReports)
      .leftJoin(users, eq(users.id, stakeholderReports.ownerId))
      .where(eq(stakeholderReports.projectId, ctx.project.id))
      .orderBy(asc(stakeholderReports.nextDue));
    const taskIds = reps.map((r) => r.r.taskId).filter(Boolean) as string[];
    const ts = taskIds.length ? await db.select({ id: tasks.id, status: tasks.status, dueDate: tasks.dueDate }).from(tasks).where(inArray(tasks.id, taskIds)) : [];
    return rows.map((s) => ({
      ...s,
      reports: reps.filter((r) => r.r.stakeholderId === s.id).map((r) => ({ ...r.r, ownerName: r.ownerName, task: ts.find((t) => t.id === r.r.taskId) ?? null })),
    }));
  });

  app.post('/projects/:projectId/stakeholders', edit, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(shBody, req.body);
    const [s] = await db.insert(stakeholders).values({ ...body, projectId: ctx.project.id }).returning();
    await audit(ctx, 'stakeholder', s.id, 'create', s.name);
    return s;
  });

  app.patch('/projects/:projectId/stakeholders/:id', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const s0 = await loadStakeholder(ctx, id);
    const body = onlyPresent(parse(shBody.partial(), req.body), req.body);
    const [s] = await db.update(stakeholders).set(body).where(eq(stakeholders.id, s0.id)).returning();
    await audit(ctx, 'stakeholder', s.id, 'update', s.name);
    return s;
  });

  app.delete('/projects/:projectId/stakeholders/:id', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const s = await loadStakeholder(ctx, id);
    const reps = await db.select().from(stakeholderReports).where(eq(stakeholderReports.stakeholderId, s.id));
    const tids = reps.map((r) => r.taskId).filter(Boolean) as string[];
    if (tids.length) await db.update(tasks).set({ status: 'cancelled' }).where(and(inArray(tasks.id, tids), inArray(tasks.status, OPEN_TASK_STATUSES)));
    await db.delete(stakeholders).where(eq(stakeholders.id, s.id));
    await audit(ctx, 'stakeholder', s.id, 'delete', s.name);
    return { ok: true };
  });

  /** Շ-3: a reporting obligation automatically becomes a recurring task (Շ-4) with an owner. */
  app.post('/projects/:projectId/stakeholders/:id/reports', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const s = await loadStakeholder(ctx, id);
    const body = parse(reportBody, req.body);
    const [r] = await db.insert(stakeholderReports).values({ ...body, projectId: ctx.project.id, stakeholderId: s.id }).returning();
    const t = await createTask({
      projectId: ctx.project.id, group: 'office', title: `${body.title} → ${s.name}`, assigneeId: body.ownerId ?? ctx.user.id, dueDate: body.nextDue,
      recurrence: body.frequency, source: 'report', sourceId: r.id, createdBy: ctx.user.id,
    });
    const [u] = await db.update(stakeholderReports).set({ taskId: t.id }).where(eq(stakeholderReports.id, r.id)).returning();
    await audit(ctx, 'stakeholder_report', r.id, 'create', `${s.name}: ${body.title}`);
    if (t.assigneeId && t.assigneeId !== ctx.user.id) await notify([t.assigneeId], ctx.project.id, `Պարբերական հաշվետվություն՝ ${t.title}`, `/p/${ctx.project.id}/tasks`);
    return { ...u, task: t };
  });

  /** Changing the obligation updates its open task (title, owner, due, frequency). */
  app.patch('/projects/:projectId/stakeholders/reports/:rid', edit, async (req) => {
    const ctx = ctxOf(req);
    const { rid } = req.params as { rid: string };
    const body = onlyPresent(parse(reportBody.partial(), req.body), req.body);
    const [r0] = await db.select().from(stakeholderReports).where(and(eq(stakeholderReports.id, rid), eq(stakeholderReports.projectId, ctx.project.id)));
    if (!r0) throw notFound();
    const [r] = await db.update(stakeholderReports).set(body).where(eq(stakeholderReports.id, r0.id)).returning();
    if (r.taskId) {
      const [s] = await db.select().from(stakeholders).where(eq(stakeholders.id, r.stakeholderId));
      await db
        .update(tasks)
        .set({ title: `${r.title} → ${s.name}`, assigneeId: r.ownerId, dueDate: r.nextDue, recurrence: r.frequency })
        .where(and(eq(tasks.id, r.taskId), inArray(tasks.status, OPEN_TASK_STATUSES)));
    }
    await audit(ctx, 'stakeholder_report', r.id, 'update', r.title);
    return r;
  });

  app.delete('/projects/:projectId/stakeholders/reports/:rid', edit, async (req) => {
    const ctx = ctxOf(req);
    const { rid } = req.params as { rid: string };
    const [r] = await db.select().from(stakeholderReports).where(and(eq(stakeholderReports.id, rid), eq(stakeholderReports.projectId, ctx.project.id)));
    if (!r) throw notFound();
    if (r.taskId) await db.update(tasks).set({ status: 'cancelled' }).where(and(eq(tasks.id, r.taskId), inArray(tasks.status, OPEN_TASK_STATUSES)));
    await db.delete(stakeholderReports).where(eq(stakeholderReports.id, r.id));
    await audit(ctx, 'stakeholder_report', r.id, 'delete', r.title);
    return { ok: true };
  });
}
