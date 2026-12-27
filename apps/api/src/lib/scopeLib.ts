/**
 * Scope / BOQ helpers (Ծ-*): the BOQ view with masking, estimate versions (Կ-9) and Excel import/export (Ծ-4, Ֆ-16 … Ֆ-18).
 */
import ExcelJS from 'exceljs';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { estimateTotals, evalQtyFormula, round2, round4, UNITS, type Unit } from '@exact/shared';
import { db } from '../db/client';
import { boqItems, buildings, estimateVersions, materials, scheduleSegments, unitRateMaterials, unitRates, workPackages } from '../db/schema';
import type { ProjectCtx } from './access';
import { badRequest } from './http';
import { frozenPrices, loadRates, mask, materialFactorOf, packageVisible, partiesOf, type BoqRow, type RateWithMaterials } from './financeLib';
import { approvedQtyByItem, markupsOf, nextNo } from './projectData';

/* ───────────── BOQ view ───────────── */

const ITEM_CONTRACT = ['contractUnitPrice', 'contractAmount'];
const ITEM_COST = ['costLabor', 'costMaterial', 'costMachine', 'costUnit', 'costAmount'];

export const isPriced = (i: Pick<BoqRow, 'contractUnitPrice' | 'costLabor' | 'costMaterial' | 'costMachine'>) =>
  i.contractUnitPrice != null || i.costLabor != null || i.costMaterial != null || i.costMachine != null;

export async function boqView(ctx: ProjectCtx) {
  const pid = ctx.project.id;
  const bl = await db.select().from(buildings).where(eq(buildings.projectId, pid)).orderBy(asc(buildings.sortOrder), asc(buildings.code));
  const pkAll = await db.select().from(workPackages).where(eq(workPackages.projectId, pid)).orderBy(asc(workPackages.sortOrder), asc(workPackages.code));
  const pk = pkAll.filter((p) => packageVisible(ctx, p));
  const ids = pk.map((p) => p.id);
  const items = ids.length ? await db.select().from(boqItems).where(and(eq(boqItems.projectId, pid), inArray(boqItems.packageId, ids))).orderBy(asc(boqItems.sortOrder), asc(boqItems.code)) : [];
  const rateIds = [...new Set(items.map((i) => i.rateId).filter(Boolean) as string[])];
  const rates = rateIds.length ? await db.select({ id: unitRates.id, code: unitRates.code, incomplete: unitRates.incomplete }).from(unitRates).where(inArray(unitRates.id, rateIds)) : [];
  const rateMap = new Map(rates.map((r) => [r.id, r]));
  const done = await approvedQtyByItem(pid);
  const parties = await partiesOf(pid);
  const rows = items.map((i) => {
    const costUnit = i.costLabor != null || i.costMaterial != null || i.costMachine != null ? round2((i.costLabor ?? 0) + (i.costMaterial ?? 0) + (i.costMachine ?? 0)) : null;
    return mask(
      ctx,
      {
        ...i,
        rateCode: i.rateId ? (rateMap.get(i.rateId)?.code ?? null) : null,
        rateIncomplete: i.rateId ? !!rateMap.get(i.rateId)?.incomplete : false,
        priced: isPriced(i),
        contractAmount: i.contractUnitPrice != null ? round2(i.qty * i.contractUnitPrice) : null,
        costUnit,
        costAmount: costUnit != null ? round2(i.qty * costUnit) : null,
        doneQty: done.get(i.id) ?? 0,
      },
      ITEM_CONTRACT,
      ITEM_COST,
    );
  });
  const est = estimateTotals(
    items.map((i) => ({ id: i.id, qty: i.qty, contractUnitPrice: i.contractUnitPrice, costUnit: i.costLabor != null || i.costMaterial != null || i.costMachine != null ? { labor: i.costLabor ?? 0, material: i.costMaterial ?? 0, machine: i.costMachine ?? 0 } : null })),
    markupsOf(ctx.project),
  );
  return {
    buildings: bl,
    singleBuilding: bl.length <= 1,
    packages: pk.map((p) => ({ ...p, partyName: parties.find((x) => x.id === p.partyId)?.name ?? null })),
    parties: parties.map((p) => ({ id: p.id, name: p.name, side: p.side })),
    items: rows,
    summary: {
      count: items.length,
      draft: items.filter((i) => i.status === 'draft').length,
      unpriced: est.unpriced.length,
      incompleteRates: rows.filter((r) => r.rateIncomplete).length,
      contractDirect: ctx.prices.contract ? est.contract.direct : null,
      costTotal: ctx.prices.cost ? est.cost.total : null,
    },
    prices: ctx.prices,
  };
}

