/**
 * Demo data for resources, purchasing, warehouses, daily log and the schedule baseline (ARV-B, V-03).
 * Status date 2026-12-27. Progress: WP-01/02 done, WP-03 ~88 %, WP-04 starting, WP-06 ~13 %.
 * Actual cost (approved stock issues + daily labour/machinery) runs ~7 % above earned value (cost overrun).
 * Suppliers and people are fictional.
 */
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { and, eq } from 'drizzle-orm';
import { addDays, isWorkday, monthRange, round2, round4, DEFAULT_CALENDAR } from '@exact/shared';
import { db } from '../db/client';
import {
  attachments,
  boqItems,
  dailyLogEntries,
  dailyLogs,
  invoices,
  poLines,
  purchaseOrders,
  scheduleBaselines,
  scheduleSegments,
  stockMoves,
  unitRates,
  warehouses,
  workPackages,
} from '../db/schema';
import { env } from '../env';
import { STATUS_DATE, type SeedCtx } from './core';

/** Deterministic pseudo-random numbers so every seed gives the same demo. */
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type MoveInsert = typeof stockMoves.$inferInsert;

export async function seedResources(ctx: SeedCtx): Promise<void> {
  await seedArvB(ctx);
  await seedVarpet(ctx);
}

/* ───────────────────────────── ARV-B ───────────────────────────── */

