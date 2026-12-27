/**
 * Organization norm base (Մ-7, Ֆ-1, Ֆ-7, Ֆ-10): materials with one price each and unit rates
 * (labour, machinery, material norms, contract price, man-hours, machine-hours). Projects may override a rate (projectId).
 * Changing base prices never changes approved BOQ lines (Ֆ-5) — see POST /projects/:id/scope/reprice for draft lines.
 */
import type { FastifyInstance } from 'fastify';
import { and, asc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CURRENCIES, unitCost, UNITS } from '@exact/shared';
import { db } from '../db/client';
import { boqItems, materials, projects, unitRateMaterials, unitRates } from '../db/schema';
import { requireUser } from '../lib/access';
import { conflict, notFound, parse, zId } from '../lib/http';
import { loadRates, patchOf, rateInput } from '../lib/financeLib';
import { audit } from '../lib/audit';

const materialBody = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(300),
  unit: z.enum(UNITS),
  price: z.number().min(0),
  currency: z.enum(CURRENCIES).default('AMD'),
});

const rateBody = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(500),
  unit: z.enum(UNITS),
  projectId: zId.nullish(),
  laborCost: z.number().min(0).default(0),
  machineCost: z.number().min(0).default(0),
  materialCostOverride: z.number().min(0).nullish(),
  contractPrice: z.number().min(0).nullish(),
  laborHours: z.number().min(0).nullish(),
  machineHours: z.number().min(0).nullish(),
  source: z.string().trim().max(300).nullish(),
  materials: z.array(z.object({ materialId: zId, norm: z.number().positive() })).default([]),
});

