import { describe, expect, it } from 'vitest';
import { applyMarkups, unitCost } from './estimate';
import { computeAct } from './act';
import { evalQtyFormula } from './money';
import { criticalPath, wouldCycle } from './schedule';
import { projectIndicators, trafficLight } from './evm';
import { cashFlow } from './cashflow';
import { monthShare, workdaysBetween } from './calendar';
import { moduleLevel, priceVisibility } from '../permissions';
import { hasFeature } from '../plans';

describe('estimate', () => {
  it('Ֆ-8 material = norm × price × factor; Ֆ-7 three parts', () => {
    const c = unitCost({ laborCost: 1000, machineCost: 200, materials: [{ materialId: 'a', norm: 1.02, price: 38000 }] }, 1.02);
    expect(c.material).toBe(39535.2);
    expect(c.total).toBe(40735.2);
  });
  it('Ֆ-9 markups are added one after another', () => {
    const m = applyMarkups(1000, { materialFactor: 1, overheadPct: 10, profitPct: 10, contingencyPct: 0, vatPct: 20 });
    expect(m.overhead).toBe(100);
    expect(m.profit).toBe(110);
    expect(m.total).toBe(1452);
  });
  it('Ծ-7 quantity formula', () => {
    expect(evalQtyFormula('217 × 1.1')).toBe(238.7);
    expect(evalQtyFormula('(12+4)*3,5')).toBe(56);
    expect(evalQtyFormula('2+alert(1)')).toBeNull();
  });
});

describe('schedule', () => {
  it('rejects cycles', () => {
    expect(wouldCycle([{ fromId: 'a', toId: 'b' }, { fromId: 'b', toId: 'c' }], 'c', 'a')).toBe(true);
    expect(wouldCycle([{ fromId: 'a', toId: 'b' }], 'a', 'c')).toBe(false);
  });
  it('finds the critical chain', () => {
    const bars = [
      { id: 'a', start: '2026-01-01', finish: '2026-01-10' },
      { id: 'b', start: '2026-01-11', finish: '2026-01-20' },
      { id: 'c', start: '2026-01-11', finish: '2026-01-14' },
    ];
    const cp = criticalPath(bars, [{ fromId: 'a', toId: 'b' }, { fromId: 'a', toId: 'c' }]);
    expect([...cp.critical].sort()).toEqual(['a', 'b']);
    expect(cp.float.get('c')).toBe(6);
  });
  it('calendar helpers', () => {
    expect(workdaysBetween('2026-12-28', '2027-01-03')).toBe(3); // Mon 28 – Wed 30; Dec 31, Jan 1, Jan 2 are holidays, Jan 3 is Sunday
    expect(monthShare('2026-01-16', '2026-02-14', '2026-01')).toBeCloseTo(16 / 30);
  });
});

describe('evm & traffic', () => {
  it('Վ-14 thresholds', () => {
    expect(trafficLight(0.05)).toBe('green');
    expect(trafficLight(-0.07)).toBe('yellow');
    expect(trafficLight(0.11)).toBe('red');
  });
  it('indicators', () => {
    const r = projectIndicators({
      lines: [{ id: 'x', budget: 1000, qty: 10, doneQty: 4, start: '2026-01-01', finish: '2026-01-10' }],
      actualCost: 500,
      dataDate: '2026-01-05',
      plannedStart: '2026-01-01',
      plannedFinish: '2026-01-10',
    });
    expect(r.pv).toBe(500);
    expect(r.ev).toBe(400);
    expect(r.spi).toBe(0.8);
    expect(r.cpi).toBe(0.8);
    expect(r.costVariance).toBe(100);
    expect(r.scheduleDays).toBeGreaterThan(0);
  });
});

describe('act', () => {
  it('computes the Excel-like act with deductions (Ֆ-12)', () => {
    const a = computeAct(
      [{ boqItemId: '1', code: '01', name: 'Concrete', unit: 'm3', building: 'B', workPackage: 'WP', contractQty: 100, unitPrice: 1000, prevQty: 40, currentQty: 20 }],
      { materialFactor: 1, overheadPct: 0, profitPct: 0, contingencyPct: 0, vatPct: 20 },
      { advanceRecoveryPct: 10, advanceRemaining: 100000, retentionPct: 5, other: 0 },
    );
    expect(a.rows[0].cumQty).toBe(60);
    expect(a.rows[0].remainQty).toBe(40);
    expect(a.totals.total).toBe(24000);
    expect(a.totals.payable).toBe(24000 - 2400 - 1200);
    expect(a.overContract).toEqual([]);
  });
});

describe('cash flow', () => {
  it('spreads cost by month and delays billing (Ֆ-24)', () => {
    const rows = cashFlow({
      bars: [{ start: '2026-01-01', finish: '2026-01-31', outflow: 100, inflow: 200 }],
      entries: [{ date: '2026-02-10', amount: 50, direction: 'in', planned: false }],
      from: '2026-01-01',
      to: '2026-03-31',
      paymentDelayDays: 30,
      retentionPct: 10,
    });
    expect(rows[0].plannedOut).toBe(100);
    expect(rows[1].actualIn).toBe(50);
    expect(rows[2].plannedIn).toBe(180);
  });
});

describe('access', () => {
  it('Շ-10 several roles → highest level; Շ-7 site engineer has no dashboard', () => {
    expect(moduleLevel(['site_engineer'], 'dashboard')).toBe('none');
    expect(moduleLevel(['site_engineer', 'finance'], 'finance')).toBe('edit');
  });
  it('Կղ-2 / Շ-9 price visibility', () => {
    expect(priceVisibility({ roles: ['pm'], side: 'developer' })).toEqual({ contract: true, cost: false });
    expect(priceVisibility({ roles: ['pm'], side: 'contractor' })).toEqual({ contract: true, cost: true });
    expect(priceVisibility({ roles: ['site_engineer'], side: 'contractor' }).contract).toBe(false);
    expect(priceVisibility({ roles: ['site_engineer'], side: 'contractor', canSeePrices: true }).contract).toBe(true);
  });
  it('Հ-* tiers', () => {
    expect(hasFeature(1, 'actuals')).toBe(false);
    expect(hasFeature(2, 'multiWarehouse')).toBe(false);
    expect(hasFeature(3, 'programs')).toBe(true);
  });
});
