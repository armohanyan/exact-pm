/**
 * Registers (Հ-5, feature `registers`): tasks (Վ-12, Շ-4), meetings (Վ-11, Վ-13), issues — defects, open questions,
 * RFIs to the designer (Վ-8), safety violations and incidents.
 */
import type { FastifyInstance } from 'fastify';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ISSUE_KINDS, ISSUE_STATUS, RECURRENCE, TASK_GROUPS, TASK_STATUS, addDays } from '@exact/shared';
import { db } from '../db/client';
import { issues, meetings, projectParties, tasks, users, workPackages } from '../db/schema';
import { ctxOf, projectGuard, type ProjectCtx } from '../lib/access';
import { audit, notify } from '../lib/audit';
import { badRequest, forbidden, HttpError, notFound, parse, zDate, zId } from '../lib/http';
import { dataDateOf, nextNo } from '../lib/projectData';
import { buildAgenda, OPEN_ISSUE_STATUSES, visiblePackageIds } from '../lib/quality';
import { completeTask, createTask, onlyPresent, OPEN_TASK_STATUSES } from '../lib/tasks';

const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;

const taskBody = z.object({
  group: z.enum(TASK_GROUPS).default('office'),
  title: z.string().trim().min(2).max(300),
  description: z.string().trim().max(5000).nullish(),
  assigneeId: zId.nullish(),
  partyId: zId.nullish(),
  dueDate: zDate.nullish(),
  status: z.enum(TASK_STATUS).default('todo'),
  priority: z.enum(PRIORITIES).default('normal'),
  recurrence: z.enum(RECURRENCE).default('none'),
  source: z.string().max(40).optional(),
  sourceId: zId.nullish(),
});

/** Կղ-3: contractor-side members see only tasks of their party or assigned to them. */
function taskScope(ctx: ProjectCtx) {
  if (ctx.side === 'contractor' && ctx.partyId) return or(eq(tasks.partyId, ctx.partyId), eq(tasks.assigneeId, ctx.user.id));
  return undefined;
}

async function loadTask(ctx: ProjectCtx, id: string) {
  const scope = taskScope(ctx);
  const [t] = await db.select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.projectId, ctx.project.id), scope ?? sql`true`));
  if (!t) throw notFound();
  return t;
}

async function loadIssue(ctx: ProjectCtx, id: string) {
  const [i] = await db.select().from(issues).where(and(eq(issues.id, id), eq(issues.projectId, ctx.project.id)));
  if (!i) throw notFound();
  const vis = await visiblePackageIds(ctx);
  if (vis && i.packageId && !vis.has(i.packageId) && i.ownerId !== ctx.user.id && i.raisedBy !== ctx.user.id) throw notFound();
  return i;
}

/** Where a task came from — used by the UI to link back (risk, report, checklist, meeting, CR, issue). */
function sourceLink(projectId: string, source: string, sourceId: string | null) {
  if (!sourceId) return null;
  const base = `/p/${projectId}`;
  switch (source) {
    case 'meeting': return `${base}/meetings/${sourceId}`;
    case 'risk': return `${base}/risks`;
    case 'report': return `${base}/stakeholders`;
    case 'checklist': return `${base}/execution/checklists/${sourceId}`;
    case 'cr': return `${base}/governance/change-requests/${sourceId}`;
    case 'issue': return `${base}/issues?id=${sourceId}`;
    default: return null;
  }
}

