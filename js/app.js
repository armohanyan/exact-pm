/* Exact PM — app shell, router, shared UI helpers */
'use strict';

const V = {}; // view registry: V[route] = { title, mod, group, icon, render(el, params) }
const UI = {};

const ICONS = {
  dash: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/>',
  tree: '<path d="M4 4h6v4H4zM14 10h6v4h-6zM14 17h6v4h-6zM7 8v11h7M7 12h7"/>',
  gantt: '<path d="M4 5h9M8 10h10M6 15h7M11 20h9"/>',
  tasks: '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
  money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/>',
  progress: '<path d="M3 20h18M6 16v-4M11 16V8M16 16v-6M21 16V5"/>',
  cart: '<path d="M3 4h2l2.4 11h10.2L20 7H6.2"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  box: '<path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10"/>',
  doc: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>',
  report: '<path d="M5 3h14v18H5zM9 7h6M9 11h6M9 15h3"/>',
  audit: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14 9l2 2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
};
UI.icon = (k) => `<svg viewBox="0 0 24 24">${ICONS[k] || ''}</svg>`;

UI.avatar = (uid, size = 28) => {
  const u = E.userById(uid);
  if (!u) return '';
  const org = E.org(u.orgId);
  const ini = u.name.split(' ').map((p) => p[0]).slice(0, 2).join('');
  return `<span class="avatar" title="${U.esc(u.name)} · ${U.esc(org.short)}" style="background:${org.color};width:${size}px;height:${size}px">${U.esc(ini)}</span>`;
};
UI.userTag = (uid) => {
  const u = E.userById(uid);
  if (!u) return '<span class="muted">—</span>';
  return `<span class="row" style="gap:7px;flex-wrap:nowrap">${UI.avatar(uid, 22)}<span>${U.esc(u.name)}</span></span>`;
};
UI.orgTag = (orgId) => {
  const o = E.org(orgId);
  return o ? `<span class="chip"><span class="org-dot" style="background:${o.color}"></span>${U.esc(o.short)}</span>` : '';
};
UI.chip = (text, kind = 'gray') => `<span class="chip chip-${kind}">${U.esc(text)}</span>`;
/** Money cell that respects the cost:view permission */
UI.m = (v, short = false) => (E.can('cost', 'v') ? (short ? U.mln(v) : U.money(v)) : '<span class="lock-cell" title="Ձեր դերը ֆինանսական տվյալներ չի տեսնում">🔒 փակ</span>');
UI.canMoney = () => E.can('cost', 'v');

UI.STATUS = {
  draft: ['Նախնական', 'gray'],
  changed: ['Փոփոխված · չհաստատված', 'amber'],
  approved: ['Հաստատված', 'green'],
  submitted: ['Սպասում է հաստատման', 'amber'],
  pending: ['Սպասում է հաստատման', 'amber'],
  rejected: ['Մերժված', 'red'],
  ordered: ['Պատվիրված', 'blue'],
  received: ['Ստացված', 'green'],
  partial: ['Մասնակի ստացված', 'amber'],
  issued: ['Ուղարկված', 'blue'],
  open: ['Բաց', 'blue'],
  in_progress: ['Ընթացքում', 'violet'],
  blocked: ['Արգելափակված', 'red'],
  done: ['Ավարտված', 'green'],
  closed: ['Փակված', 'gray'],
};
UI.status = (s) => {
  const [t, k] = UI.STATUS[s] || [s, 'gray'];
  return UI.chip(t, k);
};

/** Guarded action: shows a toast explaining missing rights instead of acting. */
UI.guard = (mod, act, fn) => {
  if (!E.can(mod, act)) {
    const role = E.roleIn(E.project());
    U.toast(`Իրավունք չկա․ «${E.ROLES[role]?.hy || 'առանց դերի'}» դերը չունի «${E.ACTIONS[act]}» իրավունք «${E.MODULES[mod]}» բաժնում`, 'err');
    return;
  }
  fn();
};
UI.btn = (label, mod, act, attrs = '', cls = 'btn') => {
  const ok = E.can(mod, act);
  return `<button class="${cls}" ${attrs} ${ok ? '' : `title="Ձեր դերը չունի «${E.ACTIONS[act]}» իրավունք"`} data-guard="${mod}:${act}">${ok ? '' : '🔒 '}${label}</button>`;
};

/** Commit a mutation: persist and re-render */
UI.commit = (msg, kind = 'ok') => {
  E.save();
  if (msg) U.toast(msg, kind);
  App.render();
};

