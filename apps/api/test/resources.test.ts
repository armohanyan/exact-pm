import { describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';

/** Runs against the seeded database (npm run seed). Changes are kept minimal (tiny quantities) or reverted. */
describe('resources & daily log', async () => {
  const app = await buildApp();
  const lilit = await session(app, 'lilit@exact.am'); // developer PM — must not see cost/purchase prices
  const ruben = await session(app, 'ruben@norma.am'); // contractor PM
  const vardan = await session(app, 'vardan@norma.am'); // warehouse keeper (no approval right)
  const gevorg = await session(app, 'gevorg@norma.am'); // chief engineer (stock_issue approval)
  const tigran = await session(app, 'tigran@norma.am'); // site engineer (no prices)
  const pid = await projectId(lilit, 'ARV-B');
  const base = `/projects/${pid}`;
  const meta = (await vardan.get(`${base}/resources/meta`)).body;
  const wp = (code: string) => meta.packages.find((p: any) => p.code === code).id as string;
  const mat = (code: string) => meta.materials.find((m: any) => m.code === code).id as string;
  const mainWh = meta.warehouses.find((w: any) => w.name.includes('Կենտրոնական')).id as string;

  it('computes demand from norms × qty spread by month (Ռ-1)', async () => {
    const d = (await ruben.get(`${base}/resources/demand`)).body;
    expect(d.months.length).toBeGreaterThan(10);
    expect(d.labor.total).toBeGreaterThan(0);
    const con = d.materials.find((m: any) => m.code === 'M-CON25');
    expect(con.total).toBeGreaterThan(5000);
    expect(con.cost).toBeGreaterThan(0);
    const dev = (await lilit.get(`${base}/resources/demand`)).body;
    expect(dev.materials.find((m: any) => m.code === 'M-CON25').cost).toBeNull();
  });

  it('rejects an issue without a work package (Ռ-4)', async () => {
    const r = await vardan.post(`${base}/resources/issues`, { warehouseId: mainWh, materialId: mat('M-GRAV'), qty: 1, date: '2026-12-27' });
    expect(r.status).toBe(400);
  });

  it('never lets stock go negative (Ռ-4)', async () => {
    const r = await vardan.post(`${base}/resources/issues`, { warehouseId: mainWh, materialId: mat('M-GRAV'), qty: 999999, packageId: wp('WP-01'), date: '2026-12-27' });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('insufficient_stock');
    expect(r.body.details.available).toBeGreaterThanOrEqual(0);
  });

  it('warns when issuing above plan and requires stock_issue to approve (Ռ-5, Ռ-6)', async () => {
    const r = await vardan.post(`${base}/resources/issues`, { warehouseId: mainWh, materialId: mat('M-GRAV'), qty: 0.01, packageId: wp('WP-01'), date: '2026-12-27', note: 'test' });
    expect(r.status).toBe(200);
    expect(r.body.move.status).toBe('pending');
    expect(r.body.warnings[0]?.code).toBe('over_plan'); // WP-01 gravel was already issued above the norm
    const id = r.body.move.id;
    const denied = await vardan.post(`${base}/resources/issues/${id}/approve`);
    expect(denied.status).toBe(403);
    const ok = await gevorg.post(`${base}/resources/issues/${id}/approve`);
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('approved');
    const again = await gevorg.post(`${base}/resources/issues/${id}/approve`);
    expect(again.status).toBe(409);
    // a second one is rejected by the approver
    const r2 = await vardan.post(`${base}/resources/issues`, { warehouseId: mainWh, materialId: mat('M-GRAV'), qty: 0.01, packageId: wp('WP-01'), date: '2026-12-27' });
    expect((await gevorg.post(`${base}/resources/issues/${r2.body.move.id}/reject`, { comment: 'test' })).status).toBe(200);
  });

  it('masks purchase prices for the developer side (Ֆ-6, Կղ-2)', async () => {
    const dev = (await lilit.get(`${base}/resources/orders`)).body;
    const con = (await ruben.get(`${base}/resources/orders`)).body;
    expect(dev.length).toBeGreaterThan(5);
    expect(dev.every((o: any) => o.total === null)).toBe(true);
    expect(con.some((o: any) => o.total > 0)).toBe(true);
    const det = (await lilit.get(`${base}/resources/orders/${dev[0].id}`)).body;
    expect(det.lines.every((l: any) => l.unitPrice === null && l.amount === null)).toBe(true);
    const stock = (await lilit.get(`${base}/resources/stock`)).body;
    expect(stock.rows.every((s: any) => s.avgPrice === null && s.value === null)).toBe(true);
    const inv = (await lilit.get(`${base}/resources/invoices`)).body;
    expect(inv.every((i: any) => i.amount === null)).toBe(true);
  });

  it('warns about prices above the estimate on a PO and three-way mismatches on invoices (Ֆ-20 … Ֆ-23)', async () => {
    const pc = await ruben.post(`${base}/resources/orders/price-check`, { date: '2026-12-27', currency: 'AMD', fxRate: 1, lines: [{ materialId: mat('M-CON25'), unitPrice: 45000 }] });
    expect(pc.body.warnings[0].code).toBe('price_above_estimate');
    const inv = (await ruben.get(`${base}/resources/invoices`)).body;
    const mism = inv.find((i: any) => i.no === 'KS-2026-112');
    expect(mism.warningCodes).toContain('invoiced_above_received');
    const det = (await ruben.get(`${base}/resources/invoices/${mism.id}`)).body;
    expect(det.comparison[0].ordered).toBe(12500);
    expect(det.comparison[0].invoiced).toBe(12800);
  });

  it('records a daily log; cost is estimated for site staff and hidden from them (Վ-5, Ռ-7)', async () => {
    const date = '2026-12-27';
    const put = await tigran.put(`${base}/daily-log/by-date/${date}`, {
      weather: 'frost',
      temperature: -7,
      notes: 'test',
      entries: [
        { kind: 'labor', packageId: wp('WP-04'), count: 4, hours: 32 },
        { kind: 'machine', packageId: wp('WP-04'), description: 'Ամբարձիչ', hours: 3 },
      ],
    });
    expect(put.status).toBe(200);
    try {
      const own = (await tigran.get(`${base}/daily-log/by-date/${date}`)).body;
      expect(own.entries).toHaveLength(2);
      expect(own.entries.every((e: any) => e.cost === null)).toBe(true);
      const con = (await ruben.get(`${base}/daily-log/by-date/${date}`)).body;
      expect(con.entries.find((e: any) => e.kind === 'labor').cost).toBeGreaterThan(0);
    } finally {
      await ruben.del(`${base}/daily-log/logs/${put.body.id}`);
    }
  });
});

/** Test helpers (log in as a seeded user and call the API). */
async function session(app: FastifyInstance, email: string) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'Demo1234!' } });
  expect(r.statusCode).toBe(200);
  const cookie = `token=${r.cookies.find((c) => c.name === 'token')!.value}`;
  const call = async (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: unknown) => {
    const res = await app.inject({ method, url: `/api${url}`, headers: { cookie }, ...(payload !== undefined ? { payload: payload as object } : {}) });
    let body: any = null;
    try {
      body = res.json();
    } catch {
      body = res.body;
    }
    return { status: res.statusCode, body };
  };
  return {
    get: (u: string) => call('GET', u),
    post: (u: string, p: unknown = {}) => call('POST', u, p),
    patch: (u: string, p: unknown) => call('PATCH', u, p),
    put: (u: string, p: unknown) => call('PUT', u, p),
    del: (u: string) => call('DELETE', u),
  };
}

async function projectId(s: Awaited<ReturnType<typeof session>>, code: string) {
  const r = await s.get('/projects');
  return r.body.find((p: { code: string }) => p.code === code).id as string;
}