async function seedArvB(ctx: SeedCtx) {
  const pid = ctx.projects.arvB;
  const rnd = mulberry32(20261227);
  const U = ctx.users;
  const WH = ctx.warehouses;
  const pkg = (code: string) => ctx.packages[code];
  const mat = (code: string) => ctx.materials[code];

  /* ── Purchase orders, receipts, invoices (Ռ-2, Ֆ-22, Ֆ-23) ── */
  type PoDef = {
    supplier: string;
    orderDate: string;
    expectedDate: string;
    wh: 'main' | 'site';
    currency?: 'AMD' | 'USD';
    fx?: number;
    status?: string;
    note?: string;
    lines: [mat: string, pkg: string, qty: number, price: number][];
    /** receipts: date and fraction of each line's ordered qty (fractions may sum to < 1 = partially received) */
    receipts: [date: string, fraction: number][];
    invoices?: { no: string; date: string; paidAt?: string; qty?: number[]; price?: number[] }[];
  };
  const S = {
    beton: 'ԲետոնՄիքս ՍՊԸ',
    metal: 'Մետաղ Տրեյդ ՍՊԸ',
    steel: 'Steel Import LLC',
    form: 'Կաղապար Սերվիս ՍՊԸ',
    grav: 'Արարատ Խիճ ՍՊԸ',
    block: 'Շինբլոկ ՍՊԸ',
  };
  const poDefs: PoDef[] = [
    { supplier: S.beton, orderDate: '2026-04-06', expectedDate: '2026-04-13', wh: 'main', lines: [['M-CON30', 'WP-02', 1500, 41200]], receipts: [['2026-04-14', 0.4], ['2026-05-04', 0.35], ['2026-05-18', 0.25]], invoices: [{ no: 'BM-0412', date: '2026-05-25', paidAt: '2026-06-10' }] },
    { supplier: S.metal, orderDate: '2026-04-06', expectedDate: '2026-04-10', wh: 'main', lines: [['M-RB500', 'WP-02', 152, 415000]], receipts: [['2026-04-10', 0.6], ['2026-04-27', 0.4]], invoices: [{ no: 'MT-118', date: '2026-04-30', paidAt: '2026-05-15' }] },
    { supplier: S.form, orderDate: '2026-04-08', expectedDate: '2026-04-11', wh: 'main', lines: [['M-FORM', 'WP-02', 900, 2400]], receipts: [['2026-04-11', 1]], invoices: [{ no: 'KS-2026-031', date: '2026-04-20', paidAt: '2026-05-05' }] },
    { supplier: S.grav, orderDate: '2026-05-25', expectedDate: '2026-06-01', wh: 'main', lines: [['M-GRAV', 'WP-01', 330, 9000]], receipts: [['2026-06-01', 0.5], ['2026-06-12', 0.5]], invoices: [{ no: 'AX-77', date: '2026-06-15', paidAt: '2026-06-30' }] },
    { supplier: S.beton, orderDate: '2026-05-28', expectedDate: '2026-06-02', wh: 'main', note: 'Գինը բարձր է նախահաշվայինից, համաձայնեցված է ծավալի զեղչով', lines: [['M-CON25', 'WP-03', 1800, 39500]], receipts: [['2026-06-08', 0.25], ['2026-07-08', 0.25], ['2026-08-07', 0.25], ['2026-09-08', 0.25]], invoices: [{ no: 'BM-0603', date: '2026-09-15', paidAt: '2026-10-01' }] },
    { supplier: S.steel, orderDate: '2026-06-01', expectedDate: '2026-06-20', wh: 'main', currency: 'USD', fx: 387.2, note: 'Ներմուծում, գինը ԱՄՆ դոլարով', lines: [['M-RB500', 'WP-03', 140, 1090]], receipts: [['2026-06-22', 0.4], ['2026-07-20', 0.3], ['2026-08-17', 0.3]], invoices: [{ no: 'SI-2026-0611', date: '2026-08-20', paidAt: '2026-09-04' }] },
    { supplier: S.form, orderDate: '2026-06-03', expectedDate: '2026-06-08', wh: 'main', lines: [['M-FORM', 'WP-03', 12500, 2350]], receipts: [['2026-06-08', 0.3], ['2026-07-06', 0.25], ['2026-08-10', 0.25], ['2026-09-07', 0.2]], invoices: [{ no: 'KS-2026-112', date: '2026-12-10', qty: [12800] }] },
    { supplier: S.metal, orderDate: '2026-08-28', expectedDate: '2026-09-07', wh: 'main', lines: [['M-RB500', 'WP-03', 100, 425000], ['M-RB500', 'WP-04', 35, 425000]], receipts: [['2026-09-07', 0.4], ['2026-10-05', 0.3], ['2026-11-09', 0.3]], invoices: [{ no: 'MT-241', date: '2026-11-12', paidAt: '2026-11-28' }] },
    { supplier: S.block, orderDate: '2026-09-01', expectedDate: '2026-09-07', wh: 'site', lines: [['M-BLK', 'WP-06', 18000, 470]], receipts: [['2026-09-07', 0.25], ['2026-10-05', 0.2], ['2026-11-02', 0.2], ['2026-12-01', 0.2388889]], invoices: [{ no: 'ShB-1022', date: '2026-12-05', paidAt: '2026-12-18', qty: [16000] }] },
    { supplier: S.block, orderDate: '2026-09-01', expectedDate: '2026-09-07', wh: 'site', lines: [['M-MORT', 'WP-06', 30, 30000]], receipts: [['2026-09-07', 0.5], ['2026-11-02', 0.5]], invoices: [{ no: 'ShB-1023', date: '2026-11-10', paidAt: '2026-11-25' }] },
    { supplier: S.beton, orderDate: '2026-09-25', expectedDate: '2026-10-05', wh: 'main', lines: [['M-CON25', 'WP-03', 950, 39800], ['M-CON25', 'WP-04', 150, 39800]], receipts: [['2026-10-06', 0.35], ['2026-11-04', 0.3], ['2026-12-02', 0.3]], invoices: [{ no: 'BM-1121', date: '2026-12-15' }] },
    { supplier: S.form, orderDate: '2026-11-16', expectedDate: '2026-11-20', wh: 'main', lines: [['M-FORM', 'WP-04', 1500, 2400]], receipts: [['2026-11-20', 1]], invoices: [{ no: 'KS-2026-160', date: '2026-11-30', paidAt: '2026-12-14' }] },
    { supplier: S.metal, orderDate: '2026-12-14', expectedDate: '2027-01-11', wh: 'main', status: 'ordered', note: 'Մատակարարում հունվարին, 7–8-րդ հարկերի համար', lines: [['M-RB500', 'WP-04', 40, 428000]], receipts: [] },
  ];

  const receiptsByMat = new Map<string, { qty: number; value: number }>();
  for (const [i, d] of poDefs.entries()) {
    const fx = d.currency === 'USD' ? (d.fx ?? 1) : 1;
    const [po] = await db
      .insert(purchaseOrders)
      .values({
        projectId: pid, no: `PO-2026-${String(i + 1).padStart(3, '0')}`, supplier: d.supplier, status: 'ordered', orderDate: d.orderDate, expectedDate: d.expectedDate,
        warehouseId: WH[d.wh], currency: d.currency ?? 'AMD', fxRate: fx, note: d.note ?? null, createdBy: U.samvel,
      })
      .returning();
    const lines = await db
      .insert(poLines)
      .values(d.lines.map(([m, p, qty, price]) => ({ poId: po.id, materialId: mat(m), packageId: pkg(p), qty, unitPrice: price })))
      .returning();
    for (const [date, f] of d.receipts) {
      for (const [k, l] of lines.entries()) {
        const q = round4(Math.round(d.lines[k][2] * f * 100) / 100);
        if (q <= 0) continue;
        const unitPrice = round2(l.unitPrice * fx);
        await db.insert(stockMoves).values({ projectId: pid, warehouseId: WH[d.wh], materialId: l.materialId, type: 'in', qty: q, unitPrice, date, poLineId: l.id, packageId: l.packageId, status: 'approved', note: po.no, createdBy: U.vardan, approvedBy: U.vardan });
        l.receivedQty = round4(l.receivedQty + q);
        const r = receiptsByMat.get(l.materialId) ?? { qty: 0, value: 0 };
        receiptsByMat.set(l.materialId, { qty: r.qty + q, value: r.value + q * unitPrice });
      }
    }
    for (const l of lines) await db.update(poLines).set({ receivedQty: l.receivedQty }).where(eq(poLines.id, l.id));
    for (const inv of d.invoices ?? []) {
      const il = lines.map((l, k) => ({ poLineId: l.id, qty: inv.qty?.[k] ?? l.receivedQty, unitPrice: inv.price?.[k] ?? l.unitPrice }));
      await db.insert(invoices).values({
        projectId: pid, poId: po.id, no: inv.no, supplier: d.supplier, date: inv.date, currency: d.currency ?? 'AMD', fxRate: fx, lines: il,
        amount: round2(il.reduce((a, x) => a + x.qty * x.unitPrice, 0)), status: inv.paidAt ? 'paid' : 'pending', paidAt: inv.paidAt ?? null,
      });
      for (const [k, l] of lines.entries()) await db.update(poLines).set({ invoicedQty: round4(l.invoicedQty + il[k].qty) }).where(eq(poLines.id, l.id));
    }
    const all = lines.every((l) => l.receivedQty >= l.qty - 1e-6);
    const any = lines.some((l) => l.receivedQty > 0);
    await db.update(purchaseOrders).set({ status: d.status ?? (all ? 'received' : any ? 'partially_received' : 'ordered') }).where(eq(purchaseOrders.id, po.id));
  }
  const avgPrice = (m: string) => {
    const r = receiptsByMat.get(mat(m));
    return r && r.qty > 0 ? round2(r.value / r.qty) : 0;
  };

  /* ── Stock issues per package (Ռ-4, Ռ-5): consistent with progress, slight over-use against norms ── */
  const boqFor: Record<string, string> = {
    'WP-01|M-GRAV': '01.002', 'WP-02|M-CON30': '02.001', 'WP-02|M-RB500': '02.002', 'WP-02|M-FORM': '02.003',
    'WP-03|M-CON25': '03.002', 'WP-03|M-RB500': '03.003', 'WP-03|M-FORM': '03.004',
    'WP-04|M-CON25': '04.001', 'WP-04|M-RB500': '04.003', 'WP-04|M-FORM': '04.004', 'WP-06|M-BLK': '06.001', 'WP-06|M-MORT': '06.001',
  };
  const issuePlan: [pkg: string, mat: string, total: number, from: string, to: string, wh: 'main' | 'site'][] = [
    ['WP-01', 'M-GRAV', 318, '2026-06', '2026-06', 'main'],
    ['WP-02', 'M-CON30', 1490, '2026-04', '2026-05', 'main'],
    ['WP-02', 'M-RB500', 150, '2026-04', '2026-05', 'main'],
    ['WP-02', 'M-FORM', 900, '2026-04', '2026-05', 'main'],
    ['WP-03', 'M-CON25', 2700, '2026-06', '2026-12', 'main'],
    ['WP-03', 'M-RB500', 240, '2026-06', '2026-12', 'main'],
    ['WP-03', 'M-FORM', 12400, '2026-06', '2026-12', 'main'],
    ['WP-04', 'M-CON25', 120, '2026-11', '2026-12', 'main'],
    ['WP-04', 'M-RB500', 12, '2026-11', '2026-12', 'main'],
    ['WP-04', 'M-FORM', 650, '2026-11', '2026-12', 'main'],
    ['WP-06', 'M-BLK', 15600, '2026-09', '2026-12', 'site'],
    ['WP-06', 'M-MORT', 26, '2026-09', '2026-12', 'site'],
  ];
  const materialActual = new Map<string, number>(); // package code → cost
  const issues: MoveInsert[] = [];
  for (const [p, m, total, from, to, wh] of issuePlan) {
    const months = monthRange(from, to);
    const price = avgPrice(m);
    let left = total;
    for (const [k, mk] of months.entries()) {
      const q = k === months.length - 1 ? round4(left) : round4(Math.round((total / months.length) * (0.85 + rnd() * 0.3) * 100) / 100);
      left = round4(left - q);
      const day = mk === '2026-12' ? 18 : 12 + Math.floor(rnd() * 14);
      issues.push({
        projectId: pid, warehouseId: WH[wh], materialId: mat(m), type: 'out', qty: q, unitPrice: price, date: `${mk}-${String(day).padStart(2, '0')}`,
        packageId: pkg(p), boqItemId: ctx.items[boqFor[`${p}|${m}`]], status: 'approved', createdBy: U.vardan, approvedBy: U.gevorg,
      });
      materialActual.set(p, (materialActual.get(p) ?? 0) + q * price);
    }
  }
  // Pending issues waiting for the chief engineer's approval (stock_issue)
  issues.push(
    { projectId: pid, warehouseId: WH.main, materialId: mat('M-CON25'), type: 'out', qty: 20, unitPrice: avgPrice('M-CON25'), date: '2026-12-24', packageId: pkg('WP-04'), boqItemId: ctx.items['04.002'], status: 'pending', note: '8-րդ հարկի ծածկ', createdBy: U.vardan },
    { projectId: pid, warehouseId: WH.main, materialId: mat('M-RB500'), type: 'out', qty: 5, unitPrice: avgPrice('M-RB500'), date: '2026-12-26', packageId: pkg('WP-04'), boqItemId: ctx.items['04.003'], status: 'pending', createdBy: U.vardan },
    { projectId: pid, warehouseId: WH.site, materialId: mat('M-BLK'), type: 'out', qty: 300, unitPrice: avgPrice('M-BLK'), date: '2026-12-26', packageId: pkg('WP-06'), boqItemId: ctx.items['06.002'], status: 'pending', note: 'Միջնապատեր, 3-րդ հարկ', createdBy: U.vardan },
  );
  await db.insert(stockMoves).values(issues);

  /* ── Daily log (Վ-5, Ռ-7) ── */
  // Earned value per package (cost budget × progress) → actual = EV × ~1.07, labour+machinery = actual − material issues.
  const progress: Record<string, number> = { 'WP-01': 1, 'WP-02': 1, 'WP-03': 0.88, 'WP-04': 0.04, 'WP-06': 0.13, 'WP-10': 0.5 };
  const overrun: Record<string, number> = { 'WP-01': 1.05, 'WP-02': 1.06, 'WP-03': 1.075, 'WP-04': 1.09, 'WP-06': 1.07, 'WP-10': 1.06 };
  const lines = await db
    .select({ item: boqItems, lh: unitRates.laborHours, mh: unitRates.machineHours })
    .from(boqItems)
    .leftJoin(unitRates, eq(unitRates.id, boqItems.rateId))
    .where(and(eq(boqItems.projectId, pid), eq(boqItems.status, 'approved')));
  const pkgIdToCode = new Map(Object.entries(ctx.packages).map(([c, id]) => [id, c]));
  const budget = new Map<string, { ev: number; labor: number; machine: number; lc: number; lh: number; mc: number; mh: number }>();
  for (const { item, lh, mh } of lines) {
    const code = pkgIdToCode.get(item.packageId)!;
    const b = budget.get(code) ?? { ev: 0, labor: 0, machine: 0, lc: 0, lh: 0, mc: 0, mh: 0 };
    const unit = (item.costLabor ?? 0) + (item.costMaterial ?? 0) + (item.costMachine ?? 0);
    b.ev += item.qty * unit * (progress[code] ?? 0);
    b.labor += item.qty * (item.costLabor ?? 0);
    b.machine += item.qty * (item.costMachine ?? 0);
    if (lh) {
      b.lc += item.qty * (item.costLabor ?? 0);
      b.lh += item.qty * lh;
    }
    if (mh) {
      b.mc += item.qty * (item.costMachine ?? 0);
      b.mh += item.qty * mh;
    }
    budget.set(code, b);
  }
  const target = new Map<string, { labor: number; machine: number; lrate: number; mrate: number }>();
  for (const [code, b] of budget) {
    if (!progress[code]) continue;
    const lm = Math.max(0, b.ev * overrun[code] - (materialActual.get(code) ?? 0));
    const share = b.labor + b.machine > 0 ? b.labor / (b.labor + b.machine) : 0.8;
    target.set(code, { labor: lm * share, machine: lm * (1 - share), lrate: b.lh > 0 ? b.lc / b.lh : 2500, mrate: b.mh > 0 ? b.mc / b.mh : 15000 });
  }

  const windows: Record<string, [string, string][]> = {
    'WP-01': [['2026-03-02', '2026-04-11'], ['2026-06-01', '2026-06-27']],
    'WP-02': [['2026-04-13', '2026-05-23']],
    'WP-03': [['2026-06-01', '2026-12-26']],
    'WP-04': [['2026-11-23', '2026-12-26']],
    'WP-06': [['2026-09-01', '2026-12-26']],
    'WP-10': [['2026-03-02', '2026-12-26']],
  };
  const crews: Record<string, [labor: string, machine: string]> = {
    'WP-01': ['Բանվորներ, հողային աշխատանքներ', 'Էքսկավատոր, ինքնաթափեր'],
    'WP-02': ['Բետոնագործներ և ամրանագործներ', 'Բետոնապոմպ, ավտոամբարձիչ'],
    'WP-03': ['Մոնոլիտ բրիգադ (բետոն, ամրան, կաղապար)', 'Աշտարակային ամբարձիչ, բետոնապոմպ'],
    'WP-04': ['Մոնոլիտ բրիգադ, 7–8-րդ հարկեր', 'Աշտարակային ամբարձիչ, բետոնի տաքացում'],
    'WP-06': ['Որմնադիրներ', 'Շինարարական վերելակ'],
    'WP-10': ['ԻՏԱ անձնակազմ և պահակախումբ', 'Ծառայողական ավտոմեքենա, գեներատոր'],
  };
  const workLines: Record<string, string[]> = { 'WP-01': ['01.001', '01.002'], 'WP-02': ['02.001', '02.002', '02.003'], 'WP-03': ['03.002', '03.003', '03.004'], 'WP-04': ['04.001', '04.003', '04.004'], 'WP-06': ['06.001', '06.002'] };
  const itemQty = new Map(lines.map((l) => [l.item.code, l.item]));

  // Dates: weekly samples (Wednesdays) Mar–Oct, then most working days of Nov–Dec.
  const dates: { date: string; weekly: boolean }[] = [];
  for (let d = '2026-03-04'; d <= '2026-10-28'; d = addDays(d, 7)) dates.push({ date: d, weekly: true });
  for (let d = '2026-11-02'; d <= '2026-12-26'; d = addDays(d, 1)) if (isWorkday(d, DEFAULT_CALENDAR) && rnd() > 0.1) dates.push({ date: d, weekly: false });
  const activeOn = (code: string, d: string) => windows[code].some(([a, b]) => d >= a && d <= b);
  const weights = new Map<string, number>();
  for (const code of target.keys()) weights.set(code, dates.reduce((a, x) => a + (activeOn(code, x.date) ? (x.weekly ? 6 : 1) : 0), 0));

  const weatherFor = (d: string): { w: string; t: number; obstacle?: string } => {
    const m = Number(d.slice(5, 7));
    const r = rnd();
    if (m === 12) {
      if (r < 0.22) return { w: 'snow', t: -4 + Math.round(rnd() * 3), obstacle: 'Ձյուն․ բետոնացումը հետաձգվեց 3 ժամով, մաքրվեց աշտարակային ամբարձիչի տարածքը' };
      if (r < 0.45) return { w: 'frost', t: -9 + Math.round(rnd() * 4), obstacle: 'Սառնամանիք․ բետոնի տաքացում, որմնադրությունը դադարեցված է' };
      return { w: r < 0.75 ? 'cloudy' : 'sunny', t: -2 + Math.round(rnd() * 6) };
    }
    if (m === 11) {
      if (r < 0.15) return { w: 'rain', t: 4 + Math.round(rnd() * 4), obstacle: 'Անձրև․ ծածկի բետոնացումը տեղափոխվեց հաջորդ օր' };
      if (r < 0.25) return { w: 'wind', t: 6 + Math.round(rnd() * 4), obstacle: 'Ուժեղ քամի․ ամբարձիչը չէր աշխատում 2 ժամ' };
      return { w: r < 0.6 ? 'cloudy' : 'sunny', t: 6 + Math.round(rnd() * 8) };
    }
    if (m >= 6 && m <= 8) return r < 0.25 ? { w: 'heat', t: 36 + Math.round(rnd() * 4), obstacle: r < 0.1 ? 'Շոգ․ աշխատանքային ընդմիջում 13:00–16:00' : undefined } : { w: 'sunny', t: 28 + Math.round(rnd() * 7) };
    if (m <= 4) return r < 0.3 ? { w: 'rain', t: 8 + Math.round(rnd() * 6), obstacle: r < 0.12 ? 'Անձրև․ փոսորակում ջրահեռացում' : undefined } : { w: r < 0.6 ? 'cloudy' : 'sunny', t: 12 + Math.round(rnd() * 8) };
    return { w: r < 0.7 ? 'sunny' : 'cloudy', t: 18 + Math.round(rnd() * 10) };
  };
  const notesFor = (d: string, weekly: boolean, codes: string[]) => {
    const parts: string[] = [];
    if (codes.includes('WP-03')) parts.push(d < '2026-09-01' ? 'Մոնոլիտ կմախք, 1–3 հարկեր' : 'Մոնոլիտ կմախք, 4–6 հարկեր, ծածկի սալեր');
    if (codes.includes('WP-04')) parts.push('7-րդ հարկի պատեր և սյուներ');
    if (codes.includes('WP-06')) parts.push('Արտաքին պատերի շարվածք, 1–2 հարկեր');
    if (codes.includes('WP-02')) parts.push('Հիմքային սալի ամրանավորում և բետոնացում');
    if (codes.includes('WP-01')) parts.push('Հողային աշխատանքներ');
    return `${weekly ? 'Շաբաթական ամփոփում․ ' : ''}${parts.join('; ')}`;
  };

  const uploadDir = path.resolve(env.DATA_DIR, 'uploads');
  mkdirSync(uploadDir, { recursive: true });
  const photoless = new Set(['2026-11-14', '2026-12-05']);
  for (const { date, weekly } of dates) {
    const codes = [...target.keys()].filter((c) => activeOn(c, date));
    const wx = weatherFor(date);
    const [log] = await db
      .insert(dailyLogs)
      .values({ projectId: pid, date, weather: wx.w, temperature: wx.t, notes: notesFor(date, weekly, codes), obstacles: wx.obstacle ?? null, createdBy: U.tigran })
      .returning();
    const entries: (typeof dailyLogEntries.$inferInsert)[] = [];
    for (const code of codes) {
      const tg = target.get(code)!;
      const w = (weekly ? 6 : 1) / Math.max(1, weights.get(code)!);
      const jitter = 0.9 + rnd() * 0.2;
      const lcost = round2(tg.labor * w * jitter);
      const mcost = round2(tg.machine * w * jitter);
      const lh = round2(lcost / tg.lrate);
      if (lcost > 0) entries.push({ logId: log.id, projectId: pid, packageId: pkg(code), kind: 'labor', description: crews[code][0], count: Math.max(1, Math.round(lh / 8 / (weekly ? 6 : 1))), hours: lh, cost: lcost });
      if (mcost > 0) entries.push({ logId: log.id, projectId: pid, packageId: pkg(code), kind: 'machine', description: crews[code][1], count: 1, hours: round2(mcost / tg.mrate), cost: mcost });
      const wl = workLines[code];
      if (wl && rnd() < 0.6) {
        const bc = wl[Math.floor(rnd() * wl.length)];
        const it = itemQty.get(bc);
        if (it) entries.push({ logId: log.id, projectId: pid, packageId: pkg(code), boqItemId: it.id, kind: 'work', qty: round2((it.qty * (progress[code] ?? 0.1)) / Math.max(1, weights.get(code)! / (weekly ? 6 : 1)) * (0.8 + rnd() * 0.4)) });
      }
    }
    if (entries.length) await db.insert(dailyLogEntries).values(entries);
    if (!photoless.has(date)) {
      const n = weekly ? 1 : 1 + Math.floor(rnd() * 2);
      for (let k = 1; k <= n; k++) {
        const key = `seed-dl-${date}-${k}.svg`;
        const svg = photoSvg(date, codes, k, wx.w);
        writeFileSync(path.join(uploadDir, key), svg);
        await db.insert(attachments).values({ projectId: pid, entity: 'daily_log', entityId: log.id, fileName: `photo_${date}_${k}.svg`, mime: 'image/svg+xml', size: Buffer.byteLength(svg), storageKey: key, uploadedBy: U.tigran });
      }
    }
  }

  /* ── Schedule baseline #1 (approved at project start) — WP-03 / WP-04 were planned to finish earlier ── */
  const segs = await db
    .select({ seg: scheduleSegments, packageId: boqItems.packageId })
    .from(scheduleSegments)
    .innerJoin(boqItems, eq(boqItems.id, scheduleSegments.boqItemId))
    .where(eq(scheduleSegments.projectId, pid));
  const earlier: Record<string, number> = { [pkg('WP-03')]: 14, [pkg('WP-04')]: 10 };
  const snapshot = segs.map(({ seg, packageId }) => ({ id: seg.id, start: seg.start, finish: seg.finish && earlier[packageId] ? addDays(seg.finish, -earlier[packageId]) : seg.finish }));
  await db.insert(scheduleBaselines).values({ projectId: pid, no: 1, reason: 'Հաստատված ելակետային ժամանակացույց (պայմանագրի կնքում)', snapshot, createdBy: U.lilit, createdAt: '2026-02-27T10:00:00Z' });
}

