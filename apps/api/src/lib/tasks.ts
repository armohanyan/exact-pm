/**
 * Tasks (Վ-12) — shared helpers used by registers, meetings, checklists, risks (Ռս-5), stakeholders (Շ-3, Շ-4),
 * change requests (Կ-3) and the dashboard.
 */
import { and, asc, eq, inArray, isNotNull, lt } from 'drizzle-orm';
import { addDays, type Recurrence } from '@exact/shared';
import { db } from '../db/client';
import { projectMembers, stakeholderReports, tasks } from '../db/schema';

export type TaskRow = typeof tasks.$inferSelect;
export type TaskInsert = typeof tasks.$inferInsert;

/**
 * For PATCH bodies parsed with `schema.partial()`: zod still fills defaults for missing keys, so keep only the keys the
 * client actually sent.
 */
export function onlyPresent<T extends Record<string, unknown>>(parsed: T, raw: unknown): Partial<T> {
  const keys = new Set(Object.keys((raw ?? {}) as object));
  return Object.fromEntries(Object.entries(parsed).filter(([k]) => keys.has(k))) as Partial<T>;
}

/** Open = not done and not cancelled. */
export const OPEN_TASK_STATUSES = ['todo', 'in_progress'];

/**
 * Create a task. If no party is given and the assignee is a contractor-side member, the task is linked to the
 * assignee's party so contractor staff see it (Կղ-3).
 */
export async function createTask(values: TaskInsert): Promise<TaskRow> {
  const v = { ...values };
  if (v.partyId === undefined && v.assigneeId) {
    const [m] = await db
      .select({ partyId: projectMembers.partyId, side: projectMembers.side })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, v.projectId), eq(projectMembers.userId, v.assigneeId)));
    v.partyId = m && m.side === 'contractor' ? m.partyId : null;
  }
  const [t] = await db.insert(tasks).values(v).returning();
  return t;
}

/** Next due date of a recurring task (Շ-4). */
export function nextOccurrence(date: string, recurrence: Recurrence | string): string | null {
  switch (recurrence) {
    case 'daily':
      return addDays(date, 1);
    case 'weekly':
      return addDays(date, 7);
    case 'biweekly':
      return addDays(date, 14);
    case 'monthly':
    case 'quarterly': {
      const months = recurrence === 'monthly' ? 1 : 3;
      const [y, m, d] = date.split('-').map(Number);
      const target = new Date(Date.UTC(y, m - 1 + months, 1));
      const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
      target.setUTCDate(Math.min(d, last));
      return target.toISOString().slice(0, 10);
    }
    default:
      return null;
  }
}

/**
 * Mark a task done. A recurring task creates its next occurrence (Շ-4); a stakeholder report task moves the
 * report's next due date and stays linked (Շ-3). Returns the completed task and the next one (if any).
 */
export async function completeTask(task: TaskRow, userId: string, today: string): Promise<{ task: TaskRow; next: TaskRow | null }> {
  const [done] = await db.update(tasks).set({ status: 'done', completedAt: new Date().toISOString() }).where(eq(tasks.id, task.id)).returning();
  let next: TaskRow | null = null;
  if (task.recurrence && task.recurrence !== 'none') {
    const due = nextOccurrence(task.dueDate ?? today, task.recurrence);
    if (due) {
      next = await createTask({
        projectId: task.projectId,
        group: task.group,
        title: task.title,
        description: task.description,
        assigneeId: task.assigneeId,
        partyId: task.partyId,
        dueDate: due,
        priority: task.priority,
        source: task.source,
        sourceId: task.sourceId,
        recurrence: task.recurrence,
        createdBy: userId,
      });
      if (task.source === 'report' && task.sourceId) {
        await db.update(stakeholderReports).set({ nextDue: due, taskId: next.id }).where(eq(stakeholderReports.id, task.sourceId));
      }
    }
  }
  return { task: done, next };
}

/** Open tasks whose due date is before the data date (dashboard, Վ-12). */
export async function overdueTasks(projectId: string, dataDate: string): Promise<TaskRow[]> {
  return db
    .select()
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), inArray(tasks.status, OPEN_TASK_STATUSES), isNotNull(tasks.dueDate), lt(tasks.dueDate, dataDate)))
    .orderBy(asc(tasks.dueDate));
}
