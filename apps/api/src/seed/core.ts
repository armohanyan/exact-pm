/**
 * Core demo data: organizations, users, levels (portfolio › program › project), parties, members,
 * norm base (materials + unit rates), buildings, work packages, BOQ and schedule.
 * All people and companies except the two pilot organizations are fictional.
 */
import { hash } from '@node-rs/argon2';
import { addDays, DEFAULT_APPROVALS, unitCost, type Role } from '@exact/shared';
import { db } from '../db/client';
import {
  boqItems,
  buildings,
  materials,
  organizations,
  programs,
  projectMembers,
  projectParties,
  projects,
  scheduleDeps,
  scheduleSegments,
  unitRateMaterials,
  unitRates,
  users,
  warehouses,
  workPackages,
} from '../db/schema';
import { DEFAULT_SETTINGS } from '../lib/projectData';

export const DEMO_PASSWORD = 'Demo1234!';
export const STATUS_DATE = '2026-12-27';

export interface SeedCtx {
  orgs: Record<'exact' | 'norma' | 'tech' | 'arch' | 'reno' | 'varpet', string>;
  users: Record<string, string>; // key → id
  projects: Record<'arvB' | 'arvA' | 'ex07' | 'nrm14' | 'reno' | 'varpet', string>;
  parties: Record<'exact' | 'norma' | 'facade' | 'normaOwn', string>;
  /** ARV-B structure */
  packages: Record<string, string>; // WP code → id
  items: Record<string, string>; // BOQ code → id
  segments: Record<string, string>; // BOQ code (or code#n) → segment id
  materials: Record<string, string>; // material code → id
  warehouses: Record<string, string>;
}

