import { afterAll, describe, expect, it } from 'vitest';
import { and, eq, inArray } from 'drizzle-orm';
import { buildApp } from '../src/app';
import { db } from '../src/db/client';
import { actLines, acts, boqItems, checklists, estimateVersions, projects, scheduleSegments } from '../src/db/schema';
import { approvedQualityCoverage } from '../src/lib/crossModule';

/** Scope & Finance module — runs against the seeded database (npm run seed). Every test cleans up after itself. */
describe('scope & finance', async () => {
  const app = await buildApp();
  const cookies = new Map<string, { cookie: string }>();
  const login = async (email: string) => {
    if (cookies.has(email)) return cookies.get(email)!;
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'Demo1234!' } });
    expect(r.statusCode).toBe(200);
    const h = { cookie: `token=${r.cookies.find((c) => c.name === 'token')!.value}` };
    cookies.set(email, h);
    return h;
  };
  const [arvB] = await db.select().from(projects).where(eq(projects.code, 'ARV-B'));
  const base = `/api/projects/${arvB.id}`;
  const get = async (email: string, url: string) => app.inject({ url: `${base}${url}`, headers: await login(email) });
  const send = async (email: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url: `${base}${url}`, headers: await login(email), payload: payload ?? {} });

  const cleanup: (() => Promise<unknown>)[] = [];
  afterAll(async () => {
    for (const f of cleanup.reverse()) await f();
    await app.close();
  });

  it('creating a BOQ line evaluates the formula and creates one schedule segment (Ծ-7, Ժ-1)', async () => {
    const scope = (await get('lilit@exact.am', '/scope')).json();
    const wp05 = scope.packages.find((p: { code: string }) => p.code === 'WP-05');
    const r = await send('lilit@exact.am', 'POST', '/scope/items', { packageId: wp05.id, code: 'T.001', name: 'Test line', unit: 'm2', qtyFormula: '100×1.1', contractUnitPrice: 1000 });
    expect(r.statusCode).toBe(200);
    const item = r.json();
    expect(item.qty).toBeCloseTo(110);
    expect(item.status).toBe('draft');
    const segs = await db.select().from(scheduleSegments).where(eq(scheduleSegments.boqItemId, item.id));
    expect(segs).toHaveLength(1);
    expect(segs[0].qty).toBeCloseTo(110);
    expect(segs[0].start).toBeNull();
    // draft lines are freely editable; the segment follows the quantity
    const p = await send('lilit@exact.am', 'PATCH', `/scope/items/${item.id}`, { qty: 120, qtyFormula: null });
    expect(p.statusCode).toBe(200);
    expect((await db.select().from(scheduleSegments).where(eq(scheduleSegments.boqItemId, item.id)))[0].qty).toBeCloseTo(120);
    const d = await send('lilit@exact.am', 'DELETE', `/scope/items/${item.id}`);
    expect(d.statusCode).toBe(200);
    expect(await db.select().from(scheduleSegments).where(eq(scheduleSegments.boqItemId, item.id))).toHaveLength(0);
  });

  it('rejects a direct qty change of an approved line (Ծ-5)', async () => {
    const [it01] = await db.select().from(boqItems).where(and(eq(boqItems.projectId, arvB.id), eq(boqItems.code, '01.001')));
    const r = await send('lilit@exact.am', 'PATCH', `/scope/items/${it01.id}`, { qty: it01.qty + 10 });
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toBe('approved_requires_change_request');
    const ok = await send('lilit@exact.am', 'PATCH', `/scope/items/${it01.id}`, { note: it01.note ?? 'note' });
    expect(ok.statusCode).toBe(200);
  });

  it('masks prices by viewer: site engineer sees quantities only, developer never sees cost (Շ-9, Կղ-2, Կղ-7)', async () => {
    const site = (await get('tigran@norma.am', '/scope')).json();
    const dev = (await get('lilit@exact.am', '/scope')).json();
    const con = (await get('ruben@norma.am', '/scope')).json();
    const s = site.items.find((i: { code: string }) => i.code === '03.001');
    expect(s.qty).toBeGreaterThan(0);
    expect(s.contractUnitPrice).toBeNull();
    expect(s.contractAmount).toBeNull();
    expect(s.costLabor).toBeNull();
    expect(site.summary.contractDirect).toBeNull();
    const d = dev.items.find((i: { code: string }) => i.code === '03.001');
    expect(d.contractUnitPrice).toBeGreaterThan(0);
    expect(d.costLabor).toBeNull();
    expect(d.costMaterial).toBeNull();
    const c = con.items.find((i: { code: string }) => i.code === '03.001');
    expect(c.costLabor).toBeGreaterThan(0);
    // Կղ-7: Norma does not see the facade contractor's package
    expect(con.packages.map((p: { code: string }) => p.code)).not.toContain('WP-07');
    expect(dev.packages.map((p: { code: string }) => p.code)).toContain('WP-07');
    // estimate: developer gets contract totals only
    const est = (await get('lilit@exact.am', '/finance/estimate')).json();
    expect(est.contract.total).toBeGreaterThan(est.contract.direct);
    expect(est.cost).toBeNull();
    expect(est.packages[0].actual).toBeNull();
    // site engineer has no finance module
    expect((await get('tigran@norma.am', '/finance/estimate')).statusCode).toBe(403);
  });

  it('runs the tier-3 act workflow with over-contract rejection and approval rights (Վ-15, Հ-7, Կղ-10)', async () => {
    const contractsRes = (await get('lilit@exact.am', '/finance/contracts')).json();
    const norma = contractsRes.find((c: { no: string }) => c.no === 'ՊԿ-2026/014');
    expect(norma.approvedActs).toBe(9);
    const items = await db.select().from(boqItems).where(eq(boqItems.projectId, arvB.id));
    const byCode = (c: string) => items.find((i) => i.code === c)!;
    // quality coverage for WP-03 so its lines may enter the act
    const [cl] = await db
      .insert(checklists)
      .values({ projectId: arvB.id, kind: 'quality', name: 'test', packageId: byCode('03.001').packageId, date: '2027-03-01', status: 'approved', responses: [] })
      .returning();
    cleanup.push(() => db.delete(checklists).where(eq(checklists.id, cl.id)));

    const created = await send('tigran@norma.am', 'POST', '/acts', { period: '2027-03', contractId: norma.id });
    expect(created.statusCode).toBe(200);
    const actId = created.json().id;
    cleanup.push(async () => {
      await db.delete(actLines).where(eq(actLines.actId, actId));
      await db.delete(acts).where(eq(acts.id, actId));
    });
    expect((await send('tigran@norma.am', 'POST', '/acts', { period: '2027-03', contractId: norma.id })).statusCode).toBe(409);

    // 01.001 is already 100% executed → cumulative above the BOQ is rejected
    const over = await send('tigran@norma.am', 'PUT', `/acts/${actId}/lines`, { lines: [{ boqItemId: byCode('01.001').id, qty: 1 }] });
    expect(over.statusCode).toBe(409);
    expect(over.json().error).toBe('over_contract');

    // quality gate: a line of a package without an approved quality checklist cannot be included
    const cover = await approvedQualityCoverage(arvB.id);
    const uncovered = ['06.001', '04.001', '06.002'].map(byCode).find((i) => !cover.items.has(i.id) && !cover.packages.has(i.packageId));
    if (uncovered) {
      const g = await send('tigran@norma.am', 'PUT', `/acts/${actId}/lines`, { lines: [{ boqItemId: uncovered.id, qty: 1 }] });
      expect(g.statusCode).toBe(409);
      expect(g.json().error).toBe('quality_gate');
    }

    const ok = await send('tigran@norma.am', 'PUT', `/acts/${actId}/lines`, { lines: [{ boqItemId: byCode('03.001').id, qty: 10 }] });
    expect(ok.statusCode).toBe(200);
    const view = ok.json();
    expect(view.totals).toBeNull(); // site engineer: quantities only
    expect(view.rows.find((r: { code: string }) => r.code === '03.001').currentQty).toBe(10);

    expect((await send('tigran@norma.am', 'POST', `/acts/${actId}/approve`)).statusCode).toBe(403);
    expect((await send('tigran@norma.am', 'POST', `/acts/${actId}/submit`)).statusCode).toBe(200);
    expect((await send('tigran@norma.am', 'PUT', `/acts/${actId}/lines`, { lines: [] })).statusCode).toBe(409); // locked
    const early = await send('aram@exact.am', 'POST', `/acts/${actId}/approve`);
    expect(early.statusCode).toBe(409);
    expect(early.json().error).toBe('checks_pending');

    const c1 = await send('gevorg@norma.am', 'POST', `/acts/${actId}/check`);
    expect(c1.json().status).toBe('submitted');
    expect((await send('gevorg@norma.am', 'POST', `/acts/${actId}/check`)).statusCode).toBe(409);
    const c2 = await send('edgar@techcontrol.am', 'POST', `/acts/${actId}/check`, { comment: 'OK' });
    expect(c2.json().status).toBe('checked');

    expect((await send('lilit@exact.am', 'POST', `/acts/${actId}/approve`)).statusCode).toBe(403); // pm has no act_approve
    const ap = await send('aram@exact.am', 'POST', `/acts/${actId}/approve`);
    expect(ap.statusCode).toBe(200);
    expect(ap.json().totals.payable).toBeGreaterThan(0);

    // the same record on both sides; frozen totals; executed quantity becomes official
    const dev = (await get('lilit@exact.am', `/acts/${actId}`)).json();
    const con = (await get('ruben@norma.am', `/acts/${actId}`)).json();
    expect(dev.act.status).toBe('approved');
    expect(con.totals.payable).toBe(dev.totals.payable);
    const [row] = await db.select().from(acts).where(eq(acts.id, actId));
    expect(row.totals?.payable).toBe(dev.totals.payable);
    expect(row.steps.map((s) => s.step)).toEqual(['submit', 'check', 'check', 'approve']);
    const scope = (await get('lilit@exact.am', '/scope')).json();
    const it3 = scope.items.find((i: { code: string }) => i.code === '03.001');
    expect(it3.doneQty).toBeCloseTo(byCode('03.001').qty * 0.9 + 10, 1);
  });

  it('approves the estimate into a version and diffs versions (Կ-9)', async () => {
    const versions = (await get('lilit@exact.am', '/finance/versions')).json();
    expect(versions.length).toBeGreaterThanOrEqual(2);
    const v1 = versions.find((v: { no: number }) => v.no === 1);
    const v2 = versions.find((v: { no: number }) => v.no === 2);
    const d = (await get('lilit@exact.am', `/finance/versions/diff?a=${v1.id}&b=${v2.id}`)).json();
    expect(d.changed.map((l: { code: string }) => l.code)).toContain('03.004');
    expect(d.added.map((l: { code: string }) => l.code)).toContain('01.002');
    expect(d.delta.contractTotal).toBeGreaterThan(0);
    expect(d.delta.costTotal).toBeNull(); // developer
    const dc = (await get('lilit@exact.am', `/finance/versions/diff?a=${v2.id}&b=current`)).json();
    expect(dc.added.map((l: { code: string }) => l.code)).toContain('02.004');

    // approval right "estimate": the client role does not have it, the PM does
    expect((await send('aram@exact.am', 'POST', '/scope/approve', {})).statusCode).toBe(403);
    const drafts = await db.select().from(boqItems).where(and(eq(boqItems.projectId, arvB.id), eq(boqItems.status, 'draft')));
    const r = await send('lilit@exact.am', 'POST', '/scope/approve', { reason: 'test' });
    expect(r.statusCode).toBe(200);
    cleanup.push(async () => {
      await db.delete(estimateVersions).where(eq(estimateVersions.id, r.json().version.id));
      if (drafts.length) await db.update(boqItems).set({ status: 'draft', approvedQty: null }).where(inArray(boqItems.id, drafts.map((x) => x.id)));
    });
    expect(r.json().approved).toBe(drafts.length);
    const after = (await get('lilit@exact.am', `/finance/versions/diff?a=${r.json().version.id}&b=current`)).json();
    expect(after.added.length + after.removed.length + after.changed.length).toBe(0);
  });

  it('cash flow: developer sees loans & sales, contractor sees only its own side (Ֆ-25, Կղ-8)', async () => {
    const dev = (await get('lilit@exact.am', '/finance/cashflow')).json();
    expect(dev.mode).toBe('developer');
    expect(dev.sources.some((s: { source: string }) => s.source === 'loan')).toBe(true);
    const con = (await get('ruben@norma.am', '/finance/cashflow')).json();
    expect(con.mode).toBe('contractor');
    expect(con.sources.some((s: { source: string }) => s.source === 'loan')).toBe(false);
    expect(con.sources.some((s: { source: string; direction: string }) => s.source === 'client_payment' && s.direction === 'in')).toBe(true);
  });
});
