# Exact PM

Construction project management platform for the project manager — scope, estimate, schedule, resources, cash flow,
quality, risks, stakeholders and governance in one place. The sections follow the 7 PMBOK 8 performance domains and all
of them meet in the **work package**.

> Landing page: https://armohanyan.github.io/exact-pm/landing/ · old static demo: https://armohanyan.github.io/exact-pm/ (published from the `gh-pages` branch)
>
> Status: pre-release (pilot: Exact Management + Norma Construction). The coming-soon landing page lives in [`apps/landing`](apps/landing/index.html).
> The original static demo of 09.12.2026 is kept in [`legacy-demo/`](legacy-demo/).

## What's inside

| | |
|---|---|
| **Levels** | Portfolio › Program › Project, always visible at the top (Մ-1…Մ-5); program/portfolio numbers are computed from projects, worst deviation first |
| **Tiers** | 1 free (plan only), 2 monthly (plan + actuals, one warehouse, one-step act), 3 full (multi-project, developer & contractor, registers, checklists, change requests). Upgrading never loses data |
| **Sides** | Development projects with several contractors; contractors see their own cost price, developers only contract values; schedules/acts/tasks synchronized by invitation (Կղ-*) |
| **Scope** | BOQ by building › package › line with quantity formula, unit list, Excel import/export feeding the norm base |
| **Finance** | Norm base (labour / material / machinery, man- & machine-hours), estimate with markups chain, versions & diff, contracts, payments with FX, cash flow (delays, retention, loans, sales) |
| **Schedule** | Same lines as the BOQ, only start/finish entered, splits per floor, package dates, optional links + critical path, baselines |
| **Resources** | Demand by month from norms × dates, purchase orders with price warnings, multi-warehouse stock, issues only against a work package, 3-way invoice match, daily log |
| **Execution** | Monthly act in the familiar Excel layout (contract · this month · since start · remainder), multi-step approval, quality gate, print to PDF / Excel |
| **Control** | Quality & safety checklists (approved templates), defects, RFIs, incidents, meetings with automatic agendas, site/office tasks with recurrence |
| **Governance** | Change requests with impact (money & days) → BOQ → estimate version → schedule re-confirmation; delegations; optional documents; drawings with current revision |
| **Risks & stakeholders** | Risk register with heat map, AI suggestions (Claude) accepted by a human, response → task; stakeholder reports → recurring tasks |
| **Dashboard** | "Are we late?" and "how much did we spend vs plan?" in plain words and colours (≤5% green, 5–10% yellow, >10% red), S-curve, cash flow this/next month, late & critical works, overdue tasks, pending decisions, price overruns, quality & safety |
| **Languages / currencies** | Armenian, Russian, English (UI and printed forms) · AMD, USD, EUR, RUB with the day's rate |

## Stack

TypeScript monorepo — **PostgreSQL 17 + Drizzle ORM**, **Fastify 5** API (zod validation, JWT httpOnly cookie, argon2),
**React 19 + Vite + Tailwind CSS 4 + TanStack Query + i18next + Recharts**, shared calculation engine in `packages/shared`.
Details and conventions: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```
apps/api       Fastify API, Drizzle schema & migrations, demo seed, tests
apps/web       React web app (mobile-friendly)
apps/landing   Static coming-soon landing page (hy/ru/en)
packages/shared  Enums, role matrix, tier features, calculation engine (+ unit tests)
```

## Run locally

Requirements: Node.js 22+.

```powershell
npm install
npm run seed      # creates the database and loads the demo data
npm run dev       # API on :4000, web on :5173
```

Open http://localhost:5173 and use one of the demo logins on the sign-in page (password `Demo1234!`):

| Login | Who |
|---|---|
| anna@exact.am | Org admin of Exact Management (developer) — portfolio view |
| lilit@exact.am | Project manager, developer side |
| aram@exact.am | Client / director — approves acts and change requests |
| ruben@norma.am | Contractor's PM (Norma Construction) — sees cost prices |
| gevorg@norma.am / tigran@norma.am | Chief engineer / site engineer (site engineer sees no prices, no dashboard) |
| edgar@techcontrol.am | Technical supervisor — checks acts, approves checklists |
| ani@gic.am | Designer — answers RFIs |
| levon@varpet.am / davit@renovate.am | Tier 2 and tier 1 organizations |

**Database.** With no `DATABASE_URL` the API uses an embedded PostgreSQL (PGlite) stored in `apps/api/.data` — nothing to install.
For a real PostgreSQL server:

```powershell
docker compose up -d db
```

```powershell
$env:DATABASE_URL="postgres://exact:exact@localhost:5432/exact_pm"; npm run seed; npm run dev
```

(or put `DATABASE_URL` in `apps/api/.env`, see `.env.example`). Migrations run automatically on API start.

**AI risk suggestions** use Claude when `ANTHROPIC_API_KEY` is set in `apps/api/.env`; otherwise a built-in risk library is used.

## Tests & checks

```powershell
npm run check     # typecheck + lint + tests
```

```powershell
npm run typecheck
```

```powershell
npm run lint
```

```powershell
npm test          # shared engine unit tests + API integration tests (run `npm run seed` first)
```

## Production

```powershell
docker build -t exact-pm .
```

```powershell
docker run -p 4000:4000 -e DATABASE_URL=postgres://… -e JWT_SECRET=<long-random> -v exactpm-data:/data exact-pm
```

One container serves the API and the built web app on port 4000 (running as a non-root user); uploads are stored in `/data`.

**Server redeploy** (pull from git → database backup → rebuild → restart → health check):

```bash
/srv/exact-pm/deploy/redeploy.sh            # or: redeploy.sh <branch>
```

Backups go to `/srv/exact-pm-backups` (newest 14 kept). Behind a reverse proxy over HTTPS set `COOKIE_SECURE=true`,
`WEB_ORIGIN=https://your.domain`, `APP_BIND=127.0.0.1` and `TRUST_PROXY=1` (one proxy hop; `true` would let clients fake their IP via X-Forwarded-For) in `deploy/.env`.
The landing page is static — host `apps/landing/` on any static host (e.g. GitHub Pages).

## Known limits of v1

- Email delivery (invitations, notifications) is not wired: invitation links are shown to the inviter to share.
- Offline mode is not included (spec: not required, also in phase 2).
- Billing for tiers is not integrated — the tier is switched in Organization settings.
- Program/portfolio rollups add projects in different currencies without conversion (flagged on screen).
