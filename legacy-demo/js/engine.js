/* Exact PM — domain engine: state, permissions, audit, calculations */
'use strict';

const E = {};
const STORE_KEY = 'exactpm.demo.v1';
let S = null; // global state

/* ---------- roles & permissions ---------- */
// letters: v view, c create, e edit, s submit, a approve, x export, m manage access
E.MODULES = {
  project: 'Նախագիծ',
  wbs: 'WBS / BOQ',
  schedule: 'Ժամանակացույց',
  tasks: 'Առաջադրանքներ',
  cost: 'Բյուջե և ծախսեր',
  progress: 'Կատարողական',
  procurement: 'Գնումներ',
  warehouse: 'Պահեստ',
  docs: 'Փաստաթղթեր',
  reports: 'Հաշվետվություններ',
  audit: 'Audit Trail',
  access: 'Իրավունքներ',
};
E.ACTIONS = { v: 'View', c: 'Create', e: 'Edit', s: 'Submit', a: 'Approve', x: 'Export', m: 'Manage Access' };

const ALL = 'vcesaxm';
E.ROLES = {
  org_admin: { name: 'Organization Admin', hy: 'Կազմակերպության կառավարիչ', p: { '*': ALL } },
  exec: {
    name: 'Executive / Owner', hy: 'Ղեկավար',
    p: { project: 'vx', wbs: 'vx', schedule: 'vax', tasks: 'vcex', cost: 'vax', progress: 'vx', procurement: 'vx', warehouse: 'vx', docs: 'vax', reports: 'vx', audit: 'v', access: 'v' },
  },
  client: {
    name: 'Client', hy: 'Պատվիրատու',
    p: { project: 'v', wbs: 'v', schedule: 'v', tasks: 'v', cost: 'v', progress: 'v', docs: 'v', reports: 'vx' },
  },
  pm: {
    name: 'Project Manager', hy: 'Նախագծի ղեկավար',
    p: { project: 'vcex', wbs: 'vcesax', schedule: 'vcesax', tasks: 'vcesax', cost: 'vcesax', progress: 'vax', procurement: 'vax', warehouse: 'vx', docs: 'vcesax', reports: 'vx', audit: 'v', access: 'vm' },
  },
  coord: {
    name: 'Project Coordinator', hy: 'Նախագծի համակարգող',
    p: { project: 'v', wbs: 'vcesx', schedule: 'vcesx', tasks: 'vcesx', cost: 'v', progress: 'vx', procurement: 'v', warehouse: 'v', docs: 'vcesx', reports: 'vx', audit: 'v' },
  },
  chief_eng: {
    name: 'Chief Engineer', hy: 'Գլխավոր ինժեներ',
    p: { project: 'v', wbs: 'vcesx', schedule: 'vcesx', tasks: 'vcesx', progress: 'vcesax', procurement: 'vcesa', warehouse: 'vx', docs: 'vcesax', reports: 'vx' },
  },
  site_eng: {
    name: 'Site Engineer', hy: 'Տեղամասի ինժեներ',
    p: { project: 'v', wbs: 'v', schedule: 'v', tasks: 'vces', progress: 'vces', procurement: 'vcs', warehouse: 'vcs', docs: 'vcs', reports: 'v' },
  },
  fin: {
    name: 'Financial Manager', hy: 'Ֆինանսիստ',
    p: { project: 'v', wbs: 'vx', schedule: 'v', tasks: 'vce', cost: 'vcesax', progress: 'vx', procurement: 'vx', warehouse: 'vx', docs: 'vcs', reports: 'vx' },
  },
  proc: {
    name: 'Procurement Manager', hy: 'Գնումների պատասխանատու',
    p: { project: 'v', wbs: 'v', schedule: 'v', tasks: 'vce', procurement: 'vcesx', warehouse: 'v', docs: 'vcs', reports: 'v' },
  },
  wh: {
    name: 'Warehouse Manager', hy: 'Պահեստապետ',
    p: { project: 'v', wbs: 'v', tasks: 'vce', procurement: 'v', warehouse: 'vcesax', docs: 'vcs', reports: 'v' },
  },
  ext: {
    name: 'External Collaborator', hy: 'Արտաքին համագործակից',
    p: { project: 'v', tasks: 'vc', docs: 'vc' },
  },
};

