/**
 * Resources module (Ռ-1 … Ռ-8, Ֆ-20 … Ֆ-23, Ժ-4).
 *  - demand (all tiers): BOQ qty × norms spread over the schedule dates by month;
 *  - purchasing, warehouses, stock, issues, invoices (tier feature `procurement`).
 * Purchase/stock prices are cost prices: masked server-side when the viewer may not see cost (Ֆ-6, Կղ-2, Կղ-7).
 */
import type { FastifyInstance } from 'fastify';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CURRENCIES, PO_STATUS, round2, round4 } from '@exact/shared';
import { db } from '../db/client';
import { boqItems, invoices, materials, poLines, projectMembers, purchaseOrders, stockMoves, unitRateMaterials, users, warehouses, workPackages } from '../db/schema';
import { assertApproval, ctxOf, projectGuard, type ProjectCtx } from '../lib/access';
import { audit, notify } from '../lib/audit';
import { badRequest, conflict, forbidden, HttpError, notFound, parse, zDate, zId } from '../lib/http';
import { dataDateOf } from '../lib/projectData';
import { balanceOf, basePriceInProject, computeDemand, issuedByPackage, overPlanWarning, plannedMaterial, stockBalances, toProjectCurrency, writeOffByNorm } from '../lib/resourceCalc';
import { isOwnPackage, isPartyViewer, loadScheduleModel } from '../lib/scheduleCalc';

const P = '/projects/:projectId/resources';
const viewDemand = projectGuard('resources', 'view');
const viewProc = projectGuard('resources', 'view', 'procurement');
const editProc = projectGuard('resources', 'edit', 'procurement');

const costOk = (ctx: ProjectCtx) => ctx.prices.cost;
const maskNum = (ctx: ProjectCtx, v: number | null | undefined) => (costOk(ctx) ? (v ?? null) : null);

async function projectPackages(ctx: ProjectCtx) {
  return db.select().from(workPackages).where(eq(workPackages.projectId, ctx.project.id)).orderBy(asc(workPackages.sortOrder));
}
async function assertPackage(ctx: ProjectCtx, packageId: string) {
  const [p] = await db.select().from(workPackages).where(and(eq(workPackages.id, packageId), eq(workPackages.projectId, ctx.project.id)));
  if (!p) throw badRequest('package_not_found');
  if (!isOwnPackage(ctx, p)) throw forbidden('not_your_package');
  return p;
}
async function assertWarehouse(ctx: ProjectCtx, id: string) {
  const [w] = await db.select().from(warehouses).where(and(eq(warehouses.id, id), eq(warehouses.projectId, ctx.project.id)));
  if (!w) throw badRequest('warehouse_not_found');
  return w;
}
async function materialById(id: string) {
  const [m] = await db.select().from(materials).where(eq(materials.id, id));
  if (!m) throw badRequest('material_not_found');
  return m;
}

/** Materials offered in pickers: those referenced by the project's unit rates, POs and moves, plus the viewer's organization base. */
async function projectMaterials(ctx: ProjectCtx) {
  const rateIds = (await db.selectDistinct({ id: boqItems.rateId }).from(boqItems).where(eq(boqItems.projectId, ctx.project.id))).map((r) => r.id).filter(Boolean) as string[];
  const fromRates = rateIds.length ? (await db.selectDistinct({ id: unitRateMaterials.materialId }).from(unitRateMaterials).where(inArray(unitRateMaterials.rateId, rateIds))).map((r) => r.id) : [];
  const fromMoves = (await db.selectDistinct({ id: stockMoves.materialId }).from(stockMoves).where(eq(stockMoves.projectId, ctx.project.id))).map((r) => r.id);
  const fromPo = (
    await db.selectDistinct({ id: poLines.materialId }).from(poLines).innerJoin(purchaseOrders, eq(purchaseOrders.id, poLines.poId)).where(eq(purchaseOrders.projectId, ctx.project.id))
  ).map((r) => r.id);
  const ids = [...new Set([...fromRates, ...fromMoves, ...fromPo])];
  const referenced = ids.length ? await db.select().from(materials).where(inArray(materials.id, ids)) : [];
  const own = await db.select().from(materials).where(eq(materials.orgId, ctx.user.orgId));
  const byCode = new Map<string, typeof referenced[number]>();
  for (const m of referenced) byCode.set(m.code, m);
  for (const m of own) if (!byCode.has(m.code)) byCode.set(m.code, m);
  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
}

