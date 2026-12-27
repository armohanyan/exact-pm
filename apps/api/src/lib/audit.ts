import { db } from '../db/client';
import { auditLog, notifications } from '../db/schema';
import type { ProjectCtx } from './access';

/** Every approval and change is written to the audit trail with user, time and organization. */
export async function audit(ctx: ProjectCtx | { user: { id: string; orgId: string }; project?: { id: string } }, entity: string, entityId: string | null, action: string, summary?: string, data?: unknown) {
  await db.insert(auditLog).values({
    orgId: ctx.user.orgId,
    projectId: 'project' in ctx && ctx.project ? ctx.project.id : null,
    userId: ctx.user.id,
    entity,
    entityId,
    action,
    summary: summary ?? null,
    data: (data ?? null) as never,
  });
}

export async function notify(userIds: (string | null | undefined)[], projectId: string | null, text: string, link?: string) {
  const ids = [...new Set(userIds.filter(Boolean) as string[])];
  if (ids.length === 0) return;
  await db.insert(notifications).values(ids.map((userId) => ({ userId, projectId, text, link: link ?? null })));
}