E.load = () => {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) S = JSON.parse(raw);
  } catch (e) {
    console.warn('storage unavailable', e);
  }
  if (!S || S.version !== SEED_VERSION) {
    S = buildSeed();
    E.save();
  }
  return S;
};
E.save = () => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(S));
  } catch (e) {
    console.warn('save failed', e);
  }
};
E.reset = () => {
  S = buildSeed();
  E.save();
};

E.user = () => S.users.find((u) => u.id === S.currentUserId);
E.userById = (id) => S.users.find((u) => u.id === id);
E.uname = (id) => E.userById(id)?.name || '—';
E.org = (id) => S.orgs.find((o) => o.id === id);
E.project = (id = S.currentProjectId) => S.projects.find((p) => p.id === id);

/** Role of a user in a project (org admin/exec of the owner org get their org role there). */
E.roleIn = (project, user = E.user()) => {
  if (!project || !user) return null;
  const m = project.members.find((x) => x.userId === user.id);
  if (m) return m.role;
  if (project.ownerOrgId === user.orgId && (user.orgRole === 'org_admin' || user.orgRole === 'exec')) return user.orgRole;
  return null;
};

E.perms = () => S.rolePerms || Object.fromEntries(Object.entries(E.ROLES).map(([k, v]) => [k, v.p]));
E.can = (mod, act, project = E.project(), user = E.user()) => {
  const role = E.roleIn(project, user);
  if (!role) return false;
  const p = E.perms()[role] || {};
  const letters = p['*'] || p[mod] || '';
  if (project?.archived && 'cesa'.includes(act)) return false;
  return letters.includes(act);
};

/** Strict tenant rule: only projects of the user's org, or ones they were explicitly invited to. */
E.visibleProjects = (user = E.user()) =>
  S.projects.filter((p) => {
    if (p.ownerOrgId === user.orgId) return !!E.roleIn(p, user);
    return p.members.some((m) => m.userId === user.id);
  });

E.isOwnerOrg = (project = E.project(), user = E.user()) => project.ownerOrgId === user.orgId;

/* ---------- audit & notifications ---------- */
E.audit = (entity, entityId, action, summary, projectId = S.currentProjectId) => {
  S.audit.unshift({ id: U.uid('au'), at: Date.now(), userId: S.currentUserId, projectId, entity, entityId, action, summary });
};
E.notify = (userIds, text, link = '') => {
  for (const uid of new Set(userIds.filter(Boolean)))
    if (uid !== S.currentUserId) S.notifications.unshift({ id: U.uid('nt'), userId: uid, text, link, at: Date.now(), read: false });
};
E.usersWith = (project, mod, act) => S.users.filter((u) => E.can(mod, act, project, u));
E.nextNo = (prefix, list) => prefix + '-' + String(list.length + 1).padStart(4, '0');

/* ---------- calendar ---------- */
const calCache = new Map();
E.calendar = (project) => {
  const key = project.id + JSON.stringify(project.calendar);
  if (calCache.has(key)) return calCache.get(key);
  const wd = new Set(project.calendar.workdays);
  const hol = new Set(project.calendar.holidays);
  const start = U.addDays(project.start, -120);
  const days = [];
  for (let i = 0; i < 2600; i++) {
    const d = U.addDays(start, i);
    if (wd.has(U.dow(d)) && !hol.has(d)) days.push(d);
  }
  const cal = {
    days,
    /** index of the first working day >= iso */
    idx(iso) {
      let lo = 0,
        hi = days.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (days[mid] < iso) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    },
    /** number of working days that have ended by the end of `iso` */
    doneBy(iso) {
      let lo = 0,
        hi = days.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (days[mid] <= iso) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    },
    date: (i) => days[U.clamp(i, 0, days.length - 1)],
    isWork: (iso) => wd.has(U.dow(iso)) && !hol.has(iso),
  };
  calCache.set(key, cal);
  return cal;
};

