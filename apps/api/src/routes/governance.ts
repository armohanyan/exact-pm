/**
 * Governance (Կ-1 … Կ-10): change requests, delegations, optional documents, drawings (Վ-7), variance explanations (Վ-10).
 */
import type { FastifyInstance } from 'fastify';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { CR_TYPES, OPTIONAL_DOC_TYPES } from '@exact/shared';
import { db } from '../db/client';
import {
  boqItems,
  changeRequests,
  crLines,
  delegations,
  drawingRevisions,
  drawings,
  estimateVersions,
  projectDocuments,
  scheduleSegments,
  unitRates,
  users,
  varianceExplanations,
  workPackages,
} from '../db/schema';
import { ctxOf, projectGuard, type ProjectCtx } from '../lib/access';
import { audit, notify } from '../lib/audit';
import { applyChangeRequest, closeCheck, computeImpact, crAuthority, impactAmountFor, todayISO, type CrRow } from '../lib/governance';
import { badRequest, conflict, forbidden, HttpError, notFound, parse, zDate, zId, zMonth } from '../lib/http';
import { nextNo, settingsOf } from '../lib/projectData';
import { onlyPresent } from '../lib/tasks';

const lineBody = z.object({
  boqItemId: zId.nullish(),
  packageId: zId.nullish(),
  code: z.string().trim().max(40).nullish(),
  name: z.string().trim().max(300).nullish(),
  unit: z.string().trim().max(20).nullish(),
  newQty: z.coerce.number().min(0),
  unitPrice: z.coerce.number().min(0).nullish(),
  rateId: zId.nullish(),
});
const crBody = z.object({
  title: z.string().trim().min(2).max(300),
  reason: z.string().trim().max(5000).nullish(),
  type: z.enum(CR_TYPES),
  lines: z.array(lineBody).min(1).max(200),
});

/** Money of a CR is hidden from viewers without contract-price visibility; cost only when `prices.cost`. */
function maskImpact<T extends { money?: number; cost?: number; unitPrice?: number | null; unitCost?: number | null }>(ctx: ProjectCtx, x: T): T {
  const o = { ...x };
  if (!ctx.prices.contract) {
    if ('money' in o) o.money = null as never;
    if ('unitPrice' in o) o.unitPrice = null;
  }
  if (!ctx.prices.cost) {
    if ('cost' in o) o.cost = null as never;
    if ('unitCost' in o) o.unitCost = null;
  }
  return o;
}

async function validateLines(ctx: ProjectCtx, lines: z.infer<typeof lineBody>[]) {
  for (const l of lines) {
    if (l.boqItemId) {
      const [it] = await db.select({ id: boqItems.id }).from(boqItems).where(and(eq(boqItems.id, l.boqItemId), eq(boqItems.projectId, ctx.project.id)));
      if (!it) throw badRequest('boq_item_not_found');
    } else {
      if (!l.packageId || !l.code || !l.name || !l.unit) throw badRequest('new_line_fields_required', 'package, code, name and unit are required for a new line');
      const [pk] = await db.select({ id: workPackages.id }).from(workPackages).where(and(eq(workPackages.id, l.packageId), eq(workPackages.projectId, ctx.project.id)));
      if (!pk) throw badRequest('package_not_found');
      if (l.unitPrice == null && !l.rateId) throw badRequest('price_or_rate_required');
    }
  }
}

async function saveImpact(ctx: ProjectCtx, cr: CrRow) {
  const lines = await db.select().from(crLines).where(eq(crLines.crId, cr.id));
  const imp = await computeImpact(ctx.project, lines);
  const [u] = await db
    .update(changeRequests)
    .set({ impactMoney: impactAmountFor(cr.type, imp), impactDays: imp.days })
    .where(eq(changeRequests.id, cr.id))
    .returning();
  return { cr: u, impact: imp };
}

async function loadCr(ctx: ProjectCtx, id: string) {
  const [cr] = await db.select().from(changeRequests).where(and(eq(changeRequests.id, id), eq(changeRequests.projectId, ctx.project.id)));
  if (!cr) throw notFound();
  return cr;
}

