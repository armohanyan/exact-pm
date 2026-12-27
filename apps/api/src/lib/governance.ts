/**
 * Governance helpers (Կ-1 … Կ-10): change-request impact, delegation check, applying an approved request to
 * Scope / Finance / Schedule, close check, and the "waiting for my decision" list (dashboard).
 */
import { and, asc, eq, gte, inArray } from 'drizzle-orm';
import { diffDays, estimateTotals, round2, unitCost } from '@exact/shared';
import { db } from '../db/client';
import {
  boqItems,
  changeRequests,
  checklists,
  crLines,
  delegations,
  estimateVersions,
  issues,
  materials,
  projectMembers,
  scheduleSegments,
  unitRateMaterials,
  unitRates,
} from '../db/schema';
import type { ProjectCtx, ProjectRow } from './access';
import { markupsOf, nextNo, settingsOf } from './projectData';
import { createTask } from './tasks';

export type CrRow = typeof changeRequests.$inferSelect;
export type CrLineRow = typeof crLines.$inferSelect;
type BoqRow = typeof boqItems.$inferSelect;

export const todayISO = () => new Date().toISOString().slice(0, 10);

/** Frozen cost parts of a unit rate (labour, material, machinery) and its contract price. */
export async function ratePrices(project: ProjectRow, rateId: string) {
  const [r] = await db.select().from(unitRates).where(eq(unitRates.id, rateId));
  if (!r) return null;
  const mats = await db
    .select({ materialId: unitRateMaterials.materialId, norm: unitRateMaterials.norm, price: materials.price })
    .from(unitRateMaterials)
    .innerJoin(materials, eq(materials.id, unitRateMaterials.materialId))
    .where(eq(unitRateMaterials.rateId, rateId));
  const c = unitCost({ laborCost: r.laborCost, machineCost: r.machineCost, materials: mats, materialCostOverride: r.materialCostOverride }, settingsOf(project).materialFactor);
  return { rate: r, cost: c, contract: r.contractPrice };
}

export interface LineImpact {
  lineId: string | null;
  boqItemId: string | null;
  isNew: boolean;
  code: string | null;
  name: string | null;
  unit: string | null;
  oldQty: number;
  newQty: number;
  deltaQty: number;
  unitPrice: number | null; // contract unit price used
  unitCost: number | null; // cost price per unit used
  money: number; // Δ contract
  cost: number; // Δ cost price
  days: number; // approximate schedule impact
}

/**
 * Կ-6: impact before approval — money = Δqty × frozen contract unit price (and cost when visible),
 * days ≈ proportional extension of the line's segment duration; the request's days = max over lines.
 */