/* ---------- WBS ---------- */
E.wbsOf = (pid) => S.wbs.filter((w) => w.projectId === pid);
E.wbsChildren = (pid) => {
  const m = {};
  for (const w of E.wbsOf(pid)) (m[w.parentId || 'root'] ||= []).push(w);
  for (const k in m) m[k].sort((a, b) => a.order - b.order);
  return m;
};
E.wbsDescendants = (pid, id) => {
  const ch = E.wbsChildren(pid);
  const out = [];
  const walk = (x) => (ch[x] || []).forEach((c) => (out.push(c.id), walk(c.id)));
  walk(id);
  return out;
};
E.wbsLabel = (id) => {
  const w = S.wbs.find((x) => x.id === id);
  return w ? `${w.code} ${w.name}` : '—';
};
E.wbsDepth = (w) => w.code.split('.').length;
/** Renumber codes 1, 1.1, 1.1.1 … from the tree order. */
E.renumberWbs = (pid) => {
  const ch = E.wbsChildren(pid);
  const walk = (parent, prefix) =>
    (ch[parent] || []).forEach((w, i) => {
      w.code = prefix ? `${prefix}.${i + 1}` : String(i + 1);
      walk(w.id, w.code);
    });
  walk('root', '');
};
E.wbsOptions = (pid, leafOnly = false) => {
  const ch = E.wbsChildren(pid);
  const out = [];
  const walk = (parent) =>
    (ch[parent] || []).forEach((w) => {
      if (!leafOnly || !(ch[w.id] || []).length) out.push([w.id, ' '.repeat(E.wbsDepth(w) - 1) + w.code + ' ' + w.name]);
      walk(w.id);
    });
  walk('root');
  return out;
};

/* ---------- BOQ ---------- */
E.boqOf = (pid) => S.boq.filter((b) => b.projectId === pid);
E.boqAmount = (b) => (Number(b.qty) || 0) * (Number(b.price) || 0);
E.boqApprovedAmount = (b) => (b.approved ? b.approved.qty * b.approved.price : 0);
E.boqStatus = (b) => (!b.approved ? 'draft' : b.approved.qty !== b.qty || b.approved.price !== b.price ? 'changed' : 'approved');
/** Map wbsId -> {current, approved, baseline} rolled up over descendants */
E.wbsRollup = (pid) => {
  const cb = E.costBaseline(pid);
  const own = {};
  for (const b of E.boqOf(pid)) {
    const o = (own[b.wbsId] ||= { current: 0, approved: 0, baseline: 0, lines: 0 });
    o.current += E.boqAmount(b);
    o.approved += E.boqApprovedAmount(b);
    o.baseline += cb?.byBoq[b.id]?.amount || 0;
    o.lines++;
  }
  const ch = E.wbsChildren(pid);
  const res = {};
  const walk = (id) => {
    const r = { ...(own[id] || { current: 0, approved: 0, baseline: 0, lines: 0 }) };
    for (const c of ch[id] || []) {
      const cr = walk(c.id);
      r.current += cr.current;
      r.approved += cr.approved;
      r.baseline += cr.baseline;
      r.lines += cr.lines;
    }
    res[id] = r;
    return r;
  };
  res.root = walk('root');
  return res;
};

/* ---------- schedule / CPM ---------- */
E.actsOf = (pid) => S.activities.filter((a) => a.projectId === pid);
E.depsOf = (pid) => S.deps.filter((d) => d.projectId === pid);

/** Would adding from -> to create a cycle? (DFS from `to` along successors looking for `from`) */
E.wouldCycle = (pid, from, to) => {
  if (from === to) return true;
  const succ = U.groupBy(E.depsOf(pid), (d) => d.from);
  const seen = new Set();
  const stack = [to];
  while (stack.length) {
    const x = stack.pop();
    if (x === from) return true;
    if (seen.has(x)) continue;
    seen.add(x);
    for (const d of succ[x] || []) stack.push(d.to);
  }
  return false;
};

