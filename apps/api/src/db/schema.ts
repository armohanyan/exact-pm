/**
 * Exact PM database schema (PostgreSQL, Drizzle ORM).
 * Everything starts from Scope: one BOQ line drives the estimate, schedule rows and resource demand.
 * Requirement codes from the spec are noted next to the fields that implement them.
 */
import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const id = () => uuid('id').primaryKey().defaultRandom();
const num = (name: string) => numeric(name, { precision: 20, scale: 4, mode: 'number' });
const money = (name: string) => numeric(name, { precision: 20, scale: 2, mode: 'number' });
const day = (name: string) => date(name, { mode: 'string' });
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'string' });
const createdAt = () => ts('created_at').notNull().defaultNow();
const updatedAt = () => ts('updated_at').notNull().defaultNow();

/* ───────────────────────────── Organizations, users, levels ───────────────────────────── */

export const organizations = pgTable('organizations', {
  id: id(),
  name: text('name').notNull(),
  plan: integer('plan').notNull().default(1), // Հ-1: 1 free, 2 monthly, 3 full
  baseCurrency: text('base_currency').notNull().default('AMD'),
  createdAt: createdAt(),
});

export const users = pgTable(
  'users',
  {
    id: id(),
    orgId: uuid('org_id').notNull().references(() => organizations.id),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    name: text('name').notNull(),
    title: text('title'),
    phone: text('phone'),
    locale: text('locale').notNull().default('hy'),
    isOrgAdmin: boolean('is_org_admin').notNull().default(false),
    primaryProjectId: uuid('primary_project_id'), // the "առաջնային նախագիծ" on the Dashboard (Վ-17)
    /** Bumped on password or admin-rights change: every session token issued before that stops working. */
    tokenVersion: integer('token_version').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('users_email_uq').on(sql`lower(${t.email})`)],
);

/** Program = several related projects, e.g. a complex of buildings (Մ-1, Մ-3). Portfolio = the whole organization. */
export const programs = pgTable('programs', {
  id: id(),
  orgId: uuid('org_id').notNull().references(() => organizations.id),
  code: text('code').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: createdAt(),
});

export interface ProjectSettings {
  materialFactor: number; // Ֆ-8
  overheadPct: number; // Ֆ-9
  profitPct: number;
  contingencyPct: number;
  vatPct: number;
  paymentDelayDays: number; // Ֆ-24
  retentionPct: number;
  advanceRecoveryPct: number;
  varianceThresholdPct: number; // Վ-10: above this a cause and corrective action are required
  autoWriteOff: boolean; // Ռ-8
  workdays: number[];
  holidays: string[];
}

export const projects = pgTable(
  'projects',
  {
    id: id(),
    orgId: uuid('org_id').notNull().references(() => organizations.id), // owner organization
    programId: uuid('program_id').references(() => programs.id), // null = standalone building in the portfolio (Մ-5)
    code: text('code').notNull(),
    name: text('name').notNull(),
    kind: text('kind').notNull().default('construction'), // Մ-8: construction | development
    buildingType: text('building_type'), // used by AI risk suggestions (Ռս-2)
    address: text('address'),
    region: text('region'),
    description: text('description'),
    currency: text('currency').notNull().default('AMD'),
    plannedStart: day('planned_start').notNull(),
    plannedFinish: day('planned_finish').notNull(),
    statusDate: day('status_date'), // data date; null = today
    status: text('status').notNull().default('active'), // planning | active | closed
    settings: jsonb('settings').$type<ProjectSettings>().notNull(),
    archived: boolean('archived').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('projects_org_idx').on(t.orgId)],
);

/**
 * Parties of a project (Կղ-*). In a development project the owner org is the developer and each contractor is a party.
 * In a construction project the owner org is the contractor; the client may be a party.
 * When a party's org also uses the platform and accepts the invitation, data is synchronized (Կղ-3, Կղ-9).
 */