/** Ֆ-22 / Ֆ-20: unit price (in project currency) above the base material price → warning only, never a block (Ֆ-21). */
async function priceWarnings(ctx: ProjectCtx, lines: { materialId: string; unitPrice: number; poLineId?: string }[], currency: string, fxRate: number, date: string) {
  const out: { code: string; materialId: string; poLineId?: string; unitPrice: number | null; basePrice: number | null; pct: number }[] = [];
  for (const l of lines) {
    const mat = await materialById(l.materialId);
    const price = await toProjectCurrency(ctx.project, l.unitPrice, currency, fxRate, date);
    const base = await basePriceInProject(ctx.project, mat, date);
    if (base > 0 && price > base + 0.005) {
      out.push({ code: 'price_above_estimate', materialId: l.materialId, poLineId: l.poLineId, unitPrice: maskNum(ctx, price), basePrice: maskNum(ctx, base), pct: round2(((price - base) / base) * 100) });
    }
  }
  return out;
}

async function poDetail(ctx: ProjectCtx, id: string) {
  const [po] = await db.select().from(purchaseOrders).where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.projectId, ctx.project.id)));
  if (!po) throw notFound('order_not_found');
  const lines = await db
    .select({ line: poLines, mat: { code: materials.code, name: materials.name, unit: materials.unit, price: materials.price, currency: materials.currency } })
    .from(poLines)
    .innerJoin(materials, eq(materials.id, poLines.materialId))
    .where(eq(poLines.poId, id));
  return { po, lines };
}

function maskOrder(ctx: ProjectCtx, d: Awaited<ReturnType<typeof poDetail>>, warnings: unknown[] = []) {
  const total = round2(d.lines.reduce((a, l) => a + l.line.qty * l.line.unitPrice, 0));
  return {
    ...d.po,
    total: maskNum(ctx, total),
    lines: d.lines.map((l) => ({
      ...l.line,
      unitPrice: maskNum(ctx, l.line.unitPrice),
      amount: maskNum(ctx, round2(l.line.qty * l.line.unitPrice)),
      materialCode: l.mat.code,
      materialName: l.mat.name,
      unit: l.mat.unit,
      basePrice: maskNum(ctx, l.mat.price),
    })),
    warnings,
  };
}

/** Ֆ-23 three-way comparison: ordered vs received vs invoiced (cumulative over all invoices of the PO). */
async function threeWay(ctx: ProjectCtx, poId: string, invoiceLines: { poLineId: string; qty: number; unitPrice: number }[], date: string) {
  const d = await poDetail(ctx, poId);
  const warnings: { code: string; poLineId: string; materialName: string; ordered: number; received: number; invoiced: number; poPrice?: number | null; invoicePrice?: number | null; pct?: number }[] = [];
  const rows = d.lines.map((l) => {
    const inv = invoiceLines.find((x) => x.poLineId === l.line.id);
    const base = { poLineId: l.line.id, materialName: l.mat.name, ordered: l.line.qty, received: l.line.receivedQty, invoiced: l.line.invoicedQty };
    if (l.line.invoicedQty > l.line.receivedQty + 1e-6) warnings.push({ code: 'invoiced_above_received', ...base });
    if (l.line.invoicedQty > l.line.qty + 1e-6) warnings.push({ code: 'invoiced_above_ordered', ...base });
    if (inv && Math.abs(inv.unitPrice - l.line.unitPrice) > 0.005)
      warnings.push({ code: 'price_differs_from_po', ...base, poPrice: maskNum(ctx, l.line.unitPrice), invoicePrice: maskNum(ctx, inv.unitPrice), pct: round2(((inv.unitPrice - l.line.unitPrice) / l.line.unitPrice) * 100) });
    return { ...base, unit: l.mat.unit, thisInvoice: inv?.qty ?? 0, poPrice: maskNum(ctx, l.line.unitPrice), invoicePrice: maskNum(ctx, inv?.unitPrice ?? null), ok: l.line.invoicedQty <= l.line.receivedQty + 1e-6 && l.line.receivedQty <= l.line.qty + 1e-6 };
  });
  const priceWarn = await priceWarnings(
    ctx,
    invoiceLines.map((l) => ({ materialId: d.lines.find((x) => x.line.id === l.poLineId)?.line.materialId ?? '', unitPrice: l.unitPrice, poLineId: l.poLineId })).filter((x) => x.materialId),
    d.po.currency,
    d.po.fxRate,
    date,
  );
  return { rows, warnings: [...warnings, ...priceWarn] };
}

async function notifyApprovers(ctx: ProjectCtx, text: string, link: string) {
  const rows = await db
    .select({ userId: projectMembers.userId })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, ctx.project.id), sql`${projectMembers.approvals} @> '["stock_issue"]'::jsonb`));
  await notify(rows.map((r) => r.userId).filter((u) => u !== ctx.user.id), ctx.project.id, text, link);
}

