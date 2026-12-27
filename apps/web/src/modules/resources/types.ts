export interface Meta {
  packages: { id: string; code: string; name: string; partyId: string | null; active: boolean }[];
  items: { id: string; code: string; name: string; unit: string; packageId: string; rateId: string | null }[];
  warehouses: { id: string; name: string; location: string | null }[];
  materials: { id: string; code: string; name: string; unit: string; price: number | null; currency: string }[];
  suppliers: string[];
  currency: string;
  dataDate: string;
  canApproveIssue: boolean;
  multiWarehouse: boolean;
  autoWriteOff: boolean;
}

export type Bucket = Record<string, number>;
export interface Demand {
  months: string[];
  workdays: Record<string, number>;
  labor: { total: number; byMonth: Bucket; workers: Bucket };
  machine: { total: number; byMonth: Bucket };
  materials: { materialId: string; code: string; name: string; unit: string; price: number | null; total: number; cost: number | null; byMonth: Bucket; costByMonth: Bucket }[];
  materialCostByMonth: Bucket;
  materialCostTotal: number | null;
  pricesHidden: boolean;
  lines: {
    boqItemId: string;
    code: string;
    name: string;
    unit: string;
    qty: number;
    packageId: string;
    packageCode: string;
    packageName: string;
    start: string | null;
    finish: string | null;
    hasRate: boolean;
    laborHours: number;
    machineHours: number;
    laborByMonth: Bucket;
    machineByMonth: Bucket;
    materials: { materialId: string; code: string; name: string; unit: string; qty: number; price: number | null; cost: number | null }[];
  }[];
}

export interface CompareRow {
  packageId: string;
  packageCode: string;
  packageName: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  planned: number;
  plannedToDate: number;
  issued: number;
  pending: number;
  issuedValue: number | null;
  pctOfPlan: number | null;
  overPlan: boolean;
}

export interface Warning {
  code: string;
  materialId?: string;
  poLineId?: string;
  unitPrice?: number | null;
  basePrice?: number | null;
  pct?: number;
  materialName?: string;
  ordered?: number;
  received?: number;
  invoiced?: number;
  planned?: number;
  issued?: number;
  over?: number;
}

export interface OrderListRow {
  id: string;
  no: string;
  supplier: string;
  status: string;
  orderDate: string;
  expectedDate: string | null;
  currency: string;
  fxRate: number;
  total: number | null;
  receivedPct: number;
  invoiceCount: number;
  mismatch: boolean;
  lineCount: number;
}

export interface OrderDetail extends OrderListRow {
  warehouseId: string | null;
  note: string | null;
  lines: {
    id: string;
    materialId: string;
    packageId: string | null;
    qty: number;
    unitPrice: number | null;
    amount: number | null;
    receivedQty: number;
    invoicedQty: number;
    materialCode: string;
    materialName: string;
    unit: string;
    basePrice: number | null;
  }[];
  warnings: Warning[];
  receipts: { id: string; date: string; poLineId: string | null; qty: number; warehouseName: string; unitPrice: number | null }[];
  invoices: { id: string; no: string; date: string; status: string; paidAt: string | null; amount: number | null }[];
}

export interface StockRow {
  warehouseId: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  inQty: number;
  outQty: number;
  pendingOut: number;
  balance: number;
  available: number;
  avgPrice: number | null;
  value: number | null;
  basePrice: number | null;
}

export interface MoveRow {
  id: string;
  warehouseId: string;
  materialId: string;
  type: 'in' | 'out' | 'adjust';
  qty: number;
  unitPrice: number | null;
  value: number | null;
  date: string;
  packageId: string | null;
  boqItemId: string | null;
  status: string;
  auto: boolean;
  note: string | null;
  materialCode: string;
  materialName: string;
  unit: string;
  warehouseName: string;
  packageCode: string | null;
  packageName: string | null;
  boqCode: string | null;
  boqName: string | null;
  createdByName: string | null;
}

export interface InvoiceRow {
  id: string;
  poId: string | null;
  poNo: string | null;
  no: string;
  supplier: string;
  date: string;
  currency: string;
  amount: number | null;
  status: string;
  paidAt: string | null;
  lines: { poLineId: string; qty: number; unitPrice: number | null }[];
  warningCount: number;
  warningCodes: string[];
}
export interface InvoiceDetail extends InvoiceRow {
  comparison: { poLineId: string; materialName: string; unit: string; ordered: number; received: number; invoiced: number; thisInvoice: number; poPrice: number | null; invoicePrice: number | null; ok: boolean }[];
  warnings: Warning[];
}