/* ---------- app ---------- */
const App = {
  route: 'dashboard',
  params: {},
  init() {
    E.load();
    this.ensureProject();
    window.addEventListener('hashchange', () => this.render());
    document.addEventListener('click', (e) => {
      const g = e.target.closest('[data-guard]');
      if (g && !E.can(...g.dataset.guard.split(':'))) {
        e.stopImmediatePropagation();
        e.preventDefault();
        UI.guard(...g.dataset.guard.split(':'), () => {});
      }
    }, true);
    this.render();
  },
  ensureProject() {
    const vis = E.visibleProjects();
    if (!vis.find((p) => p.id === S.currentProjectId)) S.currentProjectId = (vis.find((p) => !p.archived) || vis[0])?.id || null;
  },
  go(route) {
    location.hash = '#/' + route;
  },
  setUser(uid) {
    S.currentUserId = uid;
    this.ensureProject();
    E.save();
    const u = E.user();
    U.toast(`Դուք այժմ դիտում եք որպես ${u.name} (${E.org(u.orgId).short})`);
    this.render();
  },
  setProject(pid) {
    S.currentProjectId = pid;
    E.save();
    this.render();
  },
  render() {
    const h = location.hash.replace(/^#\/?/, '') || 'dashboard';
    const [route, q] = h.split('?');
    this.route = V[route] ? route : 'dashboard';
    this.params = Object.fromEntries(new URLSearchParams(q || ''));
    const root = U.$('#app');
    root.innerHTML = this.shell();
    this.bindShell();
    const view = V[this.route];
    const el = U.$('#view');
    const p = E.project();
    if (!p && this.route !== 'portfolio') {
      el.innerHTML = `<div class="locked-page card" style="padding:30px"><div class="big">📁</div><h2>Հասանելի նախագիծ չկա</h2><p class="muted">Այս օգտատերը դեռ ոչ մի նախագծի հրավիրված չէ։</p></div>`;
      return;
    }
    if (view.mod && !E.can(view.mod, 'v')) {
      const role = E.roleIn(p);
      el.innerHTML = `<div class="locked-page card" style="padding:34px"><div class="big">🔒</div><h2>Հասանելիություն չկա</h2>
        <p class="muted">«${U.esc(E.ROLES[role]?.hy || '—')}» դերը այս նախագծում չունի «${U.esc(E.MODULES[view.mod])}» բաժինը դիտելու իրավունք։<br>Իրավունքները սահմանվում են կազմակերպության, նախագծի և գործողության մակարդակներում։</p>
        <button class="btn" onclick="App.go('dashboard')">Վերադառնալ Dashboard</button></div>`;
      return;
    }
    try {
      view.render(el, this.params);
    } catch (e) {
      console.error(e);
      el.innerHTML = `<div class="info bad">Սխալ՝ ${U.esc(e.message)}</div>`;
    }
  },
  shell() {
    const u = E.user();
    const p = E.project();
    const vis = E.visibleProjects();
    const unread = S.notifications.filter((n) => n.userId === u.id && !n.read).length;
    const groups = {};
    for (const [k, v] of Object.entries(V)) (groups[v.group] ||= []).push([k, v]);
    const pend = p ? E.pendingApprovals(p.id).length : 0;
    const nav = Object.entries(groups)
      .map(
        ([g, items]) =>
          `<div class="nav-group">${U.esc(g)}</div>` +
          items
            .map(([k, v]) => {
              const locked = v.mod && p && !E.can(v.mod, 'v');
              const badge = k === 'dashboard' && pend ? `<span class="badge">${pend}</span>` : '';
              return `<a href="#/${k}" class="${k === this.route ? 'active' : ''} ${locked ? 'locked' : ''}">${UI.icon(v.icon)}<span>${U.esc(v.title)}</span>${locked ? '<span style="margin-left:auto">🔒</span>' : badge}</a>`;
            })
            .join(''),
      )
      .join('');
    const byOrg = U.groupBy(S.users, (x) => x.orgId);
    const userOpts = S.orgs
      .map(
        (o) =>
          `<optgroup label="${U.esc(o.name)}">${(byOrg[o.id] || [])
            .map((x) => {
              const role = p ? E.roleIn(p, x) : null;
              return `<option value="${x.id}" ${x.id === u.id ? 'selected' : ''}>${U.esc(x.name)} — ${U.esc(role ? E.ROLES[role].name : x.title)}</option>`;
            })
            .join('')}</optgroup>`,
      )
      .join('');
    const role = p ? E.roleIn(p) : null;
    return `
    <div class="app">
      <aside class="side" id="side">
        <div class="brand"><div class="brand-mark">EX</div><div><b>EXACT PM</b><small>Construction Project Management</small></div></div>
        <div class="proj-switch">
          <select id="projSel" aria-label="Նախագիծ">${vis
            .map((x) => `<option value="${x.id}" ${p && x.id === p.id ? 'selected' : ''}>${x.archived ? '🗄 ' : ''}${U.esc(x.code)} · ${U.esc(x.name)}</option>`)
            .join('')}</select>
        </div>
        <nav class="nav">${nav}</nav>
        <div class="side-foot">
          Տվյալների ամսաթիվ՝ <b style="color:#fff">${U.d(S.dataDate)}</b><br>
          ${p ? `Օրացույց՝ ${U.esc(p.calendar.name)}` : ''}<br>
          <button id="resetDemo">↺ Վերականգնել դեմո տվյալները</button>
        </div>
      </aside>
      <div class="main">
        <header class="top">
          <button class="icon-btn menu-btn" id="menuBtn">☰</button>
          <div>
            <div class="crumbs">${p ? `${UI.orgTag(p.ownerOrgId)} ${U.esc(p.code)} · ${U.esc(p.name)}` : 'Exact PM'}</div>
            <h1>${U.esc(V[this.route].title)}</h1>
          </div>
          <div class="top-right">
            <div class="who" title="Դեմո՝ փոխեք օգտատիրոջը՝ տեսնելու դերերի և կազմակերպությունների սահմանափակումները">
              ${UI.avatar(u.id, 30)}
              <div style="display:flex;flex-direction:column">
                <span class="small muted" style="line-height:1">Դիտել որպես ${role ? '· ' + U.esc(E.ROLES[role].hy) : ''}</span>
                <select id="userSel">${userOpts}</select>
              </div>
            </div>
            <button class="icon-btn bell" id="bell" title="Ծանուցումներ">🔔${unread ? `<span class="badge">${unread}</span>` : ''}</button>
          </div>
          <div id="notifHost"></div>
        </header>
        <main class="view" id="view"></main>
      </div>
    </div>`;
  },
  bindShell() {
    U.$('#userSel').addEventListener('change', (e) => this.setUser(e.target.value));
    U.$('#projSel')?.addEventListener('change', (e) => this.setProject(e.target.value));
    U.$('#menuBtn').addEventListener('click', () => U.$('#side').classList.toggle('open'));
    U.$('#resetDemo').addEventListener('click', () =>
      U.confirm('Վերականգնել դեմո տվյալները', 'Բոլոր փոփոխությունները կջնջվեն, և դեմո տվյալները կվերականգնվեն սկզբնական վիճակին։', () => {
        E.reset();
        App.render();
        U.toast('Դեմո տվյալները վերականգնվեցին');
      }),
    );
    U.$('#bell').addEventListener('click', () => {
      const host = U.$('#notifHost');
      if (host.innerHTML) return (host.innerHTML = '');
      const list = S.notifications.filter((n) => n.userId === S.currentUserId).slice(0, 30);
      host.innerHTML = `<div class="card notif-panel"><div class="card-h"><h2>Ծանուցումներ</h2><span class="sp"></span><button class="btn btn-sm" id="readAll">Նշել բոլորը կարդացված</button></div>
        ${list.length ? list.map((n) => `<div class="notif ${n.read ? '' : 'unread'}" data-n="${n.id}"><div>${U.esc(n.text)}</div><div class="small muted">${U.dt(n.at)}</div></div>`).join('') : '<div class="empty">Ծանուցումներ չկան</div>'}</div>`;
      U.$('#readAll', host).addEventListener('click', () => {
        S.notifications.forEach((n) => n.userId === S.currentUserId && (n.read = true));
        E.save();
        App.render();
      });
      U.$$('[data-n]', host).forEach((el) =>
        el.addEventListener('click', () => {
          const n = S.notifications.find((x) => x.id === el.dataset.n);
          n.read = true;
          E.save();
          if (n.link) App.go(n.link);
          else App.render();
        }),
      );
    });
  },
};

/* small shared builders */
UI.kpi = (label, value, sub = '', opts = {}) =>
  `<div class="card kpi ${opts.locked ? 'locked' : ''}"><div class="lbl">${label}</div><div class="val" ${opts.color ? `style="color:${opts.color}"` : ''}>${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
UI.moneyKpi = (label, v, sub = '', color) =>
  UI.canMoney() ? UI.kpi(label, U.mln(v), sub, { color }) : UI.kpi(label, '🔒 Սահմանափակ', 'Ֆինանսական տվյալները թաքցված են ըստ դերի', { locked: true });
UI.table = (heads, rows, opts = {}) =>
  `<div class="tbl-wrap" ${opts.maxH ? `style="max-height:${opts.maxH}px"` : ''}><table class="tbl"><thead><tr>${heads
    .map((h) => (typeof h === 'string' ? `<th>${h}</th>` : `<th class="${h.cls || ''}">${h.t}</th>`))
    .join('')}</tr></thead><tbody>${rows.length ? rows.join('') : `<tr><td colspan="${heads.length}"><div class="empty">${opts.empty || 'Տվյալներ չկան'}</div></td></tr>`}</tbody>${opts.foot ? `<tfoot>${opts.foot}</tfoot>` : ''}</table></div>`;
UI.userOptions = (project, filterFn = () => true) => {
  const ids = new Set(project.members.map((m) => m.userId));
  return S.users.filter((u) => (ids.has(u.id) || (u.orgId === project.ownerOrgId && u.orgRole !== 'member')) && filterFn(u)).map((u) => [u.id, `${u.name} (${E.org(u.orgId).short})`]);
};
UI.tabs = (tabs, active, onPick) => {
  const id = U.uid('tb');
  setTimeout(() => U.$$(`#${id} button`).forEach((b) => b.addEventListener('click', () => onPick(b.dataset.k))));
  return `<div class="tabs" id="${id}">${tabs.map(([k, l]) => `<button data-k="${k}" class="${k === active ? 'on' : ''}">${l}</button>`).join('')}</div>`;
};
UI.on = (root, sel, ev, fn) => U.$$(sel, root).forEach((el) => el.addEventListener(ev, (e) => fn(el, e)));