export async function seedCore(): Promise<SeedCtx> {
  const pw = await hash(DEMO_PASSWORD);
  const ctx = { orgs: {}, users: {}, projects: {}, parties: {}, packages: {}, items: {}, segments: {}, materials: {}, warehouses: {} } as SeedCtx;

  /* ── Organizations ── */
  const org = async (key: keyof SeedCtx['orgs'], name: string, plan: number) => {
    const [o] = await db.insert(organizations).values({ name, plan }).returning();
    ctx.orgs[key] = o.id;
  };
  await org('exact', 'Exact Management', 3);
  await org('norma', 'Norma Construction', 3);
  await org('tech', 'ՏեխՀսկողություն ՍՊԸ (դեմո)', 1);
  await org('arch', 'Ճարտարապետական բյուրո «Գիծ» (դեմո)', 1);
  await org('reno', 'Տնակ Ռենո (դեմո, 1-ին փաթեթ)', 1);
  await org('varpet', 'Վարպետ Շին (դեմո, 2-րդ փաթեթ)', 2);

  /* ── Users ── */
  const user = async (key: string, orgKey: keyof SeedCtx['orgs'], email: string, name: string, title: string, isOrgAdmin = false, locale = 'hy') => {
    const [u] = await db.insert(users).values({ orgId: ctx.orgs[orgKey], email, name, title, isOrgAdmin, locale, passwordHash: pw }).returning();
    ctx.users[key] = u.id;
  };
  await user('anna', 'exact', 'anna@exact.am', 'Աննա Մելքոնյան', 'Կազմակերպության կառավարիչ', true);
  await user('lilit', 'exact', 'lilit@exact.am', 'Լիլիթ Հովհաննիսյան', 'Նախագծի ղեկավար');
  await user('karen', 'exact', 'karen@exact.am', 'Կարեն Սարգսյան', 'Նախագծի համակարգող');
  await user('aram', 'exact', 'aram@exact.am', 'Արամ Պետրոսյան', 'Գործադիր տնօրեն (պատվիրատու)');
  await user('mariam', 'exact', 'mariam@exact.am', 'Մարիամ Ասատրյան', 'Ֆինանսիստ', false, 'en');
  await user('ruben', 'norma', 'ruben@norma.am', 'Ռուբեն Խաչատրյան', 'Նախագծի ղեկավար (կապալառու)', true);
  await user('gevorg', 'norma', 'gevorg@norma.am', 'Գևորգ Ավետիսյան', 'Գլխավոր ինժեներ');
  await user('tigran', 'norma', 'tigran@norma.am', 'Տիգրան Մանուկյան', 'Տեղամասի ինժեներ');
  await user('samvel', 'norma', 'samvel@norma.am', 'Սամվել Հակոբյան', 'Գնումների պատասխանատու');
  await user('vardan', 'norma', 'vardan@norma.am', 'Վարդան Ղազարյան', 'Պահեստապետ');
  await user('narine', 'norma', 'narine@norma.am', 'Նարինե Գրիգորյան', 'Ֆինանսիստ', false, 'ru');
  await user('hayk', 'norma', 'hayk@norma.am', 'Հայկ Բաղդասարյան', 'Անվտանգության պատասխանատու');
  await user('edgar', 'tech', 'edgar@techcontrol.am', 'Էդգար Մարտիրոսյան', 'Տեխնիկական հսկող', true);
  await user('ani', 'arch', 'ani@gic.am', 'Անի Սիմոնյան', 'Գլխավոր ճարտարապետ', true);
  await user('davit', 'reno', 'davit@renovate.am', 'Դավիթ Մկրտչյան', 'Տնօրեն', true);
  await user('levon', 'varpet', 'levon@varpet.am', 'Լևոն Գասպարյան', 'Տնօրեն', true);

  /* ── Program & projects (Մ-1 … Մ-5) ── */
  const [prog] = await db.insert(programs).values({ orgId: ctx.orgs.exact, code: 'ARV', name: 'Արևիկ Ռեզիդենս համալիր', description: 'Երկու բնակելի շենք և ստորգետնյա ավտոկայանատեղի' }).returning();
  const proj = async (key: keyof SeedCtx['projects'], v: Omit<typeof projects.$inferInsert, 'settings'> & { settings?: Partial<typeof DEFAULT_SETTINGS> }) => {
    const [p] = await db.insert(projects).values({ ...v, settings: { ...DEFAULT_SETTINGS, ...v.settings } }).returning();
    ctx.projects[key] = p.id;
    return p;
  };
  const markups = { materialFactor: 1.02, overheadPct: 8, profitPct: 6, contingencyPct: 3, vatPct: 20, retentionPct: 5, advanceRecoveryPct: 20, paymentDelayDays: 30 };
  await proj('arvB', {
    orgId: ctx.orgs.exact, programId: prog.id, code: 'ARV-B', name: 'Արևիկ Ռեզիդենս — Բլոկ Բ', kind: 'development',
    buildingType: '12-storey monolithic reinforced-concrete residential building with underground parking', address: 'ք. Երևան, Աճառյան փ. 25 (դեմո)', region: 'Yerevan, Armenia (seismic zone 3)',
    description: '12 հարկանի մոնոլիտ բնակելի շենք, 96 բնակարան։', currency: 'AMD', plannedStart: '2026-03-02', plannedFinish: '2027-10-29', statusDate: STATUS_DATE, status: 'active', settings: markups,
  });
  await proj('arvA', {
    orgId: ctx.orgs.exact, programId: prog.id, code: 'ARV-A', name: 'Արևիկ Ռեզիդենս — Բլոկ Ա', kind: 'development',
    buildingType: '9-storey residential building', address: 'ք. Երևան, Աճառյան փ. 23 (դեմո)', region: 'Yerevan, Armenia', currency: 'AMD',
    plannedStart: '2026-06-01', plannedFinish: '2027-12-24', statusDate: STATUS_DATE, status: 'active', settings: markups,
  });
  await proj('ex07', {
    orgId: ctx.orgs.exact, code: 'EX-07', name: 'Արաբկիր բիզնես կենտրոն', kind: 'development', buildingType: 'Office & retail centre', region: 'Yerevan, Armenia',
    currency: 'USD', plannedStart: '2027-04-05', plannedFinish: '2029-06-29', statusDate: STATUS_DATE, status: 'planning', settings: markups,
  });
  await proj('nrm14', {
    orgId: ctx.orgs.norma, code: 'NRM-14', name: 'Աբովյանի արտադրական մասնաշենք', kind: 'construction', buildingType: 'Steel-frame industrial building', region: 'Abovyan, Armenia',
    currency: 'AMD', plannedStart: '2026-09-07', plannedFinish: '2027-08-31', statusDate: STATUS_DATE, status: 'active', settings: { ...markups, workdays: [1, 2, 3, 4, 5] },
  });
  await proj('reno', {
    orgId: ctx.orgs.reno, code: 'R-01', name: 'Բնակարանի վերանորոգում, Կոմիտաս 12', kind: 'construction', buildingType: 'Apartment renovation 96 m²', region: 'Yerevan',
    currency: 'AMD', plannedStart: '2027-01-11', plannedFinish: '2027-03-31', status: 'planning', settings: { vatPct: 0 },
  });
  await proj('varpet', {
    orgId: ctx.orgs.varpet, code: 'V-03', name: 'Առանձնատան կառուցում, Ձորաղբյուր', kind: 'construction', buildingType: 'Two-storey private house', region: 'Kotayk, Armenia',
    currency: 'AMD', plannedStart: '2026-07-01', plannedFinish: '2027-05-28', statusDate: STATUS_DATE, status: 'active', settings: { vatPct: 0 },
  });

  /* ── Parties (Կղ-*) ── */
  const party = async (projectKey: keyof SeedCtx['projects'], orgKey: keyof SeedCtx['orgs'] | null, name: string, side: string) => {
    const [p] = await db
      .insert(projectParties)
      .values({ projectId: ctx.projects[projectKey], orgId: orgKey ? ctx.orgs[orgKey] : null, name, side, inviteStatus: orgKey ? 'accepted' : 'none' })
      .returning();
    return p.id;
  };
  ctx.parties.exact = await party('arvB', 'exact', 'Exact Management', 'developer');
  ctx.parties.norma = await party('arvB', 'norma', 'Norma Construction (գլխավոր կապալառու)', 'contractor');
  ctx.parties.facade = await party('arvB', null, 'Ֆասադ Պրո ՍՊԸ (չի օգտվում հարթակից)', 'contractor'); // Կղ-11
  const techParty = await party('arvB', 'tech', 'ՏեխՀսկողություն ՍՊԸ', 'external');
  const archParty = await party('arvB', 'arch', 'Ճարտ. բյուրո «Գիծ»', 'external');
  const arvAExact = await party('arvA', 'exact', 'Exact Management', 'developer');
  await party('arvA', 'norma', 'Norma Construction', 'contractor');
  const ex07Exact = await party('ex07', 'exact', 'Exact Management', 'developer');
  ctx.parties.normaOwn = await party('nrm14', 'norma', 'Norma Construction', 'contractor');
  const renoParty = await party('reno', 'reno', 'Տնակ Ռենո', 'contractor');
  const varpetParty = await party('varpet', 'varpet', 'Վարպետ Շին', 'contractor');

  const member = async (projectKey: keyof SeedCtx['projects'], userKey: string, partyId: string, side: string, roles: Role[], extra: { approvals?: string[]; canSeePrices?: boolean } = {}) => {
    await db.insert(projectMembers).values({
      projectId: ctx.projects[projectKey],
      userId: ctx.users[userKey],
      partyId,
      side,
      roles,
      approvals: extra.approvals ?? [...new Set(roles.flatMap((r) => DEFAULT_APPROVALS[r] ?? []))],
      canSeePrices: extra.canSeePrices ?? null,
    });
  };
  // ARV-B — developer side
  await member('arvB', 'lilit', ctx.parties.exact, 'developer', ['pm']);
  await member('arvB', 'karen', ctx.parties.exact, 'developer', ['coordinator']);
  await member('arvB', 'aram', ctx.parties.exact, 'developer', ['client', 'director']);
  await member('arvB', 'mariam', ctx.parties.exact, 'developer', ['finance']);
  // ARV-B — contractor side (Norma)
  await member('arvB', 'ruben', ctx.parties.norma, 'contractor', ['pm']);
  await member('arvB', 'gevorg', ctx.parties.norma, 'contractor', ['chief_engineer']);
  await member('arvB', 'tigran', ctx.parties.norma, 'contractor', ['site_engineer']);
  await member('arvB', 'samvel', ctx.parties.norma, 'contractor', ['procurement']);
  await member('arvB', 'vardan', ctx.parties.norma, 'contractor', ['warehouse']);
  await member('arvB', 'narine', ctx.parties.norma, 'contractor', ['finance']);
  await member('arvB', 'hayk', ctx.parties.norma, 'contractor', ['safety_officer']);
  // ARV-B — external
  await member('arvB', 'edgar', techParty, 'external', ['tech_supervisor']);
  await member('arvB', 'ani', archParty, 'external', ['designer']);
  // Other projects
  await member('arvA', 'lilit', arvAExact, 'developer', ['pm']);
  await member('arvA', 'aram', arvAExact, 'developer', ['client', 'director']);
  await member('ex07', 'lilit', ex07Exact, 'developer', ['pm']);
  await member('nrm14', 'gevorg', ctx.parties.normaOwn, 'contractor', ['pm']);
  await member('nrm14', 'tigran', ctx.parties.normaOwn, 'contractor', ['site_engineer']);
  await member('nrm14', 'narine', ctx.parties.normaOwn, 'contractor', ['finance']);
  await member('reno', 'davit', renoParty, 'contractor', ['pm']);
  await member('varpet', 'levon', varpetParty, 'contractor', ['pm']);

  /* ── Norm base: materials (Ֆ-10) & unit rates (Ֆ-1, Ֆ-7) — organization-wide (Մ-7) ── */
  const matDefs: [string, string, string, number][] = [
    ['M-CON25', 'Բետոն B25', 'm3', 38000], ['M-CON30', 'Բետոն B30', 'm3', 41000], ['M-RB500', 'Ամրան A500C', 't', 420000],
    ['M-FORM', 'Կաղապարի վարձակալություն', 'm2', 2400], ['M-BLK', 'Բետոնե բլոկ 390×190×190', 'pcs', 450], ['M-MORT', 'Շաղախ M100', 'm3', 30000],
    ['M-MEMB', 'Ջրամեկուսիչ թաղանթ', 'm2', 3500], ['M-PLAS', 'Սվաղի չոր խառնուրդ', 'kg', 120], ['M-TILE', 'Կերամիկական սալիկ', 'm2', 8000],
    ['M-PAINT', 'Ջրադիսպերսիոն ներկ', 'l', 2500], ['M-FPAN', 'Ճակատային կոմպոզիտ վահանակ', 'm2', 18000], ['M-WIN', 'Մետաղապլաստե պատուհան', 'm2', 65000],
    ['M-CABLE', 'Մալուխ ВВГ 3×2.5', 'm', 600], ['M-PIPE', 'Պոլիպրոպիլենային խողովակ', 'm', 1800], ['M-INS', 'Բազալտե մեկուսիչ 100մմ', 'm2', 4000],
    ['M-GRAV', 'Խիճ', 'm3', 9000], ['M-SAND', 'Ավազ', 'm3', 8000],
  ];
  for (const [code, name, unit, price] of matDefs) {
    for (const orgKey of ['exact', 'norma', 'varpet', 'reno'] as const) {
      const [m] = await db.insert(materials).values({ orgId: ctx.orgs[orgKey], code, name, unit, price }).returning();
      if (orgKey === 'norma') ctx.materials[code] = m.id; // the contractor buys the materials in ARV-B
      if (orgKey === 'exact') ctx.materials[`exact:${code}`] = m.id;
      if (orgKey === 'varpet') ctx.materials[`varpet:${code}`] = m.id;
      if (orgKey === 'reno') ctx.materials[`reno:${code}`] = m.id;
    }
  }
  const matPrice = new Map(matDefs.map(([c, , , p]) => [c, p]));
  type RateDef = [code: string, name: string, unit: string, labor: number, machine: number, mats: [string, number][], contract: number, lh: number | null, mh: number | null];
  const rateDefs: RateDef[] = [
    ['R-01', 'Հողի մշակում էքսկավատորով', 'm3', 300, 1500, [], 2800, 0.1, 0.05],
    ['R-02', 'Հետլիցք շերտերով տոփանմամբ', 'm3', 400, 800, [['M-GRAV', 0.15]], 3600, 0.15, 0.08],
    ['R-03', 'Հիմքային սալի բետոնացում', 'm3', 9000, 3000, [['M-CON30', 1.02]], 66000, 2.5, 0.3],
    ['R-04', 'Ամրանավորում', 't', 90000, 10000, [['M-RB500', 1.03]], 610000, 30, 2],
    ['R-05', 'Կաղապարի տեղադրում և ապամոնտաժ', 'm2', 3500, 500, [['M-FORM', 1]], 8500, 0.8, 0.05],
    ['R-06', 'Պատերի և սյուների բետոնացում', 'm3', 11000, 3500, [['M-CON25', 1.02]], 66000, 3, 0.4],
    ['R-07', 'Ծածկի սալի բետոնացում', 'm3', 10000, 3500, [['M-CON25', 1.02]], 64000, 2.8, 0.4],
    ['R-08', 'Բլոկե շարվածք', 'm2', 3000, 200, [['M-BLK', 12.5], ['M-MORT', 0.02]], 13500, 1.1, null],
    ['R-09', 'Ներքին սվաղ', 'm2', 1800, 0, [['M-PLAS', 15]], 4900, 0.6, null],
    ['R-10', 'Հատակի հարթեցնող շերտ', 'm2', 1500, 100, [['M-SAND', 0.05], ['M-MORT', 0.04]], 5200, 0.4, 0.02],
    ['R-11', 'Սալիկապատում', 'm2', 3500, 0, [['M-TILE', 1.05]], 15000, 1.2, null],
    ['R-12', 'Ներկում երկու շերտով', 'm2', 900, 0, [['M-PAINT', 0.3]], 2600, 0.3, null],
    ['R-13', 'Տանիքի ջրամեկուսացում', 'm2', 1500, 0, [['M-MEMB', 2.2]], 11500, 0.5, null],
    ['R-14', 'Ճակատային վահանակների տեղադրում', 'm2', 6000, 1000, [['M-FPAN', 1.05]], 32000, 1.5, 0.2],
    ['R-15', 'Պատուհանների տեղադրում', 'm2', 8000, 0, [['M-WIN', 1]], 82000, 2, null],
    ['R-16', 'Էլեկտրամոնտաժ, բնակարան', 'pt', 120000, 0, [['M-CABLE', 450]], 520000, 60, null],
    ['R-17', 'Ջրամատակարարում և կոյուղի, բնակարան', 'pt', 90000, 0, [['M-PIPE', 60]], 340000, 45, null],
    ['R-18', 'Ջերմամեկուսացում', 'm2', 1200, 0, [['M-INS', 1.05]], 7000, 0.3, null],
    ['R-19', 'Տեղամասի ընդհանուր ծախսեր', 'month', 1500000, 300000, [], 2200000, null, null],
  ];
  const rateIds: Record<string, string> = {};
  const rateCost: Record<string, ReturnType<typeof unitCost>> = {};
  const rateContract: Record<string, number> = {};
  for (const [code, name, unit, labor, machine, mats, contract, lh, mh] of rateDefs) {
    for (const orgKey of ['norma', 'exact'] as const) {
      const [r] = await db
        .insert(unitRates)
        .values({ orgId: ctx.orgs[orgKey], code, name, unit, laborCost: labor, machineCost: machine, contractPrice: contract, laborHours: lh, machineHours: mh, incomplete: lh == null && unit !== 'month', source: 'import: Նախահաշիվ_Բլոկ_Բ.xlsx' })
        .returning();
      for (const [mc, norm] of mats) await db.insert(unitRateMaterials).values({ rateId: r.id, materialId: ctx.materials[orgKey === 'norma' ? mc : `exact:${mc}`], norm });
      if (orgKey === 'norma') rateIds[code] = r.id;
    }
    rateCost[code] = unitCost({ laborCost: labor, machineCost: machine, materials: mats.map(([mc, norm]) => ({ materialId: mc, norm, price: matPrice.get(mc)! })) }, markups.materialFactor);
    rateContract[code] = contract;
  }

  /* ── ARV-B: building, packages, BOQ, schedule ── */
  const pid = ctx.projects.arvB;
  const [bB] = await db.insert(buildings).values({ projectId: pid, code: 'B', name: 'Բլոկ Բ', sortOrder: 0 }).returning();
  ctx.warehouses.main = (await db.insert(warehouses).values({ projectId: pid, name: 'Կենտրոնական պահեստ', location: 'Շինհրապարակ, հյուսիսային դարպաս' }).returning())[0].id;
  ctx.warehouses.site = (await db.insert(warehouses).values({ projectId: pid, name: 'Հարդարման պահեստ', location: 'Նկուղ, -1 հարկ' }).returning())[0].id;

  type Line = [code: string, rate: string | null, name: string, unit: string, qty: number, formula: string | null, floor: string | null, start: string, finish: string, note?: string];
  const pkgDefs: [code: string, name: string, party: 'norma' | 'facade', lines: Line[]][] = [
    ['WP-01', 'Նախապատրաստական և հողային աշխատանքներ', 'norma', [
      ['01.001', 'R-01', 'Փոսորակի մշակում', 'm3', 8500, '42.5×40×5', null, '2026-03-02', '2026-04-11', 'Կախված է եղանակից'],
      ['01.002', 'R-02', 'Հետլիցք հիմքի շուրջ', 'm3', 2100, null, null, '2026-06-01', '2026-06-27'],
    ]],
    ['WP-02', 'Հիմքեր և նկուղ', 'norma', [
      ['02.001', 'R-03', 'Հիմքային սալի բետոնացում', 'm3', 1450, '1318×1.1', '-1', '2026-04-13', '2026-05-23'],
      ['02.002', 'R-04', 'Հիմքային սալի ամրանավորում', 't', 145, null, '-1', '2026-04-13', '2026-05-16'],
      ['02.003', 'R-05', 'Հիմքային սալի կաղապար', 'm2', 900, null, '-1', '2026-04-13', '2026-05-09'],
    ]],
    ['WP-03', 'Մոնոլիտ կմախք, հարկեր 1–6', 'norma', [
      ['03.001', 'R-06', 'Պատերի և սյուների բետոնացում', 'm3', 1300, null, '1–6', '2026-06-01', '2026-11-21'],
      ['03.002', 'R-07', 'Ծածկի սալերի բետոնացում', 'm3', 1650, null, '1–6', '2026-06-15', '2026-11-28'],
      ['03.003', 'R-04', 'Ամրանավորում', 't', 260, null, '1–6', '2026-06-01', '2026-11-21'],
      ['03.004', 'R-05', 'Կաղապար', 'm2', 14000, null, '1–6', '2026-06-01', '2026-11-28'],
    ]],
    ['WP-04', 'Մոնոլիտ կմախք, հարկեր 7–12', 'norma', [
      ['04.001', 'R-06', 'Պատերի և սյուների բետոնացում', 'm3', 1250, null, '7–12', '2026-11-23', '2027-04-24', 'Ձմեռային բետոնացում — տաքացում'],
      ['04.002', 'R-07', 'Ծածկի սալերի բետոնացում', 'm3', 1600, null, '7–12', '2026-12-01', '2027-04-30'],
      ['04.003', 'R-04', 'Ամրանավորում', 't', 250, null, '7–12', '2026-11-23', '2027-04-24'],
      ['04.004', 'R-05', 'Կաղապար', 'm2', 13500, null, '7–12', '2026-11-23', '2027-04-30'],
    ]],
    ['WP-05', 'Տանիք', 'norma', [
      ['05.001', 'R-18', 'Տանիքի ջերմամեկուսացում', 'm2', 1100, null, 'Տանիք', '2027-05-03', '2027-05-29'],
      ['05.002', 'R-13', 'Տանիքի ջրամեկուսացում', 'm2', 1100, '1000×1.1', 'Տանիք', '2027-05-24', '2027-06-19', 'Կախված է եղանակից'],
    ]],
    ['WP-06', 'Պատեր և միջնապատեր', 'norma', [
      ['06.001', 'R-08', 'Արտաքին պատերի շարվածք', 'm2', 4300, null, '1–12', '2026-09-01', '2027-05-29'],
      ['06.002', 'R-08', 'Միջնապատերի շարվածք', 'm2', 5500, null, '1–12', '2026-10-01', '2027-06-30'],
    ]],
    ['WP-07', 'Ճակատ, դռներ և պատուհաններ', 'facade', [
      ['07.001', 'R-14', 'Ճակատային վահանակներ', 'm2', 6200, null, '1–12', '2027-04-01', '2027-09-25'],
      ['07.002', 'R-15', 'Պատուհաններ', 'm2', 1450, null, '1–12', '2027-03-01', '2027-07-31'],
    ]],
    ['WP-08', 'Ինժեներական համակարգեր', 'norma', [
      ['08.001', 'R-16', 'Էլեկտրամոնտաժ', 'pt', 96, '8×12', '1–12', '2027-02-01', '2027-08-28'],
      ['08.002', 'R-17', 'Ջրամատակարարում և կոյուղի', 'pt', 96, '8×12', '1–12', '2027-02-01', '2027-08-28'],
      ['08.003', null, 'Վերելակներ (մատակարարում և մոնտաժ)', 'pcs', 2, null, null, '2027-06-01', '2027-09-30'],
    ]],
    ['WP-09', 'Ներքին հարդարում', 'norma', [
      ['09.001', 'R-09', 'Ներքին սվաղ', 'm2', 21000, null, '1–12', '2027-04-01', '2027-08-28'],
      ['09.002', 'R-10', 'Հատակի հարթեցնող շերտ', 'm2', 9500, null, '1–12', '2027-05-03', '2027-09-11'],
      ['09.003', 'R-11', 'Սալիկապատում', 'm2', 4200, null, '1–12', '2027-07-01', '2027-10-09'],
      ['09.004', 'R-12', 'Ներկում', 'm2', 21000, null, '1–12', '2027-08-02', '2027-10-23'],
      ['09.005', null, 'Մուտքերի դեկորատիվ հարդարում', 'm2', 320, null, '1', '2027-09-01', '2027-10-23'], // no rate → unpriced (Ֆ-3)
    ]],
    ['WP-10', 'Տեղամասի կառավարում', 'norma', [
      ['10.001', 'R-19', 'Տեղամասի ընդհանուր ծախսեր', 'month', 20, null, null, '2026-03-02', '2027-10-29'],
    ]],
  ];
  let order = 0;
  for (const [i, [code, name, partyKey, lines]] of pkgDefs.entries()) {
    const [pk] = await db
      .insert(workPackages)
      .values({ projectId: pid, buildingId: bB.id, partyId: ctx.parties[partyKey], code, name, sortOrder: i })
      .returning();
    ctx.packages[code] = pk.id;
    for (const [lc, rate, lname, unit, qty, formula, floor, start, finish, note] of lines) {
      const c = rate ? rateCost[rate] : null;
      const [it] = await db
        .insert(boqItems)
        .values({
          projectId: pid, packageId: pk.id, code: lc, name: lname, unit, qty, qtyFormula: formula, floor, rateId: rate ? rateIds[rate] : null,
          contractUnitPrice: rate ? rateContract[rate] : null, costLabor: c?.labor ?? null, costMaterial: c?.material ?? null, costMachine: c?.machine ?? null,
          status: 'approved', approvedQty: qty, note: note ?? null, sortOrder: order++,
        })
        .returning();
      ctx.items[lc] = it.id;
      if (lc === '03.001') {
        // Ժ-5: one line split into parts by floors, each with its own dates and quantity
        const parts: [string, number, string, string][] = [['Հարկեր 1–3', 650, '2026-06-01', '2026-08-29'], ['Հարկեր 4–6', 650, '2026-08-31', '2026-11-21']];
        for (const [k, [label, q, s, f]] of parts.entries()) {
          const [sg] = await db.insert(scheduleSegments).values({ projectId: pid, boqItemId: it.id, label, qty: q, start: s, finish: f, actualStart: s, sortOrder: order * 10 + k }).returning();
          ctx.segments[`${lc}#${k + 1}`] = sg.id;
        }
        ctx.segments[lc] = ctx.segments[`${lc}#1`];
      } else {
        const done = finish < STATUS_DATE;
        const [sg] = await db
          .insert(scheduleSegments)
          .values({ projectId: pid, boqItemId: it.id, qty, start, finish, actualStart: start < STATUS_DATE ? start : null, actualFinish: done && !['03.002', '06.001'].includes(lc) ? addDays(finish, lc.startsWith('03') ? 9 : 0) : null, sortOrder: order * 10 })
          .returning();
        ctx.segments[lc] = sg.id;
      }
    }
  }
  // Ժ-3: a line added by a change request waits without dates
  const [unsched] = await db
    .insert(boqItems)
    .values({ projectId: pid, packageId: ctx.packages['WP-02'], code: '02.004', name: 'Նկուղի պատերի ջրամեկուսացում', unit: 'm2', qty: 780, rateId: rateIds['R-13'], contractUnitPrice: rateContract['R-13'], costLabor: rateCost['R-13'].labor, costMaterial: rateCost['R-13'].material, costMachine: rateCost['R-13'].machine, status: 'draft', sortOrder: 4 })
    .returning();
  ctx.items['02.004'] = unsched.id;
  ctx.segments['02.004'] = (await db.insert(scheduleSegments).values({ projectId: pid, boqItemId: unsched.id, qty: 780, sortOrder: 45 }).returning())[0].id;

  // Ժ-6: optional dependencies (finish-to-start) → critical path
  const deps: [string, string][] = [
    ['01.001', '02.003'], ['02.003', '02.002'], ['02.002', '02.001'], ['02.001', '01.002'], ['02.001', '03.003'],
    ['03.001#2', '04.003'], ['04.001', '05.001'], ['05.001', '05.002'], ['04.002', '07.002'], ['07.002', '07.001'],
    ['06.002', '09.001'], ['09.001', '09.003'], ['09.003', '09.004'],
  ];
  for (const [a, b] of deps) await db.insert(scheduleDeps).values({ projectId: pid, fromId: ctx.segments[a], toId: ctx.segments[b] });

  /* ── small projects for tiers 1 and 2 ── */
  for (const [key, orgKey, lines] of [
    ['reno', 'reno', [['Հին սալիկի ապամոնտաժ', 'm2', 42, 1800], ['Սվաղ', 'm2', 260, 4500], ['Սալիկապատում', 'm2', 42, 14000], ['Ներկում', 'm2', 310, 2400], ['Էլեկտրական լարեր', 'm', 180, 2200]]],
    ['varpet', 'varpet', [['Հիմքի բետոնացում', 'm3', 64, 62000], ['Պատերի շարվածք', 'm2', 420, 13500], ['Ծածկի սալ', 'm3', 48, 64000], ['Տանիք', 'm2', 160, 21000], ['Ճակատի սվաղ', 'm2', 380, 6500]]],
  ] as const) {
    const p = ctx.projects[key];
    const [b] = await db.insert(buildings).values({ projectId: p, code: 'B1', name: 'Շենք' }).returning();
    await db.insert(warehouses).values({ projectId: p, name: 'Պահեստ' });
    const [pk] = await db.insert(workPackages).values({ projectId: p, buildingId: b.id, code: 'WP-01', name: 'Հիմնական աշխատանքներ' }).returning();
    const start = key === 'reno' ? '2027-01-11' : '2026-07-01';
    for (const [n, [name, unit, qty, price]] of lines.entries()) {
      const s = addDays(start, n * (key === 'reno' ? 14 : 50));
      const [it] = await db.insert(boqItems).values({ projectId: p, packageId: pk.id, code: `01.00${n + 1}`, name, unit, qty, contractUnitPrice: price, costLabor: Math.round(price * 0.35), costMaterial: Math.round(price * 0.4), costMachine: Math.round(price * 0.05), status: 'approved', approvedQty: qty, sortOrder: n }).returning();
      await db.insert(scheduleSegments).values({ projectId: p, boqItemId: it.id, qty, start: s, finish: addDays(s, key === 'reno' ? 20 : 60), sortOrder: n });
    }
    void orgKey;
  }
  return ctx;
}