/**
 * Critical Path Method (Finish-to-Start) on the project's working calendar.
 * mode 'plan'  : pure plan from project start (used for baselines)
 * mode 'forecast': respects actual dates, % complete and the data date
 */
E.cpm = (pid, mode = 'forecast') => {
  const p = E.project(pid);
  const cal = E.calendar(p);
  const acts = E.actsOf(pid);
  const deps = E.depsOf(pid);
  const preds = U.groupBy(deps, (d) => d.to);
  const succs = U.groupBy(deps, (d) => d.from);
  const indeg = Object.fromEntries(acts.map((a) => [a.id, (preds[a.id] || []).length]));
  const queue = acts.filter((a) => !indeg[a.id]).map((a) => a.id);
  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const d of succs[id] || []) if (--indeg[d.to] === 0) queue.push(d.to);
  }
  if (order.length !== acts.length) throw new Error('Շրջանաձև կախվածություն ժամանակացույցում');
  const byId = Object.fromEntries(acts.map((a) => [a.id, a]));
  const startIdx = cal.idx(p.start);
  const dataIdx = cal.idx(S.dataDate);
  const r = {};
  for (const id of order) {
    const a = byId[id];
    const pct = E.activityPct(a);
    let es = startIdx;
    for (const d of preds[id] || []) es = Math.max(es, r[d.from].ef);
    let ef;
    if (mode === 'forecast') {
      if (a.actualStart) es = cal.idx(a.actualStart);
      if (a.actualFinish) ef = cal.idx(a.actualFinish) + 1;
      else if (a.actualStart) ef = Math.max(es + 1, dataIdx + Math.ceil(a.dur * (1 - pct)));
      else {
        es = Math.max(es, dataIdx);
        ef = es + a.dur;
      }
    } else ef = es + a.dur;
    r[id] = { es, ef, pct, done: mode === 'forecast' && !!a.actualFinish };
  }
  const finish = Math.max(startIdx + 1, ...order.map((id) => r[id].ef));
  for (const id of [...order].reverse()) {
    let lf = finish;
    for (const d of succs[id] || []) lf = Math.min(lf, r[d.to].ls);
    const x = r[id];
    x.lf = lf;
    x.ls = lf - (x.ef - x.es);
    x.tf = x.ls - x.es;
    x.critical = !x.done && x.tf <= 0;
    x.start = cal.date(x.es);
    x.finish = cal.date(x.ef - 1);
  }
  return { acts: r, finishIdx: finish, finish: cal.date(finish - 1), start: p.start, cal };
};

E.schedBaseline = (pid) => S.schedBaselines.filter((b) => b.projectId === pid).sort((a, b) => b.no - a.no)[0] || null;
E.costBaseline = (pid) => S.costBaselines.filter((b) => b.projectId === pid).sort((a, b) => b.no - a.no)[0] || null;

/** Activity % complete: derived from approved BOQ progress on its WBS (cost weighted), else manual. */
E.activityPct = (a) => {
  const lines = S.boq.filter((b) => b.wbsId === a.wbsId);
  if (!lines.length) return a.pct || 0;
  const cum = E.cumApprovedQty(a.projectId);
  let tot = 0,
    ev = 0;
  for (const b of lines) {
    const amt = (b.approved?.qty ?? b.qty) * (b.approved?.price ?? b.price);
    tot += amt;
    const q = b.approved?.qty ?? b.qty;
    ev += q ? amt * Math.min(1, (cum[b.id] || 0) / q) : 0;
  }
  return tot ? ev / tot : 0;
};

E.scheduleStatus = (pid) => {
  const cp = E.cpm(pid, 'forecast');
  const bl = E.schedBaseline(pid);
  const out = {};
  for (const a of E.actsOf(pid)) {
    const x = cp.acts[a.id];
    const b = bl?.items[a.id];
    const varDays = b ? U.diffDays(b.finish, x.finish) : null;
    const lateStart = !a.actualStart && b && b.start < S.dataDate;
    const late = !x.done && ((varDays != null && varDays > 0) || lateStart);
    out[a.id] = { ...x, baseline: b, varDays, late, criticalLate: late && x.critical };
  }
  return { rows: out, finish: cp.finish, baselineFinish: bl ? Object.values(bl.items).reduce((m, i) => (i.finish > m ? i.finish : m), '') : null, cp };
};

