/* Exact PM — reports, audit trail, access & roles */
'use strict';

/* ================= REPORTS ================= */
const REPORTS = [
  ['weekly', 'Weekly Project Report', 'Շաբաթական հաշվետվություն', '📅', null],
  ['progress', 'Progress Report', 'Առաջընթացի հաշվետվություն', '📈', 'progress'],
  ['cost', 'Cost Report', 'Ծախսերի հաշվետվություն', '💰', 'cost'],
  ['schedule', 'Schedule Variance Report', 'Ժամանակացույցի շեղումներ', '🗓', 'schedule'],
  ['material', 'Material Consumption Report', 'Նյութերի ծախսագրում', '📦', 'warehouse'],
];

V.reports = {
  title: 'Հաշվետվություններ',
  group: 'Կառավարում',
  icon: 'report',
  mod: 'reports',
  render(el) {
    const p = E.project();
    const kind = App.params.r || 'weekly';
    const weeks = [];
    for (let w = U.weekStart(S.dataDate), i = 0; i < 12 && w >= U.weekStart(p.start); i++, w = U.addDays(w, -7)) weeks.push(w);
    const ws = App.params.w && weeks.includes(App.params.w) ? App.params.w : weeks[0];
    const def = REPORTS.find((r) => r[0] === kind);
    const allowed = !def[4] || E.can(def[4], 'v');
    el.innerHTML = `
      <div class="grid g6" style="grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:16px">${REPORTS.map(([k, en, hy, ic, mod]) => {
        const ok = !mod || E.can(mod, 'v');
        return `<div class="card kpi" style="cursor:pointer;${k === kind ? 'border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-soft)' : ''};${ok ? '' : 'opacity:.5'}" data-r="${k}"><div style="font-size:22px">${ic}</div><div style="font-weight:650;margin-top:4px">${hy}</div><div class="small muted">${en}${ok ? '' : ' · 🔒'}</div></div>`;
      }).join('')}</div>
      <div class="page-actions">
        ${kind === 'weekly' ? `<span class="small muted">Շաբաթ՝</span><select id="wk">${weeks.map((w) => `<option value="${w}" ${w === ws ? 'selected' : ''}>${U.d(w)} — ${U.d(U.addDays(w, 6))}</option>`).join('')}</select>` : ''}
        <span class="sp"></span>
        ${allowed ? `${UI.btn('🖨 PDF / Տպել', 'reports', 'v', 'id="pdf"', 'btn btn-primary')} ${UI.btn('⬇ Excel', 'reports', 'x', 'id="xls"')}` : ''}
      </div>
      <div id="rep">${allowed ? this.build(kind, p, ws) : `<div class="locked-page card" style="padding:30px"><div class="big">🔒</div><h2>Հասանելիություն չկա</h2><p class="muted">Ձեր դերը չունի «${E.MODULES[def[4]]}» տվյալները դիտելու իրավունք։</p></div>`}</div>`;
    UI.on(el, '[data-r]', 'click', (c) => App.go('reports?r=' + c.dataset.r));
    U.$('#wk')?.addEventListener('change', (e) => App.go(`reports?r=weekly&w=${e.target.value}`));
    U.$('#pdf')?.addEventListener('click', () => {
      E.audit('Report', kind, 'EXPORT', `${def[2]} — PDF`);
      E.save();
      const t = document.title;
      document.title = `${p.code}_${def[1].replace(/ /g, '_')}_${kind === 'weekly' ? ws : S.dataDate}`;
      window.print();
      setTimeout(() => (document.title = t), 500);
    });
    U.$('#xls')?.addEventListener('click', () => this.excel(kind, p, ws));
  },
  head(p, title, en, period) {
    const lastAppr = E.progressOf(p.id).filter((x) => x.status === 'approved').reduce((m, x) => (x.reviewedAt > m ? x.reviewedAt : m), 0);
    return `<div class="rep-head"><div class="brand-mark" style="width:44px;height:44px;font-size:17px">EX</div>
      <div style="flex:1"><div class="small" style="letter-spacing:.08em;color:#6b7280">EXACT PM · ${U.esc(en.toUpperCase())}</div><h1>${U.esc(title)}</h1><div style="margin-top:3px"><b>${U.esc(p.code)} · ${U.esc(p.name)}</b></div><div class="small muted">${U.esc(p.address)}</div></div>
      <div class="small right" style="color:#4b5563">Ժամանակաշրջան՝ <b>${period}</b><br>Տվյալների ամսաթիվ՝ ${U.d(S.dataDate)}<br>Տվյալները թարմացվել են՝ ${U.dt(lastAppr)}<br>Կազմեց՝ ${U.esc(E.user().name)}</div></div>`;
  },
  foot(p) {
    return `<div class="foot">Ստեղծված է Exact PM համակարգով ${U.dt(Date.now())}։ Բոլոր թվերը վերցված են միասնական աղբյուրից (հաստատված BOQ, Baseline-ներ, հաստատված կատարողական, ծախսեր և պահեստային շարժեր)՝ առանց ձեռքով հավաքագրման։ ${UI.canMoney() ? '' : 'Ֆինանսական ցուցանիշները թաքցված են՝ ըստ դիտողի իրավունքների։'}</div>`;
  },
  kpis(p, ev, sch) {
    const money = UI.canMoney();
    const fv = sch.baselineFinish ? U.diffDays(sch.baselineFinish, sch.finish) : null;
    return `<div class="kp">
      <div><span>Փաստացի առաջընթաց</span><b>${U.pct(ev.actualPct)}</b></div><div><span>Պլանային առաջընթաց</span><b>${U.pct(ev.planPct)}</b></div>
      <div><span>SPI</span><b>${U.ratio(ev.SPI)}</b></div><div><span>CPI</span><b>${money ? U.ratio(ev.CPI) : '🔒'}</b></div>
      <div><span>Հաստատված բյուջե (BAC)</span><b>${money ? U.mln(ev.BAC) : '🔒'}</b></div><div><span>Փաստացի ծախս (AC)</span><b>${money ? U.mln(ev.AC) : '🔒'}</b></div>
      <div><span>Կանխատեսվող ավարտ</span><b>${U.d(sch.finish)}</b></div><div><span>Շեղում baseline-ից</span><b style="color:${fv > 0 ? '#b91c1c' : '#047857'}">${fv == null ? '—' : (fv > 0 ? '+' : '') + fv + ' օր'}</b></div></div>`;
  },
  build(kind, p, ws) {
    const ev = E.evm(p.id);
    const sch = E.scheduleStatus(p.id);
    const money = UI.canMoney();
    const acts = E.actsOf(p.id).map((a) => ({ a, s: sch.rows[a.id] }));
    const late = acts.filter((x) => x.s.late).sort((x, y) => (y.s.criticalLate - x.s.criticalLate) || y.s.varDays - x.s.varDays);
    if (kind === 'weekly') {
      const we = U.addDays(ws, 6);
      const asOf = we < S.dataDate ? we : S.dataDate;
      const evw = E.evm(p.id, asOf);
      const evPrev = E.evm(p.id, U.addDays(ws, -1));
      const inWeek = (d) => d >= ws && d <= we;
      const entries = E.progressOf(p.id).filter((e) => inWeek(e.date) || (e.reviewedAt && inWeek(new Date(e.reviewedAt).toISOString().slice(0, 10))));
      const look = acts.filter((x) => !x.s.done && x.s.start <= U.addDays(asOf, 14)).sort((x, y) => x.s.es - y.s.es);
      const overdue = E.overdueTasks(p.id);
      const dueSoon = E.tasksOf(p.id).filter((t) => t.status !== 'done' && t.due >= S.dataDate && t.due <= U.addDays(S.dataDate, 7));
      const recs = E.movesOf(p.id).filter((m) => m.type === 'in' && inWeek(m.date));
      const iss = E.movesOf(p.id).filter((m) => m.type === 'out' && m.status === 'approved' && inWeek(m.date));
      const short = E.shortages(p.id).filter((x) => x.gap > 0);
      const pendAll = [...E.progressOf(p.id).filter((x) => x.status === 'submitted').map(() => 'Կատարողական'), ...S.prs.filter((x) => x.projectId === p.id && x.status === 'submitted').map(() => 'Գնման հայտ'), ...E.movesOf(p.id).filter((m) => m.type === 'out' && m.status === 'pending').map(() => 'Պահեստի ելք'), ...E.docsOf(p.id).filter((d) => d.status === 'pending').map(() => 'Փաստաթուղթ')];
      const pendC = U.groupBy(pendAll, (x) => x);
      const docsW = E.docsOf(p.id).filter((d) => d.flow.some((s) => s.at && inWeek(new Date(s.at).toISOString().slice(0, 10))));
      const fv = sch.baselineFinish ? U.diffDays(sch.baselineFinish, sch.finish) : null;
      const dPct = (evw.actualPct - evPrev.actualPct) * 100;
      return `<div class="report">${this.head(p, 'Շաբաթական հաշվետվություն', 'Weekly Project Report', `${U.d(ws)} — ${U.d(we)}`)}
        <h2>1. Ամփոփում</h2>
        <p style="font-size:13px;line-height:1.6">Նախագծի փաստացի առաջընթացը կազմում է <b>${U.pct(evw.actualPct)}</b>՝ պլանային <b>${U.pct(evw.planPct)}</b>-ի դիմաց (${U.num((evw.actualPct - evw.planPct) * 100, 1)} պ.կ.)։ Շաբաթվա ընթացքում հաստատված առաջընթաց՝ <b>+${U.num(dPct, 2)} պ.կ.</b>։
          Ժամանակացույցի կատարողականի ինդեքսը (SPI) <b>${U.ratio(evw.SPI)}</b> է${money ? `, արժեքայինը (CPI)՝ <b>${U.ratio(evw.CPI)}</b>` : ''}։ Կանխատեսվող ավարտը <b>${U.d(sch.finish)}</b> է${fv > 0 ? `, ինչը baseline-ից <b>${fv} օր ուշ է</b>` : ''}։
          ${late.filter((x) => x.s.criticalLate).length ? `Կրիտիկական ուղու վրա ուշացող աշխատանքներ՝ ${late.filter((x) => x.s.criticalLate).map((x) => `<b>${x.a.code}</b> ${U.esc(x.a.name)} (+${x.s.varDays} օր)`).join(', ')}։` : 'Կրիտիկական ուղու վրա ուշացումներ չկան։'}
          ${short.length ? ` Առաջիկա 30 օրում սպասվում է նյութերի պակասորդ՝ ${short.map((x) => U.esc(x.material.name)).join(', ')}։` : ''}</p>
        ${this.kpis(p, evw, sch)}
        <h2>2. Շաբաթվա կատարողական (${entries.length} գրառում)</h2>
        <table><tr><th>Ամսաթիվ</th><th>BOQ տող</th><th style="text-align:right">Ծավալ</th><th>Մուտքագրող</th><th>Կարգավիճակ</th></tr>${entries.map((e) => { const b = S.boq.find((x) => x.id === e.boqId); return `<tr><td>${U.d(e.date)}</td><td>${b.code} ${U.esc(b.desc)}</td><td style="text-align:right">${U.num(e.qty, 2)} ${b.unit}</td><td>${U.esc(E.uname(e.by))}</td><td>${UI.STATUS[e.status][0]}</td></tr>`; }).join('') || '<tr><td colspan="5">Այս շաբաթ գրառումներ չկան</td></tr>'}</table>
        <h2>3. Ժամանակացույց — ուշացող աշխատանքներ</h2>
        <table><tr><th>Activity</th><th>Baseline ավարտ</th><th>Կանխատեսում</th><th style="text-align:right">Շեղում</th><th>Կրիտիկական</th></tr>${late.map((x) => `<tr><td>${x.a.code} ${U.esc(x.a.name)}</td><td>${U.d(x.s.baseline?.finish)}</td><td>${U.d(x.s.finish)}</td><td style="text-align:right">+${x.s.varDays} օր</td><td>${x.s.criticalLate ? '<b style="color:#b91c1c">Այո</b>' : 'Ոչ'}</td></tr>`).join('') || '<tr><td colspan="5">Ուշացումներ չկան</td></tr>'}</table>
        <h2>4. Առաջիկա 2 շաբաթ (look-ahead)</h2>
        <table><tr><th>Activity</th><th>Սկիզբ</th><th>Ավարտ</th><th style="text-align:right">Կատարված</th><th>Պատասխանատու</th></tr>${look.map((x) => `<tr><td>${x.a.code} ${U.esc(x.a.name)}${x.s.critical ? ' <b style="color:#b91c1c">●</b>' : ''}</td><td>${U.d(x.s.start)}</td><td>${U.d(x.s.finish)}</td><td style="text-align:right">${U.pct(x.s.pct, 0)}</td><td>${U.esc(E.uname(x.a.ownerId))}</td></tr>`).join('')}</table>
        <h2>5. Առաջադրանքներ</h2>
        <table><tr><th>Առաջադրանք</th><th>Պատասխանատու</th><th>Ժամկետ</th><th>Կարգավիճակ</th></tr>${[...overdue, ...dueSoon].map((t) => `<tr><td>${U.esc(t.title)}</td><td>${U.esc(E.uname(t.assigneeId))}</td><td style="${t.due < S.dataDate ? 'color:#b91c1c;font-weight:600' : ''}">${U.d(t.due)}${t.due < S.dataDate ? ' · ժամկետանց' : ''}</td><td>${UI.STATUS[t.status][0]}</td></tr>`).join('') || '<tr><td colspan="4">—</td></tr>'}</table>
        <h2>6. Նյութեր և գնումներ</h2>
        <table><tr><th>Ցուցանիշ</th><th style="text-align:right">Արժեք</th></tr>
          <tr><td>Պահեստի մուտքեր շաբաթվա ընթացքում</td><td style="text-align:right">${recs.length} մուտք${money ? ' · ' + U.mln(U.sum(recs, (m) => m.qty * m.unitCost)) : ''}</td></tr>
          <tr><td>Ելքագրված և WBS-ին ծախսագրված նյութ</td><td style="text-align:right">${iss.length} ելք${money ? ' · ' + U.mln(U.sum(iss, (m) => m.qty * m.unitCost)) : ''}</td></tr>
          ${short.map((x) => `<tr><td>Պակասորդ՝ ${U.esc(x.material.name)}</td><td style="text-align:right;color:#b91c1c">${U.num(x.gap, 1)} ${x.material.unit}</td></tr>`).join('')}</table>
        <h2>7. Հաստատման սպասող հարցեր և փաստաթղթեր</h2>
        <table><tr><th>Տեսակ</th><th style="text-align:right">Քանակ</th></tr>${Object.entries(pendC).map(([k, v]) => `<tr><td>${k}</td><td style="text-align:right">${v.length}</td></tr>`).join('') || '<tr><td colspan="2">Չկան</td></tr>'}
          ${docsW.map((d) => `<tr><td>Շաբաթվա որոշում՝ ${U.esc(d.title)}</td><td style="text-align:right">${UI.STATUS[d.status][0]}</td></tr>`).join('')}</table>
        <table style="margin-top:26px"><tr><td style="border:none;width:50%">Կազմեց՝ ____________________<br><span class="small">${U.esc(E.user().name)}</span></td><td style="border:none">Հաստատեց (PM)՝ ____________________<br><span class="small">${U.esc(E.uname(p.pmId))}</span></td></tr></table>
        ${this.foot(p)}</div>`;
    }
    if (kind === 'progress') {
      const ch = E.wbsChildren(p.id);
      const cum = E.cumApprovedQty(p.id);
      const cb = E.costBaseline(p.id);
      const pf = V.progress.plannedFrac(p);
      const rowsFor = (w, lvl) => {
        const ids = [w.id, ...E.wbsDescendants(p.id, w.id)];
        let tot = 0, earned = 0, plan = 0;
        for (const b of E.boqOf(p.id).filter((x) => ids.includes(x.wbsId) && cb?.byBoq[x.id])) {
          const v = cb.byBoq[b.id];
          tot += v.amount;
          earned += v.amount * Math.min(1, (cum[b.id] || 0) / v.qty);
          plan += v.amount * (pf[b.wbsId] ?? 0);
        }
        const r = `<tr><td style="padding-left:${6 + lvl * 14}px">${lvl === 0 ? '<b>' : ''}${w.code} ${U.esc(w.name)}${lvl === 0 ? '</b>' : ''}</td><td style="text-align:right">${tot ? U.pct(plan / tot, 0) : '—'}</td><td style="text-align:right"><b>${tot ? U.pct(earned / tot, 0) : '—'}</b></td><td style="text-align:right;color:${earned < plan - tot * 0.005 ? '#b91c1c' : '#047857'}">${tot ? U.num(((earned - plan) / tot) * 100, 0) + ' պ.կ.' : '—'}</td></tr>`;
        return r + (lvl < 1 ? (ch[w.id] || []).map((c) => rowsFor(c, lvl + 1)).join('') : '');
      };
      const s = E.evmSeries(p.id);
      const bac = ev.BAC || 1;
      return `<div class="report">${this.head(p, 'Առաջընթացի հաշվետվություն', 'Progress Report', 'մինչև ' + U.d(S.dataDate))}
        ${this.kpis(p, ev, sch)}
        <h2>Plan % vs Actual %</h2>${U.chartLine({ labels: s.labels, unit: '%', yFmt: (v) => U.num(v * 100, 0), height: 200, series: [{ name: 'Plan %', color: '#94a3b8', dash: true, values: s.pts.map((x) => (x.PV == null ? null : x.PV / bac)) }, { name: 'Actual %', color: '#2563eb', values: s.pts.map((x) => (x.EV == null ? null : x.EV / bac)) }] })}
        <h2>Առաջընթաց ըստ WBS (կշռված ըստ baseline արժեքի)</h2>
        <table><tr><th>WBS</th><th style="text-align:right">Plan %</th><th style="text-align:right">Actual %</th><th style="text-align:right">Շեղում</th></tr>${(ch.root || []).map((w) => rowsFor(w, 0)).join('')}</table>
        ${this.foot(p)}</div>`;
    }
    if (kind === 'cost') {
      const lines = E.actualLines(p.id);
      const cum = E.cumApprovedQty(p.id);
      const cb = E.costBaseline(p.id);
      const codes = E.costCodesOf(p.id).filter((c) => !c.internal);
      const evBy = {}, acBy = {};
      if (cb) for (const [bid, v] of Object.entries(cb.byBoq)) { const b = S.boq.find((x) => x.id === bid); evBy[b.costCodeId] = (evBy[b.costCodeId] || 0) + v.amount * Math.min(1, (cum[bid] || 0) / v.qty); }
      for (const l of lines) acBy[l.costCodeId] = (acBy[l.costCodeId] || 0) + l.amount;
      const byCat = U.groupBy(lines, (l) => l.category);
      return `<div class="report">${this.head(p, 'Ծախսերի հաշվետվություն', 'Cost Report', 'մինչև ' + U.d(S.dataDate))}
        ${this.kpis(p, ev, sch)}
        <h2>Budget vs Actual ըստ Cost Code</h2>
        <table><tr><th>Cost Code</th><th style="text-align:right">Բյուջե</th><th style="text-align:right">EV</th><th style="text-align:right">AC</th><th style="text-align:right">CV</th><th style="text-align:right">Ծախսված</th></tr>
        ${codes.map((c) => { const b = cb?.byCode[c.id] || 0, e = evBy[c.id] || 0, a = acBy[c.id] || 0; return `<tr><td>${c.code} ${U.esc(c.name)}</td><td style="text-align:right">${U.num(b / 1e6, 1)}</td><td style="text-align:right">${U.num(e / 1e6, 1)}</td><td style="text-align:right">${U.num(a / 1e6, 1)}</td><td style="text-align:right;color:${e - a < 0 ? '#b91c1c' : '#047857'}">${U.num((e - a) / 1e6, 1)}</td><td style="text-align:right">${b ? U.pct(a / b, 0) : '—'}</td></tr>`; }).join('')}
        <tr><th>Ընդամենը, մլն ֏</th><th style="text-align:right">${U.num((cb?.total || 0) / 1e6, 1)}</th><th style="text-align:right">${U.num(ev.EV / 1e6, 1)}</th><th style="text-align:right">${U.num(ev.AC / 1e6, 1)}</th><th style="text-align:right">${U.num(ev.CV / 1e6, 1)}</th><th style="text-align:right">${U.pct(ev.AC / ev.BAC, 0)}</th></tr></table>
        <h2>Փաստացի ծախսեր ըստ կատեգորիայի</h2>
        <table><tr><th>Կատեգորիա</th><th style="text-align:right">Գրառումներ</th><th style="text-align:right">Գումար, մլն ֏</th></tr>${Object.entries(byCat).map(([k, v]) => `<tr><td>${U.esc(k)}</td><td style="text-align:right">${v.length}</td><td style="text-align:right">${U.num(U.sum(v, (l) => l.amount) / 1e6, 1)}</td></tr>`).join('')}</table>
        <h2>Կանխատեսում</h2><table><tr><td>EAC = BAC / CPI</td><td style="text-align:right"><b>${U.mln(ev.EAC)}</b></td></tr><tr><td>VAC = BAC − EAC</td><td style="text-align:right">${ev.EAC ? U.mln(ev.BAC - ev.EAC) : '—'}</td></tr></table>
        ${this.foot(p)}</div>`;
    }
    if (kind === 'schedule') {
      return `<div class="report">${this.head(p, 'Ժամանակացույցի շեղումների հաշվետվություն', 'Schedule Variance Report', 'մինչև ' + U.d(S.dataDate))}
        ${this.kpis(p, ev, sch)}
        <h2>Բոլոր աշխատանքները՝ baseline vs կանխատեսում</h2>
        <table><tr><th>Activity</th><th>BL սկիզբ</th><th>BL ավարտ</th><th>Սկիզբ</th><th>Ավարտ</th><th style="text-align:right">Շեղում</th><th style="text-align:right">Float</th><th style="text-align:right">%</th></tr>
        ${acts.sort((x, y) => x.s.es - y.s.es).map((x) => `<tr style="${x.s.critical ? 'color:#b91c1c' : ''}"><td>${x.a.code} ${U.esc(x.a.name)}</td><td>${U.d(x.s.baseline?.start)}</td><td>${U.d(x.s.baseline?.finish)}</td><td>${U.d(x.s.start)}</td><td>${U.d(x.s.finish)}</td><td style="text-align:right">${x.s.varDays > 0 ? '+' : ''}${x.s.varDays ?? '—'}</td><td style="text-align:right">${x.s.done ? '✓' : x.s.tf}</td><td style="text-align:right">${U.pct(x.s.pct, 0)}</td></tr>`).join('')}</table>
        <p class="small">Կարմիրով՝ կրիտիկական ուղու աշխատանքները (Total Float = 0)։ Օրացույց՝ ${U.esc(p.calendar.name)}։</p>
        ${this.foot(p)}</div>`;
    }
    if (kind === 'material') {
      const iss = E.issuesOf(p.id);
      const byM = U.groupBy(iss, (m) => m.materialId);
      const plan = E.materialPlan(p.id);
      const st = E.stock(p.id);
      return `<div class="report">${this.head(p, 'Նյութերի ծախսագրման հաշվետվություն', 'Material Consumption Report', 'մինչև ' + U.d(S.dataDate))}
        <h2>Ամփոփում ըստ նյութի</h2>
        <table><tr><th>Նյութ</th><th style="text-align:right">Պլան (BOQ)</th><th style="text-align:right">Ծախսագրված</th><th style="text-align:right">%</th><th style="text-align:right">Մնացորդ պահեստում</th>${money ? '<th style="text-align:right">Արժեք, ֏</th>' : ''}</th></tr>
        ${S.materials.filter((m) => byM[m.id] || Object.keys(plan).some((k) => k.endsWith('|' + m.id))).map((m) => { const pl = U.sum(Object.entries(plan).filter(([k]) => k.endsWith('|' + m.id)), ([, v]) => v); const q = U.sum(byM[m.id] || [], (x) => x.qty); return `<tr><td>${U.esc(m.name)}</td><td style="text-align:right">${U.num(pl, 1)} ${m.unit}</td><td style="text-align:right">${U.num(q, 1)}</td><td style="text-align:right">${U.pct(pl ? q / pl : null, 0)}</td><td style="text-align:right">${U.num(st[m.id]?.qty || 0, 1)}</td>${money ? `<td style="text-align:right">${U.num(U.sum(byM[m.id] || [], (x) => x.qty * x.unitCost))}</td>` : ''}</tr>`; }).join('')}</table>
        <h2>Ծախսագրում ըստ աշխատանքային փաթեթի</h2>
        <table><tr><th>WBS</th><th>Նյութ</th><th style="text-align:right">Քանակ</th>${money ? '<th style="text-align:right">Արժեք, ֏</th>' : ''}</tr>
        ${Object.entries(U.groupBy(iss, (m) => m.wbsId + '|' + m.materialId)).sort().map(([k, v]) => { const [w, mid] = k.split('|'); const m = E.materialById(mid); return `<tr><td>${U.esc(E.wbsLabel(w))}</td><td>${U.esc(m.name)}</td><td style="text-align:right">${U.num(U.sum(v, (x) => x.qty), 1)} ${m.unit}</td>${money ? `<td style="text-align:right">${U.num(U.sum(v, (x) => x.qty * x.unitCost))}</td>` : ''}</tr>`; }).join('')}</table>
        ${this.foot(p)}</div>`;
    }
    return '';
  },
  excel(kind, p, ws) {
    // Convert every table in the rendered report into its own sheet
    const rep = U.$('#rep .report');
    const sheets = U.$$('table', rep).map((t, i) => ({
      name: (t.previousElementSibling?.tagName === 'H2' ? t.previousElementSibling.textContent : `Աղյուսակ ${i + 1}`).replace(/[\\/*?:[\]]/g, '').slice(0, 31),
      rows: U.$$('tr', t).map((tr) => U.$$('th,td', tr).map((c) => {
        const txt = c.textContent.trim();
        const n = Number(txt.replace(/[\s ]/g, '').replace('−', '-'));
        return txt !== '' && isFinite(n) && /^[−\-\d\s.]+$/.test(txt) ? n : c.tagName === 'TH' ? { v: txt, bold: true } : txt;
      })),
      widths: [46, 18, 18, 18, 18, 18, 14, 12],
    }));
    const def = REPORTS.find((r) => r[0] === kind);
    U.download(U.xlsx(sheets), `${p.code}_${def[1].replace(/ /g, '_')}_${kind === 'weekly' ? ws : S.dataDate}.xlsx`);
    E.audit('Report', kind, 'EXPORT', `${def[2]} — Excel`);
    E.save();
  },
};

/* ================= AUDIT TRAIL ================= */
V.audit = {
  title: 'Audit Trail',
  group: 'Ադմինիստրում',
  icon: 'audit',
  mod: 'audit',
  render(el) {
    const p = E.project();
    const f = (this.f ||= { ent: '', user: '', q: '' });
    let list = S.audit.filter((a) => a.projectId === p.id || !a.projectId);
    const ents = [...new Set(list.map((a) => a.entity))].sort();
    if (f.ent) list = list.filter((a) => a.entity === f.ent);
    if (f.user) list = list.filter((a) => a.userId === f.user);
    if (f.q) list = list.filter((a) => a.summary.toLowerCase().includes(f.q.toLowerCase()));
    const ACT = { APPROVE: 'green', REJECT: 'red', BLOCKED: 'red', CREATE: 'blue', SUBMIT: 'amber', EDIT: 'violet', IMPORT: 'blue', EXPORT: 'gray', REVERSE: 'amber', ARCHIVE: 'gray' };
    el.innerHTML = `
      <div class="page-actions"><div class="filters">
        <select id="aEnt"><option value="">Բոլոր օբյեկտները</option>${ents.map((e) => `<option ${e === f.ent ? 'selected' : ''}>${e}</option>`).join('')}</select>
        <select id="aUser"><option value="">Բոլոր օգտատերերը</option>${S.users.map((u) => `<option value="${u.id}" ${u.id === f.user ? 'selected' : ''}>${U.esc(u.name)}</option>`).join('')}</select>
        <input id="aQ" placeholder="Որոնել…" value="${U.esc(f.q)}"></div><span class="small muted">${list.length} գրառում</span><span class="sp"></span>${UI.btn('⬇ Excel', 'audit', 'v', 'id="axl"')}</div>
      <div class="info" style="margin-bottom:12px">Յուրաքանչյուր կարևոր գործողություն պահպանում է օգտատիրոջը, ժամանակը և փոփոխության էությունը։ Audit գրառումները չեն խմբագրվում և չեն ջնջվում։</div>
      <div class="card"><div class="card-b flush">${UI.table(['Ժամանակ', 'Օգտատեր', 'Կազմ.', 'Օբյեկտ', 'Գործողություն', 'Նկարագրություն'], list.slice(0, 400).map((a) => `<tr><td class="nowrap small">${U.dt(a.at)}</td><td>${UI.userTag(a.userId)}</td><td>${UI.orgTag(E.userById(a.userId)?.orgId)}</td><td class="small">${U.esc(a.entity)}</td><td>${UI.chip(a.action, ACT[a.action] || 'gray')}</td><td class="small">${U.esc(a.summary)}</td></tr>`), { maxH: 640 })}</div></div>`;
    U.$('#aEnt').onchange = (e) => ((f.ent = e.target.value), App.render());
    U.$('#aUser').onchange = (e) => ((f.user = e.target.value), App.render());
    U.$('#aQ').onchange = (e) => ((f.q = e.target.value), App.render());
    U.$('#axl').onclick = () => U.download(U.xlsx([{ name: 'Audit Trail', headerRow: 0, widths: [18, 24, 12, 20, 12, 90], rows: [['Ժամանակ', 'Օգտատեր', 'Կազմակերպություն', 'Օբյեկտ', 'Գործողություն', 'Նկարագրություն'], ...list.map((a) => [U.dt(a.at), E.uname(a.userId), E.org(E.userById(a.userId)?.orgId)?.short || '', a.entity, a.action, a.summary])] }]), `${p.code}_audit_${S.dataDate}.xlsx`);
  },
};

/* ================= ACCESS ================= */
V.access = {
  title: 'Դերեր և իրավունքներ',
  group: 'Ադմինիստրում',
  icon: 'key',
  mod: 'access',
  render(el) {
    const p = E.project();
    const u = E.user();
    const editable = E.roleIn(p) === 'org_admin';
    const perms = E.perms();
    const roles = Object.keys(E.ROLES);
    el.innerHTML = `
      <div class="info" style="margin-bottom:14px">Իրավունքները սահմանվում են երեք մակարդակով․ <b>կազմակերպություն</b> (Tenant), <b>նախագիծ</b> (դեր նախագծում) և <b>գործողություն</b> (V · C · E · S · A · X · M)։ ${editable ? 'Որպես կազմակերպության կառավարիչ՝ կարող եք սեղմել բջիջի վրա՝ իրավունքը փոխելու համար։' : 'Փոփոխել կարող է միայն կազմակերպության կառավարիչը։'}</div>
      <div class="card"><div class="card-h"><h2>Դերերի և գործողությունների մատրից</h2><span class="sp"></span><span class="small muted">${Object.entries(E.ACTIONS).map(([k, v]) => `<b>${k.toUpperCase()}</b> ${v}`).join(' · ')}</span></div><div class="card-b flush">
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Մոդուլ</th>${roles.map((r) => `<th title="${E.ROLES[r].hy}" style="text-transform:none;font-size:11px">${E.ROLES[r].name.replace(' / ', '/')}</th>`).join('')}</tr></thead><tbody>
          ${Object.entries(E.MODULES).map(([mod, name]) => `<tr><td><b>${name}</b></td>${roles.map((r) => {
            const letters = perms[r]['*'] || perms[r][mod] || '';
            return `<td style="white-space:nowrap">${'vcesaxm'.split('').map((a) => `<span class="perm ${letters.includes(a) ? 'y' : 'n'}" ${editable && r !== 'org_admin' ? `data-pm="${r}|${mod}|${a}" style="cursor:pointer"` : ''} title="${E.ACTIONS[a]}">${a.toUpperCase()}</span>`).join('')}</td>`;
          }).join('')}</tr>`).join('')}
        </tbody></table></div></div></div>

      <div class="card mt"><div class="card-h"><h2>Տվյալների մեկուսացման ստուգում (AC-01, AC-02)</h2><span class="sp"></span><span class="small muted">Ով որ նախագծերն է տեսնում</span></div><div class="card-b flush">
        ${UI.table(['Օգտատեր', 'Կազմակերպություն', ...S.projects.map((x) => `<span title="${U.esc(x.name)}">${x.code}</span><div class="small muted" style="text-transform:none">${E.org(x.ownerOrgId).short}</div>`)], S.users.map((usr) => {
          const vis = new Set(E.visibleProjects(usr).map((x) => x.id));
          return `<tr><td>${UI.userTag(usr.id)}</td><td>${UI.orgTag(usr.orgId)}</td>${S.projects.map((x) => {
            const r = E.roleIn(x, usr);
            return `<td>${vis.has(x.id) ? `<span class="chip chip-green">✓ ${E.ROLES[r]?.name || ''}</span>` : '<span class="chip chip-gray">— չի տեսնում</span>'}</td>`;
          }).join('')}</tr>`;
        }))}
        <div class="info good" style="margin:12px">✓ Norma-ի օգտատերերը տեսնում են միայն համատեղ ${U.esc(S.projects[0].code)} նախագիծը (հրավերով) և իրենց ներքին նախագիծը։ Exact-ի ներքին ${U.esc(S.projects[1].code)} նախագիծը և Norma-ի ${U.esc(S.projects[2].code)}-ը փոխադարձաբար անտեսանելի են։ Համատեղ նախագծում Exact-ի ներքին ծախսերը (CC-99) և գաղտնի փաստաթղթերը Norma-ին չեն ցուցադրվում։</div>
      </div></div>`;
    UI.on(el, '[data-pm]', 'click', (c) => {
      const [r, mod, a] = c.dataset.pm.split('|');
      S.rolePerms ||= JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(E.ROLES).map(([k, v]) => [k, v.p]))));
      const cur = S.rolePerms[r][mod] || '';
      S.rolePerms[r][mod] = cur.includes(a) ? cur.replace(a, '') : cur + a;
      E.audit('Access', r, 'EDIT', `${E.ROLES[r].name} · ${E.MODULES[mod]} · ${E.ACTIONS[a]} → ${cur.includes(a) ? 'հանվեց' : 'տրվեց'}`);
      UI.commit('Իրավունքը փոխվեց');
    });
  },
};
