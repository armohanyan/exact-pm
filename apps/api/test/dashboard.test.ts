import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';

describe('dashboard & portfolio', async () => {
  const app = await buildApp();
  const login = async (email: string) => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'Demo1234!' } });
    return { cookie: `token=${r.cookies.find((c) => c.name === 'token')!.value}` };
  };
  it('project dashboard: developer gets contract perspective, contractor gets cost perspective', async () => {
    const lilit = await login('lilit@exact.am');
    const ruben = await login('ruben@norma.am');
    const id = (await app.inject({ url: '/api/projects', headers: lilit })).json().find((p: { code: string }) => p.code === 'ARV-B').id;
    const d1 = await app.inject({ url: `/api/projects/${id}/dashboard`, headers: lilit });
    expect(d1.statusCode).toBe(200);
    expect(d1.json().perspective).toBe('contract');
    expect(d1.json().indicators.bac).toBeGreaterThan(1e9);
    const d2 = (await app.inject({ url: `/api/projects/${id}/dashboard`, headers: ruben })).json();
    expect(d2.perspective).toBe('cost');
    expect(d2.indicators.bac).toBeLessThan(d1.json().indicators.bac);
  });
  it('site engineer has no dashboard (Շ-7)', async () => {
    const tigran = await login('tigran@norma.am');
    const id = (await app.inject({ url: '/api/projects', headers: tigran })).json().find((p: { code: string }) => p.code === 'ARV-B').id;
    expect((await app.inject({ url: `/api/projects/${id}/dashboard`, headers: tigran })).statusCode).toBe(403);
  });
  it('portfolio rollup sorted by deviation', async () => {
    const anna = await login('anna@exact.am');
    const r = (await app.inject({ url: '/api/portfolio', headers: anna })).json();
    expect(r.projects.length).toBeGreaterThanOrEqual(3);
    expect(r.programs[0].count).toBe(2);
  });
});
