/**
 * Finance demo data: exchange rates, contracts, approved monthly acts with frozen totals, payments,
 * developer cash entries (loans, sales, equity) and estimate versions.
 * ARV-B is about 10% behind plan at the status date 2026-12-27; a December act waits for checks.
 */
import { and, asc, eq } from 'drizzle-orm';
import { addDays, applyMarkups, computeAct, monthEnd, monthRange, round2, sum, type ActLineInput, type ProjectMarkups } from '@exact/shared';
import { db } from '../db/client';
import {
  actLines,
  acts,
  boqItems,
  buildings,
  cashEntries,
  contracts,
  estimateVersions,
  fxRates,
  payments,
  projectParties,
  projects,
  scheduleSegments,
  unitRates,
  workPackages,
} from '../db/schema';
import { frozenPrices, loadRates } from '../lib/financeLib';
import { DEFAULT_SETTINGS } from '../lib/projectData';
import { currentSnapshot, snapshotTotals, type SnapshotLine } from '../lib/scopeLib';
import type { SeedCtx } from './core';

type Step = (typeof acts.$inferSelect)['steps'][number];

const FX: [string, number, number, number][] = [
  // date, USD, EUR, RUB (AMD per unit)
  ['2026-01-05', 392.1, 425.3, 4.85],
  ['2026-02-20', 391.4, 426.8, 4.88],
  ['2026-03-02', 390.2, 428.1, 4.9],
  ['2026-06-01', 388.4, 432.6, 4.75],
  ['2026-09-01', 387.1, 437.9, 4.7],
  ['2026-10-15', 386.3, 440.2, 4.65],
  ['2026-11-20', 385.2, 442.4, 4.6],
  ['2026-12-01', 385.0, 441.1, 4.62],
  ['2026-12-25', 384.3, 443.0, 4.6],
];

async function projectRow(id: string) {
  const [p] = await db.select().from(projects).where(eq(projects.id, id));
  return p;
}
const markupsFor = (p: typeof projects.$inferSelect): ProjectMarkups => {
  const s = { ...DEFAULT_SETTINGS, ...p.settings };
  return { materialFactor: s.materialFactor, overheadPct: s.overheadPct, profitPct: s.profitPct, contingencyPct: s.contingencyPct, vatPct: s.vatPct };
};

async function scopeItems(projectId: string) {
  return db
    .select({ item: boqItems, pkg: workPackages, building: buildings })
    .from(boqItems)
    .innerJoin(workPackages, eq(workPackages.id, boqItems.packageId))
    .innerJoin(buildings, eq(buildings.id, workPackages.buildingId))
    .where(eq(boqItems.projectId, projectId))
    .orderBy(asc(workPackages.sortOrder), asc(boqItems.sortOrder));
}

const nextMonth = (mk: string) => monthRange(`${mk}-01`, addDays(monthEnd(mk), 1))[1];

/**
 * Inserts approved acts month by month: quantities per BOQ code, computeAct with the contract's deductions,
 * frozen totals and the 4-step trail (Կատարողականի ձևը, Վ-15/16).
 */
