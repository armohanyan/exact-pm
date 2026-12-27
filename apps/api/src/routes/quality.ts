/**
 * Quality & safety checklists (Վ-2, Վ-9, Վ-15, section "Որակի և անվտանգության ստուգաթերթեր").
 *  - Templates are edited at organization level and apply to all projects.
 *  - A project checklist is linked to a BOQ line or a work package + floor/section.
 *  - "Fail" needs a photo and opens a defect / safety violation with owner and due date; it flows to the next meeting (Վ-13).
 *  - Quality: the site engineer fills, the technical supervisor (approval right `checklist`) approves or returns.
 *  - Gate ("փակող") checklists block the next work until approved.
 */
import type { FastifyInstance } from 'fastify';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { addDays, CHECK_ANSWERS, CHECKLIST_KINDS } from '@exact/shared';
import { db } from '../db/client';
import { attachments, auditLog, boqItems, checklists, checklistTemplates, issues, users, workPackages } from '../db/schema';
import { assertApproval, ctxOf, projectGuard, requireUser, type ProjectCtx } from '../lib/access';
import { audit, notify } from '../lib/audit';
import { openGateChecklists } from '../lib/crossModule';
import { badRequest, conflict, forbidden, notFound, parse, zDate, zId } from '../lib/http';
import { dataDateOf, nextNo } from '../lib/projectData';
import { ensureDefaultTemplates, OPEN_ISSUE_STATUSES, visiblePackageIds } from '../lib/quality';
import { membersWithRole } from '../lib/governance';
import { onlyPresent } from '../lib/tasks';

type ChecklistRow = typeof checklists.$inferSelect;
type Resp = ChecklistRow['responses'][number];

const templateBody = z.object({
  kind: z.enum(CHECKLIST_KINDS),
  name: z.string().trim().min(2).max(300),
  isGate: z.boolean().default(false),
  items: z.array(z.string().trim().min(1).max(500)).min(1).max(60),
  sortOrder: z.number().int().optional(),
});

async function loadChecklist(ctx: ProjectCtx, id: string) {
  const [c] = await db.select().from(checklists).where(and(eq(checklists.id, id), eq(checklists.projectId, ctx.project.id)));
  if (!c) throw notFound();
  const vis = await visiblePackageIds(ctx);
  if (vis && c.packageId && !vis.has(c.packageId)) throw notFound();
  return c;
}

const isSafety = (kind: string) => kind !== 'quality';

