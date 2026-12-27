/* Exact PM — WBS/BOQ and Schedule (Gantt + CPM) */
'use strict';

E.UNITS = ['մ', 'մ²', 'մ³', 'տ', 'կգ', 'հատ', 'կոմպլ.', 'ամիս', 'աշխ.օր'];

/* ================= WBS & BOQ ================= */
V.wbs = {
  title: 'WBS և BOQ',
  group: 'Պլանավորում',
  icon: 'tree',
  mod: 'wbs',
  collapsed: new Set(),
  filter: 'all',
  render(el) {
    const p = E.project();
    const roll = E.wbsRollup(p.id);
    const ch = E.wbsChildren(p.id);
    const boqByW = U.groupBy(E.boqOf(p.id), (b) => b.wbsId);
    const money = UI.canMoney();
    const pendingN = E.boqOf(p.id).filter((b) => E.boqStatus(b) !== 'approved').length;
    const depth = Math.max(0, ...E.wbsOf(p.id).map(E.wbsDepth));
    const rows = [];
    const f = this.filter;
    const lineVisible = (b) => f === 'all' || E.boqStatus(b) === f || (f === 'pending' && E.boqStatus(b) !== 'approved');
    const hasVisible = (wid) => (boqByW[wid] || []).some(lineVisible) || (ch[wid] || []).some((c) => hasVisible(c.id));
    const walk = (parent) =>
      (ch[parent] || []).forEach((w) => {
        if (f !== 'all' && !hasVisible(w.id)) return;
        const d = E.wbsDepth(w);
        const r = roll[w.id];
        const kids = (ch[w.id] || []).length + (boqByW[w.id] || []).length;
        const col = this.collapsed.has(w.id);
        const diff = r.current - r.approved;
        rows.push(`<tr class="grp" data-w="${w.id}">
          <td><div class="tree-name" style="padding-left:${(d - 1) * 16}px">${kids ? `<button class="tree-toggle" data-tg="${w.id}">${col ? '▶' : '▼'}</button>` : '<span style="width:18px"></span>'}<span class="code">${w.code}</span></div></td>
          <td style="min-width:300px"><b>${U.esc(w.name)}</b> <span class="small muted">· L${d}</span></td><td></td><td></td><td></td>
          <td class="num">${money ? U.money(r.current) : '🔒'}</td><td class="num">${money ? U.money(r.approved) : '🔒'}</td>
          <td>${diff ? UI.chip(money ? `Δ ${U.mln(diff)}` : 'Փոփոխություն', 'amber') : ''}</td>
          <td class="act">${E.can('wbs', 'c') ? `<button class="btn btn-sm" data-addw="${w.id}" title="Ավելացնել WBS ենթատարր">+W</button> <button class="btn btn-sm" data-addb="${w.id}" title="Ավելացնել BOQ տող">+B</button>` : ''}</td></tr>`);
        if (col) return;
        for (const b of (boqByW[w.id] || []).filter(lineVisible)) {
          const st = E.boqStatus(b);
          rows.push(`<tr data-b="${b.id}" style="cursor:pointer">
            <td><div style="padding-left:${d * 16 + 18}px" class="code">${b.code}</div></td>
            <td style="min-width:300px">${U.esc(b.desc)}<div class="small muted">${U.esc(E.ccLabel(b.costCodeId))}</div></td>
            <td>${U.esc(b.unit)}</td>
            <td class="num">${U.num(b.qty, 2)}${b.approved && b.approved.qty !== b.qty ? `<div class="small muted"><s>${U.num(b.approved.qty, 2)}</s></div>` : ''}</td>
            <td class="num">${money ? U.num(b.price) : '🔒'}${money && b.approved && b.approved.price !== b.price ? `<div class="small muted"><s>${U.num(b.approved.price)}</s></div>` : ''}</td>
            <td class="num">${money ? U.money(E.boqAmount(b)) : '🔒'}</td>
            <td class="num">${money ? (b.approved ? U.money(E.boqApprovedAmount(b)) : '—') : '🔒'}</td>
            <td>${UI.status(st)}</td><td class="act"><button class="btn btn-sm" data-hist="${b.id}" title="Փոփոխությունների պատմություն">🕘</button></td></tr>`);
        }
        walk(w.id);
      });
    walk('root');
    el.innerHTML = `
      <div class="page-actions">
        <div class="seg" id="flt">${[['all', 'Բոլորը'], ['pending', `Չհաստատված (${pendingN})`]].map(([k, l]) => `<button data-f="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <button class="btn btn-sm" id="expAll">Բացել բոլորը</button><button class="btn btn-sm" id="colAll">Փակել</button>
        <span class="sp"></span>
        ${UI.btn('⬇ Excel ձևանմուշ', 'wbs', 'v', 'id="tpl"')}
        ${UI.btn('⬆ Ներմուծել Excel', 'wbs', 'c', 'id="imp"')}
        ${UI.btn('⬇ Արտահանել', 'wbs', 'x', 'id="exp"')}
        ${UI.btn('+ WBS բաժին', 'wbs', 'c', 'id="addRoot"')}
        ${UI.btn(`✓ Հաստատել փոփոխությունները${pendingN ? ` (${pendingN})` : ''}`, 'wbs', 'a', `id="approveAll" ${pendingN ? '' : 'disabled'}`, 'btn btn-green')}
      </div>
      <div class="grid g4" style="margin-bottom:16px">
        ${UI.kpi('WBS տարրեր', E.wbsOf(p.id).length, `Մակարդակներ՝ ${depth} · ավտոմատ կոդավորում`)}
        ${UI.kpi('BOQ տողեր', E.boqOf(p.id).length, `${pendingN} չհաստատված`)}
        ${UI.moneyKpi('Ընթացիկ արժեք', roll.root.current, 'Quantity × Unit Price')}
        ${UI.moneyKpi('Հաստատված արժեք', roll.root.approved, roll.root.current !== roll.root.approved ? `Չհաստատված տարբերություն՝ ${U.mln(roll.root.current - roll.root.approved)}` : 'Համընկնում է ընթացիկի հետ')}
      </div>
      ${pendingN ? `<div class="info warn" style="margin-bottom:14px">⚠ <span><b>${pendingN} BOQ տող</b> ունի չհաստատված փոփոխություն կամ նոր է։ Չհաստատված արժեքները <b>չեն փոխում</b> հաստատված բազային տվյալները և Cost Baseline-ը, մինչև հաստատումը։</span></div>` : ''}
      <div class="card"><div class="card-b flush">
        ${UI.table(['Կոդ', 'WBS / BOQ նկարագրություն', 'Միավոր', { t: 'Քանակ', cls: 'num' }, { t: 'Միավոր գին', cls: 'num' }, { t: 'Ընթացիկ գումար', cls: 'num' }, { t: 'Հաստատված', cls: 'num' }, 'Կարգավիճակ', ''], rows, {
          foot: `<tr><td></td><td>Ընդամենը</td><td></td><td></td><td></td><td class="num">${money ? U.money(roll.root.current) : '🔒'}</td><td class="num">${money ? U.money(roll.root.approved) : '🔒'}</td><td></td><td></td></tr>`,
        })}
      </div></div>`;

    UI.on(el, '[data-f]', 'click', (b) => ((this.filter = b.dataset.f), App.render()));
    UI.on(el, '[data-tg]', 'click', (b, e) => {
      e.stopPropagation();
      const id = b.dataset.tg;
      this.collapsed.has(id) ? this.collapsed.delete(id) : this.collapsed.add(id);
      App.render();
    });
    U.$('#expAll').onclick = () => (this.collapsed.clear(), App.render());
    U.$('#colAll').onclick = () => (E.wbsOf(p.id).filter((w) => E.wbsDepth(w) >= 2).forEach((w) => this.collapsed.add(w.id)), App.render());
    UI.on(el, '[data-addw]', 'click', (b, e) => (e.stopPropagation(), this.wbsDialog(p, b.dataset.addw)));
    UI.on(el, '[data-addb]', 'click', (b, e) => (e.stopPropagation(), this.boqDialog(p, null, b.dataset.addb)));
    U.$('#addRoot').onclick = () => this.wbsDialog(p, null);
    UI.on(el, 'tr[data-w]', 'dblclick', (r) => E.can('wbs', 'e') && this.wbsDialog(p, null, r.dataset.w));
    UI.on(el, 'tr[data-b]', 'click', (r, e) => {
      if (e.target.closest('[data-hist]')) return;
      this.boqDialog(p, r.dataset.b);
    });
    UI.on(el, '[data-hist]', 'click', (b) => this.history(b.dataset.hist));
    U.$('#approveAll').onclick = () => {
      const lines = E.boqOf(p.id).filter((b) => E.boqStatus(b) !== 'approved');
      U.confirm('Հաստատել BOQ փոփոխությունները', `${lines.length} տող կհաստատվի։ <br><span class="muted">Cost Baseline-ը ավտոմատ չի փոխվում․ նոր Baseline-ը ստեղծվում է «Բյուջե» բաժնում՝ վերահսկվող գործընթացով։</span>`, () => {
        const u = E.user();
        for (const b of lines) {
          b.history.push({ at: Date.now(), by: u.id, text: b.approved ? `Հաստատվեց՝ ${U.num(b.approved.qty, 2)}×${U.num(b.approved.price)} → ${U.num(b.qty, 2)}×${U.num(b.price)}` : 'Հաստատվեց' });
          b.approved = { qty: b.qty, price: b.price, at: Date.now(), by: u.id };
        }
        E.audit('BOQ', null, 'APPROVE', `Հաստատվեց ${lines.length} BOQ տող`);
        UI.commit(`${lines.length} BOQ տող հաստատվեց`);
      });
    };
    U.$('#tpl').onclick = () => this.template(p);
    U.$('#exp').onclick = () => this.exportXlsx(p);
    U.$('#imp').onclick = () => this.importDialog(p);
  },
  wbsDialog(p, parentId, editId = null) {
    const w = editId ? S.wbs.find((x) => x.id === editId) : null;
    const parent = parentId ? S.wbs.find((x) => x.id === parentId) : null;
    U.modal({
      title: w ? `Խմբագրել ${w.code}` : parent ? `Նոր ենթատարր՝ ${parent.code} ${parent.name}` : 'Նոր WBS բաժին',
      body: `<form>${U.field('Անվանում', U.input('name', w?.name || '', 'required'))}<div class="info small">Կոդը գեներացվում է ավտոմատ՝ ըստ կառուցվածքի (օր․ 2.1.1.1.1)։</div></form>`,
      onOk(v) {
        if (!v.name) return 'Լրացրեք անվանումը';
        if (w) {
          E.audit('WBS', w.id, 'EDIT', `${w.code}՝ «${w.name}» → «${v.name}»`);
          w.name = v.name;
        } else {
          const sib = S.wbs.filter((x) => x.projectId === p.id && x.parentId === (parentId || null));
          const nw = { id: U.uid('w'), projectId: p.id, parentId: parentId || null, code: '', name: v.name, order: sib.length };
          S.wbs.push(nw);
          E.renumberWbs(p.id);
          E.audit('WBS', nw.id, 'CREATE', `Ստեղծվեց WBS ${nw.code} ${v.name}`);
        }
        UI.commit('WBS-ը թարմացվեց');
      },
    });
  },
  boqDialog(p, id, wbsId) {
    const b = id ? S.boq.find((x) => x.id === id) : null;
    const canEdit = b ? E.can('wbs', 'e') : E.can('wbs', 'c');
    const money = UI.canMoney();
    const cum = b ? E.cumApprovedQty(p.id)[b.id] || 0 : 0;
    U.modal({
      title: b ? `BOQ ${b.code}` : 'Նոր BOQ տող',
      wide: !!b,
      hideOk: !canEdit,
      body: `<form class="form-grid">
        <div class="full">${U.field('Նկարագրություն', U.input('desc', b?.desc || '', `required ${canEdit ? '' : 'disabled'}`))}</div>
        ${U.field('WBS փաթեթ', U.select('wbsId', E.wbsOptions(p.id), b?.wbsId || wbsId, canEdit ? '' : 'disabled'), 'BOQ տողը կապված է մեկ հիմնական աշխատանքային փաթեթի հետ')}
        ${U.field('Cost Code', U.select('costCodeId', E.costCodesOf(p.id).filter((c) => !c.internal).map((c) => [c.id, `${c.code} ${c.name}`]), b?.costCodeId, canEdit ? '' : 'disabled'))}
        ${U.field('Չափման միավոր', U.select('unit', E.UNITS, b?.unit || 'մ³', canEdit ? '' : 'disabled'))}
        ${U.field('Քանակ', U.input('qty', b?.qty ?? '', `type="number" step="0.01" min="0" required ${canEdit ? '' : 'disabled'}`))}
        ${money ? U.field('Միավոր գին (֏)', U.input('price', b?.price ?? '', `type="number" step="1" min="0" required ${canEdit ? '' : 'disabled'}`)) : ''}
        ${b ? `<div class="full">
          <div class="grid g4" style="gap:8px;margin:4px 0 12px">
            ${UI.kpi('Կարգավիճակ', UI.status(E.boqStatus(b)))}
            ${UI.kpi('Հաստատված', b.approved ? `${U.num(b.approved.qty, 2)} ${b.unit}` : '—', b.approved && money ? `× ${U.num(b.approved.price)} ֏` : '')}
            ${UI.kpi('Կատարված (հաստ.)', `${U.num(cum, 2)} ${b.unit}`, U.pct(b.qty ? cum / b.qty : null))}
            ${UI.kpi('Գումար', money ? U.mln(E.boqAmount(b)) : '🔒')}
          </div>
          <h3 style="margin:6px 0">Փոփոխությունների պատմություն</h3>
          <div class="timeline">${b.history.slice().reverse().map((h) => `<div class="ev"><b>${U.esc(E.uname(h.by))}</b> · <span class="muted small">${U.dt(h.at)}</span><div>${U.esc(h.text)}</div></div>`).join('')}</div>
        </div>` : ''}
      </form>`,
      onOk(v) {
        const qty = Number(v.qty);
        const price = money ? Number(v.price) : b?.price || 0;
        if (!v.desc) return 'Լրացրեք նկարագրությունը';
        if (!(qty > 0)) return 'Քանակը պետք է լինի դրական թիվ';
        if (money && !(price >= 0) ) return 'Միավոր գինը սխալ է';
        if (b && qty < cum) return `Քանակը չի կարող լինել փոքր արդեն հաստատված կատարողականից (${U.num(cum, 2)} ${b.unit})`;
        const u = E.user();
        if (b) {
          const ch = [];
          if (b.qty !== qty) ch.push(`քանակ ${U.num(b.qty, 2)} → ${U.num(qty, 2)}`);
          if (b.price !== price) ch.push(`գին ${U.num(b.price)} → ${U.num(price)}`);
          if (b.desc !== v.desc) ch.push('նկարագրություն');
          if (b.wbsId !== v.wbsId) ch.push(`WBS → ${E.wbsLabel(v.wbsId)}`);
          Object.assign(b, { desc: v.desc, wbsId: v.wbsId, costCodeId: v.costCodeId, unit: v.unit, qty, price });
          if (ch.length) {
            b.history.push({ at: Date.now(), by: u.id, text: 'Խմբագրում՝ ' + ch.join(', ') + (b.approved ? ' (սպասում է հաստատման)' : '') });
            E.audit('BOQ', b.id, 'EDIT', `${b.code}՝ ${ch.join(', ')}`);
            E.notify(E.usersWith(p, 'wbs', 'a').map((x) => x.id), `BOQ ${b.code} փոփոխվել է և սպասում է հաստատման`, 'wbs');
          }
        } else {
          const w = S.wbs.find((x) => x.id === v.wbsId);
          const n = S.boq.filter((x) => x.wbsId === v.wbsId).length + 1;
          const nb = { id: U.uid('b'), projectId: p.id, wbsId: v.wbsId, code: `${w.code}-${String(n).padStart(2, '0')}`, desc: v.desc, unit: v.unit, qty, price, costCodeId: v.costCodeId, norms: [], approved: null, history: [{ at: Date.now(), by: u.id, text: 'Ստեղծվել է (նախնական)' }] };
          S.boq.push(nb);
          E.audit('BOQ', nb.id, 'CREATE', `Ստեղծվեց BOQ ${nb.code} · ${v.desc}`);
        }
        UI.commit('BOQ տողը պահպանվեց');
      },
    });
  },
  history(id) {
    const b = S.boq.find((x) => x.id === id);
    U.modal({ title: `Պատմություն — ${b.code}`, hideOk: true, body: `<div class="timeline">${b.history.slice().reverse().map((h) => `<div class="ev"><b>${U.esc(E.uname(h.by))}</b> · <span class="muted small">${U.dt(h.at)}</span><div>${U.esc(h.text)}</div></div>`).join('')}</div>` });
  },
  HEAD: ['WBS կոդ', 'WBS անվանում', 'BOQ նկարագրություն', 'Չափման միավոր', 'Քանակ', 'Միավոր գին', 'Cost Code'],
  template(p, withSample = false) {
    const rows = [this.HEAD];
    if (withSample) {
      rows.push(
        ['8', 'Լրացուցիչ աշխատանքներ', '', '', '', '', ''],
        ['8.1', 'Ավտոկայանատեղի', 'Ասֆալտբետոնե ծածկ', 'մ²', 1800, 9500, 'CC-11'],
        ['8.1', 'Ավտոկայանատեղի', 'Եզրաքար', 'մ', 640, 6200, 'CC-11'],
        ['8.2', 'Արտաքին լուսավորություն', 'Լուսատու հենասյուն', 'հատ', 24, 'երեք հարյուր հազար', 'CC-07'],
        ['8.3', 'Խաղահրապարակ', 'Ռետինե ծածկ', 'մ²', -120, 14000, 'CC-11'],
        ['9.4.2', 'Տաղավար', 'Մետաղական տաղավար', 'հատ', 2, 1500000, 'CC-11'],
        ['8.1', 'Ավտոկայանատեղի', 'Գծանշում', 'կմ', 2, 85000, 'CC-11'],
        ['5.2', 'Բարեկարգում', 'Տարածքի բարեկարգում և կանաչապատում', 'մ²', 2400, 22000, 'CC-11'],
        ['8.4', 'Ցանկապատ', 'Մետաղական ցանկապատ', 'մ', 210, 26000, 'CC-77'],
      );
    } else rows.push(['1', 'Նախապատրաստական աշխատանքներ', '', '', '', '', ''], ['1.1', 'Տեղամասի նախապատրաստում', 'Տեղամասի մաքրում', 'մ²', 1000, 1800, 'CC-01']);
    const units = ['Թույլատրելի միավորներ', ...E.UNITS];
    U.download(U.xlsx([{ name: 'WBS_BOQ', rows, headerRow: 0, widths: [10, 30, 44, 14, 10, 12, 10] }, { name: 'Ցուցումներ', rows: [['Սյունակ', 'Կանոն'], ['WBS կոդ', 'Ձևաչափ 1, 1.2, 1.2.3 … (մինչև 6 մակարդակ)։ Ծնող տարրը պետք է գոյություն ունենա կամ լինի ավելի վերև։'], ['Քանակ', 'Դրական թիվ'], ['Միավոր գին', 'Ոչ բացասական թիվ (֏)'], ['Cost Code', 'Գոյություն ունեցող կոդ, օր․ CC-02'], [], units], headerRow: 0, widths: [22, 90] }]), withSample ? 'BOQ_import_sample_with_errors.xlsx' : 'Exact_WBS_BOQ_template.xlsx');
  },
  exportXlsx(p) {
    const money = UI.canMoney();
    const rows = [['Exact PM · ' + p.code + ' ' + p.name], ['WBS / BOQ արտահանում · ' + U.d(S.dataDate)], [], this.HEAD.concat(money ? ['Գումար', 'Հաստատված գումար', 'Կարգավիճակ'] : ['Կարգավիճակ'])];
    const ch = E.wbsChildren(p.id);
    const boqByW = U.groupBy(E.boqOf(p.id), (b) => b.wbsId);
    const roll = E.wbsRollup(p.id);
    const walk = (parent) =>
      (ch[parent] || []).forEach((w) => {
        rows.push([{ v: w.code, bold: true }, { v: w.name, bold: true }, '', '', '', '', '', ...(money ? [{ v: roll[w.id].current, bold: true }, { v: roll[w.id].approved, bold: true }] : []), '']);
        for (const b of boqByW[w.id] || []) {
          const cc = S.costCodes.find((c) => c.id === b.costCodeId);
          rows.push([w.code, w.name, b.desc, b.unit, b.qty, money ? b.price : '', cc?.code || '', ...(money ? [E.boqAmount(b), E.boqApprovedAmount(b)] : []), UI.STATUS[E.boqStatus(b)][0]]);
        }
        walk(w.id);
      });
    walk('root');
    U.download(U.xlsx([{ name: 'WBS_BOQ', rows, headerRow: 3, widths: [10, 30, 46, 10, 10, 12, 10, 16, 16, 18] }]), `${p.code}_WBS_BOQ_${S.dataDate}.xlsx`);
    E.audit('BOQ', null, 'EXPORT', 'WBS/BOQ արտահանվեց Excel');
    E.save();
  },
  importDialog(p) {
    let parsed = null;
    const m = U.modal({
      title: 'WBS/BOQ ներմուծում Excel-ից',
      wide: true,
      okText: 'Ներմուծել վավեր տողերը',
      body: `<div class="drop-zone"><div style="font-size:26px">📄</div><p>Ընտրեք .xlsx կամ .csv ֆայլ՝ Exact WBS/BOQ ձևանմուշով</p>
          <input type="file" id="impFile" accept=".xlsx,.csv"><p class="small muted">Դեմոյի համար՝ <a href="#" id="sample">ներբեռնել օրինակ ֆայլ (ներառում է սխալներ)</a> · <a href="#" id="tpl2">դատարկ ձևանմուշ</a></p></div>
          <div id="impRes" class="mt"></div>`,
      onOk: () => {
        if (!parsed) return 'Նախ ընտրեք ֆայլ';
        if (!parsed.ok.length) return 'Վավեր տողեր չկան';
        const u = E.user();
        let created = 0;
        for (const r of parsed.ok) {
          if (r.kind === 'wbs') {
            S.wbs.push(r.node);
            created++;
          } else S.boq.push({ ...r.line, history: [{ at: Date.now(), by: u.id, text: `Ներմուծվել է Excel-ից (${parsed.file})` }] });
        }
        E.renumberWbs(p.id);
        E.audit('BOQ', null, 'IMPORT', `Excel ներմուծում (${parsed.file})՝ ${parsed.ok.filter((x) => x.kind === 'boq').length} BOQ տող, ${created} WBS, ${parsed.errors.length} սխալ մերժվեց`);
        UI.commit(`Ներմուծվեց ${parsed.ok.length} տող (նախնական կարգավիճակով)`);
      },
    });
    U.$('#sample', m.wrap).onclick = (e) => (e.preventDefault(), this.template(p, true));
    U.$('#tpl2', m.wrap).onclick = (e) => (e.preventDefault(), this.template(p));
    U.$('#impFile', m.wrap).onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const rows = await U.readTable(file);
        parsed = this.validateImport(p, rows);
        parsed.file = file.name;
        U.$('#impRes', m.wrap).innerHTML = `
          <div class="grid g3" style="margin-bottom:12px">${UI.kpi('Ընդամենը տողեր', parsed.total)}${UI.kpi('Վավեր', `<span class="pos">${parsed.ok.length}</span>`)}${UI.kpi('Սխալներ', `<span class="${parsed.errors.length ? 'neg' : ''}">${parsed.errors.length}</span>`)}</div>
          ${parsed.errors.length ? `<h3 style="margin-bottom:6px">Ներմուծման սխալների ցանկ</h3>${UI.table(['Տող', 'Սյունակ', 'Արժեք', 'Սխալ'], parsed.errors.map((x) => `<tr><td>${x.row}</td><td>${U.esc(x.col)}</td><td class="code">${U.esc(x.val)}</td><td class="neg">${U.esc(x.msg)}</td></tr>`), { maxH: 220 })}` : ''}
          ${parsed.ok.length ? `<h3 style="margin:12px 0 6px">Վավեր տողեր (կներմուծվեն որպես նախնական)</h3>${UI.table(['Տող', 'Տեսակ', 'Կոդ', 'Նկարագրություն', 'Քանակ', 'Գին'], parsed.ok.map((x) => `<tr><td>${x.row}</td><td>${x.kind === 'wbs' ? UI.chip('Նոր WBS', 'violet') : UI.chip('BOQ', 'blue')}</td><td class="code">${U.esc(x.code)}</td><td>${U.esc(x.kind === 'wbs' ? x.node.name : x.line.desc)}</td><td class="num">${x.kind === 'boq' ? U.num(x.line.qty, 2) + ' ' + x.line.unit : ''}</td><td class="num">${x.kind === 'boq' ? U.num(x.line.price) : ''}</td></tr>`), { maxH: 220 })}` : ''}`;
      } catch (err) {
        U.$('#impRes', m.wrap).innerHTML = `<div class="info bad">${U.esc(err.message)}</div>`;
      }
    };
  },
  validateImport(p, rows) {
    const errors = [];
    const ok = [];
    const head = (rows[0] || []).map((x) => String(x).trim());
    const missing = this.HEAD.filter((h) => !head.includes(h));
    if (missing.length) {
      errors.push({ row: 1, col: 'Վերնագիր', val: missing.join(', '), msg: 'Բացակայում են պարտադիր սյունակներ' });
      return { errors, ok, total: Math.max(0, rows.length - 1) };
    }
    const ix = Object.fromEntries(this.HEAD.map((h) => [h, head.indexOf(h)]));
    const codeMap = Object.fromEntries(E.wbsOf(p.id).map((w) => [w.code, w]));
    const newCodes = {};
    const cc = Object.fromEntries(E.costCodesOf(p.id).filter((c) => !c.internal).map((c) => [c.code, c.id]));
    const seen = new Set(E.boqOf(p.id).map((b) => b.wbsId + '|' + b.desc.trim().toLowerCase()));
    let total = 0;
    rows.slice(1).forEach((r, i) => {
      const rowNo = i + 2;
      const get = (h) => (r[ix[h]] ?? '').toString().trim();
      if (r.every((c) => String(c).trim() === '')) return;
      total++;
      const code = get('WBS կոդ');
      const wname = get('WBS անվանում');
      const desc = get('BOQ նկարագրություն');
      const err = (col, val, msg) => errors.push({ row: rowNo, col, val, msg });
      if (!/^\d+(\.\d+){0,5}$/.test(code)) return err('WBS կոդ', code, 'Սխալ ձևաչափ (օր․ 2.1.3) կամ 6-ից ավելի մակարդակ');
      let node = codeMap[code] || newCodes[code];
      if (!node) {
        const parentCode = code.includes('.') ? code.slice(0, code.lastIndexOf('.')) : null;
        const parent = parentCode ? codeMap[parentCode] || newCodes[parentCode] : null;
        if (parentCode && !parent) return err('WBS կոդ', code, `Ծնող տարրը (${parentCode}) գոյություն չունի`);
        if (!wname) return err('WBS անվանում', '', 'Նոր WBS տարրի համար անվանումը պարտադիր է');
        node = { id: U.uid('w'), projectId: p.id, parentId: parent ? parent.id : null, code, name: wname, order: 1000 + Number(code.split('.').pop()), isNew: true };
      }
      const commitNode = () => {
        if (node.isNew && !newCodes[code]) {
          delete node.isNew;
          newCodes[code] = node;
          ok.push({ row: rowNo, kind: 'wbs', code, node });
        }
      };
      if (!desc) return commitNode();
      const unit = get('Չափման միավոր');
      const qty = Number(String(r[ix['Քանակ']]).replace(',', '.'));
      const price = Number(String(r[ix['Միավոր գին']]).replace(',', '.'));
      const ccode = get('Cost Code');
      if (!E.UNITS.includes(unit)) return err('Չափման միավոր', unit, `Անթույլատրելի միավոր (թույլատրելի՝ ${E.UNITS.join(', ')})`);
      if (!isFinite(qty) || qty <= 0) return err('Քանակ', get('Քանակ'), 'Քանակը պետք է լինի դրական թիվ');
      if (!isFinite(price) || price < 0) return err('Միավոր գին', get('Միավոր գին'), 'Միավոր գինը պետք է լինի թիվ');
      if (!cc[ccode]) return err('Cost Code', ccode, 'Cost Code-ը գոյություն չունի');
      const key = node.id + '|' + desc.toLowerCase();
      if (seen.has(key)) return err('BOQ նկարագրություն', desc, 'Կրկնակի ներմուծում՝ նույն WBS-ում այս տողն արդեն կա');
      seen.add(key);
      commitNode();
      const n = S.boq.filter((x) => x.wbsId === node.id).length + ok.filter((x) => x.kind === 'boq' && x.line.wbsId === node.id).length + 1;
      ok.push({ row: rowNo, kind: 'boq', code: `${code}-${String(n).padStart(2, '0')}`, line: { id: U.uid('b'), projectId: p.id, wbsId: node.id, code: `${code}-${String(n).padStart(2, '0')}`, desc, unit, qty, price, costCodeId: cc[ccode], norms: [], approved: null } });
    });
    return { errors, ok, total };
  },
};

/* ================= SCHEDULE ================= */
V.schedule = {
  title: 'Ժամանակացույց (Gantt)',
  group: 'Պլանավորում',
  icon: 'gantt',
  mod: 'schedule',
  zoom: 'month',
  showBase: true,
  onlyCrit: false,
  render(el) {
    const p = E.project();
    const acts = E.actsOf(p.id);
    let sch;
    try {
      sch = E.scheduleStatus(p.id);
    } catch (e) {
      el.innerHTML = `<div class="info bad">${U.esc(e.message)}</div>`;
      return;
    }
    const bl = E.schedBaseline(p.id);
    const rows = acts
      .map((a) => ({ a, s: sch.rows[a.id] }))
      .filter((r) => !this.onlyCrit || r.s.critical)
      .sort((x, y) => x.s.es - y.s.es || x.a.code.localeCompare(y.a.code));
    const late = acts.map((a) => ({ a, s: sch.rows[a.id] })).filter((r) => r.s.late);
    const finVar = sch.baselineFinish ? U.diffDays(sch.baselineFinish, sch.finish) : null;
    const critChain = acts.map((a) => ({ a, s: sch.rows[a.id] })).filter((r) => r.s.critical).sort((x, y) => x.s.es - y.s.es);

    el.innerHTML = `
      <div class="grid g4" style="margin-bottom:16px">
        ${UI.kpi('Կանխատեսվող ավարտ (CPM)', U.d(sch.finish), `Baseline՝ ${U.d(sch.baselineFinish)}`)}
        ${UI.kpi('Ավարտի շեղում', finVar == null ? '—' : (finVar > 0 ? '+' : '') + finVar + ' օր', finVar > 0 ? 'Ուշացում baseline-ի նկատմամբ' : 'Ժամանակին', { color: finVar > 0 ? 'var(--red)' : 'var(--green)' })}
        ${UI.kpi('Ուշացող աշխատանքներ', late.length, `Որից կրիտիկական՝ <b class="neg">${late.filter((r) => r.s.criticalLate).length}</b>`)}
        ${UI.kpi('Schedule Baseline', bl ? `#${bl.no}` : 'Չկա', bl ? `${U.dt(bl.at)} · ${U.esc(E.uname(bl.by))}` : 'Հաստատեք baseline')}
      </div>
      <div class="page-actions">
        <div class="seg">${[['week', 'Շաբաթ'], ['month', 'Ամիս']].map(([k, l]) => `<button data-z="${k}" class="${this.zoom === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <label class="row small"><input type="checkbox" id="sb" ${this.showBase ? 'checked' : ''}> Baseline</label>
        <label class="row small"><input type="checkbox" id="oc" ${this.onlyCrit ? 'checked' : ''}> Միայն կրիտիկական ուղին</label>
        <span class="sp"></span>
        ${UI.btn('+ Activity', 'schedule', 'c', 'id="addAct"')}
        ${UI.btn('+ Կախվածություն (FS)', 'schedule', 'e', 'id="addDep"')}
        ${UI.btn('Baseline-ների պատմություն', 'schedule', 'v', 'id="blHist"')}
        ${UI.btn('✓ Հաստատել նոր Baseline', 'schedule', 'a', 'id="newBl"', 'btn btn-green')}
      </div>
      <div class="card"><div class="card-b flush" id="ganttHost"></div>
        <div class="legend" style="padding:10px 16px 14px">
          <span class="lg"><i style="background:#7ea6f7"></i>Ընթացիկ պլան</span><span class="lg"><i style="background:#ee6b6b"></i>Կրիտիկական ուղի</span>
          <span class="lg"><i style="background:#2456c7"></i>Կատարված %</span><span class="lg"><i style="background:#c9d1dc"></i>Baseline</span>
          <span class="lg"><i style="background:#e88a0c"></i>Տվյալների ամսաթիվ</span>
          <span class="lg muted">Հաշվարկ՝ CPM, Finish-to-Start, ${U.esc(p.calendar.name)}, ${p.calendar.holidays.length} տոնական օր</span>
        </div>
      </div>
      <div class="grid g2 mt">
        <div class="card"><div class="card-h"><h2>Ուշացող աշխատանքներ</h2><span class="sp"></span><span class="small muted">ընդհանուր vs կրիտիկական ուղու վրա</span></div><div class="card-b flush">
          ${UI.table(['Activity', 'Baseline ավարտ', 'Կանխատեսում', { t: 'Շեղում', cls: 'num' }, 'Տեսակ'], late.map(({ a, s }) => `<tr><td><span class="code">${a.code}</span> ${U.esc(a.name)}</td><td>${U.d(s.baseline?.finish)}</td><td>${U.d(s.finish)}</td><td class="num neg">+${s.varDays} օր</td><td>${s.criticalLate ? UI.chip('Կրիտիկական ուղի', 'red') : UI.chip(`Ընդհանուր · պաշար ${s.tf} օր`, 'amber')}</td></tr>`), { empty: 'Ուշացող աշխատանք չկա' })}
        </div></div>
        <div class="card"><div class="card-h"><h2>Կրիտիկական ուղի</h2></div><div class="card-b">
          <div class="row" style="gap:6px">${critChain.map(({ a }, i) => `${i ? '<span class="muted">→</span>' : ''}<span class="chip chip-red" title="${U.esc(a.name)}">${a.code}</span>`).join('')}</div>
          <p class="small muted">Կրիտիկական են այն չավարտված աշխատանքները, որոնց ընդհանուր պաշարը (Total Float) 0 է։ Դրանց ցանկացած ուշացում տեղափոխում է նախագծի ավարտը։</p>
        </div></div>
      </div>`;
    this.drawGantt(U.$('#ganttHost'), p, rows, sch);
    UI.on(el, '[data-z]', 'click', (b) => ((this.zoom = b.dataset.z), App.render()));
    U.$('#sb').onchange = (e) => ((this.showBase = e.target.checked), App.render());
    U.$('#oc').onchange = (e) => ((this.onlyCrit = e.target.checked), App.render());
    U.$('#addAct').onclick = () => this.actDialog(p, null);
    U.$('#addDep').onclick = () => this.depDialog(p);
    U.$('#newBl').onclick = () => this.baselineDialog(p, sch);
    U.$('#blHist').onclick = () => this.baselineHistory(p);
  },
  drawGantt(host, p, rows, sch) {
    const RH = 34,
      HH = 44;
    const ppd = this.zoom === 'week' ? 9 : 2.6;
    const allDates = rows.flatMap((r) => [r.s.start, r.s.finish, r.s.baseline?.start, r.s.baseline?.finish]).filter(Boolean);
    const t0 = U.addDays(allDates.reduce((m, d) => (d < m ? d : m), p.start), -10);
    const t1 = U.addDays(allDates.reduce((m, d) => (d > m ? d : m), p.finish), 20);
    const W = U.diffDays(t0, t1) * ppd;
    const H = HH + rows.length * RH;
    const x = (d) => U.diffDays(t0, d) * ppd;
    let svg = `<rect x="0" y="0" width="${W}" height="${HH}" class="g-head"/>`;
    // months / weeks header
    let m = t0.slice(0, 8) + '01';
    while (m <= t1) {
      const xm = x(m);
      svg += `<line x1="${xm}" x2="${xm}" y1="0" y2="${H}" class="g-grid"/>`;
      svg += `<text x="${xm + 4}" y="${this.zoom === 'week' ? 16 : 27}" class="g-month">${U.monthLabel(m)}</text>`;
      m = U.addDays(U.monthEnd(m), 1);
    }
    if (this.zoom === 'week') {
      let w = U.weekStart(t0);
      while (w <= t1) {
        svg += `<line x1="${x(w)}" x2="${x(w)}" y1="22" y2="${H}" class="g-grid" style="opacity:.6"/><text x="${x(w) + 3}" y="37" class="g-month" style="font-size:9.5px">${w.slice(8, 10)}</text>`;
        w = U.addDays(w, 7);
      }
    }
    const idx = Object.fromEntries(rows.map((r, i) => [r.a.id, i]));
    rows.forEach((r, i) => {
      const y = HH + i * RH;
      svg += `<rect x="0" y="${y}" width="${W}" height="${RH}" fill="transparent" class="g-row" data-act="${r.a.id}"/>`;
      svg += `<line x1="0" x2="${W}" y1="${y + RH}" y2="${y + RH}" class="g-grid"/>`;
    });
    // dependencies
    const deps = E.depsOf(p.id).filter((d) => idx[d.from] != null && idx[d.to] != null);
    for (const d of deps) {
      const a = rows[idx[d.from]],
        b = rows[idx[d.to]];
      const x1 = x(U.addDays(a.s.finish, 1)),
        y1 = HH + idx[d.from] * RH + 13;
      const x2 = x(b.s.start),
        y2 = HH + idx[d.to] * RH + 13;
      const crit = a.s.critical && b.s.critical;
      const mid = Math.max(x1 + 5, Math.min(x2 - 5, x1 + 8));
      svg += `<path d="M${x1} ${y1} H${mid} V${y2} H${x2 - 1}" class="g-link ${crit ? 'crit' : ''}" marker-end="url(#arr${crit ? 'c' : ''})"/>`;
    }
    rows.forEach((r, i) => {
      const y = HH + i * RH;
      const s = r.s;
      if (this.showBase && s.baseline) svg += `<rect x="${x(s.baseline.start)}" y="${y + 24}" width="${Math.max(2, x(U.addDays(s.baseline.finish, 1)) - x(s.baseline.start))}" height="5" rx="2" class="g-base"><title>Baseline՝ ${U.d(s.baseline.start)} – ${U.d(s.baseline.finish)}</title></rect>`;
      const bx = x(s.start),
        bw = Math.max(3, x(U.addDays(s.finish, 1)) - bx);
      const cls = s.done ? 'done' : s.critical ? 'crit' : '';
      svg += `<rect x="${bx}" y="${y + 7}" width="${bw}" height="14" rx="3" class="g-bar ${cls}" data-act="${r.a.id}" style="cursor:pointer"><title>${U.esc(r.a.code + ' ' + r.a.name)}\n${U.d(s.start)} – ${U.d(s.finish)} · ${r.a.dur} աշխ. օր\nԿատարված՝ ${U.pct(s.pct, 0)} · Total float՝ ${s.tf} օր</title></rect>`;
      if (s.pct > 0) svg += `<rect x="${bx}" y="${y + 7}" width="${bw * Math.min(1, s.pct)}" height="14" rx="3" class="g-prog ${s.critical ? 'crit' : ''}" pointer-events="none"/>`;
      svg += `<text x="${bx + bw + 5}" y="${y + 18}" class="g-month" style="font-size:10.5px">${U.pct(s.pct, 0)}</text>`;
    });
    const xt = x(S.dataDate);
    svg += `<line x1="${xt}" x2="${xt}" y1="0" y2="${H}" class="g-today"/><text x="${xt + 4}" y="12" style="font-size:10px;fill:#c46f00;font-weight:600">${U.d(S.dataDate)}</text>`;
    const defs = `<defs><marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#8ea0b8"/></marker><marker id="arrc" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#e05353"/></marker></defs>`;
    host.innerHTML = `<div class="gantt">
      <div class="gantt-left"><table><thead><tr><th>Կոդ</th><th>Activity</th><th class="hide-sm">Տև.</th><th class="hide-sm">Սկիզբ</th><th class="hide-sm">Ավարտ</th><th class="hide-sm">Float</th></tr></thead><tbody>
        ${rows.map((r) => `<tr class="${r.s.critical ? 'crit' : ''}" data-act="${r.a.id}" style="cursor:pointer"><td class="code">${r.a.code}</td><td class="nm" title="${U.esc(r.a.name)}">${U.esc(r.a.name)}${r.s.late ? ' <span class="chip chip-red" style="padding:0 6px">+' + r.s.varDays + '</span>' : ''}</td><td class="hide-sm">${r.a.dur}</td><td class="hide-sm">${U.d(r.s.start).slice(0, 6) + U.d(r.s.start).slice(8)}</td><td class="hide-sm">${U.d(r.s.finish).slice(0, 6) + U.d(r.s.finish).slice(8)}</td><td class="hide-sm">${r.s.done ? '✓' : r.s.tf}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="gantt-right" id="gr"><svg width="${W}" height="${H}">${defs}${svg}</svg></div></div>`;
    const gr = U.$('#gr', host);
    gr.scrollLeft = Math.max(0, xt - gr.clientWidth * 0.45);
    UI.on(host, '[data-act]', 'click', (n) => this.actDialog(p, n.dataset.act));
  },
  actDialog(p, id) {
    const a = id ? S.activities.find((x) => x.id === id) : null;
    const canEdit = a ? E.can('schedule', 'e') : E.can('schedule', 'c');
    const preds = a ? E.depsOf(p.id).filter((d) => d.to === a.id) : [];
    const succs = a ? E.depsOf(p.id).filter((d) => d.from === a.id) : [];
    const s = a ? E.scheduleStatus(p.id).rows[a.id] : null;
    const dis = canEdit ? '' : 'disabled';
    const md = U.modal({
      title: a ? `${a.code} · ${a.name}` : 'Նոր Activity',
      wide: !!a,
      hideOk: !canEdit,
      body: `<form class="form-grid">
        ${U.field('Կոդ', U.input('code', a?.code || 'A' + String(E.actsOf(p.id).length + 1).padStart(2, '0'), dis))}
        ${U.field('Անվանում', U.input('name', a?.name || '', 'required ' + dis))}
        ${U.field('WBS փաթեթ', U.select('wbsId', E.wbsOptions(p.id), a?.wbsId, dis))}
        ${U.field('Պատասխանատու', U.select('ownerId', UI.userOptions(p), a?.ownerId || E.user().id, dis))}
        ${U.field('Տևողություն (աշխ. օր)', U.input('dur', a?.dur || 10, 'type="number" min="1" required ' + dis))}
        ${U.field('Փաստացի սկիզբ', U.input('actualStart', a?.actualStart || '', 'type="date" ' + dis))}
        ${U.field('Փաստացի ավարտ', U.input('actualFinish', a?.actualFinish || '', 'type="date" ' + dis))}
        ${a && !S.boq.some((b) => b.wbsId === a.wbsId) ? U.field('Կատարված % (ձեռքով)', U.input('pct', Math.round((a.pct || 0) * 100), 'type="number" min="0" max="100" ' + dis)) : `<div class="field"><span>Կատարված %</span><div style="padding:8px 0"><b>${U.pct(s?.pct ?? 0)}</b> <span class="small muted">· հաշվարկվում է հաստատված BOQ կատարողականից</span></div></div>`}
        ${a ? `<div class="full">
          <div class="grid g4" style="gap:8px;margin-bottom:10px">${UI.kpi('Պլան / կանխատեսում', `${U.d(s.start)}`, `→ ${U.d(s.finish)}`)}${UI.kpi('Baseline', s.baseline ? U.d(s.baseline.start) : '—', s.baseline ? '→ ' + U.d(s.baseline.finish) : '')}${UI.kpi('Total Float', s.done ? 'Ավարտված' : s.tf + ' օր', s.critical ? '<b class="neg">Կրիտիկական ուղի</b>' : '')}${UI.kpi('Շեղում', s.varDays == null ? '—' : (s.varDays > 0 ? '+' : '') + s.varDays + ' օր', s.late ? 'Ուշացում' : '')}</div>
          <h3 style="margin-bottom:6px">Նախորդող աշխատանքներ (Finish-to-Start)</h3>
          <div class="list">${preds.map((d) => { const x = S.activities.find((y) => y.id === d.from); return `<div class="li"><span class="code">${x.code}</span><span class="sp">${U.esc(x.name)}</span>${UI.chip('FS')}${canEdit ? `<button type="button" class="btn btn-sm btn-red" data-rmdep="${d.id}">Հեռացնել</button>` : ''}</div>`; }).join('') || '<div class="muted small">Չկան</div>'}</div>
          ${canEdit ? `<div class="row mt"><select id="newPred" style="flex:1"><option value="">+ Ավելացնել նախորդող…</option>${E.actsOf(p.id).filter((x) => x.id !== a.id && !preds.some((d) => d.from === x.id)).map((x) => `<option value="${x.id}">${x.code} ${U.esc(x.name)}</option>`).join('')}</select><button type="button" class="btn" id="addPred">Ավելացնել</button></div>` : ''}
          <h3 style="margin:12px 0 6px">Հաջորդող աշխատանքներ</h3>
          <div class="row" style="gap:6px">${succs.map((d) => `<span class="chip">${S.activities.find((y) => y.id === d.to).code}</span>`).join('') || '<span class="muted small">Չկան</span>'}</div>
          <h3 style="margin:12px 0 6px">Կապված առաջադրանքներ և փաստաթղթեր</h3>
          <div class="list">${E.tasksOf(p.id).filter((t) => t.activityId === a.id).map((t) => `<div class="li">${UI.status(t.status)}<span class="sp t">${U.esc(t.title)}</span>${UI.avatar(t.assigneeId, 20)}</div>`).join('')}${E.docsOf(p.id).filter((d) => d.activityId === a.id).map((d) => `<div class="li">📄<span class="sp t">${U.esc(d.title)}</span>${UI.status(d.status)}</div>`).join('') || ''}</div>
        </div>` : ''}
      </form>`,
      onOk(v) {
        const dur = Math.round(Number(v.dur));
        if (!v.name) return 'Լրացրեք անվանումը';
        if (!(dur >= 1)) return 'Տևողությունը պետք է լինի առնվազն 1 աշխատանքային օր';
        if (v.actualFinish && !v.actualStart) return 'Փաստացի ավարտի համար պետք է նշել փաստացի սկիզբը';
        if (v.actualFinish && v.actualFinish < v.actualStart) return 'Ավարտը չի կարող լինել սկզբից առաջ';
        if (v.actualStart > S.dataDate || v.actualFinish > S.dataDate) return 'Փաստացի ամսաթիվը չի կարող լինել ապագայում';
        if (a) {
          const ch = [];
          if (a.dur !== dur) ch.push(`տևողություն ${a.dur} → ${dur}`);
          if ((a.actualStart || '') !== v.actualStart) ch.push(`փաստ. սկիզբ ${v.actualStart || '—'}`);
          if ((a.actualFinish || '') !== v.actualFinish) ch.push(`փաստ. ավարտ ${v.actualFinish || '—'}`);
          Object.assign(a, { code: v.code, name: v.name, wbsId: v.wbsId, ownerId: v.ownerId, dur, actualStart: v.actualStart || null, actualFinish: v.actualFinish || null });
          if (v.pct != null && v.pct !== undefined && v.pct !== '') a.pct = U.clamp(Number(v.pct) / 100, 0, 1);
          E.audit('Activity', a.id, 'EDIT', `${a.code}՝ ${ch.join(', ') || 'տվյալներ'}`);
        } else {
          const na = { id: U.uid('a'), projectId: p.id, code: v.code, name: v.name, wbsId: v.wbsId, dur, ownerId: v.ownerId, actualStart: v.actualStart || null, actualFinish: v.actualFinish || null, pct: 0 };
          S.activities.push(na);
          E.audit('Activity', na.id, 'CREATE', `Ստեղծվեց Activity ${na.code} ${na.name}`);
        }
        UI.commit('Ժամանակացույցը վերահաշվարկվեց (CPM)');
      },
    });
    UI.on(md.wrap, '[data-rmdep]', 'click', (b) => {
      const d = S.deps.find((x) => x.id === b.dataset.rmdep);
      S.deps = S.deps.filter((x) => x.id !== d.id);
      E.audit('Dependency', d.id, 'DELETE', `Հեռացվեց կախվածություն ${S.activities.find((y) => y.id === d.from).code} → ${a.code}`);
      md.close();
      UI.commit('Կախվածությունը հեռացվեց');
      this.actDialog(p, a.id);
    });
    U.$('#addPred', md.wrap)?.addEventListener('click', () => {
      const from = U.$('#newPred', md.wrap).value;
      if (!from) return;
      if (this.tryAddDep(p, from, a.id, md)) {
        md.close();
        this.actDialog(p, a.id);
      }
    });
  },
  tryAddDep(p, from, to, md) {
    const f = S.activities.find((x) => x.id === from),
      t = S.activities.find((x) => x.id === to);
    if (E.depsOf(p.id).some((d) => d.from === from && d.to === to)) {
      md?.showErr('Այս կախվածությունն արդեն գոյություն ունի');
      return false;
    }
    if (E.wouldCycle(p.id, from, to)) {
      const msg = `Մերժված է․ ${f.code} → ${t.code} կախվածությունը կստեղծի շրջանաձև կապ (${t.code}-ը արդեն նախորդում է ${f.code}-ին)։`;
      md ? md.showErr(msg) : U.toast(msg, 'err');
      return false;
    }
    S.deps.push({ id: U.uid('dp'), projectId: p.id, from, to, type: 'FS' });
    E.audit('Dependency', null, 'CREATE', `Ավելացվեց FS կախվածություն ${f.code} → ${t.code}`);
    UI.commit(`Կախվածություն ${f.code} → ${t.code} ավելացվեց, CPM-ը վերահաշվարկվեց`);
    return true;
  },
  depDialog(p) {
    const opts = E.actsOf(p.id).map((a) => [a.id, `${a.code} ${a.name}`]);
    U.modal({
      title: 'Նոր կախվածություն (Finish-to-Start)',
      body: `<form>${U.field('Նախորդող (Finish)', U.select('from', opts))}${U.field('Հաջորդող (Start)', U.select('to', opts, opts[1]?.[0]))}<div class="info small">Համակարգը մերժում է շրջանաձև կախվածությունները։ Փորձեք, օրինակ, A19 → A01։</div></form>`,
      okText: 'Ավելացնել',
      onOk: (v, close, wrap) => {
        const md = { showErr: (m) => { const e = U.$('.modal-err', wrap); e.hidden = false; e.textContent = m; } };
        return this.tryAddDep(p, v.from, v.to, md) ? undefined : false;
      },
    });
  },
  baselineDialog(p, sch) {
    const bl = E.schedBaseline(p.id);
    U.modal({
      title: 'Հաստատել նոր Schedule Baseline',
      body: `<form><div class="info warn">Հաստատումից հետո ընթացիկ ժամանակացույցը կպահպանվի որպես Baseline #${(bl?.no || 0) + 1}։ Նախորդ Baseline-ները <b>չեն վերագրվում</b> և մնում են պատմության մեջ։</div>
        <div class="grid g2 mt" style="gap:8px">${UI.kpi('Ներկա Baseline ավարտ', U.d(sch.baselineFinish))}${UI.kpi('Նոր Baseline ավարտ', U.d(sch.finish))}</div>
        <div class="mt">${U.field('Պատճառ / հիմնավորում (պարտադիր)', '<textarea name="reason" required placeholder="Օր․ պատվիրատուի հետ համաձայնեցված ժամկետի փոփոխություն"></textarea>')}</div></form>`,
      okText: 'Հաստատել Baseline',
      onOk(v) {
        if (!v.reason || v.reason.length < 5) return 'Նշեք հիմնավորումը';
        const cp = E.cpm(p.id, 'forecast');
        const no = (bl?.no || 0) + 1;
        S.schedBaselines.push({ id: U.uid('sb'), projectId: p.id, no, at: Date.now(), by: E.user().id, reason: v.reason, items: Object.fromEntries(E.actsOf(p.id).map((a) => [a.id, { start: cp.acts[a.id].start, finish: cp.acts[a.id].finish, dur: a.dur }])), finish: cp.finish });
        E.audit('Schedule Baseline', null, 'APPROVE', `Schedule Baseline #${no} հաստատվեց (${v.reason})`);
        E.notify(p.members.map((m) => m.userId), `Հաստատվեց Schedule Baseline #${no}`, 'schedule');
        UI.commit(`Schedule Baseline #${no} հաստատվեց`);
      },
    });
  },
  baselineHistory(p) {
    const list = S.schedBaselines.filter((b) => b.projectId === p.id).sort((a, b) => b.no - a.no);
    U.modal({
      title: 'Schedule Baseline-ների պատմություն',
      hideOk: true,
      body: UI.table(['#', 'Հաստատվել է', 'Ում կողմից', 'Ավարտ', 'Հիմնավորում'], list.map((b) => `<tr><td><b>#${b.no}</b></td><td>${U.dt(b.at)}</td><td>${UI.userTag(b.by)}</td><td>${U.d(b.finish || Object.values(b.items).reduce((m, i) => (i.finish > m ? i.finish : m), ''))}</td><td class="small">${U.esc(b.reason)}</td></tr>`)),
    });
  },
};