export const projectParties = pgTable('project_parties', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  orgId: uuid('org_id').references(() => organizations.id),
  name: text('name').notNull(),
  side: text('side').notNull(), // developer | contractor | client | external
  inviteStatus: text('invite_status').notNull().default('none'), // none | invited | accepted (Կղ-9)
  inviteEmail: text('invite_email'),
  inviteToken: text('invite_token'),
  createdAt: createdAt(),
});

export const projectMembers = pgTable(
  'project_members',
  {
    id: id(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id),
    partyId: uuid('party_id').references(() => projectParties.id),
    side: text('side').notNull(), // developer | contractor | client | external — determines money visibility
    roles: jsonb('roles').$type<string[]>().notNull(), // Շ-10: several roles
    approvals: jsonb('approvals').$type<string[]>().notNull().default([]), // granted separately from entry rights
    canSeePrices: boolean('can_see_prices'), // Շ-9: null = role default
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('members_project_user_uq').on(t.projectId, t.userId)],
);

/** Ծ-6: Building → work package → work. A single-building project gets its building automatically. */
export const buildings = pgTable('buildings', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

/** Work packages are the sections of the BOQ — no separate WBS tree (Ծ-2). */
export const workPackages = pgTable('work_packages', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  buildingId: uuid('building_id').notNull().references(() => buildings.id),
  partyId: uuid('party_id').references(() => projectParties.id), // contractor responsible (development projects)
  code: text('code').notNull(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  plannedStart: day('planned_start'), // Ժ-7: dates on the whole package, lines inherit
  plannedFinish: day('planned_finish'),
});

/* ───────────────────────────── Norm base (Ֆ-1, Մ-7) ───────────────────────────── */

export const materials = pgTable('materials', {
  id: id(),
  orgId: uuid('org_id').notNull().references(() => organizations.id),
  code: text('code').notNull(),
  name: text('name').notNull(),
  unit: text('unit').notNull(),
  price: money('price').notNull().default(0), // Ֆ-10: one price in one place
  currency: text('currency').notNull().default('AMD'),
  updatedAt: updatedAt(),
});

export const unitRates = pgTable('unit_rates', {
  id: id(),
  orgId: uuid('org_id').notNull().references(() => organizations.id),
  projectId: uuid('project_id').references(() => projects.id), // Մ-7: project-specific price overrides org base
  code: text('code').notNull(),
  name: text('name').notNull(),
  unit: text('unit').notNull(),
  laborCost: money('labor_cost').notNull().default(0), // Ֆ-7
  machineCost: money('machine_cost').notNull().default(0),
  materialCostOverride: money('material_cost_override'),
  contractPrice: money('contract_price'), // Ֆ-6
  laborHours: num('labor_hours'), // man-hours per unit (Ֆ-1)
  machineHours: num('machine_hours'), // machine-hours per unit
  incomplete: boolean('incomplete').notNull().default(false), // Ֆ-17
  source: text('source'), // e.g. "import: Estimate_Block_B.xlsx"
  updatedAt: updatedAt(),
});

export const unitRateMaterials = pgTable('unit_rate_materials', {
  id: id(),
  rateId: uuid('rate_id').notNull().references(() => unitRates.id, { onDelete: 'cascade' }),
  materialId: uuid('material_id').notNull().references(() => materials.id),
  norm: num('norm').notNull(),
});

/* ───────────────────────────── Scope / BOQ (Ծ-*) ───────────────────────────── */

export const boqItems = pgTable(
  'boq_items',
  {
    id: id(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    packageId: uuid('package_id').notNull().references(() => workPackages.id),
    code: text('code').notNull(), // Ծ-9: same-name works differ by code and location
    name: text('name').notNull(),
    unit: text('unit').notNull(), // Ծ-8
    qty: num('qty').notNull().default(0),
    qtyFormula: text('qty_formula'), // Ծ-7: "217 × 1.1"
    floor: text('floor'), // Ծ-3
    location: text('location'),
    rateId: uuid('rate_id').references(() => unitRates.id),
    /** Frozen prices — changing the norm base never changes an approved estimate (Ֆ-5). */
    contractUnitPrice: money('contract_unit_price'),
    costLabor: money('cost_labor'),
    costMaterial: money('cost_material'),
    costMachine: money('cost_machine'),
    status: text('status').notNull().default('draft'), // draft | approved — approved qty changes only through a CR (Ծ-5)
    approvedQty: num('approved_qty'),
    needsReschedule: boolean('needs_reschedule').notNull().default(false), // Կ-7
    note: text('note'), // Ժ-8: e.g. "weather dependent"
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('boq_project_idx').on(t.projectId)],
);

/** Կ-9: estimate versions with a diff between them. */
export const estimateVersions = pgTable('estimate_versions', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  no: integer('no').notNull(),
  label: text('label').notNull(),
  reason: text('reason'),
  changeRequestId: uuid('change_request_id'),
  snapshot: jsonb('snapshot').$type<Array<Record<string, unknown>>>().notNull(),
  totals: jsonb('totals').$type<Record<string, unknown>>().notNull(),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
});

/* ───────────────────────────── Schedule (Ժ-*) ───────────────────────────── */

/** Ժ-1 one segment per BOQ line is created automatically; Ժ-5 a line may be split (e.g. per floor). */
export const scheduleSegments = pgTable(
  'schedule_segments',
  {
    id: id(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    boqItemId: uuid('boq_item_id').notNull().references(() => boqItems.id, { onDelete: 'cascade' }),
    label: text('label'),
    qty: num('qty').notNull().default(0),
    start: day('start'), // Ժ-2: the user enters only start and finish
    finish: day('finish'),
    actualStart: day('actual_start'),
    actualFinish: day('actual_finish'),
    hiddenForParties: jsonb('hidden_for_parties').$type<string[]>().notNull().default([]), // Կղ-6
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('seg_project_idx').on(t.projectId)],
);

export const scheduleDeps = pgTable('schedule_deps', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  fromId: uuid('from_id').notNull().references(() => scheduleSegments.id, { onDelete: 'cascade' }),
  toId: uuid('to_id').notNull().references(() => scheduleSegments.id, { onDelete: 'cascade' }),
  lagDays: integer('lag_days').notNull().default(0),
});

export const scheduleBaselines = pgTable('schedule_baselines', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  no: integer('no').notNull(),
  reason: text('reason'),
  snapshot: jsonb('snapshot').$type<Array<{ id: string; start: string | null; finish: string | null }>>().notNull(),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
});