export default async function qualityRoutes(app: FastifyInstance) {
  /* ── Organization-level templates ── */

  app.get('/checklist-templates', async (req) => {
    const u = requireUser(req);
    await ensureDefaultTemplates(u.orgId);
    return db.select().from(checklistTemplates).where(eq(checklistTemplates.orgId, u.orgId)).orderBy(asc(checklistTemplates.sortOrder));
  });
  app.post('/checklist-templates', async (req) => {
    const u = requireUser(req);
    if (!u.isOrgAdmin) throw forbidden('org_admin_only');
    const body = parse(templateBody, req.body);
    const [t] = await db.insert(checklistTemplates).values({ ...body, orgId: u.orgId, sortOrder: body.sortOrder ?? 100 }).returning();
    await audit({ user: u }, 'checklist_template', t.id, 'create', t.name);
    return t;
  });
  app.patch('/checklist-templates/:id', async (req) => {
    const u = requireUser(req);
    if (!u.isOrgAdmin) throw forbidden('org_admin_only');
    const { id } = req.params as { id: string };
    const body = onlyPresent(parse(templateBody.partial(), req.body), req.body);
    const [t] = await db.update(checklistTemplates).set(body).where(and(eq(checklistTemplates.id, id), eq(checklistTemplates.orgId, u.orgId))).returning();
    if (!t) throw notFound();
    await audit({ user: u }, 'checklist_template', t.id, 'update', t.name);
    return t;
  });
  app.delete('/checklist-templates/:id', async (req) => {
    const u = requireUser(req);
    if (!u.isOrgAdmin) throw forbidden('org_admin_only');
    const { id } = req.params as { id: string };
    // Checklists keep their own copy of the items, so the template link is simply cleared.
    await db.update(checklists).set({ templateId: null }).where(eq(checklists.templateId, id));
    await db.delete(checklistTemplates).where(and(eq(checklistTemplates.id, id), eq(checklistTemplates.orgId, u.orgId)));
    await audit({ user: u }, 'checklist_template', id, 'delete');
    return { ok: true };
  });

  /* ── Project checklists ── */
  const view = { preHandler: projectGuard('execution', 'view', 'quality') };
  const edit = { preHandler: projectGuard('execution', 'edit', 'quality') };

  /** Templates of the project's owner organization (members from other organizations use them too). */
  app.get('/projects/:projectId/checklists/templates', view, async (req) => {
    const ctx = ctxOf(req);
    await ensureDefaultTemplates(ctx.project.orgId);
    return db.select().from(checklistTemplates).where(eq(checklistTemplates.orgId, ctx.project.orgId)).orderBy(asc(checklistTemplates.sortOrder));
  });

  /** List + open gates (Վ-15) + "stop work" alerts (life-threatening safety violations). */
  app.get('/projects/:projectId/checklists', view, async (req) => {
    const ctx = ctxOf(req);
    const q = req.query as { kind?: string; status?: string; packageId?: string };
    const conds = [eq(checklists.projectId, ctx.project.id)];
    if (q.kind === 'safety') conds.push(inArray(checklists.kind, ['safety_daily', 'safety_weekly']));
    else if (q.kind) conds.push(eq(checklists.kind, q.kind));
    if (q.status) conds.push(eq(checklists.status, q.status));
    if (q.packageId) conds.push(eq(checklists.packageId, q.packageId));
    const rows = await db
      .select({ c: checklists, pkgCode: workPackages.code, pkgName: workPackages.name, boqCode: boqItems.code, boqName: boqItems.name, filledByName: users.name })
      .from(checklists)
      .leftJoin(workPackages, eq(workPackages.id, checklists.packageId))
      .leftJoin(boqItems, eq(boqItems.id, checklists.boqItemId))
      .leftJoin(users, eq(users.id, checklists.filledBy))
      .where(and(...conds))
      .orderBy(desc(checklists.date), desc(checklists.createdAt));
    const vis = await visiblePackageIds(ctx);
    const items = rows
      .filter((r) => !vis || !r.c.packageId || vis.has(r.c.packageId))
      .map((r) => {
        const resp = r.c.responses;
        return {
          ...r.c,
          responses: undefined,
          packageCode: r.pkgCode, packageName: r.pkgName, boqCode: r.boqCode, boqName: r.boqName, filledByName: r.filledByName,
          counts: {
            total: resp.length,
            ok: resp.filter((x) => x.answer === 'ok').length,
            fail: resp.filter((x) => x.answer === 'fail').length,
            na: resp.filter((x) => x.answer === 'na').length,
            unanswered: resp.filter((x) => !x.answer).length,
          },
        };
      });
    const gates = (await openGateChecklists(ctx.project.id)).filter((g) => !vis || !g.packageId || vis.has(g.packageId));
    const stopWork = await db
      .select({ id: issues.id, no: issues.no, title: issues.title, kind: issues.kind, location: issues.location, floor: issues.floor, createdAt: issues.createdAt, dueDate: issues.dueDate })
      .from(issues)
      .where(and(eq(issues.projectId, ctx.project.id), eq(issues.severity, 'critical'), inArray(issues.status, OPEN_ISSUE_STATUSES), inArray(issues.kind, ['safety_violation', 'incident'])));
    return {
      items,
      openGates: gates.map((g) => ({ id: g.id, name: g.name, status: g.status, packageId: g.packageId, boqItemId: g.boqItemId, floor: g.floor, section: g.section, date: g.date })),
      stopWork,
    };
  });

  /** Pickers: packages and BOQ lines the viewer may link a checklist to. */
  app.get('/projects/:projectId/checklists/targets', view, async (req) => {
    const ctx = ctxOf(req);
    const vis = await visiblePackageIds(ctx);
    const pk = await db.select().from(workPackages).where(eq(workPackages.projectId, ctx.project.id)).orderBy(asc(workPackages.sortOrder));
    const it = await db
      .select({ id: boqItems.id, packageId: boqItems.packageId, code: boqItems.code, name: boqItems.name, floor: boqItems.floor, unit: boqItems.unit })
      .from(boqItems)
      .where(eq(boqItems.projectId, ctx.project.id))
      .orderBy(asc(boqItems.sortOrder), asc(boqItems.code));
    return {
      packages: pk.filter((p) => !vis || vis.has(p.id)).map((p) => ({ id: p.id, code: p.code, name: p.name })),
      items: it.filter((i) => !vis || vis.has(i.packageId)),
    };
  });

  app.post('/projects/:projectId/checklists', edit, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(
      z.object({
        templateId: zId,
        packageId: zId.nullish(),
        boqItemId: zId.nullish(),
        floor: z.string().trim().max(100).nullish(),
        section: z.string().trim().max(200).nullish(),
        date: zDate.optional(),
      }),
      req.body,
    );
    const [tpl] = await db.select().from(checklistTemplates).where(and(eq(checklistTemplates.id, body.templateId), eq(checklistTemplates.orgId, ctx.project.orgId)));
    if (!tpl) throw notFound('template_not_found');
    let packageId = body.packageId ?? null;
    if (body.boqItemId) {
      const [it] = await db.select().from(boqItems).where(and(eq(boqItems.id, body.boqItemId), eq(boqItems.projectId, ctx.project.id)));
      if (!it) throw notFound('boq_item_not_found');
      packageId = it.packageId;
    }
    if (tpl.kind === 'quality' && !packageId) throw badRequest('target_required', 'A quality checklist is linked to a BOQ line or a work package');
    const vis = await visiblePackageIds(ctx);
    if (vis && packageId && !vis.has(packageId)) throw forbidden('package_forbidden');
    const [c] = await db
      .insert(checklists)
      .values({
        projectId: ctx.project.id,
        templateId: tpl.id,
        kind: tpl.kind,
        name: tpl.name,
        isGate: tpl.isGate,
        packageId,
        boqItemId: body.boqItemId ?? null,
        floor: body.floor ?? null,
        section: body.section ?? null,
        date: body.date ?? dataDateOf(ctx.project),
        status: 'draft',
        responses: tpl.items.map((text) => ({ text, answer: null })),
        filledBy: ctx.user.id,
      })
      .returning();
    await audit(ctx, 'checklist', c.id, 'create', c.name);
    return c;
  });

  app.get('/projects/:projectId/checklists/:id', view, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const c = await loadChecklist(ctx, id);
    const [pkg] = c.packageId ? await db.select().from(workPackages).where(eq(workPackages.id, c.packageId)) : [];
    const [item] = c.boqItemId ? await db.select({ id: boqItems.id, code: boqItems.code, name: boqItems.name, floor: boqItems.floor }).from(boqItems).where(eq(boqItems.id, c.boqItemId)) : [];
    const files = await db.select().from(attachments).where(and(eq(attachments.projectId, ctx.project.id), eq(attachments.entity, 'checklist'), eq(attachments.entityId, c.id)));
    const linked = await db
      .select({ id: issues.id, no: issues.no, kind: issues.kind, title: issues.title, status: issues.status, severity: issues.severity, ownerId: issues.ownerId, dueDate: issues.dueDate, ownerName: users.name })
      .from(issues)
      .leftJoin(users, eq(users.id, issues.ownerId))
      .where(and(eq(issues.projectId, ctx.project.id), eq(issues.checklistId, c.id)));
    const history = await db
      .select({ action: auditLog.action, summary: auditLog.summary, at: auditLog.at, userName: users.name })
      .from(auditLog)
      .leftJoin(users, eq(users.id, auditLog.userId))
      .where(and(eq(auditLog.entity, 'checklist'), eq(auditLog.entityId, c.id)))
      .orderBy(asc(auditLog.at));
    const uids = [c.filledBy, c.approvedBy].filter(Boolean) as string[];
    const names = uids.length ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, uids)) : [];
    const nameOf = (uid: string | null) => names.find((n) => n.id === uid)?.name ?? null;
    return {
      ...c,
      package: pkg ? { id: pkg.id, code: pkg.code, name: pkg.name } : null,
      boqItem: item ?? null,
      files,
      issues: linked,
      history,
      filledByName: nameOf(c.filledBy),
      approvedByName: nameOf(c.approvedBy),
      canEdit: ctx.can('execution', 'edit') && (c.status === 'draft' || c.status === 'returned'),
      canApprove: c.kind === 'quality' && c.status === 'submitted' && ctx.canApprove('checklist'),
    };
  });

  app.patch('/projects/:projectId/checklists/:id', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const c = await loadChecklist(ctx, id);
    if (c.status !== 'draft' && c.status !== 'returned') throw conflict('checklist_locked');
    const body = parse(z.object({ floor: z.string().trim().max(100).nullish(), section: z.string().trim().max(200).nullish(), date: zDate.optional() }), req.body);
    const [u] = await db.update(checklists).set(body).where(eq(checklists.id, c.id)).returning();
    return u;
  });

  /**
   * Answer one item (phone-friendly: each tap is saved). "fail" needs a photo and opens a defect (quality) or a safety
   * violation (safety) with owner and due date (Վ-9); "critical" = life-threatening → stop work immediately.
   */
  app.put('/projects/:projectId/checklists/:id/items/:idx', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id, idx } = req.params as { id: string; idx: string };
    const i = Number(idx);
    const body = parse(
      z.object({
        answer: z.enum(CHECK_ANSWERS).nullable(),
        note: z.string().trim().max(2000).nullish(),
        attachmentId: zId.nullish(),
        ownerId: zId.nullish(),
        dueDate: zDate.nullish(),
        severity: z.enum(['normal', 'high', 'critical']).optional(),
      }),
      req.body,
    );
    const c = await loadChecklist(ctx, id);
    if (c.status !== 'draft' && c.status !== 'returned') throw conflict('checklist_locked');
    if (!Number.isInteger(i) || i < 0 || i >= c.responses.length) throw notFound('item_not_found');
    const prev = c.responses[i];
    const next: Resp = { ...prev, answer: body.answer, note: body.note === undefined ? prev.note : (body.note ?? undefined) };
    if (body.attachmentId !== undefined) next.attachmentId = body.attachmentId ?? undefined;
    if (next.attachmentId) {
      const [a] = await db.select().from(attachments).where(and(eq(attachments.id, next.attachmentId), eq(attachments.projectId, ctx.project.id)));
      if (!a) throw badRequest('attachment_not_found');
    }
    if (body.answer === 'fail') {
      if (!next.attachmentId) throw badRequest('photo_required', 'A failed item requires a photo');
      const safety = isSafety(c.kind);
      const severity = body.severity ?? (safety ? 'high' : 'normal');
      const today = dataDateOf(ctx.project);
      const due = body.dueDate ?? addDays(c.date > today ? c.date : today, severity === 'critical' ? 0 : safety ? 2 : 7);
      const ownerId = body.ownerId ?? ctx.user.id;
      const [existing] = next.issueId ? await db.select().from(issues).where(eq(issues.id, next.issueId)) : [];
      if (existing && existing.status !== 'closed') {
        await db.update(issues).set({ ownerId, dueDate: due, severity, description: next.note ?? existing.description }).where(eq(issues.id, existing.id));
      } else {
        const [iss] = await db
          .insert(issues)
          .values({
            projectId: ctx.project.id,
            no: await nextNo(issues, ctx.project.id),
            kind: safety ? 'safety_violation' : 'defect',
            title: prev.text.length > 200 ? `${prev.text.slice(0, 197)}…` : prev.text,
            description: next.note ?? `${c.name}`,
            floor: c.floor,
            location: c.section,
            packageId: c.packageId,
            boqItemId: c.boqItemId,
            checklistId: c.id,
            ownerId,
            dueDate: due,
            severity,
            raisedBy: ctx.user.id,
          })
          .returning();
        next.issueId = iss.id;
        // The photo also belongs to the defect.
        const [a] = await db.select().from(attachments).where(eq(attachments.id, next.attachmentId));
        await db.insert(attachments).values({ projectId: ctx.project.id, entity: 'issue', entityId: iss.id, fileName: a.fileName, mime: a.mime, size: a.size, storageKey: a.storageKey, uploadedBy: ctx.user.id });
        await audit(ctx, 'issue', iss.id, 'create', `${iss.kind} #${iss.no} from checklist`);
        const link = `/p/${ctx.project.id}/issues?id=${iss.id}`;
        await notify([ownerId !== ctx.user.id ? ownerId : null], ctx.project.id, `${safety ? 'Անվտանգության խախտում' : 'Թերություն'} #${iss.no}: ${iss.title}`, link);
        if (severity === 'critical') {
          const people = [...(await membersWithRole(ctx.project.id, 'pm')), ...(await membersWithRole(ctx.project.id, 'safety_officer')), ...(await membersWithRole(ctx.project.id, 'site_engineer')), ...(await membersWithRole(ctx.project.id, 'chief_engineer'))];
          await notify(people.map((m) => m.userId), ctx.project.id, `⛔ ԿԱՆԳՆԵՑՆԵԼ ԱՇԽԱՏԱՆՔԸ — ${iss.title}`, link);
        }
      }
    } else if (prev.answer === 'fail' && prev.issueId) {
      // Re-check passed: the defect found by this item is resolved.
      await db
        .update(issues)
        .set({ status: 'closed', answer: sql`coalesce(${issues.answer}, ${'Վերացված է, վերստուգումն անցել է'})`, answeredBy: ctx.user.id, answeredAt: new Date().toISOString() })
        .where(and(eq(issues.id, prev.issueId), inArray(issues.status, OPEN_ISSUE_STATUSES)));
    }
    const responses = c.responses.map((r, k) => (k === i ? next : r));
    const [u] = await db.update(checklists).set({ responses }).where(eq(checklists.id, c.id)).returning();
    return u;
  });

  app.post('/projects/:projectId/checklists/:id/submit', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const c = await loadChecklist(ctx, id);
    if (c.status !== 'draft' && c.status !== 'returned') throw conflict('checklist_locked');
    if (c.responses.some((r) => !r.answer)) throw badRequest('unanswered_items');
    const [u] = await db.update(checklists).set({ status: 'submitted', filledBy: ctx.user.id }).where(eq(checklists.id, c.id)).returning();
    await audit(ctx, 'checklist', c.id, 'submit', c.name);
    if (c.kind === 'quality') {
      const sup = await membersWithRole(ctx.project.id, 'tech_supervisor');
      await notify(sup.map((m) => m.userId), ctx.project.id, `Ստուգաթերթը սպասում է հաստատման՝ ${c.name}`, `/p/${ctx.project.id}/execution/checklists/${c.id}`);
    }
    return u;
  });

  app.post('/projects/:projectId/checklists/:id/approve', edit, async (req) => {
    const ctx = ctxOf(req);
    assertApproval(ctx, 'checklist');
    const { id } = req.params as { id: string };
    const c = await loadChecklist(ctx, id);
    if (c.kind !== 'quality') throw badRequest('not_a_quality_checklist');
    if (c.status !== 'submitted') throw conflict('not_submitted');
    if (c.responses.some((r) => r.answer === 'fail')) throw conflict('has_failed_items', 'Return the checklist: failed items must be fixed and re-checked first');
    const [u] = await db.update(checklists).set({ status: 'approved', approvedBy: ctx.user.id, approvedAt: new Date().toISOString() }).where(eq(checklists.id, c.id)).returning();
    await audit(ctx, 'checklist', c.id, 'approve', c.name);
    await notify([c.filledBy], ctx.project.id, `Ստուգաթերթը հաստատվեց՝ ${c.name}`, `/p/${ctx.project.id}/execution/checklists/${c.id}`);
    return u;
  });

  app.post('/projects/:projectId/checklists/:id/return', edit, async (req) => {
    const ctx = ctxOf(req);
    assertApproval(ctx, 'checklist');
    const { id } = req.params as { id: string };
    const body = parse(z.object({ comment: z.string().trim().min(1).max(2000) }), req.body);
    const c = await loadChecklist(ctx, id);
    if (c.status !== 'submitted') throw conflict('not_submitted');
    const [u] = await db.update(checklists).set({ status: 'returned' }).where(eq(checklists.id, c.id)).returning();
    await audit(ctx, 'checklist', c.id, 'return', body.comment);
    await notify([c.filledBy], ctx.project.id, `Ստուգաթերթը վերադարձվեց՝ ${c.name}: ${body.comment}`, `/p/${ctx.project.id}/execution/checklists/${c.id}`);
    return u;
  });

  app.delete('/projects/:projectId/checklists/:id', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const c = await loadChecklist(ctx, id);
    if (c.status !== 'draft') throw conflict('only_draft_can_be_deleted');
    await db.update(issues).set({ checklistId: null }).where(eq(issues.checklistId, c.id));
    await db.delete(checklists).where(eq(checklists.id, c.id));
    await audit(ctx, 'checklist', c.id, 'delete', c.name);
    return { ok: true };
  });
}
