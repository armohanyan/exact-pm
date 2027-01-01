import type { FastifyInstance } from 'fastify';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { LOCALES } from '@exact/shared';
import { db } from '../db/client';
import { organizations, projectMembers, projectParties, users } from '../db/schema';
import { requireUser } from '../lib/access';
import { badRequest, conflict, HttpError, parse } from '../lib/http';
import { checkPassword, clearSession, hashPassword, issueSession, PASSWORD_MAX, PASSWORD_MIN, revokeSessions, type UserRow } from '../lib/session';

const zEmail = z.string().trim().toLowerCase().email().max(254);
const zNewPassword = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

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
        email: zEmail,
        password: zNewPassword,
        locale: z.enum(LOCALES).default('hy'),
      }),
      req.body,
    );
    const [exists] = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = lower(${body.email})`);
    if (exists) throw conflict('email_taken');
    const [org] = await db.insert(organizations).values({ name: body.orgName, plan: 1 }).returning();
    const [u] = await db
      .insert(users)
      .values({ orgId: org.id, email: body.email, name: body.name, locale: body.locale, isOrgAdmin: true, passwordHash: await hashPassword(body.password) })
      .returning();
    await issueSession(app, reply, u);
    return { user: publicUser(u) };
  });

  app.post('/auth/login', limited, async (req, reply) => {
    const body = parse(z.object({ email: zEmail, password: z.string().min(1).max(PASSWORD_MAX) }), req.body);
    const [u] = await db.select().from(users).where(sql`lower(${users.email}) = lower(${body.email})`);
    // Same work and same answer for an unknown email and a wrong password (no account enumeration).
    if (!(await checkPassword(u?.passwordHash, body.password)) || !u) throw new HttpError(401, 'invalid_credentials');
    await issueSession(app, reply, u);
    return { user: publicUser(u) };
  });

  app.post('/auth/logout', async (_req, reply) => {
    clearSession(reply);
    return { ok: true };
  });

  /** Sign out on every device: revokes all sessions of the current user. */
  app.post('/auth/logout-all', async (req, reply) => {
    const au = requireUser(req);
    await revokeSessions(au.id);
    clearSession(reply);
    return { ok: true };
  });

  app.get('/auth/me', async (req) => {
    const au = requireUser(req);
    const [u] = await db.select().from(users).where(eq(users.id, au.id));
    if (!u) throw new HttpError(401, 'unauthorized');
    const [org] = await db.select().from(organizations).where(eq(organizations.id, u.orgId));
    return { user: publicUser(u), org };
  });

  app.patch('/auth/me', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const au = requireUser(req);
    const body = parse(
      z.object({
        name: z.string().trim().min(2).max(200).optional(),
        title: z.string().trim().max(200).nullish(),
        phone: z.string().trim().max(50).nullish(),
        locale: z.enum(LOCALES).optional(),
        primaryProjectId: z.string().uuid().nullish(),
        password: zNewPassword.optional(),
        /** Required together with `password`. */
        currentPassword: z.string().max(PASSWORD_MAX).optional(),
      }),
      req.body,
    );
    const { password, currentPassword, ...rest } = body;
    if (password) {
      const [cur] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, au.id));
      if (!currentPassword || !(await checkPassword(cur?.passwordHash, currentPassword))) throw badRequest('wrong_current_password');
    }
    let [u] = await db
      .update(users)
      .set({ ...rest, ...(password ? { passwordHash: await hashPassword(password) } : {}) })
      .where(eq(users.id, au.id))
      .returning();
    if (!u) throw new HttpError(401, 'unauthorized');
    // A new password signs out every other device; this one gets a fresh session.
    if (password) u = (await revokeSessions(au.id)) ?? u;
    await issueSession(app, reply, u);
    return { user: publicUser(u) };
  });

  /**
   * Accept a party invitation (Կղ-9): the contractor's organization joins the developer's project,
   * after which schedule, acts and tasks are synchronized.
   */
  app.post('/auth/accept-invite', limited, async (req) => {
    const au = requireUser(req);
    const { token } = parse(z.object({ token: z.string().regex(/^[0-9a-f]{48}$/) }), req.body);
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