/* ---------- progress ---------- */
E.progressOf = (pid) => S.progress.filter((x) => x.projectId === pid);
E.cumApprovedQty = (pid, upTo = null) => {
  const m = {};
  for (const e of S.progress)
    if (e.projectId === pid && e.status === 'approved' && (!upTo || e.date <= upTo)) m[e.boqId] = (m[e.boqId] || 0) + e.qty;
  return m;
};
E.pendingQty = (pid) => {
  const m = {};
  for (const e of S.progress) if (e.projectId === pid && e.status === 'submitted') m[e.boqId] = (m[e.boqId] || 0) + e.qty;
  return m;
};

/* ---------- cost ---------- */
E.costCodesOf = (pid, user = E.user()) => {
  const p = E.project(pid);
  return S.costCodes.filter((c) => c.projectId === pid && (!c.internal || p.ownerOrgId === user.orgId)).sort((a, b) => a.code.localeCompare(b.code));
};
E.ccLabel = (id) => {
  const c = S.costCodes.find((x) => x.id === id);
  return c ? `${c.code} ${c.name}` : '—';
};
/** Cost transactions visible to the current user (internal ones only for the owner org). */
E.costTxOf = (pid, user = E.user()) => {
  const p = E.project(pid);
  return S.costTx.filter((t) => t.projectId === pid && (!t.internal || p.ownerOrgId === user.orgId));
};
E.issuesOf = (pid) => S.moves.filter((m) => m.projectId === pid && m.type === 'out' && m.status === 'approved');
/** Actual cost lines: manual/financial transactions + material issued from the warehouse (never receipts). */
E.actualLines = (pid, { includeInternal = false } = {}) => {
  const out = [];
  for (const t of E.costTxOf(pid)) if (includeInternal || !t.internal) out.push({ date: t.date, amount: t.amountAMD, costCodeId: t.costCodeId, wbsId: t.wbsId, category: t.category, src: 'tx', ref: t });
  for (const m of E.issuesOf(pid)) {
    const b = S.boq.find((x) => x.id === m.boqId);
    out.push({ date: m.date, amount: m.qty * m.unitCost, costCodeId: b?.costCodeId || null, wbsId: m.wbsId, category: 'Նյութ (պահեստից)', src: 'issue', ref: m });
  }
  return out;
};

/** Activity budget at completion from the cost baseline, spread over activities of the same WBS by duration. */
E.activityBac = (pid) => {
  const cb = E.costBaseline(pid);
  const acts = E.actsOf(pid);
  const byWbs = U.groupBy(acts, (a) => a.wbsId);
  const res = Object.fromEntries(acts.map((a) => [a.id, 0]));
  if (!cb) return res;
  const wbsById = Object.fromEntries(E.wbsOf(pid).map((w) => [w.id, w]));
  for (const [boqId, v] of Object.entries(cb.byBoq)) {
    const b = S.boq.find((x) => x.id === boqId);
    if (!b) continue;
    let w = b.wbsId;
    while (w && !byWbs[w]) w = wbsById[w]?.parentId;
    const list = byWbs[w];
    if (!list) continue;
    const td = U.sum(list, (a) => a.dur);
    for (const a of list) res[a.id] += (v.amount * a.dur) / td;
  }
  return res;
};