/* ───────────── Estimate versions (Կ-9) ───────────── */

export interface SnapshotLine {
  id: string;
  code: string;
  name: string;
  unit: string;
  packageCode: string;
  packageName: string;
  qty: number;
  contractUnitPrice: number | null;
  costLabor: number | null;
  costMaterial: number | null;
  costMachine: number | null;
  status: string;
}

export async function currentSnapshot(projectId: string): Promise<SnapshotLine[]> {
  const rows = await db
    .select({ item: boqItems, pkg: workPackages })
    .from(boqItems)
    .innerJoin(workPackages, eq(workPackages.id, boqItems.packageId))
    .where(eq(boqItems.projectId, projectId))
    .orderBy(asc(workPackages.sortOrder), asc(boqItems.sortOrder), asc(boqItems.code));
  return rows.map(({ item: i, pkg }) => ({
    id: i.id,
    code: i.code,
    name: i.name,
    unit: i.unit,
    packageCode: pkg.code,
    packageName: pkg.name,
    qty: i.qty,
    contractUnitPrice: i.contractUnitPrice,
    costLabor: i.costLabor,
    costMaterial: i.costMaterial,
    costMachine: i.costMachine,
    status: i.status,
  }));
}

export function snapshotTotals(lines: SnapshotLine[], ctx: { project: ProjectCtx['project'] }) {
  const est = estimateTotals(
    lines.map((l) => ({ id: l.id, qty: l.qty, contractUnitPrice: l.contractUnitPrice, costUnit: l.costLabor != null || l.costMaterial != null || l.costMachine != null ? { labor: l.costLabor ?? 0, material: l.costMaterial ?? 0, machine: l.costMachine ?? 0 } : null })),
    markupsOf(ctx.project),
  );
  return { contractDirect: est.contract.direct, contractTotal: est.contract.total, costTotal: est.cost.total, unpriced: est.unpriced.length, lines: lines.length };
}

/** Saves a version of the estimate (on approval, or when a change request is applied by the governance module). */
export async function createEstimateVersion(ctx: ProjectCtx, label?: string | null, reason?: string | null, changeRequestId?: string | null) {
  const snap = await currentSnapshot(ctx.project.id);
  const no = await nextNo(estimateVersions, ctx.project.id);
  const [v] = await db
    .insert(estimateVersions)
    .values({ projectId: ctx.project.id, no, label: label || `v${no}`, reason: reason ?? null, changeRequestId: changeRequestId ?? null, snapshot: snap as never, totals: snapshotTotals(snap, ctx), createdBy: ctx.user.id })
    .returning();
  return v;
}

/** Կ-9: what changed between two versions — added / removed / changed lines and totals delta. */
export function diffSnapshots(a: SnapshotLine[], b: SnapshotLine[]) {
  const key = (l: SnapshotLine) => l.id;
  const am = new Map(a.map((l) => [key(l), l]));
  const bm = new Map(b.map((l) => [key(l), l]));
  const amount = (l: SnapshotLine) => round2(l.qty * (l.contractUnitPrice ?? 0));
  const cost = (l: SnapshotLine) => round2(l.qty * ((l.costLabor ?? 0) + (l.costMaterial ?? 0) + (l.costMachine ?? 0)));
  const added = b.filter((l) => !am.has(key(l))).map((l) => ({ ...l, amountA: 0, amountB: amount(l), costA: 0, costB: cost(l) }));
  const removed = a.filter((l) => !bm.has(key(l))).map((l) => ({ ...l, amountA: amount(l), amountB: 0, costA: cost(l), costB: 0 }));
  const changed = b
    .filter((l) => am.has(key(l)))
    .map((l) => {
      const o = am.get(key(l))!;
      const fields: string[] = [];
      if (Math.abs(o.qty - l.qty) > 1e-9) fields.push('qty');
      if ((o.contractUnitPrice ?? null) !== (l.contractUnitPrice ?? null)) fields.push('contractUnitPrice');
      if (cost(o) !== cost(l) && !fields.includes('qty')) fields.push('cost');
      return { ...l, qtyA: o.qty, qtyB: l.qty, priceA: o.contractUnitPrice, priceB: l.contractUnitPrice, amountA: amount(o), amountB: amount(l), costA: cost(o), costB: cost(l), fields };
    })
    .filter((x) => x.fields.length > 0);
  return { added, removed, changed };
}

