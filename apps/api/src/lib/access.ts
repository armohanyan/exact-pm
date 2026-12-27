import { and, eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import {
  canEdit,
  canView,
  hasFeature,
  moduleLevel,
  priceVisibility,
  type Approval,
  type Feature,
  type Module,
  type Role,
  type Side,
} from '@exact/shared';
import { db } from '../db/client';
import { organizations, projectMembers, projects, users } from '../db/schema';
import { forbidden, HttpError, notFound } from './http';

export interface AuthUser {
  id: string;
  orgId: string;
  isOrgAdmin: boolean;
  name: string;
  locale: string;
}

export type ProjectRow = typeof projects.$inferSelect;
export type OrgRow = typeof organizations.$inferSelect;

/** Everything a route needs to answer "who is this and what may they see in this project". */
export interface ProjectCtx {
  user: AuthUser;
  project: ProjectRow;
  /** The owner organization of the project — its plan decides the features (Հ-*). */
  org: OrgRow;
  plan: number;
  roles: Role[];
  side: Side;
  partyId: string | null;
  approvals: Approval[];
  prices: { contract: boolean; cost: boolean };
  can: (m: Module, level?: 'view' | 'edit') => boolean;
  canApprove: (a: Approval) => boolean;
  has: (f: Feature) => boolean;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
    ctx?: ProjectCtx;
  }
}

export function requireUser(req: FastifyRequest): AuthUser {
  if (!req.authUser) throw new HttpError(401, 'unauthorized');
  return req.authUser;
}

export async function loadProjectCtx(user: AuthUser, projectId: string): Promise<ProjectCtx> {
  const [row] = await db
    .select({ project: projects, org: organizations })
    .from(projects)
    .innerJoin(organizations, eq(organizations.id, projects.orgId))
    .where(eq(projects.id, projectId));
  if (!row) throw notFound('project_not_found');
  const [member] = await db
    .select()
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, user.id)));

  let roles: Role[];
  let side: Side;
  let approvals: Approval[];
  let canSeePrices: boolean | null = null;
  let partyId: string | null = null;
  if (member) {
    roles = member.roles as Role[];
    side = member.side as Side;
    approvals = member.approvals as Approval[];
    canSeePrices = member.canSeePrices;
    partyId = member.partyId;
  } else if (user.isOrgAdmin && user.orgId === row.project.orgId) {
    // Organization admins of the owner org see the whole project (Մ-6 is about members of *other* projects).
    roles = ['pm'];
    side = row.project.kind === 'development' ? 'developer' : 'contractor';
    approvals = ['act_check', 'change_request', 'stock_issue', 'estimate', 'payment'];
  } else {
    throw forbidden('not_a_member'); // Մ-6: project members never see other projects
  }
  const prices = priceVisibility({ roles, side, canSeePrices });
  const plan = row.org.plan;
  return {
    user,
    project: row.project,
    org: row.org,
    plan,
    roles,
    side,
    partyId,
    approvals,
    prices,
    can: (m, level = 'view') => (level === 'edit' ? canEdit(roles, m) : canView(roles, m)),
    canApprove: (a) => approvals.includes(a),
    has: (f) => hasFeature(plan, f),
  };
}

/** preHandler factory: loads the project from :projectId and checks module access & feature gate. */
export function projectGuard(module: Module | null, level: 'view' | 'edit' = 'view', feature?: Feature) {
  return async (req: FastifyRequest) => {
    const user = requireUser(req);
    const { projectId } = req.params as { projectId: string };
    const ctx = await loadProjectCtx(user, projectId);
    if (module && !ctx.can(module, level)) throw forbidden('module_forbidden', `${module}:${level}`);
    if (feature && !ctx.has(feature)) throw new HttpError(402, 'plan_upgrade_required', feature);
    req.ctx = ctx;
  };
}

export function ctxOf(req: FastifyRequest): ProjectCtx {
  if (!req.ctx) throw new HttpError(500, 'missing_ctx');
  return req.ctx;
}

export function assertFeature(ctx: ProjectCtx, f: Feature) {
  if (!ctx.has(f)) throw new HttpError(402, 'plan_upgrade_required', f);
}
export function assertApproval(ctx: ProjectCtx, a: Approval) {
  if (!ctx.canApprove(a)) throw forbidden('approval_forbidden', a);
}

/** Strip money fields the viewer may not see (Շ-9, Ֆ-6, Կղ-2). Use on any row before sending it. */
export function maskPrices<T extends Record<string, unknown>>(ctx: ProjectCtx, row: T, contractKeys: string[], costKeys: string[]): T {
  const out: Record<string, unknown> = { ...row };
  if (!ctx.prices.contract) for (const k of contractKeys) if (k in out) out[k] = null;
  if (!ctx.prices.cost) for (const k of costKeys) if (k in out) out[k] = null;
  return out as T;
}

export const levelsFor = (roles: Role[]) =>
  Object.fromEntries((['dashboard', 'scope', 'finance', 'schedule', 'resources', 'risks', 'stakeholders', 'governance', 'execution', 'meetings', 'tasks', 'issues', 'settings'] as Module[]).map((m) => [m, moduleLevel(roles, m)]));

export async function getUserById(id: string) {
  const [u] = await db.select().from(users).where(eq(users.id, id));
  return u ?? null;
}
