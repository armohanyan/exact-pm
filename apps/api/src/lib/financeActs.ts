/**
 * Monthly act (կատարողական) — section "Իրականացում և վերահսկում", "Կատարողականի ձևը", Հ-4, Հ-7, Վ-15, Վ-16, Կղ-10, Կղ-11, Ֆ-12.
 * The user enters only the current-month quantity; everything else is computed with the shared computeAct().
 * Endpoints under /api/projects/:projectId/acts/…
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import ExcelJS from 'exceljs';
import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { computeAct, round2, sum, todayISO, type ActLineInput } from '@exact/shared';
import { db } from '../db/client';
import { actLines, acts, contracts, delegations, projectMembers, projectParties, users } from '../db/schema';
import { ctxOf, projectGuard, type ProjectCtx } from './access';
import { audit, notify } from './audit';
import { approvedQualityCoverage } from './crossModule';
import { attachmentHeader, contractVisible, makeConverter, packageVisible, partiesOf, XLSX_MIME } from './financeLib';
import { badRequest, conflict, forbidden, notFound, parse, zId, zMonth } from './http';
import { approvedQtyByItem, loadScope, markupsOf, nextNo, settingsOf, type ScopeItem } from './projectData';
import { headerStyle } from './scopeLib';

export type ActRow = typeof acts.$inferSelect;
type Step = ActRow['steps'][number];

const canViewActs = (ctx: ProjectCtx) => ctx.can('execution') || ctx.can('finance');
const canEditActs = (ctx: ProjectCtx) => ctx.can('execution', 'edit') || ctx.can('finance', 'edit');
const multiStep = (ctx: ProjectCtx) => ctx.has('actsMultiStep');
/** Վ-15: in tier 3 the quality gate applies (checklists exist only in tier 3). */
const qualityGate = (ctx: ProjectCtx) => ctx.has('quality');

/** Կղ-10: contractor-side members see only their own party's acts; developer/external see all. */
function actVisible(ctx: ProjectCtx, a: { partyId: string | null }) {
  if (ctx.side === 'contractor' && ctx.partyId && ctx.user.orgId !== ctx.project.orgId) return a.partyId === ctx.partyId;
  return true;
}

async function loadAct(ctx: ProjectCtx, id: string) {
  const [a] = await db.select().from(acts).where(and(eq(acts.id, id), eq(acts.projectId, ctx.project.id)));
  if (!a || !actVisible(ctx, a)) throw notFound('act_not_found');
  return a;
}

/** BOQ lines an act may contain: the contract's packages, else the party's packages, else the owner's own packages. */
async function candidateItems(ctx: ProjectCtx, partyId: string | null, contract: typeof contracts.$inferSelect | null) {
  const s = await loadScope(ctx.project.id);
  let pkgIds: Set<string>;
  if (contract?.packageIds?.length) pkgIds = new Set(contract.packageIds);
  else {
    const own = s.packages.filter((p) => partyId && p.partyId === partyId);
    pkgIds = new Set((own.length ? own : s.packages.filter((p) => !p.partyId)).map((p) => p.id));
  }
  const pk = s.packages.filter((p) => pkgIds.has(p.id) && packageVisible(ctx, p));
  const ok = new Set(pk.map((p) => p.id));
  return { packages: pk, items: s.items.filter((i) => ok.has(i.packageId)) };
}

/** Capacities that have checked since the last submission (chief engineer side and technical supervisor). */
function checksSinceSubmit(steps: Step[]) {
  let i = -1;
  steps.forEach((s, k) => s.step === 'submit' && (i = k));
  return steps.slice(i + 1).filter((s) => s.step === 'check');
}
const checkCapacity = (ctx: ProjectCtx) => (ctx.roles.includes('tech_supervisor') ? 'tech_supervisor' : 'chief_engineer');

