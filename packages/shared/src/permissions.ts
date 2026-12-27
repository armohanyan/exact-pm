import type { Role, Side } from './enums';

/**
 * Menu / permission modules. The order of the 7 domains follows the spec:
 * Scope, Finance, Schedule, Resources, Risks, Stakeholders, Governance.
 */
export const MODULES = [
  'dashboard',
  'scope',
  'finance',
  'schedule',
  'resources',
  'risks',
  'stakeholders',
  'governance',
  'execution',
  'meetings',
  'tasks',
  'issues',
  'settings',
] as const;
export type Module = (typeof MODULES)[number];

export type Level = 'none' | 'view' | 'edit';
const rank: Record<Level, number> = { none: 0, view: 1, edit: 2 };

type Matrix = Partial<Record<Module, Level>>;
const ALL_EDIT: Matrix = Object.fromEntries(MODULES.map((m) => [m, 'edit'])) as Matrix;
const ALL_VIEW: Matrix = Object.fromEntries(MODULES.map((m) => [m, 'view'])) as Matrix;

/** Role → module access (Շ-5 … Շ-10, "Հասանելիություն ըստ աշխատակցի դերի"). */
export const ROLE_MATRIX: Record<Role, Matrix> = {
  pm: { ...ALL_EDIT },
  coordinator: { ...ALL_EDIT }, // Շ-8: full access, can enter data in every section
  director: { ...ALL_VIEW, governance: 'edit', meetings: 'edit', tasks: 'edit' },
  // Շ-7: site specialist works only with estimate (scope) and executed volumes; no dashboard
  site_engineer: { scope: 'view', execution: 'edit', tasks: 'view', issues: 'edit', schedule: 'view' },
  chief_engineer: { dashboard: 'view', scope: 'view', schedule: 'edit', resources: 'view', execution: 'edit', issues: 'edit', tasks: 'edit', meetings: 'view' },
  tech_supervisor: { scope: 'view', schedule: 'view', execution: 'edit', issues: 'edit', meetings: 'view', tasks: 'view' },
  client: { dashboard: 'view', scope: 'view', finance: 'view', schedule: 'view', execution: 'view', governance: 'view', issues: 'view', meetings: 'view' },
  procurement: { scope: 'view', resources: 'edit', schedule: 'view', tasks: 'view' },
  warehouse: { scope: 'view', resources: 'edit', tasks: 'view' },
  finance: { dashboard: 'view', scope: 'view', finance: 'edit', resources: 'view', tasks: 'view' },
  designer: { issues: 'edit', governance: 'view', tasks: 'view', meetings: 'view' },
  subcontractor: { scope: 'view', schedule: 'view', execution: 'edit', tasks: 'view', issues: 'view' },
  safety_officer: { execution: 'edit', issues: 'edit', tasks: 'view', meetings: 'view' },
};

/** Highest level across all of a member's roles (Շ-10: one person, several roles). */
export function moduleLevel(roles: readonly Role[], module: Module): Level {
  let best: Level = 'none';
  for (const r of roles) {
    const l = ROLE_MATRIX[r]?.[module] ?? 'none';
    if (rank[l] > rank[best]) best = l;
  }
  return best;
}

export const canView = (roles: readonly Role[], m: Module) => rank[moduleLevel(roles, m)] >= 1;
export const canEdit = (roles: readonly Role[], m: Module) => rank[moduleLevel(roles, m)] >= 2;

/** Approval rights are granted separately from entry rights (Շ-10). */
export const APPROVALS = ['act_check', 'act_approve', 'change_request', 'checklist', 'stock_issue', 'payment', 'estimate'] as const;
export type Approval = (typeof APPROVALS)[number];

/** Default approval rights per role, used when a member is added. Admins can change them per member. */
export const DEFAULT_APPROVALS: Partial<Record<Role, Approval[]>> = {
  pm: ['act_check', 'change_request', 'stock_issue', 'estimate', 'payment'],
  client: ['act_approve', 'change_request'],
  chief_engineer: ['act_check', 'stock_issue'],
  tech_supervisor: ['act_check', 'checklist'],
  finance: ['payment'],
};

/**
 * Money visibility.
 *  - Contract (estimate) prices: hidden from site staff unless explicitly opened per person (Շ-9).
 *  - Cost price (ինքնարժեք): only the contractor's own side ever sees it (Ֆ-6, Կղ-2, Կղ-7).
 */
export function priceVisibility(args: { roles: readonly Role[]; side: Side; canSeePrices?: boolean | null }) {
  const siteOnly = args.roles.every((r) => r === 'site_engineer' || r === 'subcontractor' || r === 'safety_officer');
  const contract = args.canSeePrices ?? !siteOnly;
  const cost = contract && args.side === 'contractor' && !args.roles.includes('client');
  return { contract, cost };
}
