import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';

/** Runs against the seeded database (npm run seed). */
describe('api smoke', async () => {
  const app = await buildApp();
  const login = async (email: string) => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'Demo1234!' } });
    expect(r.statusCode).toBe(200);
    return { cookie: `token=${r.cookies.find((c) => c.name === 'token')!.value}` };
  };

  it('logs in and lists projects with isolation (Մ-6)', async () => {
    const lilit = await login('lilit@exact.am');
    const r = await app.inject({ url: '/api/projects', headers: lilit });
    const codes = r.json().map((p: { code: string }) => p.code);
    expect(codes).toContain('ARV-B');
    expect(codes).not.toContain('NRM-14');
  });

  it('returns access profile with price visibility by side (Կղ-2)', async () => {
    const lilit = await login('lilit@exact.am');
    const ruben = await login('ruben@norma.am');
    const tigran = await login('tigran@norma.am');
    const list = (await app.inject({ url: '/api/projects', headers: lilit })).json();
    const id = list.find((p: { code: string }) => p.code === 'ARV-B').id;
    const dev = (await app.inject({ url: `/api/projects/${id}`, headers: lilit })).json();
    const con = (await app.inject({ url: `/api/projects/${id}`, headers: ruben })).json();
    const site = (await app.inject({ url: `/api/projects/${id}`, headers: tigran })).json();
    expect(dev.access.prices).toEqual({ contract: true, cost: false });
    expect(con.access.prices).toEqual({ contract: true, cost: true });
    expect(site.access.prices.contract).toBe(false);
    expect(site.access.modules.dashboard).toBe('none'); // Շ-7
  });
});
