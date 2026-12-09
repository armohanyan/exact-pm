/* Exact PM — demo seed. All names below are fictional demo data, except the two pilot organizations. */
'use strict';

const SEED_VERSION = 7;

E.PHASES = [
  ['investment', 'Investment Idea', 'Ներդրումային գաղափար', true],
  ['land', 'Land Assessment', 'Հողամասի ուսումնասիրություն', true],
  ['feasibility', 'Feasibility Study', 'Իրագործելիության գնահատում', true],
  ['design', 'Design', 'Նախագծում'],
  ['permits', 'Permits', 'Թույլտվություններ'],
  ['planning', 'Planning & Budgeting', 'Պլանավորում և բյուջետավորում'],
  ['procurement', 'Procurement', 'Գնումներ'],
  ['construction', 'Construction', 'Շինարարություն'],
  ['qc', 'Quality Control', 'Որակի վերահսկում'],
  ['handover', 'Commissioning & Handover', 'Շահագործման հանձնում'],
  ['warranty', 'Warranty', 'Երաշխիքային սպասարկում'],
];
E.PHASE_STATUS = { na: 'Կիրառելի չէ', pending: 'Չսկսված', active: 'Ընթացքում', done: 'Ավարտված' };
E.HOLIDAYS = ['01-01', '01-02', '01-06', '01-28', '03-08', '04-24', '05-01', '05-09', '05-28', '07-05', '09-21', '12-31'];