async function insertActs(args: {
  projectId: string;
  contract: typeof contracts.$inferSelect;
  partyId: string;
  markups: ProjectMarkups;
  advanceBase: number;
  months: string[];
  qtyByMonth: Map<string, Map<string, number>>; // month → code → qty
  steps: (month: string) => Step[];
  createdBy: string;
  startNo: number;
  draftMonth?: { month: string; status: 'draft' | 'submitted'; steps: Step[] };
}) {
  const rows = await scopeItems(args.projectId);
  const byCode = new Map(rows.map((r) => [r.item.code, r]));
  const cum = new Map<string, number>();
  let recovered = 0;
  let no = args.startNo;
  const out: { id: string; month: string; payable: number; approvedAt: string }[] = [];
  const all = [...args.months, ...(args.draftMonth ? [args.draftMonth.month] : [])];
  for (const m of all) {
    const isDraft = args.draftMonth?.month === m;
    const q = args.qtyByMonth.get(m) ?? new Map();
    const input: ActLineInput[] = [...q.entries()].map(([code, qty]) => {
      const r = byCode.get(code)!;
      return {
        boqItemId: r.item.id,
        code,
        name: r.item.name,
        unit: r.item.unit,
        building: r.building.name,
        workPackage: `${r.pkg.code} ${r.pkg.name}`,
        contractQty: r.item.qty,
        unitPrice: r.item.contractUnitPrice ?? 0,
        prevQty: cum.get(code) ?? 0,
        currentQty: qty,
      };
    });
    const res = computeAct(input, args.markups, {
      advanceRecoveryPct: Number(args.contract.advanceRecoveryPct),
      advanceRemaining: Math.max(0, args.advanceBase - recovered),
      retentionPct: Number(args.contract.retentionPct),
      other: 0,
    });
    if (res.overContract.length) throw new Error(`seed act over contract: ${m}`);
    const approvedAt = `${nextMonth(m)}-08T11:30:00.000Z`;
    const [a] = await db
      .insert(acts)
      .values({
        projectId: args.projectId,
        contractId: args.contract.id,
        partyId: args.partyId,
        no: no++,
        period: m,
        status: isDraft ? args.draftMonth!.status : 'approved',
        steps: isDraft ? args.draftMonth!.steps : args.steps(m),
        totals: isDraft ? null : (res.totals as unknown as Record<string, number>),
        createdBy: args.createdBy,
        approvedAt: isDraft ? null : approvedAt,
        createdAt: `${nextMonth(m)}-02T09:00:00.000Z`,
      })
      .returning();
    if (input.length) await db.insert(actLines).values(input.map((l) => ({ actId: a.id, boqItemId: l.boqItemId, qty: l.currentQty, unitPrice: l.unitPrice })));
    if (!isDraft) {
      for (const l of input) cum.set(l.code, (cum.get(l.code) ?? 0) + l.currentQty);
      recovered += res.totals.advance;
      out.push({ id: a.id, month: m, payable: res.totals.payable, approvedAt });
    }
  }
  return out;
}

/** Spreads `total` over `months` with slightly varying weights; the last month takes the rounding remainder. */
function spread(total: number, months: string[], integer = false) {
  const w = months.map((_, i) => 1 + 0.18 * ((i * 7) % 3));
  const ws = sum(w);
  const out: number[] = [];
  let acc = 0;
  months.forEach((_, i) => {
    let v = i === months.length - 1 ? total - acc : (total * w[i]) / ws;
    v = integer ? Math.round(v) : round2(v);
    acc += v;
    out.push(v);
  });
  return out;
}

