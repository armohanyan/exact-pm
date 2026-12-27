/**
 * Scope / BOQ (Ծ-1 … Ծ-9) — the entry point of the project. Every other module takes its lines from here.
 * Endpoints under /api/projects/:projectId/scope/…
 */
import type { FastifyInstance } from 'fastify';
import ExcelJS from 'exceljs';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { evalQtyFormula, round2, UNITS } from '@exact/shared';
import { db } from '../db/client';
import { boqItems, scheduleSegments, workPackages } from '../db/schema';
import { assertApproval, ctxOf, projectGuard, type ProjectCtx } from '../lib/access';
import { audit } from '../lib/audit';
import { badRequest, conflict, notFound, parse, zId } from '../lib/http';
import { attachmentHeader, frozenPrices, mask, patchOf, materialFactorOf, packageVisible, rateById, ratesForProject, XLSX_MIME } from '../lib/financeLib';
import { boqView, commitImport, createEstimateVersion, headerStyle, importTemplate, parseImportFile, validateImport, type ImportRow } from '../lib/scopeLib';

const optNum = z.number().min(0).nullish();
const itemBody = z.object({
  packageId: zId,
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(500),
  unit: z.enum(UNITS),
  qty: z.number().min(0).default(0),
  qtyFormula: z.string().trim().max(200).nullish(),
  floor: z.string().trim().max(60).nullish(),
  location: z.string().trim().max(200).nullish(),
  rateId: zId.nullish(),
  contractUnitPrice: optNum,
  costLabor: optNum,
  costMaterial: optNum,
  costMachine: optNum,
  note: z.string().trim().max(2000).nullish(),
  sortOrder: z.number().int().optional(),
});

async function loadItem(ctx: ProjectCtx, id: string) {
  const [row] = await db
    .select({ item: boqItems, pkg: workPackages })
    .from(boqItems)
    .innerJoin(workPackages, eq(workPackages.id, boqItems.packageId))
    .where(and(eq(boqItems.id, id), eq(boqItems.projectId, ctx.project.id)));
  if (!row || !packageVisible(ctx, row.pkg)) throw notFound('boq_item_not_found');
  return row.item;
}

async function loadPackage(ctx: ProjectCtx, id: string) {
  const [p] = await db.select().from(workPackages).where(and(eq(workPackages.id, id), eq(workPackages.projectId, ctx.project.id)));
  if (!p || !packageVisible(ctx, p)) throw badRequest('unknown_package');
  return p;
}

/** Ծ-7: when a formula is given the quantity is computed from it. */
function resolveQty(qty: number | undefined, formula: string | null | undefined) {
  if (formula) {
    const v = evalQtyFormula(formula);
    if (v == null) throw badRequest('bad_formula', formula);
    return v;
  }
  return qty ?? 0;
}

/** Prices on a line: from the selected unit rate (frozen, Ֆ-5) or typed by someone allowed to see them. */
async function pricesFor(ctx: ProjectCtx, body: Partial<z.infer<typeof itemBody>>) {
  if (body.rateId) {
    const r = await rateById(body.rateId);
    if (!r || (r.orgId !== ctx.user.orgId && r.orgId !== ctx.project.orgId)) throw badRequest('unknown_rate');
    if (r.projectId && r.projectId !== ctx.project.id) throw badRequest('unknown_rate');
    return { rateId: r.id, ...frozenPrices(r, materialFactorOf(ctx)) };
  }
  const out: Record<string, number | null | undefined> = {};
  if (ctx.prices.contract && body.contractUnitPrice !== undefined) out.contractUnitPrice = body.contractUnitPrice;
  if (ctx.prices.cost) for (const k of ['costLabor', 'costMaterial', 'costMachine'] as const) if (body[k] !== undefined) out[k] = body[k];
  return out;
}

