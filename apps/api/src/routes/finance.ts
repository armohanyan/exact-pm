/**
 * Finance (Ֆ-*): estimate & versions, contracts, payments, cash entries, cash flow — and the monthly act (lib/financeActs.ts).
 * Endpoints under /api/projects/:projectId/finance/… and /api/projects/:projectId/acts/…
 */
import type { FastifyInstance } from 'fastify';
import ExcelJS from 'exceljs';
import { and, asc, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { CASH_SOURCES, CONTRACT_DIRECTIONS, CURRENCIES, round2, sum } from '@exact/shared';
import { db } from '../db/client';
import { acts, cashEntries, contracts, estimateVersions, payments, projectParties, users, workPackages } from '../db/schema';
import { assertApproval, ctxOf, projectGuard, type ProjectCtx } from '../lib/access';
import { audit } from '../lib/audit';
import { badRequest, conflict, forbidden, HttpError, notFound, parse, zDate, zId } from '../lib/http';
import { registerActRoutes } from '../lib/financeActs';
import { cashflowData, estimateView } from '../lib/financeCalc';
import { attachmentHeader, patchOf, contractVisible, directionFor, fxRateOn, isOwnerOrg, makeConverter, partiesOf, paymentDirectionFor, XLSX_MIME } from '../lib/financeLib';
import { currentSnapshot, diffSnapshots, headerStyle, snapshotTotals, type SnapshotLine } from '../lib/scopeLib';

const contractBody = z.object({
  level: z.enum(['project', 'program']).default('project'), // Ֆ-13
  partyId: zId.nullish(),
  no: z.string().trim().min(1).max(60),
  title: z.string().trim().min(1).max(300),
  counterparty: z.string().trim().min(1).max(300),
  direction: z.enum(CONTRACT_DIRECTIONS),
  value: z.number().min(0),
  currency: z.enum(CURRENCIES).default('AMD'),
  fxRate: z.number().positive().nullish(),
  signedAt: zDate.nullish(),
  advanceAmount: z.number().min(0).default(0),
  advanceRecoveryPct: z.number().min(0).max(100).default(0),
  retentionPct: z.number().min(0).max(100).default(0),
  paymentDelayDays: z.number().int().min(0).max(365).default(30),
  packageIds: z.array(zId).default([]),
  status: z.enum(['active', 'closed']).default('active'),
});

const paymentBody = z.object({
  contractId: zId,
  actId: zId.nullish(),
  date: zDate,
  amount: z.number().positive(),
  currency: z.enum(CURRENCIES).default('AMD'),
  fxRate: z.number().positive().nullish(),
  kind: z.enum(['advance', 'act', 'retention', 'other']).default('act'),
  note: z.string().trim().max(2000).nullish(),
});

const cashBody = z.object({
  date: zDate,
  direction: z.enum(['in', 'out']),
  source: z.enum(CASH_SOURCES),
  amount: z.number().positive(),
  currency: z.enum(CURRENCIES).default('AMD'),
  fxRate: z.number().positive().nullish(),
  planned: z.boolean().default(false),
  note: z.string().trim().max(2000).nullish(),
});

/** Ֆ-27: the rate of the day is stored with every transaction in another currency. */
async function rateOrLookup(currency: string, date: string, given?: number | null) {
  if (currency === 'AMD') return 1;
  if (given) return given;
  const r = await fxRateOn(currency, date);
  if (!r) throw badRequest('fx_rate_missing', `${currency} ${date}`);
  return r;
}

/** Contracts of the project plus program-level contracts of its program (Ֆ-13), filtered by party (Կղ-7). */
async function projectContracts(ctx: ProjectCtx) {
  const cond = ctx.project.programId
    ? or(eq(contracts.projectId, ctx.project.id), and(isNull(contracts.projectId), eq(contracts.programId, ctx.project.programId)))
    : eq(contracts.projectId, ctx.project.id);
  const rows = await db.select().from(contracts).where(cond).orderBy(asc(contracts.no));
  return rows.filter((c) => contractVisible(ctx, c));
}
async function contractFor(ctx: ProjectCtx, id: string) {
  const c = (await projectContracts(ctx)).find((x) => x.id === id);
  if (!c) throw notFound('contract_not_found');
  return c;
}

const maskSnapshot = (ctx: ProjectCtx, l: Record<string, unknown>) => {
  const o = { ...l };
  if (!ctx.prices.contract) for (const k of ['contractUnitPrice', 'priceA', 'priceB', 'amountA', 'amountB']) if (k in o) o[k] = null;
  if (!ctx.prices.cost) for (const k of ['costLabor', 'costMaterial', 'costMachine', 'costA', 'costB']) if (k in o) o[k] = null;
  return o;
};
const maskTotals = (ctx: ProjectCtx, t: Record<string, unknown>) => ({
  ...t,
  contractDirect: ctx.prices.contract ? t.contractDirect : null,
  contractTotal: ctx.prices.contract ? t.contractTotal : null,
  costTotal: ctx.prices.cost ? t.costTotal : null,
});

export default async function financeRoutes(app: FastifyInstance) {
  const view = { preHandler: projectGuard('finance', 'view') };
  const edit = { preHandler: projectGuard('finance', 'edit') };
  const contractsView = { preHandler: projectGuard('finance', 'view', 'contracts') };
  const contractsEdit = { preHandler: projectGuard('finance', 'edit', 'contracts') };

  /* ── Estimate (Ֆ-2 … Ֆ-9, Ֆ-4) ── */

  app.get('/projects/:projectId/finance/estimate', view, async (req) => estimateView(ctxOf(req)));

  app.get('/projects/:projectId/finance/estimate/export.xlsx', view, async (req, reply) => {
    const ctx = ctxOf(req);
    const v = await estimateView(ctx);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Estimate');
    const cost = !!v.cost;
    ws.columns = [
      { header: 'Կոդ / Code', width: 10 },
      { header: 'Անվանում / Name', width: 44 },
      { header: 'Միավոր / Unit', width: 8 },
      { header: 'Քանակ / Qty', width: 11 },
      { header: 'Պայմ. գին / Unit price', width: 14 },
      { header: 'Պայմ. գումար / Contract', width: 16 },
      ...(cost ? [{ header: 'Աշխատուժ / Labour', width: 14 }, { header: 'Նյութ / Material', width: 14 }, { header: 'Մեքենաներ / Machinery', width: 14 }, { header: 'Ինքնարժեք / Cost', width: 16 }] : []),
    ];
    headerStyle(ws);
    for (const p of v.packages) {
      ws.addRow([p.code, p.name, '', '', '', p.contract, ...(cost ? [p.cost?.labor, p.cost?.material, p.cost?.machine, p.cost?.total] : [])]).font = { bold: true };
      for (const l of p.lines) ws.addRow([l.code, l.name, l.unit, l.qty, l.contractUnitPrice, l.contractAmount, ...(cost ? [l.cost?.labor, l.cost?.material, l.cost?.machine, l.cost?.total] : [])]);
    }
    if (v.contract) {
      ws.addRow([]);
      for (const [k, label] of [['direct', 'Ուղղակի / Direct'], ['overhead', 'Վերադիր ծախսեր / Overhead'], ['profit', 'Շահույթ / Profit'], ['contingency', 'Չնախատեսված / Contingency'], ['beforeVat', 'Առանց ԱԱՀ / Before VAT'], ['vat', 'ԱԱՀ / VAT'], ['total', 'Ընդամենը / Total']] as const) {
        ws.addRow(['', label, '', '', '', v.contract[k]]).font = { bold: k === 'total' };
      }
    }
    ws.getColumn(4).numFmt = '#,##0.####';
    for (const c of [5, 6, 7, 8, 9, 10]) ws.getColumn(c).numFmt = '#,##0.00';
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    reply.header('content-type', XLSX_MIME).header('content-disposition', attachmentHeader(`Estimate_${ctx.project.code}.xlsx`));
    return reply.send(buf);
  });

  /* ── Estimate versions & diff (Կ-9) ── */

  app.get('/projects/:projectId/finance/versions', view, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db
      .select({ v: estimateVersions, by: users.name })
      .from(estimateVersions)
      .leftJoin(users, eq(users.id, estimateVersions.createdBy))
      .where(eq(estimateVersions.projectId, ctx.project.id))
      .orderBy(desc(estimateVersions.no));
    return rows.map(({ v, by }) => ({ id: v.id, no: v.no, label: v.label, reason: v.reason, changeRequestId: v.changeRequestId, createdAt: v.createdAt, createdByName: by, totals: maskTotals(ctx, v.totals) }));
  });

  app.get('/projects/:projectId/finance/versions/diff', view, async (req) => {
    const ctx = ctxOf(req);
    const q = parse(z.object({ a: z.union([zId, z.literal('current')]), b: z.union([zId, z.literal('current')]).default('current') }), req.query);
    const load = async (id: string): Promise<{ label: string; lines: SnapshotLine[] }> => {
      if (id === 'current') return { label: 'current', lines: await currentSnapshot(ctx.project.id) };
      const [v] = await db.select().from(estimateVersions).where(and(eq(estimateVersions.id, id), eq(estimateVersions.projectId, ctx.project.id)));
      if (!v) throw notFound('version_not_found');
      return { label: v.label, lines: v.snapshot as unknown as SnapshotLine[] };
    };
    const A = await load(q.a);
    const B = await load(q.b);
    // Party filter (Կղ-7): contractor sees only the lines of its packages.
    const visiblePk = new Set((await db.select().from(workPackages).where(eq(workPackages.projectId, ctx.project.id))).filter((p) => !(ctx.side === 'contractor' && ctx.partyId && p.partyId && p.partyId !== ctx.partyId)).map((p) => p.code));
    const fa = A.lines.filter((l) => visiblePk.has(l.packageCode));
    const fb = B.lines.filter((l) => visiblePk.has(l.packageCode));
    const d = diffSnapshots(fa, fb);
    const ta = snapshotTotals(fa, ctx);
    const tb = snapshotTotals(fb, ctx);
    return {
      a: { label: A.label, totals: maskTotals(ctx, ta) },
      b: { label: B.label, totals: maskTotals(ctx, tb) },
      delta: maskTotals(ctx, { contractDirect: round2(tb.contractDirect - ta.contractDirect), contractTotal: round2(tb.contractTotal - ta.contractTotal), costTotal: round2(tb.costTotal - ta.costTotal), lines: tb.lines - ta.lines }),
      added: d.added.map((l) => maskSnapshot(ctx, l)),
      removed: d.removed.map((l) => maskSnapshot(ctx, l)),
      changed: d.changed.map((l) => maskSnapshot(ctx, l)),
    };
  });

  /* ── Contracts (Ֆ-11, Ֆ-13) ── */

  async function contractSummaries(ctx: ProjectCtx) {
    const cs = await projectContracts(ctx);
    if (!cs.length) return [];
    const conv = makeConverter(ctx.project.currency);
    const ids = cs.map((c) => c.id);
    const aa = await db.select().from(acts).where(and(inArray(acts.contractId, ids), eq(acts.status, 'approved')));
    const pp = await db.select().from(payments).where(inArray(payments.contractId, ids));
    const parties = await partiesOf(ctx.project.id);
    const out = [];
    for (const c of cs) {
      const ca = aa.filter((a) => a.contractId === c.id);
      const cp = pp.filter((p) => p.contractId === c.id);
      let paid = 0;
      let advancePaid = 0;
      for (const p of cp) {
        const v = await conv(p.amount, p.currency, p.fxRate, p.date);
        if (p.kind === 'advance') advancePaid += v;
        else paid += v;
      }
      const approvedTotal = round2(sum(ca.map((a) => Number(a.totals?.total ?? 0))));
      const approvedPayable = round2(sum(ca.map((a) => Number(a.totals?.payable ?? 0))));
      const valueBase = await conv(c.value, c.currency, c.fxRate, c.signedAt ?? ctx.project.plannedStart);
      out.push({
        ...c,
        level: c.projectId ? 'project' : 'program',
        viewDirection: directionFor(ctx, c),
        partyName: parties.find((p) => p.id === c.partyId)?.name ?? null,
        valueBase,
        approvedActs: ca.length,
        approvedTotal,
        approvedPayable,
        advanceRecovered: round2(sum(ca.map((a) => Number(a.totals?.advance ?? 0)))),
        retentionHeld: round2(sum(ca.map((a) => Number(a.totals?.retention ?? 0)))),
        advancePaid: round2(advancePaid),
        paid: round2(paid),
        outstanding: round2(approvedPayable - paid),
        progress: valueBase ? round2(approvedTotal / valueBase) : 0,
      });
    }
    return out;
  }

  app.get('/projects/:projectId/finance/contracts', contractsView, async (req) => {
    const ctx = ctxOf(req);
    const rows = await contractSummaries(ctx);
    if (!ctx.prices.contract) throw forbidden('prices_hidden');
    return rows;
  });

  async function checkContractBody(ctx: ProjectCtx, body: Partial<z.infer<typeof contractBody>>) {
    if (body.level === 'program') {
      if (!ctx.project.programId) throw badRequest('project_has_no_program');
      if (!ctx.has('programs')) throw new HttpError(402, 'plan_upgrade_required', 'programs');
    }
    if (body.partyId) {
      const [p] = await db.select().from(projectParties).where(and(eq(projectParties.id, body.partyId), eq(projectParties.projectId, ctx.project.id)));
      if (!p) throw badRequest('unknown_party');
    }
    if (body.packageIds?.length) {
      const pk = await db.select({ id: workPackages.id }).from(workPackages).where(and(eq(workPackages.projectId, ctx.project.id), inArray(workPackages.id, body.packageIds)));
      if (pk.length !== body.packageIds.length) throw badRequest('unknown_package');
    }
  }

  app.post('/projects/:projectId/finance/contracts', contractsEdit, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(contractBody, req.body);
    await checkContractBody(ctx, body);
    const { level, ...rest } = body;
    const fxRate = await rateOrLookup(body.currency, body.signedAt ?? ctx.project.plannedStart, body.fxRate);
    const [c] = await db
      .insert(contracts)
      .values({ ...rest, fxRate, orgId: ctx.user.orgId, projectId: level === 'program' ? null : ctx.project.id, programId: ctx.project.programId ?? null })
      .returning();
    await audit(ctx, 'contract', c.id, 'create', `${c.no} ${c.title}`);
    return c;
  });

  app.patch('/projects/:projectId/finance/contracts/:id', contractsEdit, async (req) => {
    const ctx = ctxOf(req);
    const cur = await contractFor(ctx, (req.params as { id: string }).id);
    if (cur.orgId !== ctx.user.orgId) throw forbidden('not_contract_owner');
    const body = parse(patchOf(contractBody), req.body);
    await checkContractBody(ctx, body);
    const { level, ...rest } = body;
    const set: Record<string, unknown> = { ...rest };
    if (level) set.projectId = level === 'program' ? null : ctx.project.id;
    if (body.currency || body.fxRate || body.signedAt) set.fxRate = await rateOrLookup(body.currency ?? cur.currency, body.signedAt ?? cur.signedAt ?? ctx.project.plannedStart, body.fxRate ?? (body.currency && body.currency !== cur.currency ? null : cur.fxRate));
    const [c] = await db.update(contracts).set(set).where(eq(contracts.id, cur.id)).returning();
    await audit(ctx, 'contract', c.id, 'update', c.no, body);
    return c;
  });

  app.delete('/projects/:projectId/finance/contracts/:id', contractsEdit, async (req) => {
    const ctx = ctxOf(req);
    const cur = await contractFor(ctx, (req.params as { id: string }).id);
    if (cur.orgId !== ctx.user.orgId) throw forbidden('not_contract_owner');
    const [a] = await db.select({ id: acts.id }).from(acts).where(eq(acts.contractId, cur.id)).limit(1);
    const [p] = await db.select({ id: payments.id }).from(payments).where(eq(payments.contractId, cur.id)).limit(1);
    if (a || p) throw conflict('contract_in_use');
    await db.delete(contracts).where(eq(contracts.id, cur.id));
    await audit(ctx, 'contract', cur.id, 'delete', cur.no);
    return { ok: true };
  });

  /* ── Payments (Ֆ-12, Ֆ-14, Ֆ-27) ── */

  app.get('/projects/:projectId/finance/payments', contractsView, async (req) => {
    const ctx = ctxOf(req);
    if (!ctx.prices.contract) throw forbidden('prices_hidden');
    const cs = await projectContracts(ctx);
    if (!cs.length) return [];
    const conv = makeConverter(ctx.project.currency);
    const rows = await db.select().from(payments).where(and(eq(payments.projectId, ctx.project.id), inArray(payments.contractId, cs.map((c) => c.id)))).orderBy(desc(payments.date));
    const actRows = rows.some((r) => r.actId) ? await db.select({ id: acts.id, no: acts.no, period: acts.period }).from(acts).where(inArray(acts.id, rows.map((r) => r.actId).filter(Boolean) as string[])) : [];
    const out = [];
    for (const p of rows) {
      const c = cs.find((x) => x.id === p.contractId)!;
      const a = actRows.find((x) => x.id === p.actId);
      out.push({ ...p, viewDirection: paymentDirectionFor(ctx, c, p.direction), contractNo: c.no, counterparty: c.counterparty, actNo: a?.no ?? null, actPeriod: a?.period ?? null, amountBase: await conv(p.amount, p.currency, p.fxRate, p.date) });
    }
    return out;
  });

  app.post('/projects/:projectId/finance/payments', contractsEdit, async (req) => {
    const ctx = ctxOf(req);
    assertApproval(ctx, 'payment');
    const body = parse(paymentBody, req.body);
    const c = await contractFor(ctx, body.contractId);
    // Ֆ-14: every transfer (except the advance) is linked to a specific approved act of the same contract.
    if (body.kind !== 'advance') {
      if (!body.actId) throw badRequest('act_required');
      const [a] = await db.select().from(acts).where(and(eq(acts.id, body.actId), eq(acts.contractId, c.id)));
      if (!a) throw badRequest('unknown_act');
      if (a.status !== 'approved') throw conflict('act_not_approved');
    }
    const fxRate = await rateOrLookup(body.currency, body.date, body.fxRate);
    const [p] = await db
      .insert(payments)
      .values({ ...body, actId: body.kind === 'advance' ? (body.actId ?? null) : body.actId!, fxRate, projectId: ctx.project.id, direction: c.direction === 'income' ? 'in' : 'out', createdBy: ctx.user.id })
      .returning();
    await audit(ctx, 'payment', p.id, 'create', `${c.no} ${p.amount} ${p.currency}`);
    return p;
  });

  app.delete('/projects/:projectId/finance/payments/:id', contractsEdit, async (req) => {
    const ctx = ctxOf(req);
    assertApproval(ctx, 'payment');
    const { id } = req.params as { id: string };
    const [p] = await db.select().from(payments).where(and(eq(payments.id, id), eq(payments.projectId, ctx.project.id)));
    if (!p) throw notFound();
    await contractFor(ctx, p.contractId);
    await db.delete(payments).where(eq(payments.id, id));
    await audit(ctx, 'payment', id, 'delete', `${p.amount} ${p.currency}`);
    return { ok: true };
  });

  /* ── Other cash entries (Ֆ-25): loans, sales, equity … — owner organization only ── */

  const ownerOnly = (ctx: ProjectCtx) => {
    if (!isOwnerOrg(ctx)) throw forbidden('owner_only');
  };
  app.get('/projects/:projectId/finance/cash-entries', view, async (req) => {
    const ctx = ctxOf(req);
    if (!isOwnerOrg(ctx)) return [];
    const conv = makeConverter(ctx.project.currency);
    const rows = await db.select().from(cashEntries).where(eq(cashEntries.projectId, ctx.project.id)).orderBy(asc(cashEntries.date));
    const out = [];
    for (const r of rows) out.push({ ...r, amountBase: await conv(r.amount, r.currency, r.fxRate, r.date) });
    return out;
  });
  app.post('/projects/:projectId/finance/cash-entries', edit, async (req) => {
    const ctx = ctxOf(req);
    ownerOnly(ctx);
    const body = parse(cashBody, req.body);
    const fxRate = await rateOrLookup(body.currency, body.date, body.fxRate);
    const [r] = await db.insert(cashEntries).values({ ...body, fxRate, projectId: ctx.project.id }).returning();
    await audit(ctx, 'cash_entry', r.id, 'create', `${r.source} ${r.amount} ${r.currency}`);
    return r;
  });
  app.patch('/projects/:projectId/finance/cash-entries/:id', edit, async (req) => {
    const ctx = ctxOf(req);
    ownerOnly(ctx);
    const { id } = req.params as { id: string };
    const body = parse(patchOf(cashBody), req.body);
    const [cur] = await db.select().from(cashEntries).where(and(eq(cashEntries.id, id), eq(cashEntries.projectId, ctx.project.id)));
    if (!cur) throw notFound();
    const set: Record<string, unknown> = { ...body };
    if (body.currency || body.date || body.fxRate) set.fxRate = await rateOrLookup(body.currency ?? cur.currency, body.date ?? cur.date, body.fxRate ?? (body.currency && body.currency !== cur.currency ? null : body.date ? null : cur.fxRate));
    const [r] = await db.update(cashEntries).set(set).where(eq(cashEntries.id, id)).returning();
    await audit(ctx, 'cash_entry', id, 'update', r.source, body);
    return r;
  });
  app.delete('/projects/:projectId/finance/cash-entries/:id', edit, async (req) => {
    const ctx = ctxOf(req);
    ownerOnly(ctx);
    const { id } = req.params as { id: string };
    await db.delete(cashEntries).where(and(eq(cashEntries.id, id), eq(cashEntries.projectId, ctx.project.id)));
    await audit(ctx, 'cash_entry', id, 'delete');
    return { ok: true };
  });

  /* ── Cash flow (Ֆ-19, Ֆ-24, Ֆ-25, Կղ-8) ── */

  app.get('/projects/:projectId/finance/cashflow', view, async (req) => {
    const ctx = ctxOf(req);
    if (!ctx.prices.contract) throw forbidden('prices_hidden');
    return { ...(await cashflowData(ctx)), ownerOrg: isOwnerOrg(ctx) };
  });

  /* ── Monthly acts ── */
  registerActRoutes(app);
}
