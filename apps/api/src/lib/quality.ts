/**
 * Quality & safety control helpers (Վ-2, Վ-9, Վ-13, Վ-15) and the registers summary used by the dashboard.
 */
import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { ISSUE_KINDS, type ChecklistKind, type IssueKind } from '@exact/shared';
import { db } from '../db/client';
import { checklistTemplates, issues, meetings, projects, workPackages } from '../db/schema';

export { pendingDecisions } from './governance';

/**
 * The approved checklist texts ("Որակի և անվտանգության ստուգաթերթեր"). Dimensional tolerances are intentionally not
 * included — they are filled in per project. Templates are edited at organization level and apply to all projects.
 */
export const DEFAULT_CHECKLIST_TEMPLATES: { kind: ChecklistKind; name: string; isGate: boolean; items: string[] }[] = [
  {
    kind: 'quality',
    name: 'Հողային աշխատանքներ (փակող՝ մինչև հիմքի նախաշերտը)',
    isGate: true,
    items: [
      'Փոսորակի չափերն ու նիշերը համապատասխանում են նախագծին',
      'Հիմքի գրունտը համապատասխանում է երկրաբանական եզրակացությանը',
      'Փոսորակում ջուր և փխրուն գրունտ չկա',
      'Հետլիցքը կատարվել է շերտերով, տոփանումը ստուգվել է',
    ],
  },
  {
    kind: 'quality',
    name: 'Միաձույլ երկաթբետոն, մինչև բետոնացումը (փակող)',
    isGate: true,
    items: [
      'Ամրանի դասը, տրամագիծը և քայլը համապատասխանում են նախագծին',
      'Ամրանի միացումներն ու խարիսխները կատարված են ըստ նախագծի',
      'Պաշտպանիչ շերտն ապահովված է հենակներով',
      'Կաղապարի չափերը, ուղղաձիգությունը և ամրությունը ստուգված են',
      'Ներդիր դետալներն ու ինժեներական անցքերը տեղում են',
      'Կաղապարը մաքուր է, ամրանի սերտիֆիկատը կցված է',
    ],
  },
  {
    kind: 'quality',
    name: 'Միաձույլ երկաթբետոն, բետոնացումից հետո',
    isGate: false,
    items: [
      'Բետոնի դասը համապատասխանում է նախագծին, մատակարարման փաստաթուղթը կցված է',
      'Վերցվել են նմուշներ, փորձարկման արդյունքը կցված է',
      'Բետոնի խնամքն իրականացվել է՝ հաշվի առնելով եղանակը',
      'Մակերեսին չկան ճաքեր, խոռոչներ և մերկ ամրան',
      'Կաղապարը հանվել է պահանջվող ամրությունը հավաքելուց հետո',
      'Տարրերի առանցքներն ու նիշերը չափագրված են',
    ],
  },
  {
    kind: 'quality',
    name: 'Պատեր և միջնապատեր',
    isGate: false,
    items: [
      'Բլոկի տեսակն ու հաստությունը համապատասխանում են նախագծին',
      'Շարվածքի ամրանավորումն ու կարկասին կապերը կատարված են',
      'Ուղղաձիգությունն ու հարթությունը ստուգված են',
      'Բացվածքների չափերն ու բարավորները համապատասխանում են նախագծին',
    ],
  },
  {
    kind: 'quality',
    name: 'Տանիք և ջրամեկուսացում (փակող՝ մինչև հաջորդ շերտը)',
    isGate: true,
    items: [
      'Հիմքը չոր է, մաքուր, թեքությունն ապահովված է',
      'Շերտերի քանակը և վերադրումը համապատասխանում են նախագծին',
      'Պարապետի, խողովակների և ձագարների հանգույցները մեկուսացված են',
      'Ջրով փորձարկումն անցել է առանց արտահոսքի',
    ],
  },
  {
    kind: 'quality',
    name: 'Ներքին հարդարում և հատակներ',
    isGate: false,
    items: [
      'Թաքնված ինժեներական ցանցերը փորձարկված և ընդունված են',
      'Սվաղի և հարթեցման շերտի հարթությունը ստուգված է',
      'Սալիկների տակ դատարկություն չկա, կարերը հավասար են',
      'Ներկված մակերեսը միատարր է, առանց ճաքերի և հետքերի',
    ],
  },
  {
    kind: 'quality',
    name: 'Ֆասադ, դռներ և պատուհաններ',
    isGate: false,
    items: [
      'Երեսապատման ամրակների տեսակն ու քանակը համապատասխանում են նախագծին',
      'Սալերը ամուր են, տեղաշարժ և ճաք չկա',
      'Պատուհանների ամրացումն ու հերմետիկությունը ստուգված են',
      'Բազրիքների բարձրությունն ու ամրությունը համապատասխանում են նախագծին',
    ],
  },
  {
    kind: 'safety_daily',
    name: 'Անվտանգություն — օրական, մինչև աշխատանքի սկիզբը',
    isGate: false,
    items: [
      'Բոլոր աշխատողներն ունեն սաղավարտ, կոշիկ և աշխատանքին համապատասխան պաշտպանիչ միջոցներ',
      'Բարձրության վրա աշխատողներն ունեն ամրագոտի և ամրացման կետ',
      'Հարկերի եզրերը, բացվածքներն ու վերելակի հորանները փակ են կամ ցանկապատված',
      'Անցուղիներն ազատ են և լուսավորված',
      'Եղանակը թույլ է տալիս բարձրության և կռունկի աշխատանքները',
      'Նոր աշխատողներն անցել են հրահանգավորում և ստորագրել են',
    ],
  },
  {
    kind: 'safety_weekly',
    name: 'Անվտանգություն — շաբաթական',
    isGate: false,
    items: [
      'Փայտամածները կայուն են, ունեն տախտակամած, բազրիք և ընդունման նշում',
      'Փոսորակի պատերն ամրացված են, եզրին բեռ և տեխնիկա չկա',
      'Կռունկի և ամբարձիչ միջոցների զննման փաստաթղթերը գործող են',
      'Էլեկտրական վահանակները փակ են, հողանցված, մալուխները վնասված չեն',
      'Կրակմարիչները տեղում են, եռակցման վայրում այրվող նյութ չկա',
      'Առաջին օգնության պայուսակը լրակազմ է',
      'Շինհրապարակը ցանկապատված է, նախազգուշացնող նշանները տեղում են',
      'Նախորդ խախտումները վերացված են',
    ],
  },
];

