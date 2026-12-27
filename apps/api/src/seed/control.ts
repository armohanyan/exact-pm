/**
 * Demo data for the control modules (ARV-B, data date 2026-12-27): checklist templates for every organization,
 * quality & safety checklists, issues register, weekly meetings, tasks, risks, stakeholders with reporting obligations,
 * change requests CR-1 (in progress) and CR-2 (waiting for the client), a delegation, drawings, optional documents and
 * a variance explanation.
 */
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import { addDays, estimateTotals } from '@exact/shared';
import { db } from '../db/client';
import {
  attachments,
  boqItems,
  changeRequests,
  checklists,
  checklistTemplates,
  crLines,
  delegations,
  drawingRevisions,
  drawings,
  estimateVersions,
  issues,
  meetings,
  projectDocuments,
  projectMembers,
  projects,
  risks,
  stakeholderReports,
  stakeholders,
  tasks,
  unitRates,
  varianceExplanations,
} from '../db/schema';
import { env } from '../env';
import { markupsOf } from '../lib/projectData';
import { buildAgenda, DEFAULT_CHECKLIST_TEMPLATES, ensureDefaultTemplates } from '../lib/quality';
import { computeImpact } from '../lib/governance';
import { createTask } from '../lib/tasks';
import type { SeedCtx } from './core';