async function validDelegation(ctx: ProjectCtx, amount: number) {
  const rows = await db
    .select()
    .from(delegations)
    .where(and(eq(delegations.projectId, ctx.project.id), eq(delegations.toUserId, ctx.user.id), eq(delegations.scope, 'act_approve'), gte(delegations.validUntil, todayISO())));
  return rows.find((d) => d.maxAmount == null || d.maxAmount >= amount) ?? null;
}

async function membersWithApproval(projectId: string, approval: string) {
  const rows = await db
    .select({ userId: projectMembers.userId })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), sql`${projectMembers.approvals} @> ${JSON.stringify([approval])}::jsonb`));
  return rows.map((r) => r.userId);
}
async function delegatesFor(projectId: string) {
  const rows = await db.select({ userId: delegations.toUserId }).from(delegations).where(and(eq(delegations.projectId, projectId), eq(delegations.scope, 'act_approve'), gte(delegations.validUntil, todayISO())));
  return rows.map((r) => r.userId);
}

/** Advance not yet recovered by earlier approved acts of the same contract (Ֆ-12). */
async function advanceRemaining(ctx: ProjectCtx, act: ActRow, contract: typeof contracts.$inferSelect | null) {
  if (!contract || !contract.advanceAmount) return 0;
  const conv = makeConverter(ctx.project.currency);
  const adv = await conv(contract.advanceAmount, contract.currency, contract.fxRate, contract.signedAt ?? `${act.period}-01`);
  const prev = await db
    .select()
    .from(acts)
    .where(and(eq(acts.contractId, contract.id), eq(acts.status, 'approved'), sql`${acts.period} < ${act.period}`));
  const recovered = sum(prev.filter((p) => p.id !== act.id).map((p) => Number(p.totals?.advance ?? 0)));
  return Math.max(0, round2(adv - recovered));
}