export default async function normBaseRoutes(app: FastifyInstance) {
  /* ── Materials (Ֆ-10: one price in one place) ── */
  app.get('/norm-base/materials', async (req) => {
    const u = requireUser(req);
    const q = (req.query as { q?: string }).q?.trim();
    return db
      .select()
      .from(materials)
      .where(and(eq(materials.orgId, u.orgId), q ? or(ilike(materials.code, `%${q}%`), ilike(materials.name, `%${q}%`)) : undefined))
      .orderBy(asc(materials.code));
  });

  app.post('/norm-base/materials', async (req) => {
    const u = requireUser(req);
    const body = parse(materialBody, req.body);
    const [dup] = await db.select({ id: materials.id }).from(materials).where(and(eq(materials.orgId, u.orgId), eq(materials.code, body.code)));
    if (dup) throw conflict('code_taken');
    const [m] = await db.insert(materials).values({ ...body, orgId: u.orgId }).returning();
    await audit({ user: u }, 'material', m.id, 'create', `${m.code} ${m.name}`);
    return m;
  });

  app.patch('/norm-base/materials/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(patchOf(materialBody), req.body);
    const [m] = await db
      .update(materials)
      .set({ ...body, updatedAt: new Date().toISOString() })
      .where(and(eq(materials.id, id), eq(materials.orgId, u.orgId)))
      .returning();
    if (!m) throw notFound();
    await audit({ user: u }, 'material', m.id, 'update', `${m.code}`, body);
    return m;
  });

  app.delete('/norm-base/materials/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    try {
      const r = await db.delete(materials).where(and(eq(materials.id, id), eq(materials.orgId, u.orgId))).returning();
      if (!r.length) throw notFound();
    } catch (e) {
      if ((e as { status?: number }).status === 404) throw e;
      throw conflict('material_in_use');
    }
    return { ok: true };
  });

  /* ── Unit rates (Ֆ-1, Ֆ-7, Ֆ-8, Ֆ-17) ── */
  app.get('/norm-base/rates', async (req) => {
    const u = requireUser(req);
    const q = req.query as { q?: string; projectId?: string; scope?: 'org' | 'project' | 'all'; incomplete?: string };
    const conds = [eq(unitRates.orgId, u.orgId)];
    if (q.q?.trim()) conds.push(or(ilike(unitRates.code, `%${q.q.trim()}%`), ilike(unitRates.name, `%${q.q.trim()}%`))!);
    if (q.projectId) conds.push(or(isNull(unitRates.projectId), eq(unitRates.projectId, q.projectId))!);
    else if (q.scope === 'org') conds.push(isNull(unitRates.projectId));
    else if (q.scope === 'project') conds.push(sql`${unitRates.projectId} is not null`);
    if (q.incomplete === 'true') conds.push(eq(unitRates.incomplete, true));
    const rates = await loadRates(and(...conds));
    const usage = await db
      .select({ rateId: boqItems.rateId, n: sql<number>`count(*)`.mapWith(Number) })
      .from(boqItems)
      .innerJoin(unitRates, eq(unitRates.id, boqItems.rateId))
      .where(eq(unitRates.orgId, u.orgId))
      .groupBy(boqItems.rateId);
    const used = new Map(usage.map((x) => [x.rateId, x.n]));
    return rates.map((r) => {
      const c = unitCost(rateInput(r), 1);
      return { ...r, materialCost: c.material, costTotal: c.total, usedIn: used.get(r.id) ?? 0 };
    });
  });

  app.get('/norm-base/projects', async (req) => {
    const u = requireUser(req);
    return db.select({ id: projects.id, code: projects.code, name: projects.name }).from(projects).where(eq(projects.orgId, u.orgId)).orderBy(asc(projects.code));
  });

  async function assertProject(orgId: string, projectId: string | null | undefined) {
    if (!projectId) return;
    const [p] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)));
    if (!p) throw notFound('project_not_found');
  }
  async function assertMaterials(orgId: string, mats: { materialId: string }[]) {
    for (const m of mats) {
      const [x] = await db.select({ id: materials.id }).from(materials).where(and(eq(materials.id, m.materialId), eq(materials.orgId, orgId)));
      if (!x) throw notFound('material_not_found');
    }
  }

  app.post('/norm-base/rates', async (req) => {
    const u = requireUser(req);
    const body = parse(rateBody, req.body);
    await assertProject(u.orgId, body.projectId);
    await assertMaterials(u.orgId, body.materials);
    const { materials: mats, ...rest } = body;
    const [r] = await db
      .insert(unitRates)
      .values({ ...rest, orgId: u.orgId, projectId: body.projectId ?? null, incomplete: body.laborHours == null, source: body.source ?? 'manual' })
      .returning();
    if (mats.length) await db.insert(unitRateMaterials).values(mats.map((m) => ({ ...m, rateId: r.id })));
    await audit({ user: u }, 'unit_rate', r.id, 'create', `${r.code} ${r.name}`);
    return r;
  });

  app.patch('/norm-base/rates/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(patchOf(rateBody), req.body);
    await assertProject(u.orgId, body.projectId);
    const { materials: mats, ...rest } = body;
    const set: Record<string, unknown> = { ...rest, updatedAt: new Date().toISOString() };
    if (rest.laborHours !== undefined) set.incomplete = rest.laborHours == null;
    const [r] = await db.update(unitRates).set(set).where(and(eq(unitRates.id, id), eq(unitRates.orgId, u.orgId))).returning();
    if (!r) throw notFound();
    if (mats) {
      await assertMaterials(u.orgId, mats);
      await db.delete(unitRateMaterials).where(eq(unitRateMaterials.rateId, id));
      if (mats.length) await db.insert(unitRateMaterials).values(mats.map((m) => ({ ...m, rateId: id })));
    }
    await audit({ user: u }, 'unit_rate', id, 'update', r.code, body);
    return r;
  });

  /** Copy an org rate as a project-specific override (Մ-7). */
  app.post('/norm-base/rates/:id/override', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const { projectId } = parse(z.object({ projectId: zId }), req.body);
    await assertProject(u.orgId, projectId);
    const [src] = await loadRates(and(eq(unitRates.id, id), eq(unitRates.orgId, u.orgId)));
    if (!src) throw notFound();
    const { id: _id, materials: mats, updatedAt: _u, ...rest } = src;
    const [r] = await db.insert(unitRates).values({ ...rest, projectId, source: `override of ${src.code}` }).returning();
    if (mats.length) await db.insert(unitRateMaterials).values(mats.map((m) => ({ rateId: r.id, materialId: m.materialId, norm: m.norm })));
    return r;
  });

  app.delete('/norm-base/rates/:id', async (req) => {
    const u = requireUser(req);
    const { id } = req.params as { id: string };
    const [used] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(boqItems).where(eq(boqItems.rateId, id));
    if (used.n > 0) throw conflict('rate_in_use');
    const r = await db.delete(unitRates).where(and(eq(unitRates.id, id), eq(unitRates.orgId, u.orgId))).returning();
    if (!r.length) throw notFound();
    return { ok: true };
  });
}
