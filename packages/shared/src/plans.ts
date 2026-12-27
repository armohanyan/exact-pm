import type { Plan } from './enums';

/**
 * Feature gates by subscription tier (Հ-1 … Հ-8).
 * Upgrading never deletes data (Հ-8): gates only hide/lock features, the tables are the same for every tier.
 */
export const FEATURES = {
  /** Scope, norm base, estimate, schedule, planned cash flow — every tier (Հ-2). */
  planning: [1, 2, 3],
  /** Actual costs, actual dates, daily log costs (Հ-3). */
  actuals: [2, 3],
  /** Purchasing + warehouse receipts/issues (Հ-3: one warehouse in tier 2). */
  procurement: [2, 3],
  multiWarehouse: [3],
  /** Monthly acts and labour payments by package (Հ-4). */
  acts: [2, 3],
  /** Multi-step act approval: entry → two checks → client approval (tier 3); tier 2 has one approval (Հ-7). */
  actsMultiStep: [3],
  contracts: [2, 3],
  /** Quality/safety checklists. Tier 3 only; in tier 3 an unapproved checklist blocks the act (Վ-15). */
  quality: [3],
  risks: [3],
  stakeholders: [3],
  /** Tasks, meetings, defects & open questions registers (Հ-5). */
  registers: [3],
  changeRequests: [3],
  documents: [3],
  /** Programs & portfolio (Հ-6, Մ-1). */
  programs: [3],
  multiProject: [3],
  /** Developer vs contractor projects (Կղ-1). */
  developerProjects: [3],
} as const satisfies Record<string, readonly Plan[]>;

export type Feature = keyof typeof FEATURES;

export const hasFeature = (plan: number, feature: Feature): boolean =>
  (FEATURES[feature] as readonly number[]).includes(plan);

export const PLAN_LIMITS: Record<Plan, { projects: number }> = {
  1: { projects: 1 },
  2: { projects: 1 },
  3: { projects: Number.POSITIVE_INFINITY },
};

export const PLAN_PRICES_USD: Record<Plan, number> = { 1: 0, 2: 55, 3: 0 /* custom */ };
