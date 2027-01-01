/**
 * Helpers shared by the scope, norm-base and finance routes (owned by the Scope & Finance module).
 * Keeps party visibility (Կղ-7), price masking (Շ-9, Ֆ-6) and currency conversion (Ֆ-27) in one place.
 */
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { round2, unitCost, type UnitRateInput } from '@exact/shared';
import { db } from '../db/client';
import { type boqItems, contracts, fxRates, materials, projectParties, unitRateMaterials, unitRates, workPackages } from '../db/schema';
import type { ProjectCtx } from './access';
import { settingsOf } from './projectData';

export type BoqRow = typeof boqItems.$inferSelect;
export type PackageRow = typeof workPackages.$inferSelect;
export type ContractRow = typeof contracts.$inferSelect;
export type RateRow = typeof unitRates.$inferSelect;

export const CONTRACT_PRICE_KEYS = ['contractUnitPrice', 'contractAmount', 'contractPrice', 'unitPrice', 'amount', 'value'];
export const COST_KEYS = ['costLabor', 'costMaterial', 'costMachine', 'costUnit', 'costAmount', 'laborCost', 'machineCost', 'materialCost', 'materialCostOverride', 'costTotal'];

/**
 * Կղ-7 / ARCHITECTURE rule 3: contractor-side members see only packages of their own party.
 * Packages without a party belong to the project owner and stay visible.
 */
export function packageVisible(ctx: ProjectCtx, pkg: { partyId: string | null }) {
  if (ctx.side === 'contractor' && ctx.partyId && pkg.partyId && pkg.partyId !== ctx.partyId) return false;
  return true;
}

/** True when the viewer belongs to the organization that owns the project (sees owner-only data such as loans). */
export const isOwnerOrg = (ctx: ProjectCtx) => ctx.user.orgId === ctx.project.orgId;

/** Contract visibility: the owner organization sees all contracts, a party sees only contracts made with it. */
export function contractVisible(ctx: ProjectCtx, c: { partyId: string | null; orgId: string }) {
  if (isOwnerOrg(ctx) || c.orgId === ctx.user.orgId) return true;
  return !!ctx.partyId && c.partyId === ctx.partyId;
}

/**
 * Direction of a contract as seen by the viewer: a contract stored as "expense" by the developer
 * is "income" for the contractor that is the counterparty (one record on both sides, Կղ-10).
 */
export function directionFor(ctx: ProjectCtx, c: { orgId: string; direction: string }): 'income' | 'expense' {
  const own = c.orgId === ctx.user.orgId || (isOwnerOrg(ctx) && c.orgId === ctx.project.orgId);
  const d = c.direction === 'income' ? 'income' : 'expense';
  return own ? d : d === 'income' ? 'expense' : 'income';
}
export function paymentDirectionFor(ctx: ProjectCtx, c: { orgId: string }, stored: string): 'in' | 'out' {
  const own = c.orgId === ctx.user.orgId || (isOwnerOrg(ctx) && c.orgId === ctx.project.orgId);
  const d = stored === 'in' ? 'in' : 'out';
  return own ? d : d === 'in' ? 'out' : 'in';
}

/** Null out money fields the viewer may not see. Works on any plain object. */
export function mask<T extends Record<string, unknown>>(ctx: ProjectCtx, row: T, contractKeys: string[] = CONTRACT_PRICE_KEYS, costKeys: string[] = COST_KEYS): T {
  const out: Record<string, unknown> = { ...row };
  if (!ctx.prices.contract) for (const k of contractKeys) if (k in out) out[k] = null;
  if (!ctx.prices.cost) for (const k of costKeys) if (k in out) out[k] = null;
  return out as T;
}

/** Packages of the project with their building, filtered by party visibility. */
export async function visiblePackages(ctx: ProjectCtx) {
  const rows = await db.select().from(workPackages).where(eq(workPackages.projectId, ctx.project.id)).orderBy(asc(workPackages.sortOrder), asc(workPackages.code));
  return rows.filter((p) => packageVisible(ctx, p));
}

export async function partiesOf(projectId: string) {
  const rows = await db.select().from(projectParties).where(eq(projectParties.projectId, projectId));
  return rows.map(({ inviteToken: _t, ...p }) => p);
}

/* ───────────── Unit rates: material cost from norms (Ֆ-7, Ֆ-8, Ֆ-10) ───────────── */

export interface RateWithMaterials extends RateRow {
  materials: { materialId: string; norm: number; code: string; name: string; unit: string; price: number }[];
}

