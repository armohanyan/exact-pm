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
  lib/session.ts            issueSession(), loadSessionUser(), revokeSessions(), checkPassword() — sessions & passwords
  lib/http.ts               parse(zodSchema, data), HttpError helpers, zId/zDate/zMonth
  routes/<module>.ts        one Fastify plugin per module, registered in routes/index.ts
  seed/core.ts              orgs, users, projects, norm base, ARV-B BOQ + schedule
  seed/<module>.ts          module demo data (finance.ts, resources.ts, control.ts)
apps/web/src
  components/ui/            UI kit (import from '@/components/ui'), mobile-first:
    Button.tsx              Button, IconButton (aria-label required), focusRing
    Form.tsx                Field, Input, Textarea, Select, Checkbox, FormGrid (1 col on phones, N from sm)
    Layout.tsx              Card, PageHeader, Tabs, TableWrap (sideways scroll), Toolbar
    Display.tsx             Badge, StatusBadge, TrafficBadge, Stat, StatGrid, Money, Progress, PlanLocked
    Feedback.tsx            Spinner, Loading, Empty, ErrorBox
    Overlay.tsx             Modal (bottom sheet on phones), Drawer, Popover — focus trap, Escape, scroll lock
  components/Gate.tsx       <Gate module=… feature=…> — permission + tier gate for a page
  lib/hooks.ts              useApi(path) (GET, cached by path), useAction(fn, {invalidate, success, ns}), useModAction(ns, fn)
  lib/dom.ts                useMediaQuery, useBreakpoint, useDisclosure, useLockBodyScroll, useEscape, useClickOutside, useFocusTrap
  lib/format.ts             fmtMoney, fmtNum, fmtDate, fmtMonth, clamp01, trafficClass …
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
8. **UI**: wrap pages in `<Gate>`, use the UI kit (no hand-made buttons/inputs/modals), tables use `className="tbl"` (`.num` for numbers)
   inside `<TableWrap>`, form grids use `<FormGrid>`. Every page must work on a 360px phone, a tablet and a desktop (Վ-6):
   phone < 768 (drawer menu), tablet 768–1023 (icon rail), desktop ≥ 1024 (full sidebar).
9. Requirement codes from the spec (e.g. `Ֆ-12`) go in comments next to the code that implements them.

## Data flow (spec: "Ինչպես են կապվում տիրույթները")

Scope (BOQ qty) → Finance (qty × frozen unit price → estimate, markups) → Schedule (one segment per BOQ line, user enters start/finish)
→ Resources (qty × norms, spread over segment dates) → Cash flow (cost & billing spread by month, delays, retention)
→ Execution (daily log costs, stock issues per package, monthly act from executed qty) → Dashboard (EVM, traffic lights)
→ Governance (change request → back to Scope → new estimate version & schedule rows).

## Security

| Area | What is in place |
|---|---|
| Sessions | JWT in an httpOnly, SameSite=Lax cookie (Secure on HTTPS). The token carries only the user id and a `tokenVersion`; name, org and admin rights are re-read from the database on every request. A password change, a password reset by an admin, removed admin rights or "sign out everywhere" bump `tokenVersion` and end every older session. |
| Passwords | argon2; 8–200 characters; changing your own needs the current one. Login does the same work for an unknown email and a wrong password (no account enumeration). |
| Abuse | Global rate limit per user/IP (600/min), stricter on login/register/invite (20/min) and profile changes. Behind nginx set `TRUST_PROXY=1` (exactly one hop) so limits see the real client IP — only when the app port is not public. |
| CSRF | SameSite cookie + the API refuses POST/PUT/PATCH/DELETE whose `Origin` is not the app's own origin or in `WEB_ORIGIN`. |
| Headers | `@fastify/helmet`: strict CSP (`script-src 'self'`, no inline scripts, `frame-ancestors 'none'`), nosniff, referrer policy, HSTS on HTTPS. |
| Input | Every body/query is validated with zod; uploads are type-checked by content (PDF/PNG/JPEG/GIF/WebP signatures), renamed to random ids, and only images/PDF are shown inline (everything else downloads). |
| Data access | `projectGuard` + server-side price nulling (rules 1–3 above); never trust the UI. |
| Code | TypeScript `strict` + `noImplicitReturns`, `noUnused*`, `noImplicitOverride`; ESLint bans `any`, `eval` and `dangerouslySetInnerHTML`. `npm audit --omit=dev` must stay clean (transitive fixes live in root `overrides`). |
| Runtime | The Docker image runs as the unprivileged `node` user with a health check; `deploy/redeploy.sh` backs up the database before every deploy. |

Checks before a merge: `npm run check` (typecheck + lint + tests) and `npm run audit`.
