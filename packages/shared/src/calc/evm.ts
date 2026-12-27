import { addDays, diffDays, plannedFraction } from './calendar';
import { round2, sum } from './money';

export type Traffic = 'green' | 'yellow' | 'red';

/** Վ-14: up to 5% green, 5–10% yellow, more red. Input is a deviation ratio (0.07 = 7%). */
export function trafficLight(deviation: number): Traffic {
  const a = Math.abs(deviation);
  if (a <= 0.05) return 'green';
  if (a <= 0.1) return 'yellow';
  return 'red';
}

export interface EvmLine {
  id: string;
  budget: number; // planned value of the whole line (BAC share)
  qty: number;
  doneQty: number; // approved executed quantity up to the data date
  start: string | null;
  finish: string | null;
}

/**
 * Project indicators for the PM dashboard (section "Նախագծի ղեկավարի Dashboard").
 * actualCost is the cost ledger total (issues from stock + daily labour/machinery + other expenses) or,
 * for a developer project, the approved acts paid to contractors.
 */
export function projectIndicators(args: {
  lines: EvmLine[];
  actualCost: number;
  dataDate: string;
  plannedStart: string;
  plannedFinish: string;
}) {
  const { lines, dataDate } = args;
  const bac = round2(sum(lines.map((l) => l.budget)));
  const pv = round2(sum(lines.map((l) => l.budget * plannedFraction(l.start, l.finish, dataDate))));
  const ev = round2(sum(lines.map((l) => (l.qty > 0 ? l.budget * Math.min(1, l.doneQty / l.qty) : 0))));
  const ac = round2(args.actualCost);
  const spi = pv > 0 ? ev / pv : 1;
  const cpi = ac > 0 ? ev / ac : 1;
  const plannedPct = bac > 0 ? pv / bac : 0;
  const actualPct = bac > 0 ? ev / bac : 0;
  const totalDays = Math.max(1, diffDays(args.plannedFinish, args.plannedStart) + 1);
  // Forecast finish: remaining duration stretched by SPI (simple, explainable).
  const elapsed = Math.max(0, diffDays(dataDate, args.plannedStart) + 1);
  const remaining = Math.max(0, totalDays - elapsed);
  const forecastFinish =
    dataDate < args.plannedStart ? args.plannedFinish : addDays(dataDate, Math.round(remaining / Math.max(spi, 0.3)) /* SPI floored so an early zero-progress month does not explode the forecast */);
  const scheduleDays = diffDays(forecastFinish, args.plannedFinish); // + = late
  const costVariance = round2(ac - ev); // + = overspent
  const eac = round2(cpi > 0 ? bac / cpi : bac);
  return {
    bac,
    pv,
    ev,
    ac,
    spi: round2(spi * 100) / 100,
    cpi: round2(cpi * 100) / 100,
    plannedPct,
    actualPct,
    forecastFinish,
    scheduleDays,
    scheduleTraffic: trafficLight(scheduleDays / totalDays),
    costVariance,
    costTraffic: trafficLight(ev > 0 ? costVariance / ev : 0),
    eac,
    eacTraffic: trafficLight(bac > 0 ? (eac - bac) / bac : 0),
  };
}

export type ProjectIndicators = ReturnType<typeof projectIndicators>;

/** Deviation used to sort projects worst-first on program/portfolio screens (Վ-4). */
export const deviationScore = (i: Pick<ProjectIndicators, 'spi' | 'cpi'>) => Math.max(Math.abs(1 - i.spi), Math.abs(1 - i.cpi));