/** Full act form: rows (contract / current / since start / remainder), groups with subtotals, markups, deductions, payable. */
export async function actView(ctx: ProjectCtx, act: ActRow) {
  const [contract] = act.contractId ? await db.select().from(contracts).where(eq(contracts.id, act.contractId)) : [null];
  const { items } = await candidateItems(ctx, act.partyId, contract ?? null);
  const lines = await db.select().from(actLines).where(eq(actLines.actId, act.id));
  const lineMap = new Map(lines.map((l) => [l.boqItemId, l]));
  // Lines saved earlier that are no longer candidates (e.g. package moved) are still shown.
  const extra = lines.filter((l) => !items.some((i) => i.id === l.boqItemId));
  let allItems: ScopeItem[] = items;
  if (extra.length) {
    const s = await loadScope(ctx.project.id);
    allItems = [...items, ...s.items.filter((i) => extra.some((e) => e.boqItemId === i.id))];
  }
  const prev = await approvedQtyByItem(ctx.project.id, { beforePeriod: act.period });
  const gate = qualityGate(ctx);
  const cover = await approvedQualityCoverage(ctx.project.id);
  const s = settingsOf(ctx.project);
  const ded = {
    advanceRecoveryPct: contract ? Number(contract.advanceRecoveryPct) : s.advanceRecoveryPct,
    advanceRemaining: await advanceRemaining(ctx, act, contract ?? null),
    retentionPct: contract ? Number(contract.retentionPct) : s.retentionPct,
    other: act.otherDeductions ?? 0,
  };
  const input: ActLineInput[] = allItems.map((i) => ({
    boqItemId: i.id,
    code: i.code,
    name: i.name,
    unit: i.unit,
    building: i.buildingName,
    workPackage: `${i.packageCode} ${i.packageName}`,
    contractQty: i.qty,
    unitPrice: lineMap.get(i.id)?.unitPrice ?? i.contractUnitPrice ?? 0,
    prevQty: prev.get(i.id) ?? 0,
    currentQty: lineMap.get(i.id)?.qty ?? 0,
  }));
  const res = computeAct(input, markupsOf(ctx.project), ded);
  const covered = (i: ScopeItem) => cover.items.has(i.id) || cover.packages.has(i.packageId);
  const itemById = new Map(allItems.map((i) => [i.id, i]));
  const hide = !ctx.prices.contract;
  const rows = res.rows.map((r) => {
    const it = itemById.get(r.boqItemId)!;
    const noChecklist = !covered(it);
    return {
      ...r,
      packageId: it.packageId,
      floor: it.floor,
      priced: it.contractUnitPrice != null,
      blocked: gate && noChecklist, // Վ-15 tier 3: cannot be included
      warning: !gate && noChecklist && r.currentQty > 0 ? 'no_quality_checklist' : null, // tier 2: included with a warning
      ...(hide ? { unitPrice: null, contractTotal: null, currentTotal: null, cumTotal: null, remainTotal: null } : {}),
    };
  });
  const totals = act.status === 'approved' && act.totals ? act.totals : res.totals;
  const steps = act.steps ?? [];
  const userIds = [...new Set(steps.map((x) => x.userId).concat(act.createdBy ? [act.createdBy] : []))];
  const names = userIds.length ? await db.select({ id: users.id, name: users.name, title: users.title }).from(users).where(inArray(users.id, userIds)) : [];
  const parties = await partiesOf(ctx.project.id);
  const party = parties.find((p) => p.id === act.partyId) ?? null;
  const checks = checksSinceSubmit(steps);
  const editable = (act.status === 'draft' || act.status === 'rejected') && canEditActs(ctx);
  const payable = Number(totals.payable ?? 0);
  const delegation = await validDelegation(ctx, payable);
  const canApproveNow =
    (ctx.canApprove('act_approve') || !!delegation || (!multiStep(ctx) && ctx.canApprove('act_check'))) && (multiStep(ctx) ? act.status === 'checked' : act.status === 'submitted');
  return {
    act: { ...act, totals: undefined },
    contract: contract ? { id: contract.id, no: contract.no, title: contract.title, counterparty: contract.counterparty, currency: contract.currency, advanceRecoveryPct: contract.advanceRecoveryPct, retentionPct: contract.retentionPct, signedAt: contract.signedAt } : null,
    party: party ? { id: party.id, name: party.name, side: party.side, onPlatform: !!party.orgId } : null,
    project: { code: ctx.project.code, name: ctx.project.name, currency: ctx.project.currency, address: ctx.project.address },
    rows,
    grouped: res.grouped.map((g) => ({
      building: g.building,
      subtotal: hide ? null : g.subtotal,
      packages: g.packages.map((p) => ({ workPackage: p.workPackage, subtotal: hide ? null : p.subtotal, rowIds: p.rows.map((r) => r.boqItemId) })),
    })),
    totals: hide ? null : totals,
    deductions: { advanceRecoveryPct: ded.advanceRecoveryPct, retentionPct: ded.retentionPct, advanceRemaining: hide ? null : ded.advanceRemaining },
    markups: markupsOf(ctx.project),
    overContract: res.overContract,
    steps: steps.map((x) => ({ ...x, userName: names.find((n) => n.id === x.userId)?.name ?? null })),
    createdByName: names.find((n) => n.id === act.createdBy)?.name ?? null,
    workflow: {
      multiStep: multiStep(ctx),
      qualityGate: gate,
      checkedBy: checks.map((c) => c.role),
      can: {
        edit: editable,
        submit: editable,
        check: multiStep(ctx) && act.status === 'submitted' && ctx.canApprove('act_check') && !checks.some((c) => c.role === checkCapacity(ctx)),
        approve: canApproveNow,
        reject: (act.status === 'submitted' || act.status === 'checked') && (ctx.canApprove('act_check') || ctx.canApprove('act_approve') || !!delegation),
        delete: editable && act.status === 'draft',
      },
      viaDelegation: !ctx.canApprove('act_approve') && !!delegation,
    },
    prices: ctx.prices,
  };
}

