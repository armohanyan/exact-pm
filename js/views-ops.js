/* Exact PM — procurement, warehouse, documents */
'use strict';

/** Where a material requirement is in the chain Requirement → PR → PO → Receipt → Issue */
E.reqStage = (r) => {
  const issued = U.sum(S.moves.filter((m) => m.reqId === r.id && m.type === 'out' && m.status === 'approved'), (m) => m.qty);
  const prs = S.prs.filter((x) => x.lines.some((l) => l.reqId === r.id));
  const pos = S.pos.filter((po) => prs.some((pr) => pr.id === po.prId) && po.lines.some((l) => l.materialId === r.materialId));
  const rec = U.sum(S.moves.filter((m) => m.type === 'in' && pos.some((po) => po.id === m.poId) && m.materialId === r.materialId), (m) => m.qty);
  let stage = 0;
  if (prs.length) stage = 1;
  if (pos.length) stage = 2;
  if (rec > 0) stage = 3;
  if (issued > 0) stage = 4;
  return { issued, prs, pos, rec, stage, done: issued >= r.qty * 0.99 };
};
const STAGES = ['Պահանջարկ', 'Գնման հայտ', 'Գնման պատվեր', 'Պահեստի մուտք', 'Պահեստի ելք', 'Ծախսագրում WBS'];