/** Earned value metrics at date t (defaults to data date). Null where not computable. */
E.evm = (pid, t = S.dataDate) => {
  const p = E.project(pid);
  const cb = E.costBaseline(pid);
  const sb = E.schedBaseline(pid);
  if (!cb || !sb) return { BAC: null, PV: null, EV: null, AC: null, SV: null, CV: null, SPI: null, CPI: null, missing: !cb ? 'Cost Baseline' : 'Schedule Baseline' };
  const cal = E.calendar(p);
  const bac = E.activityBac(pid);
  const done = cal.doneBy(t);
  let PV = 0;
  for (const a of E.actsOf(pid)) {
    const b = sb.items[a.id];
    if (!b) continue;
    const es = cal.idx(b.start);
    const frac = U.clamp((done - es) / Math.max(1, b.dur), 0, 1);
    PV += (bac[a.id] || 0) * frac;
  }
  const cum = E.cumApprovedQty(pid, t);
  let EV = 0;
  for (const [boqId, v] of Object.entries(cb.byBoq)) EV += v.qty ? v.amount * Math.min(1, (cum[boqId] || 0) / v.qty) : 0;
  const AC = U.sum(E.actualLines(pid).filter((l) => l.date <= t), (l) => l.amount);
  const BAC = cb.total;
  const div = (a, b) => (b ? a / b : null);
  const CPI = div(EV, AC);
  return {
    BAC, PV, EV, AC,
    SV: EV - PV,
    CV: EV - AC,
    SPI: div(EV, PV),
    CPI,
    EAC: CPI ? BAC / CPI : null,
    planPct: div(PV, BAC),
    actualPct: div(EV, BAC),
  };
};

E.evmSeries = (pid) => {
  const p = E.project(pid);
  const sb = E.schedBaseline(pid);
  const end = sb ? Object.values(sb.items).reduce((m, i) => (i.finish > m ? i.finish : m), p.start) : p.finish;
  const months = [...new Set([...U.monthEnds(p.start, end > S.dataDate ? end : S.dataDate), S.dataDate])].sort();
  const labels = months.map((m) => (m === S.dataDate ? "Այսօր" : U.monthLabel(m)));
  const pts = months.map((m) => {
    const t = m > S.dataDate ? m : m;
    const e = E.evm(pid, t);
    return { m, PV: e.PV, EV: m <= S.dataDate ? e.EV : null, AC: m <= S.dataDate ? e.AC : null };
  });
  // ensure the data date itself is a point
  return { labels, pts };
};

/** Overall physical progress using the project's weighting method */
E.overallProgress = (pid) => {
  const p = E.project(pid);
  if (p.weighting === 'duration') {
    const acts = E.actsOf(pid);
    const td = U.sum(acts, (a) => a.dur);
    return td ? U.sum(acts, (a) => a.dur * E.activityPct(a)) / td : null;
  }
  const e = E.evm(pid);
  return e.actualPct;
};

/* ---------- warehouse ---------- */
E.materialById = (id) => S.materials.find((m) => m.id === id);
E.movesOf = (pid) => S.moves.filter((m) => m.projectId === pid);
/** Running stock & moving-average cost per material (approved moves, chronological). */
E.stock = (pid, upToMoveId = null) => {
  const st = {};
  const list = E.movesOf(pid)
    .filter((m) => m.status === 'approved')
    .sort((a, b) => (a.date === b.date ? (a.type === 'in' ? -1 : 1) : a.date < b.date ? -1 : 1));
  for (const m of list) {
    if (m.id === upToMoveId) break;
    const s = (st[m.materialId] ||= { qty: 0, avg: 0, inQty: 0, outQty: 0, value: 0 });
    if (m.type === 'in') {
      s.avg = s.qty + m.qty > 0 ? (s.qty * s.avg + m.qty * m.unitCost) / (s.qty + m.qty) : m.unitCost;
      s.qty += m.qty;
      s.inQty += m.qty;
    } else {
      s.qty -= m.qty;
      s.outQty += m.qty;
    }
    s.value = s.qty * s.avg;
  }
  return st;
};
E.onOrder = (pid) => {
  const m = {};
  for (const po of S.pos.filter((x) => x.projectId === pid))
    for (const l of po.lines) {
      const rec = U.sum(S.moves.filter((x) => x.poId === po.id && x.materialId === l.materialId && x.type === 'in'), (x) => x.qty);
      m[l.materialId] = (m[l.materialId] || 0) + Math.max(0, l.qty - rec);
    }
  return m;
};
/** Planned material demand per WBS from approved BOQ × consumption norms */
E.materialPlan = (pid) => {
  const out = {};
  for (const b of E.boqOf(pid))
    for (const n of b.norms || []) {
      const k = b.wbsId + '|' + n.materialId;
      out[k] = (out[k] || 0) + (b.approved?.qty ?? b.qty) * n.rate;
    }
  return out;
};
E.shortages = (pid) => {
  const st = E.stock(pid);
  const oo = E.onOrder(pid);
  const horizon = U.addDays(S.dataDate, 30);
  const need = {};
  for (const r of S.reqs.filter((x) => x.projectId === pid && x.status !== 'closed' && x.needBy <= horizon)) {
    const issued = U.sum(S.moves.filter((m) => m.reqId === r.id && m.type === 'out' && m.status === 'approved'), (m) => m.qty);
    need[r.materialId] = (need[r.materialId] || 0) + Math.max(0, r.qty - issued);
  }
  return Object.entries(need)
    .map(([mid, q]) => ({ material: E.materialById(mid), need: q, stock: st[mid]?.qty || 0, onOrder: oo[mid] || 0, gap: q - (st[mid]?.qty || 0) - (oo[mid] || 0) }))
    .filter((x) => x.need > 0)
    .sort((a, b) => b.gap - a.gap);
};