/** Validates the current quantities: Ծ-5 cumulative ≤ current BOQ qty; Վ-15 quality gate in tier 3. */
async function validateLines(ctx: ProjectCtx, act: ActRow, entered: { boqItemId: string; qty: number }[]) {
  const [contract] = act.contractId ? await db.select().from(contracts).where(eq(contracts.id, act.contractId)) : [null];
  const { items } = await candidateItems(ctx, act.partyId, contract ?? null);
  const byId = new Map(items.map((i) => [i.id, i]));
  const prev = await approvedQtyByItem(ctx.project.id, { beforePeriod: act.period });
  const cover = await approvedQualityCoverage(ctx.project.id);
  const over: { boqItemId: string; code: string; contractQty: number; cumQty: number }[] = [];
  const blocked: { boqItemId: string; code: string }[] = [];
  for (const l of entered) {
    const it = byId.get(l.boqItemId);
    if (!it) throw badRequest('item_not_in_act', l.boqItemId);
    if (l.qty <= 0) continue;
    const cum = (prev.get(it.id) ?? 0) + l.qty;
    if (cum > it.qty + 1e-6) over.push({ boqItemId: it.id, code: it.code, contractQty: it.qty, cumQty: round2(cum) });
    if (qualityGate(ctx) && !cover.items.has(it.id) && !cover.packages.has(it.packageId)) blocked.push({ boqItemId: it.id, code: it.code });
  }
  // "Պայմանագրայինից ավել ծավալ հնարավոր չէ ներկայացնել առանց հաստատված փոփոխության հայտի"
  if (over.length) throw conflict('over_contract', 'Cumulative quantity exceeds the BOQ quantity', over);
  if (blocked.length) throw conflict('quality_gate', 'No approved quality checklist', blocked);
  return byId;
}

const totalsForFreeze = async (ctx: ProjectCtx, act: ActRow) => {
  const v = await actView({ ...ctx, prices: { contract: true, cost: ctx.prices.cost } }, act);
  return v.totals as Record<string, number>;
};

