import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { APPROVALS, CURRENCIES, DEFAULT_APPROVALS, PLAN_LIMITS, PROJECT_KINDS, ROLES, SIDES, hasFeature, type Plan, type Role } from '@exact/shared';
import { db } from '../db/client';
import { buildings, organizations, projectMembers, projectParties, projects, users, warehouses, workPackages } from '../db/schema';
import { ctxOf, levelsFor, projectGuard, requireUser } from '../lib/access';
import { audit, notify } from '../lib/audit';
import { features } from '../lib/features';
import { badRequest, forbidden, HttpError, notFound, parse, zDate, zId } from '../lib/http';
import { DEFAULT_SETTINGS, settingsOf } from '../lib/projectData';

const settingsSchema = z
  .object({
    materialFactor: z.number().min(0.5).max(3),
    overheadPct: z.number().min(0).max(100),
    profitPct: z.number().min(0).max(100),
    contingencyPct: z.number().min(0).max(100),
    vatPct: z.number().min(0).max(100),
    paymentDelayDays: z.number().int().min(0).max(365),
    retentionPct: z.number().min(0).max(100),
    advanceRecoveryPct: z.number().min(0).max(100),
    varianceThresholdPct: z.number().min(0).max(100),
    autoWriteOff: z.boolean(),
    workdays: z.array(z.number().int().min(0).max(6)),
    holidays: z.array(z.string()),
  })
  .partial();

const projectBody = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(300),
  kind: z.enum(PROJECT_KINDS).default('construction'),
  programId: zId.nullish(),
  buildingType: z.string().trim().max(200).nullish(),
  address: z.string().trim().max(500).nullish(),
  region: z.string().trim().max(200).nullish(),
  description: z.string().trim().max(5000).nullish(),
  currency: z.enum(CURRENCIES).default('AMD'),
  plannedStart: zDate,
  plannedFinish: zDate,
  statusDate: zDate.nullish(),
  status: z.enum(['planning', 'active', 'closed']).default('active'),
  settings: settingsSchema.optional(),
});

