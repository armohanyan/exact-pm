# Exact PM — MVP demo (pilot: Exact Management + Norma Construction)

## How to open
- **Offline, simplest:** double-click `index.html` (Chrome or Edge). No internet or install needed.
- Or run `node serve.js` in this folder and open http://localhost:5300
- Data is saved in the browser. **Before the meeting** click **"↺ Վերականգնել դեմո տվյալները"** at the bottom of the left menu to start clean.
- The **"Դիտել որպես"** switch (top right) changes the user. It shows roles, permissions and isolation between organizations live.

Demo project: **EXN-01 · Արևիկ Ռեզիդենս — Բլոկ Բ**. It is a 12-storey residential building, 2.0 bn ֏, started March 2026, and today's data date is 09.12.2026. Every number on the screens is calculated from the stored transactions (BOQ, baselines, progress entries, costs, stock movements). Nothing is hard-coded.

## Suggested flow (~20 min)

| # | Who (Դիտել որպես) | Where | What to show | PRD |
|---|---|---|---|---|
| 1 | Լիլիթ (PM, Exact) | Dashboard | Progress 34% vs plan 39%, SPI 0.86, CPI 0.91, forecast finish +37 days, critical works, overdue tasks, approvals, material shortages, S-curve. Change the period selector to an earlier month. | M09, AC-08 |
| 2 | PM | WBS և BOQ | 5-level WBS (2.1.1.1.1), auto codes, rolled-up totals. Two BOQ lines are pending (a facade price change and a new line). The approved values are not affected yet. Open a line to see its history. | M02 |
| 3 | PM | WBS և BOQ → Ներմուծել Excel | Download the "sample with errors" file, then import it. The screen lists every error by row and column (bad number, negative qty, missing parent, wrong unit, duplicate, unknown cost code). Only the valid rows are imported, as drafts. | FR-02.05, AC-03 |
| 4 | PM | Gantt | Critical path in red, baseline bars in grey, data-date line. Click **+ Կախվածություն**, try **A19 → A01**: it is rejected as circular. The bottom tables separate general delays from critical-path delays. | M03, AC-06 |
| 5 | Տիգրան (Site Engineer, Norma) | Dashboard → Cost | Money is hidden (🔒) and the Cost page is locked for this role. | US-01.03, M09 |
| 6 | Site Engineer | Կատարողական → + Գրանցել | Try 99999 m³: rejected (over the BOQ quantity). Try the same line with date 07.12: rejected as a duplicate. Submit a valid quantity. | M06, AC-07 |
| 7 | Գևորգ (Chief Engineer, Norma) | Կատարողական | Click **Հաստատել բոլորը**, go back to the Dashboard: EV, SPI and progress have updated. He cannot approve his own entries. | AC-07, AC-08 |
| 8 | Chief Engineer | Գնումներ → PR | Approve the urgent rebar PR-0010 (submitted by procurement). | M07 |
| 9 | Սամվել (Procurement) | Գնումներ → PR → Ստեղծել PO | Create the purchase orders. | M07 |
| 10 | Վարդան (Warehouse) | Գնումներ → PO → Գրանցել մուտք; Պահեստ → Ելքի հայտեր | Receive the goods. Approve the pending B30 issue. Create an issue of 5000 m³ and approve it: blocked, it would make the stock negative. | M07, AC-09 |
| 11 | any | Գնումներ → Հետագծելիություն | The full chain for one material: Requirement → PR → PO → Receipt → Issue → WBS, with dates, people and values. | AC-09 |
| 12 | Նարինե (Finance, Norma) | Բյուջե և ծախսեր | Budget vs Actual by cost code, actual cost = financial transactions + warehouse issues (a receipt is **not** a cost, so no double counting). Exact's internal management fee (CC-99) is invisible to Norma. Excel export. Corrections are made as storno entries, never by deleting. | M05, AC-10 |
| 13 | PM | WBS → Հաստատել; Բյուջե → Cost Baseline | Approve the facade price change, then create Cost Baseline #2 with a reason. Baseline #1 stays in the history. | AC-05, AC-13 |
| 14 | Chief Engineer → PM | Փաստաթղթեր | Act #18 goes through the sequential approval Chief Engineer → PM. Upload a new version (the old one is kept). The rejected facade offer is never shown as approved. | M08 |
| 15 | PM | Առաջադրանքներ | Kanban with drag and drop, overdue tasks highlighted. Under "Ժողովներ", record a meeting: each decision becomes a task with an owner and a due date. | M04 |
| 16 | PM | Հաշվետվություններ | Weekly report: the summary is written automatically. Click **PDF / Տպել** (Save as PDF) and **Excel**. There are also Progress, Cost, Schedule variance and Material reports. | M09, AC-14 |
| 17 | PM → Աննա (Org Admin) | Դերեր և իրավունքներ | The role × action matrix (the admin can edit it) and the isolation table showing who sees which project. Switch to a Norma user: Exact's internal project EX-07 disappears. | 3.2, 3.3, AC-01/02 |
| 18 | any | Audit Trail | Every approval and change, with the user, time and organization. Excel export. | AC-12 |

## What is demo-only (say so if asked)
- Runs in the browser with no server or database. Data is stored in the browser for the demo.
- There is no login: "Դիտել որպես" simulates the users. The real product needs authentication, a backend, a database, backups and a server-side permission check.
- Uploaded files are stored only up to 1.5 MB (demo). The seeded documents download as placeholder files.
- Schedule logic: Finish-to-Start only, one calendar (6-day week + Armenian holidays). Other links and lags are a later phase, as in the PRD.
- Armenian interface only (EN/RU later).