/** 1×1 grey PNG — placeholder for demo site photos. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const ts = (d: string, h = 10) => `${d}T${String(h).padStart(2, '0')}:00:00+04:00`;

export async function seedControl(ctx: SeedCtx): Promise<void> {
  const pid = ctx.projects.arvB;
  const U = ctx.users;
  const [project] = await db.select().from(projects).where(eq(projects.id, pid));

  /* ── Templates for every organization ── */
  for (const orgId of Object.values(ctx.orgs)) await ensureDefaultTemplates(orgId);
  const tpls = await db.select().from(checklistTemplates).where(eq(checklistTemplates.orgId, project.orgId)).orderBy(asc(checklistTemplates.sortOrder));
  const tpl = (i: number) => {
    const name = DEFAULT_CHECKLIST_TEMPLATES[i].name;
    return tpls.find((t) => t.name === name)!;
  };
  const T = { earth: 0, before: 1, after: 2, walls: 3, roof: 4, finish: 5, facade: 6, daily: 7, weekly: 8 };

  /* ── Կ-2: in ARV-B the client (Aram) approves change requests; the PM acts only through a delegation ── */
  const [lilitM] = await db.select().from(projectMembers).where(and(eq(projectMembers.projectId, pid), eq(projectMembers.userId, U.lilit)));
  await db.update(projectMembers).set({ approvals: (lilitM.approvals as string[]).filter((a) => a !== 'change_request') }).where(eq(projectMembers.id, lilitM.id));

  /* ── Demo photo placeholder ── */
  const uploadDir = path.resolve(env.DATA_DIR, 'uploads');
  mkdirSync(uploadDir, { recursive: true });
  const photo = async (entity: string, entityId: string | null, fileName: string, by: string) => {
    const key = `${randomUUID()}.png`;
    writeFileSync(path.join(uploadDir, key), PNG);
    const [a] = await db.insert(attachments).values({ projectId: pid, entity, entityId, fileName, mime: 'image/png', size: PNG.length, storageKey: key, uploadedBy: by }).returning();
    return a;
  };

  /* ── Issues (numbered in creation order) ── */
  let issueNo = 0;
  const issue = async (v: Omit<typeof issues.$inferInsert, 'projectId' | 'no'> & { created: string }) => {
    const { created, ...rest } = v;
    const [i] = await db.insert(issues).values({ ...rest, projectId: pid, no: ++issueNo, createdAt: ts(created, 11) }).returning();
    return i;
  };

  /* ── Quality checklists (Վ-15: approved ones let the line into the monthly act) ── */
  const qc = async (
    t: number, boq: string, date: string, opts: { status?: string; floor?: string; section?: string; approvedAt?: string; responses?: (typeof checklists.$inferInsert)['responses']; by?: string } = {},
  ) => {
    const template = tpl(t);
    const status = opts.status ?? 'approved';
    const [c] = await db
      .insert(checklists)
      .values({
        projectId: pid, templateId: template.id, kind: 'quality', name: template.name, isGate: template.isGate,
        packageId: (await db.select({ p: boqItems.packageId }).from(boqItems).where(eq(boqItems.id, ctx.items[boq])))[0].p,
        boqItemId: ctx.items[boq], floor: opts.floor ?? null, section: opts.section ?? null, date, status,
        responses: opts.responses ?? template.items.map((text) => ({ text, answer: 'ok' as const })),
        filledBy: opts.by ?? U.tigran,
        approvedBy: status === 'approved' ? U.edgar : null,
        approvedAt: status === 'approved' ? ts(opts.approvedAt ?? addDays(date, 1), 16) : null,
        createdAt: ts(date, 9),
      })
      .returning();
    return c;
  };
  await qc(T.earth, '01.001', '2026-04-10', { section: 'Փոսորակ, ամբողջ հատակ' });
  await qc(T.earth, '01.002', '2026-06-26', { section: 'Հետլիցք հիմքի շուրջ' });
  await qc(T.before, '02.002', '2026-05-14', { floor: '-1', section: 'Հիմքային սալ' });
  await qc(T.before, '02.003', '2026-05-08', { floor: '-1', section: 'Հիմքային սալ' });
  await qc(T.before, '02.001', '2026-05-15', { floor: '-1', section: 'Հիմքային սալ' });
  await qc(T.after, '02.001', '2026-05-25', { floor: '-1', section: 'Հիմքային սալ' });
  await qc(T.before, '03.003', '2026-06-10', { floor: '1–6', section: 'Պատեր, սյուներ' });
  await qc(T.before, '03.004', '2026-06-10', { floor: '1–6', section: 'Կաղապար' });
  await qc(T.before, '03.001', '2026-06-11', { floor: '1–3', section: 'Պատեր, սյուներ' });
  await qc(T.after, '03.001', '2026-11-23', { floor: '1–6', section: 'Պատեր, սյուներ' });
  await qc(T.walls, '06.001', '2026-12-05', { floor: '1–3', section: 'Արտաքին պատեր' });
  await qc(T.before, '04.001', '2026-11-27', { floor: '7', section: 'Պատեր, սյուներ' });

  // Returned checklist with a failed item (03.002, floor 6 slab after concreting) → defect (Վ-9)
  const afterT = tpl(T.after);
  const ret = await qc(T.after, '03.002', '2026-12-02', { status: 'returned', floor: '6', section: 'Ծածկի սալ, առանցքներ 3–5' });
  const retPhoto = await photo('checklist', ret.id, 'slab-floor6-crack.png', U.tigran);
  const defect = await issue({
    kind: 'defect', title: afterT.items[3], description: 'Ծածկի սալի ստորին մակերեսին՝ 3–4 առանցքների միջև, ճաք և խոռոչ (մերկ ամրան՝ ~40 սմ)։', floor: '6',
    location: 'Ծածկի սալ, առանցքներ 3–5', packageId: ctx.packages['WP-03'], boqItemId: ctx.items['03.002'], checklistId: ret.id, ownerId: U.tigran,
    dueDate: '2027-01-04', severity: 'high', raisedBy: U.tigran, created: '2026-12-02',
  });
  await db.insert(attachments).values({ projectId: pid, entity: 'issue', entityId: defect.id, fileName: retPhoto.fileName, mime: retPhoto.mime, size: retPhoto.size, storageKey: retPhoto.storageKey, uploadedBy: U.tigran });
  await db
    .update(checklists)
    .set({ responses: afterT.items.map((text, i) => (i === 3 ? { text, answer: 'fail' as const, note: 'Ճաք և խոռոչ, մերկ ամրան', attachmentId: retPhoto.id, issueId: defect.id } : { text, answer: 'ok' as const })) })
    .where(eq(checklists.id, ret.id));

  // Pending gate checklist on WP-04 "before concreting" (floor 8 slab) — waits for the technical supervisor
  await qc(T.before, '04.002', '2026-12-24', { status: 'submitted', floor: '8', section: 'Ծածկի սալ' });

  /* ── Safety checklists in December (daily by the site engineer, weekly by the safety officer) ── */
  const dailyT = tpl(T.daily);
  const weeklyT = tpl(T.weekly);
  for (let d = '2026-12-01'; d <= '2026-12-26'; d = addDays(d, 1)) {
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (dow === 0) continue;
    const [c] = await db
      .insert(checklists)
      .values({ projectId: pid, templateId: dailyT.id, kind: 'safety_daily', name: dailyT.name, isGate: false, date: d, status: 'submitted', responses: dailyT.items.map((text) => ({ text, answer: 'ok' as const })), filledBy: U.tigran, createdAt: ts(d, 8) })
      .returning();
    if (d === '2026-12-10') {
      // Critical (life-threatening) violation: floor-edge protection missing → work stopped and fixed the same day
      const ph = await photo('checklist', c.id, 'floor9-edge.png', U.tigran);
      const v = await issue({
        kind: 'safety_violation', title: dailyT.items[2], description: '9-րդ հարկի եզրի ցանկապատը հանված է կաղապարի տեղափոխման ժամանակ։ Աշխատանքը կանգնեցվել է։', floor: '9',
        location: 'Հյուսիսային եզր', packageId: ctx.packages['WP-04'], checklistId: c.id, ownerId: U.hayk, dueDate: '2026-12-10', severity: 'critical', status: 'closed',
        answer: 'Ցանկապատը վերականգնվել է 13:30-ին, բրիգադին կրկնակի հրահանգավորում։', answeredBy: U.hayk, answeredAt: ts('2026-12-10', 14), raisedBy: U.tigran, created: '2026-12-10',
      });
      await db.update(checklists).set({ responses: dailyT.items.map((text, i) => (i === 2 ? { text, answer: 'fail' as const, note: 'Եզրի ցանկապատ չկա', attachmentId: ph.id, issueId: v.id } : { text, answer: 'ok' as const })) }).where(eq(checklists.id, c.id));
    }
    if (dow === 5) {
      const [w] = await db
        .insert(checklists)
        .values({ projectId: pid, templateId: weeklyT.id, kind: 'safety_weekly', name: weeklyT.name, isGate: false, date: d, status: 'submitted', responses: weeklyT.items.map((text) => ({ text, answer: 'ok' as const })), filledBy: U.hayk, createdAt: ts(d, 15) })
        .returning();
      if (d === '2026-12-25') {
        const ph = await photo('checklist', w.id, 'panel-e3.png', U.hayk);
        const v = await issue({
          kind: 'safety_violation', title: weeklyT.items[3], description: '7-րդ հարկի ժամանակավոր վահանակ Э-3՝ բաց դռնակ, մալուխի մեկուսացումը վնասված։', floor: '7',
          location: 'Ժամանակավոր էլ. վահանակ Э-3', packageId: ctx.packages['WP-04'], checklistId: w.id, ownerId: U.gevorg, dueDate: '2026-12-29', severity: 'high', raisedBy: U.hayk, created: '2026-12-25',
        });
        await db.update(checklists).set({ responses: weeklyT.items.map((text, i) => (i === 3 ? { text, answer: 'fail' as const, note: 'Վահանակը բաց է, մալուխը վնասված', attachmentId: ph.id, issueId: v.id } : { text, answer: 'ok' as const })) }).where(eq(checklists.id, w.id));
      }
    }
  }

  // Incident registered the same day (Վ-2)
  const inc = await issue({
    kind: 'incident', title: 'Կաղապարի վահանակի անկում 8-րդ հարկից (վտանգավոր իրավիճակ, տուժած չկա)',
    description: '[2026-12-15 11:20] Կռունկով տեղափոխելիս կաղապարի վահանակը սահել է ամրակից և ընկել ցանկապատված գոտի։', floor: '8', location: 'Հարավային կողմ, կռունկի գործողության գոտի',
    packageId: ctx.packages['WP-04'], ownerId: U.hayk, dueDate: '2026-12-15', severity: 'high', status: 'closed',
    cause: 'Ամրակի ճարմանդը չի փակվել, ստրոպավորողը չի ստուգել', prevention: 'Ստրոպավորողների վերաատեստավորում, բեռնման ստուգման քարտ, գոտու ցանկապատում',
    answer: 'Կանխարգելիչ միջոցառումները կատարված են', answeredBy: U.hayk, answeredAt: ts('2026-12-16', 12), raisedBy: U.hayk, created: '2026-12-15',
  });
  await photo('issue', inc.id, 'incident-formwork.png', U.hayk);

  // Other open items
  await issue({ kind: 'defect', title: 'Սյան C-4 մակերեսին խոռոչներ', description: '6-րդ հարկ, սյուն C-4, խոռոչներ մինչև 2 սմ խորությամբ', floor: '6', location: 'Սյուն C-4', packageId: ctx.packages['WP-03'], boqItemId: ctx.items['03.001'], ownerId: U.tigran, dueDate: '2027-01-08', severity: 'normal', raisedBy: U.edgar, created: '2026-11-12' });
  await issue({ kind: 'defect', title: 'Ամրանի պաշտպանիչ շերտը բավարար չէ', description: '7-րդ հարկի սալ, հենակները բացակայում են մի հատվածում', floor: '7', location: 'Ծածկի սալ, առանցքներ 1–2', packageId: ctx.packages['WP-04'], boqItemId: ctx.items['04.002'], ownerId: U.tigran, dueDate: '2026-12-01', severity: 'high', status: 'closed', answer: 'Հենակները տեղադրված են, հսկողն ստուգել է', answeredBy: U.edgar, answeredAt: ts('2026-11-30', 15), raisedBy: U.edgar, created: '2026-11-26' });
  await issue({ kind: 'defect', title: 'Արտաքին պատի շարվածքի ուղղաձիգության շեղում', description: '3-րդ հարկ, առանցք A, շեղում 15 մմ 3 մ-ի վրա', floor: '3', location: 'Առանցք A', packageId: ctx.packages['WP-06'], boqItemId: ctx.items['06.001'], ownerId: U.tigran, dueDate: '2026-12-20', severity: 'normal', raisedBy: U.edgar, created: '2026-12-08' });
  await issue({ kind: 'question', title: 'Ճակատային վահանակների ամրակների տեսակը (ալյումին թե պողպատ)', description: 'Ֆասադ Պրո-ն առաջարկում է փոխարինել ամրակի տեսակը', packageId: ctx.packages['WP-07'], ownerId: U.lilit, dueDate: '2027-01-10', raisedBy: U.ruben, created: '2026-12-17' });
  await issue({ kind: 'question', title: 'Աշտարակային կռունկի զննման վկայականի երկարաձգում', ownerId: U.gevorg, dueDate: '2026-12-22', status: 'answered', answer: 'Զննումը կատարված է 21.12, վկայականը վավեր է մինչև 21.06.2027', answeredBy: U.gevorg, answeredAt: ts('2026-12-21', 17), raisedBy: U.hayk, created: '2026-12-11' });
  await issue({ kind: 'rfi', title: '7–12 հարկերի օդափոխության հորանների անցքերը հատվում են B-12 հեծանի հետ', description: 'Խնդրում ենք ճշգրտել անցքերի դիրքը կամ հեծանի ամրանավորումը (գծագիր KR-201 rev 1)', floor: '7–12', packageId: ctx.packages['WP-04'], ownerId: U.ani, dueDate: '2027-01-05', severity: 'high', raisedBy: U.gevorg, created: '2026-12-21' });
  await issue({ kind: 'rfi', title: 'Նկուղի պատերի ջրամեկուսացման տեսակը (տող 02.004)', description: 'Թաղանթ, թե՞ ներծծող մեկուսացում', floor: '-1', packageId: ctx.packages['WP-02'], boqItemId: ctx.items['02.004'], ownerId: U.ani, dueDate: '2026-12-04', status: 'answered', answer: 'Թաղանթային, 2 շերտ, վերադրումը 10 սմ, տես AR-101 rev B', answeredBy: U.ani, answeredAt: ts('2026-12-03', 12), raisedBy: U.lilit, created: '2026-11-27' });
  await issue({ kind: 'question', title: 'Մուտքերի հարդարման նյութերի ընտրություն (տող 09.005)', description: 'Պատվիրատուից սպասվում է նմուշների հաստատում', ownerId: U.aram, dueDate: '2027-01-15', raisedBy: U.lilit, created: '2026-12-22' });

  /* ── Tasks (Վ-12: site vs office) ── */
  const task = async (v: Omit<typeof tasks.$inferInsert, 'projectId'>) => createTask({ ...v, projectId: pid, createdBy: v.createdBy ?? U.lilit });
  const allIssues = await db.select().from(issues).where(eq(issues.projectId, pid)).orderBy(asc(issues.no));

  /* ── Weekly meetings Nov–Dec 2026 (Վ-11, Վ-13) ── */
  const meetingDates = ['2026-11-05', '2026-11-12', '2026-11-19', '2026-11-26', '2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24'];
  const decisionsByMeeting: Record<string, [string, string, string, 'site' | 'office', boolean][]> = {
    '2026-11-05': [['Պատրաստել ձմեռային բետոնացման պլանը WP-04-ի համար', 'gevorg', '2026-11-13', 'office', true]],
    '2026-11-12': [['Վերացնել C-4 սյան խոռոչները', 'tigran', '2027-01-08', 'site', false], ['Պատվիրել տաքացման մալուխ և ծածկոցներ', 'samvel', '2026-11-20', 'office', true]],
    '2026-11-19': [['Ամրագրել ճակատային ենթակապալառուի բրիգադների քանակը', 'lilit', '2026-12-04', 'office', true]],
    '2026-11-26': [['Տեղադրել պաշտպանիչ շերտի հենակները 7-րդ հարկում', 'tigran', '2026-11-30', 'site', true]],
    '2026-12-03': [['Ներկայացնել CR նկուղի ջրամեկուսացման համար', 'lilit', '2026-12-07', 'office', true], ['Ուղղել 3-րդ հարկի պատի շեղումը', 'tigran', '2026-12-20', 'site', false]],
    '2026-12-10': [['Անցկացնել բրիգադների կրկնակի հրահանգավորում բարձրության աշխատանքների վերաբերյալ', 'hayk', '2026-12-12', 'site', true], ['Թարմացնել ժամանակացույցը WP-04-ի ուշացմամբ', 'gevorg', '2026-12-18', 'office', true]],
    '2026-12-17': [['Պատրաստել ճակատային վահանակների քանակի փոփոխության հայտը (CR-2)', 'ruben', '2026-12-22', 'office', true], ['Ստրոպավորողների վերաատեստավորում', 'hayk', '2026-12-23', 'site', true]],
    '2026-12-24': [['Ստանալ պատասխան RFI-ի վերաբերյալ օդափոխության հորանների մասին', 'gevorg', '2027-01-05', 'office', false], ['Վերանորոգել ժամանակավոր էլ. վահանակ Э-3', 'gevorg', '2026-12-26', 'site', false], ['Վերացնել 6-րդ հարկի սալի ճաքը և կրկնել ստուգաթերթը', 'tigran', '2027-01-04', 'site', false]],
  };
  const attendees = [U.lilit, U.karen, U.ruben, U.gevorg, U.tigran, U.edgar, U.hayk];
  let prev: string | null = null;
  for (const [k, date] of meetingDates.entries()) {
    const agenda: { text: string; issueId?: string; source?: string }[] = [
      { text: 'Ժամանակացույցի շեղումներ և կրիտիկական աշխատանքներ', source: 'manual' },
    ];
    for (const i of allIssues) {
      const created = i.createdAt.slice(0, 10);
      if (created > date) continue;
      const isNew = !prev || created > prev;
      const stillOpen = i.status !== 'closed' || (i.answeredAt ?? '9999').slice(0, 10) > date;
      if (isNew || stillOpen) agenda.push({ text: `#${i.no} ${i.title}`, issueId: i.id, source: isNew ? 'new' : 'carried' });
    }
    agenda.push({ text: 'Անվտանգություն և աշխատանքային կարգապահություն', source: 'manual' });
    const [m] = await db
      .insert(meetings)
      .values({
        projectId: pid, no: k + 1, title: `Շաբաթական արտադրական խորհրդակցություն #${k + 1}`, kind: 'weekly', date, location: 'Շինհրապարակի գրասենյակ',
        attendees, agenda, status: 'held', createdBy: U.lilit, createdAt: ts(date, 9),
        minutes: `Մասնակցեցին՝ նախագծի ղեկավարը, կապալառուի ղեկավարությունը, տեխնիկական հսկողը։\nՔննարկվեցին ժամանակացույցի շեղումները, բաց թերություններն ու հարցերը։`,
      })
      .returning();
    const decisions: { text: string; taskId?: string; ownerId?: string; dueDate?: string }[] = [];
    for (const [text, owner, due, group, done] of decisionsByMeeting[date] ?? []) {
      const t = await task({ group, title: text, description: `Հանդիպում #${m.no} (${date})`, assigneeId: U[owner], dueDate: due, priority: 'normal', source: 'meeting', sourceId: m.id, createdAt: ts(date, 12) });
      if (done) await db.update(tasks).set({ status: 'done', completedAt: ts(due, 17) }).where(eq(tasks.id, t.id));
      decisions.push({ text, taskId: t.id, ownerId: U[owner], dueDate: due });
    }
    await db.update(meetings).set({ decisions }).where(eq(meetings.id, m.id));
    for (const a of agenda) if (a.issueId) await db.update(issues).set({ meetingId: m.id }).where(eq(issues.id, a.issueId));
    prev = date;
  }
  // The next meeting, planned, with the automatic agenda (Վ-13)
  const nextAgenda = await buildAgenda(pid, '2026-12-31');
  await db.insert(meetings).values({
    projectId: pid, no: meetingDates.length + 1, title: `Շաբաթական արտադրական խորհրդակցություն #${meetingDates.length + 1}`, kind: 'weekly', date: '2026-12-31', location: 'Շինհրապարակի գրասենյակ',
    attendees, agenda: nextAgenda.items.map(({ text, issueId, source }) => ({ text, issueId, source })), status: 'planned', createdBy: U.lilit,
  });

  // Manual and recurring tasks
  await task({ group: 'site', title: 'Լրացնել օրական մատյանը', assigneeId: U.tigran, dueDate: '2026-12-28', recurrence: 'daily', priority: 'normal', createdBy: U.gevorg });
  await task({ group: 'site', title: 'Շաբաթական անվտանգության ստուգում (ստուգաթերթ)', assigneeId: U.hayk, dueDate: '2027-01-01', recurrence: 'weekly', priority: 'high', createdBy: U.gevorg });
  await task({ group: 'site', title: 'Բետոնի նմուշների փորձարկման արդյունքները կցել 7-րդ հարկի ստուգաթերթին', assigneeId: U.tigran, dueDate: '2026-12-23', priority: 'high', createdBy: U.edgar });
  await task({ group: 'site', title: 'Ձմեռային բետոնացում. ջերմաստիճանի մատյան 8-րդ հարկի սալի համար', assigneeId: U.tigran, dueDate: '2026-12-30', priority: 'high', createdBy: U.gevorg });
  await task({ group: 'site', title: 'Տեղադրել կոնտեյներներ աղբի համար 9-րդ հարկում', assigneeId: U.tigran, dueDate: '2027-01-06', priority: 'low', createdBy: U.gevorg, status: 'in_progress' });
  await task({ group: 'office', title: 'Ամսական կատարողականի նախագիծ (դեկտեմբեր)', assigneeId: U.gevorg, dueDate: '2026-12-31', priority: 'high', createdBy: U.ruben, status: 'in_progress' });
  await task({ group: 'office', title: 'Համաձայնեցնել վերելակների մատակարարման պայմանագիրը', assigneeId: U.samvel, dueDate: '2026-12-18', priority: 'high', createdBy: U.ruben });
  await task({ group: 'office', title: 'Թարմացնել դրամական հոսքի կանխատեսումը 2027 Q1-ի համար', assigneeId: U.mariam, dueDate: '2027-01-10', priority: 'normal' });
  await task({ group: 'office', title: 'Վերանայել ռիսկերի մատյանը և պահուստը', assigneeId: U.lilit, dueDate: '2027-01-08', recurrence: 'monthly', priority: 'normal' });
  await task({ group: 'office', title: 'Պատրաստել ներկայացում բանկի համար', assigneeId: U.karen, dueDate: '2026-12-21', priority: 'normal', status: 'done', completedAt: ts('2026-12-21', 16) });

  /* ── Risks (8 open + 3 proposed AI) ── */
  type RiskIn = Omit<typeof risks.$inferInsert, 'projectId' | 'code'>;
  const riskDefs: RiskIn[] = [
    { title: 'Ձմեռային բետոնացում WP-04-ում (7–12 հարկեր)', description: 'Ցածր ջերմաստիճանը դանդաղեցնում է ամրացումը, պահանջում տաքացում', category: 'schedule', probability: 4, impactMoney: 6_500_000, impactDays: 18, ownerId: U.gevorg, responseType: 'mitigate', response: 'Տաքացման մալուխ, ջերմային ծածկոցներ, հակասառեցնող հավելույթ, ջերմաստիճանի մատյան', status: 'mitigating' },
    { title: 'Ճակատային ենթակապալառուի (Ֆասադ Պրո) ռեսուրսների անբավարարություն', description: 'Ենթակապալառուն միաժամանակ աշխատում է ևս երկու օբյեկտում', category: 'resources', probability: 3, impactMoney: 12_000_000, impactDays: 30, ownerId: U.lilit, responseType: 'mitigate', response: 'Պայմանագրում ամրագրել նվազագույնը 3 բրիգադ, ընտրել պահուստային ենթակապալառու', status: 'open' },
    { title: 'Ամրանի գնի աճ', description: 'Մետաղի գների տատանում 2027 Q1–Q2', category: 'cost', probability: 3, impactMoney: 18_000_000, impactDays: 0, ownerId: U.samvel, responseType: 'transfer', response: 'Ֆիքսված գնով պայմանագիր 250 տ ամրանի համար', status: 'open' },
    { title: 'Սեյսմիկ փորձաքննությունից հետո կոնստրուկտիվ փոփոխություն', description: '10–12 հարկերի դիաֆրագմաների ամրանավորման վերանայում', category: 'design', probability: 2, impactMoney: 25_000_000, impactDays: 21, ownerId: U.lilit, responseType: 'mitigate', response: 'Վաղ համաձայնեցում փորձաքննության հետ, պահուստ ամրանի համար', status: 'open' },
    { title: 'Վերելակների մատակարարման ուշացում', category: 'procurement', probability: 3, impactMoney: 4_000_000, impactDays: 25, ownerId: U.samvel, responseType: 'mitigate', response: 'Պատվերը տեղադրել մինչև 2027-01-15, կանխավճար', status: 'open' },
    { title: 'Պատվիրատուի վճարումների ուշացում', category: 'finance', probability: 2, impactMoney: 10_000_000, impactDays: 10, ownerId: U.mariam, responseType: 'mitigate', response: 'Ակտերի ժամանակին ներկայացում, դրամական հոսքի ամսական վերանայում', status: 'open' },
    { title: 'Աշտարակային կռունկի խափանում', category: 'equipment', probability: 2, impactMoney: 2_500_000, impactDays: 7, ownerId: U.gevorg, responseType: 'mitigate', response: 'Պլանային սպասարկում, ավտոկռունկի պահուստային պայմանագիր', status: 'open' },
    { title: 'Ստորգետնյա ավտոկայանատեղի ջրանցիկություն', category: 'quality', probability: 2, impactMoney: 5_000_000, impactDays: 10, ownerId: U.gevorg, responseType: 'avoid', response: 'Նկուղի պատերի ջրամեկուսացում (CR-1), ջրով փորձարկում', status: 'open' },
  ];
  const aiDefs: RiskIn[] = [
    { title: 'Ինժեներական ցանցերին միացման տեխնիկական պայմանների փոփոխություն', description: 'Էլեկտրական ցանցի միացման պայմանները կարող են պահանջել նոր ենթակայան', category: 'authorities', probability: 2, impactMoney: 9_000_000, impactDays: 20, responseType: 'mitigate', response: 'Տեխնիկական պայմանների վաղ ստացում և ամրագրում', status: 'proposed', source: 'ai' },
    { title: 'Որակավորված ամրանագործների պակաս ձմռանը', description: 'Սեզոնային միգրացիա', category: 'resources', probability: 3, impactMoney: 3_000_000, impactDays: 12, responseType: 'mitigate', response: 'Բրիգադների վաղ ամրագրում, խթանիչ վճարներ', status: 'proposed', source: 'ai' },
    { title: 'Հարևան շենքերի բնակիչների բողոքներ աղմուկի համար', description: 'Աճառյան փողոցի բնակելի շենքերը 30 մ հեռավորության վրա են', category: 'stakeholders', probability: 2, impactMoney: 1_000_000, impactDays: 5, responseType: 'mitigate', response: 'Աշխատանքային ժամերի համաձայնեցում, փոշու դեմ ցանցեր', status: 'proposed', source: 'ai' },
  ];
  let rn = 0;
  const riskIds: string[] = [];
  for (const r of [...riskDefs, ...aiDefs]) {
    const [row] = await db.insert(risks).values({ ...r, projectId: pid, code: `R-${String(++rn).padStart(2, '0')}`, source: r.source ?? 'manual' }).returning();
    riskIds.push(row.id);
  }
  const rt = await task({ group: 'office', title: `R-01: ${riskDefs[0].response}`, description: riskDefs[0].title, assigneeId: U.gevorg, dueDate: '2026-12-15', priority: 'high', source: 'risk', sourceId: riskIds[0] });
  await db.update(tasks).set({ status: 'in_progress' }).where(eq(tasks.id, rt.id));
  await db.update(risks).set({ taskId: rt.id }).where(eq(risks.id, riskIds[0]));

  /* ── Stakeholders (Շ-1 … Շ-4) and reporting obligations → recurring tasks ── */
  const sh = async (v: Omit<typeof stakeholders.$inferInsert, 'projectId'>, reports: [string, string, string, string][]) => {
    const [s] = await db.insert(stakeholders).values({ ...v, projectId: pid }).returning();
    for (const [title, frequency, owner, nextDue] of reports) {
      const [r] = await db.insert(stakeholderReports).values({ projectId: pid, stakeholderId: s.id, title, frequency, ownerId: U[owner], nextDue }).returning();
      const t = await task({ group: 'office', title: `${title} → ${s.name}`, assigneeId: U[owner], dueDate: nextDue, recurrence: frequency, source: 'report', sourceId: r.id });
      await db.update(stakeholderReports).set({ taskId: t.id }).where(eq(stakeholderReports.id, r.id));
    }
  };
  await sh({ name: 'Exact Management (կառուցապատող)', type: 'client', organization: 'Exact Management', contact: 'Արամ Պետրոսյան, aram@exact.am', relationship: 'Պատվիրատու և կառուցապատող, հաստատում է փոփոխության հայտերն ու ակտերը', influence: 5, interest: 5 }, [['Ամսական առաջընթացի հաշվետվություն', 'monthly', 'lilit', '2027-01-05']]);
  await sh({ name: 'Norma Construction', type: 'contractor', organization: 'Norma Construction', contact: 'Ռուբեն Խաչատրյան, ruben@norma.am', relationship: 'Գլխավոր կապալառու, պայմանագիր № ARV-B/GC-01', influence: 4, interest: 5 }, [['Շաբաթական արտադրական հաշվետվություն', 'weekly', 'ruben', '2027-01-01']]);
  await sh({ name: 'Ֆասադ Պրո ՍՊԸ', type: 'subcontractor', organization: 'Ֆասադ Պրո ՍՊԸ', contact: '+374 10 000000 (դեմո)', relationship: 'Ճակատային աշխատանքների ենթակապալառու, հարթակից չի օգտվում', influence: 2, interest: 4 }, []);
  await sh({ name: 'Ճարտ. բյուրո «Գիծ»', type: 'designer', organization: 'Ճարտարապետական բյուրո «Գիծ»', contact: 'Անի Սիմոնյան, ani@gic.am', relationship: 'Գլխավոր նախագծող, պատասխանում է RFI-ներին, հեղինակային հսկողություն', influence: 4, interest: 3 }, []);
  await sh({ name: 'ՏեխՀսկողություն ՍՊԸ', type: 'tech_supervisor', organization: 'ՏեխՀսկողություն ՍՊԸ', contact: 'Էդգար Մարտիրոսյան', relationship: 'Տեխնիկական հսկողություն, հաստատում է ստուգաթերթերը', influence: 4, interest: 4 }, []);
  await sh({ name: 'Երևանի քաղաքապետարան', type: 'authority', organization: 'Երևանի քաղաքապետարան', relationship: 'Շինթույլտվություն, շահագործման ընդունում', influence: 5, interest: 2 }, [['Շինարարության ընթացքի տեղեկանք', 'quarterly', 'karen', '2027-01-15']]);
  await sh({ name: 'Քաղաքաշինության կոմիտե', type: 'authority', organization: 'ՀՀ քաղաքաշինության կոմիտե', relationship: 'Տեսչական ստուգումներ, նախագծային փոփոխությունների համաձայնեցում', influence: 4, interest: 2 }, [['Եռամսյակային հաշվետվություն', 'quarterly', 'karen', '2027-01-20']]);
  await sh({ name: 'Ամերիաբանկ (դեմո)', type: 'bank', organization: 'Բանկ (ֆինանսավորող)', contact: 'Վարկային մենեջեր', relationship: 'Նախագծային ֆինանսավորում, ամսական մոնիթորինգ', influence: 4, interest: 4 }, [['Ամսական մոնիթորինգի հաշվետվություն բանկին', 'monthly', 'mariam', '2027-01-10']]);

  /* ── Change requests (Կ-1 … Կ-10), delegation, estimate versions ── */
  await db.insert(delegations).values({ projectId: pid, fromUserId: U.aram, toUserId: U.lilit, scope: 'change_request', validUntil: '2027-03-31', maxAmount: 5_000_000, createdAt: ts('2026-11-20') });

  const snapshot = async (no: number, label: string, reason: string, crId: string | null, excludeIds: string[], createdAt: string) => {
    const all = (await db.select().from(boqItems).where(eq(boqItems.projectId, pid)).orderBy(asc(boqItems.sortOrder))).filter((i) => !excludeIds.includes(i.id));
    const totals = estimateTotals(
      all.map((i) => ({ id: i.id, qty: Number(i.qty), contractUnitPrice: i.contractUnitPrice, costUnit: i.costLabor == null ? null : { labor: i.costLabor ?? 0, material: i.costMaterial ?? 0, machine: i.costMachine ?? 0 } })),
      markupsOf(project),
    );
    // Continue after versions created by other seeds (the finance seed creates the baseline versions).
    const prev = await db.select({ no: estimateVersions.no }).from(estimateVersions).where(eq(estimateVersions.projectId, pid));
    if (no === 1 && prev.length > 0) return;
    no = Math.max(no, ...prev.map((x) => x.no + 1));
    await db.insert(estimateVersions).values({
      projectId: pid, no, label, reason, changeRequestId: crId, createdBy: U.lilit, createdAt,
      snapshot: all.map((i) => ({ id: i.id, packageId: i.packageId, code: i.code, name: i.name, unit: i.unit, qty: Number(i.qty), contractUnitPrice: i.contractUnitPrice, costLabor: i.costLabor, costMaterial: i.costMaterial, costMachine: i.costMachine, status: i.status })),
      totals: { contract: totals.contract, cost: totals.cost, unpriced: totals.unpriced },
    });
  };
  const item02004 = ctx.items['02.004'];
  // Version 1 — the approved baseline estimate (before CR-1)
  await snapshot(1, 'Բազային նախահաշիվ', 'Հաստատված նախահաշիվ', null, [item02004], ts('2026-02-20'));

  // CR-1: adds the basement wall waterproofing line 02.004 — approved by the client, dates not yet re-confirmed → in progress
  const [r13] = await db.select().from(unitRates).where(and(eq(unitRates.orgId, ctx.orgs.norma), eq(unitRates.code, 'R-13')));
  const [it] = await db.select().from(boqItems).where(eq(boqItems.id, item02004));
  const [cr1] = await db
    .insert(changeRequests)
    .values({
      projectId: pid, no: 1, title: 'Նկուղի պատերի ջրամեկուսացում (նոր տող 02.004)', reason: 'RFI #11 պատասխան՝ թաղանթային ջրամեկուսացում 2 շերտով, ստորգետնյա ջրերի ռիսկ', type: 'both',
      status: 'in_progress', impactMoney: Math.round(Number(it.qty) * (it.contractUnitPrice ?? 0)), impactDays: 12, requestedBy: U.lilit, decidedBy: U.aram,
      decidedAt: ts('2026-12-08', 15), decisionComment: 'Հաստատված է։ Ժամկետները համաձայնեցնել WP-02-ի վերջնական աշխատանքների հետ։', createdAt: ts('2026-12-04'),
    })
    .returning();
  await db.insert(crLines).values({ crId: cr1.id, boqItemId: item02004, packageId: ctx.packages['WP-02'], code: '02.004', name: it.name, unit: it.unit, newQty: it.qty, unitPrice: it.contractUnitPrice, rateId: r13?.id ?? null, applied: true });
  await db.update(boqItems).set({ status: 'approved', approvedQty: it.qty, needsReschedule: true, note: 'CR-1' }).where(eq(boqItems.id, item02004));
  await snapshot(2, 'CR-1', cr1.title, cr1.id, [], ts('2026-12-08', 15));
  await task({ group: 'office', title: 'CR-1: վերահաստատել ժամկետները (1)', description: cr1.title, assigneeId: U.lilit, dueDate: '2026-12-15', priority: 'high', source: 'cr', sourceId: cr1.id, createdBy: U.aram });

  // CR-2: facade panels quantity increase — submitted, waits for the client (impact above Lilit's 5 M limit)
  const [cr2] = await db
    .insert(changeRequests)
    .values({ projectId: pid, no: 2, title: 'Ճակատային վահանակների քանակի ավելացում (լոջաների երեսապատում)', reason: 'Ճարտարապետական լուծման փոփոխություն՝ լոջաների կողային պատերի երեսապատում կոմպոզիտ վահանակներով', type: 'contract_budget', status: 'submitted', requestedBy: U.ruben, createdAt: ts('2026-12-22') })
    .returning();
  const [l2] = await db.insert(crLines).values({ crId: cr2.id, boqItemId: ctx.items['07.001'], newQty: 6450 }).returning();
  const imp = await computeImpact(project, [l2]);
  await db.update(changeRequests).set({ impactMoney: imp.money, impactDays: imp.days }).where(eq(changeRequests.id, cr2.id));

  /* ── Drawings (Վ-7) ── */
  const drawing = async (code: string, title: string, discipline: string, revs: [string, string, string][]) => {
    const [d] = await db.insert(drawings).values({ projectId: pid, code, title, discipline }).returning();
    for (const [k, [rev, note, date]] of revs.entries()) {
      await db.insert(drawingRevisions).values({ drawingId: d.id, rev, note, isCurrent: k === revs.length - 1, uploadedBy: U.ani, createdAt: ts(date) });
    }
  };
  await drawing('AR-101', 'Նկուղի հատակագիծ', 'AR', [['A', 'Առաջին թողարկում', '2026-02-10'], ['B', 'Ջրամեկուսացման հանգույցներ (CR-1)', '2026-12-03']]);
  await drawing('KR-201', 'Մոնոլիտ կմախք, հարկեր 7–12', 'KR', [['0', 'Աշխատանքային', '2026-08-15'], ['1', 'Դիաֆրագմաների ամրանավորման ճշգրտում', '2026-11-18']]);
  await drawing('KR-202', 'Ծածկի սալեր, հարկեր 7–12', 'KR', [['0', 'Աշխատանքային', '2026-08-15']]);
  await drawing('OV-301', 'Օդափոխության հորաններ', 'OV', [['0', 'Աշխատանքային', '2026-09-01']]);
  await drawing('FC-401', 'Ճակատների երեսապատում', 'AR', [['A', 'Աշխատանքային', '2026-10-20'], ['B', 'Լոջաների երեսապատում (CR-2 նախագիծ)', '2026-12-20']]);

  /* ── Optional documents: charter filled, others empty ── */
  await db.insert(projectDocuments).values({
    projectId: pid, type: 'charter', updatedBy: U.lilit,
    content: [
      '# Նախագծի կանոնադրություն — Արևիկ Ռեզիդենս, Բլոկ Բ',
      '',
      '## Նպատակը',
      '12 հարկանի մոնոլիտ բնակելի շենքի կառուցում (96 բնակարան) ստորգետնյա ավտոկայանատեղիով՝ մինչև 2027 թ. հոկտեմբերի վերջ։',
      '',
      '## Սահմանները',
      '- Ներառված է՝ հողային աշխատանքներից մինչև ներքին հարդարում և ինժեներական համակարգեր',
      '- Ներառված չէ՝ բարեկարգում, կահույք, բնակարանների վաճառք',
      '',
      '## Պատասխանատուներ',
      '- **Պատվիրատու**՝ Արամ Պետրոսյան',
      '- **Նախագծի ղեկավար**՝ Լիլիթ Հովհաննիսյան',
      '- **Գլխավոր կապալառու**՝ Norma Construction',
      '- **Տեխնիկական հսկողություն**՝ ՏեխՀսկողություն ՍՊԸ',
    ].join('\n'),
  });

  /* ── Variance explanation (Վ-10) ── */
  await db.insert(varianceExplanations).values({
    projectId: pid, period: '2026-11', metric: 'schedule', deviationPct: -8.5, createdBy: U.lilit,
    cause: '03.002 ծածկի սալերի բետոնացումը հետ է մնացել ցածր ջերմաստիճանի և բետոնի մատակարարման ընդհատումների պատճառով',
    action: 'Ձմեռային բետոնացման պլան, երկրորդ կաղապարի հավաքածու, շաբաթական 6 աշխատանքային օր մինչև հունվարի կեսը',
  });
}
