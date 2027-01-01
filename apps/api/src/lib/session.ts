import type { FastifyInstance, FastifyReply } from 'fastify';
import { eq, sql } from 'drizzle-orm';
import { hash, verify } from '@node-rs/argon2';
import { db } from '../db/client';
import { users } from '../db/schema';
import { secureTransport } from '../env';
import type { AuthUser } from './access';

export type UserRow = typeof users.$inferSelect;

/** What the session cookie carries. Names, roles and admin rights are always re-read from the database. */
export interface SessionClaims {
  sub: string;
  ver?: number;
}

export const SESSION_DAYS = 14;

export async function issueSession(app: FastifyInstance, reply: FastifyReply, u: Pick<UserRow, 'id' | 'tokenVersion'>) {
  const claims: SessionClaims = { sub: u.id, ver: u.tokenVersion };
  const token = app.jwt.sign(claims, { expiresIn: `${SESSION_DAYS}d` });
  reply.setCookie('token', token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: secureTransport,
    maxAge: SESSION_DAYS * 24 * 3600,
  });
}

export function clearSession(reply: FastifyReply) {
  reply.clearCookie('token', { path: '/', httpOnly: true, sameSite: 'lax', secure: secureTransport });
}

/** Resolve a verified token to the current user, or undefined when the user is gone or the token was revoked. */
export async function loadSessionUser(claims: SessionClaims): Promise<AuthUser | undefined> {
  if (typeof claims.sub !== 'string' || !/^[0-9a-f-]{36}$/i.test(claims.sub)) return undefined;
  const [u] = await db
    .select({ id: users.id, orgId: users.orgId, isOrgAdmin: users.isOrgAdmin, name: users.name, locale: users.locale, tokenVersion: users.tokenVersion })
    .from(users)
    .where(eq(users.id, claims.sub));
  if (!u || u.tokenVersion !== (claims.ver ?? 0)) return undefined;
  return { id: u.id, orgId: u.orgId, isOrgAdmin: u.isOrgAdmin, name: u.name, locale: u.locale };
}

/** Increment the token version: all existing sessions of the user stop working. Returns the updated row. */
export async function revokeSessions(userId: string): Promise<UserRow | undefined> {
  const [u] = await db
    .update(users)
    .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
    .where(eq(users.id, userId))
    .returning();
  return u;
}

/* ── Passwords ── */

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

export const hashPassword = (password: string) => hash(password);

// A real argon2 hash of a random string, so an unknown email costs the same time as a wrong password.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hash(`unused-${Math.random()}-${Date.now()}`));

/** Constant-work password check: always runs argon2, even when the user does not exist. */
export async function checkPassword(storedHash: string | undefined, password: string): Promise<boolean> {
  if (!storedHash) {
    await verify(await getDummyHash(), password).catch(() => false);
    return false;
  }
  return verify(storedHash, password).catch(() => false);
}