/* ================= PROCUREMENT ================= */
V.procurement = {
  title: 'Գնումներ',
  group: 'Նյութեր',
  icon: 'cart',
  mod: 'procurement',
  tab: 'req',
  render(el) {
    const p = E.project();
    const reqs = S.reqs.filter((r) => r.projectId === p.id);
    const prs = S.prs.filter((r) => r.projectId === p.id);
    const pos = S.pos.filter((r) => r.projectId === p.id);
    const moves = E.movesOf(p.id);
    el.innerHTML = `
      <div class="chain" style="margin-bottom:16px">${[
        ['Material Requirement', reqs.length, 'Նյութի պահանջարկ'],
        ['Purchase Request', prs.length, `${prs.filter((x) => x.status === 'submitted').length} սպասող`],
        ['Purchase Order', pos.length, `${pos.filter((x) => x.status !== 'received').length} բաց`],
        ['Goods Receipt', moves.filter((m) => m.type === 'in').length, 'Պահեստի մուտք'],
        ['Warehouse Issue', moves.filter((m) => m.type === 'out' && m.status === 'approved').length, `${moves.filter((m) => m.type === 'out' && m.status === 'pending').length} սպասող`],
        ['Work Package', new Set(moves.filter((m) => m.type === 'out').map((m) => m.wbsId)).size, 'WBS փաթեթ ծախսագրված'],
      ].map(([n, v, s]) => `<div class="step"><div class="n">${n}</div><div class="v">${v}</div><div class="small muted">${s}</div></div>`).join('')}</div>
      ${UI.tabs([['req', 'Նյութերի պահանջարկ'], ['pr', `Գնման հայտեր (PR)${prs.filter((x) => x.status === 'submitted').length ? ' · ' + prs.filter((x) => x.status === 'submitted').length : ''}`], ['po', 'Գնման պատվերներ (PO)'], ['trace', 'Հետագծելիություն'], ['cat', 'Նյութերի տեղեկատու']], this.tab, (k) => ((this.tab = k), App.render()))}
      <div id="pb"></div>`;
    this[this.tab](U.$('#pb'), p);
  },
  req(body, p) {
    const reqs = S.reqs.filter((r) => r.projectId === p.id);
    const showClosed = this.showClosed;
    const list = reqs.filter((r) => showClosed || r.status !== 'closed').sort((a, b) => a.needBy.localeCompare(b.needBy));
    body.innerHTML = `
      <div class="page-actions"><label class="row small"><input type="checkbox" id="sc" ${showClosed ? 'checked' : ''}> Ցույց տալ փակվածները (${reqs.filter((r) => r.status === 'closed').length})</label><span class="sp"></span>
        ${UI.btn('+ Նյութի պահանջարկ', 'procurement', 'c', 'id="newReq"')}
        ${UI.btn('→ Ստեղծել գնման հայտ ընտրվածներից', 'procurement', 'c', 'id="toPr"', 'btn btn-primary')}</div>
      <div class="card"><div class="card-b flush">${UI.table(['', 'N', 'WBS / BOQ', 'Նյութ', { t: 'Պահանջ', cls: 'num' }, { t: 'Ելքագրված', cls: 'num' }, 'Անհրաժեշտ է', 'Փուլ'], list.map((r) => {
        const st = E.reqStage(r);
        const m = E.materialById(r.materialId);
        const soon = r.needBy <= U.addDays(S.dataDate, 30) && !st.done;
        return `<tr><td>${st.done ? '' : `<input type="checkbox" data-sel="${r.id}">`}</td><td class="code">${r.no}</td><td class="small">${U.esc(E.wbsLabel(r.wbsId))}<div class="muted">${S.boq.find((b) => b.id === r.boqId)?.code || 'ձեռքով'}</div></td><td>${U.esc(m.name)}</td>
          <td class="num">${U.num(r.qty, 2)} ${m.unit}</td><td class="num">${U.num(st.issued, 2)}<div class="small muted">${U.pct(st.issued / r.qty, 0)}</div></td><td class="${soon ? 'neg' : ''}">${U.d(r.needBy)}</td>
          <td>${st.done ? UI.chip('Ծախսագրված ✓', 'green') : UI.chip(STAGES[st.stage], ['gray', 'amber', 'blue', 'violet', 'violet'][st.stage])} <a href="#" data-tr="${r.id}" class="small">հետագծել</a></td></tr>`;
      }))}</div></div>`;
    U.$('#sc').onchange = (e) => ((this.showClosed = e.target.checked), App.render());
    UI.on(body, '[data-tr]', 'click', (a, e) => (e.preventDefault(), (this.traceId = a.dataset.tr), (this.tab = 'trace'), App.render()));
    U.$('#newReq').onclick = () =>
      U.modal({
        title: 'Նոր նյութի պահանջարկ',
        body: `<form>${U.field('Աշխատանքային փաթեթ (WBS)', U.select('wbsId', E.wbsOptions(p.id, true)))}${U.field('Նյութ', U.select('materialId', S.materials.map((m) => [m.id, `${m.code} ${m.name} (${m.unit})`])))}
          <div class="form-grid">${U.field('Քանակ', U.input('qty', '', 'type="number" step="0.01" min="0" required'))}${U.field('Անհրաժեշտ է մինչև', U.input('needBy', U.addDays(S.dataDate, 14), 'type="date"'))}</div></form>`,
        onOk(v) {
          if (!(Number(v.qty) > 0)) return 'Քանակը պետք է լինի դրական';
          const r = { id: U.uid('mr'), projectId: p.id, no: E.nextNo('MR', S.reqs.filter((x) => x.projectId === p.id)), wbsId: v.wbsId, boqId: S.boq.find((b) => b.wbsId === v.wbsId)?.id || null, materialId: v.materialId, qty: Number(v.qty), needBy: v.needBy, by: S.currentUserId, at: Date.now(), status: 'open', source: 'manual' };
          S.reqs.push(r);
          E.audit('Material Requirement', r.id, 'CREATE', `${r.no}՝ ${E.materialById(r.materialId).name} ${v.qty} → ${E.wbsLabel(v.wbsId)}`);
          UI.commit('Պահանջարկը գրանցվեց');
        },
      });
    U.$('#toPr').onclick = () => {
      const ids = U.$$('[data-sel]:checked', body).map((c) => c.dataset.sel);
      if (!ids.length) return U.toast('Ընտրեք առնվազն մեկ պահանջարկ', 'warn');
      const rs = ids.map((id) => S.reqs.find((r) => r.id === id));
      U.modal({
        title: 'Նոր գնման հայտ',
        wide: true,
        body: `<form>${UI.table(['Պահանջարկ', 'Նյութ', 'WBS', 'Հայտի քանակ'], rs.map((r) => {
          const st = E.reqStage(r);
          return `<tr><td class="code">${r.no}</td><td>${U.esc(E.materialById(r.materialId).name)}</td><td class="small">${U.esc(E.wbsLabel(r.wbsId))}</td><td><input type="number" step="0.01" min="0" name="q_${r.id}" value="${U.round(Math.max(0, r.qty - st.issued), 2)}" style="width:120px"> ${E.materialById(r.materialId).unit}</td></tr>`;
        }))}${U.field('Նշում', U.input('note'))}</form>`,
        okText: 'Ներկայացնել հաստատման',
        onOk(v) {
          const lines = rs.map((r) => ({ materialId: r.materialId, qty: Number(v['q_' + r.id]), reqId: r.id, wbsId: r.wbsId })).filter((l) => l.qty > 0);
          if (!lines.length) return 'Նշեք քանակները';
          const pr = { id: U.uid('pr'), projectId: p.id, no: E.nextNo('PR', S.prs.filter((x) => x.projectId === p.id)), date: S.dataDate, by: S.currentUserId, at: Date.now(), status: 'submitted', approvedBy: null, approvedAt: null, lines, note: v.note };
          S.prs.push(pr);
          E.audit('Purchase Request', pr.id, 'SUBMIT', `${pr.no} ներկայացվեց (${lines.length} տող)`);
          E.notify(E.usersWith(p, 'procurement', 'a').map((x) => x.id), `Նոր գնման հայտ ${pr.no} սպասում է հաստատման`, 'procurement');
          V.procurement.tab = 'pr';
          UI.commit(`${pr.no} ներկայացվեց հաստատման`);
        },
      });
    };
  },
  pr(body, p) {
    const prs = S.prs.filter((r) => r.projectId === p.id).sort((a, b) => b.at - a.at);
    body.innerHTML = `<div class="card"><div class="card-b flush">${UI.table(['N', 'Ամսաթիվ', 'Տողեր', 'Հայտատու', 'Կարգավիճակ', 'Հաստատող', ''], prs.map((r) => `<tr>
        <td class="code"><b>${r.no}</b></td><td>${U.d(r.date)}</td><td class="small">${r.lines.slice(0, 3).map((l) => `${U.esc(E.materialById(l.materialId).name)} — ${U.num(l.qty, 1)} ${E.materialById(l.materialId).unit}`).join('<br>')}${r.lines.length > 3 ? `<br><span class="muted">+${r.lines.length - 3} տող</span>` : ''}${r.note ? `<div class="muted">${U.esc(r.note)}</div>` : ''}</td>
        <td>${UI.userTag(r.by)}</td><td>${UI.status(r.status)}</td><td class="small">${r.approvedBy ? U.esc(E.uname(r.approvedBy)) + '<br>' + U.dt(r.approvedAt) : '—'}</td>
        <td class="act">${r.status === 'submitted' ? `${UI.btn('Հաստատել', 'procurement', 'a', `data-apr="${r.id}"`, 'btn btn-sm btn-green')} ${UI.btn('Մերժել', 'procurement', 'a', `data-rej="${r.id}"`, 'btn btn-sm btn-red')}` : ''}${r.status === 'approved' ? UI.btn('→ Ստեղծել PO', 'procurement', 'c', `data-po="${r.id}"`, 'btn btn-sm btn-primary') : ''}</td></tr>`))}</div></div>`;
    UI.on(body, '[data-apr]', 'click', (b) => {
      const r = S.prs.find((x) => x.id === b.dataset.apr);
      if (r.by === S.currentUserId) return U.toast('Սեփական հայտը չի կարելի հաստատել (պարտականությունների տարանջատում)', 'err');
      Object.assign(r, { status: 'approved', approvedBy: S.currentUserId, approvedAt: Date.now() });
      E.audit('Purchase Request', r.id, 'APPROVE', `${r.no} հաստատվեց`);
      E.notify([r.by, ...E.usersWith(p, 'procurement', 'c').map((x) => x.id)], `${r.no} հաստատվեց — կարելի է ձևավորել գնման պատվեր`, 'procurement');
      UI.commit(`${r.no} հաստատվեց`);
    });
    UI.on(body, '[data-rej]', 'click', (b) => {
      const r = S.prs.find((x) => x.id === b.dataset.rej);
      U.modal({ title: `Մերժել ${r.no}`, body: `<form>${U.field('Պատճառ', U.input('why', '', 'required'))}</form>`, okText: 'Մերժել', onOk(v) {
        if (!v.why) return 'Նշեք պատճառը';
        Object.assign(r, { status: 'rejected', approvedBy: S.currentUserId, approvedAt: Date.now(), note: (r.note ? r.note + ' · ' : '') + 'Մերժված՝ ' + v.why });
        E.audit('Purchase Request', r.id, 'REJECT', `${r.no} մերժվեց (${v.why})`);
        E.notify([r.by], `${r.no} մերժվեց՝ ${v.why}`, 'procurement');
        UI.commit(`${r.no} մերժվեց`, 'warn');
      } });
    });
    UI.on(body, '[data-po]', 'click', (b) => this.poDialog(p, S.prs.find((x) => x.id === b.dataset.po)));
  },
  poDialog(p, pr) {
    const byMat = {};
    for (const l of pr.lines) byMat[l.materialId] = (byMat[l.materialId] || 0) + l.qty;
    const mids = Object.keys(byMat);
    U.modal({
      title: `Գնման պատվեր ${pr.no}-ից`,
      wide: true,
      body: `<form>${UI.table(['Նյութ', 'Քանակ', 'Մատակարար', 'Միավոր գին (֏)'], mids.map((mid) => {
        const m = E.materialById(mid);
        return `<tr><td>${U.esc(m.name)}</td><td><input type="number" name="q_${mid}" value="${U.round(byMat[mid], 2)}" step="0.01" style="width:110px"> ${m.unit}</td><td><input name="s_${mid}" value="${U.esc(m.supplier)}" style="width:230px"></td><td><input type="number" name="p_${mid}" value="${Math.round(m.price * 1.05)}" style="width:120px"></td></tr>`;
      }))}<p class="small muted">Յուրաքանչյուր մատակարարի համար կստեղծվի առանձին պատվեր (PO)։</p></form>`,
      okText: 'Ուղարկել պատվեր(ներ)',
      onOk(v) {
        const groups = U.groupBy(mids, (mid) => v['s_' + mid] || 'Մատակարար');
        const made = [];
        for (const [supplier, ms] of Object.entries(groups)) {
          const po = { id: U.uid('po'), projectId: p.id, no: E.nextNo('PO', S.pos.filter((x) => x.projectId === p.id)), prId: pr.id, supplier, date: S.dataDate, by: S.currentUserId, at: Date.now(), status: 'issued', lines: ms.map((mid) => ({ materialId: mid, qty: Number(v['q_' + mid]), price: Number(v['p_' + mid]) })) };
          S.pos.push(po);
          made.push(po.no);
          E.audit('Purchase Order', po.id, 'CREATE', `${po.no} · ${supplier} · ${U.money(U.sum(po.lines, (l) => l.qty * l.price))}`);
        }
        pr.status = 'ordered';
        E.notify(E.usersWith(p, 'warehouse', 'c').map((x) => x.id), `Սպասվում է մատակարարում՝ ${made.join(', ')}`, 'warehouse');
        V.procurement.tab = 'po';
        UI.commit(`Ստեղծվեց ${made.join(', ')}`);
      },
    });
  },
  poRecv(po) {
    return po.lines.map((l) => ({ ...l, rec: U.sum(S.moves.filter((m) => m.poId === po.id && m.materialId === l.materialId && m.type === 'in'), (m) => m.qty) }));
  },
  po(body, p) {
    const pos = S.pos.filter((r) => r.projectId === p.id).sort((a, b) => b.at - a.at);
    const money = UI.canMoney() || E.can('procurement', 'c');
    body.innerHTML = `<div class="card"><div class="card-b flush">${UI.table(['N', 'Ամսաթիվ', 'Մատակարար', 'Տողեր', { t: 'Գումար', cls: 'num' }, 'Ստացված', 'Կարգավիճակ', ''], pos.map((po) => {
      const ls = this.poRecv(po);
      const tot = U.sum(ls, (l) => l.qty), rec = U.sum(ls, (l) => Math.min(l.rec, l.qty));
      const st = rec >= tot - 1e-6 ? 'received' : rec > 0 ? 'partial' : 'issued';
      po.status = st;
      return `<tr><td class="code"><b>${po.no}</b><div class="muted">${S.prs.find((x) => x.id === po.prId)?.no || ''}</div></td><td>${U.d(po.date)}</td><td>${U.esc(po.supplier)}</td><td class="small">${ls.map((l) => `${U.esc(E.materialById(l.materialId).name)} — ${U.num(l.rec, 1)}/${U.num(l.qty, 1)} ${E.materialById(l.materialId).unit}`).join('<br>')}</td>
        <td class="num">${money ? U.money(U.sum(po.lines, (l) => l.qty * l.price)) : '🔒'}</td><td style="min-width:90px">${U.bar(rec / tot, st === 'received' ? 'green' : 'amber')}</td><td>${UI.status(st)}</td>
        <td class="act">${st !== 'received' ? UI.btn('Գրանցել մուտք', 'warehouse', 'c', `data-gr="${po.id}"`, 'btn btn-sm btn-primary') : ''}</td></tr>`;
    }))}</div></div>`;
    UI.on(body, '[data-gr]', 'click', (b) => V.warehouse.receiptDialog(p, b.dataset.gr));
  },
  trace(body, p) {
    const reqs = S.reqs.filter((r) => r.projectId === p.id);
    const r = reqs.find((x) => x.id === this.traceId) || reqs.find((x) => E.reqStage(x).stage === 4 && !E.reqStage(x).done) || reqs[0];
    if (!r) return (body.innerHTML = '<div class="empty card">Պահանջարկներ չկան</div>');
    const st = E.reqStage(r);
    const m = E.materialById(r.materialId);
    const recs = S.moves.filter((x) => x.type === 'in' && st.pos.some((po) => po.id === x.poId) && x.materialId === r.materialId);
    const iss = S.moves.filter((x) => x.reqId === r.id && x.type === 'out');
    const steps = [
      [STAGES[0], `${r.no}`, `${U.num(r.qty, 1)} ${m.unit}`],
      [STAGES[1], st.prs.map((x) => x.no).join(', ') || '—', `${st.prs.length} հայտ`],
      [STAGES[2], st.pos.map((x) => x.no).join(', ') || '—', `${st.pos.length} պատվեր`],
      [STAGES[3], recs.length ? `${recs.length} մուտք` : '—', `${U.num(U.sum(recs, (x) => x.qty), 1)} ${m.unit}`],
      [STAGES[4], iss.length ? `${iss.length} ելք` : '—', `${U.num(st.issued, 1)} ${m.unit}`],
      [STAGES[5], E.wbsLabel(r.wbsId), UI.canMoney() ? U.money(U.sum(iss.filter((x) => x.status === 'approved'), (x) => x.qty * x.unitCost)) : ''],
    ];
    body.innerHTML = `
      <div class="page-actions"><select id="trSel" style="min-width:420px">${reqs.map((x) => `<option value="${x.id}" ${x.id === r.id ? 'selected' : ''}>${x.no} · ${U.esc(E.materialById(x.materialId).name)} · ${U.esc(E.wbsLabel(x.wbsId))}</option>`).join('')}</select></div>
      <div class="chain">${steps.map(([n, v, s], i) => `<div class="step ${i <= st.stage || (i === 5 && st.issued) ? 'on' : ''}"><div class="n">${i + 1}. ${n}</div><div style="font-weight:650;margin-top:4px;font-size:13px">${U.esc(v)}</div><div class="small muted">${s}</div></div>`).join('')}</div>
      <div class="card mt"><div class="card-h"><h2>Ամբողջական շարժ — ${r.no}</h2></div><div class="card-b flush">${UI.table(['Ամսաթիվ', 'Փաստաթուղթ', 'Գործողություն', { t: 'Քանակ', cls: 'num' }, { t: 'Արժեք', cls: 'num' }, 'Կատարող', 'Կարգավիճակ'], [
        `<tr><td>${U.dt(r.at)}</td><td class="code">${r.no}</td><td>Պահանջարկ՝ ${U.esc(E.wbsLabel(r.wbsId))}</td><td class="num">${U.num(r.qty, 2)}</td><td></td><td>${UI.userTag(r.by)}</td><td>${UI.status(r.status === 'closed' ? 'closed' : 'open')}</td></tr>`,
        ...st.prs.map((x) => `<tr><td>${U.dt(x.at)}</td><td class="code">${x.no}</td><td>Գնման հայտ</td><td class="num">${U.num(U.sum(x.lines.filter((l) => l.reqId === r.id), (l) => l.qty), 2)}</td><td></td><td>${UI.userTag(x.by)}</td><td>${UI.status(x.status)}</td></tr>`),
        ...st.pos.map((x) => { const l = x.lines.find((y) => y.materialId === r.materialId); return `<tr><td>${U.dt(x.at)}</td><td class="code">${x.no}</td><td>Գնման պատվեր · ${U.esc(x.supplier)}</td><td class="num">${U.num(l.qty, 2)}</td><td class="num">${UI.canMoney() ? U.num(l.price) + ' ֏/' + m.unit : ''}</td><td>${UI.userTag(x.by)}</td><td>${UI.status(x.status)}</td></tr>`; }),
        ...recs.map((x) => `<tr><td>${U.d(x.date)}</td><td class="code">${x.no}</td><td>Պահեստի մուտք</td><td class="num">${U.num(x.qty, 2)}</td><td class="num">${UI.canMoney() ? U.num(x.unitCost) : ''}</td><td>${UI.userTag(x.by)}</td><td>${UI.status('received')}</td></tr>`),
        ...iss.map((x) => `<tr><td>${U.d(x.date)}</td><td class="code">${x.no}</td><td>Ելք → ${U.esc(E.wbsLabel(x.wbsId))}</td><td class="num">${U.num(x.qty, 2)}</td><td class="num">${UI.canMoney() && x.status === 'approved' ? U.money(x.qty * x.unitCost) : ''}</td><td>${UI.userTag(x.by)}</td><td>${UI.status(x.status === 'approved' ? 'approved' : x.status)}</td></tr>`),
      ], { maxH: 480 })}</div></div>
      <p class="small muted">Ծախսագրումը կատարվում է ելքի պահին՝ միջին կշռված ինքնարժեքով։ Մուտքը (գնումը) նախագծի փաստացի ծախս չի համարվում, ուստի նույն նյութը կրկնակի չի հաշվառվում։</p>`;
    U.$('#trSel').onchange = (e) => ((this.traceId = e.target.value), App.render());
  },
  cat(body) {
    body.innerHTML = `<div class="page-actions"><span class="sp"></span>${UI.btn('+ Նոր նյութ', 'procurement', 'c', 'id="newMat"')}</div><div class="card"><div class="card-b flush">${UI.table(['Կոդ', 'Անվանում', 'Չափման միավոր', { t: 'Ստանդարտ գին', cls: 'num' }, 'Հիմնական մատակարար'], S.materials.map((m) => `<tr><td class="code">${m.code}</td><td>${U.esc(m.name)}</td><td>${m.unit}</td><td class="num">${U.num(m.price)} ֏</td><td>${U.esc(m.supplier)}</td></tr>`))}</div></div>`;
    U.$('#newMat').onclick = () =>
      U.modal({
        title: 'Նոր նյութ',
        body: `<form>${U.field('Անվանում', U.input('name', '', 'required'))}<div class="form-grid">${U.field('Չափման միավոր', U.select('unit', E.UNITS))}${U.field('Ստանդարտ գին (֏)', U.input('price', '', 'type="number" min="0"'))}</div>${U.field('Մատակարար', U.input('supplier'))}</form>`,
        onOk(v) {
          if (!v.name) return 'Լրացրեք անվանումը';
          if (S.materials.some((m) => m.name.toLowerCase() === v.name.toLowerCase())) return 'Այս նյութն արդեն կա տեղեկատուում';
          const m = { id: U.uid('m'), code: 'MAT-' + String(S.materials.length + 1).padStart(3, '0'), name: v.name, unit: v.unit, price: Number(v.price) || 0, supplier: v.supplier, lot: 1 };
          S.materials.push(m);
          E.audit('Material', m.id, 'CREATE', `Նոր նյութ ${m.code} ${m.name}`);
          UI.commit('Նյութը ավելացվեց');
        },
      });
  },
};