export async function loadRates(where: ReturnType<typeof and> | undefined): Promise<RateWithMaterials[]> {
  const rates = await db.select().from(unitRates).where(where).orderBy(asc(unitRates.code));
  if (!rates.length) return [];
  const mats = await db
    .select({ rateId: unitRateMaterials.rateId, materialId: unitRateMaterials.materialId, norm: unitRateMaterials.norm, code: materials.code, name: materials.name, unit: materials.unit, price: materials.price })
    .from(unitRateMaterials)
    .innerJoin(materials, eq(materials.id, unitRateMaterials.materialId))
    .where(inArray(unitRateMaterials.rateId, rates.map((r) => r.id)));
  return rates.map((r) => ({ ...r, materials: mats.filter((m) => m.rateId === r.id).map(({ rateId: _r, ...m }) => m) }));
}

export const rateInput = (r: RateWithMaterials): UnitRateInput => ({
  laborCost: r.laborCost,
  machineCost: r.machineCost,
  materials: r.materials.map((m) => ({ materialId: m.materialId, norm: m.norm, price: m.price })),
  materialCostOverride: r.materialCostOverride,
  contractPrice: r.contractPrice,
});

/** Frozen prices taken from a unit rate when it is selected on a BOQ line (Ֆ-2, Ֆ-5, Ֆ-8). */
export function frozenPrices(r: RateWithMaterials, materialFactor: number) {
  const c = unitCost(rateInput(r), materialFactor);
  return { contractUnitPrice: r.contractPrice ?? null, costLabor: c.labor, costMaterial: c.material, costMachine: c.machine };
}

/** Rates the viewer can pick for a project: own organization base + this project's overrides (Մ-7). */
export async function ratesForProject(ctx: ProjectCtx) {
  const all = await loadRates(and(eq(unitRates.orgId, ctx.user.orgId), or(isNull(unitRates.projectId), eq(unitRates.projectId, ctx.project.id))));
  // A project-specific rate overrides the org rate with the same code.
  const byCode = new Map<string, RateWithMaterials>();
  for (const r of all) {
    const prev = byCode.get(r.code);
    if (!prev || (r.projectId && !prev.projectId)) byCode.set(r.code, r);
  }
  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
}

export async function rateById(id: string) {
  const [r] = await loadRates(and(eq(unitRates.id, id)));
  return r ?? null;
}

export const materialFactorOf = (ctx: ProjectCtx) => settingsOf(ctx.project).materialFactor || 1;

/* ───────────── Currency (Ֆ-26, Ֆ-27) ───────────── */

/** Rate of the day (AMD per unit): latest known rate on or before the date. */
export async function fxRateOn(currency: string, date: string): Promise<number | null> {
  if (currency === 'AMD') return 1;
  const [r] = await db
    .select()
    .from(fxRates)
    .where(and(eq(fxRates.currency, currency), sql`${fxRates.date} <= ${date}`))
    .orderBy(desc(fxRates.date))
    .limit(1);
  if (r) return r.rate;
  const [first] = await db.select().from(fxRates).where(eq(fxRates.currency, currency)).orderBy(asc(fxRates.date)).limit(1);
  return first?.rate ?? null;
}

/**
 * Converts an amount stored with its own rate of the day (AMD per unit) into the project currency.
 * For AMD projects this is simply amount × rate.
 */
export function makeConverter(projectCurrency: string) {
  const cache = new Map<string, number | null>();
  return async (amount: number, currency: string, fxRate: number, date: string) => {
    if (currency === projectCurrency) return round2(amount);
    const amd = amount * (currency === 'AMD' ? 1 : fxRate || 1);
    if (projectCurrency === 'AMD') return round2(amd);
    const key = `${projectCurrency}:${date}`;
    if (!cache.has(key)) cache.set(key, await fxRateOn(projectCurrency, date));
    const base = cache.get(key);
    return round2(base ? amd / base : amd);
  };
}

export async function contractById(ctx: ProjectCtx, id: string) {
  const [c] = await db.select().from(contracts).where(and(eq(contracts.id, id), eq(contracts.projectId, ctx.project.id)));
  return c && contractVisible(ctx, c) ? c : null;
}

/** Content-Disposition header value for a UTF-8 file name. */
export const attachmentHeader = (name: string) => `attachment; filename="${name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`;

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** PATCH schema from a create schema: every field optional and no defaults (so absent fields are not reset). */
export function patchOf<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  const shape = Object.fromEntries(Object.entries(schema.shape).map(([k, v]) => [k, v instanceof z.ZodDefault ? (v.unwrap() as z.ZodType) : (v as z.ZodType)]));
  return z.object(shape).partial() as unknown as z.ZodObject<{ [K in keyof T]: z.ZodOptional<T[K] extends z.ZodDefault<infer I> ? I : T[K]> }>;
}
