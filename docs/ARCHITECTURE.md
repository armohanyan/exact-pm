# Exact PM — architecture & conventions

## Stack

| Layer | Choice | Why |
|---|---|---|
| Database | **PostgreSQL 17** (Docker) · embedded **PGlite** fallback for zero-setup dev | Relational, transactional money data, `numeric` precision, JSONB for snapshots |
| ORM | **Drizzle ORM** + drizzle-kit migrations | Type-safe SQL, thin, works with both pg and PGlite |
| API | **Fastify 5** + **zod** validation + JWT in httpOnly cookie (`@fastify/jwt`), argon2 password hashing | Fast, simple plugin model |
| Shared | `@exact/shared` — enums, role matrix, tier features, **calculation engine** (estimate, markups, CPM, EVM, cash flow, act form) | One source of truth for API and UI |
| Web | **React 19 + Vite + TypeScript**, **Tailwind CSS 4**, **TanStack Query**, React Router 7, **i18next** (hy/ru/en), Recharts, lucide icons, sonner toasts | Mainstream, productive, mobile-friendly |
| Excel | `exceljs` (import of BOQ/estimates, exports) | |
| PDF | Print-optimised HTML pages + browser "Save as PDF" (Armenian fonts render correctly) | |
| AI | Claude API (optional `ANTHROPIC_API_KEY`) for risk suggestions, with a built-in rules library fallback | Ռս-2 |

## Repository layout

```
packages/shared/src         enums, permissions, plans, calc/*
apps/api/src
  db/schema.ts              ALL tables (single schema file)
  db/client.ts              pg or PGlite
  lib/access.ts             projectGuard(module, level, feature) → req.ctx (roles, side, prices, plan)
  lib/projectData.ts        loadScope(), approvedQtyByItem(), settingsOf(), markupsOf(), nextNo()
  lib/audit.ts              audit(), notify()
  lib/http.ts               parse(zodSchema, data), HttpError helpers, zId/zDate/zMonth
  routes/<module>.ts        one Fastify plugin per module, registered in routes/index.ts
  seed/core.ts              orgs, users, projects, norm base, ARV-B BOQ + schedule
  seed/<module>.ts          module demo data (finance.ts, resources.ts, control.ts)
apps/web/src
  components/ui.tsx         UI kit: Button, Field, Input, Select, Card, PageHeader, Tabs, Badge, StatusBadge, Stat, Modal, Money, Progress, Loading, Empty, ErrorBox
  components/Gate.tsx       <Gate module=… feature=…> — permission + tier gate for a page
  lib/hooks.ts              useApi(path) (GET, cached by path), useAction(fn, {invalidate:[pathPrefix]})
  lib/format.ts             fmtMoney, fmtNum, fmtDate, fmtMonth, trafficClass …
  project/ProjectContext    useProject() → { project, access, base, can, has, canApprove, dataDate }
  modules/<name>/routes.tsx projectRoutes (relative to /p/:projectId) + orgRoutes
  modules/<name>/i18n.ts    the module's own i18n namespace { hy, ru, en }
```

## Rules every module follows

1. **API routes** live under `/api/projects/:projectId/<module>/…` and use
   `{ preHandler: projectGuard('<module>', 'view'|'edit', '<feature>?') }`, then `const ctx = ctxOf(req)`.
   Validate every body with `parse(z.object(...), req.body)`. Always filter by `ctx.project.id`.
2. **Money visibility** (Շ-9, Ֆ-6, Կղ-2): contract prices are hidden when `!ctx.prices.contract`; cost prices
   (ինքնարժեք: `costLabor/costMaterial/costMachine`, unit-rate cost parts, stock prices, daily labour cost, purchase prices)
   are hidden when `!ctx.prices.cost`. Null them server-side — never rely on the UI.
3. **Parties** (Կղ-*): contractor-side members (`ctx.side === 'contractor'` and `ctx.partyId`) see only work packages whose
   `partyId` is their party, other packages are passive/hidden; developer side sees everything.
4. **Tiers** (`ctx.has(feature)`): see `packages/shared/src/plans.ts`. Upgrading never deletes data.
5. **Approvals** are separate from entry rights: `assertApproval(ctx, 'act_approve')` etc.
6. Every state change that matters → `audit(ctx, entity, id, action, summary)`; notify people with `notify([...userIds], projectId, text, link)`.
7. **i18n**: every UI string through `t()`; module strings in `modules/<name>/i18n.ts` (hy is the primary language, also ru and en).
   Entered names (BOQ lines, etc.) are never translated.
8. **UI**: wrap pages in `<Gate>`, use the UI kit, tables use `className="tbl"` (`.num` for numbers), must be usable on a phone (Վ-6).
9. Requirement codes from the spec (e.g. `Ֆ-12`) go in comments next to the code that implements them.

## Data flow (spec: "Ինչպես են կապվում տիրույթները")

Scope (BOQ qty) → Finance (qty × frozen unit price → estimate, markups) → Schedule (one segment per BOQ line, user enters start/finish)
→ Resources (qty × norms, spread over segment dates) → Cash flow (cost & billing spread by month, delays, retention)
→ Execution (daily log costs, stock issues per package, monthly act from executed qty) → Dashboard (EVM, traffic lights)
→ Governance (change request → back to Scope → new estimate version & schedule rows).