/* ───────────────────────────── Resources (Ռ-*) ───────────────────────────── */

export const warehouses = pgTable('warehouses', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  location: text('location'),
});

export const purchaseOrders = pgTable('purchase_orders', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  no: text('no').notNull(),
  supplier: text('supplier').notNull(),
  status: text('status').notNull().default('draft'),
  orderDate: day('order_date').notNull(),
  expectedDate: day('expected_date'),
  warehouseId: uuid('warehouse_id').references(() => warehouses.id),
  currency: text('currency').notNull().default('AMD'),
  fxRate: num('fx_rate').notNull().default(1), // Ֆ-27: rate of the day stored with the transaction
  note: text('note'),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
});

export const poLines = pgTable('po_lines', {
  id: id(),
  poId: uuid('po_id').notNull().references(() => purchaseOrders.id, { onDelete: 'cascade' }),
  materialId: uuid('material_id').notNull().references(() => materials.id),
  packageId: uuid('package_id').references(() => workPackages.id),
  qty: num('qty').notNull(),
  unitPrice: money('unit_price').notNull(), // Ֆ-22: compared to estimate price when ordering
  receivedQty: num('received_qty').notNull().default(0),
  invoicedQty: num('invoiced_qty').notNull().default(0), // Ֆ-23
});

export const invoices = pgTable('invoices', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  poId: uuid('po_id').references(() => purchaseOrders.id),
  no: text('no').notNull(),
  supplier: text('supplier').notNull(),
  date: day('date').notNull(),
  currency: text('currency').notNull().default('AMD'),
  fxRate: num('fx_rate').notNull().default(1),
  lines: jsonb('lines').$type<Array<{ poLineId: string; qty: number; unitPrice: number }>>().notNull().default([]),
  amount: money('amount').notNull(),
  status: text('status').notNull().default('pending'), // pending | paid
  paidAt: day('paid_at'),
  createdAt: createdAt(),
});