export function registerActRoutes(app: FastifyInstance) {
  const guard = { preHandler: projectGuard(null, 'view', 'acts') };
  const viewOk = (req: FastifyRequest) => {
    const ctx = ctxOf(req);
    if (!canViewActs(ctx)) throw forbidden('module_forbidden', 'execution:view');
    return ctx;
  };
  const editOk = (req: FastifyRequest) => {
    const ctx = viewOk(req);
    if (!canEditActs(ctx)) throw forbidden('module_forbidden', 'execution:edit');
    return ctx;
  };

  app.get('/projects/:projectId/acts', guard, async (req) => {
    const ctx = viewOk(req);
    const rows = (await db.select().from(acts).where(eq(acts.projectId, ctx.project.id)).orderBy(desc(acts.period), desc(acts.no))).filter((a) => actVisible(ctx, a));
    const parties = await partiesOf(ctx.project.id);
    const cs = await db.select().from(contracts).where(eq(contracts.projectId, ctx.project.id));
    const out = [];
    for (const a of rows) {
      let totals = a.totals as Record<string, number> | null;
      if (a.status !== 'approved' || !totals) totals = (await actView(ctx, a)).totals as Record<string, number> | null;
      const c = cs.find((x) => x.id === a.contractId);
      out.push({
        id: a.id,
        no: a.no,
        period: a.period,
        status: a.status,
        partyId: a.partyId,
        partyName: parties.find((p) => p.id === a.partyId)?.name ?? null,
        contractId: a.contractId,
        contractNo: c?.no ?? null,
        approvedAt: a.approvedAt,
        total: ctx.prices.contract ? (totals?.total ?? null) : null,
        payable: ctx.prices.contract ? (totals?.payable ?? null) : null,
        lastStep: a.steps?.at(-1) ?? null,
      });
    }
    return out;
  });

  /** Options for a new act: visible contracts and parties (developer may enter acts for parties not on the platform, Կղ-11). */
  app.get('/projects/:projectId/acts/options', guard, async (req) => {
    const ctx = viewOk(req);
    const parties = (await partiesOf(ctx.project.id)).filter((p) => p.side === 'contractor' && (ctx.side !== 'contractor' || !ctx.partyId || ctx.user.orgId === ctx.project.orgId || p.id === ctx.partyId));
    const cs = (await db.select().from(contracts).where(eq(contracts.projectId, ctx.project.id)).orderBy(asc(contracts.no))).filter((c) => contractVisible(ctx, c));
    return {
      parties: parties.map((p) => ({ id: p.id, name: p.name, onPlatform: !!p.orgId })),
      contracts: cs.map((c) => ({ id: c.id, no: c.no, title: c.title, partyId: c.partyId, counterparty: c.counterparty })),
    };
  });

  app.post('/projects/:projectId/acts', guard, async (req) => {
    const ctx = editOk(req);
    const body = parse(z.object({ period: zMonth, contractId: zId.nullish(), partyId: zId.nullish(), note: z.string().trim().max(2000).nullish() }), req.body);
    let partyId = body.partyId ?? null;
    if (body.contractId) {
      const [c] = await db.select().from(contracts).where(and(eq(contracts.id, body.contractId), eq(contracts.projectId, ctx.project.id)));
      if (!c || !contractVisible(ctx, c)) throw badRequest('unknown_contract');
      partyId = c.partyId ?? partyId;
    }
    if (!partyId && ctx.side === 'contractor') partyId = ctx.partyId;
    if (partyId) {
      const [p] = await db.select().from(projectParties).where(and(eq(projectParties.id, partyId), eq(projectParties.projectId, ctx.project.id)));
      if (!p) throw badRequest('unknown_party');
    }
    if (!actVisible(ctx, { partyId })) throw forbidden('other_party');
    const dup = await db
      .select({ id: acts.id })
      .from(acts)
      .where(and(eq(acts.projectId, ctx.project.id), eq(acts.period, body.period), body.contractId ? eq(acts.contractId, body.contractId) : partyId ? eq(acts.partyId, partyId) : sql`true`));
    if (dup.length) throw conflict('act_exists');
    const no = await nextNo(acts, ctx.project.id);
    const [a] = await db
      .insert(acts)
      .values({ projectId: ctx.project.id, contractId: body.contractId ?? null, partyId, no, period: body.period, status: 'draft', note: body.note ?? null, createdBy: ctx.user.id })
      .returning();
    await audit(ctx, 'act', a.id, 'create', `#${no} ${body.period}`);
    return a;
  });

  app.get('/projects/:projectId/acts/:id', guard, async (req) => {
    const ctx = viewOk(req);
    const a = await loadAct(ctx, (req.params as { id: string }).id);
    return actView(ctx, a);
  });

  /** The user enters only the current-month quantities (Կատարողականի ձևը). */
  app.put('/projects/:projectId/acts/:id/lines', guard, async (req) => {
    const ctx = editOk(req);
    const a = await loadAct(ctx, (req.params as { id: string }).id);
    if (a.status !== 'draft' && a.status !== 'rejected') throw conflict('act_locked');
    const body = parse(
      z.object({ lines: z.array(z.object({ boqItemId: zId, qty: z.number().min(0) })).max(5000), otherDeductions: z.number().min(0).optional(), note: z.string().trim().max(2000).nullish() }),
      req.body,
    );
    const byId = await validateLines(ctx, a, body.lines);
    await db.delete(actLines).where(eq(actLines.actId, a.id));
    const keep = body.lines.filter((l) => l.qty > 0);
    if (keep.length) await db.insert(actLines).values(keep.map((l) => ({ actId: a.id, boqItemId: l.boqItemId, qty: l.qty, unitPrice: byId.get(l.boqItemId)!.contractUnitPrice ?? 0 })));
    const set: Partial<ActRow> = {};
    if (body.otherDeductions !== undefined && ctx.prices.contract) set.otherDeductions = body.otherDeductions;
    if (body.note !== undefined) set.note = body.note;
    if (Object.keys(set).length) await db.update(acts).set(set).where(eq(acts.id, a.id));
    const [fresh] = await db.select().from(acts).where(eq(acts.id, a.id));
    return actView(ctx, fresh);
  });

  app.post('/projects/:projectId/acts/:id/submit', guard, async (req) => {
    const ctx = editOk(req);
    const a = await loadAct(ctx, (req.params as { id: string }).id);
    if (a.status !== 'draft' && a.status !== 'rejected') throw conflict('act_locked');
    const lines = await db.select().from(actLines).where(eq(actLines.actId, a.id));
    if (!lines.length) throw badRequest('act_empty');
    await validateLines(ctx, a, lines.map((l) => ({ boqItemId: l.boqItemId, qty: l.qty })));
    const step: Step = { step: 'submit', role: ctx.roles[0], userId: ctx.user.id, at: new Date().toISOString() };
    await db.update(acts).set({ status: 'submitted', steps: [...(a.steps ?? []), step] }).where(eq(acts.id, a.id));
    const link = `/p/${ctx.project.id}/execution/acts/${a.id}`;
    const next = multiStep(ctx) ? await membersWithApproval(ctx.project.id, 'act_check') : [...(await membersWithApproval(ctx.project.id, 'act_approve')), ...(await delegatesFor(ctx.project.id))];
    await notify(next.filter((u) => u !== ctx.user.id), ctx.project.id, `Կատարողական #${a.no} (${a.period}) ներկայացված է ${multiStep(ctx) ? 'ստուգման' : 'հաստատման'}`, link);
    await audit(ctx, 'act', a.id, 'submit', `#${a.no} ${a.period}`);
    return { ok: true, status: 'submitted' };
  });

  /** Tier 3: chief engineer AND technical supervisor check (approval right act_check). */
  app.post('/projects/:projectId/acts/:id/check', guard, async (req) => {
    const ctx = viewOk(req);
    const a = await loadAct(ctx, (req.params as { id: string }).id);
    const body = parse(z.object({ comment: z.string().trim().max(2000).nullish() }), req.body ?? {});
    if (!multiStep(ctx)) throw conflict('check_not_required');
    if (!ctx.canApprove('act_check')) throw forbidden('approval_forbidden', 'act_check');
    if (a.status !== 'submitted') throw conflict('act_not_submitted');
    const cap = checkCapacity(ctx);
    const checks = checksSinceSubmit(a.steps ?? []);
    if (checks.some((c) => c.role === cap || c.userId === ctx.user.id)) throw conflict('already_checked');
    const step: Step = { step: 'check', role: cap, userId: ctx.user.id, at: new Date().toISOString(), ...(body.comment ? { comment: body.comment } : {}) };
    const done = new Set([...checks.map((c) => c.role), cap]);
    const status = done.has('chief_engineer') && done.has('tech_supervisor') ? 'checked' : 'submitted';
    await db.update(acts).set({ status, steps: [...(a.steps ?? []), step] }).where(eq(acts.id, a.id));
    if (status === 'checked') {
      const next = [...(await membersWithApproval(ctx.project.id, 'act_approve')), ...(await delegatesFor(ctx.project.id))];
      await notify(next, ctx.project.id, `Կատարողական #${a.no} (${a.period}) ստուգված է և սպասում է հաստատման`, `/p/${ctx.project.id}/execution/acts/${a.id}`);
    }
    await audit(ctx, 'act', a.id, 'check', `#${a.no} ${cap}`);
    return { ok: true, status };
  });

  /** Client approval (act_approve or a valid delegation, Կ-8). Tier 2: one approval by the client or an authorised person (Հ-7). */
  app.post('/projects/:projectId/acts/:id/approve', guard, async (req) => {
    const ctx = viewOk(req);
    const a = await loadAct(ctx, (req.params as { id: string }).id);
    const body = parse(z.object({ comment: z.string().trim().max(2000).nullish() }), req.body ?? {});
    const totals = await totalsForFreeze(ctx, a);
    const delegation = await validDelegation(ctx, Number(totals.payable ?? 0));
    const allowed = ctx.canApprove('act_approve') || !!delegation || (!multiStep(ctx) && ctx.canApprove('act_check'));
    if (!allowed) throw forbidden('approval_forbidden', 'act_approve');
    if (multiStep(ctx) && a.status === 'submitted') throw conflict('checks_pending');
    if (a.status !== (multiStep(ctx) ? 'checked' : 'submitted')) throw conflict('act_not_ready');
    const lines = await db.select().from(actLines).where(eq(actLines.actId, a.id));
    // Re-validate against the current BOQ (another act of the same period may have been approved meanwhile).
    const prevSame = await approvedQtyByItem(ctx.project.id, { beforePeriod: a.period });
    const [contract] = a.contractId ? await db.select().from(contracts).where(eq(contracts.id, a.contractId)) : [null];
    const { items } = await candidateItems(ctx, a.partyId, contract ?? null);
    const byId = new Map(items.map((i) => [i.id, i]));
    const over = lines.filter((l) => byId.has(l.boqItemId) && (prevSame.get(l.boqItemId) ?? 0) + l.qty > byId.get(l.boqItemId)!.qty + 1e-6);
    if (over.length) throw conflict('over_contract', undefined, over.map((l) => ({ boqItemId: l.boqItemId, code: byId.get(l.boqItemId)!.code })));
    const step: Step = { step: 'approve', role: delegation && !ctx.canApprove('act_approve') ? 'delegate' : ctx.roles.includes('client') ? 'client' : ctx.roles[0], userId: ctx.user.id, at: new Date().toISOString(), ...(body.comment ? { comment: body.comment } : {}) };
    // The approved act freezes its totals and becomes the official executed quantity.
    await db.update(acts).set({ status: 'approved', totals, approvedAt: new Date().toISOString(), steps: [...(a.steps ?? []), step] }).where(eq(acts.id, a.id));
    const submitters = (a.steps ?? []).filter((s) => s.step === 'submit').map((s) => s.userId);
    await notify([a.createdBy, ...submitters].filter((u) => u !== ctx.user.id), ctx.project.id, `Կատարողական #${a.no} (${a.period}) հաստատված է`, `/p/${ctx.project.id}/execution/acts/${a.id}`);
    await audit(ctx, 'act', a.id, 'approve', `#${a.no} ${a.period} payable ${totals.payable}`, { delegationId: delegation?.id ?? null });
    return { ok: true, status: 'approved', totals };
  });

  app.post('/projects/:projectId/acts/:id/reject', guard, async (req) => {
    const ctx = viewOk(req);
    const a = await loadAct(ctx, (req.params as { id: string }).id);
    const body = parse(z.object({ comment: z.string().trim().min(1).max(2000) }), req.body);
    const delegation = await validDelegation(ctx, 0);
    if (!ctx.canApprove('act_check') && !ctx.canApprove('act_approve') && !delegation) throw forbidden('approval_forbidden', 'act_check');
    if (a.status !== 'submitted' && a.status !== 'checked') throw conflict('act_not_submitted');
    const step: Step = { step: 'reject', role: ctx.roles[0], userId: ctx.user.id, at: new Date().toISOString(), comment: body.comment };
    await db.update(acts).set({ status: 'rejected', steps: [...(a.steps ?? []), step] }).where(eq(acts.id, a.id));
    const submitters = (a.steps ?? []).filter((s) => s.step === 'submit').map((s) => s.userId);
    await notify([a.createdBy, ...submitters], ctx.project.id, `Կատարողական #${a.no} (${a.period}) վերադարձվել է՝ ${body.comment}`, `/p/${ctx.project.id}/execution/acts/${a.id}`);
    await audit(ctx, 'act', a.id, 'reject', body.comment);
    return { ok: true, status: 'rejected' };
  });

  app.delete('/projects/:projectId/acts/:id', guard, async (req) => {
    const ctx = editOk(req);
    const a = await loadAct(ctx, (req.params as { id: string }).id);
    if (a.status !== 'draft') throw conflict('act_locked');
    await db.delete(acts).where(eq(acts.id, a.id));
    await audit(ctx, 'act', a.id, 'delete', `#${a.no} ${a.period}`);
    return { ok: true };
  });

  /** Excel export of the act form (Վ-16). */
  app.get('/projects/:projectId/acts/:id/export.xlsx', guard, async (req, reply) => {
    const ctx = viewOk(req);
    const a = await loadAct(ctx, (req.params as { id: string }).id);
    const v = await actView(ctx, a);
    const money = ctx.prices.contract;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(`Act ${a.no}`);
    ws.addRow([`${v.project.code} ${v.project.name}`]).font = { bold: true, size: 13 };
    ws.addRow([`Կատարողական ակտ / Act No ${a.no} — ${a.period}`, '', '', v.party?.name ?? '', v.contract ? `${v.contract.no} ${v.contract.title}` : '']);
    ws.addRow([]);
    const head = ['Կոդ / Code', 'Անվանում / Work', 'Միավոր / Unit', 'Պայմ. ծավալ / Contract qty', ...(money ? ['Միավորի արժեք / Unit price', 'Պայմ. ընդամենը / Contract total'] : []), 'Ընթ. ամիս / Current qty', ...(money ? ['Ընթ. ամիս ընդամենը / Current total'] : []), 'Սկզբից / Since start qty', ...(money ? ['Սկզբից ընդամենը / Since start total'] : []), 'Մնացորդ / Remainder qty', ...(money ? ['Մնացորդ ընդամենը / Remainder total'] : [])];
    ws.addRow(head);
    headerStyle(ws, 4);
    ws.getRow(4).height = 30;
    const rowById = new Map(v.rows.map((r) => [r.boqItemId, r]));
    for (const g of v.grouped) {
      const gr = ws.addRow([g.building]);
      gr.font = { bold: true };
      for (const p of g.packages) {
        const pr = ws.addRow(['', p.workPackage]);
        pr.font = { bold: true, italic: true };
        for (const id of p.rowIds) {
          const r = rowById.get(id)!;
          ws.addRow([r.code, r.name, r.unit, r.contractQty, ...(money ? [r.unitPrice, r.contractTotal] : []), r.currentQty, ...(money ? [r.currentTotal] : []), r.cumQty, ...(money ? [r.cumTotal] : []), r.remainQty, ...(money ? [r.remainTotal] : [])]);
        }
        if (money) ws.addRow(['', `${p.workPackage} — ընդամենը / subtotal`, '', '', '', '', '', p.subtotal]).font = { italic: true };
      }
    }
    if (money && v.totals) {
      const t = v.totals as Record<string, number>;
      ws.addRow([]);
      for (const [k, label] of [['direct', 'Ուղղակի / Direct'], ['overhead', 'Վերադիր / Overhead'], ['profit', 'Շահույթ / Profit'], ['contingency', 'Չնախատեսված / Contingency'], ['vat', 'ԱԱՀ / VAT'], ['total', 'Ընդամենը / Total'], ['advance', 'Կանխավճարի մարում / Advance recovery'], ['retention', 'Պահում / Retention'], ['otherDeductions', 'Այլ պահումներ / Other'], ['payable', 'Վճարման ենթակա / Payable']] as const) {
        const r = ws.addRow(['', label, '', '', '', '', '', t[k] ?? 0]);
        if (k === 'payable' || k === 'total') r.font = { bold: true };
      }
    }
    ws.columns.forEach((c, i) => (c.width = i === 1 ? 44 : 14));
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    reply.header('content-type', XLSX_MIME).header('content-disposition', attachmentHeader(`Act_${ctx.project.code}_${a.no}_${a.period}.xlsx`));
    return reply.send(buf);
  });
}