/* ================= WAREHOUSE ================= */
V.warehouse = {
  title: 'Պահեստ',
  group: 'Նյութեր',
  icon: 'box',
  mod: 'warehouse',
  tab: 'stock',
  render(el) {
    const p = E.project();
    const st = E.stock(p.id);
    const pending = E.movesOf(p.id).filter((m) => m.type === 'out' && m.status === 'pending');
    const short = E.shortages(p.id).filter((x) => x.gap > 0);
    const money = UI.canMoney() || E.can('warehouse', 'a');
    el.innerHTML = `
      <div class="grid g4" style="margin-bottom:16px">
        ${UI.kpi('Պահեստի արժեք', money ? U.mln(U.sum(Object.values(st), (s) => s.value)) : '🔒', 'Միջին կշռված ինքնարժեքով')}
        ${UI.kpi('Նյութերի անվանումներ', Object.values(st).filter((s) => s.qty > 0.001).length, S.warehouses.find((w) => w.projectId === p.id)?.name || '')}
        ${UI.kpi('Ելքի հայտեր սպասող', pending.length, 'Հաստատում է պահեստապետը', { color: pending.length ? 'var(--amber)' : '' })}
        ${UI.kpi('Պակասորդներ (30 օր)', short.length, short.map((x) => x.material.name).slice(0, 2).join(', '), { color: short.length ? 'var(--red)' : '' })}
      </div>
      ${UI.tabs([['stock', 'Մնացորդներ'], ['issues', `Ելքի հայտեր${pending.length ? ' · ' + pending.length : ''}`], ['moves', 'Շարժերի մատյան'], ['pva', 'Plan vs Actual օգտագործում']], this.tab, (k) => ((this.tab = k), App.render()))}
      <div id="wb"></div>`;
    this[this.tab](U.$('#wb'), p, st);
  },
  stock(body, p, st) {
    const oo = E.onOrder(p.id);
    const short = Object.fromEntries(E.shortages(p.id).map((x) => [x.material.id, x]));
    const money = UI.canMoney() || E.can('warehouse', 'a');
    const mats = S.materials.filter((m) => st[m.id] || oo[m.id] || short[m.id]);
    body.innerHTML = `
      <div class="page-actions"><div class="info" style="flex:1">Մնացորդը հաշվարկվում է միայն գրանցված շարժերից (մուտք − հաստատված ելք)։ Բացասական մնացորդ առաջացնող ելքը չի հաստատվում։</div>
        ${UI.btn('+ Մուտք (PO-ից)', 'warehouse', 'c', 'id="gr"')} ${UI.btn('+ Ելքի հայտ', 'warehouse', 'c', 'id="gi"', 'btn btn-primary')}</div>
      <div class="card"><div class="card-b flush">${UI.table(['Նյութ', { t: 'Մուտք', cls: 'num' }, { t: 'Ելք', cls: 'num' }, { t: 'Մնացորդ', cls: 'num' }, { t: 'Միջ. ինքնարժեք', cls: 'num' }, { t: 'Արժեք', cls: 'num' }, { t: 'Պատվիրված', cls: 'num' }, { t: '30 օրվա պահանջ', cls: 'num' }, 'Վիճակ'], mats.map((m) => {
        const s = st[m.id] || { qty: 0, inQty: 0, outQty: 0, avg: 0, value: 0 };
        const sh = short[m.id];
        return `<tr><td><span class="code">${m.code}</span> ${U.esc(m.name)}</td><td class="num">${U.num(s.inQty, 1)}</td><td class="num">${U.num(s.outQty, 1)}</td><td class="num"><b>${U.num(s.qty, 2)}</b> ${m.unit}</td>
          <td class="num">${money ? U.num(s.avg) : '🔒'}</td><td class="num">${money ? U.money(s.value) : '🔒'}</td><td class="num">${U.num(oo[m.id] || 0, 1)}</td><td class="num">${sh ? U.num(sh.need, 1) : '—'}</td>
          <td>${sh && sh.gap > 0 ? UI.chip(`Պակասորդ ${U.num(sh.gap, 0)} ${m.unit}`, 'red') : UI.chip('Բավարար', 'green')}</td></tr>`;
      }))}</div></div>`;
    U.$('#gr').onclick = () => this.receiptDialog(p);
    U.$('#gi').onclick = () => this.issueDialog(p);
  },
  receiptDialog(p, poId) {
    const open = S.pos.filter((po) => po.projectId === p.id).flatMap((po) => V.procurement.poRecv(po).filter((l) => l.rec < l.qty - 1e-6).map((l) => ({ po, l })));
    if (!open.length) return U.toast('Բաց գնման պատվերներ չկան', 'warn');
    const first = open.find((x) => x.po.id === poId) || open[0];
    const md = U.modal({
      title: 'Պահեստի մուտք (Goods Receipt)',
      body: `<form>${U.field('Գնման պատվեր / նյութ', U.select('key', open.map((x) => [x.po.id + '|' + x.l.materialId, `${x.po.no} · ${E.materialById(x.l.materialId).name} · մնացորդ ${U.num(x.l.qty - x.l.rec, 2)} ${E.materialById(x.l.materialId).unit}`]), first.po.id + '|' + first.l.materialId))}
        <div class="form-grid">${U.field('Ստացված քանակ', U.input('qty', U.round(first.l.qty - first.l.rec, 2), 'type="number" step="0.01" min="0"'))}${U.field('Ամսաթիվ', U.input('date', S.dataDate, `type="date" max="${S.dataDate}"`))}</div>
        <p class="small muted">Մուտքը ավելացնում է պահեստի մնացորդը, բայց <b>չի</b> գրանցվում որպես նախագծի ծախս։</p></form>`,
      okText: 'Գրանցել մուտքը',
      onOk(v) {
        const [pid2, mid] = v.key.split('|');
        const x = open.find((o) => o.po.id === pid2 && o.l.materialId === mid);
        const qty = Number(v.qty);
        if (!(qty > 0)) return 'Քանակը պետք է լինի դրական';
        if (qty > (x.l.qty - x.l.rec) * 1.05 + 1e-6) return `Ստացված քանակը գերազանցում է պատվերի մնացորդը (${U.num(x.l.qty - x.l.rec, 2)})`;
        const m = { id: U.uid('mv'), projectId: p.id, no: E.nextNo('GR', S.moves.filter((y) => y.projectId === p.id && y.type === 'in')), type: 'in', warehouseId: S.warehouses.find((w) => w.projectId === p.id)?.id, materialId: mid, qty, unitCost: x.l.price, date: v.date, poId: pid2, status: 'approved', by: S.currentUserId, at: Date.now(), approvedBy: S.currentUserId, approvedAt: Date.now() };
        S.moves.push(m);
        E.audit('Goods Receipt', m.id, 'CREATE', `${m.no}՝ ${E.materialById(mid).name} ${U.num(qty, 2)} (${x.po.no})`);
        UI.commit(`${m.no} գրանցվեց․ մնացորդը թարմացվեց`);
      },
    });
    return md;
  },
  issueDialog(p) {
    const st = E.stock(p.id);
    const md = U.modal({
      title: 'Ելքի հայտ (Warehouse Issue)',
      body: `<form>${U.field('Նյութ', U.select('materialId', S.materials.map((m) => [m.id, `${m.name} · մնացորդ ${U.num(st[m.id]?.qty || 0, 2)} ${m.unit}`]), 'm_b30'))}
        ${U.field('Աշխատանքային փաթեթ (ծախսագրում)', U.select('boqId', E.boqOf(p.id).filter((b) => b.approved).map((b) => [b.id, `${b.code} · ${b.desc}`]), 'b15'), 'Յուրաքանչյուր ելք կապվում է WBS փաթեթին և BOQ տողին')}
        <div class="form-grid">${U.field('Քանակ', U.input('qty', '', 'type="number" step="0.01" min="0" required'))}${U.field('Ամսաթիվ', U.input('date', S.dataDate, `type="date" max="${S.dataDate}"`))}</div>
        <p class="small muted">Հայտը կհաստատի պահեստապետը։ Հաստատման պահին ստուգվում է մնացորդը։</p></form>`,
      okText: 'Ներկայացնել',
      onOk(v) {
        const qty = Number(v.qty);
        if (!(qty > 0)) return 'Քանակը պետք է լինի դրական';
        const b = S.boq.find((x) => x.id === v.boqId);
        const req = S.reqs.find((r) => r.boqId === b.id && r.materialId === v.materialId) || S.reqs.find((r) => r.wbsId === b.wbsId && r.materialId === v.materialId);
        const m = { id: U.uid('mv'), projectId: p.id, no: E.nextNo('GI', S.moves.filter((y) => y.projectId === p.id && y.type === 'out')), type: 'out', warehouseId: S.warehouses.find((w) => w.projectId === p.id)?.id, materialId: v.materialId, qty, unitCost: 0, date: v.date, wbsId: b.wbsId, boqId: b.id, reqId: req?.id || null, status: 'pending', by: S.currentUserId, at: Date.now(), approvedBy: null, approvedAt: null };
        S.moves.push(m);
        E.audit('Warehouse Issue', m.id, 'SUBMIT', `${m.no}՝ ${E.materialById(v.materialId).name} ${U.num(qty, 2)} → ${E.wbsLabel(b.wbsId)}`);
        E.notify(E.usersWith(p, 'warehouse', 'a').map((x) => x.id), `Ելքի հայտ ${m.no} սպասում է հաստատման`, 'warehouse');
        V.warehouse.tab = 'issues';
        UI.commit(`${m.no} ներկայացվեց`);
      },
    });
    return md;
  },
  issues(body, p) {
    const pend = E.movesOf(p.id).filter((m) => m.type === 'out' && m.status !== 'approved').sort((a, b) => b.at - a.at);
    const st = E.stock(p.id);
    body.innerHTML = `
      <div class="page-actions"><span class="sp"></span>${UI.btn('+ Ելքի հայտ', 'warehouse', 'c', 'id="gi"', 'btn btn-primary')}</div>
      <div class="card"><div class="card-b flush">${UI.table(['N', 'Ամսաթիվ', 'Նյութ', { t: 'Քանակ', cls: 'num' }, { t: 'Մնացորդ', cls: 'num' }, 'Ծախսագրում (WBS)', 'Հայտատու', 'Կարգավիճակ', ''], pend.map((m) => {
        const mat = E.materialById(m.materialId);
        const bal = st[m.materialId]?.qty || 0;
        const ok = bal >= m.qty;
        return `<tr><td class="code">${m.no}</td><td>${U.d(m.date)}</td><td>${U.esc(mat.name)}</td><td class="num"><b>${U.num(m.qty, 2)}</b> ${mat.unit}</td><td class="num ${ok ? '' : 'neg'}">${U.num(bal, 2)}</td><td class="small">${U.esc(E.wbsLabel(m.wbsId))}</td><td>${UI.userTag(m.by)}</td><td>${UI.status(m.status)}${m.note ? `<div class="small">${U.esc(m.note)}</div>` : ''}</td>
          <td class="act">${m.status === 'pending' ? `${UI.btn('Հաստատել ելքը', 'warehouse', 'a', `data-ok="${m.id}"`, 'btn btn-sm btn-green')} ${UI.btn('Մերժել', 'warehouse', 'a', `data-no="${m.id}"`, 'btn btn-sm btn-red')}` : ''}</td></tr>`;
      }), { empty: 'Սպասող ելքի հայտեր չկան' })}</div></div>`;
    U.$('#gi').onclick = () => this.issueDialog(p);
    UI.on(body, '[data-ok]', 'click', (b) => {
      const m = S.moves.find((x) => x.id === b.dataset.ok);
      const s = E.stock(p.id)[m.materialId] || { qty: 0, avg: 0 };
      if (s.qty < m.qty - 1e-9) {
        E.audit('Warehouse Issue', m.id, 'BLOCKED', `${m.no}՝ մերժվեց ավտոմատ — բացասական մնացորդ (${U.num(s.qty, 2)} < ${U.num(m.qty, 2)})`);
        E.save();
        return U.modal({ title: 'Ելքը չի կարող հաստատվել', hideOk: true, body: `<div class="info bad">⛔ <span>Պահեստում առկա է <b>${U.num(s.qty, 2)} ${E.materialById(m.materialId).unit}</b>, իսկ հայտը՝ <b>${U.num(m.qty, 2)}</b>։ Հաստատումը կառաջացներ բացասական մնացորդ (${U.num(s.qty - m.qty, 2)}), ինչը թույլատրված չէ։ Նախ գրանցեք մուտք կամ նվազեցրեք քանակը։</span></div>` });
      }
      Object.assign(m, { status: 'approved', unitCost: U.round(s.avg, 2), approvedBy: S.currentUserId, approvedAt: Date.now() });
      E.audit('Warehouse Issue', m.id, 'APPROVE', `${m.no} հաստատվեց՝ ${E.materialById(m.materialId).name} ${U.num(m.qty, 2)} × ${U.num(m.unitCost)} ֏ → ${E.wbsLabel(m.wbsId)}`);
      E.notify([m.by], `Ելքը ${m.no} հաստատվեց`, 'warehouse');
      UI.commit(`${m.no} հաստատվեց և ծախսագրվեց WBS փաթեթին`);
    });
    UI.on(body, '[data-no]', 'click', (b) => {
      const m = S.moves.find((x) => x.id === b.dataset.no);
      U.modal({ title: 'Մերժել ելքը', body: `<form>${U.field('Պատճառ', U.input('why', '', 'required'))}</form>`, okText: 'Մերժել', onOk(v) {
        if (!v.why) return 'Նշեք պատճառը';
        Object.assign(m, { status: 'rejected', approvedBy: S.currentUserId, approvedAt: Date.now(), note: v.why });
        E.audit('Warehouse Issue', m.id, 'REJECT', `${m.no} մերժվեց (${v.why})`);
        E.notify([m.by], `Ելքը ${m.no} մերժվեց՝ ${v.why}`, 'warehouse');
        UI.commit('Մերժվեց', 'warn');
      } });
    });
  },
  moves(body, p) {
    const mf = this.mf || '';
    const list = E.movesOf(p.id).filter((m) => !mf || m.materialId === mf).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
    const money = UI.canMoney() || E.can('warehouse', 'a');
    body.innerHTML = `
      <div class="page-actions"><select id="mf"><option value="">Բոլոր նյութերը</option>${S.materials.map((m) => `<option value="${m.id}" ${mf === m.id ? 'selected' : ''}>${U.esc(m.name)}</option>`).join('')}</select><span class="small muted">${list.length} շարժ</span></div>
      <div class="card"><div class="card-b flush">${UI.table(['Ամսաթիվ', 'N', 'Տեսակ', 'Նյութ', { t: 'Քանակ', cls: 'num' }, { t: 'Միավոր արժեք', cls: 'num' }, 'Հիմք / ծախսագրում', 'Կարգավիճակ'], list.slice(0, 250).map((m) => {
        const mat = E.materialById(m.materialId);
        return `<tr><td>${U.d(m.date)}</td><td class="code">${m.no}</td><td>${m.type === 'in' ? UI.chip('Մուտք', 'green') : UI.chip('Ելք', 'blue')}</td><td>${U.esc(mat.name)}</td><td class="num">${m.type === 'in' ? '+' : '−'}${U.num(m.qty, 2)} ${mat.unit}</td><td class="num">${money && m.unitCost ? U.num(m.unitCost) : '—'}</td>
          <td class="small">${m.type === 'in' ? U.esc(S.pos.find((x) => x.id === m.poId)?.no || '') + ' · ' + U.esc(S.pos.find((x) => x.id === m.poId)?.supplier || '') : U.esc(E.wbsLabel(m.wbsId))}</td><td>${UI.status(m.status)}</td></tr>`;
      }), { maxH: 560 })}</div></div>`;
    U.$('#mf').onchange = (e) => ((this.mf = e.target.value), App.render());
  },
  pva(body, p) {
    const plan = E.materialPlan(p.id);
    const cum = E.cumApprovedQty(p.id);
    const issued = {};
    for (const m of E.issuesOf(p.id)) issued[m.wbsId + '|' + m.materialId] = (issued[m.wbsId + '|' + m.materialId] || 0) + m.qty;
    // planned for performed volume = approved progress × norm
    const earned = {};
    for (const b of E.boqOf(p.id)) for (const n of b.norms || []) earned[b.wbsId + '|' + n.materialId] = (earned[b.wbsId + '|' + n.materialId] || 0) + (cum[b.id] || 0) * n.rate;
    const keys = [...new Set([...Object.keys(plan), ...Object.keys(issued)])].sort();
    const money = UI.canMoney();
    body.innerHTML = `<div class="info" style="margin-bottom:12px">«Նորմատիվ՝ կատարվածի համար» = հաստատված կատարված ծավալ × նյութի ծախսի նորմա։ Դրա և փաստացի ելքի տարբերությունը ցույց է տալիս գերածախսը կամ խնայողությունը։</div>
      <div class="card"><div class="card-b flush">${UI.table(['WBS փաթեթ', 'Նյութ', { t: 'Պլան (ամբողջ BOQ)', cls: 'num' }, { t: 'Նորմատիվ՝ կատարվածի համար', cls: 'num' }, { t: 'Փաստացի ելք', cls: 'num' }, { t: 'Շեղում', cls: 'num' }, { t: 'Ծախսագրված արժեք', cls: 'num' }], keys.map((k) => {
        const [wid, mid] = k.split('|');
        const mat = E.materialById(mid);
        const e = earned[k] || 0, a = issued[k] || 0;
        const dv = e ? (a - e) / e : null;
        const val = U.sum(E.issuesOf(p.id).filter((m) => m.wbsId === wid && m.materialId === mid), (m) => m.qty * m.unitCost);
        return `<tr><td class="small">${U.esc(E.wbsLabel(wid))}</td><td>${U.esc(mat.name)}</td><td class="num">${U.num(plan[k] || 0, 1)} ${mat.unit}</td><td class="num">${U.num(e, 1)}</td><td class="num"><b>${U.num(a, 1)}</b></td><td class="num ${dv > 0.04 ? 'neg' : dv != null ? 'pos' : ''}">${dv == null ? '—' : (dv > 0 ? '+' : '') + U.num(dv * 100, 1) + '%'}</td><td class="num">${money ? U.money(val) : '🔒'}</td></tr>`;
      }))}</div></div>`;
  },
};