/** Stock receipts and issues. An issue is always booked against a work package (Ռ-4) and becomes actual cost (Ռ-5). */
export const stockMoves = pgTable(
  'stock_moves',
  {
    id: id(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    warehouseId: uuid('warehouse_id').notNull().references(() => warehouses.id),
    materialId: uuid('material_id').notNull().references(() => materials.id),
    type: text('type').notNull(), // in | out | adjust
    qty: num('qty').notNull(),
    unitPrice: money('unit_price').notNull().default(0), // in project base currency
    date: day('date').notNull(),
    poLineId: uuid('po_line_id').references(() => poLines.id),
    packageId: uuid('package_id').references(() => workPackages.id),
    boqItemId: uuid('boq_item_id').references(() => boqItems.id),
    status: text('status').notNull().default('approved'), // pending | approved
    auto: boolean('auto').notNull().default(false), // Ռ-8 automatic write-off by norm
    note: text('note'),
    createdBy: uuid('created_by').references(() => users.id),
    approvedBy: uuid('approved_by').references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index('moves_project_idx').on(t.projectId)],
);

/** Վ-5 daily log: work, people, machinery, weather, obstacles, photos. */
export const dailyLogs = pgTable(
  'daily_logs',
  {
    id: id(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    date: day('date').notNull(),
    weather: text('weather'),
    temperature: integer('temperature'),
    notes: text('notes'),
    obstacles: text('obstacles'),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('daily_logs_uq').on(t.projectId, t.date)],
);

/** Ռ-7: labour and machinery cost recorded daily per work package. */
export const dailyLogEntries = pgTable('daily_log_entries', {
  id: id(),
  logId: uuid('log_id').notNull().references(() => dailyLogs.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  packageId: uuid('package_id').notNull().references(() => workPackages.id),
  boqItemId: uuid('boq_item_id').references(() => boqItems.id),
  kind: text('kind').notNull(), // labor | machine | work
  description: text('description'),
  count: integer('count'), // workers or machines
  hours: num('hours'),
  cost: money('cost').notNull().default(0),
  qty: num('qty'), // work done (informative; official quantities go through the monthly act)
});

/* ───────────────────────────── Finance: contracts, acts, payments, cash (Ֆ-11 … Ֆ-27) ───────────────────────────── */

export const fxRates = pgTable(
  'fx_rates',
  {
    id: id(),
    date: day('date').notNull(),
    currency: text('currency').notNull(),
    rate: num('rate').notNull(), // AMD per 1 unit
  },
  (t) => [uniqueIndex('fx_uq').on(t.date, t.currency)],
);

export const contracts = pgTable('contracts', {
  id: id(),
  orgId: uuid('org_id').notNull().references(() => organizations.id),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }), // Ֆ-13: project or program
  programId: uuid('program_id').references(() => programs.id),
  partyId: uuid('party_id').references(() => projectParties.id),
  no: text('no').notNull(),
  title: text('title').notNull(),
  counterparty: text('counterparty').notNull(),
  direction: text('direction').notNull(), // income (client pays us) | expense (we pay a contractor/supplier)
  value: money('value').notNull(),
  currency: text('currency').notNull().default('AMD'),
  fxRate: num('fx_rate').notNull().default(1),
  signedAt: day('signed_at'),
  advanceAmount: money('advance_amount').notNull().default(0),
  advanceRecoveryPct: num('advance_recovery_pct').notNull().default(0),
  retentionPct: num('retention_pct').notNull().default(0),
  paymentDelayDays: integer('payment_delay_days').notNull().default(30),
  packageIds: jsonb('package_ids').$type<string[]>().notNull().default([]),
  status: text('status').notNull().default('active'),
  createdAt: createdAt(),
});

/** Monthly act (կատարողական). */
export const acts = pgTable('acts', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  contractId: uuid('contract_id').references(() => contracts.id),
  partyId: uuid('party_id').references(() => projectParties.id),
  no: integer('no').notNull(),
  period: text('period').notNull(), // YYYY-MM
  status: text('status').notNull().default('draft'),
  steps: jsonb('steps')
    .$type<Array<{ step: 'submit' | 'check' | 'approve' | 'reject'; role: string; userId: string; at: string; comment?: string }>>()
    .notNull()
    .default([]),
  totals: jsonb('totals').$type<Record<string, number>>(), // frozen on approval
  otherDeductions: money('other_deductions').notNull().default(0),
  note: text('note'),
  createdBy: uuid('created_by').references(() => users.id),
  approvedAt: ts('approved_at'),
  createdAt: createdAt(),
});