/** Insert the default templates for an organization (seed, new organizations). */
export async function ensureDefaultTemplates(orgId: string) {
  const existing = await db.select({ id: checklistTemplates.id }).from(checklistTemplates).where(eq(checklistTemplates.orgId, orgId));
  if (existing.length) return;
  await db.insert(checklistTemplates).values(DEFAULT_CHECKLIST_TEMPLATES.map((t, i) => ({ ...t, orgId, sortOrder: i })));
}

export const OPEN_ISSUE_STATUSES = ['open', 'answered'];
/** Issue kinds that travel to the next meeting agenda (Վ-13). */
export const AGENDA_KINDS: IssueKind[] = ['defect', 'question', 'rfi', 'safety_violation', 'incident'];

async function dataDate(projectId: string) {
  const [p] = await db.select({ statusDate: projects.statusDate }).from(projects).where(eq(projects.id, projectId));
  return p?.statusDate ?? new Date().toISOString().slice(0, 10);
}

/**
 * Open issues for the dashboard: counts by kind, overdue (due date before the data date) and critical
 * (life-threatening safety items — "stop work").
 */
export async function openIssuesSummary(projectId: string, asOf?: string) {
  const date = asOf ?? (await dataDate(projectId));
  const rows = await db
    .select({ kind: issues.kind, dueDate: issues.dueDate, severity: issues.severity })
    .from(issues)
    .where(and(eq(issues.projectId, projectId), inArray(issues.status, OPEN_ISSUE_STATUSES)));
  const byKind = Object.fromEntries(ISSUE_KINDS.map((k) => [k, 0])) as Record<IssueKind, number>;
  let overdue = 0;
  let critical = 0;
  for (const r of rows) {
    byKind[r.kind as IssueKind] = (byKind[r.kind as IssueKind] ?? 0) + 1;
    if (r.dueDate && r.dueDate < date) overdue++;
    if (r.severity === 'critical') critical++;
  }
  return { total: rows.length, byKind, overdue, critical };
}

/**
 * Կղ-3: contractor-side members (with a party) only see items of their own work packages (or items without a package).
 * Returns null when the viewer sees everything.
 */
export async function visiblePackageIds(ctx: { side: string; partyId: string | null; project: { id: string } }): Promise<Set<string> | null> {
  if (ctx.side !== 'contractor' || !ctx.partyId) return null;
  const rows = await db.select({ id: workPackages.id }).from(workPackages).where(and(eq(workPackages.projectId, ctx.project.id), eq(workPackages.partyId, ctx.partyId)));
  return new Set(rows.map((r) => r.id));
}

/**
 * Automatic agenda (Վ-11, Վ-13): open defects, questions, RFIs and safety items raised since the previous meeting
 * ("new") plus the still-open older ones ("carried").
 */
export async function buildAgenda(projectId: string, date: string, excludeMeetingId?: string) {
  const prevConds = [eq(meetings.projectId, projectId), lt(meetings.date, date)];
  if (excludeMeetingId) prevConds.push(sql`${meetings.id} <> ${excludeMeetingId}`);
  const [prev] = await db.select({ date: meetings.date }).from(meetings).where(and(...prevConds)).orderBy(desc(meetings.date)).limit(1);
  const open = await db
    .select()
    .from(issues)
    .where(and(eq(issues.projectId, projectId), inArray(issues.status, OPEN_ISSUE_STATUSES), inArray(issues.kind, AGENDA_KINDS), sql`${issues.createdAt}::date <= ${date}::date`))
    .orderBy(asc(issues.createdAt));
  const since = prev?.date ?? null;
  const items = open.map((i) => {
    const created = i.createdAt.slice(0, 10);
    const isNew = !since || created > since;
    return { text: `#${i.no} ${i.title}`, issueId: i.id, source: isNew ? 'new' : 'carried', kind: i.kind };
  });
  // New items first, then carried over; critical safety items at the very top.
  const rank = (x: (typeof items)[number], sev: string) => (sev === 'critical' ? 0 : x.source === 'new' ? 1 : 2);
  const sev = new Map(open.map((i) => [i.id, i.severity]));
  items.sort((a, b) => rank(a, sev.get(a.issueId)!) - rank(b, sev.get(b.issueId)!));
  return { previousMeetingDate: since, items };
}