export default async function projectRoutes(app: FastifyInstance) {
  /** Projects visible to the user: where they are a member, plus all owner-org projects for org admins (Մ-6). */
  app.get('/projects', async (req) => {
    const u = requireUser(req);
    const memberOf = db.select({ id: projectMembers.projectId }).from(projectMembers).where(eq(projectMembers.userId, u.id));
    const rows = await db
      .select()
      .from(projects)
      .where(u.isOrgAdmin ? or(eq(projects.orgId, u.orgId), inArray(projects.id, memberOf)) : inArray(projects.id, memberOf))
      .orderBy(asc(projects.code));
    return rows;
  });

  app.post('/projects', async (req) => {
    const u = requireUser(req);
    if (!u.isOrgAdmin) throw forbidden('org_admin_only');
    const body = parse(projectBody, req.body);
    if (body.plannedFinish < body.plannedStart) throw badRequest('finish_before_start');
    const [org] = await db.select().from(organizations).where(eq(organizations.id, u.orgId));
    const [{ n }] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(projects).where(and(eq(projects.orgId, u.orgId), eq(projects.archived, false)));
    if (n >= PLAN_LIMITS[org.plan as Plan].projects) throw new HttpError(402, 'plan_upgrade_required', 'multiProject');
    if (body.kind === 'development' && !hasFeature(org.plan, 'developerProjects')) throw new HttpError(402, 'plan_upgrade_required', 'developerProjects'); // Կղ-1
    if (body.programId && !hasFeature(org.plan, 'programs')) throw new HttpError(402, 'plan_upgrade_required', 'programs');
    const { settings, ...rest } = body;
    const [p] = await db
      .insert(projects)
      .values({ ...rest, orgId: u.orgId, settings: { ...DEFAULT_SETTINGS, ...settings } })
      .returning();
    // Ծ-6: one building is created automatically; a default warehouse and the creator as PM.
    await db.insert(buildings).values({ projectId: p.id, code: 'B1', name: p.name, sortOrder: 0 });
    await db.insert(warehouses).values({ projectId: p.id, name: 'Main warehouse' });
    const ownSide = p.kind === 'development' ? 'developer' : 'contractor';
    const [party] = await db.insert(projectParties).values({ projectId: p.id, orgId: u.orgId, name: org.name, side: ownSide, inviteStatus: 'accepted' }).returning();
    await db.insert(projectMembers).values({ projectId: p.id, userId: u.id, partyId: party.id, side: ownSide, roles: ['pm'], approvals: DEFAULT_APPROVALS.pm ?? [] });
    await audit({ user: u, project: p }, 'project', p.id, 'create', `${p.code} ${p.name}`);
    return p;
  });

  /** Project + the viewer's access profile (roles, module levels, price visibility, features). */
  app.get('/projects/:projectId', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    return {
      project: { ...ctx.project, settings: settingsOf(ctx.project) },
      org: { id: ctx.org.id, name: ctx.org.name, plan: ctx.org.plan },
      access: {
        roles: ctx.roles,
        side: ctx.side,
        partyId: ctx.partyId,
        approvals: ctx.approvals,
        prices: ctx.prices,
        modules: levelsFor(ctx.roles),
        features: features(ctx.plan),
      },
    };
  });

  app.patch('/projects/:projectId', { preHandler: projectGuard('settings', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(projectBody.partial(), req.body);
    if (body.kind && body.kind !== ctx.project.kind && body.kind === 'development' && !ctx.has('developerProjects')) throw new HttpError(402, 'plan_upgrade_required');
    const { settings, ...rest } = body;
    const [p] = await db
      .update(projects)
      .set({ ...rest, ...(settings ? { settings: { ...settingsOf(ctx.project), ...settings } } : {}) })
      .where(eq(projects.id, ctx.project.id))
      .returning();
    await audit(ctx, 'project', p.id, 'update', 'settings', body);
    return p;
  });

  /* ── Buildings & work packages (Ծ-2, Ծ-6, Ժ-7) ── */

  app.get('/projects/:projectId/structure', { preHandler: projectGuard('scope') }, async (req) => {
    const ctx = ctxOf(req);
    const b = await db.select().from(buildings).where(eq(buildings.projectId, ctx.project.id)).orderBy(asc(buildings.sortOrder));
    const pk = await db.select().from(workPackages).where(eq(workPackages.projectId, ctx.project.id)).orderBy(asc(workPackages.sortOrder));
    const parties = await db.select().from(projectParties).where(eq(projectParties.projectId, ctx.project.id));
    return { buildings: b, packages: pk, parties: parties.map(({ inviteToken: _t, ...x }) => x) };
  });

  app.post('/projects/:projectId/buildings', { preHandler: projectGuard('scope', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(z.object({ code: z.string().trim().min(1), name: z.string().trim().min(1), sortOrder: z.number().int().default(0) }), req.body);
    const [b] = await db.insert(buildings).values({ ...body, projectId: ctx.project.id }).returning();
    return b;
  });
  app.patch('/projects/:projectId/buildings/:id', { preHandler: projectGuard('scope', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ code: z.string().trim().min(1), name: z.string().trim().min(1), sortOrder: z.number().int() }).partial(), req.body);
    const [b] = await db.update(buildings).set(body).where(and(eq(buildings.id, id), eq(buildings.projectId, ctx.project.id))).returning();
    if (!b) throw notFound();
    return b;
  });

  const pkgBody = z.object({
    buildingId: zId,
    partyId: zId.nullish(),
    code: z.string().trim().min(1).max(40),
    name: z.string().trim().min(1).max(300),
    sortOrder: z.number().int().default(0),
    plannedStart: zDate.nullish(),
    plannedFinish: zDate.nullish(),
  });
  app.post('/projects/:projectId/packages', { preHandler: projectGuard('scope', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(pkgBody, req.body);
    const [p] = await db.insert(workPackages).values({ ...body, projectId: ctx.project.id }).returning();
    return p;
  });
  app.patch('/projects/:projectId/packages/:id', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    if (!ctx.can('scope', 'edit') && !ctx.can('schedule', 'edit')) throw forbidden();
    const { id } = req.params as { id: string };
    const body = parse(pkgBody.partial(), req.body);
    const [p] = await db.update(workPackages).set(body).where(and(eq(workPackages.id, id), eq(workPackages.projectId, ctx.project.id))).returning();
    if (!p) throw notFound();
    return p;
  });
  app.delete('/projects/:projectId/packages/:id', { preHandler: projectGuard('scope', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    try {
      await db.delete(workPackages).where(and(eq(workPackages.id, id), eq(workPackages.projectId, ctx.project.id)));
    } catch {
      throw badRequest('package_in_use');
    }
    return { ok: true };
  });

  /* ── Members & parties (Շ-5 … Շ-10, Կղ-9) ── */

  app.get('/projects/:projectId/members', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    const rows = await db
      .select({ member: projectMembers, user: { id: users.id, name: users.name, email: users.email, title: users.title, orgId: users.orgId } })
      .from(projectMembers)
      .innerJoin(users, eq(users.id, projectMembers.userId))
      .where(eq(projectMembers.projectId, ctx.project.id));
    return rows.map((r) => ({ ...r.member, user: r.user }));
  });

  const memberBody = z.object({
    userId: zId,
    partyId: zId.nullish(),
    side: z.enum(SIDES),
    roles: z.array(z.enum(ROLES)).min(1),
    approvals: z.array(z.enum(APPROVALS)).optional(),
    canSeePrices: z.boolean().nullish(),
  });
  app.post('/projects/:projectId/members', { preHandler: projectGuard('settings', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(memberBody, req.body);
    const approvals = body.approvals ?? [...new Set(body.roles.flatMap((r: Role) => DEFAULT_APPROVALS[r] ?? []))];
    const [m] = await db
      .insert(projectMembers)
      .values({ ...body, approvals, projectId: ctx.project.id })
      .onConflictDoUpdate({ target: [projectMembers.projectId, projectMembers.userId], set: { roles: body.roles, approvals, side: body.side, partyId: body.partyId, canSeePrices: body.canSeePrices } })
      .returning();
    await audit(ctx, 'member', m.id, 'upsert', body.roles.join(','));
    await notify([body.userId], ctx.project.id, `You were added to ${ctx.project.code} ${ctx.project.name}`, `/p/${ctx.project.id}`);
    return m;
  });
  app.delete('/projects/:projectId/members/:id', { preHandler: projectGuard('settings', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    await db.delete(projectMembers).where(and(eq(projectMembers.id, id), eq(projectMembers.projectId, ctx.project.id)));
    await audit(ctx, 'member', id, 'delete');
    return { ok: true };
  });

  app.post('/projects/:projectId/parties', { preHandler: projectGuard('settings', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const body = parse(z.object({ name: z.string().trim().min(1), side: z.enum(SIDES), inviteEmail: z.string().email().nullish() }), req.body);
    const inviteToken = body.inviteEmail ? randomBytes(24).toString('hex') : null;
    const [p] = await db
      .insert(projectParties)
      .values({ ...body, projectId: ctx.project.id, inviteStatus: body.inviteEmail ? 'invited' : 'none', inviteToken })
      .returning();
    await audit(ctx, 'party', p.id, 'create', p.name);
    // The token is returned once so the inviter can share the link (email delivery is out of scope for v1).
    return { ...p, inviteLink: inviteToken ? `/invite/${inviteToken}` : null };
  });
  app.patch('/projects/:projectId/parties/:id', { preHandler: projectGuard('settings', 'edit') }, async (req) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const body = parse(z.object({ name: z.string().trim().min(1), side: z.enum(SIDES) }).partial(), req.body);
    const [p] = await db.update(projectParties).set(body).where(and(eq(projectParties.id, id), eq(projectParties.projectId, ctx.project.id))).returning();
    if (!p) throw notFound();
    const { inviteToken: _t, ...rest } = p;
    return rest;
  });
}
