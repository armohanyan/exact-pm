/** Core enumerations shared by API and web. Codes in comments refer to the requirements doc (e.g. Ծ-8, Ֆ-26). */

export const LOCALES = ['hy', 'ru', 'en'] as const; // Հ-11
export type Locale = (typeof LOCALES)[number];

export const CURRENCIES = ['AMD', 'USD', 'EUR', 'RUB'] as const; // Ֆ-26
export type Currency = (typeof CURRENCIES)[number];

/** Subscription tiers — Հ-1. 1 = free, 2 = monthly, 3 = full (developers & contractors). */
export const PLANS = [1, 2, 3] as const;
export type Plan = (typeof PLANS)[number];

/** Project kind — Մ-8 / Կղ-1. Only plan 3 may create developer projects. */
export const PROJECT_KINDS = ['construction', 'development'] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];

/** Which side of the project a member's organization is on — Կղ-2, Կղ-7. */
export const SIDES = ['developer', 'contractor', 'client', 'external'] as const;
export type Side = (typeof SIDES)[number];

/** Project roles — a member may hold several (Շ-10). */
export const ROLES = [
  'pm',
  'coordinator',
  'site_engineer',
  'chief_engineer',
  'tech_supervisor',
  'client',
  'procurement',
  'warehouse',
  'finance',
  'designer',
  'subcontractor',
  'safety_officer',
  'director',
] as const;
export type Role = (typeof ROLES)[number];

/** One list of units so m² / քմ never get written two ways — Ծ-8. */
export const UNITS = [
  'm', 'm2', 'm3', 't', 'kg', 'pcs', 'set', 'l', 'h', 'day', 'month', 'lump', 'km', 'kw', 'pt',
] as const;
export type Unit = (typeof UNITS)[number];

export const BOQ_STATUS = ['draft', 'approved'] as const;
export type BoqStatus = (typeof BOQ_STATUS)[number];

/** Change request types — Կ-10. */
export const CR_TYPES = ['cost_only', 'contract_budget', 'both', 'reserve'] as const;
export type CrType = (typeof CR_TYPES)[number];
export const CR_STATUS = ['draft', 'submitted', 'approved', 'rejected', 'in_progress', 'closed'] as const;
export type CrStatus = (typeof CR_STATUS)[number];

/** Monthly act (կատարողական) workflow. Plan 3: engineer → chief eng + tech supervisor check → client approves. Plan 2: one approval (Հ-7). */
export const ACT_STATUS = ['draft', 'submitted', 'checked', 'approved', 'rejected'] as const;
export type ActStatus = (typeof ACT_STATUS)[number];

export const CONTRACT_DIRECTIONS = ['income', 'expense'] as const; // income = we get paid (client contract), expense = we pay (subcontract)
export type ContractDirection = (typeof CONTRACT_DIRECTIONS)[number];

export const CASH_SOURCES = ['client_payment', 'loan', 'sales', 'equity', 'other_in', 'subcontract', 'materials', 'labor', 'machinery', 'overhead', 'other_out'] as const;
export type CashSource = (typeof CASH_SOURCES)[number];

export const TASK_GROUPS = ['site', 'office'] as const; // Վ-12
export type TaskGroup = (typeof TASK_GROUPS)[number];
export const TASK_STATUS = ['todo', 'in_progress', 'done', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUS)[number];
export const RECURRENCE = ['none', 'daily', 'weekly', 'biweekly', 'monthly', 'quarterly'] as const; // Շ-4
export type Recurrence = (typeof RECURRENCE)[number];

/** Registers of open items — defects, open questions, RFIs (Վ-8), safety violations, incidents. */
export const ISSUE_KINDS = ['defect', 'question', 'rfi', 'safety_violation', 'incident'] as const;
export type IssueKind = (typeof ISSUE_KINDS)[number];
export const ISSUE_STATUS = ['open', 'answered', 'closed'] as const;
export type IssueStatus = (typeof ISSUE_STATUS)[number];

export const CHECKLIST_KINDS = ['quality', 'safety_daily', 'safety_weekly'] as const;
export type ChecklistKind = (typeof CHECKLIST_KINDS)[number];
export const CHECKLIST_STATUS = ['draft', 'submitted', 'approved', 'returned'] as const;
export type ChecklistStatus = (typeof CHECKLIST_STATUS)[number];
export const CHECK_ANSWERS = ['ok', 'fail', 'na'] as const;
export type CheckAnswer = (typeof CHECK_ANSWERS)[number];

export const RISK_STATUS = ['proposed', 'open', 'mitigating', 'closed', 'rejected'] as const; // proposed = AI suggestion awaiting approval (Ռս-3)
export type RiskStatus = (typeof RISK_STATUS)[number];

export const STAKEHOLDER_TYPES = ['client', 'contractor', 'designer', 'authority', 'tech_supervisor', 'subcontractor', 'supplier', 'bank', 'other'] as const; // Շ-1
export type StakeholderType = (typeof STAKEHOLDER_TYPES)[number];

export const PO_STATUS = ['draft', 'ordered', 'partially_received', 'received', 'cancelled'] as const;
export type PoStatus = (typeof PO_STATUS)[number];

export const OPTIONAL_DOC_TYPES = [
  'charter', 'requirements', 'scope_inclusions', 'raci', 'communication_plan', 'procurement_strategy', 'decision_log', 'lessons_learned', 'closure_report',
] as const;
export type OptionalDocType = (typeof OPTIONAL_DOC_TYPES)[number];

export const WEATHER = ['sunny', 'cloudy', 'rain', 'snow', 'wind', 'frost', 'heat'] as const;
export type Weather = (typeof WEATHER)[number];
