import type { FastifyInstance } from 'fastify';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CURRENCIES, LOCALES, hasFeature } from '@exact/shared';
import { db } from '../db/client';
import { auditLog, fxRates, notifications, organizations, programs, users } from '../db/schema';
import { requireUser } from '../lib/access';
import { conflict, forbidden, HttpError, notFound, parse, zDate } from '../lib/http';
import { hashPassword, PASSWORD_MAX, PASSWORD_MIN, revokeSessions } from '../lib/session';
import { publicUser } from './auth';

export default async function orgRoutes(app: FastifyInstance) {
  app.get('/org', async (req) => {
    const u = requireUser(req);
    const [org] = await db.select().from(organizations).where(eq(organizations.id, u.orgId));
    return org;
  });

  /** Հ-8: upgrade (or downgrade) the tier — data is never deleted, gates only hide features. Billing integration is out of scope for v1. */
  app.patch('/org', async (req) => {
    const u = requireUser(req);
    if (!u.isOrgAdmin) throw forbidden('org_admin_only');
    const body = parse(z.object({ name: z.string().trim().min(2).optional(), plan: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(), baseCurrency: z.enum(CURRENCIES).optional() }), req.body);
    const [org] = await db.update(organizations).set(body).where(eq(organizations.id, u.orgId)).returning();
    await db.insert(auditLog).values({ orgId: u.orgId, userId: u.id, entity: 'org', entityId: org.id, action: 'update', data: body as never });
    return org;
  });

  app.get('/org/users', async (req) => {
    const u = requireUser(req);
    const rows = await db.select().from(users).where(eq(users.orgId, u.orgId)).orderBy(asc(users.name));
    return rows.map(publicUser);
  });

  app.post('/org/users', async (req) => {
    const u = requireUser(req);
    if (!u.isOrgAdmin) throw forbidden('org_admin_only');
    const body = parse(
      z.object({
        email: z.string().trim().toLowerCase().email().max(254),
        name: z.string().trim().min(2).max(200),
        title: z.string().trim().max(200).nullish(),
        password: z.string().min(PASSWORD_MIN).max(PASSWORD_MAX),
        locale: z.enum(LOCALES).default('hy'),
        isOrgAdmin: z.boolean().default(false),
      }),
      req.body,
    );
    const [exists] = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = lower(${body.email})`);
    if (exists) throw conflict('email_taken');
    const { password, ...rest } = body;
    const [nu] = await db.insert(users).values({ ...rest, orgId: u.orgId, passwordHash: await hashPassword(password) }).returning();
    return publicUser(nu);
  });

  app.patch('/org/users/:id', async (req) => {
    const u = requireUser(req);
    if (!u.isOrgAdmin) throw forbidden('org_admin_only');
    const { id } = req.params as { id: string };
    const body = parse(
      z.object({ name: z.string().trim().min(2).max(200), title: z.string().trim().max(200).nullish(), isOrgAdmin: z.boolean(), password: z.string().min(PASSWORD_MIN).max(PASSWORD_MAX) }).partial(),
      req.body,
    );
    if (id === u.id && body.isOrgAdmin === false) throw forbidden('cannot_demote_self');
    const { password, ...rest } = body;
    const [before] = await db.select({ isOrgAdmin: users.isOrgAdmin }).from(users).where(and(eq(users.id, id), eq(users.orgId, u.orgId)));
    if (!before) throw notFound();
    let [nu] = await db
      .update(users)
      .set({ ...rest, ...(password ? { passwordHash: await hashPassword(password) } : {}) })
      .where(and(eq(users.id, id), eq(users.orgId, u.orgId)))
      .returning();
    if (!nu) throw notFound();
    // A reset password or removed admin rights must not live on in old sessions.
    if (password || (before.isOrgAdmin && nu.isOrgAdmin === false)) nu = (await revokeSessions(nu.id)) ?? nu;
    await db.insert(auditLog).values({ orgId: u.orgId, userId: u.id, entity: 'user', entityId: nu.id, action: 'update', data: { ...rest, passwordReset: !!password } as never });
    return publicUser(nu);
  });

  /* ── Programs (Մ-1, Մ-3) — tier 3 only ── */
  app.get('/programs', async (req) => {
    const u = requireUser(req);
    return db.select().from(programs).where(eq(programs.orgId, u.orgId)).orderBy(asc(programs.code));
  });
  app.post('/programs', async (req) => {
    const u = requireUser(req);
    if (!u.isOrgAdmin) throw forbidden('org_admin_only');
    const [org] = await db.select().from(organizations).where(eq(organizations.id, u.orgId));
    if (!hasFeature(org.plan, 'programs')) throw new HttpError(402, 'plan_upgrade_required', 'programs');
    const body = parse(z.object({ code: z.string().trim().min(1), name: z.string().trim().min(2), description: z.string().nullish() }), req.body);
    const [p] = await db.insert(programs).values({ ...body, orgId: u.orgId }).returning();
    return p;
  });
  app.patch('/programs/:id', async (req) => {
    const u = requireUser(req);
    if (!u.isOrgAdmin) throw forbidden('org_admin_only');
    const { id } = req.params as { id: string };
    const body = parse(z.object({ code: z.string().trim().min(1), name: z.string().trim().min(2), description: z.string().nullish() }).partial(), req.body);
    const [p] = await db.update(programs).set(body).where(and(eq(programs.id, id), eq(programs.orgId, u.orgId))).returning();
    if (!p) throw notFound();
    return p;
  });

  /* ── Exchange rates (Ֆ-26, Ֆ-27): AMD per unit, one per day and currency ── */
  app.get('/fx-rates', async (req) => {
    requireUser(req);
    return db.select().from(fxRates).orderBy(desc(fxRates.date)).limit(200);
  });
  app.post('/fx-rates', async (req) => {
    requireUser(req);
    const body = parse(z.object({ date: zDate, currency: z.enum(CURRENCIES), rate: z.number().positive() }), req.body);
    const [r] = await db.insert(fxRates).values(body).onConflictDoUpdate({ target: [fxRates.date, fxRates.currency], set: { rate: body.rate } }).returning();
    return r;
  });
  /** Rate for a day: the latest known rate on or before the date. */
  app.get('/fx-rates/lookup', async (req) => {
    requireUser(req);
    const q = parse(z.object({ date: zDate, currency: z.enum(CURRENCIES) }), req.query);
    if (q.currency === 'AMD') return { rate: 1, date: q.date };
    const [r] = await db
      .select()
      .from(fxRates)
      .where(and(eq(fxRates.currency, q.currency), sql`${fxRates.date} <= ${q.date}`))
      .orderBy(desc(fxRates.date))
      .limit(1);
    return { rate: r?.rate ?? null, date: r?.date ?? null };
  });

  /* ── Notifications ── */
  app.get('/notifications', async (req) => {
    const u = requireUser(req);
    return db.select().from(notifications).where(eq(notifications.userId, u.id)).orderBy(desc(notifications.createdAt)).limit(50);
  });
  app.post('/notifications/read-all', async (req) => {
    const u = requireUser(req);
    await db.update(notifications).set({ read: true }).where(eq(notifications.userId, u.id));
    return { ok: true };
  });
}