/** Site-photo placeholder (SVG) for the demo daily log. */
function photoSvg(date: string, codes: string[], k: number, weather: string) {
  const sky = weather === 'snow' || weather === 'frost' ? '#cbd5e1' : weather === 'rain' || weather === 'cloudy' ? '#94a3b8' : '#7dd3fc';
  const floors = codes.includes('WP-04') ? 8 : codes.includes('WP-03') ? 6 : 1;
  const bars = Array.from({ length: floors }, (_, i) => `<rect x="${180 + (k % 2) * 40}" y="${330 - i * 32}" width="240" height="28" fill="#64748b" stroke="#334155"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420"><rect width="640" height="420" fill="${sky}"/><rect y="360" width="640" height="60" fill="#a16207"/>${bars}<rect x="470" y="60" width="8" height="300" fill="#f59e0b"/><rect x="300" y="60" width="260" height="8" fill="#f59e0b"/>${weather === 'snow' ? '<rect y="352" width="640" height="10" fill="#f8fafc"/>' : ''}<rect x="0" y="0" width="640" height="34" fill="rgba(15,23,42,0.6)"/><text x="12" y="23" font-family="sans-serif" font-size="16" fill="#fff">ARV-B · ${date} · #${k}</text></svg>`;
}

/* ───────────────────────────── V-03 (tier 2) ───────────────────────────── */

async function seedVarpet(ctx: SeedCtx) {
  const pid = ctx.projects.varpet;
  const levon = ctx.users.levon;
  const [wh] = await db.select().from(warehouses).where(eq(warehouses.projectId, pid));
  const [pk] = await db.select().from(workPackages).where(eq(workPackages.projectId, pid));
  const items = await db.select().from(boqItems).where(eq(boqItems.projectId, pid));
  const byName = (s: string) => items.find((i) => i.name.includes(s))?.id ?? null;
  const con = ctx.materials['varpet:M-CON25'];
  const blk = ctx.materials['varpet:M-BLK'];

  const [po] = await db
    .insert(purchaseOrders)
    .values({ projectId: pid, no: 'PO-2026-001', supplier: 'Կոտայք Բետոն ՍՊԸ', status: 'received', orderDate: '2026-07-01', expectedDate: '2026-07-03', warehouseId: wh.id, createdBy: levon })
    .returning();
  const [l1] = await db.insert(poLines).values({ poId: po.id, materialId: con, packageId: pk.id, qty: 66, unitPrice: 38500, receivedQty: 66, invoicedQty: 66 }).returning();
  const [po2] = await db
    .insert(purchaseOrders)
    .values({ projectId: pid, no: 'PO-2026-002', supplier: 'Շինբլոկ ՍՊԸ', status: 'partially_received', orderDate: '2026-09-14', expectedDate: '2026-09-18', warehouseId: wh.id, createdBy: levon })
    .returning();
  const [l2] = await db.insert(poLines).values({ poId: po2.id, materialId: blk, packageId: pk.id, qty: 5400, unitPrice: 460, receivedQty: 5200, invoicedQty: 0 }).returning();
  await db.insert(invoices).values({ projectId: pid, poId: po.id, no: 'KB-2026-77', supplier: 'Կոտայք Բետոն ՍՊԸ', date: '2026-07-20', lines: [{ poLineId: l1.id, qty: 66, unitPrice: 38500 }], amount: 66 * 38500, status: 'paid', paidAt: '2026-07-31' });

  const mv = (v: Partial<MoveInsert> & Pick<MoveInsert, 'materialId' | 'type' | 'qty' | 'unitPrice' | 'date'>): MoveInsert => ({ projectId: pid, warehouseId: wh.id, status: 'approved', createdBy: levon, approvedBy: levon, ...v });
  await db.insert(stockMoves).values([
    mv({ materialId: con, type: 'in', qty: 66, unitPrice: 38500, date: '2026-07-03', poLineId: l1.id, note: po.no }),
    mv({ materialId: blk, type: 'in', qty: 2600, unitPrice: 460, date: '2026-09-18', poLineId: l2.id, note: po2.no }),
    mv({ materialId: blk, type: 'in', qty: 2600, unitPrice: 460, date: '2026-10-16', poLineId: l2.id, note: po2.no }),
    mv({ materialId: con, type: 'out', qty: 40, unitPrice: 38500, date: '2026-07-06', packageId: pk.id, boqItemId: byName('Հիմք') }),
    mv({ materialId: con, type: 'out', qty: 24, unitPrice: 38500, date: '2026-08-22', packageId: pk.id, boqItemId: byName('Հիմք') }),
    mv({ materialId: blk, type: 'out', qty: 2200, unitPrice: 460, date: '2026-09-25', packageId: pk.id, boqItemId: byName('շարվածք') }),
    mv({ materialId: blk, type: 'out', qty: 2400, unitPrice: 460, date: '2026-10-28', packageId: pk.id, boqItemId: byName('շարվածք') }),
    mv({ materialId: blk, type: 'out', qty: 350, unitPrice: 460, date: '2026-12-21', packageId: pk.id, boqItemId: byName('շարվածք'), status: 'pending', approvedBy: null }),
  ]);

  const days = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-18', '2026-12-21', '2026-12-22'];
  for (const [i, date] of days.entries()) {
    const [log] = await db
      .insert(dailyLogs)
      .values({ projectId: pid, date, weather: i % 3 === 2 ? 'snow' : 'cloudy', temperature: -3 + i, notes: 'Ծածկի սալի կաղապար և ամրանավորում', obstacles: i % 3 === 2 ? 'Ձյան պատճառով աշխատանքը սկսվեց 11:00-ին' : null, createdBy: levon })
      .returning();
    const workers = 5 + (i % 3);
    await db.insert(dailyLogEntries).values([
      { logId: log.id, projectId: pid, packageId: pk.id, kind: 'labor', description: 'Բրիգադ', count: workers, hours: workers * 8, cost: workers * 8 * 2600 },
      { logId: log.id, projectId: pid, packageId: pk.id, kind: 'machine', description: 'Ավտոամբարձիչ', count: 1, hours: 4, cost: 4 * 14000 },
      ...(byName('Ծածկ') ? [{ logId: log.id, projectId: pid, packageId: pk.id, boqItemId: byName('Ծածկ')!, kind: 'work', qty: 3 + (i % 2) }] : []),
    ]);
  }
}