export async function seedFinance(ctx: SeedCtx): Promise<void> {
  /* ── Exchange rates (Ֆ-26, Ֆ-27) ── */
  for (const [date, usd, eur, rub] of FX) {
    await db.insert(fxRates).values([
      { date, currency: 'USD', rate: usd },
      { date, currency: 'EUR', rate: eur },
      { date, currency: 'RUB', rate: rub },
    ]);
  }
  const fxOn = (cur: 'USD' | 'EUR', date: string) => {
    const r = FX.filter(([d]) => d <= date).at(-1) ?? FX[0];
    return cur === 'USD' ? r[1] : r[2];
  };

  /* ════════════════ ARV-B (development project, tier 3) ════════════════ */
  const arvB = await projectRow(ctx.projects.arvB);
  const mk = markupsFor(arvB);
  const factor = applyMarkups(1_000_000, mk).total / 1_000_000;
  const items = await scopeItems(arvB.id);
  const valueOf = (pred: (code: string, pkgCode: string) => boolean) =>
    round2(sum(items.filter((r) => r.item.status === 'approved' && pred(r.item.code, r.pkg.code)).map((r) => r.item.qty * (r.item.contractUnitPrice ?? 0))) * factor);

  const normaValue = Math.round(valueOf((_c, p) => p !== 'WP-07') / 1000) * 1000;
  const normaAdvance = Math.round((normaValue * 0.1) / 1000) * 1000;
  const [cNorma] = await db
    .insert(contracts)
    .values({
      orgId: ctx.orgs.exact, projectId: arvB.id, programId: arvB.programId, partyId: ctx.parties.norma, no: 'ՊԿ-2026/014',
      title: 'Գլխավոր կապալ — Բլոկ Բ (բացի ճակատից)', counterparty: 'Norma Construction ՍՊԸ', direction: 'expense',
      value: normaValue, currency: 'AMD', fxRate: 1, signedAt: '2026-02-20', advanceAmount: normaAdvance, advanceRecoveryPct: 20, retentionPct: 5, paymentDelayDays: 30,
      packageIds: Object.entries(ctx.packages).filter(([c]) => c !== 'WP-07').map(([, id]) => id),
    })
    .returning();
  const eurRate = fxOn('EUR', '2026-10-15');
  const facadeValueEur = Math.round(valueOf((_c, p) => p === 'WP-07') / eurRate / 100) * 100;
  const [cFacade] = await db
    .insert(contracts)
    .values({
      orgId: ctx.orgs.exact, projectId: arvB.id, programId: arvB.programId, partyId: ctx.parties.facade, no: 'ՊԿ-2026/031',
      title: 'Ճակատային համակարգ, դռներ և պատուհաններ', counterparty: 'Ֆասադ Պրո ՍՊԸ', direction: 'expense',
      value: facadeValueEur, currency: 'EUR', fxRate: eurRate, signedAt: '2026-10-15', advanceAmount: Math.round(facadeValueEur * 0.15), advanceRecoveryPct: 15, retentionPct: 5, paymentDelayDays: 45,
      packageIds: [ctx.packages['WP-07']],
    })
    .returning();

  // Monthly progress for Norma (Mar … Nov) → ~10% behind plan at the status date.
  const MONTHS = monthRange('2026-03-01', '2026-11-30');
  const qtyOf = (code: string) => items.find((r) => r.item.code === code)!.item.qty;
  const progress: [code: string, months: string[], share: number][] = [
    ['01.001', ['2026-03', '2026-04'], 1],
    ['01.002', ['2026-06'], 1],
    ['02.001', ['2026-04', '2026-05'], 1],
    ['02.002', ['2026-04', '2026-05'], 1],
    ['02.003', ['2026-04', '2026-05'], 1],
    ['03.001', monthRange('2026-06-01', '2026-11-30'), 0.9],
    ['03.002', monthRange('2026-06-01', '2026-11-30'), 0.85],
    ['03.003', monthRange('2026-06-01', '2026-11-30'), 0.92],
    ['03.004', monthRange('2026-06-01', '2026-11-30'), 0.88],
    ['04.001', ['2026-11'], 0.03],
    ['04.002', ['2026-11'], 0.03],
    ['04.003', ['2026-11'], 0.03],
    ['04.004', ['2026-11'], 0.03],
    ['06.001', ['2026-09', '2026-10', '2026-11'], 0.18],
    ['06.002', ['2026-10', '2026-11'], 0.08],
  ];
  const qtyByMonth = new Map<string, Map<string, number>>();
  const put = (m: string, code: string, q: number) => {
    if (!qtyByMonth.has(m)) qtyByMonth.set(m, new Map());
    if (q > 0) qtyByMonth.get(m)!.set(code, q);
  };
  for (const [code, months, share] of progress) {
    const vals = spread(round2(qtyOf(code) * share), months);
    months.forEach((m, i) => put(m, code, vals[i]));
  }
  for (const m of MONTHS) put(m, '10.001', 1); // 9 of 20 months of site overheads
  // December act — submitted, waiting for the chief engineer and the technical supervisor.
  const dec: [string, number][] = [['03.001', 0.05], ['03.002', 0.06], ['03.003', 0.04], ['03.004', 0.05], ['04.001', 0.04], ['04.002', 0.035], ['04.003', 0.04], ['04.004', 0.04], ['06.001', 0.06], ['06.002', 0.04]];
  for (const [code, share] of dec) put('2026-12', code, round2(qtyOf(code) * share));
  put('2026-12', '10.001', 1);

  const st = (step: Step['step'], role: string, userId: string, at: string, comment?: string): Step => ({ step, role, userId, at, ...(comment ? { comment } : {}) });
  const normaActs = await insertActs({
    projectId: arvB.id,
    contract: cNorma,
    partyId: ctx.parties.norma,
    markups: mk,
    advanceBase: normaAdvance,
    months: MONTHS,
    qtyByMonth,
    createdBy: ctx.users.tigran,
    startNo: 1,
    steps: (m) => {
      const n = nextMonth(m);
      return [
        st('submit', 'site_engineer', ctx.users.tigran, `${n}-03T08:40:00.000Z`),
        st('check', 'chief_engineer', ctx.users.gevorg, `${n}-05T10:15:00.000Z`),
        st('check', 'tech_supervisor', ctx.users.edgar, `${n}-06T14:05:00.000Z`, m === '2026-08' ? 'Ծավալները համապատասխանում են տեղազննմանը' : undefined),
        st('approve', 'client', ctx.users.aram, `${n}-08T11:30:00.000Z`),
      ];
    },
    draftMonth: { month: '2026-12', status: 'submitted', steps: [st('submit', 'site_engineer', ctx.users.tigran, '2026-12-26T09:10:00.000Z')] },
  });

  // Payments: advance + act payments 30–45 days after month end; the July act was paid late.
  await db.insert(payments).values({ projectId: arvB.id, contractId: cNorma.id, date: '2026-03-05', amount: normaAdvance, currency: 'AMD', fxRate: 1, direction: 'out', kind: 'advance', note: 'Կանխավճար 10%', createdBy: ctx.users.mariam });
  const delays: Record<string, number> = { '2026-03': 33, '2026-04': 36, '2026-05': 31, '2026-06': 40, '2026-07': 76, '2026-08': 35, '2026-09': 38, '2026-10': 38, '2026-11': 40 };
  for (const a of normaActs) {
    const date = addDays(monthEnd(a.month), delays[a.month]);
    if (date > '2026-12-27') continue; // the November act is due in January
    await db.insert(payments).values({ projectId: arvB.id, contractId: cNorma.id, actId: a.id, date, amount: a.payable, currency: 'AMD', fxRate: 1, direction: 'out', kind: 'act', note: a.month === '2026-07' ? 'Ուշացած վճարում' : null, createdBy: ctx.users.mariam });
  }
  // Facade advance in EUR with the rate of the day (Ֆ-27).
  await db.insert(payments).values({ projectId: arvB.id, contractId: cFacade.id, date: '2026-11-20', amount: Math.round(facadeValueEur * 0.15), currency: 'EUR', fxRate: fxOn('EUR', '2026-11-20'), direction: 'out', kind: 'advance', note: 'Կանխավճար 15%', createdBy: ctx.users.mariam });

  // Developer cash entries (Ֆ-25): equity, bank loan drawdowns, apartment sales — actual 2026, planned 2027.
  const ce: (typeof cashEntries.$inferInsert)[] = [];
  const entry = (date: string, direction: 'in' | 'out', source: string, amount: number, planned: boolean, note: string, currency = 'AMD', fxRate = 1) =>
    ce.push({ projectId: arvB.id, date, direction, source, amount, currency, fxRate, planned, note });
  entry('2026-02-25', 'in', 'equity', 500_000_000, false, 'Բաժնետերերի ներդրում');
  entry('2026-04-15', 'in', 'loan', 400_000_000, false, 'Ամերիաբանկ — վարկային գծի 1-ին մաս (դեմո)');
  entry('2026-07-15', 'in', 'loan', 400_000_000, false, 'Վարկային գծի 2-րդ մաս');
  entry('2026-10-15', 'in', 'loan', 350_000_000, false, 'Վարկային գծի 3-րդ մաս');
  for (const [m, amt] of [['2026-06', 64_000_000], ['2026-07', 92_000_000], ['2026-08', 78_000_000], ['2026-10', 118_000_000], ['2026-11', 131_000_000], ['2026-12', 104_000_000]] as const) {
    entry(`${m}-20`, 'in', 'sales', amt, false, 'Բնակարանների վաճառք');
  }
  entry('2026-09-20', 'in', 'sales', 250_000, false, 'Բնակարան №47, վճարում դոլարով', 'USD', fxOn('USD', '2026-09-20'));
  for (const m of ['2026-06', '2026-09', '2026-12']) entry(`${m}-28`, 'out', 'other_out', m === '2026-06' ? 4_800_000 : m === '2026-09' ? 9_700_000 : 13_900_000, false, 'Վարկի տոկոսավճար');
  for (const m of monthRange('2027-01-01', '2027-12-31')) {
    entry(`${m}-20`, 'in', 'sales', m < '2027-07' ? 140_000_000 : 175_000_000, true, 'Վաճառքի պլան');
    if (['2027-01', '2027-04', '2027-07'].includes(m)) entry(`${m}-15`, 'in', 'loan', m === '2027-07' ? 300_000_000 : 400_000_000, true, 'Վարկային գծի պլանային մաս');
    if (['2027-03', '2027-06', '2027-09', '2027-12'].includes(m)) entry(`${m}-28`, 'out', 'other_out', 18_000_000, true, 'Վարկի տոկոսավճար (պլան)');
  }
  entry('2027-12-20', 'out', 'loan', 600_000_000, true, 'Վարկի մասնակի մարում');
  await db.insert(cashEntries).values(ce);

  // Estimate versions (Կ-9): v1 baseline (before a change), v2 approved — the draft 02.004 shows as "added" against the current state.
  const snap = await currentSnapshot(arvB.id);
  const approvedSnap = snap.filter((l) => l.status === 'approved');
  const v1: SnapshotLine[] = approvedSnap.map((l) => (l.code === '03.004' ? { ...l, qty: 13500 } : l.code === '06.002' ? { ...l, qty: 5200 } : l.code === '09.003' ? { ...l, contractUnitPrice: 14200 } : l)).filter((l) => l.code !== '01.002');
  await db.insert(estimateVersions).values([
    { projectId: arvB.id, no: 1, label: 'v1 — Բազային նախահաշիվ', reason: 'Պայմանագրի կնքում', snapshot: v1 as never, totals: snapshotTotals(v1, { project: arvB }), createdBy: ctx.users.lilit, createdAt: '2026-02-16T10:00:00.000Z' },
    { projectId: arvB.id, no: 2, label: 'v2 — Փոփոխության հայտ №1', reason: 'Հետլիցք, կաղապարի և միջնապատերի ծավալի ճշգրտում', snapshot: approvedSnap as never, totals: snapshotTotals(approvedSnap, { project: arvB }), createdBy: ctx.users.lilit, createdAt: '2026-05-28T15:20:00.000Z' },
  ]);

  /* ════════════════ NRM-14 (Norma's own construction project, tier 3) ════════════════ */
  const nrm = await projectRow(ctx.projects.nrm14);
  const nmk = markupsFor(nrm);
  const [nb] = await db.insert(buildings).values({ projectId: nrm.id, code: 'B1', name: 'Արտադրական մասնաշենք', sortOrder: 0 }).returning();
  const normaRates = await loadRates(and(eq(unitRates.orgId, ctx.orgs.norma)));
  const rate = (code: string) => normaRates.find((r) => r.code === code)!;
  const nrmPk: [string, string, [string, string, string, string, number, string, string][]][] = [
    ['WP-01', 'Հողային աշխատանքներ և հիմքեր', [
      ['01.001', 'R-01', 'Հողի մշակում', 'm3', 1800, '2026-09-07', '2026-10-03'],
      ['01.002', 'R-03', 'Հիմքերի բետոնացում', 'm3', 420, '2026-09-21', '2026-11-14'],
      ['01.003', 'R-04', 'Հիմքերի ամրանավորում', 't', 38, '2026-09-21', '2026-11-07'],
    ]],
    ['WP-02', 'Պատեր և տանիք', [
      ['02.001', 'R-08', 'Արտաքին պատերի շարվածք', 'm2', 2600, '2026-11-16', '2027-03-27'],
      ['02.002', 'R-13', 'Տանիքի ջրամեկուսացում', 'm2', 2400, '2027-04-05', '2027-05-29'],
    ]],
  ];
  let ord = 0;
  for (const [i, [code, name, lines]] of nrmPk.entries()) {
    const [pk] = await db.insert(workPackages).values({ projectId: nrm.id, buildingId: nb.id, code, name, sortOrder: i }).returning();
    for (const [lc, rc, lname, unit, qty, start, finish] of lines) {
      const r = rate(rc);
      const [it] = await db
        .insert(boqItems)
        .values({ projectId: nrm.id, packageId: pk.id, code: lc, name: lname, unit, qty, rateId: r.id, ...frozenPrices(r, nmk.materialFactor), status: 'approved', approvedQty: qty, sortOrder: ord++ })
        .returning();
      await db.insert(scheduleSegments).values({ projectId: nrm.id, boqItemId: it.id, qty, start, finish, actualStart: start < '2026-12-27' ? start : null, sortOrder: ord * 10 });
    }
  }
  await db.insert(projectParties).values({ projectId: nrm.id, name: 'ԱբովյանՄետաղ ՓԲԸ (պատվիրատու, դեմո)', side: 'client' });
  const nrmFactor = applyMarkups(1_000_000, nmk).total / 1_000_000;
  const nrmItems = await scopeItems(nrm.id);
  const nrmValue = Math.round((sum(nrmItems.map((r) => r.item.qty * (r.item.contractUnitPrice ?? 0))) * nrmFactor) / 1000) * 1000;
  const [cNrm] = await db
    .insert(contracts)
    .values({ orgId: ctx.orgs.norma, projectId: nrm.id, no: 'ԱՄ-08/2026', title: 'Արտադրական մասնաշենքի կառուցում', counterparty: 'ԱբովյանՄետաղ ՓԲԸ (դեմո)', direction: 'income', value: nrmValue, currency: 'AMD', fxRate: 1, signedAt: '2026-08-25', advanceAmount: Math.round(nrmValue * 0.15), advanceRecoveryPct: 15, retentionPct: 5, paymentDelayDays: 20 })
    .returning();
  const nq = new Map<string, Map<string, number>>([
    ['2026-09', new Map([['01.001', 1100], ['01.002', 60], ['01.003', 7]])],
    ['2026-10', new Map([['01.001', 700], ['01.002', 190], ['01.003', 18]])],
    ['2026-11', new Map([['01.002', 150], ['01.003', 12], ['02.001', 180]])],
  ]);
  const nrmActs = await insertActs({
    projectId: nrm.id,
    contract: cNrm,
    partyId: ctx.parties.normaOwn,
    markups: nmk,
    advanceBase: Math.round(nrmValue * 0.15),
    months: ['2026-09', '2026-10', '2026-11'],
    qtyByMonth: nq,
    createdBy: ctx.users.tigran,
    startNo: 1,
    steps: (m) => {
      const n = nextMonth(m);
      return [
        st('submit', 'site_engineer', ctx.users.tigran, `${n}-02T08:00:00.000Z`),
        st('check', 'chief_engineer', ctx.users.gevorg, `${n}-04T09:30:00.000Z`),
        st('approve', 'pm', ctx.users.gevorg, `${n}-08T11:30:00.000Z`, 'Պատվիրատուի ստորագրած թղթային ակտի հիման վրա'),
      ];
    },
  });
  await db.insert(payments).values({ projectId: nrm.id, contractId: cNrm.id, date: '2026-09-01', amount: Math.round(nrmValue * 0.15), currency: 'AMD', fxRate: 1, direction: 'in', kind: 'advance', createdBy: ctx.users.narine });
  for (const a of nrmActs.filter((x) => x.month !== '2026-11')) {
    await db.insert(payments).values({ projectId: nrm.id, contractId: cNrm.id, actId: a.id, date: addDays(monthEnd(a.month), 24), amount: a.payable, currency: 'AMD', fxRate: 1, direction: 'in', kind: 'act', createdBy: ctx.users.narine });
  }
  const nsnap = await currentSnapshot(nrm.id);
  await db.insert(estimateVersions).values({ projectId: nrm.id, no: 1, label: 'v1 — Պայմանագրային նախահաշիվ', snapshot: nsnap as never, totals: snapshotTotals(nsnap, { project: nrm }), createdBy: ctx.users.gevorg, createdAt: '2026-08-20T10:00:00.000Z' });

  /* ════════════════ V-03 (tier 2: one approval, Հ-7) ════════════════ */
  const vp = await projectRow(ctx.projects.varpet);
  const vmk = markupsFor(vp);
  const vItems = await scopeItems(vp.id);
  const [varpetParty] = await db.select().from(projectParties).where(eq(projectParties.projectId, vp.id));
  const vValue = Math.round((sum(vItems.map((r) => r.item.qty * (r.item.contractUnitPrice ?? 0))) * (applyMarkups(1_000_000, vmk).total / 1_000_000)) / 1000) * 1000;
  const [cV] = await db
    .insert(contracts)
    .values({ orgId: ctx.orgs.varpet, projectId: vp.id, no: 'Պ-03/2026', title: 'Առանձնատան կառուցում', counterparty: 'Մասնավոր պատվիրատու (դեմո)', direction: 'income', value: vValue, currency: 'AMD', fxRate: 1, signedAt: '2026-06-20', advanceAmount: 0, advanceRecoveryPct: 0, retentionPct: 0, paymentDelayDays: 10 })
    .returning();
  const vq = new Map<string, Map<string, number>>([
    ['2026-08', new Map([['01.001', 40]])],
    ['2026-09', new Map([['01.001', 24], ['01.002', 150]])],
    ['2026-10', new Map([['01.002', 200], ['01.003', 10]])],
    ['2026-11', new Map([['01.002', 70], ['01.003', 25]])],
  ]);
  const vActs = await insertActs({
    projectId: vp.id,
    contract: cV,
    partyId: varpetParty.id,
    markups: vmk,
    advanceBase: 0,
    months: ['2026-08', '2026-09', '2026-10', '2026-11'],
    qtyByMonth: vq,
    createdBy: ctx.users.levon,
    startNo: 1,
    steps: (m) => {
      const n = nextMonth(m);
      return [st('submit', 'pm', ctx.users.levon, `${n}-02T08:00:00.000Z`), st('approve', 'pm', ctx.users.levon, `${n}-05T12:00:00.000Z`, 'Պատվիրատուի հետ համաձայնեցված')];
    },
    draftMonth: { month: '2026-12', status: 'draft', steps: [] },
  });
  for (const a of vActs.filter((x) => x.month !== '2026-11')) {
    await db.insert(payments).values({ projectId: vp.id, contractId: cV.id, actId: a.id, date: addDays(monthEnd(a.month), 12), amount: a.payable, currency: 'AMD', fxRate: 1, direction: 'in', kind: 'act', createdBy: ctx.users.levon });
  }
  const vsnap = await currentSnapshot(vp.id);
  await db.insert(estimateVersions).values({ projectId: vp.id, no: 1, label: 'v1', snapshot: vsnap as never, totals: snapshotTotals(vsnap, { project: vp }), createdBy: ctx.users.levon, createdAt: '2026-06-18T10:00:00.000Z' });
}