export default async function governanceRoutes(app: FastifyInstance) {
  const crView = { preHandler: projectGuard('governance', 'view', 'changeRequests') };
  const crEdit = { preHandler: projectGuard('governance', 'edit', 'changeRequests') };

  /* ───────────── Change requests ───────────── */

  app.get('/projects/:projectId/governance/change-requests', crView, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db
      .select({ cr: changeRequests, requestedByName: users.name })
      .from(changeRequests)
      .leftJoin(users, eq(users.id, changeRequests.requestedBy))
      .where(eq(changeRequests.projectId, ctx.project.id))
      .orderBy(desc(changeRequests.no));
    const counts = rows.length
      ? await db.select({ crId: crLines.crId }).from(crLines).where(inArray(crLines.crId, rows.map((r) => r.cr.id)))
      : [];
    const out = [];
    for (const r of rows) {
      const a = r.cr.status === 'submitted' ? await crAuthority(ctx, r.cr.impactMoney) : { ok: false };
      out.push({
        ...r.cr,
        impactMoney: ctx.prices.contract || (r.cr.type === 'cost_only' && ctx.prices.cost) ? r.cr.impactMoney : null,
        requestedByName: r.requestedByName,
        linesCount: counts.filter((c) => c.crId === r.cr.id).length,
        canDecide: a.ok,
      });
    }
    return out;
  });

  /** Line pickers: BOQ lines (with frozen prices, masked), packages and the unit-rate list. */
  app.get('/projects/:projectId/governance/scope-lines', crView, async (req) => {
    const ctx = ctxOf(req);
    const it = await db
      .select({ id: boqItems.id, packageId: boqItems.packageId, code: boqItems.code, name: boqItems.name, unit: boqItems.unit, qty: boqItems.qty, contractUnitPrice: boqItems.contractUnitPrice, status: boqItems.status })
      .from(boqItems)
      .where(eq(boqItems.projectId, ctx.project.id))
      .orderBy(asc(boqItems.sortOrder), asc(boqItems.code));
    const pk = await db.select({ id: workPackages.id, code: workPackages.code, name: workPackages.name }).from(workPackages).where(eq(workPackages.projectId, ctx.project.id)).orderBy(asc(workPackages.sortOrder));
    const rates = await db
      .select({ id: unitRates.id, code: unitRates.code, name: unitRates.name, unit: unitRates.unit, contractPrice: unitRates.contractPrice })
      .from(unitRates)
      .where(eq(unitRates.orgId, ctx.project.orgId))
      .orderBy(asc(unitRates.code));
    return {
      items: it.map((i) => ({ ...i, contractUnitPrice: ctx.prices.contract ? i.contractUnitPrice : null })),
      packages: pk,
      rates: rates.map((r) => ({ ...r, contractPrice: ctx.prices.contract ? r.contractPrice : null })),
    };
  });

  /** Impact preview without saving (Կ-6). */
  app.post('/projects/:projectId/governance/change-requests/impact', crView, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(z.object({ type: z.enum(CR_TYPES), lines: z.array(lineBody) }), req.body);
    const imp = await computeImpact(ctx.project, body.lines.map((l) => ({ id: null as never, boqItemId: l.boqItemId ?? null, code: l.code ?? null, name: l.name ?? null, unit: l.unit ?? null, newQty: l.newQty, unitPrice: l.unitPrice ?? null, rateId: l.rateId ?? null })));
    return { ...maskImpact(ctx, { money: imp.money, cost: imp.cost }), days: imp.days, lines: imp.lines.map((l) => maskImpact(ctx, l)) };
  });

  app.post('/projects/:projectId/governance/change-requests', crEdit, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(crBody, req.body);
    await validateLines(ctx, body.lines);
    const [cr] = await db
      .insert(changeRequests)
      .values({ projectId: ctx.project.id, no: await nextNo(changeRequests, ctx.project.id), title: body.title, reason: body.reason ?? null, type: body.type, status: 'draft', requestedBy: ctx.user.id })
      .returning();
    await db.insert(crLines).values(body.lines.map((l) => ({ ...l, crId: cr.id })));
    const r = await saveImpact(ctx, cr);
    await audit(ctx, 'change_request', cr.id, 'create', `CR-${cr.no} ${cr.title}`);
    return r.cr;
  });

  app.get('/projects/:projectId/governance/change-requests/:id', crView, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const cr = await loadCr(ctx, id);
    const lines = await db.select().from(crLines).where(eq(crLines.crId, cr.id));
    const imp = await computeImpact(ctx.project, lines);
    const pkgs = await db.select({ id: workPackages.id, code: workPackages.code, name: workPackages.name }).from(workPackages).where(eq(workPackages.projectId, ctx.project.id));
    const uids = [cr.requestedBy, cr.decidedBy].filter(Boolean) as string[];
    const people = uids.length ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, uids)) : [];
    const authority = cr.status === 'submitted' ? await crAuthority(ctx, cr.impactMoney) : { ok: false, delegationId: null };
    const close = cr.status === 'in_progress' || cr.status === 'approved' ? await closeCheck(cr) : null;
    const [version] = await db.select().from(estimateVersions).where(eq(estimateVersions.changeRequestId, cr.id));
    const affectedIds = lines.map((l) => l.boqItemId).filter(Boolean) as string[];
    const segs = affectedIds.length ? await db.select().from(scheduleSegments).where(inArray(scheduleSegments.boqItemId, affectedIds)) : [];
    const items = affectedIds.length ? await db.select({ id: boqItems.id, needsReschedule: boqItems.needsReschedule, code: boqItems.code, name: boqItems.name }).from(boqItems).where(inArray(boqItems.id, affectedIds)) : [];
    // After approval the "old qty" is already the new one — show the impact frozen on the request instead.
    const applied = lines.every((l) => l.applied);
    return {
      ...cr,
      impactMoney: ctx.prices.contract || (cr.type === 'cost_only' && ctx.prices.cost) ? cr.impactMoney : null,
      requestedByName: people.find((p) => p.id === cr.requestedBy)?.name ?? null,
      decidedByName: people.find((p) => p.id === cr.decidedBy)?.name ?? null,
      lines: lines.map((l) => {
        const li = imp.lines.find((x) => x.lineId === l.id);
        const p = pkgs.find((x) => x.id === l.packageId);
        return {
          ...l,
          unitPrice: ctx.prices.contract ? l.unitPrice : null,
          packageCode: p?.code ?? null,
          impact: li && !applied ? maskImpact(ctx, li) : null,
          segments: l.boqItemId ? segs.filter((s) => s.boqItemId === l.boqItemId).map((s) => ({ id: s.id, label: s.label, start: s.start, finish: s.finish, qty: s.qty })) : [],
          needsReschedule: items.find((i) => i.id === l.boqItemId)?.needsReschedule ?? null,
        };
      }),
      impact: applied ? null : { ...maskImpact(ctx, { money: imp.money, cost: imp.cost }), days: imp.days },
      canDecide: authority.ok,
      decideBlockedReason: cr.status === 'submitted' && !authority.ok ? (authority as { reason?: string }).reason ?? null : null,
      viaDelegation: !!authority.delegationId,
      closeCheck: close,
      estimateVersion: version ? { id: version.id, no: version.no, label: version.label, createdAt: version.createdAt } : null,
    };
  });

  app.patch('/projects/:projectId/governance/change-requests/:id', crEdit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const cr = await loadCr(ctx, id);
    if (cr.status !== 'draft' && cr.status !== 'rejected') throw conflict('cr_locked');
    const body = onlyPresent(parse(crBody.partial(), req.body), req.body);
    if (body.lines) {
      await validateLines(ctx, body.lines);
      await db.delete(crLines).where(eq(crLines.crId, cr.id));
      await db.insert(crLines).values(body.lines.map((l) => ({ ...l, crId: cr.id })));
    }
    const { lines: _l, ...rest } = body;
    const [u] = Object.keys(rest).length ? await db.update(changeRequests).set({ ...rest, status: 'draft' }).where(eq(changeRequests.id, cr.id)).returning() : [cr];
    const r = await saveImpact(ctx, u);
    await audit(ctx, 'change_request', cr.id, 'update', `CR-${cr.no}`);
    return r.cr;
  });

  app.delete('/projects/:projectId/governance/change-requests/:id', crEdit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const cr = await loadCr(ctx, id);
    if (cr.status !== 'draft') throw conflict('only_draft_can_be_deleted');
    await db.delete(changeRequests).where(eq(changeRequests.id, cr.id));
    await audit(ctx, 'change_request', cr.id, 'delete', `CR-${cr.no}`);
    return { ok: true };
  });

  app.post('/projects/:projectId/governance/change-requests/:id/submit', crEdit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const cr = await loadCr(ctx, id);
    if (cr.status !== 'draft' && cr.status !== 'rejected') throw conflict('cr_locked');
    const { cr: fresh } = await saveImpact(ctx, cr);
    const [u] = await db.update(changeRequests).set({ status: 'submitted', decidedBy: null, decidedAt: null, decisionComment: null }).where(eq(changeRequests.id, cr.id)).returning();
    await audit(ctx, 'change_request', cr.id, 'submit', `CR-${cr.no}`, { impactMoney: fresh.impactMoney, impactDays: fresh.impactDays });
    // Notify everyone who may decide: approval right holders and valid delegates (Կ-2, Կ-8)
    const { projectMembers } = await import('../db/schema');
    const mem = await db.select().from(projectMembers).where(eq(projectMembers.projectId, ctx.project.id));
    const dels = await db.select().from(delegations).where(and(eq(delegations.projectId, ctx.project.id), eq(delegations.scope, 'change_request')));
    const deciders = [
      ...mem.filter((m) => (m.approvals as string[]).includes('change_request')).map((m) => m.userId),
      ...dels.filter((d) => d.validUntil >= todayISO() && (d.maxAmount == null || Math.abs(fresh.impactMoney) <= Number(d.maxAmount))).map((d) => d.toUserId),
    ].filter((x) => x !== ctx.user.id);
    await notify(deciders, ctx.project.id, `Փոփոխության հայտ CR-${cr.no} սպասում է որոշման՝ ${cr.title}`, `/p/${ctx.project.id}/governance/change-requests/${cr.id}`);
    return u;
  });

  /** Կ-2, Կ-8: approve by the client or a delegate within the limit; then Կ-3/Կ-4/Կ-7 apply. */
  app.post('/projects/:projectId/governance/change-requests/:id/approve', crView, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ comment: z.string().trim().max(5000).nullish() }), req.body ?? {});
    const cr0 = await loadCr(ctx, id);
    if (cr0.status !== 'submitted') throw conflict('not_submitted');
    const { cr } = await saveImpact(ctx, cr0); // impact recomputed on the current scope
    const a = await crAuthority(ctx, cr.impactMoney);
    if (!a.ok) throw new HttpError(403, a.reason ?? 'approval_forbidden');
    const [approved] = await db
      .update(changeRequests)
      .set({ status: 'approved', decidedBy: ctx.user.id, decidedAt: new Date().toISOString(), decisionComment: body.comment ?? null, delegationId: a.delegationId })
      .where(eq(changeRequests.id, cr.id))
      .returning();
    const res = await applyChangeRequest(ctx, approved);
    const [u] = await db.update(changeRequests).set({ status: 'in_progress' }).where(eq(changeRequests.id, cr.id)).returning();
    await audit(ctx, 'change_request', cr.id, 'approve', `CR-${cr.no}${a.delegationId ? ' (delegation)' : ''}`, { version: res.version.no, affected: res.affected });
    await notify([cr.requestedBy, res.task.assigneeId], ctx.project.id, `CR-${cr.no} հաստատված է — վերահաստատեք ժամկետները`, `/p/${ctx.project.id}/governance/change-requests/${cr.id}`);
    return { ...u, estimateVersion: { id: res.version.id, no: res.version.no, label: res.version.label }, taskId: res.task.id, affected: res.affected };
  });

  app.post('/projects/:projectId/governance/change-requests/:id/reject', crView, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ comment: z.string().trim().min(1).max(5000) }), req.body);
    const cr = await loadCr(ctx, id);
    if (cr.status !== 'submitted') throw conflict('not_submitted');
    const a = await crAuthority(ctx, cr.impactMoney);
    if (!a.ok) throw new HttpError(403, a.reason ?? 'approval_forbidden');
    const [u] = await db
      .update(changeRequests)
      .set({ status: 'rejected', decidedBy: ctx.user.id, decidedAt: new Date().toISOString(), decisionComment: body.comment, delegationId: a.delegationId })
      .where(eq(changeRequests.id, cr.id))
      .returning();
    await audit(ctx, 'change_request', cr.id, 'reject', body.comment);
    await notify([cr.requestedBy], ctx.project.id, `CR-${cr.no} մերժված է՝ ${body.comment}`, `/p/${ctx.project.id}/governance/change-requests/${cr.id}`);
    return u;
  });

  /**
   * Re-confirm dates of the affected lines from the request screen (the schedule module does the same from the Gantt):
   * a single-segment line gets the given dates; the "waits for re-confirmation" flag is cleared when all segments have dates.
   */
  app.post('/projects/:projectId/governance/change-requests/:id/confirm-dates', { preHandler: projectGuard(null, 'view', 'changeRequests') }, async (req) => {
    const ctx = ctxOf(req);
    if (!ctx.can('schedule', 'edit')) throw forbidden('schedule_edit_required');
    const { id } = req.params as { id: string };
    const body = parse(z.object({ lines: z.array(z.object({ boqItemId: zId, start: zDate.nullish(), finish: zDate.nullish() })).min(1) }), req.body);
    const cr = await loadCr(ctx, id);
    if (cr.status !== 'in_progress' && cr.status !== 'approved') throw conflict('not_in_progress');
    const lines = await db.select().from(crLines).where(eq(crLines.crId, cr.id));
    for (const l of body.lines) {
      if (!lines.some((x) => x.boqItemId === l.boqItemId)) throw badRequest('line_not_in_request');
      if (l.start && l.finish && l.finish < l.start) throw badRequest('finish_before_start');
      const segs = await db.select().from(scheduleSegments).where(eq(scheduleSegments.boqItemId, l.boqItemId));
      if (segs.length === 1 && (l.start || l.finish)) {
        await db.update(scheduleSegments).set({ start: l.start ?? segs[0].start, finish: l.finish ?? segs[0].finish }).where(eq(scheduleSegments.id, segs[0].id));
      }
      const after = await db.select().from(scheduleSegments).where(eq(scheduleSegments.boqItemId, l.boqItemId));
      if (after.length && after.every((s) => s.start && s.finish)) await db.update(boqItems).set({ needsReschedule: false }).where(eq(boqItems.id, l.boqItemId));
    }
    await audit(ctx, 'change_request', cr.id, 'confirm_dates', `CR-${cr.no}`, body.lines);
    return closeCheck(cr);
  });

  /** Կ-5: close only when scope, budget and schedule agree. */
  app.post('/projects/:projectId/governance/change-requests/:id/close', crEdit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const cr = await loadCr(ctx, id);
    if (cr.status !== 'in_progress' && cr.status !== 'approved') throw conflict('not_in_progress');
    const check = await closeCheck(cr);
    if (!check.canClose) throw conflict('cr_not_ready_to_close', 'Dates of the affected lines are not re-confirmed yet', check.missing);
    const [u] = await db.update(changeRequests).set({ status: 'closed', closedAt: new Date().toISOString() }).where(eq(changeRequests.id, cr.id)).returning();
    await audit(ctx, 'change_request', cr.id, 'close', `CR-${cr.no}`);
    return u;
  });

  /** Կ-9: estimate versions (labels, totals) for the governance view. */
  app.get('/projects/:projectId/governance/estimate-versions', crView, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db.select({ id: estimateVersions.id, no: estimateVersions.no, label: estimateVersions.label, reason: estimateVersions.reason, totals: estimateVersions.totals, changeRequestId: estimateVersions.changeRequestId, createdAt: estimateVersions.createdAt }).from(estimateVersions).where(eq(estimateVersions.projectId, ctx.project.id)).orderBy(desc(estimateVersions.no));
    return rows.map((r) => {
      const t = r.totals as { contract?: unknown; cost?: unknown; unpriced?: unknown };
      return { ...r, totals: { contract: ctx.prices.contract ? t.contract : null, cost: ctx.prices.cost ? t.cost : null, unpriced: t.unpriced } };
    });
  });

  /* ───────────── Delegations (Կ-8) ───────────── */

  app.get('/projects/:projectId/governance/delegations', { preHandler: projectGuard('governance', 'view') }, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db.select().from(delegations).where(eq(delegations.projectId, ctx.project.id)).orderBy(desc(delegations.createdAt));
    const uids = [...new Set(rows.flatMap((r) => [r.fromUserId, r.toUserId]))];
    const people = uids.length ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, uids)) : [];
    const today = todayISO();
    return rows.map((r) => ({
      ...r,
      maxAmount: ctx.prices.contract ? r.maxAmount : null,
      fromName: people.find((p) => p.id === r.fromUserId)?.name ?? null,
      toName: people.find((p) => p.id === r.toUserId)?.name ?? null,
      active: r.validUntil >= today,
    }));
  });

  app.post('/projects/:projectId/governance/delegations', { preHandler: projectGuard('governance', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(
      z.object({ fromUserId: zId.optional(), toUserId: zId, scope: z.enum(['change_request', 'act_approve']), validUntil: zDate, maxAmount: z.coerce.number().min(0).nullish() }),
      req.body,
    );
    const fromUserId = body.fromUserId ?? ctx.user.id;
    // Only the holder of the right delegates it; a PM may register a delegation on the holder's behalf.
    if (fromUserId === ctx.user.id ? !ctx.canApprove(body.scope) : !ctx.roles.includes('pm') && !ctx.roles.includes('coordinator')) throw forbidden('cannot_delegate');
    if (body.toUserId === fromUserId) throw badRequest('self_delegation');
    const [d] = await db.insert(delegations).values({ ...body, fromUserId, projectId: ctx.project.id }).returning();
    await audit(ctx, 'delegation', d.id, 'create', `${body.scope} → ${body.toUserId} until ${body.validUntil}`, body);
    await notify([body.toUserId], ctx.project.id, `Ձեզ լիազորել են (${body.scope}) մինչև ${body.validUntil}`, `/p/${ctx.project.id}/governance/delegations`);
    return d;
  });

  app.delete('/projects/:projectId/governance/delegations/:id', { preHandler: projectGuard('governance', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    await db.delete(delegations).where(and(eq(delegations.id, id), eq(delegations.projectId, ctx.project.id)));
    await audit(ctx, 'delegation', id, 'delete');
    return { ok: true };
  });

  /* ───────────── Optional documents ───────────── */

  app.get('/projects/:projectId/governance/documents', { preHandler: projectGuard('governance', 'view', 'documents') }, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db.select().from(projectDocuments).where(eq(projectDocuments.projectId, ctx.project.id));
    const uids = rows.map((r) => r.updatedBy).filter(Boolean) as string[];
    const people = uids.length ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, uids)) : [];
    return OPTIONAL_DOC_TYPES.map((type) => {
      const r = rows.find((x) => x.type === type);
      return { type, content: r?.content ?? '', updatedAt: r?.updatedAt ?? null, updatedByName: people.find((p) => p.id === r?.updatedBy)?.name ?? null };
    });
  });

  app.put('/projects/:projectId/governance/documents/:type', { preHandler: projectGuard('governance', 'edit', 'documents') }, async (req) => {
    const ctx = ctxOf(req);
    const { type } = req.params as { type: string };
    if (!(OPTIONAL_DOC_TYPES as readonly string[]).includes(type)) throw notFound();
    const body = parse(z.object({ content: z.string().max(200000) }), req.body);
    const [d] = await db
      .insert(projectDocuments)
      .values({ projectId: ctx.project.id, type, content: body.content, updatedBy: ctx.user.id })
      .onConflictDoUpdate({ target: [projectDocuments.projectId, projectDocuments.type], set: { content: body.content, updatedBy: ctx.user.id, updatedAt: new Date().toISOString() } })
      .returning();
    await audit(ctx, 'document', d.id, 'update', type);
    return d;
  });

  /* ───────────── Drawings (Վ-7) — site staff see only the current revision ───────────── */

  const drawingsView = { preHandler: projectGuard(null) };
  const canSeeDrawings = (ctx: ProjectCtx) => ctx.can('governance') || ctx.can('execution') || ctx.can('issues');
  const canEditDrawings = (ctx: ProjectCtx) => ctx.can('governance', 'edit') || ctx.roles.includes('designer') || ctx.roles.includes('chief_engineer');

  app.get('/projects/:projectId/governance/drawings', drawingsView, async (req) => {
    const ctx = ctxOf(req);
    if (!canSeeDrawings(ctx)) throw forbidden('module_forbidden');
    const ds = await db.select().from(drawings).where(eq(drawings.projectId, ctx.project.id)).orderBy(asc(drawings.code));
    const revs = ds.length
      ? await db
          .select({ r: drawingRevisions, uploadedByName: users.name })
          .from(drawingRevisions)
          .leftJoin(users, eq(users.id, drawingRevisions.uploadedBy))
          .where(inArray(drawingRevisions.drawingId, ds.map((d) => d.id)))
          .orderBy(desc(drawingRevisions.createdAt))
      : [];
    return {
      canEdit: canEditDrawings(ctx),
      items: ds.map((d) => {
        const all = revs.filter((r) => r.r.drawingId === d.id).map((r) => ({ ...r.r, uploadedByName: r.uploadedByName }));
        return { ...d, current: all.find((r) => r.isCurrent) ?? null, archive: all.filter((r) => !r.isCurrent) };
      }),
    };
  });

  app.post('/projects/:projectId/governance/drawings', drawingsView, async (req) => {
    const ctx = ctxOf(req);
    if (!canEditDrawings(ctx)) throw forbidden();
    const body = parse(z.object({ code: z.string().trim().min(1).max(60), title: z.string().trim().min(1).max(300), discipline: z.string().trim().max(60).nullish() }), req.body);
    const [d] = await db.insert(drawings).values({ ...body, projectId: ctx.project.id }).returning();
    await audit(ctx, 'drawing', d.id, 'create', `${d.code} ${d.title}`);
    return d;
  });

  app.post('/projects/:projectId/governance/drawings/:id/revisions', drawingsView, async (req) => {
    const ctx = ctxOf(req);
    if (!canEditDrawings(ctx)) throw forbidden();
    const { id } = req.params as { id: string };
    const body = parse(z.object({ rev: z.string().trim().min(1).max(20), note: z.string().trim().max(2000).nullish(), attachmentId: zId.nullish() }), req.body);
    const [d] = await db.select().from(drawings).where(and(eq(drawings.id, id), eq(drawings.projectId, ctx.project.id)));
    if (!d) throw notFound();
    await db.update(drawingRevisions).set({ isCurrent: false }).where(eq(drawingRevisions.drawingId, d.id));
    const [r] = await db.insert(drawingRevisions).values({ ...body, drawingId: d.id, isCurrent: true, uploadedBy: ctx.user.id }).returning();
    await audit(ctx, 'drawing', d.id, 'revision', `${d.code} rev ${r.rev}`);
    return r;
  });

  app.delete('/projects/:projectId/governance/drawings/:id', drawingsView, async (req) => {
    const ctx = ctxOf(req);
    if (!ctx.can('governance', 'edit')) throw forbidden();
    const { id } = req.params as { id: string };
    await db.delete(drawings).where(and(eq(drawings.id, id), eq(drawings.projectId, ctx.project.id)));
    await audit(ctx, 'drawing', id, 'delete');
    return { ok: true };
  });

  /* ───────────── Variance explanations (Վ-10) ───────────── */

  app.get('/projects/:projectId/governance/variances', { preHandler: projectGuard('governance', 'view') }, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db
      .select({ v: varianceExplanations, createdByName: users.name })
      .from(varianceExplanations)
      .leftJoin(users, eq(users.id, varianceExplanations.createdBy))
      .where(eq(varianceExplanations.projectId, ctx.project.id))
      .orderBy(desc(varianceExplanations.period), desc(varianceExplanations.createdAt));
    return { thresholdPct: settingsOf(ctx.project).varianceThresholdPct, items: rows.map((r) => ({ ...r.v, createdByName: r.createdByName })) };
  });

  app.post('/projects/:projectId/governance/variances', { preHandler: projectGuard('governance', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(
      z.object({ period: zMonth, metric: z.enum(['cost', 'schedule']), deviationPct: z.coerce.number().min(-1000).max(1000), cause: z.string().trim().min(3).max(5000), action: z.string().trim().min(3).max(5000) }),
      req.body,
    );
    const [v] = await db.insert(varianceExplanations).values({ ...body, projectId: ctx.project.id, createdBy: ctx.user.id }).returning();
    await audit(ctx, 'variance', v.id, 'create', `${body.period} ${body.metric} ${body.deviationPct}%`);
    return v;
  });

  app.delete('/projects/:projectId/governance/variances/:id', { preHandler: projectGuard('governance', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    await db.delete(varianceExplanations).where(and(eq(varianceExplanations.id, id), eq(varianceExplanations.projectId, ctx.project.id)));
    return { ok: true };
  });
}