export const actLines = pgTable('act_lines', {
  id: id(),
  actId: uuid('act_id').notNull().references(() => acts.id, { onDelete: 'cascade' }),
  boqItemId: uuid('boq_item_id').notNull().references(() => boqItems.id),
  qty: num('qty').notNull(),
  unitPrice: money('unit_price').notNull(), // contract price frozen at the time of the act
});

/** Ֆ-14: every transfer is linked to a specific contract and act. */
export const payments = pgTable('payments', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  contractId: uuid('contract_id').notNull().references(() => contracts.id),
  actId: uuid('act_id').references(() => acts.id),
  date: day('date').notNull(),
  amount: money('amount').notNull(),
  currency: text('currency').notNull().default('AMD'),
  fxRate: num('fx_rate').notNull().default(1),
  direction: text('direction').notNull(), // in | out
  kind: text('kind').notNull().default('act'), // advance | act | retention | other
  note: text('note'),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
});

/** Ֆ-25: other inflows/outflows — bank loans, sales, equity, overhead … planned or actual. */
export const cashEntries = pgTable('cash_entries', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  date: day('date').notNull(),
  direction: text('direction').notNull(), // in | out
  source: text('source').notNull(),
  amount: money('amount').notNull(),
  currency: text('currency').notNull().default('AMD'),
  fxRate: num('fx_rate').notNull().default(1),
  planned: boolean('planned').notNull().default(false),
  note: text('note'),
  createdAt: createdAt(),
});

/* ───────────────────────────── Governance (Կ-*), risks (Ռս-*), stakeholders (Շ-*) ───────────────────────────── */

export const changeRequests = pgTable('change_requests', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  no: integer('no').notNull(),
  title: text('title').notNull(),
  reason: text('reason'),
  type: text('type').notNull(), // Կ-10
  status: text('status').notNull().default('draft'),
  impactMoney: money('impact_money').notNull().default(0), // Կ-6 shown before approval
  impactDays: integer('impact_days').notNull().default(0),
  requestedBy: uuid('requested_by').references(() => users.id),
  decidedBy: uuid('decided_by').references(() => users.id),
  decidedAt: ts('decided_at'),
  decisionComment: text('decision_comment'),
  delegationId: uuid('delegation_id'),
  closedAt: ts('closed_at'),
  createdAt: createdAt(),
});

export const crLines = pgTable('cr_lines', {
  id: id(),
  crId: uuid('cr_id').notNull().references(() => changeRequests.id, { onDelete: 'cascade' }),
  boqItemId: uuid('boq_item_id').references(() => boqItems.id), // null → new BOQ line
  packageId: uuid('package_id').references(() => workPackages.id),
  code: text('code'),
  name: text('name'),
  unit: text('unit'),
  newQty: num('new_qty').notNull(),
  unitPrice: money('unit_price'),
  rateId: uuid('rate_id').references(() => unitRates.id),
  applied: boolean('applied').notNull().default(false),
});

/** Կ-8: who, for how long and up to what amount. */
export const delegations = pgTable('delegations', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  fromUserId: uuid('from_user_id').notNull().references(() => users.id),
  toUserId: uuid('to_user_id').notNull().references(() => users.id),
  scope: text('scope').notNull(), // change_request | act_approve
  validUntil: day('valid_until').notNull(),
  maxAmount: money('max_amount'),
  createdAt: createdAt(),
});