export default async function scopeRoutes(app: FastifyInstance) {
  const view = { preHandler: projectGuard('scope', 'view') };
  const edit = { preHandler: projectGuard('scope', 'edit') };

  /** BOQ grid: buildings › packages › lines, masked by price visibility (Շ-9, Ֆ-6) and party (Կղ-7). */
  app.get('/projects/:projectId/scope', view, async (req) => boqView(ctxOf(req)));

  /** Unit rates that can be selected on a line (own org base + project overrides, Մ-7). */
  app.get('/projects/:projectId/scope/rates', view, async (req) => {
    const ctx = ctxOf(req);
    const rates = await ratesForProject(ctx);
    const f = materialFactorOf(ctx);
    return rates.map((r) => {
      const p = frozenPrices(r, f);
      return mask(ctx, { id: r.id, code: r.code, name: r.name, unit: r.unit, projectId: r.projectId, incomplete: r.incomplete, contractPrice: p.contractUnitPrice, costLabor: p.costLabor, costMaterial: p.costMaterial, costMachine: p.costMachine }, ['contractPrice'], ['costLabor', 'costMaterial', 'costMachine']);
    });
  });

  app.post('/projects/:projectId/scope/items', edit, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(itemBody, req.body);
    await loadPackage(ctx, body.packageId);
    const qty = resolveQty(body.qty, body.qtyFormula);
    const prices = await pricesFor(ctx, body);
    let sortOrder = body.sortOrder;
    if (sortOrder == null) {
      const [last] = await db.select({ s: boqItems.sortOrder }).from(boqItems).where(eq(boqItems.projectId, ctx.project.id)).orderBy(desc(boqItems.sortOrder)).limit(1);
      sortOrder = (last?.s ?? 0) + 1;
    }
    const [item] = await db
      .insert(boqItems)
      .values({
        projectId: ctx.project.id,
        packageId: body.packageId,
        code: body.code,
        name: body.name,
        unit: body.unit,
        qty,
        qtyFormula: body.qtyFormula || null,
        floor: body.floor ?? null,
        location: body.location ?? null,
        note: body.note ?? null,
        status: 'draft',
        sortOrder,
        ...prices,
      })
      .returning();
    // Ժ-1: every BOQ line gets one schedule segment (dates entered later in the schedule).
    await db.insert(scheduleSegments).values({ projectId: ctx.project.id, boqItemId: item.id, qty: item.qty, sortOrder: sortOrder * 10 });
    await audit(ctx, 'boq_item', item.id, 'create', `${item.code} ${item.name}`);
    return item;
  });

  app.patch('/projects/:projectId/scope/items/:id', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const cur = await loadItem(ctx, id);
    const body = parse(patchOf(itemBody), req.body);
    const set: Record<string, unknown> = {};
    for (const k of ['code', 'name', 'unit', 'floor', 'location', 'note', 'sortOrder'] as const) if (body[k] !== undefined) set[k] = body[k];
    if (body.packageId && body.packageId !== cur.packageId) {
      await loadPackage(ctx, body.packageId);
      set.packageId = body.packageId;
    }
    const qtyTouched = body.qty !== undefined || body.qtyFormula !== undefined;
    if (qtyTouched) {
      const formula = body.qtyFormula !== undefined ? body.qtyFormula || null : cur.qtyFormula;
      const qty = body.qtyFormula !== undefined && body.qtyFormula ? resolveQty(undefined, body.qtyFormula) : (body.qty ?? cur.qty);
      if (Math.abs(qty - cur.qty) > 1e-9 || (formula ?? null) !== (cur.qtyFormula ?? null)) {
        // Ծ-5: an approved quantity changes only through an approved change request.
        if (cur.status === 'approved' && Math.abs(qty - cur.qty) > 1e-9) throw conflict('approved_requires_change_request');
        set.qty = qty;
        set.qtyFormula = formula;
      }
    }
    const priceTouched = body.rateId !== undefined || ['contractUnitPrice', 'costLabor', 'costMaterial', 'costMachine'].some((k) => (body as Record<string, unknown>)[k] !== undefined);
    if (priceTouched) {
      const prices = body.rateId === null ? { ...(await pricesFor(ctx, { ...body, rateId: undefined })), rateId: null } : await pricesFor(ctx, body);
      const changed = Object.entries(prices).some(([k, v]) => (cur as Record<string, unknown>)[k] !== v);
      // Ֆ-5: the approved estimate is frozen.
      if (changed && cur.status === 'approved') throw conflict('approved_requires_change_request');
      Object.assign(set, prices);
    }
    if (Object.keys(set).length === 0) return cur;
    set.updatedAt = new Date().toISOString();
    const [item] = await db.update(boqItems).set(set).where(eq(boqItems.id, id)).returning();
    if (set.qty !== undefined) {
      const segs = await db.select().from(scheduleSegments).where(eq(scheduleSegments.boqItemId, id));
      if (segs.length === 1) await db.update(scheduleSegments).set({ qty: item.qty }).where(eq(scheduleSegments.id, segs[0].id));
    }
    await audit(ctx, 'boq_item', id, 'update', `${item.code}`, set);
    return item;
  });

  app.delete('/projects/:projectId/scope/items/:id', edit, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const cur = await loadItem(ctx, id);
    if (cur.status !== 'draft') throw conflict('approved_requires_change_request');
    try {
      await db.delete(scheduleSegments).where(eq(scheduleSegments.boqItemId, id));
      await db.delete(boqItems).where(eq(boqItems.id, id));
    } catch {
      throw conflict('boq_item_in_use');
    }
    await audit(ctx, 'boq_item', id, 'delete', `${cur.code} ${cur.name}`);
    return { ok: true };
  });

  /** Կ-9 + Ծ-5: approve the estimate — all draft lines become approved and a version snapshot is saved. */
  app.post('/projects/:projectId/scope/approve', view, async (req) => {
    const ctx = ctxOf(req);
    assertApproval(ctx, 'estimate');
    const body = parse(z.object({ label: z.string().trim().max(200).nullish(), reason: z.string().trim().max(2000).nullish() }), req.body ?? {});
    const drafts = await db.select().from(boqItems).where(and(eq(boqItems.projectId, ctx.project.id), eq(boqItems.status, 'draft')));
    for (const d of drafts) await db.update(boqItems).set({ status: 'approved', approvedQty: d.qty, updatedAt: new Date().toISOString() }).where(eq(boqItems.id, d.id));
    const v = await createEstimateVersion(ctx, body.label, body.reason);
    await audit(ctx, 'estimate', v.id, 'approve', `v${v.no}: ${drafts.length} lines approved`);
    return { approved: drafts.length, version: { id: v.id, no: v.no } };
  });

  /** Ֆ-5: base price changes never touch approved lines; draft lines can be repriced from their rates on demand. */
  app.post('/projects/:projectId/scope/reprice', edit, async (req) => {
    const ctx = ctxOf(req);
    const drafts = await db.select().from(boqItems).where(and(eq(boqItems.projectId, ctx.project.id), eq(boqItems.status, 'draft')));
    let n = 0;
    for (const d of drafts) {
      if (!d.rateId) continue;
      const r = await rateById(d.rateId);
      if (!r) continue;
      const p = frozenPrices(r, materialFactorOf(ctx));
      await db.update(boqItems).set({ ...p, updatedAt: new Date().toISOString() }).where(eq(boqItems.id, d.id));
      n++;
    }
    await audit(ctx, 'boq', null, 'reprice', `${n} draft lines`);
    return { repriced: n };
  });

  /* ── Excel (Ծ-4, Ֆ-16 … Ֆ-18) ── */

  app.get('/projects/:projectId/scope/import/template.xlsx', view, async (req, reply) => {
    const lang = (req.query as { lang?: string }).lang ?? 'hy';
    const buf = await importTemplate(lang);
    reply.header('content-type', XLSX_MIME).header('content-disposition', attachmentHeader('BOQ_import_template.xlsx'));
    return reply.send(buf);
  });

  app.post('/projects/:projectId/scope/import/preview', edit, async (req) => {
    const ctx = ctxOf(req);
    const file = await req.file();
    if (!file) throw badRequest('no_file');
    const buf = await file.toBuffer();
    const parsed = await parseImportFile(buf);
    const v = await validateImport(ctx, parsed.rows, parsed.errors);
    return { fileName: file.filename, ...v };
  });

  const importRow = z.object({
    row: z.number().int(),
    packageCode: z.string(),
    packageName: z.string().nullable(),
    code: z.string(),
    name: z.string(),
    unit: z.string(),
    qty: z.number(),
    qtyFormula: z.string().nullable(),
    floor: z.string().nullable(),
    location: z.string().nullable(),
    rateCode: z.string(),
    laborCost: z.number().nullable(),
    materialCost: z.number().nullable(),
    machineCost: z.number().nullable(),
    contractPrice: z.number().nullable(),
    laborHours: z.number().nullable(),
    machineHours: z.number().nullable(),
    note: z.string().nullable(),
    materials: z.array(z.object({ code: z.string(), name: z.string().nullable(), unit: z.string().nullable(), price: z.number().nullable(), norm: z.number() })),
  });
  app.post('/projects/:projectId/scope/import/commit', edit, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(z.object({ fileName: z.string().max(300).default('Excel'), rows: z.array(importRow).max(5000), decisions: z.record(z.string(), z.enum(['keep', 'replace'])).default({}) }), req.body);
    const stats = await commitImport(ctx, body.rows as ImportRow[], body.decisions, body.fileName);
    await audit(ctx, 'boq', null, 'import', `${body.fileName}: ${stats.lines} lines`, stats);
    return stats;
  });

  app.get('/projects/:projectId/scope/export.xlsx', view, async (req, reply) => {
    const ctx = ctxOf(req);
    const v = await boqView(ctx);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('BOQ');
    const cols: { header: string; key: string; width: number; money?: boolean; cost?: boolean }[] = [
      { header: 'Փաթեթ / Package', key: 'pkg', width: 12 },
      { header: 'Կոդ / Code', key: 'code', width: 10 },
      { header: 'Անվանում / Name', key: 'name', width: 42 },
      { header: 'Միավոր / Unit', key: 'unit', width: 8 },
      { header: 'Քանակ / Qty', key: 'qty', width: 11 },
      { header: 'Հաշվարկ / Formula', key: 'qtyFormula', width: 14 },
      { header: 'Հարկ / Floor', key: 'floor', width: 8 },
      { header: 'Տեղադիրք / Location', key: 'location', width: 14 },
      { header: 'Միավոր արժեք / Rate', key: 'rateCode', width: 10 },
      ...(ctx.prices.contract
        ? [
            { header: 'Պայմ. գին / Unit price', key: 'contractUnitPrice', width: 13, money: true },
            { header: 'Պայմ. գումար / Amount', key: 'contractAmount', width: 15, money: true },
          ]
        : []),
      ...(ctx.prices.cost
        ? [
            { header: 'Աշխատուժ / Labour', key: 'costLabor', width: 12, money: true, cost: true },
            { header: 'Նյութ / Material', key: 'costMaterial', width: 12, money: true, cost: true },
            { header: 'Մեքենաներ / Machinery', key: 'costMachine', width: 12, money: true, cost: true },
            { header: 'Ինքնարժեք / Cost amount', key: 'costAmount', width: 15, money: true, cost: true },
          ]
        : []),
      { header: 'Կարգավիճակ / Status', key: 'status', width: 10 },
      { header: 'Նշում / Note', key: 'note', width: 24 },
    ];
    ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width, style: c.money ? { numFmt: '#,##0.00' } : undefined }));
    headerStyle(ws);
    for (const p of v.packages) {
      const lines = v.items.filter((i) => i.packageId === p.id);
      const g = ws.addRow({ pkg: p.code, name: p.name, contractAmount: ctx.prices.contract ? round2(lines.reduce((a, i) => a + (i.contractAmount ?? 0), 0)) : undefined });
      g.font = { bold: true };
      for (const i of lines) ws.addRow({ ...i, pkg: p.code, unit: i.unit });
    }
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    reply.header('content-type', XLSX_MIME).header('content-disposition', attachmentHeader(`BOQ_${ctx.project.code}.xlsx`));
    return reply.send(buf);
  });

  /** Lines of several packages at once (used by other modules for pickers); masked like the grid. */
  app.get('/projects/:projectId/scope/items', view, async (req) => {
    const ctx = ctxOf(req);
    const q = req.query as { packageId?: string };
    const v = await boqView(ctx);
    return q.packageId ? v.items.filter((i) => i.packageId === q.packageId) : v.items;
  });
}
