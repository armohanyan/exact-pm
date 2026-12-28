import type { FastifyInstance, FastifyReply } from 'fastify';
import { hash, verify } from '@node-rs/argon2';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { LOCALES } from '@exact/shared';
import { db } from '../db/client';
import { organizations, projectMembers, projectParties, users } from '../db/schema';
import { env } from '../env';
import { requireUser } from '../lib/access';
import { badRequest, conflict, HttpError, parse } from '../lib/http';

type UserRow = typeof users.$inferSelect;

async function issueSession(app: FastifyInstance, reply: FastifyReply, u: UserRow) {
  const token = app.jwt.sign({ sub: u.id, org: u.orgId, adm: u.isOrgAdmin, name: u.name, loc: u.locale }, { expiresIn: '14d' });
  reply.setCookie('token', token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production',
    maxAge: 14 * 24 * 3600,
  });
}

export const publicUser = (u: UserRow) => ({
  id: u.id,
  orgId: u.orgId,
  email: u.email,
  name: u.name,
  title: u.title,
  phone: u.phone,
  locale: u.locale,
  isOrgAdmin: u.isOrgAdmin,
  primaryProjectId: u.primaryProjectId,
});

export default async function authRoutes(app: FastifyInstance) {
  const limited = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };

  /** Sign up: creates an organization on the free tier and its admin. */
  app.post('/auth/register', limited, async (req, reply) => {
    const body = parse(
      z.object({
        orgName: z.string().trim().min(2).max(200),
        name: z.string().trim().min(2).max(200),
        email: z.string().trim().email(),
        password: z.string().min(8).max(200),
        locale: z.enum(LOCALES).default('hy'),
      }),
      req.body,
    );
    const [exists] = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = lower(${body.email})`);
    if (exists) throw conflict('email_taken');
    const [org] = await db.insert(organizations).values({ name: body.orgName, plan: 1 }).returning();
    const [u] = await db
      .insert(users)
      .values({ orgId: org.id, email: body.email, name: body.name, locale: body.locale, isOrgAdmin: true, passwordHash: await hash(body.password) })
      .returning();
    await issueSession(app, reply, u);
    return { user: publicUser(u) };
  });

  app.post('/auth/login', limited, async (req, reply) => {
    const body = parse(z.object({ email: z.string().trim().email(), password: z.string().min(1) }), req.body);
    const [u] = await db.select().from(users).where(sql`lower(${users.email}) = lower(${body.email})`);
    if (!u || !(await verify(u.passwordHash, body.password))) throw new HttpError(401, 'invalid_credentials');
    await issueSession(app, reply, u);
    return { user: publicUser(u) };
  });

  app.post('/auth/logout', async (_req, reply) => {
    reply.clearCookie('token', { path: '/' });
    return { ok: true };
  });

  app.get('/auth/me', async (req) => {
    const au = requireUser(req);
    const [u] = await db.select().from(users).where(eq(users.id, au.id));
    if (!u) throw new HttpError(401, 'unauthorized');
    const [org] = await db.select().from(organizations).where(eq(organizations.id, u.orgId));
    return { user: publicUser(u), org };
  });

  app.patch('/auth/me', async (req, reply) => {
    const au = requireUser(req);
    const body = parse(
      z.object({
        name: z.string().trim().min(2).optional(),
        title: z.string().trim().nullish(),
        phone: z.string().trim().nullish(),
        locale: z.enum(LOCALES).optional(),
        primaryProjectId: z.string().uuid().nullish(),
        password: z.string().min(8).optional(),
      }),
      req.body,
    );
    const { password, ...rest } = body;
    const [u] = await db
      .update(users)
      .set({ ...rest, ...(password ? { passwordHash: await hash(password) } : {}) })
      .where(eq(users.id, au.id))
      .returning();
    await issueSession(app, reply, u);
    return { user: publicUser(u) };
  });

  /**
   * Accept a party invitation (Կղ-9): the contractor's organization joins the developer's project,
   * after which schedule, acts and tasks are synchronized.
   */
  app.post('/auth/accept-invite', async (req) => {
    const au = requireUser(req);
    const { token } = parse(z.object({ token: z.string().min(10) }), req.body);
    const [party] = await db.select().from(projectParties).where(eq(projectParties.inviteToken, token));
    if (!party) throw badRequest('invalid_invite');
    await db.update(projectParties).set({ orgId: au.orgId, inviteStatus: 'accepted', inviteToken: null }).where(eq(projectParties.id, party.id));
    await db
      .insert(projectMembers)
      .values({ projectId: party.projectId, userId: au.id, partyId: party.id, side: party.side, roles: ['pm'], approvals: ['act_check'] })
      .onConflictDoNothing();
    return { projectId: party.projectId };
  });
}