/* ───────────── Units (Ծ-8) ───────────── */

const UNIT_ALIASES: Record<string, Unit> = {
  'մ': 'm', 'м': 'm', 'մ²': 'm2', 'մ2': 'm2', 'քմ': 'm2', 'ք.մ': 'm2', 'м²': 'm2', 'м2': 'm2', 'кв.м': 'm2', 'm²': 'm2', 'sqm': 'm2',
  'մ³': 'm3', 'մ3': 'm3', 'խմ': 'm3', 'խ.մ': 'm3', 'м³': 'm3', 'м3': 'm3', 'куб.м': 'm3', 'm³': 'm3', 'cum': 'm3',
  'տ': 't', 'т': 't', 'тн': 't', 'ton': 't', 'կգ': 'kg', 'кг': 'kg', 'հատ': 'pcs', 'шт': 'pcs', 'pc': 'pcs', 'կոմպլ': 'set', 'компл': 'set',
  'լ': 'l', 'л': 'l', 'ժ': 'h', 'ч': 'h', 'օր': 'day', 'дн': 'day', 'ամիս': 'month', 'мес': 'month', 'ընդհ': 'lump', 'общ': 'lump',
  'կմ': 'km', 'км': 'km', 'կվտ': 'kw', 'квт': 'kw', 'բն': 'pt', 'кв': 'pt', 'apt': 'pt',
};
export function parseUnit(v: string | null | undefined): Unit | null {
  if (!v) return null;
  const s = v.trim().toLowerCase().replace(/\.$/, '');
  if ((UNITS as readonly string[]).includes(s)) return s as Unit;
  return UNIT_ALIASES[s] ?? UNIT_ALIASES[v.trim()] ?? null;
}

/* ───────────── Excel import (Ծ-4, Ֆ-16, Ֆ-17, Ֆ-18) ───────────── */

export const IMPORT_COLUMNS = [
  { key: 'packageCode', hy: 'Փաթեթի կոդ', en: 'Package code', width: 12 },
  { key: 'packageName', hy: 'Փաթեթի անվանում', en: 'Package name', width: 28 },
  { key: 'code', hy: 'Կոդ', en: 'Code', width: 10 },
  { key: 'name', hy: 'Աշխատանքի անվանում', en: 'Work', width: 40 },
  { key: 'unit', hy: 'Միավոր', en: 'Unit', width: 8 },
  { key: 'qty', hy: 'Քանակ', en: 'Qty', width: 10 },
  { key: 'qtyFormula', hy: 'Հաշվարկ', en: 'Qty formula', width: 14 },
  { key: 'floor', hy: 'Հարկ', en: 'Floor', width: 8 },
  { key: 'location', hy: 'Տեղադիրք', en: 'Location', width: 14 },
  { key: 'rateCode', hy: 'Միավոր արժեքի կոդ', en: 'Rate code', width: 12 },
  { key: 'laborCost', hy: 'Աշխատուժ / միավոր', en: 'Labour / unit', width: 12 },
  { key: 'materialCost', hy: 'Նյութ / միավոր', en: 'Material / unit', width: 12 },
  { key: 'machineCost', hy: 'Մեքենաներ / միավոր', en: 'Machinery / unit', width: 12 },
  { key: 'contractPrice', hy: 'Պայմանագրային գին', en: 'Contract price', width: 12 },
  { key: 'laborHours', hy: 'Մարդ-ժամ / միավոր', en: 'Man-hours / unit', width: 11 },
  { key: 'machineHours', hy: 'Մեքենա-ժամ / միավոր', en: 'Machine-hours / unit', width: 11 },
  { key: 'materialCode', hy: 'Նյութի կոդ', en: 'Material code', width: 11 },
  { key: 'materialName', hy: 'Նյութի անվանում', en: 'Material name', width: 24 },
  { key: 'materialUnit', hy: 'Նյութի միավոր', en: 'Material unit', width: 8 },
  { key: 'materialPrice', hy: 'Նյութի գին', en: 'Material price', width: 11 },
  { key: 'materialNorm', hy: 'Նյութի նորմա', en: 'Material norm', width: 10 },
  { key: 'note', hy: 'Նշում', en: 'Note', width: 20 },
] as const;
type ColKey = (typeof IMPORT_COLUMNS)[number]['key'];
const NUM_COLS: ColKey[] = ['qty', 'laborCost', 'materialCost', 'machineCost', 'contractPrice', 'laborHours', 'machineHours', 'materialPrice', 'materialNorm'];