export const risks = pgTable('risks', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  category: text('category'),
  probability: integer('probability').notNull().default(3), // 1..5
  impactMoney: money('impact_money').notNull().default(0), // Ռս-4
  impactDays: integer('impact_days').notNull().default(0),
  ownerId: uuid('owner_id').references(() => users.id),
  responseType: text('response_type'), // avoid | mitigate | transfer | accept
  response: text('response'), // Ռս-1
  status: text('status').notNull().default('open'),
  source: text('source').notNull().default('manual'), // manual | ai (Ռս-3)
  taskId: uuid('task_id'), // Ռս-5
  createdAt: createdAt(),
});

export const stakeholders = pgTable('stakeholders', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  type: text('type').notNull(), // Շ-1
  organization: text('organization'),
  contact: text('contact'),
  relationship: text('relationship'), // Շ-2
  influence: integer('influence').notNull().default(3),
  interest: integer('interest').notNull().default(3),
  notes: text('notes'),
  createdAt: createdAt(),
});

/** Շ-2/Շ-3/Շ-4: reporting obligations become recurring tasks. */
export const stakeholderReports = pgTable('stakeholder_reports', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  stakeholderId: uuid('stakeholder_id').notNull().references(() => stakeholders.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  frequency: text('frequency').notNull(),
  ownerId: uuid('owner_id').references(() => users.id),
  nextDue: day('next_due').notNull(),
  taskId: uuid('task_id'),
});

