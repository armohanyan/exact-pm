import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';

/** Security behaviour: headers, session revocation, CSRF origin check, password change rules. Runs against the seeded database. */
describe('security', async () => {
  const app = await buildApp();
  const login = async (email: string, password = 'Demo1234!') => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
    expect(r.statusCode).toBe(200);
    return { cookie: `token=${r.cookies.find((c) => c.name === 'token')!.value}` };
  };

  it('sends security headers', async () => {
    const r = await app.inject({ url: '/api/health' });
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  });

  it('answers the same for an unknown email and a wrong password', async () => {
    const a = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'nobody@nowhere.am', password: 'x' } });
    const b = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'lilit@exact.am', password: 'wrong-password' } });
    expect(a.statusCode).toBe(401);
    expect(b.statusCode).toBe(401);
    expect(a.json()).toEqual(b.json());
  });

  it('rejects state changes from a foreign origin', async () => {
    const s = await login('lilit@exact.am');
    const r = await app.inject({ method: 'PATCH', url: '/api/auth/me', headers: { ...s, origin: 'https://evil.example' }, payload: { locale: 'hy' } });
    expect(r.statusCode).toBe(403);
    expect(r.json().error).toBe('bad_origin');
  });

  it('rejects a tampered token', async () => {
    const s = await login('lilit@exact.am');
    const r = await app.inject({ url: '/api/auth/me', headers: { cookie: `${s.cookie}x` } });
    expect(r.statusCode).toBe(401);
  });

  it('needs the current password to change it, and the change signs out older sessions', async () => {
    const email = 'levon@varpet.am';
    const old = await login(email);
    const other = await login(email);

    const noCurrent = await app.inject({ method: 'PATCH', url: '/api/auth/me', headers: old, payload: { password: 'NewPass1234!' } });
    expect(noCurrent.statusCode).toBe(400);
    const wrong = await app.inject({ method: 'PATCH', url: '/api/auth/me', headers: old, payload: { password: 'NewPass1234!', currentPassword: 'nope' } });
    expect(wrong.json().error).toBe('wrong_current_password');

    const ok = await app.inject({ method: 'PATCH', url: '/api/auth/me', headers: old, payload: { password: 'NewPass1234!', currentPassword: 'Demo1234!' } });
    expect(ok.statusCode).toBe(200);
    const fresh = { cookie: `token=${ok.cookies.find((c) => c.name === 'token')!.value}` };

    expect((await app.inject({ url: '/api/auth/me', headers: other })).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/auth/me', headers: fresh })).statusCode).toBe(200);

    // Put the demo password back.
    const back = await app.inject({ method: 'PATCH', url: '/api/auth/me', headers: fresh, payload: { password: 'Demo1234!', currentPassword: 'NewPass1234!' } });
    expect(back.statusCode).toBe(200);
  });

  it('logout-all revokes every session', async () => {
    const a = await login('davit@renovate.am');
    const b = await login('davit@renovate.am');
    expect((await app.inject({ method: 'POST', url: '/api/auth/logout-all', headers: a })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/auth/me', headers: b })).statusCode).toBe(401);
  });
});
