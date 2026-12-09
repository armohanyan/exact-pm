/* Exact PM — tasks & meetings, budget & cost, progress */
'use strict';

/* ================= TASKS ================= */
const TASK_COLS = [
  ['open', 'Open · Բաց', '#2563eb'],
  ['in_progress', 'In Progress · Ընթացքում', '#7044d8'],
  ['blocked', 'Blocked · Արգելափակված', '#d93636'],
  ['done', 'Completed · Ավարտված', '#12925a'],
];
const PRIO = { high: ['Բարձր', 'red'], normal: ['Միջին', 'gray'], low: ['Ցածր', 'gray'] };

V.tasks = {
  title: 'Առաջադրանքներ',
  group: 'Իրականացում',
  icon: 'tasks',
  mod: 'tasks',
  tab: 'board',
  f: { who: '', overdue: false, wbs: '' },
  canMove(t) {
    return E.can('tasks', 'e') || t.assigneeId === S.currentUserId;
  },
  render(el) {
    const p = E.project();
    const f = this.f;
    let list = E.tasksOf(p.id);
    if (f.who === 'me') list = list.filter((t) => t.assigneeId === S.currentUserId);
    else if (f.who) list = list.filter((t) => t.assigneeId === f.who);
    if (f.overdue) list = list.filter((t) => t.status !== 'done' && t.due && t.due < S.dataDate);
    if (f.wbs) {
      const set = new Set([f.wbs, ...E.wbsDescendants(p.id, f.wbs)]);
      list = list.filter((t) => set.has(t.wbsId));
    }
    const overdueN = E.overdueTasks(p.id).length;
    el.innerHTML = `
      ${UI.tabs([['board', 'Kanban'], ['list', 'Ցանկ'], ['meetings', `Ժողովներ և որոշումներ (${S.meetings.filter((m) => m.projectId === p.id).length})`]], this.tab, (k) => ((this.tab = k), App.render()))}
      <div class="page-actions">
        <div class="filters">
          <select id="fWho"><option value="">Բոլոր պատասխանատուները</option><option value="me" ${f.who === 'me' ? 'selected' : ''}>Միայն իմը</option>${UI.userOptions(p).map(([id, n]) => `<option value="${id}" ${f.who === id ? 'selected' : ''}>${U.esc(n)}</option>`).join('')}</select>
          <select id="fWbs"><option value="">Ամբողջ WBS</option>${E.wbsOptions(p.id).map(([id, n]) => `<option value="${id}" ${f.wbs === id ? 'selected' : ''}>${U.esc(n)}</option>`).join('')}</select>
          <label class="row small"><input type="checkbox" id="fOver" ${f.overdue ? 'checked' : ''}> Միայն ժամկետանց ${overdueN ? UI.chip(overdueN, 'red') : ''}</label>
        </div>
        <span class="sp"></span>
        ${this.tab === 'meetings' ? UI.btn('+ Ժողովի արձանագրություն', 'tasks', 'c', 'id="newMeet"', 'btn btn-primary') : UI.btn('+ Նոր առաջադրանք', 'tasks', 'c', 'id="newTask"', 'btn btn-primary')}
      </div>
      <div id="tbody"></div>`;
    const body = U.$('#tbody');
    if (this.tab === 'board') this.board(body, list);
    else if (this.tab === 'list') this.list(body, list);
    else this.meetings(body, p);
    U.$('#fWho').onchange = (e) => ((f.who = e.target.value), App.render());
    U.$('#fWbs').onchange = (e) => ((f.wbs = e.target.value), App.render());
    U.$('#fOver').onchange = (e) => ((f.overdue = e.target.checked), App.render());
    U.$('#newTask')?.addEventListener('click', () => this.taskDialog(p, null));
    U.$('#newMeet')?.addEventListener('click', () => this.meetingDialog(p));
  },
  card(t) {
    const over = t.status !== 'done' && t.due && t.due < S.dataDate;
    const act = t.activityId ? S.activities.find((a) => a.id === t.activityId) : null;
    return `<div class="kcard ${over ? 'overdue' : ''}" draggable="true" data-t="${t.id}">
      <div class="t">${U.esc(t.title)}</div>
      <div class="meta">${UI.avatar(t.assigneeId, 20)}<span class="${over ? 'neg' : ''}">📅 ${U.d(t.due)}</span>${t.priority === 'high' ? UI.chip('Բարձր', 'red') : ''}
        ${act ? `<span class="chip">${act.code}</span>` : t.wbsId ? `<span class="chip">${S.wbs.find((w) => w.id === t.wbsId)?.code}</span>` : ''}
        ${t.comments.length ? `<span>💬 ${t.comments.length}</span>` : ''}${t.meetingId ? '<span title="Ժողովի որոշում">🗣</span>' : ''}</div></div>`;
  },
  board(body, list) {
    body.innerHTML = `<div class="kanban">${TASK_COLS.map(([k, l, c]) => {
      const items = list.filter((t) => t.status === k).sort((a, b) => (a.due || '').localeCompare(b.due || ''));
      return `<div class="kcol" data-col="${k}"><div class="kcol-h"><span class="org-dot" style="background:${c}"></span>${l}<span class="sp" style="flex:1"></span><span class="chip">${items.length}</span></div>${items.map((t) => this.card(t)).join('')}</div>`;
    }).join('')}</div>`;
    const p = E.project();
    UI.on(body, '[data-t]', 'click', (c) => this.taskDialog(p, c.dataset.t));
    UI.on(body, '[data-t]', 'dragstart', (c, e) => e.dataTransfer.setData('text/plain', c.dataset.t));
    UI.on(body, '[data-col]', 'dragover', (c, e) => (e.preventDefault(), c.classList.add('drop')));
    UI.on(body, '[data-col]', 'dragleave', (c) => c.classList.remove('drop'));
    UI.on(body, '[data-col]', 'drop', (c, e) => {
      e.preventDefault();
      const t = S.tasks.find((x) => x.id === e.dataTransfer.getData('text/plain'));
      if (t) this.setStatus(t, c.dataset.col);
    });
  },
  setStatus(t, st) {
    if (t.status === st) return;
    if (!this.canMove(t)) return U.toast('Կարգավիճակը կարող է փոխել պատասխանատուն կամ խմբագրման իրավունք ունեցողը', 'err');
    const old = t.status;
    t.status = st;
    t.history.push({ at: Date.now(), by: S.currentUserId, text: `Կարգավիճակ՝ ${UI.STATUS[old][0]} → ${UI.STATUS[st][0]}` });
    E.audit('Task', t.id, 'STATUS', `«${t.title}»՝ ${UI.STATUS[old][0]} → ${UI.STATUS[st][0]}`);
    E.notify([t.assigneeId, t.createdBy], `«${t.title}» → ${UI.STATUS[st][0]}`, 'tasks');
    UI.commit('Կարգավիճակը փոխվեց');
  },
  list(body, list) {
    const p = E.project();
    body.innerHTML = `<div class="card"><div class="card-b flush">${UI.table(['Առաջադրանք', 'Պատասխանատու', 'Վերջնաժամկետ', 'Կարգավիճակ', 'Առաջնահերթություն', 'Կապ'], list
      .sort((a, b) => (a.due || '').localeCompare(b.due || ''))
      .map((t) => {
        const over = t.status !== 'done' && t.due < S.dataDate;
        return `<tr data-t="${t.id}" style="cursor:pointer"><td><b>${U.esc(t.title)}</b>${t.meetingId ? ' <span title="Ժողովի որոշում">🗣</span>' : ''}</td><td>${UI.userTag(t.assigneeId)}</td><td class="${over ? 'neg' : ''}">${U.d(t.due)}${over ? ' · ժամկետանց' : ''}</td><td>${UI.status(t.status)}</td><td>${UI.chip(...PRIO[t.priority])}</td><td class="small">${t.activityId ? S.activities.find((a) => a.id === t.activityId)?.code : ''} ${t.wbsId ? E.wbsLabel(t.wbsId) : ''}</td></tr>`;
      }))}</div></div>`;
    UI.on(body, '[data-t]', 'click', (r) => this.taskDialog(p, r.dataset.t));
  },
  meetings(body, p) {
    const ms = S.meetings.filter((m) => m.projectId === p.id).sort((a, b) => b.date.localeCompare(a.date));
    body.innerHTML = ms
      .map((m) => {
        const ts = S.tasks.filter((t) => t.meetingId === m.id);
        return `<div class="card" style="margin-bottom:14px"><div class="card-h"><h2>${U.esc(m.title)}</h2><span class="sp"></span><span class="muted small">${U.d(m.date)}</span></div><div class="card-b">
          <div class="row small" style="margin-bottom:8px">Մասնակիցներ՝ ${m.attendees.map((u) => UI.avatar(u, 22)).join('')}</div>
          <p style="margin:0 0 10px">${U.esc(m.notes)}</p>
          <h3 style="font-size:13px;margin-bottom:4px">Որոշումներ → առաջադրանքներ</h3>
          ${UI.table(['Որոշում', 'Պատասխանատու', 'Ժամկետ', 'Կարգավիճակ'], ts.map((t) => `<tr data-t="${t.id}" style="cursor:pointer"><td>${U.esc(t.title)}</td><td>${UI.userTag(t.assigneeId)}</td><td class="${t.status !== 'done' && t.due < S.dataDate ? 'neg' : ''}">${U.d(t.due)}</td><td>${UI.status(t.status)}</td></tr>`))}
        </div></div>`;
      })
      .join('') || '<div class="empty card">Ժողովներ չկան</div>';
    UI.on(body, '[data-t]', 'click', (r) => this.taskDialog(p, r.dataset.t));
  },
  taskDialog(p, id) {
    const t = id ? S.tasks.find((x) => x.id === id) : null;
    const canEdit = t ? E.can('tasks', 'e') || t.assigneeId === S.currentUserId : E.can('tasks', 'c');
    const dis = canEdit ? '' : 'disabled';
    const md = U.modal({
      title: t ? 'Առաջադրանք' : 'Նոր առաջադրանք',
      wide: !!t,
      hideOk: !canEdit,
      body: `<form class="form-grid">
        <div class="full">${U.field('Վերնագիր', U.input('title', t?.title || '', 'required ' + dis))}</div>
        <div class="full">${U.field('Նկարագրություն', `<textarea name="desc" ${dis}>${U.esc(t?.desc || '')}</textarea>`)}</div>
        ${U.field('Պատասխանատու', U.select('assigneeId', UI.userOptions(p), t?.assigneeId || '', dis))}
        ${U.field('Վերջնաժամկետ', U.input('due', t?.due || U.addDays(S.dataDate, 7), 'type="date" required ' + dis))}
        ${U.field('Կարգավիճակ', U.select('status', TASK_COLS.map(([k, l]) => [k, l]), t?.status || 'open', dis))}
        ${U.field('Առաջնահերթություն', U.select('priority', Object.entries(PRIO).map(([k, v]) => [k, v[0]]), t?.priority || 'normal', dis))}
        ${U.field('WBS', U.select('wbsId', [['', '— Ամբողջ նախագիծ —'], ...E.wbsOptions(p.id)], t?.wbsId || '', dis))}
        ${U.field('Activity', U.select('activityId', [['', '—'], ...E.actsOf(p.id).map((a) => [a.id, `${a.code} ${a.name}`])], t?.activityId || '', dis))}
        ${t ? `<div class="full">
          <div class="grid g2" style="gap:16px">
            <div><h3 style="margin-bottom:6px">Մեկնաբանություններ</h3>
              <div class="list">${t.comments.map((c) => `<div class="li" style="align-items:flex-start">${UI.avatar(c.by, 24)}<div class="sp"><b class="small">${U.esc(E.uname(c.by))}</b> <span class="small muted">${U.dt(c.at)}</span><div>${U.esc(c.text)}</div></div></div>`).join('') || '<div class="small muted">Մեկնաբանություններ չկան</div>'}</div>
              <div class="row mt"><input id="cmt" placeholder="Գրել մեկնաբանություն…" style="flex:1"><button type="button" class="btn" id="addCmt">Ուղարկել</button></div>
              <h3 style="margin:14px 0 6px">Կցված ֆայլեր</h3>
              <div class="list">${t.files.map((f) => `<div class="li">📎<span class="sp t">${U.esc(f.name)}</span><span class="small muted">${U.num(f.size / 1024, 0)} ԿԲ · ${U.esc(E.uname(f.by))}</span></div>`).join('') || '<div class="small muted">Ֆայլեր չկան</div>'}</div>
              <input type="file" id="tFile" class="mt" multiple>
            </div>
            <div><h3 style="margin-bottom:6px">Պատմություն</h3><div class="timeline">${t.history.slice().reverse().map((h) => `<div class="ev"><b class="small">${U.esc(E.uname(h.by))}</b> <span class="small muted">${U.dt(h.at)}</span><div class="small">${U.esc(h.text)}</div></div>`).join('')}</div>
              ${t.meetingId ? `<div class="info mt">🗣 Որոշում ժողովից՝ ${U.esc(S.meetings.find((m) => m.id === t.meetingId)?.title)}</div>` : ''}</div>
          </div></div>` : ''}
      </form>`,
      onOk: (v) => {
        if (!v.title) return 'Լրացրեք վերնագիրը';
        if (!v.assigneeId) return 'Յուրաքանչյուր առաջադրանք պետք է ունենա պատասխանատու';
        if (!v.due) return 'Նշեք վերջնաժամկետը';
        const u = E.user();
        if (t) {
          const ch = [];
          for (const [k, l] of [['title', 'վերնագիր'], ['assigneeId', 'պատասխանատու'], ['due', 'ժամկետ'], ['status', 'կարգավիճակ'], ['priority', 'առաջնահերթություն']])
            if ((t[k] || '') !== (v[k] || '')) ch.push(k === 'assigneeId' ? `պատասխանատու → ${E.uname(v[k])}` : k === 'status' ? `կարգավիճակ → ${UI.STATUS[v[k]][0]}` : k === 'due' ? `ժամկետ → ${U.d(v[k])}` : l);
          if (v.assigneeId !== t.assigneeId) E.notify([v.assigneeId], `Ձեզ նշանակվել է առաջադրանք՝ «${v.title}»`, 'tasks');
          Object.assign(t, { title: v.title, desc: v.desc, assigneeId: v.assigneeId, due: v.due, status: v.status, priority: v.priority, wbsId: v.wbsId || null, activityId: v.activityId || null });
          if (ch.length) {
            t.history.push({ at: Date.now(), by: u.id, text: 'Փոփոխություն՝ ' + ch.join(', ') });
            E.audit('Task', t.id, 'EDIT', `«${t.title}»՝ ${ch.join(', ')}`);
          }
        } else {
          const nt = { id: U.uid('t'), projectId: p.id, title: v.title, desc: v.desc, assigneeId: v.assigneeId, due: v.due, status: v.status, priority: v.priority, wbsId: v.wbsId || null, activityId: v.activityId || null, meetingId: null, createdBy: u.id, at: Date.now(), comments: [], files: [], history: [{ at: Date.now(), by: u.id, text: 'Ստեղծվել է' }] };
          S.tasks.push(nt);
          E.audit('Task', nt.id, 'CREATE', `Ստեղծվեց առաջադրանք «${v.title}» → ${E.uname(v.assigneeId)}`);
          E.notify([v.assigneeId], `Ձեզ նշանակվել է առաջադրանք՝ «${v.title}»`, 'tasks');
        }
        UI.commit('Առաջադրանքը պահպանվեց');
      },
    });
    if (!t) return;
    U.$('#addCmt', md.wrap)?.addEventListener('click', () => {
      const text = U.$('#cmt', md.wrap).value.trim();
      if (!text) return;
      t.comments.push({ id: U.uid('c'), by: S.currentUserId, at: Date.now(), text });
      t.history.push({ at: Date.now(), by: S.currentUserId, text: 'Ավելացվեց մեկնաբանություն' });
      E.notify([t.assigneeId, t.createdBy], `${E.user().name}-ը մեկնաբանեց «${t.title}»`, 'tasks');
      E.save();
      md.close();
      App.render();
      this.taskDialog(p, t.id);
    });
    U.$('#tFile', md.wrap)?.addEventListener('change', (e) => {
      for (const f of e.target.files) t.files.push({ name: f.name, size: f.size, by: S.currentUserId, at: Date.now() });
      t.history.push({ at: Date.now(), by: S.currentUserId, text: `Կցվեց ${e.target.files.length} ֆայլ` });
      E.audit('Task', t.id, 'ATTACH', `«${t.title}»՝ կցվեց ֆայլ`);
      E.save();
      md.close();
      this.taskDialog(p, t.id);
    });
  },
  meetingDialog(p) {
    const opts = UI.userOptions(p);
    const row = () => `<div class="row dec" style="margin-bottom:8px;flex-wrap:nowrap"><input placeholder="Որոշում / առաջադրանք" style="flex:2" data-k="title"><select data-k="who" style="flex:1">${opts.map(([id, n]) => `<option value="${id}">${U.esc(n)}</option>`).join('')}</select><input type="date" data-k="due" value="${U.addDays(S.dataDate, 7)}" style="width:150px"></div>`;
    const md = U.modal({
      title: 'Ժողովի արձանագրություն',
      wide: true,
      okText: 'Պահպանել և ստեղծել առաջադրանքներ',
      body: `<form>${U.field('Վերնագիր', U.input('title', `Շաբաթական կոորդինացիոն ժողով #${S.meetings.filter((m) => m.projectId === p.id).length + 35}`))}
        <div class="form-grid">${U.field('Ամսաթիվ', U.input('date', S.dataDate, 'type="date"'))}${U.field('Մասնակիցներ', `<select name="att" multiple size="4">${opts.map(([id, n]) => `<option value="${id}" selected>${U.esc(n)}</option>`).join('')}</select>`)}</div>
        ${U.field('Քննարկում / նշումներ', '<textarea name="notes"></textarea>')}
        <h3 style="margin:4px 0 8px">Որոշումներ (յուրաքանչյուրը դառնում է առաջադրանք՝ պատասխանատուով և ժամկետով)</h3>
        <div id="decs">${row()}${row()}</div><button type="button" class="btn btn-sm" id="addDec">+ Որոշում</button></form>`,
      onOk: (v, close, wrap) => {
        const decs = U.$$('.dec', wrap).map((r) => Object.fromEntries(U.$$('[data-k]', r).map((i) => [i.dataset.k, i.value.trim()]))).filter((d) => d.title);
        if (!v.title) return 'Լրացրեք վերնագիրը';
        if (!decs.length) return 'Ավելացրեք առնվազն մեկ որոշում';
        const u = E.user();
        const m = { id: U.uid('mt'), projectId: p.id, date: v.date, title: v.title, attendees: v.att, notes: v.notes };
        S.meetings.push(m);
        for (const d of decs) {
          S.tasks.push({ id: U.uid('t'), projectId: p.id, title: d.title, desc: '', assigneeId: d.who, due: d.due, status: 'open', priority: 'normal', wbsId: null, activityId: null, meetingId: m.id, createdBy: u.id, at: Date.now(), comments: [], files: [], history: [{ at: Date.now(), by: u.id, text: `Ստեղծվել է ժողովի որոշումից (${v.title})` }] });
          E.notify([d.who], `Ժողովի որոշում՝ «${d.title}» — ժամկետ ${U.d(d.due)}`, 'tasks');
        }
        E.audit('Meeting', m.id, 'CREATE', `${v.title}՝ ${decs.length} որոշում → առաջադրանքներ`);
        UI.commit(`Ստեղծվեց ${decs.length} առաջադրանք ժողովի որոշումներից`);
      },
    });
    U.$('#addDec', md.wrap).onclick = () => U.$('#decs', md.wrap).insertAdjacentHTML('beforeend', row());
  },
};

/* ================= COST & BUDGET ================= */
E.RATES = { AMD: 1, USD: 386.5, EUR: 452.1 };
V.cost = {
  title: 'Բյուջե և ծախսեր',
  group: 'Իրականացում',
  icon: 'money',
  mod: 'cost',
  tab: 'bva',
  render(el) {
    const p = E.project();
    const ev = E.evm(p.id);
    const cb = E.costBaseline(p.id);
    const owner = E.isOwnerOrg(p);
    const lines = E.actualLines(p.id, { includeInternal: true });
    const AC = U.sum(lines.filter((l) => !l.ref.internal), (l) => l.amount);
    const internal = U.sum(lines.filter((l) => l.ref.internal), (l) => l.amount);
    const currentApproved = U.sum(E.boqOf(p.id), E.boqApprovedAmount);
    el.innerHTML = `
      <div class="grid g4" style="margin-bottom:16px">
        ${UI.kpi('Cost Baseline (BAC)', cb ? U.mln(cb.total) : '—', cb ? `#${cb.no} · ${U.d(new Date(cb.at).toISOString().slice(0, 10))} · ${U.esc(E.uname(cb.by))}` : 'Չի հաստատվել')}
        ${UI.kpi('Ընթացիկ հաստատված BOQ', U.mln(currentApproved), cb && currentApproved !== cb.total ? `<span class="neg">Δ ${U.mln(currentApproved - cb.total)} baseline-ից</span>` : 'Համընկնում է baseline-ի հետ')}
        ${UI.kpi('Փաստացի ծախսեր (AC)', U.mln(AC), `${cb ? U.pct(AC / cb.total) + ' բյուջեից' : ''}${owner && internal ? ` · + ${U.mln(internal)} ներքին` : ''}`)}
        ${UI.kpi('CPI / EAC', `${U.ratio(ev.CPI)}`, `EAC՝ ${U.mln(ev.EAC)} · CV՝ ${U.mln(ev.CV)}`, { color: ev.CPI && ev.CPI < 1 ? 'var(--red)' : 'var(--green)' })}
      </div>
      ${UI.tabs([['bva', 'Budget vs Actual'], ['tx', 'Ծախսային գործարքներ'], ['period', 'Ըստ ժամանակաշրջանի'], ['baseline', 'Cost Baseline']], this.tab, (k) => ((this.tab = k), App.render()))}
      <div id="cbody"></div>`;
    const body = U.$('#cbody');
    this[this.tab](body, p, cb, ev);
  },
  bva(body, p, cb) {
    const owner = E.isOwnerOrg(p);
    const codes = E.costCodesOf(p.id).filter((c) => !c.internal || owner);
    const lines = E.actualLines(p.id, { includeInternal: owner });
    const cum = E.cumApprovedQty(p.id);
    const evBy = {};
    if (cb) for (const [bid, v] of Object.entries(cb.byBoq)) { const b = S.boq.find((x) => x.id === bid); if (b) evBy[b.costCodeId] = (evBy[b.costCodeId] || 0) + (v.qty ? v.amount * Math.min(1, (cum[bid] || 0) / v.qty) : 0); }
    const curBy = U.groupBy(E.boqOf(p.id), (b) => b.costCodeId);
    const acBy = {};
    for (const l of lines) acBy[l.costCodeId] = (acBy[l.costCodeId] || 0) + l.amount;
    const T = { base: 0, cur: 0, ev: 0, ac: 0 };
    const rows = codes.map((c) => {
      const base = cb?.byCode[c.id] || 0;
      const cur = U.sum(curBy[c.id] || [], E.boqApprovedAmount);
      const ev = evBy[c.id] || 0;
      const ac = acBy[c.id] || 0;
      T.base += base; T.cur += cur; T.ev += ev; T.ac += ac;
      const cv = ev - ac;
      return `<tr><td><span class="code">${c.code}</span> ${U.esc(c.name)} ${c.internal ? UI.chip('Ներքին · միայն ' + E.org(p.ownerOrgId).short, 'violet') : ''}</td><td class="num">${U.money(base)}</td><td class="num">${U.money(cur)}${cur !== base ? `<div class="small neg">Δ ${U.num(cur - base)}</div>` : ''}</td><td class="num">${U.money(ev)}</td><td class="num">${U.money(ac)}</td><td class="num ${cv < 0 ? 'neg' : 'pos'}">${ac || ev ? U.money(cv) : '—'}</td><td class="num">${U.money(base - ac)}</td><td style="min-width:110px">${base ? U.bar(ac / base, ac > ev * 1.05 ? 'red' : ac > ev ? 'amber' : 'green') + `<span class="small muted">${U.pct(ac / base, 0)}</span>` : ''}</td></tr>`;
    });
    body.innerHTML = `
      <div class="page-actions"><div class="info" style="flex:1">ℹ <span>Ամփոփումը կատարվում է ըստ <b>Cost Code</b> կառուցվածքի։ Փաստացի ծախսը = ֆինանսական գործարքներ + պահեստից ելքագրված նյութ։ <b>Պահեստի մուտքը (գնումը) ծախս չի համարվում</b>, ուստի նույն նյութը կրկնակի չի հաշվառվում։</span></div>
      ${UI.btn('⬇ Excel', 'cost', 'x', 'id="xls"')}</div>
      <div class="card"><div class="card-b flush">${UI.table(['Cost Code', { t: 'Baseline բյուջե', cls: 'num' }, { t: 'Ընթացիկ հաստ.', cls: 'num' }, { t: 'Կատարված (EV)', cls: 'num' }, { t: 'Փաստացի (AC)', cls: 'num' }, { t: 'Շեղում CV', cls: 'num' }, { t: 'Մնացորդ', cls: 'num' }, 'Ծախսված'], rows, {
        foot: `<tr><td>Ընդամենը</td><td class="num">${U.money(T.base)}</td><td class="num">${U.money(T.cur)}</td><td class="num">${U.money(T.ev)}</td><td class="num">${U.money(T.ac)}</td><td class="num ${T.ev - T.ac < 0 ? 'neg' : 'pos'}">${U.money(T.ev - T.ac)}</td><td class="num">${U.money(T.base - T.ac)}</td><td></td></tr>`,
      })}</div></div>
      <div class="card mt"><div class="card-h"><h2>Budget vs Actual — ըստ Cost Code</h2></div><div class="card-b">${U.chartBars({
        items: codes.filter((c) => (cb?.byCode[c.id] || 0) + (acBy[c.id] || 0) > 0).map((c) => ({ label: c.code, values: [cb?.byCode[c.id] || 0, evBy[c.id] || 0, acBy[c.id] || 0] })),
        series: [{ name: 'Բյուջե', color: '#cbd5e1' }, { name: 'EV', color: '#2563eb' }, { name: 'AC', color: '#e88a0c' }],
      })}</div></div>`;
    U.$('#xls').onclick = () => {
      const rowsX = [['Exact PM · ' + p.code + ' · Budget vs Actual · ' + U.d(S.dataDate)], [], ['Cost Code', 'Անվանում', 'Baseline', 'Ընթացիկ հաստատված', 'EV', 'AC', 'CV', 'Մնացորդ']];
      for (const c of codes) {
        const base = cb?.byCode[c.id] || 0, cur = U.sum(curBy[c.id] || [], E.boqApprovedAmount), ev = evBy[c.id] || 0, ac = acBy[c.id] || 0;
        rowsX.push([c.code, c.name, base, cur, Math.round(ev), Math.round(ac), Math.round(ev - ac), Math.round(base - ac)]);
      }
      rowsX.push([{ v: 'Ընդամենը', bold: true }, '', { v: T.base, bold: true }, { v: T.cur, bold: true }, { v: Math.round(T.ev), bold: true }, { v: Math.round(T.ac), bold: true }, { v: Math.round(T.ev - T.ac), bold: true }, { v: Math.round(T.base - T.ac), bold: true }]);
      const txRows = [['Ամսաթիվ', 'Cost Code', 'WBS', 'Կատեգորիա', 'Նկարագրություն', 'Գումար', 'Արժույթ', 'Փոխարժեք', 'Գումար ֏', 'Աղբյուր']];
      for (const l of lines.sort((a, b) => a.date.localeCompare(b.date)))
        txRows.push([l.date, S.costCodes.find((c) => c.id === l.costCodeId)?.code || '', E.wbsLabel(l.wbsId), l.category, l.src === 'issue' ? `${l.ref.no} ${E.materialById(l.ref.materialId).name} ${l.ref.qty}` : l.ref.desc, l.src === 'issue' ? Math.round(l.amount) : l.ref.amount, l.src === 'issue' ? 'AMD' : l.ref.currency, l.src === 'issue' ? 1 : l.ref.rate, Math.round(l.amount), l.src === 'issue' ? 'Պահեստի ելք' : 'Ֆին. գործարք']);
      U.download(U.xlsx([{ name: 'Budget vs Actual', rows: rowsX, headerRow: 2, widths: [10, 34, 16, 18, 16, 16, 16, 16] }, { name: 'Ծախսեր', rows: txRows, headerRow: 0, widths: [12, 10, 34, 20, 46, 14, 9, 10, 14, 14] }]), `${p.code}_Budget_vs_Actual_${S.dataDate}.xlsx`);
      E.audit('Cost', null, 'EXPORT', 'Budget vs Actual արտահանվեց Excel');
      E.save();
    };
  },
  tx(body, p) {
    const owner = E.isOwnerOrg(p);
    const lines = E.actualLines(p.id, { includeInternal: owner }).sort((a, b) => b.date.localeCompare(a.date));
    const cat = this.cat || '';
    const shown = lines.filter((l) => !cat || l.category === cat);
    const cats = [...new Set(lines.map((l) => l.category))];
    body.innerHTML = `
      <div class="page-actions"><select id="cat"><option value="">Բոլոր կատեգորիաները</option>${cats.map((c) => `<option ${c === cat ? 'selected' : ''}>${U.esc(c)}</option>`).join('')}</select>
        <span class="small muted">${shown.length} գրառում · ${U.mln(U.sum(shown, (l) => l.amount))}</span><span class="sp"></span>${UI.btn('+ Գրանցել ծախս', 'cost', 'c', 'id="addTx"', 'btn btn-primary')}</div>
      <div class="card"><div class="card-b flush">${UI.table(['Ամսաթիվ', 'Cost Code', 'WBS', 'Կատեգորիա', 'Նկարագրություն', { t: 'Գումար', cls: 'num' }, { t: '֏', cls: 'num' }, 'Աղբյուր', ''], shown.slice(0, 300).map((l) => {
        const r = l.ref;
        const src = l.src === 'issue' ? UI.chip('Պահեստի ելք ' + r.no, 'blue') : r.reversalOf ? UI.chip('Ուղղում', 'amber') : r.reversed ? UI.chip('Չեղարկված', 'gray') : UI.chip('Ֆին. գործարք', 'gray');
        return `<tr><td class="nowrap">${U.d(l.date)}</td><td class="code">${S.costCodes.find((c) => c.id === l.costCodeId)?.code || '—'}</td><td class="small">${U.esc(E.wbsLabel(l.wbsId))}</td><td class="small">${U.esc(l.category)}${r.internal ? ' ' + UI.chip('Ներքին', 'violet') : ''}</td>
          <td class="small">${l.src === 'issue' ? `${U.esc(E.materialById(r.materialId).name)} · ${U.num(r.qty, 2)} ${E.materialById(r.materialId).unit} × ${U.num(r.unitCost)} (միջին կշռված)` : U.esc(r.desc)}</td>
          <td class="num">${l.src === 'tx' && r.currency !== 'AMD' ? `${U.num(r.amount, 2)} ${r.currency}<div class="small muted">@ ${r.rate}</div>` : ''}</td><td class="num"><b>${U.num(l.amount)}</b></td><td>${src}</td>
          <td class="act">${l.src === 'tx' && !r.reversalOf && !r.reversed && E.can('cost', 'e') ? `<button class="btn btn-sm" data-rev="${r.id}">Ուղղել</button>` : ''}</td></tr>`;
      }))}</div></div>
      <p class="small muted">Հաստատված գործարքները չեն ջնջվում․ ուղղումը կատարվում է հակադարձ (storno) գրառմամբ, որը հետագծելի է Audit Trail-ում։</p>`;
    U.$('#cat').onchange = (e) => ((this.cat = e.target.value), App.render());
    U.$('#addTx').onclick = () => this.txDialog(p);
    UI.on(body, '[data-rev]', 'click', (b) => {
      const t = S.costTx.find((x) => x.id === b.dataset.rev);
      U.modal({
        title: 'Ուղղել ծախսային գործարքը',
        body: `<form><div class="info">Կստեղծվի հակադարձ գրառում (−${U.num(t.amountAMD)} ֏)։ Անհրաժեշտության դեպքում հետո գրանցեք ճիշտ գումարը։</div>${U.field('Պատճառ', U.input('reason', '', 'required'))}</form>`,
        okText: 'Ստեղծել հակադարձ գրառում',
        onOk(v) {
          if (!v.reason) return 'Նշեք պատճառը';
          t.reversed = true;
          S.costTx.push({ ...t, id: U.uid('ct'), date: S.dataDate, amount: -t.amount, amountAMD: -t.amountAMD, desc: `Ուղղում՝ ${t.desc} (${v.reason})`, reversalOf: t.id, reversed: false, by: S.currentUserId, at: Date.now() });
          E.audit('Cost', t.id, 'REVERSE', `Ուղղում՝ ${t.desc} −${U.num(t.amountAMD)} ֏ (${v.reason})`);
          UI.commit('Հակադարձ գրառումը ստեղծվեց');
        },
      });
    });
  },
  txDialog(p) {
    const owner = E.isOwnerOrg(p);
    const md = U.modal({
      title: 'Գրանցել փաստացի ծախս',
      wide: true,
      body: `<form class="form-grid">
        ${U.field('Ամսաթիվ', U.input('date', S.dataDate, 'type="date" required'))}
        ${U.field('Կատեգորիա', U.select('category', ['Աշխատուժ', 'Ենթակապալ', 'Մեքենա-մեխանիզմներ', 'Վերադիր ծախսեր', 'Կանխավճար', 'Ծառայություններ', 'Նյութ (ուղիղ գնում)']))}
        ${U.field('Cost Code', U.select('costCodeId', E.costCodesOf(p.id).filter((c) => !c.internal || owner).map((c) => [c.id, `${c.code} ${c.name}`])))}
        ${U.field('WBS փաթեթ', U.select('wbsId', E.wbsOptions(p.id)))}
        <div class="full">${U.field('Նկարագրություն', U.input('desc', '', 'required'))}</div>
        ${U.field('Գումար', U.input('amount', '', 'type="number" step="0.01" required'))}
        ${U.field('Արժույթ', U.select('currency', Object.keys(E.RATES), 'AMD'))}
        ${U.field('Փոխարժեք → ֏', U.input('rate', 1, 'type="number" step="0.0001" min="0"'), 'Հաշվետու արժույթ՝ AMD')}
        ${owner ? U.field('Ներքին (տեսանելի միայն ' + E.org(p.ownerOrgId).short + '-ին)', '<input type="checkbox" name="internal" style="width:20px">') : '<div></div>'}
        <div class="full"><div class="info warn small">«Նյութ (ուղիղ գնում)»՝ միայն պահեստը շրջանցող գնումների համար։ Պահեստով անցնող նյութը ծախս է դառնում <b>ելքագրման պահին</b> «Պահեստ» բաժնից, ուստի այստեղ կրկին գրանցելը կառաջացնի կրկնակի հաշվառում։</div></div>
      </form>`,
      onOk(v) {
        const amount = Number(v.amount);
        const rate = Number(v.rate);
        if (!v.desc) return 'Լրացրեք նկարագրությունը';
        if (!amount) return 'Գումարը պետք է լինի ոչ զրոյական թիվ';
        if (!(rate > 0)) return 'Փոխարժեքը սխալ է';
        if (v.date > S.dataDate) return 'Ծախսը չի կարող գրանցվել ապագա ամսաթվով';
        if (v.category === 'Նյութ (ուղիղ գնում)') {
          const st = E.stock(p.id);
          if (Object.values(st).some((s) => s.qty > 0) && !/ուղիղ|direct/i.test(v.desc))
            return 'Նյութի ծախսը գրանցվում է պահեստից ելքագրմամբ։ Եթե սա իրոք ուղիղ գնում է (առանց պահեստի), նկարագրության մեջ նշեք «ուղիղ գնում»։';
        }
        const tx = { id: U.uid('ct'), projectId: p.id, date: v.date, costCodeId: v.costCodeId, wbsId: v.wbsId, category: v.category, desc: v.desc, amount, currency: v.currency, rate, amountAMD: Math.round(amount * rate), internal: !!v.internal, by: S.currentUserId, at: Date.now() };
        S.costTx.push(tx);
        E.audit('Cost', tx.id, 'CREATE', `Ծախս ${U.num(tx.amountAMD)} ֏ · ${v.category} · ${S.costCodes.find((c) => c.id === v.costCodeId).code}${tx.internal ? ' (ներքին)' : ''}`);
        UI.commit('Ծախսը գրանցվեց․ հաստատված բյուջեն չի փոխվել');
      },
    });
    U.$('[name=currency]', md.wrap).onchange = (e) => (U.$('[name=rate]', md.wrap).value = E.RATES[e.target.value]);
  },
  period(body, p) {
    const owner = E.isOwnerOrg(p);
    const lines = E.actualLines(p.id, { includeInternal: owner });
    const months = U.monthEnds(p.start, S.dataDate);
    const cats = [...new Set(lines.map((l) => l.category))];
    const byM = (m, c) => U.sum(lines.filter((l) => l.date.slice(0, 7) === m.slice(0, 7) && (!c || l.category === c)), (l) => l.amount);
    const ser = E.evmSeries(p.id).pts.filter((x) => x.m <= S.dataDate);
    body.innerHTML = `
      <div class="card"><div class="card-h"><h2>Ամսական ծախսեր vs պլան</h2></div><div class="card-b">${U.chartBars({
        items: months.map((m, i) => ({ label: U.monthLabel(m), values: [Math.max(0, (ser[i]?.PV || 0) - (ser[i - 1]?.PV || 0)), byM(m)] })),
        series: [{ name: 'Պլանային (PV)', color: '#cbd5e1' }, { name: 'Փաստացի (AC)', color: '#e88a0c' }],
      })}</div></div>
      <div class="card mt"><div class="card-h"><h2>Ծախսեր ըստ ժամանակաշրջանի և կատեգորիայի</h2></div><div class="card-b flush">
        ${UI.table(['Ամիս', ...cats.map((c) => ({ t: c, cls: 'num' })), { t: 'Ընդամենը', cls: 'num' }], months.map((m) => `<tr><td>${U.monthLabel(m)}</td>${cats.map((c) => `<td class="num">${U.num(byM(m, c) / 1e6, 1)}</td>`).join('')}<td class="num"><b>${U.num(byM(m) / 1e6, 1)}</b></td></tr>`), {
          foot: `<tr><td>Ընդամենը, մլն ֏</td>${cats.map((c) => `<td class="num">${U.num(U.sum(lines.filter((l) => l.category === c), (l) => l.amount) / 1e6, 1)}</td>`).join('')}<td class="num">${U.num(U.sum(lines, (l) => l.amount) / 1e6, 1)}</td></tr>`,
        })}
      </div></div>`;
  },
  baseline(body, p, cb) {
    const list = S.costBaselines.filter((b) => b.projectId === p.id).sort((a, b) => b.no - a.no);
    const approvedNow = U.sum(E.boqOf(p.id), E.boqApprovedAmount);
    const pendingN = E.boqOf(p.id).filter((b) => E.boqStatus(b) !== 'approved').length;
    body.innerHTML = `
      <div class="page-actions"><div class="info ${pendingN ? 'warn' : ''}" style="flex:1">🔒 <span>Cost Baseline-ը սովորական խմբագրմամբ չի փոխվում։ Նոր տարբերակը ստեղծվում է միայն <b>հաստատված</b> BOQ-ից, հաստատման իրավունք ունեցող անձի կողմից՝ հիմնավորմամբ։ ${pendingN ? `Ներկայումս ${pendingN} BOQ տող չհաստատված է և չի մտնի նոր baseline-ի մեջ։` : ''}</span></div>
        ${UI.btn('✓ Ստեղծել Cost Baseline #' + ((cb?.no || 0) + 1), 'cost', 'a', 'id="newCb"', 'btn btn-green')}</div>
      <div class="card"><div class="card-b flush">${UI.table(['#', 'Հաստատվել է', 'Հաստատող', { t: 'Ընդհանուր բյուջե', cls: 'num' }, { t: 'Փոփոխություն', cls: 'num' }, 'Հիմնավորում'], list.map((b, i) => {
        const prev = list[i + 1];
        return `<tr><td><b>#${b.no}</b> ${i === 0 ? UI.chip('Գործող', 'green') : ''}</td><td>${U.dt(b.at)}</td><td>${UI.userTag(b.by)}</td><td class="num"><b>${U.money(b.total)}</b></td><td class="num">${prev ? U.money(b.total - prev.total) : '—'}</td><td class="small">${U.esc(b.reason)}</td></tr>`;
      }))}</div></div>
      <div class="grid g2 mt">${UI.kpi('Գործող baseline', U.money(cb?.total))}${UI.kpi('Հաստատված BOQ այսօր', U.money(approvedNow), cb ? `Տարբերություն՝ ${U.money(approvedNow - cb.total)}` : '')}</div>`;
    U.$('#newCb').onclick = () =>
      U.modal({
        title: 'Նոր Cost Baseline',
        body: `<form><div class="grid g2" style="gap:8px">${UI.kpi('Ներկա', U.mln(cb?.total))}${UI.kpi('Նոր (հաստատված BOQ)', U.mln(approvedNow))}</div>
          <div class="mt">${U.field('Հիմնավորում (պարտադիր)', '<textarea name="reason" placeholder="Օր․ ճակատային համակարգի գնի ճշգրտում՝ համաձայնեցված պատվիրատուի հետ"></textarea>')}</div></form>`,
        okText: 'Հաստատել',
        onOk(v) {
          if (!v.reason || v.reason.length < 5) return 'Նշեք հիմնավորումը';
          const byBoq = {}, byCode = {};
          for (const b of E.boqOf(p.id).filter((x) => x.approved)) {
            byBoq[b.id] = { qty: b.approved.qty, price: b.approved.price, amount: b.approved.qty * b.approved.price };
            byCode[b.costCodeId] = (byCode[b.costCodeId] || 0) + byBoq[b.id].amount;
          }
          const no = (cb?.no || 0) + 1;
          S.costBaselines.push({ id: U.uid('cb'), projectId: p.id, no, at: Date.now(), by: S.currentUserId, reason: v.reason, total: U.sum(Object.values(byBoq), (x) => x.amount), byBoq, byCode });
          E.audit('Cost Baseline', null, 'APPROVE', `Cost Baseline #${no} հաստատվեց՝ ${U.money(approvedNow)} (${v.reason})`);
          E.notify(p.members.map((m) => m.userId), `Հաստատվեց Cost Baseline #${no}`, 'cost');
          UI.commit(`Cost Baseline #${no} հաստատվեց`);
        },
      });
  },
};