function buildSeed() {
  const D = {
    version: SEED_VERSION,
    dataDate: '2026-12-09',
    currentUserId: 'u_pm',
    currentProjectId: 'p1',
    orgs: [],
    users: [],
    projects: [],
    wbs: [],
    boq: [],
    costCodes: [],
    activities: [],
    deps: [],
    schedBaselines: [],
    costBaselines: [],
    progress: [],
    costTx: [],
    materials: [],
    warehouses: [],
    reqs: [],
    prs: [],
    pos: [],
    moves: [],
    tasks: [],
    meetings: [],
    docs: [],
    notifications: [],
    audit: [],
  };
  S = D;
  const ts = (iso, h = 10, m = 0) => new Date(`${iso}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();
  const audit = (at, userId, projectId, entity, action, summary) =>
    D.audit.push({ id: U.uid('au'), at, userId, projectId, entity, entityId: null, action, summary });
  const holidays = ['2026', '2027', '2028'].flatMap((y) => E.HOLIDAYS.map((d) => `${y}-${d}`));

  /* ---------- organizations & users ---------- */
  D.orgs.push(
    { id: 'o_exact', name: 'Exact Management', short: 'Exact', color: '#2563eb' },
    { id: 'o_norma', name: 'Norma Construction', short: 'Norma', color: '#d97706' },
    { id: 'o_client', name: 'Պատվիրատու ՍՊԸ (դեմո)', short: 'Պատվիրատու', color: '#059669' },
    { id: 'o_arch', name: 'Ճարտարապետական բյուրո (դեմո)', short: 'Ճարտ. բյուրո', color: '#7c3aed' },
  );
  const user = (id, name, orgId, title, orgRole = 'member') => D.users.push({ id, name, orgId, title, orgRole });
  user('u_admin', 'Աննա Մելքոնյան', 'o_exact', 'Կազմակերպության կառավարիչ', 'org_admin');
  user('u_exec', 'Արամ Պետրոսյան', 'o_exact', 'Գործադիր տնօրեն', 'exec');
  user('u_pm', 'Լիլիթ Հովհաննիսյան', 'o_exact', 'Նախագծի ղեկավար');
  user('u_coord', 'Կարեն Սարգսյան', 'o_exact', 'Նախագծի համակարգող');
  user('u_rep', 'Մարիամ Ասատրյան', 'o_exact', 'Կառավարման և հաշվետվությունների պատասխանատու');
  user('u_norma_admin', 'Ռուբեն Խաչատրյան', 'o_norma', 'Կազմակերպության կառավարիչ', 'org_admin');
  user('u_ce', 'Գևորգ Ավետիսյան', 'o_norma', 'Գլխավոր ինժեներ');
  user('u_se', 'Տիգրան Մանուկյան', 'o_norma', 'Տեղամասի ինժեներ');
  user('u_proc', 'Սամվել Հակոբյան', 'o_norma', 'Գնումների պատասխանատու');
  user('u_wh', 'Վարդան Ղազարյան', 'o_norma', 'Պահեստապետ');
  user('u_fin', 'Նարինե Գրիգորյան', 'o_norma', 'Ֆինանսիստ');
  user('u_client', 'Էդգար Մարտիրոսյան', 'o_client', 'Պատվիրատուի ներկայացուցիչ');
  user('u_ext', 'Անի Սիմոնյան', 'o_arch', 'Ճարտարապետ (արտաքին)');

  const phases = (map) => E.PHASES.map(([key]) => ({ key, status: map[key] || 'pending', ownerId: null, note: '' }));

  /* ---------- projects ---------- */
  const p1 = {
    id: 'p1',
    code: 'EXN-01',
    name: 'Արևիկ Ռեզիդենս — Բլոկ Բ',
    type: 'Բազմաբնակարան շենք',
    address: 'ք. Երևան, Աճառյան փ. 25 (դեմո հասցե)',
    description: '12 հարկանի մոնոլիտ բնակելի շենք, 96 բնակարան, ստորգետնյա ավտոկայանատեղի։ Փորձարկման (pilot) նախագիծ Exact Management + Norma Construction։',
    start: '2026-03-02',
    finish: '2027-10-29',
    currency: 'AMD',
    status: 'Ընթացիկ',
    ownerOrgId: 'o_exact',
    weighting: 'cost',
    archived: false,
    calendar: { name: '6-օրյա շաբաթ (Երկ–Շբթ)', workdays: [1, 2, 3, 4, 5, 6], holidays },
    members: [
      { userId: 'u_pm', role: 'pm' },
      { userId: 'u_coord', role: 'coord' },
      { userId: 'u_rep', role: 'coord' },
      { userId: 'u_ce', role: 'chief_eng' },
      { userId: 'u_se', role: 'site_eng' },
      { userId: 'u_proc', role: 'proc' },
      { userId: 'u_wh', role: 'wh' },
      { userId: 'u_fin', role: 'fin' },
      { userId: 'u_client', role: 'client' },
      { userId: 'u_ext', role: 'ext' },
    ],
    phases: phases({
      investment: 'done', land: 'done', feasibility: 'done', design: 'done', permits: 'done', planning: 'done',
      procurement: 'active', construction: 'active', qc: 'active',
    }),
    pmId: 'u_pm',
  };
  p1.phases.find((x) => x.key === 'construction').ownerId = 'u_ce';
  p1.phases.find((x) => x.key === 'procurement').ownerId = 'u_proc';
  p1.phases.find((x) => x.key === 'planning').ownerId = 'u_pm';
  p1.phases.find((x) => x.key === 'qc').ownerId = 'u_ce';
  p1.phases.find((x) => x.key === 'design').ownerId = 'u_ext';
  p1.phases.find((x) => x.key === 'permits').ownerId = 'u_coord';
  const p2 = {
    id: 'p2', code: 'EX-07', name: 'Արաբկիր Բիզնես Կենտրոն', type: 'Բազմաֆունկցիոնալ շենք',
    address: 'ք. Երևան, Արաբկիր (դեմո հասցե)', description: 'Գրասենյակային և առևտրային կենտրոն, իրագործելիության փուլ։ Միայն Exact-ի ներքին նախագիծ։',
    start: '2027-04-05', finish: '2029-06-29', currency: 'AMD', status: 'Իրագործելիության գնահատում', ownerOrgId: 'o_exact', weighting: 'cost', archived: false,
    calendar: { name: '6-օրյա շաբաթ', workdays: [1, 2, 3, 4, 5, 6], holidays },
    members: [{ userId: 'u_pm', role: 'pm' }, { userId: 'u_coord', role: 'coord' }],
    phases: phases({ investment: 'done', land: 'done', feasibility: 'active' }), pmId: 'u_pm',
  };
  const p3 = {
    id: 'p3', code: 'NRM-14', name: 'Նորմա — Աբովյանի արտադրական մասնաշենք', type: 'Արդյունաբերական նախագիծ',
    address: 'ք. Աբովյան (դեմո հասցե)', description: 'Norma Construction-ի ներքին նախագիծ։ Exact-ի օգտատերերը այն չեն տեսնում։',
    start: '2026-09-07', finish: '2027-08-31', currency: 'AMD', status: 'Ընթացիկ', ownerOrgId: 'o_norma', weighting: 'cost', archived: false,
    calendar: { name: '5-օրյա շաբաթ', workdays: [1, 2, 3, 4, 5], holidays },
    members: [{ userId: 'u_ce', role: 'pm' }, { userId: 'u_se', role: 'site_eng' }, { userId: 'u_fin', role: 'fin' }, { userId: 'u_wh', role: 'wh' }],
    phases: phases({ design: 'done', permits: 'done', planning: 'done', construction: 'active' }), pmId: 'u_ce',
  };
  const p4 = {
    id: 'p4', code: 'EX-03', name: 'Դիլիջան — Տաունհաուսներ (արխիվ)', type: 'Տաունհաուսներ',
    address: 'ք. Դիլիջան (դեմո հասցե)', description: 'Ավարտված և արխիվացված նախագիծ — պատմական տվյալները ընթեռնելի են։',
    start: '2024-04-01', finish: '2025-10-31', currency: 'AMD', status: 'Ավարտված', ownerOrgId: 'o_exact', weighting: 'cost', archived: true,
    calendar: { name: '6-օրյա շաբաթ', workdays: [1, 2, 3, 4, 5, 6], holidays },
    members: [{ userId: 'u_pm', role: 'pm' }],
    phases: phases({ design: 'done', permits: 'done', planning: 'done', procurement: 'done', construction: 'done', qc: 'done', handover: 'done', warranty: 'active' }), pmId: 'u_pm',
  };
  D.projects.push(p1, p2, p3, p4);

  /* ---------- cost codes ---------- */
  const ccDef = [
    ['CC-01', 'Հողային և նախապատրաստական'], ['CC-02', 'Բետոնային աշխատանքներ'], ['CC-03', 'Արմատուրային աշխատանքներ'],
    ['CC-04', 'Շարվածքային աշխատանքներ'], ['CC-05', 'Մեկուսացում և տանիք'], ['CC-06', 'Ճակատ'], ['CC-07', 'Էլեկտրական'],
    ['CC-08', 'Սանտեխնիկա'], ['CC-09', 'ՋՕՕ և վերելակներ'], ['CC-10', 'Հարդարում'], ['CC-11', 'Բարեկարգում'],
    ['CC-12', 'Տեղամասի ընդհանուր ծախսեր'],
  ];
  for (const pid of ['p1', 'p2', 'p3']) {
    for (const [code, name] of ccDef) D.costCodes.push({ id: `${pid}_${code}`, projectId: pid, code, name });
    D.costCodes.push({ id: `${pid}_CC-99`, projectId: pid, code: 'CC-99', name: 'Կառավարման վճար (ներքին)', internal: true });
  }
  const cc = (code, pid = 'p1') => `${pid}_${code}`;

  /* ---------- WBS ---------- */
  const wbsDef = [
    ['w1', 'Նախապատրաստական և ստորգետնյա մաս', [
      ['w11', 'Տեղամասի նախապատրաստում'],
      ['w12', 'Հողային աշխատանքներ'],
      ['w13', 'Հիմքեր', [['w131', 'Հիմքային սալ'], ['w132', 'Նկուղի պատեր և ծածկ']]],
    ]],
    ['w2', 'Կրող կմախք', [
      ['w21', 'Մոնոլիտ կարկաս', [
        ['w211', 'Հարկեր 1–4', [
          ['w2111', 'Ուղղաձիգ տարրեր', [['w21111', 'Սյուներ'], ['w21112', 'Միջուկ և վերելակի հորան']]],
          ['w2112', 'Հորիզոնական ծածկեր'],
        ]],
        ['w212', 'Հարկեր 5–8'],
        ['w213', 'Հարկեր 9–12'],
      ]],
      ['w22', 'Տանիք'],
    ]],
    ['w3', 'Պատեր և ճակատ', [['w31', 'Արտաքին պատեր'], ['w32', 'Ճակատային համակարգ']]],
    ['w4', 'Ինժեներական համակարգեր', [['w41', 'Էլեկտրամոնտաժ'], ['w42', 'Ջրամատակարարում և կոյուղի'], ['w43', 'Ջեռուցում և օդափոխություն'], ['w44', 'Վերելակներ']]],
    ['w5', 'Հարդարում և բարեկարգում', [['w51', 'Ներքին հարդարում'], ['w52', 'Բարեկարգում']]],
    ['w6', 'Փորձարկում և հանձնում'],
    ['w7', 'Տեղամասի կառավարում'],
  ];
  const addWbs = (pid, defs, parentId = null) =>
    defs.forEach(([k, name, ch], i) => {
      const id = `${pid}_${k}`;
      D.wbs.push({ id, projectId: pid, parentId, code: '', name, order: i });
      if (ch) addWbs(pid, ch, id);
    });
  addWbs('p1', wbsDef);
  addWbs('p2', [
    ['w1', 'Նախագծային աշխատանքներ', [['w11', 'Էսքիզային նախագիծ'], ['w12', 'Աշխատանքային նախագիծ']]],
    ['w2', 'Ստորգետնյա մաս'], ['w3', 'Վերգետնյա մաս'], ['w4', 'Ինժեներական ցանցեր'],
  ]);
  addWbs('p3', [['w1', 'Հիմքեր'], ['w2', 'Մետաղական կոնստրուկցիաներ'], ['w3', 'Տանիք և պատեր'], ['w4', 'Ինժեներական համակարգեր']]);
  E.renumberWbs('p1');
  E.renumberWbs('p2');
  E.renumberWbs('p3');
  const W = (k, pid = 'p1') => `${pid}_${k}`;

  /* ---------- materials ---------- */
  const mats = [
    ['m_b25', 'MAT-001', 'Բետոն B25', 'մ³', 36000, 'Բետոն-Սերվիս ՍՊԸ (դեմո)', 10],
    ['m_b30', 'MAT-002', 'Բետոն B30', 'մ³', 39500, 'Բետոն-Սերվիս ՍՊԸ (դեմո)', 10],
    ['m_reb', 'MAT-003', 'Արմատուրա A500C', 'տ', 395000, 'Մետաղ Թրեյդ ՍՊԸ (դեմո)', 1],
    ['m_blk', 'MAT-004', 'Գազաբետոնե բլոկ D500', 'մ³', 28000, 'Բլոկ Պրո ՍՊԸ (դեմո)', 5],
    ['m_cem', 'MAT-005', 'Ցեմենտ M400', 'տ', 52000, 'Շինմատ ՍՊԸ (դեմո)', 1],
    ['m_cab', 'MAT-006', 'Մալուխ ВВГ 3×2.5', 'մ', 480, 'Էլեկտրոտեխ ՍՊԸ (դեմո)', 500],
    ['m_wpm', 'MAT-007', 'Հիդրոմեկուսիչ թաղանթ', 'մ²', 3200, 'Շինմատ ՍՊԸ (դեմո)', 50],
  ];
  for (const [id, code, name, unit, price, supplier, lot] of mats) D.materials.push({ id, code, name, unit, price, supplier, lot });
  D.warehouses.push({ id: 'wh1', projectId: 'p1', name: 'Տեղամասի պահեստ — Բլոկ Բ' }, { id: 'wh3', projectId: 'p3', name: 'Աբովյան — պահեստ' });

  /* ---------- BOQ (pilot) ---------- */
  const boqDef = [
    ['w11', 'Տեղամասի մաքրում, ցանկապատում, ժամանակավոր ճանապարհներ', 'մ²', 3200, 1800, 'CC-01'],
    ['w12', 'Փորվածք մեքենայով, II կարգի գրունտ', 'մ³', 14500, 3200, 'CC-01'],
    ['w12', 'Գրունտի բեռնում և տեղափոխում մինչև 15 կմ', 'մ³', 12000, 2400, 'CC-01'],
    ['w131', 'Մոնոլիտ բետոն B25 — հիմքային սալ', 'մ³', 1450, 52000, 'CC-02', [['m_b25', 1]]],
    ['w131', 'Արմատուրա A500C — հիմքային սալ', 'տ', 160, 520000, 'CC-03', [['m_reb', 1]]],
    ['w132', 'Մոնոլիտ բետոն B25 — նկուղի պատեր և ծածկ', 'մ³', 620, 56000, 'CC-02', [['m_b25', 1]]],
    ['w132', 'Արմատուրա A500C — նկուղի պատեր', 'տ', 70, 520000, 'CC-03', [['m_reb', 1]]],
    ['w132', 'Ստորգետնյա մասի հիդրոմեկուսացում', 'մ²', 2100, 7500, 'CC-05', [['m_wpm', 1.12]]],
    ['w21111', 'Մոնոլիտ բետոն B30 — սյուներ, հարկ 1–4', 'մ³', 210, 60000, 'CC-02', [['m_b30', 1]]],
    ['w21111', 'Արմատուրա A500C — սյուներ, հարկ 1–4', 'տ', 42, 540000, 'CC-03', [['m_reb', 1]]],
    ['w21112', 'Մոնոլիտ բետոն B30 — միջուկ և հորան, հարկ 1–4', 'մ³', 260, 60000, 'CC-02', [['m_b30', 1]]],
    ['w21112', 'Արմատուրա A500C — միջուկ, հարկ 1–4', 'տ', 38, 540000, 'CC-03', [['m_reb', 1]]],
    ['w2112', 'Մոնոլիտ բետոն B30 — ծածկեր, հարկ 1–4', 'մ³', 980, 54000, 'CC-02', [['m_b30', 1]]],
    ['w2112', 'Արմատուրա A500C — ծածկեր, հարկ 1–4', 'տ', 105, 520000, 'CC-03', [['m_reb', 1]]],
    ['w212', 'Մոնոլիտ բետոն B30 — կարկաս, հարկ 5–8', 'մ³', 1420, 55000, 'CC-02', [['m_b30', 1]]],
    ['w212', 'Արմատուրա A500C — կարկաս, հարկ 5–8', 'տ', 175, 520000, 'CC-03', [['m_reb', 1]]],
    ['w213', 'Մոնոլիտ բետոն B30 — կարկաս, հարկ 9–12', 'մ³', 1380, 55000, 'CC-02', [['m_b30', 1]]],
    ['w213', 'Արմատուրա A500C — կարկաս, հարկ 9–12', 'տ', 168, 520000, 'CC-03', [['m_reb', 1]]],
    ['w22', 'Տանիքի ջերմա- և հիդրոմեկուսացում', 'մ²', 820, 14500, 'CC-05', [['m_wpm', 1.15]]],
    ['w31', 'Արտաքին պատերի շարվածք գազաբետոնե բլոկով', 'մ³', 2350, 41000, 'CC-04', [['m_blk', 1], ['m_cem', 0.06]]],
    ['w32', 'Օդափոխվող ճակատային համակարգ', 'մ²', 6400, 34000, 'CC-06'],
    ['w41', 'Էլեկտրամոնտաժ — բնակարանային կոմպլեկտ', 'կոմպլ.', 96, 1350000, 'CC-07', [['m_cab', 420]]],
    ['w42', 'Ջրամատակարարում և կոյուղի — բնակարանային կոմպլեկտ', 'կոմպլ.', 96, 980000, 'CC-08'],
    ['w43', 'Ջեռուցում և օդափոխություն', 'մ²', 9200, 18000, 'CC-09'],
    ['w44', 'Մարդատար վերելակ, 13 կանգառ', 'հատ', 2, 38000000, 'CC-09'],
    ['w51', 'Ներքին պատերի սվաղ', 'մ²', 26000, 4800, 'CC-10'],
    ['w51', 'Հատակի ցեմենտային լցակ', 'մ²', 8600, 6200, 'CC-10'],
    ['w52', 'Տարածքի բարեկարգում և կանաչապատում', 'մ²', 2400, 22000, 'CC-11'],
    ['w6', 'Համակարգերի փորձարկում և շահագործման հանձնում', 'կոմպլ.', 1, 18000000, 'CC-12'],
    ['w7', 'Տեղամասի կառավարում և ընդհանուր ծախսեր', 'ամիս', 19, 6800000, 'CC-12'],
  ];
  const wbsCount = {};
  boqDef.forEach(([wk, desc, unit, qty, price, ccode, norms], i) => {
    const wbsId = W(wk);
    const w = D.wbs.find((x) => x.id === wbsId);
    wbsCount[wbsId] = (wbsCount[wbsId] || 0) + 1;
    D.boq.push({
      id: `b${i + 1}`,
      projectId: 'p1',
      wbsId,
      code: `${w.code}-${String(wbsCount[wbsId]).padStart(2, '0')}`,
      desc,
      unit,
      qty,
      price,
      costCodeId: cc(ccode),
      norms: (norms || []).map(([materialId, rate]) => ({ materialId, rate })),
      approved: { qty, price, at: ts('2026-02-24'), by: 'u_pm' },
      history: [{ at: ts('2026-02-20'), by: 'u_coord', text: 'Ներմուծվել է Excel-ից (BOQ_ArevikB_v4.xlsx)' }, { at: ts('2026-02-24'), by: 'u_pm', text: 'Հաստատված' }],
    });
  });
  audit(ts('2026-02-20'), 'u_coord', 'p1', 'BOQ', 'IMPORT', `Excel ներմուծում՝ ${boqDef.length} BOQ տող, 0 սխալ`);
  audit(ts('2026-02-24'), 'u_pm', 'p1', 'BOQ', 'APPROVE', `Հաստատվեց ${boqDef.length} BOQ տող`);

  /* ---------- activities & dependencies ---------- */
  // key, name, wbs, duration (working days), predecessors, actual duration multiplier, extra start slip, owner
  const actDef = [
    ['A01', 'Տեղամասի նախապատրաստում', 'w11', 12, [], 1.0, 0, 'u_se'],
    ['A02', 'Փորվածք և հողային աշխատանքներ', 'w12', 24, ['A01'], 1.15, 0, 'u_se'],
    ['A03', 'Հիմքային սալի բետոնացում', 'w131', 30, ['A02'], 1.1, 0, 'u_ce'],
    ['A04', 'Նկուղի պատեր, ծածկ, հիդրոմեկուսացում', 'w132', 30, ['A03'], 1.0, 0, 'u_ce'],
    ['A05', 'Սյուներ, հարկ 1–4', 'w21111', 36, ['A04'], 1.2, 0, 'u_se'],
    ['A06', 'Միջուկ և վերելակի հորան, հարկ 1–4', 'w21112', 36, ['A04'], 1.0, 2, 'u_se'],
    ['A07', 'Ծածկեր, հարկ 1–4', 'w2112', 40, ['A05', 'A06'], 1.1, 0, 'u_se'],
    ['A08', 'Մոնոլիտ կարկաս, հարկ 5–8', 'w212', 70, ['A07'], 1.15, 0, 'u_ce'],
    ['A09', 'Մոնոլիտ կարկաս, հարկ 9–12', 'w213', 70, ['A08'], 1.0, 0, 'u_ce'],
    ['A10', 'Տանիքի աշխատանքներ', 'w22', 25, ['A09'], 1.0, 0, 'u_se'],
    ['A11', 'Արտաքին պատերի շարվածք', 'w31', 110, ['A07'], 1.0, 12, 'u_se'],
    ['A12', 'Ճակատային համակարգի մոնտաժ', 'w32', 90, ['A10'], 1.0, 0, 'u_ce'],
    ['A13', 'Էլեկտրամոնտաժային աշխատանքներ', 'w41', 100, ['A08'], 1.0, 0, 'u_ce'],
    ['A14', 'Ջրամատակարարում և կոյուղի', 'w42', 90, ['A08'], 1.0, 0, 'u_ce'],
    ['A15', 'Ջեռուցում և օդափոխություն', 'w43', 80, ['A09'], 1.0, 0, 'u_ce'],
    ['A16', 'Վերելակների մոնտաժ', 'w44', 45, ['A10'], 1.0, 0, 'u_ce'],
    ['A17', 'Ներքին հարդարում', 'w51', 120, ['A11', 'A13', 'A14'], 1.0, 0, 'u_se'],
    ['A18', 'Բարեկարգում', 'w52', 40, ['A12'], 1.0, 0, 'u_se'],
    ['A19', 'Փորձարկում և շահագործման հանձնում', 'w6', 15, ['A15', 'A16', 'A17', 'A18'], 1.0, 0, 'u_pm'],
    ['A20', 'Տեղամասի կառավարում (LOE)', 'w7', 470, [], 1.0, 0, 'u_pm'],
  ];
  for (const [code, name, wk, dur, , , , owner] of actDef)
    D.activities.push({ id: `a_${code}`, projectId: 'p1', code, name, wbsId: W(wk), dur, ownerId: owner, actualStart: null, actualFinish: null, pct: 0 });
  for (const [code, , , , preds] of actDef)
    for (const pr of preds) D.deps.push({ id: U.uid('dp'), projectId: 'p1', from: `a_${pr}`, to: `a_${code}`, type: 'FS' });

  /* ---------- baselines ---------- */
  const plan = E.cpm('p1', 'plan');
  D.schedBaselines.push({
    id: 'sb1', projectId: 'p1', no: 1, at: ts('2026-02-27', 15), by: 'u_pm', reason: 'Սկզբնական ժամանակացույց (պայմանագրային)',
    items: Object.fromEntries(D.activities.filter((a) => a.projectId === 'p1').map((a) => [a.id, { start: plan.acts[a.id].start, finish: plan.acts[a.id].finish, dur: a.dur }])),
    finish: plan.finish,
  });
  audit(ts('2026-02-27', 15), 'u_pm', 'p1', 'Schedule Baseline', 'APPROVE', `Schedule Baseline #1 հաստատվեց, ավարտ՝ ${U.d(plan.finish)}`);
  const byBoq = {};
  const byCode = {};
  for (const b of D.boq.filter((x) => x.projectId === 'p1')) {
    byBoq[b.id] = { qty: b.qty, price: b.price, amount: b.qty * b.price };
    byCode[b.costCodeId] = (byCode[b.costCodeId] || 0) + b.qty * b.price;
  }
  const total = Object.values(byBoq).reduce((s, x) => s + x.amount, 0);
  D.costBaselines.push({ id: 'cb1', projectId: 'p1', no: 1, at: ts('2026-02-27', 16), by: 'u_exec', reason: 'Սկզբնական բյուջե (պայմանագրային)', total, byBoq, byCode });
  audit(ts('2026-02-27', 16), 'u_exec', 'p1', 'Cost Baseline', 'APPROVE', `Cost Baseline #1 հաստատվեց՝ ${U.money(total)}`);

  /* ---------- simulate execution up to the data date ---------- */
  const cal = E.calendar(p1);
  const startIdx = cal.idx(p1.start);
  const sim = {};
  for (const [code, , , dur, preds, mult, slip] of actDef) {
    let s = startIdx;
    for (const pr of preds) s = Math.max(s, sim[pr].f);
    s += slip;
    sim[code] = { s, f: s + dur * mult };
  }
  const frac = (code, t) => {
    const x = sim[code];
    return U.clamp((cal.doneBy(t) - x.s) / (x.f - x.s), 0, 1);
  };
  const lastApproved = '2026-11-30';
  const periods = U.monthEnds('2026-03-01', lastApproved);
  periods.push('2026-12-07');
  const dataDone = cal.doneBy(D.dataDate);
  for (const [code] of actDef) {
    const a = D.activities.find((x) => x.id === `a_${code}`);
    if (sim[code].s < dataDone) a.actualStart = cal.date(Math.floor(sim[code].s));
    if (frac(code, lastApproved) >= 1) a.actualFinish = cal.date(Math.ceil(sim[code].f) - 1);
  }

  const matById = Object.fromEntries(D.materials.map((m) => [m.id, m]));
  const matUnitCost = (b) => b.norms.reduce((s, n) => s + n.rate * matById[n.materialId].price, 0);
  const overrun = { 'CC-01': 1.09, 'CC-02': 1.05, 'CC-03': 1.03, 'CC-04': 1.08, 'CC-05': 1.02, 'CC-12': 1.0 };
  const category = { 'CC-01': 'Մեքենա-մեխանիզմներ', 'CC-02': 'Ենթակապալ', 'CC-03': 'Աշխատուժ', 'CC-04': 'Ենթակապալ', 'CC-05': 'Ենթակապալ', 'CC-12': 'Վերադիր ծախսեր' };

  // material requirements from BOQ norms
  let reqNo = 0;
  const reqOf = {};
  for (const b of D.boq.filter((x) => x.projectId === 'p1'))
    for (const n of b.norms) {
      const act = actDef.find((x) => W(x[2]) === b.wbsId);
      const r = {
        id: U.uid('mr'), projectId: 'p1', no: `MR-${String(++reqNo).padStart(4, '0')}`, wbsId: b.wbsId, boqId: b.id, materialId: n.materialId,
        qty: U.round(b.qty * n.rate * 1.03, 2), needBy: D.schedBaselines[0].items[`a_${act[0]}`].start, by: 'u_se', at: ts('2026-02-26'), status: 'open', source: 'BOQ',
      };
      D.reqs.push(r);
      reqOf[b.id + '|' + n.materialId] = r;
    }

  const issuesByPeriod = {};
  const laborByPeriod = {};
  let prevT = null;
  for (const t of periods) {
    const isPending = t > lastApproved;
    for (const b of D.boq.filter((x) => x.projectId === 'p1')) {
      const act = actDef.find((x) => W(x[2]) === b.wbsId);
      const f1 = frac(act[0], t);
      const f0 = prevT ? frac(act[0], prevT) : 0;
      let inc = U.round(b.qty * f1, 2) - U.round(b.qty * f0, 2);
      inc = U.round(inc, 2);
      if (inc <= 0.004) continue;
      D.progress.push({
        id: U.uid('pe'), projectId: 'p1', boqId: b.id, date: t, qty: inc, by: 'u_se', at: ts(t, 17),
        status: isPending ? 'submitted' : 'approved', reviewer: isPending ? null : 'u_ce', reviewedAt: isPending ? null : ts(U.addDays(t, 2), 11), note: '',
      });
      for (const n of b.norms) {
        const q = U.round(inc * n.rate * 1.03, 2);
        const key = t + '|' + n.materialId;
        (issuesByPeriod[key] ||= []).push({ b, n, q });
      }
      const ccode = D.costCodes.find((c) => c.id === b.costCodeId).code;
      const labor = inc * (b.price - matUnitCost(b)) * (overrun[ccode] || 1.04);
      const lk = t + '|' + ccode;
      laborByPeriod[lk] = (laborByPeriod[lk] || { amount: 0, wbs: {} });
      laborByPeriod[lk].amount += labor;
      laborByPeriod[lk].wbs[b.wbsId] = (laborByPeriod[lk].wbs[b.wbsId] || 0) + labor;
    }
    prevT = t;
  }

  // purchasing chain per period: PR -> PO (per supplier) -> receipt, then issues
  let prNo = 0, poNo = 0, mvNo = 0;
  periods.forEach((t, mi) => {
    const monthStart = t.slice(0, 8) + '01';
    const keys = Object.keys(issuesByPeriod).filter((k) => k.startsWith(t + '|'));
    if (!keys.length) return;
    const prDate = U.addDays(monthStart, -6);
    const pr = { id: U.uid('pr'), projectId: 'p1', no: `PR-${String(++prNo).padStart(4, '0')}`, date: prDate, by: 'u_se', at: ts(prDate, 12), status: 'ordered', approvedBy: 'u_ce', approvedAt: ts(U.addDays(prDate, 1), 10), lines: [], note: 'Ամսական պահանջարկ' };
    const recvQty = {};
    for (const k of keys) {
      const mid = k.split('|')[1];
      const tot = U.sum(issuesByPeriod[k], (x) => x.q);
      const lot = matById[mid].lot;
      recvQty[mid] = Math.ceil((tot * 1.12) / lot) * lot;
      for (const x of issuesByPeriod[k]) pr.lines.push({ materialId: mid, qty: U.round(x.q * 1.12, 2), reqId: reqOf[x.b.id + '|' + mid].id, wbsId: x.b.wbsId });
    }
    D.prs.push(pr);
    audit(pr.at, 'u_se', 'p1', 'Purchase Request', 'SUBMIT', `${pr.no} ներկայացվեց`);
    audit(pr.approvedAt, 'u_ce', 'p1', 'Purchase Request', 'APPROVE', `${pr.no} հաստատվեց`);
    const bySupplier = U.groupBy(Object.keys(recvQty), (mid) => matById[mid].supplier);
    for (const [supplier, mids] of Object.entries(bySupplier)) {
      const poDate = U.addDays(monthStart, -3);
      const po = {
        id: U.uid('po'), projectId: 'p1', no: `PO-${String(++poNo).padStart(4, '0')}`, prId: pr.id, supplier, date: poDate, by: 'u_proc', at: ts(poDate, 14), status: 'received',
        lines: mids.map((mid) => ({ materialId: mid, qty: recvQty[mid], price: Math.round(matById[mid].price * (1 + 0.006 * mi)) })),
      };
      D.pos.push(po);
      audit(po.at, 'u_proc', 'p1', 'Purchase Order', 'CREATE', `${po.no} · ${supplier}`);
      const recDate = U.addDays(monthStart, 2);
      for (const l of po.lines) {
        D.moves.push({ id: U.uid('mv'), projectId: 'p1', no: `GR-${String(++mvNo).padStart(4, '0')}`, type: 'in', warehouseId: 'wh1', materialId: l.materialId, qty: l.qty, unitCost: l.price, date: recDate, poId: po.id, status: 'approved', by: 'u_wh', at: ts(recDate, 9), approvedBy: 'u_wh', approvedAt: ts(recDate, 9) });
      }
    }
    const issueDate = t === '2026-12-07' ? '2026-12-05' : U.addDays(t, -3);
    for (const k of keys)
      for (const x of issuesByPeriod[k])
        D.moves.push({
          id: U.uid('mv'), projectId: 'p1', no: '', type: 'out', warehouseId: 'wh1', materialId: x.n.materialId, qty: x.q, unitCost: 0, date: issueDate,
          wbsId: x.b.wbsId, boqId: x.b.id, reqId: reqOf[x.b.id + '|' + x.n.materialId].id, status: 'approved', by: 'u_se', at: ts(issueDate, 15), approvedBy: 'u_wh', approvedAt: ts(issueDate, 16),
        });
  });
  // number issues chronologically and value them at moving average cost
  let giNo = 0;
  const st = {};
  D.moves
    .slice()
    .sort((a, b) => (a.date === b.date ? (a.type === 'in' ? -1 : 1) : a.date < b.date ? -1 : 1))
    .forEach((m) => {
      const s = (st[m.materialId] ||= { qty: 0, avg: 0 });
      if (m.type === 'in') {
        s.avg = (s.qty * s.avg + m.qty * m.unitCost) / (s.qty + m.qty);
        s.qty += m.qty;
      } else {
        m.no = `GI-${String(++giNo).padStart(4, '0')}`;
        m.unitCost = U.round(s.avg, 2);
        s.qty -= m.qty;
      }
    });
  // close fully issued requirements
  for (const r of D.reqs) {
    const issued = U.sum(D.moves.filter((m) => m.reqId === r.id && m.type === 'out'), (m) => m.qty);
    if (issued >= r.qty * 0.99) r.status = 'closed';
  }

  // labor / subcontract / machinery costs
  for (const [k, v] of Object.entries(laborByPeriod)) {
    const [t, ccode] = k.split('|');
    const mainWbs = Object.entries(v.wbs).sort((a, b) => b[1] - a[1])[0][0];
    D.costTx.push({
      id: U.uid('ct'), projectId: 'p1', date: t, costCodeId: cc(ccode), wbsId: mainWbs, category: category[ccode] || 'Ենթակապալ',
      desc: `${category[ccode] || 'Ենթակապալ'} — ${U.monthLabel(t)}`, amount: Math.round(v.amount / 1000) * 1000, currency: 'AMD', rate: 1,
      amountAMD: Math.round(v.amount / 1000) * 1000, internal: false, by: 'u_fin', at: ts(U.addDays(t, 3)),
    });
  }
  D.costTx.push({
    id: U.uid('ct'), projectId: 'p1', date: '2026-11-18', costCodeId: cc('CC-09'), wbsId: W('w44'), category: 'Կանխավճար', desc: 'Վերելակների մատակարարի կանխավճար (30%)',
    amount: 30000, currency: 'USD', rate: 386.5, amountAMD: Math.round(30000 * 386.5), internal: false, by: 'u_fin', at: ts('2026-11-18', 12),
  });
  for (const t of U.monthEnds('2026-03-01', lastApproved))
    D.costTx.push({
      id: U.uid('ct'), projectId: 'p1', date: t, costCodeId: cc('CC-99'), wbsId: W('w7'), category: 'Կառավարման վճար', desc: `Exact կառավարման վճար — ${U.monthLabel(t)}`,
      amount: 3500000, currency: 'AMD', rate: 1, amountAMD: 3500000, internal: true, by: 'u_rep', at: ts(U.addDays(t, 2)),
    });
  periods.slice(0, -1).forEach((t) => {
    const n = D.progress.filter((x) => x.date === t).length;
    audit(ts(U.addDays(t, 2), 11), 'u_ce', 'p1', 'Progress', 'APPROVE', `Հաստատվեց ${n} կատարողականի գրառում (${U.monthLabel(t)})`);
  });
  audit(ts('2026-12-07', 17), 'u_se', 'p1', 'Progress', 'SUBMIT', `Ներկայացվեց ${D.progress.filter((x) => x.status === 'submitted').length} կատարողականի գրառում հաստատման`);

  /* ---------- open items for the live demo ---------- */
  const reb913 = reqOf['b18|m_reb'];
  D.prs.push({
    id: 'pr_open', projectId: 'p1', no: `PR-${String(++prNo).padStart(4, '0')}`, date: '2026-12-08', by: 'u_proc', at: ts('2026-12-08', 11), status: 'submitted', approvedBy: null, approvedAt: null,
    note: 'Հրատապ — հարկ 9–12 կարկասի մեկնարկ', lines: [{ materialId: 'm_reb', qty: 60, reqId: reb913.id, wbsId: W('w213') }, { materialId: 'm_b30', qty: 320, reqId: reqOf['b17|m_b30'].id, wbsId: W('w213') }],
  });
  audit(ts('2026-12-08', 11), 'u_proc', 'p1', 'Purchase Request', 'SUBMIT', `PR-${String(prNo).padStart(4, '0')} ներկայացվեց (հրատապ)`);
  D.moves.push({
    id: 'mv_pending', projectId: 'p1', no: `GI-${String(++giNo).padStart(4, '0')}`, type: 'out', warehouseId: 'wh1', materialId: 'm_b30', qty: 18, unitCost: 0, date: '2026-12-09',
    wbsId: W('w212'), boqId: 'b15', reqId: reqOf['b15|m_b30'].id, status: 'pending', by: 'u_se', at: ts('2026-12-09', 9, 20), approvedBy: null, approvedAt: null,
  });

  // BOQ change after baseline (pending) + a draft line
  const fac = D.boq.find((b) => b.id === 'b21');
  fac.price = 36500;
  fac.history.push({ at: ts('2026-11-26', 14), by: 'u_coord', text: 'Միավոր գին՝ 34 000 → 36 500 (մատակարարի նոր առաջարկ)' });
  audit(ts('2026-11-26', 14), 'u_coord', 'p1', 'BOQ', 'EDIT', `${fac.code} միավոր գին 34 000 → 36 500 (չհաստատված)`);
  D.boq.push({
    id: 'b_new', projectId: 'p1', wbsId: W('w52'), code: `${D.wbs.find((x) => x.id === W('w52')).code}-02`, desc: 'Լրացուցիչ անձրևաջրերի հեռացման ցանց', unit: 'մ', qty: 420, price: 18500,
    costCodeId: cc('CC-11'), norms: [], approved: null, history: [{ at: ts('2026-12-03', 10), by: 'u_ce', text: 'Ստեղծվել է (նախնական)' }],
  });

  /* ---------- small data for the other projects ---------- */
  [['w11', 'Էսքիզային նախագծի մշակում', 'կոմպլ.', 1, 45000000, 'CC-12'], ['w12', 'Աշխատանքային նախագիծ', 'կոմպլ.', 1, 88000000, 'CC-12'], ['w2', 'Փորվածք և հիմքեր (նախնական)', 'մ³', 9000, 48000, 'CC-02']].forEach(
    ([wk, desc, unit, qty, price, c], i) =>
      D.boq.push({ id: `p2b${i}`, projectId: 'p2', wbsId: W(wk, 'p2'), code: `${D.wbs.find((x) => x.id === W(wk, 'p2')).code}-01`, desc, unit, qty, price, costCodeId: cc(c, 'p2'), norms: [], approved: null, history: [] }),
  );
  [['w1', 'Սյունային հիմքեր', 'մ³', 380, 50000, 'CC-02'], ['w2', 'Մետաղական կոնստրուկցիաներ', 'տ', 145, 980000, 'CC-03'], ['w3', 'Սենդվիչ պանելներ', 'մ²', 3600, 21000, 'CC-06']].forEach(
    ([wk, desc, unit, qty, price, c], i) =>
      D.boq.push({ id: `p3b${i}`, projectId: 'p3', wbsId: W(wk, 'p3'), code: `${D.wbs.find((x) => x.id === W(wk, 'p3')).code}-01`, desc, unit, qty, price, costCodeId: cc(c, 'p3'), norms: [], approved: { qty, price, at: ts('2026-09-01'), by: 'u_ce' }, history: [] }),
  );

  /* ---------- tasks & meetings ---------- */
  const task = (id, title, assigneeId, due, status, prio, links = {}, extra = {}) =>
    D.tasks.push({
      id, projectId: 'p1', title, desc: extra.desc || '', assigneeId, due, status, priority: prio, wbsId: links.wbs ? W(links.wbs) : null, activityId: links.act ? `a_${links.act}` : null,
      meetingId: extra.meetingId || null, createdBy: extra.by || 'u_pm', at: ts(extra.created || '2026-11-20'), comments: extra.comments || [], files: [],
      history: [{ at: ts(extra.created || '2026-11-20'), by: extra.by || 'u_pm', text: 'Ստեղծվել է' }],
    });
  D.meetings.push(
    { id: 'mt35', projectId: 'p1', date: '2026-11-25', title: 'Շաբաթական կոորդինացիոն ժողով #35', attendees: ['u_pm', 'u_coord', 'u_ce', 'u_se', 'u_proc'], notes: 'Քննարկվեցին նկուղի հիդրոմեկուսացման թերությունները և էլեկտրական նախագծի համաձայնեցումը։' },
    { id: 'mt36', projectId: 'p1', date: '2026-12-02', title: 'Շաբաթական կոորդինացիոն ժողով #36', attendees: ['u_pm', 'u_coord', 'u_rep', 'u_ce', 'u_se', 'u_proc', 'u_wh'], notes: '5–8 հարկերի կարկասը ուշանում է մոտ 3 շաբաթով։ Արմատուրայի պաշարը բավարար չէ 9–12 հարկերի մեկնարկի համար։' },
  );
  task('t1', 'Ներկայացնել 9–12 հարկերի կաղապարամածի նախագիծը', 'u_ce', '2026-12-12', 'in_progress', 'high', { wbs: 'w213', act: 'A09' });
  task('t2', 'Ճշտել ճակատային համակարգի մատակարարի վերջնական գինը', 'u_proc', '2026-12-05', 'open', 'high', { wbs: 'w32', act: 'A12' }, { meetingId: 'mt36', created: '2026-12-02' });
  task('t3', 'Բետոնի նմուշների լաբորատոր փորձարկում — հարկ 7', 'u_se', '2026-12-03', 'done', 'normal', { wbs: 'w212', act: 'A08' });
  task('t4', 'Աշխատանքային անվտանգության ամսական ստուգում', 'u_se', '2026-12-15', 'open', 'normal', {});
  task('t5', 'Արմատուրայի պակասորդ — հրատապ գնման հայտ (հարկ 9–12)', 'u_proc', '2026-12-08', 'blocked', 'high', { wbs: 'w213', act: 'A09' }, {
    meetingId: 'mt36', created: '2026-12-02', comments: [{ id: 'c1', by: 'u_proc', at: ts('2026-12-08', 11, 5), text: 'Հայտը ներկայացված է (PR), սպասում է գլխավոր ինժեների հաստատմանը։' }],
  });
  task('t6', 'Շաբաթական հաշվետվություն պատվիրատուին', 'u_rep', '2026-12-11', 'open', 'normal', {});
  task('t7', 'Էլեկտրական ցանցի աշխատանքային նախագծի համաձայնեցում', 'u_ce', '2026-11-28', 'in_progress', 'high', { wbs: 'w41', act: 'A13' }, { meetingId: 'mt35', created: '2026-11-25' });
  task('t8', 'Շինհրապարակի գիշերային լուսավորության բարելավում', 'u_wh', '2026-12-20', 'open', 'low', {});
  task('t9', 'Թարմացնել ժամանակացույցը 5–8 հարկերի ուշացման հաշվով', 'u_pm', '2026-12-10', 'in_progress', 'high', { wbs: 'w212', act: 'A08' }, { meetingId: 'mt36', created: '2026-12-02' });
  task('t10', 'Բլոկաշարվածքի ենթակապալառուի պայմանագիր', 'u_pm', '2026-10-30', 'done', 'normal', { wbs: 'w31', act: 'A11' });
  task('t11', 'Վերելակների մատակարարի տեխնիկական փաստաթղթեր', 'u_proc', '2027-01-15', 'open', 'normal', { wbs: 'w44', act: 'A16' });
  task('t12', 'Նկուղի հիդրոմեկուսացման թերությունների շտկում', 'u_se', '2026-12-01', 'blocked', 'high', { wbs: 'w132', act: 'A04' }, {
    meetingId: 'mt35', created: '2026-11-25', comments: [{ id: 'c2', by: 'u_se', at: ts('2026-11-30', 16), text: 'Սպասում ենք չոր եղանակի։ Նյութը պահեստում է։' }],
  });
  D.tasks.push(
    { id: 't20', projectId: 'p2', title: 'Իրագործելիության հաշվետվության վերջնական տարբերակ', desc: '', assigneeId: 'u_pm', due: '2026-12-18', status: 'in_progress', priority: 'high', wbsId: null, activityId: null, meetingId: null, createdBy: 'u_pm', at: ts('2026-11-10'), comments: [], files: [], history: [] },
    { id: 't30', projectId: 'p3', title: 'Մետաղական կոնստրուկցիաների մոնտաժի գրաֆիկ', desc: '', assigneeId: 'u_ce', due: '2026-12-14', status: 'open', priority: 'normal', wbsId: null, activityId: null, meetingId: null, createdBy: 'u_ce', at: ts('2026-11-28'), comments: [], files: [], history: [] },
  );

  /* ---------- documents ---------- */
  const doc = (id, title, type, opts) =>
    D.docs.push({
      id, projectId: 'p1', title, type, wbsId: opts.wbs ? W(opts.wbs) : null, activityId: opts.act ? `a_${opts.act}` : null, taskId: opts.task || null, confidential: !!opts.conf,
      versions: opts.versions.map(([v, fileName, size, by, date, note]) => ({ v, fileName, size, by, at: ts(date), note: note || '' })),
      status: opts.status, flow: opts.flow.map(([role, userId, decision, date, comment]) => ({ role, userId: userId || null, decision: decision || null, at: date ? ts(date, 15) : null, comment: comment || '' })),
    });
  doc('d1', 'Շինարարության թույլտվություն', 'Թույլտվություն', { versions: [[1, 'Shin_tuyltvutyun_ArevikB.pdf', 1840000, 'u_coord', '2026-02-10']], status: 'approved', flow: [['pm', 'u_pm', 'approved', '2026-02-11']] });
  doc('d2', 'Ճարտարապետական նախագիծ — Բլոկ Բ', 'Գծագիր', {
    versions: [[1, 'AR_BlockB_v1.pdf', 12400000, 'u_ext', '2025-12-15'], [2, 'AR_BlockB_v2.pdf', 12900000, 'u_ext', '2026-01-20', 'Ճշգրտված հատակագծեր'], [3, 'AR_BlockB_v3.pdf', 13100000, 'u_ext', '2026-02-05', 'Պատվիրատուի դիտողություններ']],
    status: 'approved', flow: [['chief_eng', 'u_ce', 'approved', '2026-02-07'], ['pm', 'u_pm', 'approved', '2026-02-08']],
  });
  doc('d3', 'Կոնստրուկտիվ գծագրեր — հարկեր 9–12', 'Գծագիր', {
    wbs: 'w213', act: 'A09', versions: [[1, 'KR_9-12_v1.pdf', 8800000, 'u_ext', '2026-11-12'], [2, 'KR_9-12_v2.pdf', 9100000, 'u_ext', '2026-12-04', 'Սյուների արմատավորման ճշգրտում']],
    status: 'pending', flow: [['chief_eng', 'u_ce', 'approved', '2026-12-06', 'Համաձայն եմ'], ['pm', null, null, null]],
  });
  doc('d4', 'Բետոնի ամրության լաբ. արձանագրություն — հարկ 7', 'Ակտ', { wbs: 'w212', task: 't3', versions: [[1, 'Lab_beton_h7.pdf', 640000, 'u_se', '2026-12-03']], status: 'approved', flow: [['chief_eng', 'u_ce', 'approved', '2026-12-04']] });
  doc('d5', 'Թաքնված աշխատանքների ակտ #18 — հարկ 8 ծածկ', 'Ակտ', { wbs: 'w212', act: 'A08', versions: [[1, 'Akt_18_h8.pdf', 420000, 'u_se', '2026-12-08']], status: 'pending', flow: [['chief_eng', null, null, null], ['pm', null, null, null]] });
  doc('d6', 'Կապալի պայմանագիր Exact – Norma', 'Պայմանագիր', { versions: [[1, 'Paymanagir_Exact_Norma.pdf', 2100000, 'u_pm', '2026-02-15']], status: 'approved', flow: [['pm', 'u_pm', 'approved', '2026-02-16']] });
  doc('d7', 'Exact — ներքին շահութաբերության վերլուծություն', 'Ֆինանսական', { conf: true, versions: [[1, 'Exact_internal_margin.xlsx', 96000, 'u_rep', '2026-11-30']], status: 'draft', flow: [] });
  doc('d8', 'Ճակատային համակարգի տեխնիկական առաջարկ', 'Առաջարկ', {
    wbs: 'w32', versions: [[1, 'Facade_offer_v1.pdf', 3300000, 'u_proc', '2026-11-20']], status: 'rejected', flow: [['pm', 'u_pm', 'rejected', '2026-11-24', 'Գինը գերազանցում է բյուջեն, պահանջել այլընտրանք']],
  });
  doc('d9', 'Լուսանկարներ — նոյեմբեր 2026', 'Լուսանկար', { versions: [[1, 'Photos_2026-11.zip', 48200000, 'u_se', '2026-11-30']], status: 'draft', flow: [] });

  /* ---------- notifications ---------- */
  const note = (userId, text, at, link) => D.notifications.push({ id: U.uid('nt'), userId, text, at, read: false, link });
  note('u_ce', 'Տիգրան Մանուկյանը ներկայացրեց կատարողական հաստատման (դեկտեմբեր)', ts('2026-12-07', 17), 'progress');
  note('u_ce', 'Սամվել Հակոբյանը ներկայացրեց հրատապ գնման հայտ', ts('2026-12-08', 11), 'procurement');
  note('u_ce', 'Թաքնված աշխատանքների ակտ #18 սպասում է Ձեր հաստատմանը', ts('2026-12-08', 12), 'docs');
  note('u_pm', 'Կոնստրուկտիվ գծագրեր 9–12 սպասում են Ձեր հաստատմանը', ts('2026-12-06', 15), 'docs');
  note('u_pm', 'BOQ տող 3.2-01-ի գինը փոխվել է և սպասում է հաստատման', ts('2026-11-26', 14), 'wbs');
  note('u_pm', '3 առաջադրանք ժամկետանց է', ts('2026-12-09', 8), 'tasks');
  note('u_wh', 'Ելքի հայտ GI — Բետոն B30, 18 մ³ սպասում է հաստատման', ts('2026-12-09', 9, 20), 'warehouse');

  D.audit.sort((a, b) => b.at - a.at);
  return D;
}