/* ================= DOCUMENTS ================= */
const DOC_TYPES = ['Գծագիր', 'Թույլտվություն', 'Պայմանագիր', 'Ակտ', 'Առաջարկ', 'Լուսանկար', 'Հաշվետվություն', 'Ֆինանսական', 'Այլ'];
V.docs = {
  title: 'Փաստաթղթեր',
  group: 'Համագործակցություն',
  icon: 'doc',
  mod: 'docs',
  render(el) {
    const p = E.project();
    const ft = this.ft || '';
    const fs = this.fs || '';
    const docs = E.docsOf(p.id).filter((d) => (!ft || d.type === ft) && (!fs || d.status === fs));
    const hidden = S.docs.filter((d) => d.projectId === p.id).length - E.docsOf(p.id).length;
    el.innerHTML = `
      <div class="page-actions">
        <div class="filters"><select id="ft"><option value="">Բոլոր տեսակները</option>${DOC_TYPES.map((t) => `<option ${t === ft ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <select id="fs"><option value="">Բոլոր կարգավիճակները</option>${['draft', 'pending', 'approved', 'rejected'].map((s) => `<option value="${s}" ${s === fs ? 'selected' : ''}>${UI.STATUS[s][0]}</option>`).join('')}</select></div>
        ${hidden > 0 ? `<span class="small muted">🔒 ${hidden} գաղտնի փաստաթուղթ թաքցված է Ձեր կազմակերպությունից</span>` : ''}
        <span class="sp"></span>${UI.btn('⬆ Վերբեռնել փաստաթուղթ', 'docs', 'c', 'id="up"', 'btn btn-primary')}</div>
      <div class="card"><div class="card-b flush">${UI.table(['Փաստաթուղթ', 'Տեսակ', 'Կապ', 'Տարբերակ', 'Հաստատման ընթացք', 'Կարգավիճակ'], docs.map((d) => {
        const last = d.versions[d.versions.length - 1];
        const links = [d.wbsId && E.wbsLabel(d.wbsId), d.activityId && S.activities.find((a) => a.id === d.activityId)?.code, d.taskId && '📌 ' + (S.tasks.find((t) => t.id === d.taskId)?.title || '')].filter(Boolean).join(' · ');
        return `<tr data-d="${d.id}" style="cursor:pointer"><td><b>${U.esc(d.title)}</b> ${d.confidential ? UI.chip('Գաղտնի · ' + E.org(p.ownerOrgId).short, 'violet') : ''}<div class="small muted">${U.esc(last.fileName)} · ${U.num(last.size / 1048576, 1)} ՄԲ</div></td><td>${U.esc(d.type)}</td><td class="small">${U.esc(links) || '—'}</td>
          <td>v${last.v} <span class="small muted">· ${U.d(new Date(last.at).toISOString().slice(0, 10))}</span></td>
          <td>${d.flow.length ? d.flow.map((s) => `<span class="chip chip-${s.decision === 'approved' ? 'green' : s.decision === 'rejected' ? 'red' : d.status === 'pending' && E.docCurrentStep(d) === s ? 'amber' : 'gray'}" title="${E.ROLES[s.role].hy}">${E.ROLES[s.role].name.split(' ').map((w) => w[0]).join('')}</span>`).join(' → ') : '<span class="muted small">առանց հաստատման</span>'}</td>
          <td>${UI.status(d.status)}${E.canDecideDoc(d) ? ' ' + UI.chip('Ձեր հերթն է', 'amber') : ''}</td></tr>`;
      }))}</div></div>`;
    U.$('#ft').onchange = (e) => ((this.ft = e.target.value), App.render());
    U.$('#fs').onchange = (e) => ((this.fs = e.target.value), App.render());
    U.$('#up').onclick = () => this.uploadDialog(p);
    UI.on(el, '[data-d]', 'click', (r) => this.docDialog(p, r.dataset.d));
  },
  readFile(file) {
    return new Promise((res) => {
      if (!file || file.size > 1.5 * 1048576) return res(null);
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = () => res(null);
      fr.readAsDataURL(file);
    });
  },
  flowFor(kind) {
    return kind === 'seq' ? [{ role: 'chief_eng' }, { role: 'pm' }] : kind === 'pm' ? [{ role: 'pm' }] : kind === 'ce' ? [{ role: 'chief_eng' }] : [];
  },
  uploadDialog(p) {
    const owner = E.isOwnerOrg(p);
    U.modal({
      title: 'Վերբեռնել փաստաթուղթ',
      wide: true,
      body: `<form class="form-grid">
        <div class="full">${U.field('Ֆայլ (PDF, Excel, լուսանկար…)', '<input type="file" name="file" accept=".pdf,.xls,.xlsx,.doc,.docx,.jpg,.jpeg,.png,.dwg,.zip" required>')}</div>
        <div class="full">${U.field('Անվանում', U.input('title', '', 'required'))}</div>
        ${U.field('Տեսակ', U.select('type', DOC_TYPES))}
        ${U.field('Հաստատման գործընթաց', U.select('flow', [['none', 'Առանց հաստատման'], ['ce', 'Պարզ՝ Գլխավոր ինժեներ'], ['pm', 'Պարզ՝ Նախագծի ղեկավար'], ['seq', 'Հերթական՝ Գլխ. ինժեներ → PM']], 'seq'))}
        ${U.field('Կապ WBS-ի հետ', U.select('wbsId', [['', '—'], ...E.wbsOptions(p.id)]))}
        ${U.field('Կապ Activity-ի հետ', U.select('activityId', [['', '—'], ...E.actsOf(p.id).map((a) => [a.id, `${a.code} ${a.name}`])]))}
        ${U.field('Կապ առաջադրանքի հետ', U.select('taskId', [['', '—'], ...E.tasksOf(p.id).map((t) => [t.id, t.title])]))}
        ${owner ? U.field(`Գաղտնի (միայն ${E.org(p.ownerOrgId).short})`, '<input type="checkbox" name="conf" style="width:20px">') : '<div></div>'}
      </form>`,
      okText: 'Վերբեռնել',
      onOk: (v, close) => {
        const file = v.file?.[0];
        if (!file) return 'Ընտրեք ֆայլ';
        if (file.size > 50 * 1048576) return 'Ֆայլը չափազանց մեծ է (առավելագույնը 50 ՄԲ դեմոյում)';
        this.readFile(file).then((data) => {
          const flow = this.flowFor(v.flow).map((s) => ({ ...s, userId: null, decision: null, at: null, comment: '' }));
          const d = { id: U.uid('d'), projectId: p.id, title: v.title || file.name, type: v.type, wbsId: v.wbsId || null, activityId: v.activityId || null, taskId: v.taskId || null, confidential: !!v.conf, versions: [{ v: 1, fileName: file.name, size: file.size, by: S.currentUserId, at: Date.now(), note: '', data }], status: flow.length ? 'pending' : 'draft', flow };
          S.docs.push(d);
          E.audit('Document', d.id, 'UPLOAD', `Վերբեռնվեց «${d.title}» v1${flow.length ? ' → ներկայացվեց հաստատման' : ''}`);
          if (flow.length) E.notify(E.usersWith(p, 'docs', 'v').filter((u) => E.roleIn(p, u) === flow[0].role).map((u) => u.id), `«${d.title}» սպասում է Ձեր հաստատմանը`, 'docs');
          UI.commit('Փաստաթուղթը վերբեռնվեց');
          close();
        });
        return false;
      },
    });
  },
  docDialog(p, id) {
    const d = S.docs.find((x) => x.id === id);
    const can = E.canDecideDoc(d);
    const step = E.docCurrentStep(d);
    const md = U.modal({
      title: d.title,
      wide: true,
      hideOk: true,
      body: `<div class="grid g2" style="gap:18px">
        <div>
          <div class="row" style="margin-bottom:10px">${UI.status(d.status)} ${UI.chip(d.type)} ${d.confidential ? UI.chip('Գաղտնի', 'violet') : ''}</div>
          <h3 style="margin-bottom:6px">Տարբերակներ</h3>
          <div class="list">${d.versions.slice().reverse().map((x) => `<div class="li"><b>v${x.v}</b><span class="sp t">${U.esc(x.fileName)}<div class="small muted">${U.esc(E.uname(x.by))} · ${U.dt(x.at)}${x.note ? ' · ' + U.esc(x.note) : ''}</div></span><button class="btn btn-sm" data-dl="${x.v}">⬇</button></div>`).join('')}</div>
          ${E.can('docs', 'c') ? `<div class="mt"><label class="field"><span>Նոր տարբերակ</span><input type="file" id="nv"></label><input id="nvNote" placeholder="Փոփոխության նկարագրություն" style="width:100%"><p class="small muted">Նոր տարբերակը չի ջնջում նախորդը։ Հաստատման գործընթացը կվերսկսվի։</p></div>` : ''}
        </div>
        <div>
          <h3 style="margin-bottom:6px">Հաստատման պատմություն</h3>
          ${d.flow.length ? `<div class="timeline">${d.flow.map((s, i) => `<div class="ev ${s.decision === 'approved' ? 'ok' : s.decision === 'rejected' ? 'bad' : 'wait'}"><b>Քայլ ${i + 1}՝ ${E.ROLES[s.role].hy}</b><div class="small">${s.decision ? `${s.decision === 'approved' ? '✓ Հաստատված' : '✕ Մերժված'} · ${U.esc(E.uname(s.userId))} · ${U.dt(s.at)}` : d.status === 'pending' && step === s ? 'Սպասում է որոշման' : 'Սպասում է նախորդ քայլին'}</div>${s.comment ? `<div class="small muted">«${U.esc(s.comment)}»</div>` : ''}</div>`).join('')}</div>` : '<p class="small muted">Այս փաստաթուղթը հաստատման գործընթաց չունի։</p>'}
          ${can ? `<div class="mt">${U.field('Մեկնաբանություն', '<input id="dcm">')}<div class="row"><button class="btn btn-green" id="dok">✓ Հաստատել</button><button class="btn btn-red" id="dno">✕ Մերժել</button></div></div>` : ''}
          ${d.status === 'draft' && E.can('docs', 's') ? `<div class="mt">${U.field('Ներկայացնել հաստատման', U.select('fl', [['seq', 'Գլխ. ինժեներ → PM'], ['ce', 'Գլխավոր ինժեներ'], ['pm', 'PM']]).replace('name="fl"', 'id="fl"'))}<button class="btn btn-primary" id="dsub">Ներկայացնել</button></div>` : ''}
          ${d.status === 'rejected' ? '<div class="info bad mt">Մերժված փաստաթուղթը չի ցուցադրվում որպես հաստատված։ Վերբեռնեք ուղղված տարբերակ՝ գործընթացը վերսկսելու համար։</div>' : ''}
        </div></div>`,
    });
    UI.on(md.wrap, '[data-dl]', 'click', (b) => {
      if (!E.can('docs', 'v')) return;
      const ver = d.versions.find((x) => String(x.v) === b.dataset.dl);
      if (ver.data) {
        const a = document.createElement('a');
        a.href = ver.data;
        a.download = ver.fileName;
        a.click();
      } else U.download(new Blob([`Exact PM demo\n${d.title}\n${ver.fileName} (v${ver.v})\nԴեմո տվյալ․ իրական ֆայլը վերբեռնված չէ։`], { type: 'text/plain' }), ver.fileName.replace(/\.[^.]+$/, '') + '_demo.txt');
      E.audit('Document', d.id, 'DOWNLOAD', `Ներբեռնվեց «${d.title}» v${ver.v}`);
      E.save();
    });
    const decide = (ok) => {
      const s = E.docCurrentStep(d);
      Object.assign(s, { decision: ok ? 'approved' : 'rejected', userId: S.currentUserId, at: Date.now(), comment: U.$('#dcm', md.wrap).value.trim() });
      if (!ok) d.status = 'rejected';
      else if (!E.docCurrentStep(d)) d.status = 'approved';
      const next = E.docCurrentStep(d);
      E.audit('Document', d.id, ok ? 'APPROVE' : 'REJECT', `«${d.title}» v${d.versions.length}՝ ${ok ? 'հաստատվեց' : 'մերժվեց'} (${E.ROLES[s.role].hy})`);
      if (ok && next) E.notify(p.members.filter((m) => m.role === next.role).map((m) => m.userId), `«${d.title}» սպասում է Ձեր հաստատմանը`, 'docs');
      E.notify([d.versions[d.versions.length - 1].by], `«${d.title}» ${ok ? (next ? 'անցավ հաջորդ քայլ' : 'հաստատվեց') : 'մերժվեց'}`, 'docs');
      md.close();
      UI.commit(ok ? (next ? 'Հաստատվեց․ փոխանցվեց հաջորդ քայլին' : 'Փաստաթուղթը հաստատվեց') : 'Փաստաթուղթը մերժվեց', ok ? 'ok' : 'warn');
    };
    U.$('#dok', md.wrap)?.addEventListener('click', () => decide(true));
    U.$('#dno', md.wrap)?.addEventListener('click', () => decide(false));
    U.$('#dsub', md.wrap)?.addEventListener('click', () => {
      d.flow = this.flowFor(U.$('#fl', md.wrap).value).map((s) => ({ ...s, userId: null, decision: null, at: null, comment: '' }));
      d.status = 'pending';
      E.audit('Document', d.id, 'SUBMIT', `«${d.title}» ներկայացվեց հաստատման`);
      md.close();
      UI.commit('Ներկայացվեց հաստատման');
    });
    U.$('#nv', md.wrap)?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const data = await this.readFile(file);
      const v = d.versions.length + 1;
      d.versions.push({ v, fileName: file.name, size: file.size, by: S.currentUserId, at: Date.now(), note: U.$('#nvNote', md.wrap).value.trim(), data });
      if (d.flow.length) {
        d.flow.forEach((s) => Object.assign(s, { decision: null, userId: null, at: null, comment: '' }));
        d.status = 'pending';
      }
      E.audit('Document', d.id, 'VERSION', `«${d.title}»՝ վերբեռնվեց v${v} (նախորդ տարբերակները պահպանված են)`);
      md.close();
      UI.commit(`Վերբեռնվեց v${v}`);
      this.docDialog(p, d.id);
    });
  },
};
