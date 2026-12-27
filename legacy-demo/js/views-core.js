/* Exact PM — dashboard, portfolio, project setup */
'use strict';

/* ================= DASHBOARD ================= */
V.dashboard = {
  title: 'Dashboard',
  group: 'Կառավարում',
  icon: 'dash',
  mod: 'project',
  render(el, params) {
    const p = E.project();
    const asOfOpts = U.monthEnds(p.start, S.dataDate).filter((d) => d <= S.dataDate);
    const asOf = params.asof && asOfOpts.includes(params.asof) ? params.asof : S.dataDate;
    const ev = E.evm(p.id, asOf);
    const prog = asOf === S.dataDate ? E.overallProgress(p.id) : ev.actualPct;
    const sch = E.scheduleStatus(p.id);
    const rows = E.actsOf(p.id).map((a) => ({ a, s: sch.rows[a.id] }));
    const late = rows.filter((r) => r.s.late);
    const critLate = rows.filter((r) => r.s.criticalLate);
    const crit = rows.filter((r) => r.s.critical).sort((x, y) => x.s.es - y.s.es);
    const overdue = E.overdueTasks(p.id);
    const pend = E.pendingApprovals(p.id);
    const short = E.shortages(p.id).filter((x) => x.gap > 0);
    const finVar = sch.baselineFinish ? U.diffDays(sch.baselineFinish, sch.finish) : null;
    const money = UI.canMoney();
    const lastAppr = E.progressOf(p.id).filter((x) => x.status === 'approved').reduce((m, x) => (x.reviewedAt > m ? x.reviewedAt : m), 0);
    const series = E.evmSeries(p.id);
    const fmtV = (v) => (v == null ? '—' : U.mln(v));

    el.innerHTML = `
      <div class="page-actions">
        <div class="filters">
          <span class="muted small">Ժամանակահատված՝ մինչև</span>
          <select id="asof">${asOfOpts.map((d) => `<option value="${d}" ${d === asOf ? 'selected' : ''}>${d === S.dataDate ? 'Այսօր · ' + U.d(d) : U.monthLabel(d) + ' · ' + U.d(d)}</option>`).join('')}</select>
        </div>
        <span class="sp"></span>
        <span class="small muted">Տվյալները թարմացվել են՝ ${U.dt(Math.max(lastAppr, S.audit[0]?.at || 0))} · աղբյուր՝ հաստատված գործարքներ</span>
      </div>
      ${p.archived ? `<div class="info warn" style="margin-bottom:14px">🗄 Նախագիծը արխիվացված է․ տվյալները միայն ընթեռնելի են։</div>` : ''}
      <div class="grid g6">
        <div class="card kpi"><div class="lbl">Ընդհանուր առաջընթաց</div><div class="row" style="margin-top:4px;flex-wrap:nowrap">${U.ring(prog, 'var(--accent)')}<div class="small muted">Կշռում՝<br><b style="color:var(--ink)">${p.weighting === 'cost' ? 'ըստ արժեքի' : 'ըստ տևողության'}</b></div></div></div>
        ${UI.kpi('Plan % / Actual %', `${U.pct(ev.planPct, 1)} / ${U.pct(ev.actualPct, 1)}`, ev.planPct != null ? `Շեղում՝ <b class="${ev.actualPct - ev.planPct < 0 ? 'neg' : 'pos'}">${U.num((ev.actualPct - ev.planPct) * 100, 1)} պ.կ.</b>` : 'Baseline չկա')}
        ${UI.moneyKpi('Հաստատված բյուջե (BAC)', ev.BAC, E.costBaseline(p.id) ? `Cost Baseline #${E.costBaseline(p.id).no}` : 'Baseline չկա')}
        ${UI.moneyKpi('Փաստացի ծախսեր (AC)', ev.AC, money && ev.BAC ? `${U.pct(ev.AC / ev.BAC)} բյուջեից` : '')}
        ${UI.kpi('SPI · ժամանակացույց', U.ratio(ev.SPI), ev.SV != null && money ? `SV՝ ${U.mln(ev.SV)}` : 'EV / PV', { color: ev.SPI != null && ev.SPI < 0.95 ? 'var(--red)' : ev.SPI != null ? 'var(--green)' : '' })}
        ${money ? UI.kpi('CPI · արժեք', U.ratio(ev.CPI), ev.CV != null ? `CV՝ ${U.mln(ev.CV)}` : 'EV / AC', { color: ev.CPI != null && ev.CPI < 0.97 ? 'var(--red)' : ev.CPI != null ? 'var(--green)' : '' }) : UI.kpi('CPI · արժեք', '🔒 Սահմանափակ', 'Թաքցված է ըստ դերի', { locked: true })}
      </div>

      <div class="grid g3 mt">
        <div class="card span2"><div class="card-h"><h2>Plan vs Actual — S-կոր (PV / EV / AC)</h2><span class="sp"></span><span class="small muted">Baseline-ի և հաստատված կատարողականի հիման վրա</span></div>
          <div class="card-b">${
            money
              ? U.chartLine({
                  labels: series.labels,
                  series: [
                    { name: 'PV · Պլանային արժեք', color: '#94a3b8', values: series.pts.map((x) => x.PV), dash: true },
                    { name: 'EV · Կատարված արժեք', color: '#2563eb', values: series.pts.map((x) => x.EV) },
                    { name: 'AC · Փաստացի ծախս', color: '#e88a0c', values: series.pts.map((x) => x.AC) },
                  ],
                })
              : U.chartLine({
                  labels: series.labels,
                  unit: '%',
                  yFmt: (v) => U.num(v * 100, 0),
                  series: [
                    { name: 'Plan %', color: '#94a3b8', values: series.pts.map((x) => (x.PV != null && ev.BAC ? x.PV / ev.BAC : null)), dash: true },
                    { name: 'Actual %', color: '#2563eb', values: series.pts.map((x) => (x.EV != null && ev.BAC ? x.EV / ev.BAC : null)) },
                  ],
                })
          }</div></div>
        <div class="card"><div class="card-h"><h2>Ժամանակացույցի շեղումներ</h2></div><div class="card-b">
          <div class="list">
            <div class="li"><span class="sp">Baseline ավարտ</span><b>${U.d(sch.baselineFinish)}</b></div>
            <div class="li"><span class="sp">Կանխատեսվող ավարտ (CPM)</span><b>${U.d(sch.finish)}</b></div>
            <div class="li"><span class="sp">Ավարտի շեղում</span>${finVar == null ? '—' : finVar > 0 ? UI.chip(`+${finVar} օր ուշացում`, 'red') : UI.chip(`${finVar} օր`, 'green')}</div>
            <div class="li"><span class="sp">Ուշացող աշխատանքներ</span><b>${late.length}</b></div>
            <div class="li"><span class="sp">Որից կրիտիկական ուղու վրա</span><b class="${critLate.length ? 'neg' : ''}">${critLate.length}</b></div>
            <div class="li"><span class="sp">Ժամկետանց առաջադրանքներ</span><b class="${overdue.length ? 'neg' : ''}">${overdue.length}</b></div>
          </div>
          <button class="btn btn-sm mt" onclick="App.go('schedule')">Բացել Gantt →</button>
        </div></div>
      </div>

      <div class="grid g4 mt">
        <div class="card"><div class="card-h"><h2>Կրիտիկական աշխատանքներ</h2><span class="sp"></span>${UI.chip(crit.length, 'red')}</div><div class="card-b"><div class="list">
          ${crit.slice(0, 6).map(({ a, s }) => `<div class="li"><span class="code">${a.code}</span><span class="sp t">${U.esc(a.name)}</span>${s.late ? UI.chip(`+${s.varDays}օ`, 'red') : ''}</div>`).join('') || '<div class="empty">Չկան</div>'}
        </div></div></div>
        <div class="card"><div class="card-h"><h2>Ժամկետանց առաջադրանքներ</h2><span class="sp"></span>${UI.chip(overdue.length, overdue.length ? 'red' : 'green')}</div><div class="card-b"><div class="list">
          ${overdue.map((t) => `<div class="li">${UI.avatar(t.assigneeId, 22)}<span class="sp t">${U.esc(t.title)}</span><span class="small neg nowrap">${U.d(t.due)}</span></div>`).join('') || '<div class="empty">Ժամկետանց առաջադրանք չկա</div>'}
        </div></div></div>
        <div class="card"><div class="card-h"><h2>Սպասում են Ձեր հաստատմանը</h2><span class="sp"></span>${UI.chip(pend.length, pend.length ? 'amber' : 'green')}</div><div class="card-b"><div class="list">
          ${pend.map((x) => `<div class="li" style="cursor:pointer" onclick="App.go('${x.route}')">${UI.chip(x.kind, 'amber')}<span class="sp t">${U.esc(x.text)}</span>${x.by ? UI.avatar(x.by, 20) : ''}</div>`).join('') || '<div class="empty">Ձեզ մոտ սպասվող հաստատում չկա</div>'}
        </div></div></div>
        <div class="card"><div class="card-h"><h2>Նյութերի պակասորդ (30 օր)</h2><span class="sp"></span>${UI.chip(short.length, short.length ? 'red' : 'green')}</div><div class="card-b"><div class="list">
          ${short.slice(0, 6).map((x) => `<div class="li"><span class="sp t">${U.esc(x.material.name)}</span><span class="small muted nowrap">պահանջ ${U.num(x.need, 0)}</span><b class="neg nowrap">−${U.num(x.gap, 0)} ${x.material.unit}</b></div>`).join('') || '<div class="empty">Պակասորդ չկա</div>'}
        </div></div></div>
      </div>

      <div class="grid g2 mt">
        <div class="card"><div class="card-h"><h2>Earned Value (EVM) — ${U.d(asOf)}</h2></div><div class="card-b flush">
          ${UI.table(['Ցուցանիշ', { t: 'Արժեք', cls: 'num' }, 'Բանաձև'], [
            ['PV', 'Planned Value', money ? U.mln(ev.PV) : '🔒', 'Baseline · պլանային % × BAC'],
            ['EV', 'Earned Value', money ? U.mln(ev.EV) : '🔒', 'Հաստատված ծավալ × baseline գին'],
            ['AC', 'Actual Cost', money ? U.mln(ev.AC) : '🔒', 'Ծախսեր + պահեստի ելք'],
            ['SV', 'Schedule Variance', money ? U.mln(ev.SV) : '🔒', 'EV − PV'],
            ['CV', 'Cost Variance', money ? U.mln(ev.CV) : '🔒', 'EV − AC'],
            ['SPI', 'Schedule Perf. Index', U.ratio(ev.SPI), 'EV / PV'],
            ['CPI', 'Cost Perf. Index', money ? U.ratio(ev.CPI) : '🔒', 'EV / AC'],
            ['EAC', 'Estimate at Completion', money ? U.mln(ev.EAC) : '🔒', 'BAC / CPI'],
          ].map(([k, n, v, f]) => `<tr><td><b>${k}</b> <span class="muted small">${n}</span></td><td class="num"><b>${v}</b></td><td class="small muted">${f}</td></tr>`))}
          <div class="info" style="margin:12px">Երբ տվյալները բացակայում են կամ բաժանարարը զրո է, համակարգը ցույց է տալիս «Անհասանելի», ոչ թե սխալ թիվ։ Չհաստատված կատարողականը հաշվարկում չի մտնում։</div>
        </div></div>
        <div class="card"><div class="card-h"><h2>Կատարողականի միտումներ (ամսական)</h2></div><div class="card-b">
          ${(() => {
            const pts = series.pts.filter((x) => x.m <= S.dataDate);
            const items = pts.map((x, i) => {
              const prev = pts[i - 1];
              return { label: U.monthLabel(x.m), values: [Math.max(0, (x.PV || 0) - (prev?.PV || 0)), Math.max(0, (x.EV || 0) - (prev?.EV || 0))] };
            });
            return money
              ? U.chartBars({ items, series: [{ name: 'Պլանային (PV)', color: '#cbd5e1' }, { name: 'Կատարված (EV)', color: '#2563eb' }] })
              : U.chartBars({ items: items.map((x) => ({ ...x, values: x.values.map((v) => v / (ev.BAC || 1)) })), fmt: (v) => U.pct(v), series: [{ name: 'Plan % ամսական', color: '#cbd5e1' }, { name: 'Actual % ամսական', color: '#2563eb' }] });
          })()}
        </div></div>
      </div>`;
    U.$('#asof').addEventListener('change', (e) => App.go('dashboard?asof=' + e.target.value));
  },
};

/* ================= PORTFOLIO ================= */
V.portfolio = {
  title: 'Նախագծեր',
  group: 'Կառավարում',
  icon: 'folder',
  render(el) {
    const u = E.user();
    const vis = E.visibleProjects();
    const showArch = App.params.arch === '1';
    const list = vis.filter((p) => showArch || !p.archived);
    const canCreate = u.orgRole === 'org_admin' || u.orgRole === 'exec' || S.projects.some((p) => p.ownerOrgId === u.orgId && E.roleIn(p, u) === 'pm');
    el.innerHTML = `
      <div class="page-actions">
        <div class="info" style="flex:1">🛡 <span>Դուք տեսնում եք միայն <b>${U.esc(E.org(u.orgId).name)}</b>-ի նախագծերը և այն նախագծերը, որոնց բացահայտ հրավիրված եք։ Այլ կազմակերպությունների տվյալները մեկուսացված են (Tenant isolation)։</span></div>
        <button class="btn" onclick="App.go('portfolio${showArch ? '' : '?arch=1'}')">${showArch ? 'Թաքցնել արխիվը' : '🗄 Ցույց տալ արխիվը'}</button>
        ${canCreate ? '<button class="btn btn-primary" id="newProj">+ Նոր նախագիծ</button>' : ''}
      </div>
      <div class="grid g3">${list
        .map((p) => {
          const ev = E.evm(p.id);
          const prog = E.overallProgress(p.id);
          const ownerOrg = E.org(p.ownerOrgId);
          const shared = p.ownerOrgId !== u.orgId;
          const role = E.roleIn(p);
          const money = E.can('cost', 'v', p);
          const phase = p.phases.filter((x) => x.status === 'active').map((x) => E.PHASES.find((y) => y[0] === x.key)[2]).join(', ') || '—';
          return `<div class="card" style="cursor:pointer" data-open="${p.id}">
            <div class="card-h" style="align-items:flex-start">
              <div style="min-width:0"><div class="code">${U.esc(p.code)}</div><h2 style="margin-top:2px">${U.esc(p.name)}</h2><div class="small muted" style="margin-top:3px">${U.esc(p.type)} · ${U.esc(p.address)}</div></div>
              <span class="sp"></span>${p.archived ? UI.chip('Արխիվ', 'gray') : UI.chip(p.status, 'blue')}
            </div>
            <div class="card-b">
              <div class="row small" style="margin-bottom:10px">${UI.orgTag(p.ownerOrgId)} ${shared ? UI.chip('Հրավիրված · ' + E.ROLES[role].hy, 'violet') : UI.chip(E.ROLES[role]?.hy || '', 'gray')}</div>
              <div class="row small"><span>Առաջընթաց</span><span class="sp"></span><b>${U.pct(prog)}</b></div>
              ${U.bar(prog)}
              <div class="grid g3" style="gap:8px;margin-top:12px">
                <div><div class="small muted">SPI</div><b>${U.ratio(ev.SPI)}</b></div>
                <div><div class="small muted">CPI</div><b>${money ? U.ratio(ev.CPI) : '🔒'}</b></div>
                <div><div class="small muted">Բյուջե</div><b>${money ? U.mln(ev.BAC ?? U.sum(E.boqOf(p.id), E.boqAmount)) : '🔒'}</b></div>
              </div>
              <div class="small muted" style="margin-top:10px">Փուլ՝ ${U.esc(phase)} · PM՝ ${U.esc(E.uname(p.pmId))}</div>
            </div></div>`;
        })
        .join('')}</div>
      ${list.length ? '' : '<div class="empty card">Նախագծեր չկան</div>'}`;
    UI.on(el, '[data-open]', 'click', (c) => {
      App.setProject(c.dataset.open);
      App.go('dashboard');
    });
    U.$('#newProj')?.addEventListener('click', () => V.project.createDialog());
  },
};

/* ================= PROJECT SETUP ================= */
V.project = {
  title: 'Նախագծի կառուցվածք',
  group: 'Կառավարում',
  icon: 'info',
  mod: 'project',
  createDialog() {
    const u = E.user();
    U.modal({
      title: 'Նոր նախագիծ',
      wide: true,
      body: `<form class="form-grid">
        ${U.field('Կոդ', U.input('code', '', 'required placeholder="EX-08"'))}
        ${U.field('Անվանում', U.input('name', '', 'required'))}
        ${U.field('Տեսակ', U.select('type', ['Բազմաբնակարան շենք', 'Բազմաֆունկցիոնալ շենք', 'Առանձնատներ և տաունհաուսներ', 'Բնակելի թաղամաս', 'Հյուրանոց', 'Առևտրային օբյեկտ', 'Արդյունաբերական նախագիծ', 'Ենթակառուցվածքային նախագիծ']))}
        ${U.field('Հասցե', U.input('address'))}
        ${U.field('Սկիզբ', U.input('start', S.dataDate, 'type="date" required'))}
        ${U.field('Ավարտ', U.input('finish', U.addDays(S.dataDate, 540), 'type="date" required'))}
        ${U.field('Հաշվետու արժույթ', U.select('currency', [['AMD', 'AMD ֏'], ['USD', 'USD $'], ['EUR', 'EUR €']]))}
        ${U.field('Մեկնարկային փուլ', U.select('phase', E.PHASES.map(([k, en, hy]) => [k, `${hy} — ${en}`]), 'design'), 'Նախագիծը կարող է ստեղծվել ընթացիկ փուլից')}
        ${U.field('Project Manager', U.select('pm', S.users.filter((x) => x.orgId === u.orgId).map((x) => [x.id, x.name]), 'u_pm'))}
        ${U.field('Օրացույց', U.select('cal', [['6', '6-օրյա շաբաթ (Երկ–Շբթ)'], ['5', '5-օրյա շաբաթ (Երկ–Ուրբ)']]))}
        <div class="full">${U.field('Նկարագրություն', '<textarea name="description"></textarea>')}</div>
      </form>`,
      okText: 'Ստեղծել',
      onOk(v) {
        if (!v.code || !v.name) return 'Լրացրեք կոդը և անվանումը';
        if (S.projects.some((p) => p.code === v.code)) return 'Այս կոդով նախագիծ արդեն կա';
        if (v.finish <= v.start) return 'Ավարտը պետք է լինի սկզբից հետո';
        const id = U.uid('p');
        const idx = E.PHASES.findIndex((x) => x[0] === v.phase);
        const holidays = ['2026', '2027', '2028', '2029'].flatMap((y) => E.HOLIDAYS.map((d) => `${y}-${d}`));
        S.projects.push({
          id, code: v.code, name: v.name, type: v.type, address: v.address, description: v.description, start: v.start, finish: v.finish, currency: v.currency,
          status: 'Ընթացիկ', ownerOrgId: u.orgId, weighting: 'cost', archived: false, pmId: v.pm,
          calendar: v.cal === '5' ? { name: '5-օրյա շաբաթ', workdays: [1, 2, 3, 4, 5], holidays } : { name: '6-օրյա շաբաթ (Երկ–Շբթ)', workdays: [1, 2, 3, 4, 5, 6], holidays },
          members: [{ userId: v.pm, role: 'pm' }, ...(v.pm !== u.id && u.orgRole === 'member' ? [{ userId: u.id, role: 'pm' }] : [])],
          phases: E.PHASES.map(([k, , , optional], i) => ({ key: k, status: i < idx ? (optional ? 'na' : 'done') : i === idx ? 'active' : 'pending', ownerId: null, note: '' })),
        });
        for (const c of S.costCodes.filter((c) => c.projectId === 'p1')) S.costCodes.push({ ...c, id: `${id}_${c.code}`, projectId: id });
        S.warehouses.push({ id: U.uid('wh'), projectId: id, name: 'Տեղամասի պահեստ' });
        S.currentProjectId = id;
        E.audit('Project', id, 'CREATE', `Ստեղծվեց նախագիծ ${v.code} · ${v.name}`, id);
        E.notify([v.pm], `Դուք նշանակվել եք ${v.name} նախագծի ղեկավար`, 'project');
        UI.commit('Նախագիծը ստեղծվեց');
        App.go('project');
      },
    });
  },
  render(el) {
    const p = E.project();
    const canEdit = E.can('project', 'e');
    const canAccess = E.can('access', 'm');
    const docsBy = U.groupBy(E.docsOf(p.id), (d) => d.type);
    el.innerHTML = `
      <div class="grid g3">
        <div class="card span2"><div class="card-h"><h2>Նախագծի տվյալներ</h2><span class="sp"></span>
          ${UI.btn('Խմբագրել', 'project', 'e', 'id="editProj"', 'btn btn-sm')}
          ${p.archived ? UI.btn('Վերականգնել արխիվից', 'project', 'x', 'id="unarch"', 'btn btn-sm') : UI.btn('🗄 Արխիվացնել', 'project', 'e', 'id="arch"', 'btn btn-sm btn-red')}
        </div><div class="card-b">
          <div class="grid g2" style="gap:6px 20px">
            ${[
              ['Կոդ', `<span class="code">${U.esc(p.code)}</span>`], ['Անվանում', U.esc(p.name)], ['Տեսակ', U.esc(p.type)], ['Հասցե', U.esc(p.address)],
              ['Ժամկետներ', `${U.d(p.start)} — ${U.d(p.finish)}`], ['Հաշվետու արժույթ', p.currency], ['Կարգավիճակ', U.esc(p.status)], ['Project Manager', UI.userTag(p.pmId)],
              ['Սեփականատեր կազմակերպություն', UI.orgTag(p.ownerOrgId)], ['Աշխատանքային օրացույց', U.esc(p.calendar.name) + ` · ${p.calendar.holidays.length} տոն`],
              ['Առաջընթացի կշռման մեթոդ', `<select id="weighting" ${canEdit ? '' : 'disabled'}><option value="cost" ${p.weighting === 'cost' ? 'selected' : ''}>Ըստ արժեքի (BOQ baseline)</option><option value="duration" ${p.weighting === 'duration' ? 'selected' : ''}>Ըստ տևողության (Activity)</option></select>`],
            ].map(([k, v]) => `<div class="li" style="border:none;padding:5px 0"><span class="muted" style="width:190px;flex:none">${k}</span><span>${v}</span></div>`).join('')}
          </div>
          <p class="muted" style="margin:10px 0 0">${U.esc(p.description)}</p>
        </div></div>
        <div class="card"><div class="card-h"><h2>Մասնակից կազմակերպություններ</h2></div><div class="card-b"><div class="list">
          ${[...new Set([p.ownerOrgId, ...p.members.map((m) => E.userById(m.userId).orgId)])]
            .map((oid) => {
              const n = p.members.filter((m) => E.userById(m.userId).orgId === oid).length;
              return `<div class="li">${UI.orgTag(oid)}<span class="sp t">${U.esc(E.org(oid).name)}</span>${oid === p.ownerOrgId ? UI.chip('Սեփականատեր', 'blue') : UI.chip('Սահմանափակ մուտք', 'violet')}<span class="small muted">${n} օգտ.</span></div>`;
            })
            .join('')}
          </div>
          <div class="info mt">Հրավիրված կազմակերպությունները տեսնում են միայն այս նախագիծը՝ իրենց դերի սահմաններում։ Սեփականատիրոջ ներքին ֆինանսական տվյալները և գաղտնի փաստաթղթերը նրանց չեն ցուցադրվում։</div>
        </div></div>
      </div>

      <div class="card mt"><div class="card-h"><h2>Կյանքի ցիկլի փուլեր</h2><span class="sp"></span><span class="small muted">Յուրաքանչյուր փուլի կարգավիճակ, պատասխանատու և փաստաթղթեր</span></div><div class="card-b flush">
        ${UI.table(['#', 'Փուլ', 'Կարգավիճակ', 'Պատասխանատու', 'Նշում', ''], p.phases.map((ph, i) => {
          const def = E.PHASES.find((x) => x[0] === ph.key);
          return `<tr><td class="muted">${i + 1}</td><td><b>${U.esc(def[2])}</b><div class="small muted">${def[1]}${def[3] ? ' · ընտրովի' : ''}</div></td>
            <td>${UI.chip(E.PHASE_STATUS[ph.status], { done: 'green', active: 'blue', pending: 'gray', na: 'gray' }[ph.status])}</td>
            <td>${ph.ownerId ? UI.userTag(ph.ownerId) : '<span class="muted">—</span>'}</td><td class="small">${U.esc(ph.note)}</td>
            <td class="act">${canEdit ? `<button class="btn btn-sm" data-ph="${ph.key}">Խմբագրել</button>` : ''}</td></tr>`;
        }))}
      </div></div>

      <div class="card mt"><div class="card-h"><h2>Նախագծի թիմ և դերեր</h2><span class="sp"></span>${UI.btn('+ Հրավիրել օգտատեր', 'access', 'm', 'id="addMember"', 'btn btn-sm btn-primary')}</div><div class="card-b flush">
        ${UI.table(['Օգտատեր', 'Կազմակերպություն', 'Պաշտոն', 'Դեր նախագծում', ''], p.members.map((m) => {
          const u = E.userById(m.userId);
          return `<tr><td>${UI.userTag(u.id)}</td><td>${UI.orgTag(u.orgId)}</td><td class="small">${U.esc(u.title)}</td>
            <td>${canAccess ? `<select data-role="${u.id}">${Object.entries(E.ROLES).filter(([k]) => k !== 'org_admin').map(([k, r]) => `<option value="${k}" ${k === m.role ? 'selected' : ''}>${r.hy} · ${r.name}</option>`).join('')}</select>` : `${E.ROLES[m.role].hy} <span class="muted small">${E.ROLES[m.role].name}</span>`}</td>
            <td class="act">${canAccess && u.id !== p.pmId ? `<button class="btn btn-sm btn-red" data-rm="${u.id}">Հեռացնել</button>` : ''}</td></tr>`;
        }))}
      </div></div>`;

    U.$('#weighting')?.addEventListener('change', (e) => {
      p.weighting = e.target.value;
      E.audit('Project', p.id, 'EDIT', `Առաջընթացի կշռման մեթոդ → ${e.target.value === 'cost' ? 'ըստ արժեքի' : 'ըստ տևողության'}`);
      UI.commit('Կշռման մեթոդը փոխվեց');
    });
    U.$('#editProj')?.addEventListener('click', () =>
      U.modal({
        title: 'Խմբագրել նախագիծը',
        body: `<form class="form-grid">${U.field('Անվանում', U.input('name', p.name))}${U.field('Կարգավիճակ', U.input('status', p.status))}${U.field('Հասցե', U.input('address', p.address))}${U.field('Ավարտ (պլան)', U.input('finish', p.finish, 'type="date"'))}
          ${U.field('Project Manager', U.select('pm', UI.userOptions(p, (u) => u.orgId === p.ownerOrgId), p.pmId))}<div class="full">${U.field('Նկարագրություն', `<textarea name="description">${U.esc(p.description)}</textarea>`)}</div></form>`,
        onOk(v) {
          Object.assign(p, { name: v.name, status: v.status, address: v.address, finish: v.finish, description: v.description });
          if (v.pm !== p.pmId) {
            p.pmId = v.pm;
            const m = p.members.find((x) => x.userId === v.pm);
            if (m) m.role = 'pm';
            else p.members.push({ userId: v.pm, role: 'pm' });
            E.notify([v.pm], `Դուք նշանակվել եք ${p.name} նախագծի ղեկավար`, 'project');
          }
          E.audit('Project', p.id, 'EDIT', 'Նախագծի տվյալները թարմացվեցին');
          UI.commit('Պահպանված է');
        },
      }),
    );
    U.$('#arch')?.addEventListener('click', () =>
      U.confirm('Արխիվացնել նախագիծը', 'Նախագիծը կդառնա միայն ընթեռնելի․ ամբողջ պատմությունը պահպանվում է։', () => {
        p.archived = true;
        E.audit('Project', p.id, 'ARCHIVE', 'Նախագիծը արխիվացվեց');
        UI.commit('Նախագիծը արխիվացվեց');
      }),
    );
    U.$('#unarch')?.addEventListener('click', () => {
      p.archived = false;
      E.audit('Project', p.id, 'RESTORE', 'Նախագիծը վերականգնվեց արխիվից');
      UI.commit('Վերականգնված է');
    });
    UI.on(el, '[data-ph]', 'click', (b) => {
      const ph = p.phases.find((x) => x.key === b.dataset.ph);
      U.modal({
        title: 'Փուլ՝ ' + E.PHASES.find((x) => x[0] === ph.key)[2],
        body: `<form>${U.field('Կարգավիճակ', U.select('status', Object.entries(E.PHASE_STATUS), ph.status))}${U.field('Պատասխանատու', U.select('ownerId', [['', '—'], ...UI.userOptions(p)], ph.ownerId || ''))}${U.field('Նշում', U.input('note', ph.note))}</form>`,
        onOk(v) {
          Object.assign(ph, { status: v.status, ownerId: v.ownerId || null, note: v.note });
          E.audit('Phase', ph.key, 'EDIT', `Փուլ «${E.PHASES.find((x) => x[0] === ph.key)[2]}» → ${E.PHASE_STATUS[v.status]}`);
          UI.commit('Փուլը թարմացվեց');
        },
      });
    });
    UI.on(el, '[data-role]', 'change', (s) => {
      const m = p.members.find((x) => x.userId === s.dataset.role);
      const old = m.role;
      m.role = s.value;
      E.audit('Access', m.userId, 'EDIT', `${E.uname(m.userId)}՝ դեր ${E.ROLES[old].name} → ${E.ROLES[s.value].name}`);
      UI.commit('Դերը փոխվեց');
    });
    UI.on(el, '[data-rm]', 'click', (b) =>
      U.confirm('Հեռացնել նախագծից', `${E.uname(b.dataset.rm)}-ը այլևս մուտք չի ունենա այս նախագիծ։`, () => {
        p.members = p.members.filter((x) => x.userId !== b.dataset.rm);
        E.audit('Access', b.dataset.rm, 'REMOVE', `${E.uname(b.dataset.rm)} հեռացվեց նախագծից`);
        UI.commit('Օգտատերը հեռացվեց');
      }),
    );
    U.$('#addMember')?.addEventListener('click', () => {
      const ids = new Set(p.members.map((m) => m.userId));
      const cands = S.users.filter((u) => !ids.has(u.id));
      U.modal({
        title: 'Հրավիրել նախագծին',
        body: `<form>${U.field('Օգտատեր', U.select('uid', cands.map((u) => [u.id, `${u.name} — ${E.org(u.orgId).name}`])))}${U.field('Դեր', U.select('role', Object.entries(E.ROLES).filter(([k]) => k !== 'org_admin').map(([k, r]) => [k, `${r.hy} · ${r.name}`]), 'ext'))}
          <div class="info">Այլ կազմակերպության օգտատերը կտեսնի միայն այս նախագիծը՝ ընտրված դերի իրավունքներով։</div></form>`,
        okText: 'Հրավիրել',
        onOk(v) {
          if (!v.uid) return 'Ընտրեք օգտատեր';
          p.members.push({ userId: v.uid, role: v.role });
          E.audit('Access', v.uid, 'INVITE', `${E.uname(v.uid)} հրավիրվեց որպես ${E.ROLES[v.role].name}`);
          E.notify([v.uid], `Ձեզ հրավիրել են ${p.name} նախագծին (${E.ROLES[v.role].hy})`, 'dashboard');
          UI.commit('Հրավերն ուղարկված է');
        },
      });
    });
  },
};
