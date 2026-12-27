import { and, eq, inArray } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { db } from '../src/db/client';
import { boqItems, risks, scheduleSegments } from '../src/db/schema';
import { RISK_LIBRARY } from '../src/lib/riskLibrary';

/** Control modules: checklists, registers, governance, risks. Runs against the seeded database (npm run seed). */
describe('control modules', async () => {
  delete process.env.ANTHROPIC_API_KEY;
  const app = await buildApp();
  const login = async (email: string) => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'Demo1234!' } });
    expect(r.statusCode).toBe(200);
    return { cookie: `token=${r.cookies.find((c) => c.name === 'token')!.value}` };
  };
  const lilit = await login('lilit@exact.am');
  const aram = await login('aram@exact.am');
  const tigran = await login('tigran@norma.am');
  const edgar = await login('edgar@techcontrol.am');
  const projects = (await app.inject({ url: '/api/projects', headers: lilit })).json();
  const pid = projects.find((p: { code: string }) => p.code === 'ARV-B').id as string;
  const base = `/api/projects/${pid}`;
  const today = new Date().toISOString().slice(0, 10);

  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const upload = async (headers: { cookie: string }, entity: string, entityId: string) => {
    const boundary = `----exact${Date.now()}`;
    const payload = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="photo.png"\r\nContent-Type: image/png\r\n\r\n`),
      PNG,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const r = await app.inject({ method: 'POST', url: `${base}/files?entity=${entity}&entityId=${entityId}`, headers: { ...headers, 'content-type': `multipart/form-data; boundary=${boundary}` }, payload });
    expect(r.statusCode).toBe(200);
    return r.json().id as string;
  };
  const scope = async () => (await app.inject({ url: `${base}/governance/scope-lines`, headers: lilit })).json() as { items: { id: string; code: string; qty: number; contractUnitPrice: number; packageId: string }[]; packages: { id: string; code: string }[] };
  const newChecklist = async (templateName: RegExp, boqCode: string) => {
    const tpls = (await app.inject({ url: `${base}/checklists/templates`, headers: tigran })).json() as { id: string; name: string }[];
    const tpl = tpls.find((t) => templateName.test(t.name))!;
    const targets = (await app.inject({ url: `${base}/checklists/targets`, headers: tigran })).json() as { items: { id: string; code: string }[] };
    const item = targets.items.find((i) => i.code === boqCode)!;
    const r = await app.inject({ method: 'POST', url: `${base}/checklists`, headers: tigran, payload: { templateId: tpl.id, boqItemId: item.id, floor: '9', section: 'test' } });
    expect(r.statusCode).toBe(200);
    return r.json() as { id: string; responses: { text: string }[] };
  };

  it('failed checklist item needs a photo and opens a defect (Վ-9)', async () => {
    const c = await newChecklist(/բետոնացումից հետո/, '04.001');
    const noPhoto = await app.inject({ method: 'PUT', url: `${base}/checklists/${c.id}/items/0`, headers: tigran, payload: { answer: 'fail', note: 'crack' } });
    expect(noPhoto.statusCode).toBe(400);
    expect(noPhoto.json().error).toBe('photo_required');
    const att = await upload(tigran, 'checklist', c.id);
    const ok = await app.inject({ method: 'PUT', url: `${base}/checklists/${c.id}/items/0`, headers: tigran, payload: { answer: 'fail', note: 'crack', attachmentId: att } });
    expect(ok.statusCode).toBe(200);
    const issueId = ok.json().responses[0].issueId as string;
    expect(issueId).toBeTruthy();
    const list = (await app.inject({ url: `${base}/issues?kind=defect`, headers: lilit })).json();
    const defect = list.items.find((i: { id: string }) => i.id === issueId);
    expect(defect.kind).toBe('defect');
    expect(defect.ownerId).toBeTruthy();
    expect(defect.dueDate).toBeTruthy();
    expect(defect.checklistId).toBe(c.id);
  });

  it('checklist approval requires the `checklist` approval right', async () => {
    const c = await newChecklist(/Պատեր և միջնապատեր/, '06.002');
    const unanswered = await app.inject({ method: 'POST', url: `${base}/checklists/${c.id}/submit`, headers: tigran });
    expect(unanswered.statusCode).toBe(400);
    for (let i = 0; i < c.responses.length; i++) {
      const r = await app.inject({ method: 'PUT', url: `${base}/checklists/${c.id}/items/${i}`, headers: tigran, payload: { answer: 'ok' } });
      expect(r.statusCode).toBe(200);
    }
    expect((await app.inject({ method: 'POST', url: `${base}/checklists/${c.id}/submit`, headers: tigran })).statusCode).toBe(200);
    const denied = await app.inject({ method: 'POST', url: `${base}/checklists/${c.id}/approve`, headers: tigran });
    expect(denied.statusCode).toBe(403);
    const approved = await app.inject({ method: 'POST', url: `${base}/checklists/${c.id}/approve`, headers: edgar });
    expect(approved.statusCode).toBe(200);
    expect(approved.json().status).toBe('approved');
  });

  it('change request impact is computed in money and days (Կ-6)', async () => {
    const s = await scope();
    const line = s.items.find((i) => i.code === '06.002')!;
    const r = await app.inject({ method: 'POST', url: `${base}/governance/change-requests/impact`, headers: lilit, payload: { type: 'both', lines: [{ boqItemId: line.id, newQty: Number(line.qty) + 100 }] } });
    expect(r.statusCode).toBe(200);
    const imp = r.json();
    expect(imp.money).toBeCloseTo(100 * line.contractUnitPrice, 2);
    expect(imp.days).toBeGreaterThan(0);
  });

  it('delegate over the limit is rejected; client approval updates scope, schedule, estimate (Կ-2 … Կ-9)', async () => {
    const s = await scope();
    const line = s.items.find((i) => i.code === '06.002')!;
    const wp06 = s.packages.find((p) => p.code === 'WP-06')!;
    const code = `T${Date.now() % 100000}`;
    const created = await app.inject({
      method: 'POST', url: `${base}/governance/change-requests`, headers: lilit,
      payload: { title: 'Test CR', type: 'both', lines: [{ boqItemId: line.id, newQty: Number(line.qty) + 1000 }, { packageId: wp06.id, code, name: 'Test new line', unit: 'm2', newQty: 10, unitPrice: 1000 }] },
    });
    expect(created.statusCode).toBe(200);
    const cr = created.json();
    expect(cr.impactMoney).toBeCloseTo(1000 * line.contractUnitPrice + 10 * 1000, 2);
    expect((await app.inject({ method: 'POST', url: `${base}/governance/change-requests/${cr.id}/submit`, headers: lilit })).statusCode).toBe(200);
    // Lilit holds only a delegation up to 5 000 000 → over the limit
    const denied = await app.inject({ method: 'POST', url: `${base}/governance/change-requests/${cr.id}/approve`, headers: lilit, payload: {} });
    expect(denied.statusCode).toBe(403);
    const ok = await app.inject({ method: 'POST', url: `${base}/governance/change-requests/${cr.id}/approve`, headers: aram, payload: { comment: 'ok' } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().status).toBe('in_progress');
    expect(ok.json().estimateVersion.label).toBe(`CR-${cr.no}`);
    expect(ok.json().taskId).toBeTruthy();
    const [updated] = await db.select().from(boqItems).where(eq(boqItems.id, line.id));
    expect(Number(updated.qty)).toBe(Number(line.qty) + 1000);
    expect(Number(updated.approvedQty)).toBe(Number(line.qty) + 1000);
    expect(updated.needsReschedule).toBe(true);
    const [added] = await db.select().from(boqItems).where(and(eq(boqItems.projectId, pid), eq(boqItems.code, code)));
    expect(added.status).toBe('approved');
    const segs = await db.select().from(scheduleSegments).where(eq(scheduleSegments.boqItemId, added.id));
    expect(segs).toHaveLength(1);
    expect(segs[0].start).toBeNull();
    expect(segs[0].finish).toBeNull();
    const versions = (await app.inject({ url: `${base}/governance/estimate-versions`, headers: lilit })).json();
    expect(versions.some((v: { label: string }) => v.label === `CR-${cr.no}`)).toBe(true);

    // Կ-5: cannot close until dates are re-confirmed
    const early = await app.inject({ method: 'POST', url: `${base}/governance/change-requests/${cr.id}/close`, headers: lilit });
    expect(early.statusCode).toBe(409);
    expect(early.json().error).toBe('cr_not_ready_to_close');
    const detail = (await app.inject({ url: `${base}/governance/change-requests/${cr.id}`, headers: lilit })).json();
    expect(detail.closeCheck.canClose).toBe(false);
    const seg06 = detail.lines.find((l: { boqItemId: string }) => l.boqItemId === line.id).segments[0];
    const confirm = await app.inject({
      method: 'POST', url: `${base}/governance/change-requests/${cr.id}/confirm-dates`, headers: lilit,
      payload: { lines: [{ boqItemId: line.id, start: seg06.start, finish: seg06.finish }, { boqItemId: added.id, start: '2027-03-01', finish: '2027-03-10' }] },
    });
    expect(confirm.statusCode).toBe(200);
    expect(confirm.json().canClose).toBe(true);
    const closed = await app.inject({ method: 'POST', url: `${base}/governance/change-requests/${cr.id}/close`, headers: lilit });
    expect(closed.statusCode).toBe(200);
    expect(closed.json().status).toBe('closed');
  });

  it('a delegate may approve within the limit', async () => {
    const s = await scope();
    const line = s.items.find((i) => i.code === '09.004')!;
    const cr = (await app.inject({ method: 'POST', url: `${base}/governance/change-requests`, headers: lilit, payload: { title: 'Small CR', type: 'both', lines: [{ boqItemId: line.id, newQty: Number(line.qty) + 10 }] } })).json();
    await app.inject({ method: 'POST', url: `${base}/governance/change-requests/${cr.id}/submit`, headers: lilit });
    const r = await app.inject({ method: 'POST', url: `${base}/governance/change-requests/${cr.id}/approve`, headers: lilit, payload: {} });
    expect(r.statusCode).toBe(200);
  });

  it('AI suggestions without an API key come from the rules library and need approval (Ռս-2, Ռս-3)', async () => {
    await db.delete(risks).where(and(eq(risks.projectId, pid), eq(risks.source, 'ai'), inArray(risks.title, RISK_LIBRARY.map((r) => r.title))));
    const before = (await app.inject({ url: `${base}/risks`, headers: lilit })).json();
    const r = await app.inject({ method: 'POST', url: `${base}/risks/suggest`, headers: lilit });
    expect(r.statusCode).toBe(200);
    const res = r.json();
    expect(res.source).toBe('rules');
    expect(res.created).toBeGreaterThan(0);
    expect(res.items.every((x: { status: string; source: string }) => x.status === 'proposed' && x.source === 'ai')).toBe(true);
    const after = (await app.inject({ url: `${base}/risks`, headers: lilit })).json();
    expect(after.reserve.count).toBe(before.reserve.count); // proposed risks are not in the register yet
    const [first, second] = res.items;
    const ap = await app.inject({ method: 'POST', url: `${base}/risks/${first.id}/approve`, headers: lilit, payload: {} });
    expect(ap.json().status).toBe('open');
    const rj = await app.inject({ method: 'POST', url: `${base}/risks/${second.id}/reject`, headers: lilit });
    expect(rj.json().status).toBe('rejected');
    const final = (await app.inject({ url: `${base}/risks`, headers: lilit })).json();
    expect(final.reserve.count).toBe(before.reserve.count + 1);
    const t = await app.inject({ method: 'POST', url: `${base}/risks/${first.id}/task`, headers: lilit, payload: {} });
    expect(t.statusCode).toBe(200);
    expect(t.json().risk.taskId).toBe(t.json().task.id);
  });

  it('completing a recurring task creates the next occurrence (Շ-4)', async () => {
    const t = (await app.inject({ method: 'POST', url: `${base}/tasks`, headers: lilit, payload: { title: 'Weekly test report', group: 'office', dueDate: '2027-01-04', recurrence: 'weekly' } })).json();
    const r = await app.inject({ method: 'PATCH', url: `${base}/tasks/${t.id}`, headers: lilit, payload: { status: 'done' } });
    expect(r.statusCode).toBe(200);
    expect(r.json().status).toBe('done');
    expect(r.json().next.dueDate).toBe('2027-01-11');
    expect(r.json().next.status).toBe('todo');
    expect(r.json().next.recurrence).toBe('weekly');
  });

  it('contractor staff see only tasks of their party or assigned to them (Կղ-3)', async () => {
    const own = (await app.inject({ method: 'POST', url: `${base}/tasks`, headers: lilit, payload: { title: 'Developer-only task', group: 'office' } })).json();
    const list = (await app.inject({ url: `${base}/tasks`, headers: tigran })).json();
    expect(list.items.some((x: { id: string }) => x.id === own.id)).toBe(false);
  });

  it('meeting agenda automatically includes open defects (Վ-13)', async () => {
    const d = (await app.inject({ method: 'POST', url: `${base}/issues`, headers: lilit, payload: { kind: 'defect', title: 'Agenda test defect', ownerId: undefined } })).json();
    const m = await app.inject({ method: 'POST', url: `${base}/meetings`, headers: lilit, payload: { title: 'Agenda test', date: today, attendees: [] } });
    expect(m.statusCode).toBe(200);
    const agenda = m.json().agenda as { issueId?: string; source?: string }[];
    expect(agenda.some((a) => a.issueId === d.id)).toBe(true);
    // a seeded, still-open defect from an earlier week is carried over
    expect(agenda.some((a) => a.source === 'carried')).toBe(true);
  });
});
