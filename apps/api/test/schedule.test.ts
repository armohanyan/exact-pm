import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { scheduleOverview } from '../src/lib/scheduleCalc';
import type { FastifyInstance } from 'fastify';

/** Runs against the seeded database (npm run seed). Every test restores what it changes. */
describe('schedule', async () => {
  const app = await buildApp();
  const lilit = await session(app, 'lilit@exact.am'); // developer PM
  const ruben = await session(app, 'ruben@norma.am'); // contractor (Norma) PM
  const pid = await projectId(lilit, 'ARV-B');
  const base = `/projects/${pid}`;
  const sched = async (s = lilit) => (await s.get(`${base}/schedule`)).body;
  const row = (v: any, code: string) => v.rows.find((r: any) => r.code === code);

  it('lists BOQ lines as rows with critical path, baseline slip and unscheduled lines (Ժ-1, Ժ-3, Ժ-6)', async () => {
    const v = await sched();
    expect(v.rows.length).toBeGreaterThan(20);
    expect(v.criticalIds.length).toBeGreaterThan(0);
    expect(v.baseline?.no).toBe(1);
    expect(row(v, '03.002').slipDays).toBe(14);
    expect(v.unscheduled).toContain(row(v, '02.004').boqItemId);
    const ov = await scheduleOverview(pid, '2026-12-27');
    expect(ov.delayed.some((d) => d.code === '03.002')).toBe(true);
    expect(ov.unscheduledCount).toBeGreaterThanOrEqual(1);
  });

  it('rejects a dependency cycle (Ժ-6)', async () => {
    const v = await sched();
    const a = row(v, '01.001').segments[0].id; // 01.001 → 02.003 → 02.002 exist
    const c = row(v, '02.002').segments[0].id;
    const r = await lilit.post(`${base}/schedule/deps`, { fromId: c, toId: a, lagDays: 0 });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('dependency_cycle');
  });

  it('validates split quantities and merges back (Ժ-5)', async () => {
    const v = await sched();
    const r0 = row(v, '05.002');
    expect(r0.segments).toHaveLength(1);
    const seg = r0.segments[0];
    const bad = await lilit.post(`${base}/schedule/items/${r0.boqItemId}/split`, { parts: [{ qty: 500 }, { qty: 500 }] });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('split_qty_mismatch');
    const ok = await lilit.post(`${base}/schedule/items/${r0.boqItemId}/split`, {
      parts: [
        { label: 'Հատված Ա', qty: 600, start: seg.start, finish: '2027-06-05' },
        { label: 'Հատված Բ', qty: 500, start: '2027-06-07', finish: seg.finish },
      ],
    });
    expect(ok.status).toBe(200);
    expect(row(await sched(), '05.002').segments).toHaveLength(2);
    const m = await lilit.post(`${base}/schedule/items/${r0.boqItemId}/merge`);
    expect(m.status).toBe(200);
    const after = row(await sched(), '05.002').segments;
    expect(after).toHaveLength(1);
    expect(after[0].id).toBe(seg.id); // dependencies and baseline stay attached
    expect(after[0].qty).toBe(r0.qty);
    expect(after[0].start).toBe(seg.start);
    expect(after[0].finish).toBe(seg.finish);
  });

  it('moves resource demand to another month when dates change (Ժ-4)', async () => {
    const v = await sched();
    const r0 = row(v, '05.001'); // roof insulation, May 2027, material M-INS
    const seg = r0.segments[0];
    const demand = async () => (await lilit.get(`${base}/resources/demand`)).body.materials.find((m: any) => m.code === 'M-INS');
    const before = await demand();
    expect(before.byMonth['2027-05']).toBeGreaterThan(0);
    expect(before.byMonth['2027-08'] ?? 0).toBe(0);
    const p = await lilit.patch(`${base}/schedule/segments/${seg.id}`, { start: '2027-08-02', finish: '2027-08-28' });
    expect(p.status).toBe(200);
    const after = await demand();
    expect(after.byMonth['2027-05'] ?? 0).toBe(0);
    expect(after.byMonth['2027-08']).toBeCloseTo(before.total, 2);
    await lilit.patch(`${base}/schedule/segments/${seg.id}`, { start: seg.start, finish: seg.finish });
  });

  it('applies party visibility: passive rows, hidden segments, own-package editing only (Կղ-4 … Կղ-6, Կղ-11)', async () => {
    const v = await sched();
    const norma = v.parties.find((p: any) => p.name.includes('Norma')).id;
    const facadeSeg = row(v, '07.001').segments[0];
    // developer party filter (Կղ-4)
    const filtered = (await lilit.get(`${base}/schedule?partyId=${norma}`)).body;
    expect(filtered.rows.every((r: any) => !r.code.startsWith('07'))).toBe(true);
    // contractor sees other parties' rows as passive (Կղ-5)
    const c1 = await sched(ruben);
    expect(row(c1, '07.002').active).toBe(false);
    expect(row(c1, '03.001').active).toBe(true);
    expect(row(c1, '07.002').segments[0].hiddenForParties).toBeUndefined();
    // contractor cannot change another party's dates (Կղ-11)
    const deny = await ruben.patch(`${base}/schedule/segments/${row(c1, '07.002').segments[0].id}`, { start: '2027-03-02' });
    expect(deny.status).toBe(403);
    // contractor cannot hide segments; developer can (Կղ-6)
    expect((await ruben.patch(`${base}/schedule/segments/${facadeSeg.id}/visibility`, { hiddenForParties: [norma] })).status).toBe(403);
    expect((await lilit.patch(`${base}/schedule/segments/${facadeSeg.id}/visibility`, { hiddenForParties: [norma] })).status).toBe(200);
    try {
      const c2 = await sched(ruben);
      expect(row(c2, '07.001')).toBeUndefined();
      expect(c2.deps.some((d: any) => d.fromId === facadeSeg.id || d.toId === facadeSeg.id)).toBe(false);
      expect(row(await sched(), '07.001')).toBeDefined(); // developer still sees it
    } finally {
      await lilit.patch(`${base}/schedule/segments/${facadeSeg.id}/visibility`, { hiddenForParties: [] });
    }
  });

  it('inherits package dates and clears the reschedule flag (Ժ-7, Կ-7)', async () => {
    const v = await sched();
    const r0 = row(v, '02.004');
    const pkgId = r0.packageId;
    const pkg = v.packages.find((p: any) => p.id === pkgId);
    await lilit.patch(`${base}/schedule/packages/${pkgId}`, { plannedStart: '2027-01-11', plannedFinish: '2027-02-06' });
    try {
      const v2 = await sched();
      const s = row(v2, '02.004').segments[0];
      expect(s.inherited).toBe(true);
      expect(s.effStart).toBe('2027-01-11');
      expect(s.start).toBeNull();
      const c = await lilit.post(`${base}/schedule/items/${r0.boqItemId}/confirm-dates`);
      expect(c.status).toBe(200);
    } finally {
      await lilit.patch(`${base}/schedule/packages/${pkgId}`, { plannedStart: pkg.plannedStart, plannedFinish: pkg.plannedFinish });
    }
  });
});

/** Shared helpers for the schedule/resources tests (run against the seeded database: npm run seed). */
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
