/** Shapes returned by GET /projects/:id/schedule */
export interface Segment {
  id: string;
  label: string | null;
  qty: number;
  start: string | null;
  finish: string | null;
  effStart: string | null;
  effFinish: string | null;
  inherited: boolean;
  actualStart: string | null;
  actualFinish: string | null;
  hiddenForParties?: string[];
  critical: boolean;
  float: number | null;
  baselineStart: string | null;
  baselineFinish: string | null;
  slipDays: number | null;
}
export interface Row {
  boqItemId: string;
  code: string;
  name: string;
  unit: string;
  qty: number;
  floor: string | null;
  note: string | null;
  needsReschedule: boolean;
  packageId: string;
  doneQty: number;
  plannedStart: string | null;
  plannedFinish: string | null;
  actualStart: string | null;
  donePct: number;
  delayed: boolean;
  daysLate: number;
  lateStart: boolean;
  active: boolean;
  canEdit: boolean;
  critical: boolean;
  slipDays: number | null;
  segments: Segment[];
}
export interface Pkg {
  id: string;
  code: string;
  name: string;
  buildingId: string;
  buildingName: string;
  partyId: string | null;
  partyName: string | null;
  plannedStart: string | null;
  plannedFinish: string | null;
  active: boolean;
  canEdit: boolean;
}
export interface DepRow {
  id: string;
  fromId: string;
  toId: string;
  lagDays: number;
  violated: boolean;
}
export interface ScheduleView {
  dataDate: string;
  range: { from: string; to: string };
  packages: Pkg[];
  rows: Row[];
  deps: DepRow[];
  criticalIds: string[];
  projectFinish: string | null;
  unscheduled: string[];
  needsReschedule: string[];
  baseline: { id: string; no: number; reason: string | null; createdAt: string } | null;
  parties: { id: string; name: string; side: string }[];
  viewer: { partyId: string | null; partyView: boolean; canEdit: boolean; developer: boolean };
  gates: { id: string; name: string; packageId: string | null; boqItemId: string | null; status: string; date: string }[];
}
export interface Overview {
  delayed: Array<{ boqItemId: string; code: string; name: string; packageName: string; plannedFinish: string | null; donePct: number; critical: boolean; daysLate: number }>;
  criticalIds: string[];
  unscheduledCount: number;
  needsRescheduleCount: number;
}
export interface BaselineRow {
  id: string;
  no: number;
  reason: string | null;
  createdAt: string;
  segments: number;
}