/* ---------- tasks & approvals ---------- */
E.tasksOf = (pid) => S.tasks.filter((t) => t.projectId === pid);
E.overdueTasks = (pid) => E.tasksOf(pid).filter((t) => t.status !== 'done' && t.due && t.due < S.dataDate);

E.docsOf = (pid, user = E.user()) => {
  const p = E.project(pid);
  return S.docs.filter((d) => d.projectId === pid && (!d.confidential || p.ownerOrgId === user.orgId));
};
E.docCurrentStep = (d) => d.flow.find((s) => !s.decision);
E.canDecideDoc = (d, user = E.user()) => {
  const step = E.docCurrentStep(d);
  if (d.status !== 'pending' || !step) return false;
  const p = E.project(d.projectId);
  return E.roleIn(p, user) === step.role || E.roleIn(p, user) === 'org_admin';
};

/** Everything waiting for the current user's decision in a project */
E.pendingApprovals = (pid, user = E.user()) => {
  const p = E.project(pid);
  const out = [];
  if (E.can('progress', 'a', p, user))
    for (const e of E.progressOf(pid).filter((x) => x.status === 'submitted'))
      out.push({ kind: 'Կատարողական', text: `${S.boq.find((b) => b.id === e.boqId)?.code} — ${U.num(e.qty, 2)} ${S.boq.find((b) => b.id === e.boqId)?.unit}`, by: e.by, at: e.at, route: 'progress' });
  if (E.can('procurement', 'a', p, user))
    for (const r of S.prs.filter((x) => x.projectId === pid && x.status === 'submitted')) out.push({ kind: 'Գնման հայտ', text: r.no, by: r.by, at: r.at, route: 'procurement' });
  if (E.can('warehouse', 'a', p, user))
    for (const m of E.movesOf(pid).filter((x) => x.type === 'out' && x.status === 'pending'))
      out.push({ kind: 'Պահեստի ելք', text: `${m.no} · ${E.materialById(m.materialId)?.name} ${U.num(m.qty, 2)}`, by: m.by, at: m.at, route: 'warehouse' });
  for (const d of E.docsOf(pid, user).filter((x) => E.canDecideDoc(x, user)))
    out.push({ kind: 'Փաստաթուղթ', text: d.title, by: d.versions[d.versions.length - 1].by, at: d.versions[d.versions.length - 1].at, route: 'docs' });
  if (E.can('wbs', 'a', p, user)) {
    const n = E.boqOf(pid).filter((b) => E.boqStatus(b) !== 'approved').length;
    if (n) out.push({ kind: 'BOQ', text: `${n} չհաստատված տող`, by: null, at: null, route: 'wbs' });
  }
  return out;
};