export default async function registerRoutes(app: FastifyInstance) {
  /* ───────────── Tasks (Վ-12) ───────────── */

  app.get('/projects/:projectId/tasks', { preHandler: projectGuard('tasks', 'view', 'registers') }, async (req) => {
    const ctx = ctxOf(req);
    const q = req.query as { group?: string; status?: string; assigneeId?: string; mine?: string; open?: string };
    const conds = [eq(tasks.projectId, ctx.project.id)];
    const scope = taskScope(ctx);
    if (scope) conds.push(scope);
    if (q.group) conds.push(eq(tasks.group, q.group));
    if (q.status) conds.push(eq(tasks.status, q.status));
    if (q.open === '1') conds.push(inArray(tasks.status, OPEN_TASK_STATUSES));
    if (q.assigneeId) conds.push(eq(tasks.assigneeId, q.assigneeId));
    if (q.mine === '1') conds.push(eq(tasks.assigneeId, ctx.user.id));
    const rows = await db
      .select({ t: tasks, assigneeName: users.name, partyName: projectParties.name })
      .from(tasks)
      .leftJoin(users, eq(users.id, tasks.assigneeId))
      .leftJoin(projectParties, eq(projectParties.id, tasks.partyId))
      .where(and(...conds))
      .orderBy(asc(sql`coalesce(${tasks.dueDate}, '9999-12-31')`), desc(tasks.createdAt));
    const date = dataDateOf(ctx.project);
    return {
      dataDate: date,
      items: rows.map((r) => ({
        ...r.t,
        assigneeName: r.assigneeName,
        partyName: r.partyName,
        overdue: !!r.t.dueDate && r.t.dueDate < date && OPEN_TASK_STATUSES.includes(r.t.status),
        sourceLink: sourceLink(ctx.project.id, r.t.source, r.t.sourceId),
      })),
    };
  });

  app.post('/projects/:projectId/tasks', { preHandler: projectGuard('tasks', 'edit', 'registers') }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(taskBody, req.body);
    const t = await createTask({ ...body, partyId: body.partyId === null ? null : (body.partyId ?? undefined), source: body.source ?? 'manual', projectId: ctx.project.id, createdBy: ctx.user.id });
    await audit(ctx, 'task', t.id, 'create', t.title);
    if (t.assigneeId && t.assigneeId !== ctx.user.id) await notify([t.assigneeId], ctx.project.id, `Նոր հանձնարարություն՝ ${t.title}`, `/p/${ctx.project.id}/tasks`);
    return t;
  });

  /** Editors change everything; the assignee may change the status of their own task. Done + recurrence → next occurrence (Շ-4). */
  app.patch('/projects/:projectId/tasks/:id', { preHandler: projectGuard('tasks', 'view', 'registers') }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const t = await loadTask(ctx, id);
    const body = onlyPresent(parse(taskBody.partial(), req.body), req.body);
    const editor = ctx.can('tasks', 'edit');
    if (!editor) {
      if (t.assigneeId !== ctx.user.id) throw forbidden();
      if (Object.keys(body).some((k) => k !== 'status')) throw forbidden('status_only');
    }
    const { status, ...rest } = body;
    let row = t;
    if (Object.keys(rest).length) [row] = await db.update(tasks).set(rest).where(eq(tasks.id, t.id)).returning();
    let next = null;
    if (status && status !== t.status) {
      if (status === 'done') {
        const r = await completeTask(row, ctx.user.id, dataDateOf(ctx.project));
        row = r.task;
        next = r.next;
      } else {
        [row] = await db.update(tasks).set({ status, completedAt: null }).where(eq(tasks.id, t.id)).returning();
      }
      await audit(ctx, 'task', t.id, 'status', `${t.status} → ${status}`);
      if (status === 'done' && t.createdBy && t.createdBy !== ctx.user.id) await notify([t.createdBy], ctx.project.id, `Կատարված է՝ ${t.title}`, `/p/${ctx.project.id}/tasks`);
    }
    return { ...row, next };
  });

  app.delete('/projects/:projectId/tasks/:id', { preHandler: projectGuard('tasks', 'edit', 'registers') }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const t = await loadTask(ctx, id);
    await db.delete(tasks).where(eq(tasks.id, t.id));
    await audit(ctx, 'task', t.id, 'delete', t.title);
    return { ok: true };
  });

  /* ───────────── Issues: defects, questions, RFIs (Վ-8), safety violations, incidents ───────────── */

  app.get('/projects/:projectId/issues', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    if (!ctx.can('issues') && !ctx.can('execution')) throw forbidden('module_forbidden');
    if (!ctx.has('registers') && !ctx.has('quality')) throw new HttpError(402, 'plan_upgrade_required', 'registers');
    const q = req.query as { kind?: string; status?: string; packageId?: string; ownerId?: string; open?: string };
    const conds = [eq(issues.projectId, ctx.project.id)];
    if (q.kind) conds.push(inArray(issues.kind, q.kind.split(',')));
    if (q.status) conds.push(eq(issues.status, q.status));
    if (q.open === '1') conds.push(inArray(issues.status, OPEN_ISSUE_STATUSES));
    if (q.packageId) conds.push(eq(issues.packageId, q.packageId));
    if (q.ownerId) conds.push(eq(issues.ownerId, q.ownerId));
    const owner = sql<string | null>`(select name from users u where u.id = ${issues.ownerId})`;
    const raiser = sql<string | null>`(select name from users u where u.id = ${issues.raisedBy})`;
    const answerer = sql<string | null>`(select name from users u where u.id = ${issues.answeredBy})`;
    const rows = await db
      .select({ i: issues, ownerName: owner, raisedByName: raiser, answeredByName: answerer, packageCode: workPackages.code, packageName: workPackages.name })
      .from(issues)
      .leftJoin(workPackages, eq(workPackages.id, issues.packageId))
      .where(and(...conds))
      .orderBy(desc(issues.no));
    const vis = await visiblePackageIds(ctx);
    const date = dataDateOf(ctx.project);
    return {
      dataDate: date,
      items: rows
        .filter((r) => !vis || !r.i.packageId || vis.has(r.i.packageId) || r.i.ownerId === ctx.user.id || r.i.raisedBy === ctx.user.id)
        .map((r) => ({
          ...r.i,
          ownerName: r.ownerName,
          raisedByName: r.raisedByName,
          answeredByName: r.answeredByName,
          packageCode: r.packageCode,
          packageName: r.packageName,
          overdue: !!r.i.dueDate && r.i.dueDate < date && OPEN_ISSUE_STATUSES.includes(r.i.status),
        })),
    };
  });

  const issueBody = z.object({
    kind: z.enum(ISSUE_KINDS),
    title: z.string().trim().min(2).max(300),
    description: z.string().trim().max(5000).nullish(),
    floor: z.string().trim().max(100).nullish(),
    location: z.string().trim().max(300).nullish(),
    packageId: zId.nullish(),
    boqItemId: zId.nullish(),
    ownerId: zId.nullish(),
    dueDate: zDate.nullish(),
    severity: z.enum(['normal', 'high', 'critical']).default('normal'),
    cause: z.string().trim().max(5000).nullish(),
    prevention: z.string().trim().max(5000).nullish(),
    /** Incident time "HH:MM" — stored in the description header (Վ-2: place, time, description, photo, cause, prevention, owner). */
    time: z.string().regex(/^\d{2}:\d{2}$/).nullish(),
    date: zDate.nullish(),
  });

  const canWriteIssues = (ctx: ProjectCtx) => ctx.can('issues', 'edit') || ctx.can('execution', 'edit');

  app.post('/projects/:projectId/issues', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    if (!canWriteIssues(ctx)) throw forbidden('module_forbidden');
    if (!ctx.has('registers') && !ctx.has('quality')) throw new HttpError(402, 'plan_upgrade_required', 'registers');
    const body = parse(issueBody, req.body);
    if (body.kind === 'incident' && (!body.location || !body.cause || !body.prevention || !body.ownerId)) throw badRequest('incident_fields_required');
    if ((body.kind === 'rfi' || body.kind === 'safety_violation') && !body.ownerId) throw badRequest('owner_required');
    const { time, date, ...rest } = body;
    const header = body.kind === 'incident' ? `${date ?? dataDateOf(ctx.project)}${time ? ` ${time}` : ''}` : null;
    const [i] = await db
      .insert(issues)
      .values({
        ...rest,
        description: header ? `[${header}] ${rest.description ?? ''}`.trim() : rest.description,
        dueDate: rest.dueDate ?? (body.kind === 'incident' ? (date ?? dataDateOf(ctx.project)) : null),
        projectId: ctx.project.id,
        no: await nextNo(issues, ctx.project.id),
        raisedBy: ctx.user.id,
      })
      .returning();
    await audit(ctx, 'issue', i.id, 'create', `${i.kind} #${i.no} ${i.title}`);
    const link = `/p/${ctx.project.id}/issues?id=${i.id}`;
    if (i.ownerId && i.ownerId !== ctx.user.id) await notify([i.ownerId], ctx.project.id, `${i.kind === 'rfi' ? 'RFI' : '#'}${i.no}: ${i.title}`, link);
    return i;
  });

  app.patch('/projects/:projectId/issues/:id', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    if (!canWriteIssues(ctx)) throw forbidden('module_forbidden');
    const { id } = req.params as { id: string };
    const i = await loadIssue(ctx, id);
    const body = onlyPresent(parse(issueBody.omit({ time: true, date: true }).partial(), req.body), req.body);
    const [u] = await db.update(issues).set(body).where(eq(issues.id, i.id)).returning();
    await audit(ctx, 'issue', i.id, 'update', `#${i.no}`);
    if (body.ownerId && body.ownerId !== i.ownerId) await notify([body.ownerId], ctx.project.id, `#${i.no}: ${i.title}`, `/p/${ctx.project.id}/issues?id=${i.id}`);
    return u;
  });

  /** Վ-8: the designer (or any owner / issues editor) answers; the raiser then closes. */
  app.post('/projects/:projectId/issues/:id/answer', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const i = await loadIssue(ctx, id);
    if (!canWriteIssues(ctx) && i.ownerId !== ctx.user.id) throw forbidden();
    const body = parse(z.object({ answer: z.string().trim().min(1).max(10000) }), req.body);
    const [u] = await db.update(issues).set({ answer: body.answer, answeredBy: ctx.user.id, answeredAt: new Date().toISOString(), status: 'answered' }).where(eq(issues.id, i.id)).returning();
    await audit(ctx, 'issue', i.id, 'answer', `#${i.no}`);
    await notify([i.raisedBy], ctx.project.id, `Պատասխան #${i.no}: ${i.title}`, `/p/${ctx.project.id}/issues?id=${i.id}`);
    return u;
  });

  app.post('/projects/:projectId/issues/:id/close', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const i = await loadIssue(ctx, id);
    if (!canWriteIssues(ctx) && i.raisedBy !== ctx.user.id) throw forbidden();
    const body = parse(z.object({ comment: z.string().trim().max(5000).nullish() }), req.body ?? {});
    const [u] = await db
      .update(issues)
      .set({ status: 'closed', ...(body.comment && !i.answer ? { answer: body.comment, answeredBy: ctx.user.id, answeredAt: new Date().toISOString() } : {}) })
      .where(eq(issues.id, i.id))
      .returning();
    await audit(ctx, 'issue', i.id, 'close', body.comment ?? `#${i.no}`);
    return u;
  });

  app.post('/projects/:projectId/issues/:id/reopen', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    if (!canWriteIssues(ctx)) throw forbidden();
    const { id } = req.params as { id: string };
    const i = await loadIssue(ctx, id);
    const [u] = await db.update(issues).set({ status: 'open' }).where(eq(issues.id, i.id)).returning();
    await audit(ctx, 'issue', i.id, 'reopen', `#${i.no}`);
    return u;
  });

  /** Turn an issue into a task (owner & due carried over). */
  app.post('/projects/:projectId/issues/:id/task', { preHandler: projectGuard('tasks', 'edit', 'registers') }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const i = await loadIssue(ctx, id);
    const t = await createTask({
      projectId: ctx.project.id, group: ['defect', 'safety_violation', 'incident'].includes(i.kind) ? 'site' : 'office', title: `#${i.no} ${i.title}`,
      description: i.description, assigneeId: i.ownerId, dueDate: i.dueDate, priority: i.severity === 'critical' ? 'urgent' : i.severity === 'high' ? 'high' : 'normal',
      source: 'issue', sourceId: i.id, createdBy: ctx.user.id,
    });
    await db.update(issues).set({ taskId: t.id }).where(eq(issues.id, i.id));
    return t;
  });

  /* ───────────── Meetings (Վ-11, Վ-13) ───────────── */
  const mView = { preHandler: projectGuard('meetings', 'view', 'registers') };
  const mEdit = { preHandler: projectGuard('meetings', 'edit', 'registers') };

  app.get('/projects/:projectId/meetings', mView, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db.select().from(meetings).where(eq(meetings.projectId, ctx.project.id)).orderBy(desc(meetings.date), desc(meetings.no));
    return rows.map((m) => ({ ...m, agendaCount: m.agenda.length, decisionsCount: m.decisions.length }));
  });

  /** Preview of the automatic agenda for a date (Վ-13). */
  app.get('/projects/:projectId/meetings/agenda-preview', mView, async (req) => {
    const ctx = ctxOf(req);
    const q = req.query as { date?: string };
    return buildAgenda(ctx.project.id, q.date ?? dataDateOf(ctx.project));
  });

  const agendaItem = z.object({ text: z.string().trim().min(1).max(1000), issueId: zId.optional(), source: z.string().max(40).optional() });
  const meetingBody = z.object({
    title: z.string().trim().min(2).max(300),
    kind: z.enum(['weekly', 'site', 'client', 'design', 'safety', 'other']).default('weekly'),
    date: zDate,
    location: z.string().trim().max(300).nullish(),
    attendees: z.array(zId).default([]),
    agenda: z.array(agendaItem).optional(),
    autoAgenda: z.boolean().default(true),
    minutes: z.string().max(50000).nullish(),
    status: z.enum(['planned', 'held']).default('planned'),
  });

  app.post('/projects/:projectId/meetings', mEdit, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(meetingBody, req.body);
    const { autoAgenda, agenda, ...rest } = body;
    const auto = autoAgenda ? (await buildAgenda(ctx.project.id, body.date)).items.map(({ text, issueId, source }) => ({ text, issueId, source })) : [];
    const manual = (agenda ?? []).filter((a) => !a.issueId || !auto.some((x) => x.issueId === a.issueId));
    const [m] = await db
      .insert(meetings)
      .values({ ...rest, agenda: [...auto, ...manual], projectId: ctx.project.id, no: await nextNo(meetings, ctx.project.id), createdBy: ctx.user.id })
      .returning();
    const issueIds = auto.map((a) => a.issueId).filter(Boolean) as string[];
    if (issueIds.length) await db.update(issues).set({ meetingId: m.id }).where(inArray(issues.id, issueIds));
    await audit(ctx, 'meeting', m.id, 'create', `#${m.no} ${m.title}`);
    await notify(m.attendees.filter((u) => u !== ctx.user.id), ctx.project.id, `Հանդիպում #${m.no} ${m.date}: ${m.title}`, `/p/${ctx.project.id}/meetings/${m.id}`);
    return m;
  });

  app.get('/projects/:projectId/meetings/:id', mView, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const [m] = await db.select().from(meetings).where(and(eq(meetings.id, id), eq(meetings.projectId, ctx.project.id)));
    if (!m) throw notFound();
    const issueIds = m.agenda.map((a) => a.issueId).filter(Boolean) as string[];
    const iss = issueIds.length ? await db.select().from(issues).where(inArray(issues.id, issueIds)) : [];
    const taskIds = m.decisions.map((d) => d.taskId).filter(Boolean) as string[];
    const ts = taskIds.length ? await db.select().from(tasks).where(inArray(tasks.id, taskIds)) : [];
    const uids = [...new Set([...m.attendees, ...iss.map((i) => i.ownerId), ...m.decisions.map((d) => d.ownerId), m.createdBy].filter(Boolean) as string[])];
    const people = uids.length ? await db.select({ id: users.id, name: users.name, title: users.title }).from(users).where(inArray(users.id, uids)) : [];
    const name = (u?: string | null) => people.find((p) => p.id === u)?.name ?? null;
    return {
      ...m,
      createdByName: name(m.createdBy),
      attendeesInfo: m.attendees.map((u) => people.find((p) => p.id === u) ?? { id: u, name: '?', title: null }),
      agenda: m.agenda.map((a) => {
        const i = iss.find((x) => x.id === a.issueId);
        return { ...a, issue: i ? { id: i.id, no: i.no, kind: i.kind, status: i.status, severity: i.severity, dueDate: i.dueDate, ownerName: name(i.ownerId) } : null };
      }),
      decisions: m.decisions.map((d) => {
        const t = ts.find((x) => x.id === d.taskId);
        return { ...d, ownerName: name(d.ownerId), task: t ? { id: t.id, status: t.status, dueDate: t.dueDate } : null };
      }),
    };
  });

  app.patch('/projects/:projectId/meetings/:id', mEdit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = onlyPresent(parse(meetingBody.omit({ autoAgenda: true }).partial(), req.body), req.body);
    const [m] = await db.update(meetings).set(body).where(and(eq(meetings.id, id), eq(meetings.projectId, ctx.project.id))).returning();
    if (!m) throw notFound();
    await audit(ctx, 'meeting', m.id, 'update', `#${m.no}`);
    return m;
  });

  /** Re-pull open items into the agenda (keeps manual items). */
  app.post('/projects/:projectId/meetings/:id/refresh-agenda', mEdit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const [m] = await db.select().from(meetings).where(and(eq(meetings.id, id), eq(meetings.projectId, ctx.project.id)));
    if (!m) throw notFound();
    const auto = (await buildAgenda(ctx.project.id, m.date, m.id)).items.map(({ text, issueId, source }) => ({ text, issueId, source }));
    const manual = m.agenda.filter((a) => !a.issueId);
    const [u] = await db.update(meetings).set({ agenda: [...auto, ...manual] }).where(eq(meetings.id, m.id)).returning();
    const ids = auto.map((a) => a.issueId).filter(Boolean) as string[];
    if (ids.length) await db.update(issues).set({ meetingId: m.id }).where(inArray(issues.id, ids));
    return u;
  });

  /** A decision becomes a task with owner and due date (Վ-11). */
  app.post('/projects/:projectId/meetings/:id/decisions', mEdit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(
      z.object({ text: z.string().trim().min(2).max(1000), ownerId: zId.nullish(), dueDate: zDate.nullish(), group: z.enum(TASK_GROUPS).default('office'), priority: z.enum(PRIORITIES).default('normal') }),
      req.body,
    );
    const [m] = await db.select().from(meetings).where(and(eq(meetings.id, id), eq(meetings.projectId, ctx.project.id)));
    if (!m) throw notFound();
    let taskId: string | undefined;
    if (body.ownerId) {
      const t = await createTask({
        projectId: ctx.project.id, group: body.group, title: body.text, description: `Հանդիպում #${m.no} (${m.date})`, assigneeId: body.ownerId,
        dueDate: body.dueDate ?? addDays(m.date, 7), priority: body.priority, source: 'meeting', sourceId: m.id, createdBy: ctx.user.id,
      });
      taskId = t.id;
      if (body.ownerId !== ctx.user.id) await notify([body.ownerId], ctx.project.id, `Հանձնարարություն հանդիպումից #${m.no}: ${body.text}`, `/p/${ctx.project.id}/tasks`);
    }
    const decisions = [...m.decisions, { text: body.text, taskId, ownerId: body.ownerId ?? undefined, dueDate: body.dueDate ?? (taskId ? addDays(m.date, 7) : undefined) }];
    const [u] = await db.update(meetings).set({ decisions }).where(eq(meetings.id, m.id)).returning();
    await audit(ctx, 'meeting', m.id, 'decision', body.text);
    return u;
  });

  app.delete('/projects/:projectId/meetings/:id/decisions/:idx', mEdit, async (req) => {
    const ctx = ctxOf(req);
    const { id, idx } = req.params as { id: string; idx: string };
    const [m] = await db.select().from(meetings).where(and(eq(meetings.id, id), eq(meetings.projectId, ctx.project.id)));
    if (!m) throw notFound();
    const d = m.decisions[Number(idx)];
    if (!d) throw notFound();
    if (d.taskId) await db.update(tasks).set({ status: 'cancelled' }).where(and(eq(tasks.id, d.taskId), inArray(tasks.status, OPEN_TASK_STATUSES)));
    const [u] = await db.update(meetings).set({ decisions: m.decisions.filter((_, k) => k !== Number(idx)) }).where(eq(meetings.id, m.id)).returning();
    return u;
  });

  app.delete('/projects/:projectId/meetings/:id', mEdit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    await db.update(issues).set({ meetingId: null }).where(eq(issues.meetingId, id));
    await db.delete(meetings).where(and(eq(meetings.id, id), eq(meetings.projectId, ctx.project.id)));
    await audit(ctx, 'meeting', id, 'delete');
    return { ok: true };
  });

  void ISSUE_STATUS;
}