export interface ImportMaterial {
  code: string;
  name: string | null;
  unit: string | null;
  price: number | null;
  norm: number;
}
export interface ImportRow {
  row: number;
  packageCode: string;
  packageName: string | null;
  code: string;
  name: string;
  unit: string;
  qty: number;
  qtyFormula: string | null;
  floor: string | null;
  location: string | null;
  rateCode: string;
  laborCost: number | null;
  materialCost: number | null;
  machineCost: number | null;
  contractPrice: number | null;
  laborHours: number | null;
  machineHours: number | null;
  note: string | null;
  materials: ImportMaterial[];
  newPackage?: boolean;
  incomplete?: boolean;
  warnings?: string[];
}
export interface ImportError {
  row: number;
  column: string | null;
  code: string;
  value?: string | null;
}

function cellText(v: ExcelJS.CellValue): string | null {
  if (v == null) return null;
  if (typeof v === 'object') {
    if ('result' in v) return cellText((v as { result: ExcelJS.CellValue }).result);
    if ('richText' in v) return (v as { richText: { text: string }[] }).richText.map((x) => x.text).join('');
    if ('text' in v) return String((v as { text: unknown }).text);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return null;
  }
  const s = String(v).trim();
  return s === '' ? null : s;
}
function parseNumber(s: string | null): number | null | 'bad' {
  if (s == null) return null;
  const n = Number(s.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 'bad';
}

/** Reads the workbook (first sheet, header in row 1) into raw rows + per-cell errors. */
export async function parseImportFile(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    throw badRequest('bad_excel_file');
  }
  const ws = wb.worksheets[0];
  if (!ws) throw badRequest('bad_excel_file');
  const rows: ImportRow[] = [];
  const errors: ImportError[] = [];
  let last: ImportRow | null = null;
  ws.eachRow({ includeEmpty: false }, (r, rowNo) => {
    if (rowNo === 1) return;
    const raw: Partial<Record<ColKey, string | null>> = {};
    IMPORT_COLUMNS.forEach((c, i) => (raw[c.key] = cellText(r.getCell(i + 1).value)));
    if (Object.values(raw).every((v) => v == null)) return;
    const num: Partial<Record<ColKey, number | null>> = {};
    for (const k of NUM_COLS) {
      const n = parseNumber(raw[k] ?? null);
      if (n === 'bad') {
        errors.push({ row: rowNo, column: k, code: 'bad_number', value: raw[k] });
        num[k] = null;
      } else num[k] = n;
    }
    const material: ImportMaterial | null = raw.materialCode
      ? { code: raw.materialCode, name: raw.materialName ?? null, unit: raw.materialUnit ?? null, price: num.materialPrice ?? null, norm: num.materialNorm ?? 0 }
      : null;
    // A row with only material columns continues the previous line (several material norms per work).
    if (!raw.code && !raw.name && material) {
      if (!last) errors.push({ row: rowNo, column: 'code', code: 'required' });
      else last.materials.push(material);
      return;
    }
    const row: ImportRow = {
      row: rowNo,
      packageCode: raw.packageCode ?? '',
      packageName: raw.packageName ?? null,
      code: raw.code ?? '',
      name: raw.name ?? '',
      unit: raw.unit ?? '',
      qty: num.qty ?? 0,
      qtyFormula: raw.qtyFormula ?? null,
      floor: raw.floor ?? null,
      location: raw.location ?? null,
      rateCode: raw.rateCode ?? raw.code ?? '',
      laborCost: num.laborCost ?? null,
      materialCost: num.materialCost ?? null,
      machineCost: num.machineCost ?? null,
      contractPrice: num.contractPrice ?? null,
      laborHours: num.laborHours ?? null,
      machineHours: num.machineHours ?? null,
      note: raw.note ?? null,
      materials: material ? [material] : [],
    };
    rows.push(row);
    last = row;
  });
  return { rows, errors };
}