/** Վ-12: two groups — site staff and office specialists. */
export const tasks = pgTable(
  'tasks',
  {
    id: id(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    group: text('group').notNull().default('office'),
    title: text('title').notNull(),
    description: text('description'),
    assigneeId: uuid('assignee_id').references(() => users.id),
    partyId: uuid('party_id').references(() => projectParties.id), // Կղ-3: tasks relating to a contractor
    dueDate: day('due_date'),
    status: text('status').notNull().default('todo'),
    priority: text('priority').notNull().default('normal'),
    source: text('source').notNull().default('manual'), // manual | risk | report | checklist | meeting | cr | issue
    sourceId: uuid('source_id'),
    recurrence: text('recurrence').notNull().default('none'),
    createdBy: uuid('created_by').references(() => users.id),
    completedAt: ts('completed_at'),
    createdAt: createdAt(),
  },
  (t) => [index('tasks_project_idx').on(t.projectId)],
);

/** Registers: defects, open questions, RFIs (Վ-8), safety violations, incidents. */
export const issues = pgTable(
  'issues',
  {
    id: id(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    no: integer('no').notNull(),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    floor: text('floor'),
    location: text('location'),
    packageId: uuid('package_id').references(() => workPackages.id),
    boqItemId: uuid('boq_item_id').references(() => boqItems.id),
    checklistId: uuid('checklist_id'),
    ownerId: uuid('owner_id').references(() => users.id),
    dueDate: day('due_date'),
    severity: text('severity').notNull().default('normal'), // normal | high | critical (life-threatening → stop work)
    status: text('status').notNull().default('open'),
    answer: text('answer'),
    answeredBy: uuid('answered_by').references(() => users.id),
    answeredAt: ts('answered_at'),
    cause: text('cause'), // incidents
    prevention: text('prevention'),
    meetingId: uuid('meeting_id'), // Վ-13: discussed at
    taskId: uuid('task_id'),
    raisedBy: uuid('raised_by').references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index('issues_project_idx').on(t.projectId)],
);

export const meetings = pgTable('meetings', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  no: integer('no').notNull(),
  title: text('title').notNull(),
  kind: text('kind').notNull().default('weekly'),
  date: day('date').notNull(),
  location: text('location'),
  attendees: jsonb('attendees').$type<string[]>().notNull().default([]),
  agenda: jsonb('agenda').$type<Array<{ text: string; issueId?: string; source?: string }>>().notNull().default([]), // Վ-11
  minutes: text('minutes'),
  decisions: jsonb('decisions').$type<Array<{ text: string; taskId?: string; ownerId?: string; dueDate?: string }>>().notNull().default([]),
  status: text('status').notNull().default('planned'), // planned | held
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
});

/** Templates are edited at organization level and apply to all projects. */
export const checklistTemplates = pgTable('checklist_templates', {
  id: id(),
  orgId: uuid('org_id').notNull().references(() => organizations.id),
  kind: text('kind').notNull(),
  name: text('name').notNull(),
  isGate: boolean('is_gate').notNull().default(false), // "փակող" — next work cannot start until approved
  items: jsonb('items').$type<string[]>().notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const checklists = pgTable('checklists', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  templateId: uuid('template_id').references(() => checklistTemplates.id),
  kind: text('kind').notNull(),
  name: text('name').notNull(),
  isGate: boolean('is_gate').notNull().default(false),
  packageId: uuid('package_id').references(() => workPackages.id),
  boqItemId: uuid('boq_item_id').references(() => boqItems.id),
  floor: text('floor'),
  section: text('section'),
  date: day('date').notNull(),
  status: text('status').notNull().default('draft'),
  responses: jsonb('responses')
    .$type<Array<{ text: string; answer: 'ok' | 'fail' | 'na' | null; note?: string; attachmentId?: string; issueId?: string }>>()
    .notNull(),
  filledBy: uuid('filled_by').references(() => users.id),
  approvedBy: uuid('approved_by').references(() => users.id),
  approvedAt: ts('approved_at'),
  createdAt: createdAt(),
});

/** Վ-7: only the current revision is shown on site; old ones stay in the archive. */
export const drawings = pgTable('drawings', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  title: text('title').notNull(),
  discipline: text('discipline'),
  createdAt: createdAt(),
});

export const drawingRevisions = pgTable('drawing_revisions', {
  id: id(),
  drawingId: uuid('drawing_id').notNull().references(() => drawings.id, { onDelete: 'cascade' }),
  rev: text('rev').notNull(),
  attachmentId: uuid('attachment_id'),
  isCurrent: boolean('is_current').notNull().default(true),
  note: text('note'),
  uploadedBy: uuid('uploaded_by').references(() => users.id),
  createdAt: createdAt(),
});

/** Optional documents (charter, RACI, lessons learned…) — may stay empty without blocking anything. */
export const projectDocuments = pgTable(
  'project_documents',
  {
    id: id(),
    projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    content: text('content').notNull().default(''),
    updatedBy: uuid('updated_by').references(() => users.id),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('docs_project_type_uq').on(t.projectId, t.type)],
);

/** Վ-10: deviations above the threshold need a cause and a corrective action. */
export const varianceExplanations = pgTable('variance_explanations', {
  id: id(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  period: text('period').notNull(),
  metric: text('metric').notNull(), // cost | schedule
  deviationPct: num('deviation_pct').notNull(),
  cause: text('cause').notNull(),
  action: text('action').notNull(),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: createdAt(),
});

/* ───────────────────────────── Cross-cutting ───────────────────────────── */

export const attachments = pgTable('attachments', {
  id: id(),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
  entity: text('entity').notNull(),
  entityId: uuid('entity_id'),
  fileName: text('file_name').notNull(),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  storageKey: text('storage_key').notNull(),
  uploadedBy: uuid('uploaded_by').references(() => users.id),
  createdAt: createdAt(),
});

export const notifications = pgTable('notifications', {
  id: id(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
  text: text('text').notNull(),
  link: text('link'),
  read: boolean('read').notNull().default(false),
  createdAt: createdAt(),
});

export const auditLog = pgTable(
  'audit_log',
  {
    id: id(),
    orgId: uuid('org_id'),
    projectId: uuid('project_id'),
    userId: uuid('user_id'),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    action: text('action').notNull(),
    summary: text('summary'),
    data: jsonb('data'),
    at: createdAt(),
  },
  (t) => [index('audit_project_idx').on(t.projectId)],
);