export async function computeImpact(project: ProjectRow, lines: Pick<CrLineRow, 'id' | 'boqItemId' | 'code' | 'name' | 'unit' | 'newQty' | 'unitPrice' | 'rateId'>[]) {
  const ids = lines.map((l) => l.boqItemId).filter(Boolean) as string[];
  const items = ids.length ? await db.select().from(boqItems).where(and(eq(boqItems.projectId, project.id), inArray(boqItems.id, ids))) : [];
  const segs = ids.length ? await db.select().from(scheduleSegments).where(inArray(scheduleSegments.boqItemId, ids)) : [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const out: LineImpact[] = [];
  for (const l of lines) {
    if (l.boqItemId) {
      const it = byId.get(l.boqItemId);
      if (!it) continue;
      const delta = Number(l.newQty) - Number(it.qty);
      const uc = it.costLabor == null && it.costMaterial == null && it.costMachine == null ? null : (it.costLabor ?? 0) + (it.costMaterial ?? 0) + (it.costMachine ?? 0);
      const s = segs.filter((g) => g.boqItemId === it.id && g.start && g.finish);
      let days = 0;
      if (s.length && Number(it.qty) > 0) {
        const start = s.map((g) => g.start!).sort()[0];
        const finish = s.map((g) => g.finish!).sort().at(-1)!;
        const duration = diffDays(finish, start) + 1;
        days = Math.round((duration * delta) / Number(it.qty));
      }
      out.push({
        lineId: l.id ?? null, boqItemId: it.id, isNew: false, code: it.code, name: it.name, unit: it.unit,
        oldQty: Number(it.qty), newQty: Number(l.newQty), deltaQty: delta,
        unitPrice: it.contractUnitPrice, unitCost: uc,
        money: round2(delta * (it.contractUnitPrice ?? 0)), cost: round2(delta * (uc ?? 0)), days,
      });
    } else {
      const rp = l.rateId ? await ratePrices(project, l.rateId) : null;
      const price = l.unitPrice ?? rp?.contract ?? null;
      const uc = rp ? rp.cost.total : null;
      out.push({
        lineId: l.id ?? null, boqItemId: null, isNew: true, code: l.code, name: l.name, unit: l.unit,
        oldQty: 0, newQty: Number(l.newQty), deltaQty: Number(l.newQty), unitPrice: price, unitCost: uc,
        money: round2(Number(l.newQty) * (price ?? 0)), cost: round2(Number(l.newQty) * (uc ?? 0)), days: 0,
      });
    }
  }
  const money = round2(out.reduce((a, x) => a + x.money, 0));
  const cost = round2(out.reduce((a, x) => a + x.cost, 0));
  const pos = out.map((x) => x.days).filter((d) => d > 0);
  const days = pos.length ? Math.max(...pos) : out.length ? Math.min(0, ...out.map((x) => x.days)) : 0;
  return { lines: out, money, cost, days };
}

/** The amount the approval limit is compared with — cost-only requests are measured in cost price (Կ-10). */
export const impactAmountFor = (type: string, impact: { money: number; cost: number }) => (type === 'cost_only' ? impact.cost : impact.money);

/**
 * Կ-2, Կ-8: who may decide a submitted request — a member with the `change_request` approval right, or a delegate with a
 * valid delegation (scope change_request, valid until ≥ today, |impact| ≤ max amount).
 */
export async function crAuthority(ctx: ProjectCtx, impactMoney: number): Promise<{ ok: boolean; delegationId: string | null; reason?: string }> {
  if (ctx.canApprove('change_request')) return { ok: true, delegationId: null };
  const rows = await db
    .select()
    .from(delegations)
    .where(and(eq(delegations.projectId, ctx.project.id), eq(delegations.toUserId, ctx.user.id), eq(delegations.scope, 'change_request'), gte(delegations.validUntil, todayISO())));
  if (!rows.length) return { ok: false, delegationId: null, reason: 'no_approval_right' };
  const fits = rows.find((d) => d.maxAmount == null || Math.abs(impactMoney) <= Number(d.maxAmount));
  if (!fits) return { ok: false, delegationId: null, reason: 'delegation_limit_exceeded' };
  return { ok: true, delegationId: fits.id };
}

/** Members holding a role (for notifications / task assignment). */
export async function membersWithRole(projectId: string, role: string) {
  const rows = await db.select().from(projectMembers).where(eq(projectMembers.projectId, projectId));
  return rows.filter((m) => (m.roles as string[]).includes(role));
}

/**
 * Կ-3, Կ-4, Կ-7: apply an approved request — scope lines change (existing: qty & approved qty, waits for date
 * re-confirmation; new: approved line + one segment without dates), a new estimate version is saved, and the PM gets a task.
 */
export async function applyChangeRequest(ctx: ProjectCtx, cr: CrRow) {
  const project = ctx.project;
  const lines = await db.select().from(crLines).where(eq(crLines.crId, cr.id));
  const affected: string[] = [];
  for (const l of lines) {
    if (l.applied) continue;
    if (l.boqItemId) {
      const [it] = await db.select().from(boqItems).where(and(eq(boqItems.id, l.boqItemId), eq(boqItems.projectId, project.id)));
      if (!it) continue;
      await db
        .update(boqItems)
        .set({ qty: l.newQty, approvedQty: l.newQty, status: 'approved', needsReschedule: true, updatedAt: new Date().toISOString() })
        .where(eq(boqItems.id, it.id));
      const segs = await db.select().from(scheduleSegments).where(eq(scheduleSegments.boqItemId, it.id));
      if (segs.length === 1) await db.update(scheduleSegments).set({ qty: l.newQty }).where(eq(scheduleSegments.id, segs[0].id));
      await db.update(crLines).set({ applied: true }).where(eq(crLines.id, l.id));
      affected.push(it.id);
    } else {
      const rp = l.rateId ? await ratePrices(project, l.rateId) : null;
      const maxOrder = await db.select({ s: boqItems.sortOrder }).from(boqItems).where(eq(boqItems.projectId, project.id)).orderBy(asc(boqItems.sortOrder));
      const [it] = await db
        .insert(boqItems)
        .values({
          projectId: project.id,
          packageId: l.packageId!,
          code: l.code ?? `CR${cr.no}`,
          name: l.name ?? cr.title,
          unit: l.unit ?? 'pcs',
          qty: l.newQty,
          rateId: l.rateId,
          contractUnitPrice: l.unitPrice ?? rp?.contract ?? null,
          costLabor: rp?.cost.labor ?? null,
          costMaterial: rp?.cost.material ?? null,
          costMachine: rp?.cost.machine ?? null,
          status: 'approved',
          approvedQty: l.newQty,
          needsReschedule: true,
          note: `CR-${cr.no}`,
          sortOrder: (maxOrder.at(-1)?.s ?? 0) + 1,
        })
        .returning();
      // Կ-7: a new line appears in the schedule without dates
      await db.insert(scheduleSegments).values({ projectId: project.id, boqItemId: it.id, qty: l.newQty, sortOrder: 9999 });
      await db.update(crLines).set({ applied: true, boqItemId: it.id }).where(eq(crLines.id, l.id));
      affected.push(it.id);
    }
  }
  // Կ-9: estimate version snapshot
  const all = await db.select().from(boqItems).where(eq(boqItems.projectId, project.id)).orderBy(asc(boqItems.sortOrder));
  const totals = estimateTotals(
    all.map((i) => ({
      id: i.id,
      qty: Number(i.qty),
      contractUnitPrice: i.contractUnitPrice,
      costUnit: i.costLabor == null && i.costMaterial == null && i.costMachine == null ? null : { labor: i.costLabor ?? 0, material: i.costMaterial ?? 0, machine: i.costMachine ?? 0 },
    })),
    markupsOf(project),
  );
  const no = await nextNo(estimateVersions, project.id);
  const [version] = await db
    .insert(estimateVersions)
    .values({
      projectId: project.id,
      no,
      label: `CR-${cr.no}`,
      reason: cr.title,
      changeRequestId: cr.id,
      snapshot: all.map((i) => ({
        id: i.id, packageId: i.packageId, code: i.code, name: i.name, unit: i.unit, qty: Number(i.qty), contractUnitPrice: i.contractUnitPrice,
        costLabor: i.costLabor, costMaterial: i.costMaterial, costMachine: i.costMachine, status: i.status,
      })),
      totals: { contract: totals.contract, cost: totals.cost, unpriced: totals.unpriced },
      createdBy: ctx.user.id,
    })
    .returning();
  // Կ-3: task for the PM to re-confirm the dates of the affected lines
  const pms = await membersWithRole(project.id, 'pm');
  const pm = pms.find((m) => m.userId === cr.requestedBy) ?? pms.find((m) => m.side !== 'contractor') ?? pms[0];
  const task = await createTask({
    projectId: project.id,
    group: 'office',
    title: `CR-${cr.no}: վերահաստատել ժամկետները (${affected.length})`,
    description: cr.title,
    assigneeId: pm?.userId ?? ctx.user.id,
    dueDate: addDaysISO(todayISO(), 7),
    priority: 'high',
    source: 'cr',
    sourceId: cr.id,
    createdBy: ctx.user.id,
  });
  return { affected, version, task };
}

const addDaysISO = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

/** Կ-5: a request closes only when every affected line has re-confirmed dates (scope, budget and schedule agree). */
export async function closeCheck(cr: CrRow) {
  const lines = await db.select().from(crLines).where(eq(crLines.crId, cr.id));
  const ids = lines.map((l) => l.boqItemId).filter(Boolean) as string[];
  const items: BoqRow[] = ids.length ? await db.select().from(boqItems).where(inArray(boqItems.id, ids)) : [];
  const segs = ids.length ? await db.select().from(scheduleSegments).where(inArray(scheduleSegments.boqItemId, ids)) : [];
  const missing: { boqItemId: string; code: string; name: string; reason: 'needs_reschedule' | 'no_dates' | 'not_applied' }[] = [];
  for (const l of lines) {
    if (!l.applied || !l.boqItemId) {
      missing.push({ boqItemId: l.boqItemId ?? '', code: l.code ?? '', name: l.name ?? '', reason: 'not_applied' });
      continue;
    }
    const it = items.find((i) => i.id === l.boqItemId);
    if (!it) continue;
    const s = segs.filter((g) => g.boqItemId === it.id);
    if (s.length === 0 || s.some((g) => !g.start || !g.finish)) missing.push({ boqItemId: it.id, code: it.code, name: it.name, reason: 'no_dates' });
    else if (it.needsReschedule) missing.push({ boqItemId: it.id, code: it.code, name: it.name, reason: 'needs_reschedule' });
  }
  return { canClose: missing.length === 0 && (cr.status === 'in_progress' || cr.status === 'approved'), missing };
}

export interface PendingDecision {
  type: 'change_request' | 'checklist' | 'rfi';
  id: string;
  title: string;
  date: string;
  link: string;
  amount?: number | null;
}

/**
 * Items waiting for the viewer's decision (dashboard "Սպասող հաստատումներ"): submitted change requests they may approve
 * (own right or valid delegation), quality checklists to approve, RFIs assigned to them.
 */
export async function pendingDecisions(ctx: ProjectCtx): Promise<PendingDecision[]> {
  const pid = ctx.project.id;
  const base = `/p/${pid}`;
  const out: PendingDecision[] = [];
  if (ctx.has('changeRequests')) {
    const crs = await db.select().from(changeRequests).where(and(eq(changeRequests.projectId, pid), eq(changeRequests.status, 'submitted')));
    for (const cr of crs) {
      const a = await crAuthority(ctx, cr.impactMoney);
      if (a.ok) out.push({ type: 'change_request', id: cr.id, title: `CR-${cr.no} ${cr.title}`, date: cr.createdAt.slice(0, 10), link: `${base}/governance/change-requests/${cr.id}`, amount: ctx.prices.contract ? cr.impactMoney : null });
    }
  }
  if (ctx.has('quality') && ctx.canApprove('checklist')) {
    const cls = await db.select().from(checklists).where(and(eq(checklists.projectId, pid), eq(checklists.kind, 'quality'), eq(checklists.status, 'submitted')));
    for (const c of cls) out.push({ type: 'checklist', id: c.id, title: c.name, date: c.date, link: `${base}/execution/checklists/${c.id}` });
  }
  if (ctx.has('registers')) {
    const rfis = await db.select().from(issues).where(and(eq(issues.projectId, pid), eq(issues.kind, 'rfi'), eq(issues.status, 'open'), eq(issues.ownerId, ctx.user.id)));
    for (const r of rfis) out.push({ type: 'rfi', id: r.id, title: `RFI #${r.no} ${r.title}`, date: r.dueDate ?? r.createdAt.slice(0, 10), link: `${base}/issues?id=${r.id}` });
  }
  return out;
}