/** Validates rows against the project (packages, units, numbers) and the org norm base (Ֆ-18 conflicts). */
export async function validateImport(ctx: ProjectCtx, rows: ImportRow[], parseErrors: ImportError[] = []) {
  const errors: ImportError[] = [...parseErrors];
  const pk = await db.select().from(workPackages).where(eq(workPackages.projectId, ctx.project.id));
  const pkByCode = new Map(pk.filter((p) => packageVisible(ctx, p)).map((p) => [p.code.toLowerCase(), p]));
  const existingRates = await loadRates(and(eq(unitRates.orgId, ctx.user.orgId), isNull(unitRates.projectId)));
  const rateByCode = new Map(existingRates.map((r) => [r.code.toLowerCase(), r]));
  const mats = await db.select().from(materials).where(eq(materials.orgId, ctx.user.orgId));
  const matByCode = new Map(mats.map((m) => [m.code.toLowerCase(), m]));
  const conflicts: { row: number; rateCode: string; rateId: string; existing: Record<string, unknown>; incoming: Record<string, unknown>; fields: string[] }[] = [];
  const materialConflicts: { row: number; code: string; existingPrice: number; incomingPrice: number }[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    r.warnings = [];
    if (!r.code) errors.push({ row: r.row, column: 'code', code: 'required' });
    if (!r.name) errors.push({ row: r.row, column: 'name', code: 'required' });
    const unit = parseUnit(r.unit);
    if (!unit) errors.push({ row: r.row, column: 'unit', code: 'unknown_unit', value: r.unit });
    else r.unit = unit;
    if (r.qtyFormula) {
      const v = evalQtyFormula(r.qtyFormula);
      if (v == null) errors.push({ row: r.row, column: 'qtyFormula', code: 'bad_formula', value: r.qtyFormula });
      else if (!r.qty) r.qty = v;
      else if (Math.abs(v - r.qty) > 0.01) r.warnings.push('formula_mismatch');
    }
    if (r.qty < 0) errors.push({ row: r.row, column: 'qty', code: 'negative', value: String(r.qty) });
    for (const k of ['laborCost', 'materialCost', 'machineCost', 'contractPrice', 'laborHours', 'machineHours'] as const) {
      if ((r[k] ?? 0) < 0) errors.push({ row: r.row, column: k, code: 'negative', value: String(r[k]) });
    }
    if (!r.packageCode) errors.push({ row: r.row, column: 'packageCode', code: 'required' });
    else if (!pkByCode.has(r.packageCode.toLowerCase())) {
      if (r.packageName) r.newPackage = true;
      else errors.push({ row: r.row, column: 'packageCode', code: 'unknown_package', value: r.packageCode });
    }
    const dupKey = `${r.code}|${r.location ?? ''}|${r.floor ?? ''}`;
    if (seen.has(dupKey)) r.warnings.push('duplicate_in_file');
    seen.add(dupKey);
    for (const m of r.materials) {
      if (!m.norm || m.norm < 0) errors.push({ row: r.row, column: 'materialNorm', code: 'bad_norm', value: String(m.norm) });
      const ex = matByCode.get(m.code.toLowerCase());
      if (!ex) {
        if (m.price == null) errors.push({ row: r.row, column: 'materialPrice', code: 'material_price_required', value: m.code });
        if (!m.unit || !parseUnit(m.unit)) errors.push({ row: r.row, column: 'materialUnit', code: 'unknown_unit', value: m.unit });
        else m.unit = parseUnit(m.unit);
      } else if (m.price != null && Math.abs(ex.price - m.price) > 0.005) {
        materialConflicts.push({ row: r.row, code: ex.code, existingPrice: ex.price, incomingPrice: m.price });
      }
    }
    // Ֆ-17: empty man-hours → the line / rate is flagged incomplete.
    r.incomplete = r.laborHours == null;
    if (r.incomplete) r.warnings.push('incomplete_hours');
    // Ֆ-18: the same work already in the base with a different price or norm.
    const ex = rateByCode.get(r.rateCode.toLowerCase());
    if (ex) {
      const incoming = incomingRate(r, matByCode);
      const fields: string[] = [];
      const near = (a: number | null | undefined, b: number | null | undefined) => (a ?? 0) === (b ?? 0) || Math.abs((a ?? 0) - (b ?? 0)) < 0.005;
      if (r.laborCost != null && !near(ex.laborCost, incoming.laborCost)) fields.push('laborCost');
      if (r.machineCost != null && !near(ex.machineCost, incoming.machineCost)) fields.push('machineCost');
      if (r.contractPrice != null && !near(ex.contractPrice, incoming.contractPrice)) fields.push('contractPrice');
      if (r.laborHours != null && !near(ex.laborHours, incoming.laborHours)) fields.push('laborHours');
      if (r.machineHours != null && !near(ex.machineHours, incoming.machineHours)) fields.push('machineHours');
      if (r.materials.length) {
        const a = ex.materials.map((m) => `${m.code.toLowerCase()}:${round4(m.norm)}`).sort().join(',');
        const b = r.materials.map((m) => `${m.code.toLowerCase()}:${round4(m.norm)}`).sort().join(',');
        if (a !== b) fields.push('materials');
      } else if (r.materialCost != null && !ex.materials.length && !near(ex.materialCostOverride, r.materialCost)) fields.push('materialCost');
      if (fields.length) {
        conflicts.push({
          row: r.row,
          rateCode: ex.code,
          rateId: ex.id,
          existing: { laborCost: ex.laborCost, machineCost: ex.machineCost, materialCost: ex.materialCostOverride, contractPrice: ex.contractPrice, laborHours: ex.laborHours, machineHours: ex.machineHours, materials: ex.materials.map((m) => `${m.code} × ${m.norm}`).join(', ') },
          incoming: { laborCost: r.laborCost, machineCost: r.machineCost, materialCost: r.materialCost, contractPrice: r.contractPrice, laborHours: r.laborHours, machineHours: r.machineHours, materials: r.materials.map((m) => `${m.code} × ${m.norm}`).join(', ') },
          fields,
        });
      }
    }
  }
  const badRows = new Set(errors.map((e) => e.row));
  return {
    rows,
    errors,
    conflicts,
    materialConflicts,
    summary: { rows: rows.length, valid: rows.filter((r) => !badRows.has(r.row)).length, invalid: badRows.size, conflicts: conflicts.length, newPackages: [...new Set(rows.filter((r) => r.newPackage).map((r) => r.packageCode))] },
  };
}