export default async function resourceRoutes(app: FastifyInstance) {
  /** Lookups for forms: packages (active = own), BOQ lines, warehouses, materials. */
  app.get(`${P}/meta`, { preHandler: viewDemand }, async (req) => {
    const ctx = ctxOf(req);
    const pk = await projectPackages(ctx);
    const items = await db.select({ id: boqItems.id, code: boqItems.code, name: boqItems.name, unit: boqItems.unit, packageId: boqItems.packageId, rateId: boqItems.rateId }).from(boqItems).where(eq(boqItems.projectId, ctx.project.id)).orderBy(asc(boqItems.sortOrder));
    const wh = await db.select().from(warehouses).where(eq(warehouses.projectId, ctx.project.id));
    const mats = await projectMaterials(ctx);
    const suppliers = (await db.selectDistinct({ s: purchaseOrders.supplier }).from(purchaseOrders).where(eq(purchaseOrders.projectId, ctx.project.id))).map((r) => r.s);
    return {
      packages: pk.map((p) => ({ id: p.id, code: p.code, name: p.name, partyId: p.partyId, active: isOwnPackage(ctx, p) })),
      items,
      warehouses: wh,
      materials: mats.map((m) => ({ id: m.id, code: m.code, name: m.name, unit: m.unit, price: maskNum(ctx, m.price), currency: m.currency })),
      suppliers,
      currency: ctx.project.currency,
      dataDate: dataDateOf(ctx.project),
      canApproveIssue: ctx.canApprove('stock_issue'),
      multiWarehouse: ctx.has('multiWarehouse'),
      autoWriteOff: !!ctx.project.settings?.autoWriteOff,
    };
  });

  /** Ռ-1 / Ժ-4: monthly labour, machinery and material demand, recomputed from the current schedule. */
  app.get(`${P}/demand`, { preHandler: viewDemand }, async (req) => {
    const ctx = ctxOf(req);
    const q = parse(z.object({ packageId: zId.optional().or(z.literal('')) }), req.query);
    const d = await computeDemand(ctx.project, { packageFilter: (p) => isOwnPackage(ctx, p) && (!q.packageId || p.id === q.packageId) });
    if (costOk(ctx)) return { ...d, pricesHidden: false };
    return {
      ...d,
      pricesHidden: true,
      materialCostByMonth: {},
      materialCostTotal: null,
      materials: d.materials.map((m) => ({ ...m, price: null, cost: null, costByMonth: {} })),
      lines: d.lines.map((l) => ({ ...l, materials: l.materials.map((m) => ({ ...m, price: null, cost: null })) })),
    };
  });

  /** Ռ-6: cumulative issued vs planned (qty × norm) per material per package, with planned-to-date at the data date. */
  app.get(`${P}/demand/compare`, { preHandler: viewDemand }, async (req) => {
    const ctx = ctxOf(req);
    const dataDate = dataDateOf(ctx.project);
    const model = await loadScheduleModel(ctx.project.id);
    const planned = await plannedMaterial(ctx.project, dataDate, model);
    const issued = await issuedByPackage(ctx.project.id);
    const keys = new Set([...planned.keys(), ...issued.keys()]);
    const pk = new Map((await projectPackages(ctx)).map((p) => [p.id, p]));
    const matIds = [...new Set([...keys].map((k) => k.split('|')[1]))];
    const mats = new Map((matIds.length ? await db.select().from(materials).where(inArray(materials.id, matIds)) : []).map((m) => [m.id, m]));
    const rows = [...keys]
      .map((k) => {
        const [packageId, materialId] = k.split('|');
        const p = pk.get(packageId);
        const m = mats.get(materialId);
        if (!p || !m || !isOwnPackage(ctx, p)) return null;
        const pl = planned.get(k);
        const is = issued.get(k);
        const plan = round4(pl?.planned ?? 0);
        const iss = round4(is?.approved ?? 0);
        return {
          packageId, packageCode: p.code, packageName: p.name, materialId, materialCode: m.code, materialName: m.name, unit: m.unit,
          planned: plan, plannedToDate: round4(pl?.plannedToDate ?? 0), issued: iss, pending: round4(is?.pending ?? 0),
          issuedValue: maskNum(ctx, round2(is?.value ?? 0)),
          pctOfPlan: plan > 0 ? round4(iss / plan) : null,
          overPlan: iss > plan + 1e-6,
          aheadOfSchedule: iss > (pl?.plannedToDate ?? 0) * 1.05 + 1e-6,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => a.packageCode.localeCompare(b.packageCode) || a.materialCode.localeCompare(b.materialCode));
    return { dataDate, rows };
  });

  /* ── Warehouses (Ռ-3) ── */
  app.get(`${P}/warehouses`, { preHandler: viewProc }, async (req) => {
    const ctx = ctxOf(req);
    const wh = await db.select().from(warehouses).where(eq(warehouses.projectId, ctx.project.id));
    const bal = await stockBalances(ctx.project.id);
    return wh.map((w) => {
      const b = bal.filter((x) => x.warehouseId === w.id);
      return { ...w, materials: b.filter((x) => Math.abs(x.balance) > 1e-6).length, value: maskNum(ctx, round2(b.reduce((a, x) => a + x.value, 0))) };
    });
  });
  app.post(`${P}/warehouses`, { preHandler: editProc }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(z.object({ name: z.string().trim().min(1).max(200), location: z.string().trim().max(300).nullish() }), req.body);
    const [{ n }] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(warehouses).where(eq(warehouses.projectId, ctx.project.id));
    if (n >= 1 && !ctx.has('multiWarehouse')) throw new HttpError(402, 'plan_upgrade_required', 'multiWarehouse'); // Հ-3: one warehouse in tier 2
    const [w] = await db.insert(warehouses).values({ projectId: ctx.project.id, name: body.name, location: body.location ?? null }).returning();
    await audit(ctx, 'warehouse', w.id, 'create', w.name);
    return w;
  });
  app.patch(`${P}/warehouses/:id`, { preHandler: editProc }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ name: z.string().trim().min(1).max(200), location: z.string().trim().max(300).nullable() }).partial(), req.body);
    await assertWarehouse(ctx, id);
    const [w] = await db.update(warehouses).set(body).where(eq(warehouses.id, id)).returning();
    return w;
  });

  /** Stock balance per warehouse × material with average price and value. */
  app.get(`${P}/stock`, { preHandler: viewProc }, async (req) => {
    const ctx = ctxOf(req);
    const q = parse(z.object({ warehouseId: zId.optional().or(z.literal('')) }), req.query);
    const bal = await stockBalances(ctx.project.id, { warehouseId: q.warehouseId || undefined });
    const matIds = [...new Set(bal.map((b) => b.materialId))];
    const mats = new Map((matIds.length ? await db.select().from(materials).where(inArray(materials.id, matIds)) : []).map((m) => [m.id, m]));
    const rows = bal
      .map((b) => {
        const m = mats.get(b.materialId)!;
        return { ...b, materialCode: m.code, materialName: m.name, unit: m.unit, avgPrice: maskNum(ctx, b.avgPrice), value: maskNum(ctx, b.value), basePrice: maskNum(ctx, m.price) };
      })
      .sort((a, b) => a.materialCode.localeCompare(b.materialCode));
    return { rows, totalValue: maskNum(ctx, round2(bal.reduce((a, b) => a + b.value, 0))) };
  });

  /** Stock moves (receipts, issues, adjustments). */
  app.get(`${P}/moves`, { preHandler: viewProc }, async (req) => {
    const ctx = ctxOf(req);
    const q = parse(
      z.object({ type: z.enum(['in', 'out', 'adjust']).optional(), status: z.enum(['pending', 'approved', 'rejected']).optional(), packageId: zId.optional(), warehouseId: zId.optional(), limit: z.coerce.number().int().min(1).max(2000).default(500) }),
      req.query,
    );
    const conds = [eq(stockMoves.projectId, ctx.project.id)];
    if (q.type) conds.push(eq(stockMoves.type, q.type));
    if (q.status) conds.push(eq(stockMoves.status, q.status));
    if (q.packageId) conds.push(eq(stockMoves.packageId, q.packageId));
    if (q.warehouseId) conds.push(eq(stockMoves.warehouseId, q.warehouseId));
    const rows = await db
      .select({
        move: stockMoves,
        materialCode: materials.code,
        materialName: materials.name,
        unit: materials.unit,
        warehouseName: warehouses.name,
        packageCode: workPackages.code,
        packageName: workPackages.name,
        packagePartyId: workPackages.partyId,
        boqCode: boqItems.code,
        boqName: boqItems.name,
        createdByName: users.name,
      })
      .from(stockMoves)
      .innerJoin(materials, eq(materials.id, stockMoves.materialId))
      .innerJoin(warehouses, eq(warehouses.id, stockMoves.warehouseId))
      .leftJoin(workPackages, eq(workPackages.id, stockMoves.packageId))
      .leftJoin(boqItems, eq(boqItems.id, stockMoves.boqItemId))
      .leftJoin(users, eq(users.id, stockMoves.createdBy))
      .where(and(...conds))
      .orderBy(desc(stockMoves.date), desc(stockMoves.createdAt))
      .limit(q.limit);
    return rows
      .filter((r) => !isPartyViewer(ctx) || r.move.type !== 'out' || isOwnPackage(ctx, { partyId: r.packagePartyId ?? null }))
      .map(({ move, packagePartyId: _p, ...r }) => ({ ...move, ...r, unitPrice: maskNum(ctx, move.unitPrice), value: maskNum(ctx, round2(move.qty * move.unitPrice)) }));
  });

  /** Ռ-4 issue from stock: always booked to a work package; pending until approved by a `stock_issue` holder. */
  app.post(`${P}/issues`, { preHandler: editProc }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(
      z.object({ warehouseId: zId, materialId: zId, qty: z.number().positive(), packageId: zId, boqItemId: zId.nullish(), date: zDate, note: z.string().trim().max(1000).nullish() }),
      req.body,
    );
    await assertWarehouse(ctx, body.warehouseId);
    const pkg = await assertPackage(ctx, body.packageId);
    const mat = await materialById(body.materialId);
    if (body.boqItemId) {
      const [it] = await db.select().from(boqItems).where(and(eq(boqItems.id, body.boqItemId), eq(boqItems.projectId, ctx.project.id)));
      if (!it || it.packageId !== pkg.id) throw badRequest('boq_item_not_in_package');
    }
    const b = await balanceOf(ctx.project.id, body.warehouseId, body.materialId);
    if (body.qty > b.available + 1e-6) {
      // Stock can never go negative (Ռ-4)
      throw conflict('insufficient_stock', `Available ${b.available} ${mat.unit}, requested ${body.qty}`, { available: b.available, balance: b.balance, pending: b.pendingOut, requested: body.qty, unit: mat.unit, material: mat.name });
    }
    const warning = await overPlanWarning(ctx.project, dataDateOf(ctx.project), pkg.id, body.materialId, body.qty);
    const [mv] = await db
      .insert(stockMoves)
      .values({ projectId: ctx.project.id, warehouseId: body.warehouseId, materialId: body.materialId, type: 'out', qty: body.qty, unitPrice: b.avgPrice, date: body.date, packageId: pkg.id, boqItemId: body.boqItemId ?? null, status: 'pending', note: body.note ?? null, createdBy: ctx.user.id })
      .returning();
    await audit(ctx, 'stock_move', mv.id, 'issue', `${mat.name} ${body.qty} ${mat.unit} → ${pkg.code}`, warning);
    await notifyApprovers(ctx, `${ctx.project.code}: ${mat.name} ${body.qty} ${mat.unit} → ${pkg.code}`, `/p/${ctx.project.id}/resources/warehouse`);
    return { move: { ...mv, unitPrice: maskNum(ctx, mv.unitPrice) }, warnings: warning ? [warning] : [] };
  });

  /** Approval by a holder of `stock_issue`; re-checks the balance — approved issue = actual material cost of the package (Ռ-5). */
  app.post(`${P}/issues/:id/approve`, { preHandler: viewProc }, async (req) => {
    const ctx = ctxOf(req);
    assertApproval(ctx, 'stock_issue');
    const { id } = req.params as { id: string };
    const [mv] = await db.select().from(stockMoves).where(and(eq(stockMoves.id, id), eq(stockMoves.projectId, ctx.project.id), eq(stockMoves.type, 'out')));
    if (!mv) throw notFound();
    if (mv.status !== 'pending') throw conflict('not_pending');
    const b = await balanceOf(ctx.project.id, mv.warehouseId, mv.materialId);
    if (mv.qty > b.balance + 1e-6) throw conflict('insufficient_stock', `Balance ${b.balance}, issue ${mv.qty}`, { available: b.balance, balance: b.balance, requested: mv.qty });
    const [u] = await db.update(stockMoves).set({ status: 'approved', approvedBy: ctx.user.id, unitPrice: b.avgPrice || mv.unitPrice }).where(eq(stockMoves.id, id)).returning();
    await audit(ctx, 'stock_move', id, 'approve', `${mv.qty}`);
    await notify([mv.createdBy], ctx.project.id, `${ctx.project.code}: issue approved`, `/p/${ctx.project.id}/resources/warehouse`);
    return { ...u, unitPrice: maskNum(ctx, u.unitPrice) };
  });
  app.post(`${P}/issues/:id/reject`, { preHandler: viewProc }, async (req) => {
    const ctx = ctxOf(req);
    assertApproval(ctx, 'stock_issue');
    const { id } = req.params as { id: string };
    const body = parse(z.object({ comment: z.string().trim().max(1000).nullish() }), req.body ?? {});
    const [mv] = await db.select().from(stockMoves).where(and(eq(stockMoves.id, id), eq(stockMoves.projectId, ctx.project.id), eq(stockMoves.type, 'out')));
    if (!mv) throw notFound();
    if (mv.status !== 'pending') throw conflict('not_pending');
    await db.update(stockMoves).set({ status: 'rejected', note: [mv.note, body.comment].filter(Boolean).join(' · ') || null }).where(eq(stockMoves.id, id));
    await audit(ctx, 'stock_move', id, 'reject', body.comment ?? '');
    await notify([mv.createdBy], ctx.project.id, `${ctx.project.code}: issue rejected`, `/p/${ctx.project.id}/resources/warehouse`);
    return { ok: true };
  });

  /** Ռ-8 manual "write off by norm" for a BOQ line (the same routine runs automatically on actual finish when autoWriteOff is on). */
  app.post(`${P}/write-off`, { preHandler: editProc }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(z.object({ boqItemId: zId, date: zDate, warehouseId: zId.nullish() }), req.body);
    const [it] = await db.select().from(boqItems).where(and(eq(boqItems.id, body.boqItemId), eq(boqItems.projectId, ctx.project.id)));
    if (!it) throw notFound('boq_item_not_found');
    await assertPackage(ctx, it.packageId);
    if (!it.rateId) throw badRequest('no_unit_rate');
    if (body.warehouseId) await assertWarehouse(ctx, body.warehouseId);
    const r = await writeOffByNorm(ctx, { boqItemId: it.id, date: body.date, auto: false, warehouseId: body.warehouseId });
    await audit(ctx, 'stock_move', null, 'write_off', `${it.code}: ${r.moves.length}`);
    return { created: r.moves.length, status: ctx.canApprove('stock_issue') ? 'approved' : 'pending', shortfalls: r.shortfalls };
  });

  /* ── Purchasing (Ռ-2, Ֆ-22, Ֆ-27) ── */
  const poLineBody = z.object({ materialId: zId, packageId: zId.nullish(), qty: z.number().positive(), unitPrice: z.number().min(0) });
  const poBody = z.object({
    supplier: z.string().trim().min(1).max(300),
    orderDate: zDate,
    expectedDate: zDate.nullish(),
    warehouseId: zId.nullish(),
    currency: z.enum(CURRENCIES).default('AMD'),
    fxRate: z.number().positive().default(1),
    status: z.enum(PO_STATUS).default('ordered'),
    note: z.string().trim().max(2000).nullish(),
    lines: z.array(poLineBody).min(1).max(200),
  });

  app.get(`${P}/orders`, { preHandler: viewProc }, async (req) => {
    const ctx = ctxOf(req);
    const pos = await db.select().from(purchaseOrders).where(eq(purchaseOrders.projectId, ctx.project.id)).orderBy(desc(purchaseOrders.orderDate));
    const lines = pos.length ? await db.select().from(poLines).where(inArray(poLines.poId, pos.map((p) => p.id))) : [];
    const invs = pos.length ? await db.select().from(invoices).where(inArray(invoices.poId, pos.map((p) => p.id))) : [];
    return pos.map((p) => {
      const ls = lines.filter((l) => l.poId === p.id);
      const ordered = ls.reduce((a, l) => a + l.qty, 0);
      const received = ls.reduce((a, l) => a + l.receivedQty, 0);
      const total = round2(ls.reduce((a, l) => a + l.qty * l.unitPrice, 0));
      return {
        ...p,
        lineCount: ls.length,
        total: maskNum(ctx, total),
        totalBase: maskNum(ctx, round2(total * (p.currency === ctx.project.currency ? 1 : p.fxRate))),
        receivedPct: ordered > 0 ? round4(received / ordered) : 0,
        invoiceCount: invs.filter((i) => i.poId === p.id).length,
        mismatch: ls.some((l) => l.invoicedQty > l.receivedQty + 1e-6),
      };
    });
  });

  app.get(`${P}/orders/:id`, { preHandler: viewProc }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const d = await poDetail(ctx, id);
    const warnings = await priceWarnings(ctx, d.lines.map((l) => ({ materialId: l.line.materialId, unitPrice: l.line.unitPrice, poLineId: l.line.id })), d.po.currency, d.po.fxRate, d.po.orderDate);
    const moves = await db
      .select({ move: stockMoves, warehouseName: warehouses.name })
      .from(stockMoves)
      .innerJoin(warehouses, eq(warehouses.id, stockMoves.warehouseId))
      .where(and(eq(stockMoves.projectId, ctx.project.id), eq(stockMoves.type, 'in'), d.lines.length ? inArray(stockMoves.poLineId, d.lines.map((l) => l.line.id)) : sql`false`))
      .orderBy(asc(stockMoves.date));
    const invs = await db.select().from(invoices).where(eq(invoices.poId, id)).orderBy(asc(invoices.date));
    return {
      ...maskOrder(ctx, d, warnings),
      receipts: moves.map((m) => ({ id: m.move.id, date: m.move.date, poLineId: m.move.poLineId, qty: m.move.qty, warehouseName: m.warehouseName, unitPrice: maskNum(ctx, m.move.unitPrice) })),
      invoices: invs.map((i) => ({ id: i.id, no: i.no, date: i.date, status: i.status, paidAt: i.paidAt, amount: maskNum(ctx, i.amount) })),
    };
  });

  /** Ֆ-22: live price check while the order is being negotiated (warning only). */
  app.post(`${P}/orders/price-check`, { preHandler: viewProc }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(z.object({ currency: z.enum(CURRENCIES).default('AMD'), fxRate: z.number().positive().default(1), date: zDate, lines: z.array(z.object({ materialId: zId, unitPrice: z.number().min(0) })).max(200) }), req.body);
    return { warnings: await priceWarnings(ctx, body.lines, body.currency, body.fxRate, body.date) };
  });

  app.post(`${P}/orders`, { preHandler: editProc }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(poBody, req.body);
    if (body.warehouseId) await assertWarehouse(ctx, body.warehouseId);
    for (const l of body.lines) {
      await materialById(l.materialId);
      if (l.packageId) await assertPackage(ctx, l.packageId);
    }
    const fxRate = body.currency === 'AMD' ? 1 : body.fxRate;
    const [{ n }] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(purchaseOrders).where(eq(purchaseOrders.projectId, ctx.project.id));
    const no = `PO-${body.orderDate.slice(0, 4)}-${String(n + 1).padStart(3, '0')}`;
    const { lines, ...head } = body;
    const [po] = await db.insert(purchaseOrders).values({ ...head, fxRate, no, projectId: ctx.project.id, createdBy: ctx.user.id }).returning();
    await db.insert(poLines).values(lines.map((l) => ({ ...l, poId: po.id, packageId: l.packageId ?? null })));
    const warnings = await priceWarnings(ctx, lines, body.currency, fxRate, body.orderDate);
    await audit(ctx, 'purchase_order', po.id, 'create', `${no} ${body.supplier}`, { warnings });
    return maskOrder(ctx, await poDetail(ctx, po.id), warnings);
  });

  app.patch(`${P}/orders/:id`, { preHandler: editProc }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(poBody.omit({ lines: true }).partial(), req.body);
    const d = await poDetail(ctx, id);
    if (body.warehouseId) await assertWarehouse(ctx, body.warehouseId);
    if ((body.currency || body.fxRate) && d.lines.some((l) => l.line.receivedQty > 0)) throw conflict('order_already_received');
    const [po] = await db.update(purchaseOrders).set(body).where(eq(purchaseOrders.id, id)).returning();
    await audit(ctx, 'purchase_order', id, 'update', po.no, body);
    return maskOrder(ctx, await poDetail(ctx, id));
  });

  /** Receive goods into a warehouse → stock move `in` with the unit price converted into the project currency (Ֆ-27). */
  app.post(`${P}/orders/:id/receive`, { preHandler: editProc }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ warehouseId: zId.nullish(), date: zDate, lines: z.array(z.object({ poLineId: zId, qty: z.number().positive() })).min(1) }), req.body);
    const d = await poDetail(ctx, id);
    if (d.po.status === 'cancelled') throw conflict('order_cancelled');
    const whId = body.warehouseId ?? d.po.warehouseId;
    if (!whId) throw badRequest('warehouse_required');
    await assertWarehouse(ctx, whId);
    const warnings: { code: string; poLineId: string; ordered: number; received: number }[] = [];
    for (const r of body.lines) {
      const l = d.lines.find((x) => x.line.id === r.poLineId);
      if (!l) throw badRequest('po_line_not_found');
      const unitPrice = await toProjectCurrency(ctx.project, l.line.unitPrice, d.po.currency, d.po.fxRate, body.date);
      await db.insert(stockMoves).values({ projectId: ctx.project.id, warehouseId: whId, materialId: l.line.materialId, type: 'in', qty: r.qty, unitPrice, date: body.date, poLineId: l.line.id, packageId: l.line.packageId, status: 'approved', note: d.po.no, createdBy: ctx.user.id, approvedBy: ctx.user.id });
      const received = round4(l.line.receivedQty + r.qty);
      await db.update(poLines).set({ receivedQty: received }).where(eq(poLines.id, l.line.id));
      l.line.receivedQty = received;
      if (received > l.line.qty + 1e-6) warnings.push({ code: 'received_above_ordered', poLineId: l.line.id, ordered: l.line.qty, received });
    }
    const all = d.lines.every((l) => l.line.receivedQty >= l.line.qty - 1e-6);
    const any = d.lines.some((l) => l.line.receivedQty > 0);
    const status = all ? 'received' : any ? 'partially_received' : d.po.status;
    await db.update(purchaseOrders).set({ status }).where(eq(purchaseOrders.id, id));
    await audit(ctx, 'purchase_order', id, 'receive', `${d.po.no}: ${body.lines.length}`);
    return { status, warnings };
  });

  /* ── Supplier invoices (Ֆ-20 … Ֆ-23) ── */
  app.get(`${P}/invoices`, { preHandler: viewProc }, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db
      .select({ inv: invoices, poNo: purchaseOrders.no })
      .from(invoices)
      .leftJoin(purchaseOrders, eq(purchaseOrders.id, invoices.poId))
      .where(eq(invoices.projectId, ctx.project.id))
      .orderBy(desc(invoices.date));
    const out = [];
    for (const r of rows) {
      const tw = r.inv.poId ? await threeWay(ctx, r.inv.poId, r.inv.lines, r.inv.date) : { rows: [], warnings: [] };
      out.push({ ...r.inv, poNo: r.poNo, amount: maskNum(ctx, r.inv.amount), lines: r.inv.lines.map((l) => ({ ...l, unitPrice: maskNum(ctx, l.unitPrice) })), warningCount: tw.warnings.length, warningCodes: [...new Set(tw.warnings.map((w) => w.code))] });
    }
    return out;
  });

  app.get(`${P}/invoices/:id`, { preHandler: viewProc }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const [inv] = await db.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.projectId, ctx.project.id)));
    if (!inv) throw notFound();
    const tw = inv.poId ? await threeWay(ctx, inv.poId, inv.lines, inv.date) : { rows: [], warnings: [] };
    return { ...inv, amount: maskNum(ctx, inv.amount), lines: inv.lines.map((l) => ({ ...l, unitPrice: maskNum(ctx, l.unitPrice) })), comparison: tw.rows, warnings: tw.warnings };
  });

  app.post(`${P}/invoices`, { preHandler: editProc }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(
      z.object({ poId: zId, no: z.string().trim().min(1).max(100), date: zDate, lines: z.array(z.object({ poLineId: zId, qty: z.number().positive(), unitPrice: z.number().min(0) })).min(1) }),
      req.body,
    );
    const d = await poDetail(ctx, body.poId);
    for (const l of body.lines) if (!d.lines.some((x) => x.line.id === l.poLineId)) throw badRequest('po_line_not_found');
    const amount = round2(body.lines.reduce((a, l) => a + l.qty * l.unitPrice, 0));
    const [inv] = await db.insert(invoices).values({ projectId: ctx.project.id, poId: d.po.id, no: body.no, supplier: d.po.supplier, date: body.date, currency: d.po.currency, fxRate: d.po.fxRate, lines: body.lines, amount, status: 'pending' }).returning();
    for (const l of body.lines) {
      const pl = d.lines.find((x) => x.line.id === l.poLineId)!;
      await db.update(poLines).set({ invoicedQty: round4(pl.line.invoicedQty + l.qty) }).where(eq(poLines.id, l.poLineId));
      pl.line.invoicedQty = round4(pl.line.invoicedQty + l.qty);
    }
    const tw = await threeWay(ctx, d.po.id, body.lines, body.date);
    await audit(ctx, 'invoice', inv.id, 'create', `${inv.no} ${inv.supplier}`, { warnings: tw.warnings.map((w) => w.code) });
    return { ...inv, amount: maskNum(ctx, inv.amount), lines: inv.lines.map((l) => ({ ...l, unitPrice: maskNum(ctx, l.unitPrice) })), comparison: tw.rows, warnings: tw.warnings };
  });

  /** Mark paid. The three-way and price-above-estimate warnings are shown but never block the payment (Ֆ-20, Ֆ-21). */
  app.post(`${P}/invoices/:id/pay`, { preHandler: editProc }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ paidAt: zDate }), req.body);
    const [inv] = await db.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.projectId, ctx.project.id)));
    if (!inv) throw notFound();
    if (inv.status === 'paid') throw conflict('already_paid');
    const tw = inv.poId ? await threeWay(ctx, inv.poId, inv.lines, body.paidAt) : { rows: [], warnings: [] };
    await db.update(invoices).set({ status: 'paid', paidAt: body.paidAt }).where(eq(invoices.id, id));
    await audit(ctx, 'invoice', id, 'pay', `${inv.no}`, { warnings: tw.warnings.map((w) => w.code) });
    return { ok: true, warnings: tw.warnings };
  });

}