/* ================= PROGRESS ================= */
V.progress = {
  title: 'Կատարողական',
  group: 'Իրականացում',
  icon: 'progress',
  mod: 'progress',
  tab: 'entries',
  render(el) {
    const p = E.project();
    const ev = E.evm(p.id);
    const pending = E.progressOf(p.id).filter((x) => x.status === 'submitted');
    el.innerHTML = `
      <div class="grid g4" style="margin-bottom:16px">
        ${UI.kpi('Plan %', U.pct(ev.planPct), 'Baseline-ով նախատեսված')}
        ${UI.kpi('Actual %', U.pct(ev.actualPct), 'Միայն հաստատված ծավալներ')}
        ${UI.kpi('Ֆիզիկական շեղում', ev.planPct == null ? '—' : U.num((ev.actualPct - ev.planPct) * 100, 1) + ' պ.կ.', ev.actualPct < ev.planPct ? 'Հետ է մնում պլանից' : 'Առաջ է պլանից', { color: ev.actualPct < ev.planPct ? 'var(--red)' : 'var(--green)' })}
        ${UI.kpi('Սպասում են հաստատման', pending.length, pending.length ? `${U.num(U.sum(pending, (x) => x.qty), 0)} միավոր ծավալ` : 'Բոլորը հաստատված են', { color: pending.length ? 'var(--amber)' : '' })}
      </div>
      ${UI.tabs([['entries', `Գրառումներ${pending.length ? ` (${pending.length} սպասող)` : ''}`], ['boq', 'Կուտակային ըստ BOQ'], ['charts', 'Գրաֆիկներ']], this.tab, (k) => ((this.tab = k), App.render()))}
      <div id="pbody"></div>`;
    this[this.tab](U.$('#pbody'), p, ev);
  },
  plannedFrac(p) {
    const sb = E.schedBaseline(p.id);
    const cal = E.calendar(p);
    const done = cal.doneBy(S.dataDate);
    const byW = {};
    for (const a of E.actsOf(p.id)) {
      const b = sb?.items[a.id];
      if (b) byW[a.wbsId] = U.clamp((done - cal.idx(b.start)) / Math.max(1, b.dur), 0, 1);
    }
    return byW;
  },
  entries(body, p) {
    const canApprove = E.can('progress', 'a');
    const all = E.progressOf(p.id).sort((a, b) => b.at - a.at);
    const pending = all.filter((x) => x.status === 'submitted');
    const recent = all.filter((x) => x.status !== 'submitted').slice(0, 40);
    const row = (e, withAct) => {
      const b = S.boq.find((x) => x.id === e.boqId);
      const own = e.by === S.currentUserId;
      return `<tr><td class="nowrap">${U.d(e.date)}</td><td><span class="code">${b.code}</span> ${U.esc(b.desc)}</td><td class="num"><b>${U.num(e.qty, 2)}</b> ${U.esc(b.unit)}</td><td>${UI.userTag(e.by)}<div class="small muted">${U.dt(e.at)}</div></td><td>${UI.status(e.status)}${e.reviewer ? `<div class="small muted">${U.esc(E.uname(e.reviewer))} · ${U.dt(e.reviewedAt)}</div>` : ''}${e.note ? `<div class="small">${U.esc(e.note)}</div>` : ''}</td>
        <td class="act">${withAct && canApprove ? (own ? '<span class="small muted">Սեփական գրառումը չի կարող հաստատել</span>' : `<button class="btn btn-sm btn-green" data-ok="${e.id}">Հաստատել</button> <button class="btn btn-sm btn-red" data-no="${e.id}">Մերժել</button>`) : ''}</td></tr>`;
    };
    body.innerHTML = `
      <div class="page-actions"><div class="info" style="flex:1">ℹ <span>Տեղամասի ինժեները ներկայացնում է ժամանակաշրջանի կատարված ծավալները → գլխավոր ինժեները հաստատում կամ մերժում է։ <b>Չհաստատված տվյալները</b> չեն մտնում կատարողականի, EVM-ի և Dashboard-ի հաշվարկ։</span></div>
        ${UI.btn('+ Գրանցել կատարված ծավալ', 'progress', 'c', 'id="addPe"', 'btn btn-primary')}</div>
      <div class="card"><div class="card-h"><h2>Սպասում են հաստատման</h2><span class="sp"></span>${canApprove && pending.filter((e) => e.by !== S.currentUserId).length ? `<button class="btn btn-green btn-sm" id="okAll">✓ Հաստատել բոլորը (${pending.filter((e) => e.by !== S.currentUserId).length})</button>` : ''}</div><div class="card-b flush">
        ${UI.table(['Ամսաթիվ', 'BOQ տող', { t: 'Ծավալ', cls: 'num' }, 'Մուտքագրող', 'Կարգավիճակ', ''], pending.map((e) => row(e, true)), { empty: 'Հաստատման սպասող գրառումներ չկան' })}</div></div>
      <div class="card mt"><div class="card-h"><h2>Վերջին հաստատված / մերժված գրառումներ</h2></div><div class="card-b flush">${UI.table(['Ամսաթիվ', 'BOQ տող', { t: 'Ծավալ', cls: 'num' }, 'Մուտքագրող', 'Կարգավիճակ', ''], recent.map((e) => row(e, false)), { maxH: 460 })}</div></div>`;
    U.$('#addPe').onclick = () => this.entryDialog(p);
    const decide = (ids, ok, note = '') => {
      const u = E.user();
      for (const id of ids) {
        const e = S.progress.find((x) => x.id === id);
        e.status = ok ? 'approved' : 'rejected';
        e.reviewer = u.id;
        e.reviewedAt = Date.now();
        e.note = note;
        const b = S.boq.find((x) => x.id === e.boqId);
        E.notify([e.by], `Ձեր կատարողականը (${b.code}, ${U.num(e.qty, 2)} ${b.unit}) ${ok ? 'հաստատվեց' : 'մերժվեց' + (note ? '՝ ' + note : '')}`, 'progress');
        if (ok)
          for (const a of E.actsOf(p.id).filter((x) => x.wbsId === b.wbsId)) {
            if (!a.actualStart) a.actualStart = e.date;
            if (!a.actualFinish && E.activityPct(a) >= 0.9999) a.actualFinish = e.date;
          }
      }
      E.audit('Progress', null, ok ? 'APPROVE' : 'REJECT', `${ok ? 'Հաստատվեց' : 'Մերժվեց'} ${ids.length} կատարողականի գրառում${note ? ' (' + note + ')' : ''}`);
      UI.commit(ok ? `Հաստատվեց ${ids.length} գրառում․ Dashboard-ը և EVM-ը թարմացվեցին` : 'Գրառումը մերժվեց', ok ? 'ok' : 'warn');
    };
    UI.on(body, '[data-ok]', 'click', (b) => decide([b.dataset.ok], true));
    UI.on(body, '[data-no]', 'click', (b) =>
      U.modal({ title: 'Մերժել կատարողականը', body: `<form>${U.field('Պատճառ', U.input('note', '', 'required'))}</form>`, okText: 'Մերժել', onOk: (v) => (v.note ? decide([b.dataset.no], false, v.note) : 'Նշեք պատճառը') }),
    );
    U.$('#okAll')?.addEventListener('click', () => decide(pending.filter((e) => e.by !== S.currentUserId).map((e) => e.id), true));
  },
  entryDialog(p) {
    const cum = E.cumApprovedQty(p.id);
    const pend = E.pendingQty(p.id);
    const lines = E.boqOf(p.id).filter((b) => b.approved);
    const md = U.modal({
      title: 'Գրանցել կատարված ծավալ',
      body: `<form>${U.field('BOQ տող', `<select name="boqId">${lines.map((b) => `<option value="${b.id}">${b.code} · ${U.esc(b.desc)}</option>`).join('')}</select>`, 'Միայն հաստատված BOQ տողեր')}
        <div id="rem" class="info small" style="margin-bottom:12px"></div>
        <div class="form-grid">${U.field('Հաշվետու ամսաթիվ', U.input('date', S.dataDate, `type="date" max="${S.dataDate}" required`))}${U.field('Կատարված ծավալ', U.input('qty', '', 'type="number" step="0.01" min="0" required'))}</div>
        ${U.field('Մեկնաբանություն', U.input('note'))}
        <p class="small muted">Մուտքագրող՝ ${U.esc(E.user().name)} · գրառումը կուղարկվի հաստատման</p></form>`,
      okText: 'Ներկայացնել հաստատման',
      onOk(v) {
        const b = S.boq.find((x) => x.id === v.boqId);
        const qty = Number(v.qty);
        const limit = b.approved.qty;
        const used = (cum[b.id] || 0) + (pend[b.id] || 0);
        if (!(qty > 0)) return 'Ծավալը պետք է լինի դրական թիվ';
        if (v.date > S.dataDate) return 'Հաշվետու ամսաթիվը չի կարող լինել ապագայում';
        if (S.progress.some((e) => e.boqId === b.id && e.date === v.date && e.status !== 'rejected'))
          return `Այս BOQ տողի համար ${U.d(v.date)} ամսաթվով գրառում արդեն կա։ Կրկնակի հաշվառումից խուսափելու համար խմբագրեք կամ ընտրեք այլ ամսաթիվ։`;
        if (used + qty > limit + 1e-6)
          return `Մերժված է․ ընդհանուր ծավալը (${U.num(used + qty, 2)}) կգերազանցի BOQ քանակը (${U.num(limit, 2)} ${b.unit})։ Հասանելի մնացորդ՝ <b>${U.num(Math.max(0, limit - used), 2)} ${b.unit}</b>։ Եթե ծավալն իրոք մեծացել է, նախ փոխեք BOQ-ը հաստատման գործընթացով։`;
        const e = { id: U.uid('pe'), projectId: p.id, boqId: b.id, date: v.date, qty, by: S.currentUserId, at: Date.now(), status: 'submitted', reviewer: null, reviewedAt: null, note: v.note };
        S.progress.push(e);
        E.audit('Progress', e.id, 'SUBMIT', `${b.code}՝ ${U.num(qty, 2)} ${b.unit} ներկայացվեց հաստատման`);
        E.notify(E.usersWith(p, 'progress', 'a').map((x) => x.id), `${E.user().name}-ը ներկայացրեց կատարողական (${b.code}, ${U.num(qty, 2)} ${b.unit})`, 'progress');
        UI.commit('Ներկայացվեց հաստատման');
      },
    });
    const upd = () => {
      const b = S.boq.find((x) => x.id === U.$('[name=boqId]', md.wrap).value);
      const c = cum[b.id] || 0, pq = pend[b.id] || 0;
      U.$('#rem', md.wrap).innerHTML = `BOQ քանակ՝ <b>${U.num(b.approved.qty, 2)} ${b.unit}</b> · հաստատված կատարված՝ <b>${U.num(c, 2)}</b> (${U.pct(c / b.approved.qty)}) · սպասող՝ <b>${U.num(pq, 2)}</b> · մնացորդ՝ <b>${U.num(Math.max(0, b.approved.qty - c - pq), 2)} ${b.unit}</b>`;
    };
    U.$('[name=boqId]', md.wrap).onchange = upd;
    upd();
  },
  boq(body, p) {
    const cum = E.cumApprovedQty(p.id);
    const pend = E.pendingQty(p.id);
    const pf = this.plannedFrac(p);
    const byW = U.groupBy(E.boqOf(p.id).filter((b) => b.approved), (b) => b.wbsId);
    const rows = [];
    for (const [wid, opts] of E.wbsOptions(p.id).map((x) => [x[0], x[1]])) {
      const ls = byW[wid];
      if (!ls) continue;
      rows.push(`<tr class="grp"><td colspan="8">${U.esc(E.wbsLabel(wid))} <span class="small muted">· plan ${U.pct(pf[wid] ?? null, 0)}</span></td></tr>`);
      for (const b of ls) {
        const c = cum[b.id] || 0;
        const act = c / b.approved.qty;
        const plan = pf[wid];
        const dv = plan == null ? null : act - plan;
        rows.push(`<tr><td class="code">${b.code}</td><td>${U.esc(b.desc)}</td><td>${U.esc(b.unit)}</td><td class="num">${U.num(b.approved.qty, 2)}</td><td class="num"><b>${U.num(c, 2)}</b>${pend[b.id] ? `<div class="small" style="color:var(--amber)">+${U.num(pend[b.id], 2)} սպասող</div>` : ''}</td>
          <td style="min-width:130px">${U.bar(act, act >= 1 ? 'green' : '')}<span class="small">${U.pct(act, 0)}</span></td><td class="num">${U.pct(plan, 0)}</td><td class="num ${dv < -0.005 ? 'neg' : dv > 0.005 ? 'pos' : ''}">${dv == null ? '—' : U.num(dv * 100, 0) + ' պ.կ.'}</td></tr>`);
      }
    }
    body.innerHTML = `<div class="info" style="margin-bottom:12px">Տարբեր չափման միավորների քանակները ուղղակիորեն չեն գումարվում։ Ընդհանուր առաջընթացը հաշվարկվում է ընտրված կշռման մեթոդով (${p.weighting === 'cost' ? 'ըստ արժեքի' : 'ըստ տևողության'})։</div>
      <div class="card"><div class="card-b flush">${UI.table(['Կոդ', 'BOQ տող', 'Միավոր', { t: 'Քանակ', cls: 'num' }, { t: 'Կուտակային (հաստ.)', cls: 'num' }, 'Actual %', { t: 'Plan %', cls: 'num' }, { t: 'Շեղում', cls: 'num' }], rows)}</div></div>`;
  },
  charts(body, p) {
    const s = E.evmSeries(p.id);
    const bac = E.evm(p.id).BAC || 1;
    const months = s.pts.filter((x) => x.m <= S.dataDate);
    const entries = E.progressOf(p.id).filter((e) => e.status === 'approved');
    body.innerHTML = `
      <div class="card"><div class="card-h"><h2>Plan % vs Actual % (կուտակային)</h2></div><div class="card-b">${U.chartLine({
        labels: s.labels, unit: '%', yFmt: (v) => U.num(v * 100, 0),
        series: [{ name: 'Plan %', color: '#94a3b8', dash: true, values: s.pts.map((x) => (x.PV == null ? null : x.PV / bac)) }, { name: 'Actual %', color: '#2563eb', values: s.pts.map((x) => (x.EV == null ? null : x.EV / bac)) }],
      })}</div></div>
      <div class="grid g2 mt">
        <div class="card"><div class="card-h"><h2>SPI և CPI դինամիկա</h2></div><div class="card-b">${U.chartLine({
          labels: months.map((x) => U.monthLabel(x.m)), unit: 'ինդեքս', yFmt: (v) => U.num(v, 2), height: 220,
          series: [{ name: 'SPI', color: '#2563eb', values: months.map((x) => (x.PV ? x.EV / x.PV : null)) }, ...(UI.canMoney() ? [{ name: 'CPI', color: '#e88a0c', values: months.map((x) => (x.AC ? x.EV / x.AC : null)) }] : [])],
        })}</div></div>
        <div class="card"><div class="card-h"><h2>Հաստատված գրառումներ ըստ ամսվա</h2></div><div class="card-b">${U.chartBars({
          items: months.map((x) => ({ label: U.monthLabel(x.m), values: [entries.filter((e) => e.date.slice(0, 7) === x.m.slice(0, 7)).length] })), fmt: (v) => U.num(v), height: 220,
          series: [{ name: 'Գրառումներ', color: '#7044d8' }],
        })}</div></div>
      </div>`;
  },
};