function incomingRate(r: ImportRow, _mats: Map<string, unknown>) {
  return { laborCost: r.laborCost ?? 0, machineCost: r.machineCost ?? 0, contractPrice: r.contractPrice, laborHours: r.laborHours, machineHours: r.machineHours };
}

/** Writes valid rows: materials & rates into the org norm base (Ֆ-16), draft BOQ lines + one schedule segment each (Ժ-1). */
export async function commitImport(ctx: ProjectCtx, rows: ImportRow[], decisions: Record<string, 'keep' | 'replace'>, source: string) {
  const v = await validateImport(ctx, rows);
  const bad = new Set(v.errors.map((e) => e.row));
  const good = v.rows.filter((r) => !bad.has(r.row));
  const conflictRows = new Map(v.conflicts.map((c) => [c.row, c]));
  const matConflictRows = new Set(v.materialConflicts.map((c) => `${c.row}|${c.code.toLowerCase()}`));
  const stats = { lines: 0, packagesCreated: 0, ratesCreated: 0, ratesReplaced: 0, ratesKept: 0, materialsCreated: 0, materialsUpdated: 0, skipped: bad.size };
  const orgId = ctx.user.orgId;
  const factor = materialFactorOf(ctx);
  const [firstBuilding] = await db.select().from(buildings).where(eq(buildings.projectId, ctx.project.id)).orderBy(asc(buildings.sortOrder)).limit(1);
  let building = firstBuilding;
  if (!building) [building] = await db.insert(buildings).values({ projectId: ctx.project.id, code: 'B1', name: ctx.project.name }).returning();
  const pkAll = await db.select().from(workPackages).where(eq(workPackages.projectId, ctx.project.id));
  const pkByCode = new Map(pkAll.map((p) => [p.code.toLowerCase(), p]));
  const [maxSort] = await db.select({ s: boqItems.sortOrder }).from(boqItems).where(eq(boqItems.projectId, ctx.project.id)).orderBy(desc(boqItems.sortOrder)).limit(1);
  let order = (maxSort?.s ?? 0) + 1000;

  for (const r of good) {
    const decision = decisions[String(r.row)] ?? 'keep';
    // materials (Ֆ-10: one price per material)
    const matIds: { materialId: string; norm: number }[] = [];
    for (const m of r.materials) {
      const [ex] = await db.select().from(materials).where(and(eq(materials.orgId, orgId), eq(materials.code, m.code)));
      if (!ex) {
        const [nm] = await db.insert(materials).values({ orgId, code: m.code, name: m.name ?? m.code, unit: m.unit ?? 'pcs', price: m.price ?? 0 }).returning();
        stats.materialsCreated++;
        matIds.push({ materialId: nm.id, norm: m.norm });
      } else {
        if (matConflictRows.has(`${r.row}|${m.code.toLowerCase()}`) && decision === 'replace' && m.price != null) {
          await db.update(materials).set({ price: m.price, updatedAt: new Date().toISOString() }).where(eq(materials.id, ex.id));
          stats.materialsUpdated++;
        }
        matIds.push({ materialId: ex.id, norm: m.norm });
      }
    }
    // unit rate
    const [exRate] = await db.select().from(unitRates).where(and(eq(unitRates.orgId, orgId), isNull(unitRates.projectId), eq(unitRates.code, r.rateCode)));
    const rateVals = {
      name: r.name,
      unit: r.unit,
      laborCost: r.laborCost ?? 0,
      machineCost: r.machineCost ?? 0,
      materialCostOverride: matIds.length ? null : r.materialCost,
      contractPrice: r.contractPrice,
      laborHours: r.laborHours,
      machineHours: r.machineHours,
      incomplete: !!r.incomplete,
      source: `import: ${source}`,
      updatedAt: new Date().toISOString(),
    };
    let rateId: string;
    if (!exRate) {
      const [nr] = await db.insert(unitRates).values({ ...rateVals, orgId, code: r.rateCode }).returning();
      rateId = nr.id;
      if (matIds.length) await db.insert(unitRateMaterials).values(matIds.map((m) => ({ ...m, rateId })));
      stats.ratesCreated++;
    } else if (conflictRows.has(r.row) && decision === 'replace') {
      rateId = exRate.id;
      await db.update(unitRates).set(rateVals).where(eq(unitRates.id, rateId));
      if (matIds.length) {
        await db.delete(unitRateMaterials).where(eq(unitRateMaterials.rateId, rateId));
        await db.insert(unitRateMaterials).values(matIds.map((m) => ({ ...m, rateId })));
      }
      stats.ratesReplaced++;
    } else {
      rateId = exRate.id;
      stats.ratesKept++;
    }
    const [rate] = (await loadRates(and(eq(unitRates.id, rateId)))) as RateWithMaterials[];
    const prices = frozenPrices(rate, factor);
    // package
    let pkg = pkByCode.get(r.packageCode.toLowerCase());
    if (!pkg) {
      [pkg] = await db
        .insert(workPackages)
        .values({ projectId: ctx.project.id, buildingId: building.id, code: r.packageCode, name: r.packageName ?? r.packageCode, sortOrder: pkByCode.size, partyId: ctx.side === 'contractor' && ctx.partyId && ctx.user.orgId !== ctx.project.orgId ? ctx.partyId : null })
        .returning();
      pkByCode.set(r.packageCode.toLowerCase(), pkg);
      stats.packagesCreated++;
    }
    const [item] = await db
      .insert(boqItems)
      .values({ projectId: ctx.project.id, packageId: pkg.id, code: r.code, name: r.name, unit: r.unit, qty: r.qty, qtyFormula: r.qtyFormula, floor: r.floor, location: r.location, note: r.note, rateId, ...prices, status: 'draft', sortOrder: order++ })
      .returning();
    await db.insert(scheduleSegments).values({ projectId: ctx.project.id, boqItemId: item.id, qty: item.qty, sortOrder: item.sortOrder * 10 });
    stats.lines++;
  }
  return stats;
}

