export interface BoqItem {
  id: string;
  packageId: string;
  code: string;
  name: string;
  unit: string;
  qty: number;
  qtyFormula: string | null;
  floor: string | null;
  location: string | null;
  rateId: string | null;
  rateCode: string | null;
  rateIncomplete: boolean;
  contractUnitPrice: number | null;
  contractAmount: number | null;
  costLabor: number | null;
  costMaterial: number | null;
  costMachine: number | null;
  costUnit: number | null;
  costAmount: number | null;
  status: 'draft' | 'approved';
  approvedQty: number | null;
  note: string | null;
  priced: boolean;
  doneQty: number;
  sortOrder: number;
}
export interface Building {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
}
export interface Pkg {
  id: string;
  buildingId: string;
  partyId: string | null;
  partyName: string | null;
  code: string;
  name: string;
  sortOrder: number;
  plannedStart: string | null;
  plannedFinish: string | null;
}
export interface Party {
  id: string;
  name: string;
  side: string;
}
export interface ScopeData {
  buildings: Building[];
  singleBuilding: boolean;
  packages: Pkg[];
  parties: Party[];
  items: BoqItem[];
  summary: { count: number; draft: number; unpriced: number; incompleteRates: number; contractDirect: number | null; costTotal: number | null };
  prices: { contract: boolean; cost: boolean };
}
export interface RateOption {
  id: string;
  code: string;
  name: string;
  unit: string;
  projectId: string | null;
  incomplete: boolean;
  contractPrice: number | null;
  costLabor: number | null;
  costMaterial: number | null;
  costMachine: number | null;
}