/* ───────────── Excel writers ───────────── */

export function headerStyle(ws: ExcelJS.Worksheet, rowNo = 1) {
  const row = ws.getRow(rowNo);
  row.font = { bold: true };
  row.alignment = { vertical: 'middle', wrapText: true };
  row.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    c.border = { bottom: { style: 'thin', color: { argb: 'FF94A3B8' } } };
  });
}

export async function importTemplate(lang: string) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('BOQ');
  ws.columns = IMPORT_COLUMNS.map((c) => ({ header: lang === 'en' ? c.en : `${c.hy} / ${c.en}`, key: c.key, width: c.width }));
  ws.addRow({ packageCode: 'WP-01', packageName: 'Հողային աշխատանքներ', code: '01.001', name: 'Փոսորակի մշակում', unit: 'm3', qty: 935, qtyFormula: '850×1.1', rateCode: 'R-01', laborCost: 300, machineCost: 1500, materialCost: 0, contractPrice: 2800, laborHours: 0.1, machineHours: 0.05 });
  ws.addRow({ packageCode: 'WP-02', packageName: 'Հիմքեր', code: '02.001', name: 'Հիմքային սալի բետոնացում', unit: 'm3', qty: 120, floor: '-1', rateCode: 'R-03', laborCost: 9000, machineCost: 3000, contractPrice: 66000, laborHours: 2.5, machineHours: 0.3, materialCode: 'M-CON30', materialName: 'Բետոն B30', materialUnit: 'm3', materialPrice: 41000, materialNorm: 1.02 });
  ws.addRow({ materialCode: 'M-RB500', materialName: 'Ամրան A500C', materialUnit: 't', materialPrice: 420000, materialNorm: 0.08 });
  headerStyle(ws);
  ws.getRow(1).height = 32;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const info = wb.addWorksheet('Info');
  info.getColumn(1).width = 110;
  [
    'Լրացրեք մեկ տող յուրաքանչյուր աշխատանքի համար։ Լրացուցիչ նյութերի նորմաները գրեք հաջորդ տողերում՝ միայն նյութի սյունակներով։',
    'Միավորները՝ ' + UNITS.join(', ') + ' (ընդունվում են նաև մ², քմ, մ³, խմ, հատ …)։',
    'Եթե մարդ-ժամը դատարկ է, աշխատանքը նշվում է որպես թերի (Ֆ-17)։ Ներմուծված գներն ու նորմաներն անցնում են նորմատիվ բազա (Ֆ-16)։',
    'One row per work item. Extra material norms go to the following rows with only the material columns filled.',
    'Empty man-hours → the rate is flagged incomplete. Imported prices and norms are added to the organization norm base.',
  ].forEach((t) => info.addRow([t]));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
