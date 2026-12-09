/* Exact PM — shared helpers (no dependencies) */
'use strict';

const U = {};

U.$ = (sel, root = document) => root.querySelector(sel);
U.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
U.esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
U.uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 10);
U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
U.sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
U.groupBy = (arr, f) => arr.reduce((m, x) => ((m[f(x)] ||= []).push(x), m), {});
U.round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/* ---------- numbers ---------- */
U.num = (n, d = 0) => {
  if (n == null || !isFinite(n)) return '—';
  const s = Number(n).toFixed(d);
  const [i, f] = s.split('.');
  const neg = i.startsWith('-');
  const body = (neg ? i.slice(1) : i).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (neg ? '−' : '') + body + (f ? '.' + f : '');
};
U.money = (n, cur = '֏') => (n == null || !isFinite(n) ? '—' : U.num(Math.round(n)) + ' ' + cur);
U.mln = (n) => (n == null || !isFinite(n) ? '—' : U.num(n / 1e6, Math.abs(n) >= 1e9 ? 0 : 1) + ' մլն ֏');
U.pct = (v, d = 1) => (v == null || !isFinite(v) ? '—' : U.num(v * 100, d) + '%');
U.ratio = (v) => (v == null || !isFinite(v) ? 'Անհասանելի' : U.num(v, 2));

/* ---------- dates (ISO yyyy-mm-dd strings, UTC math) ---------- */
U.parse = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
U.iso = (dt) => dt.toISOString().slice(0, 10);
U.addDays = (iso, n) => {
  const d = U.parse(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return U.iso(d);
};
U.diffDays = (a, b) => Math.round((U.parse(b) - U.parse(a)) / 86400000);
U.dow = (iso) => U.parse(iso).getUTCDay();
U.d = (iso) => (iso ? iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.' + iso.slice(0, 4) : '—');
U.dt = (ts) => {
  if (!ts) return '—';
  const d = new Date(ts);
  const p = (x) => String(x).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
U.MONTHS = ['Հունվ', 'Փետր', 'Մարտ', 'Ապր', 'Մայիս', 'Հունիս', 'Հուլիս', 'Օգոստ', 'Սեպտ', 'Հոկտ', 'Նոյ', 'Դեկտ'];
U.monthLabel = (iso) => U.MONTHS[Number(iso.slice(5, 7)) - 1] + ' ' + iso.slice(2, 4);
U.monthEnd = (iso) => {
  const d = U.parse(iso.slice(0, 7) + '-01');
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return U.iso(d);
};
U.monthEnds = (fromIso, toIso) => {
  const out = [];
  let cur = U.monthEnd(fromIso);
  while (cur < toIso) {
    out.push(cur);
    cur = U.monthEnd(U.addDays(cur, 1));
  }
  out.push(toIso);
  return out;
};
U.weekStart = (iso) => {
  const dw = (U.dow(iso) + 6) % 7; // Monday = 0
  return U.addDays(iso, -dw);
};

/* ---------- toast & modal ---------- */
U.toast = (msg, kind = 'ok') => {
  let host = U.$('#toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toasts';
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = 'toast toast-' + kind;
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.classList.add('out'), 3600);
  setTimeout(() => el.remove(), 4100);
};

/**
 * U.modal({ title, body, okText, wide, onOk(form, close) -> false to keep open })
 * body is HTML; if it contains a <form>, its values are passed as an object.
 */
U.modal = ({ title, body, okText = 'Պահպանել', cancelText = 'Չեղարկել', wide = false, onOk, onOpen, hideOk = false }) => {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `
    <div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-head"><h3>${U.esc(title)}</h3><button class="icon-btn" data-x aria-label="Փակել">✕</button></div>
      <div class="modal-body">${body}</div>
      <div class="modal-err" hidden></div>
      <div class="modal-foot">
        <button class="btn" data-x>${U.esc(hideOk ? 'Փակել' : cancelText)}</button>
        ${hideOk ? '' : `<button class="btn btn-primary" data-ok>${U.esc(okText)}</button>`}
      </div>
    </div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  const err = U.$('.modal-err', wrap);
  const showErr = (m) => {
    err.hidden = !m;
    err.innerHTML = m || '';
  };
  wrap.addEventListener('mousedown', (e) => {
    if (e.target === wrap) close();
  });
  U.$$('[data-x]', wrap).forEach((b) => b.addEventListener('click', close));
  const ok = U.$('[data-ok]', wrap);
  const submit = () => {
    const form = U.$('form', wrap);
    const vals = form ? U.formValues(form) : {};
    showErr('');
    try {
      const r = onOk ? onOk(vals, close, wrap) : undefined;
      if (typeof r === 'string') return showErr(r);
      if (r !== false) close();
    } catch (e) {
      console.error(e);
      showErr(U.esc(e.message || String(e)));
    }
  };
  if (ok) ok.addEventListener('click', submit);
  const form = U.$('form', wrap);
  if (form)
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submit();
    });
  if (onOpen) onOpen(wrap, close);
  const first = U.$('input:not([type=hidden]),select,textarea', wrap);
  if (first) setTimeout(() => first.focus(), 30);
  return { close, wrap, showErr };
};

U.confirm = (title, text, onYes, okText = 'Հաստատել') =>
  U.modal({ title, body: `<p>${text}</p>`, okText, onOk: () => onYes() });

U.formValues = (form) => {
  const out = {};
  U.$$('input,select,textarea', form).forEach((el) => {
    if (!el.name) return;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'file') out[el.name] = el.files;
    else if (el.multiple) out[el.name] = Array.from(el.selectedOptions).map((o) => o.value);
    else out[el.name] = el.value.trim();
  });
  return out;
};

/* form field builders */
U.field = (label, input, hint = '') =>
  `<label class="field"><span>${U.esc(label)}</span>${input}${hint ? `<small>${hint}</small>` : ''}</label>`;
U.input = (name, value = '', attrs = '') => `<input name="${name}" value="${U.esc(value)}" ${attrs}>`;
U.select = (name, options, value = '', attrs = '') =>
  `<select name="${name}" ${attrs}>${options
    .map((o) => {
      const [v, l] = Array.isArray(o) ? o : [o, o];
      return `<option value="${U.esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${U.esc(l)}</option>`;
    })
    .join('')}</select>`;

/* ---------- ZIP / XLSX (store-only writer, deflate reader via DecompressionStream) ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf) => {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

U.zip = (files) => {
  // files: [{name, data: string|Uint8Array}]
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true);
    lh.setUint16(10, 0, true);
    lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, name.length, true);
    lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true);
    ch.setUint16(12, 0, true);
    ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
};

const xmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const colName = (i) => {
  let s = '';
  i++;
  while (i > 0) {
    const m = (i - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
};

/**
 * sheets: [{ name, rows: [[...]], header: true, widths: [..], titleRows: n }]
 * Row cells: string | number | null | {v, bold:true}
 */
U.xlsx = (sheets) => {
  const sheetXml = (sh) => {
    const rows = sh.rows
      .map((r, ri) => {
        const cells = r
          .map((c, ci) => {
            if (c == null || c === '') return '';
            const ref = colName(ci) + (ri + 1);
            const obj = typeof c === 'object' ? c : { v: c };
            const bold = obj.bold || (sh.headerRow != null && ri === sh.headerRow);
            const s = bold ? ' s="1"' : typeof obj.v === 'number' ? ' s="2"' : '';
            if (typeof obj.v === 'number' && isFinite(obj.v)) return `<c r="${ref}"${s}><v>${obj.v}</v></c>`;
            return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xmlEsc(obj.v)}</t></is></c>`;
          })
          .join('');
        return `<row r="${ri + 1}">${cells}</row>`;
      })
      .join('');
    const cols = sh.widths
      ? `<cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${rows}</sheetData></worksheet>`;
  };
  const files = [
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join('')}</Types>`,
    },
    {
      name: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
        .map((s, i) => `<sheet name="${xmlEsc(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join('')}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    {
      name: 'xl/styles.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.##"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    },
    ...sheets.map((sh, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(sh) })),
  ];
  return U.zip(files);
};

U.download = (blob, filename) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
};

/* Read the first worksheet of an .xlsx (or a CSV) into a 2D array of strings/numbers */
U.readTable = async (file) => {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (/\.csv$/i.test(file.name) || buf[0] !== 0x50) {
    const text = new TextDecoder().decode(buf).replace(/^﻿/, '');
    return U.parseCsv(text);
  }
  const dv = new DataView(buf.buffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--)
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error('Ֆայլը չի ճանաչվել որպես Excel (.xlsx)');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const entries = {};
  for (let i = 0; i < count; i++) {
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nlen));
    entries[name] = { method, csize, off };
    p += 46 + nlen + elen + clen;
  }
  const readEntry = async (name) => {
    const e = entries[name];
    if (!e) return null;
    const nlen = dv.getUint16(e.off + 26, true);
    const elen = dv.getUint16(e.off + 28, true);
    const start = e.off + 30 + nlen + elen;
    const raw = buf.subarray(start, start + e.csize);
    if (e.method === 0) return new TextDecoder().decode(raw);
    const ds = new DecompressionStream('deflate-raw');
    const out = await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer();
    return new TextDecoder().decode(out);
  };
  const parser = new DOMParser();
  const ssXml = await readEntry('xl/sharedStrings.xml');
  const shared = ssXml
    ? Array.from(parser.parseFromString(ssXml, 'application/xml').getElementsByTagName('si')).map((si) =>
        Array.from(si.getElementsByTagName('t'))
          .map((t) => t.textContent)
          .join(''),
      )
    : [];
  const sheetName = Object.keys(entries).find((n) => /^xl\/worksheets\/sheet1\.xml$/.test(n)) ||
    Object.keys(entries).find((n) => /^xl\/worksheets\/.*\.xml$/.test(n));
  const sx = parser.parseFromString(await readEntry(sheetName), 'application/xml');
  const rows = [];
  for (const row of Array.from(sx.getElementsByTagName('row'))) {
    const r = Number(row.getAttribute('r')) - 1;
    const arr = [];
    for (const c of Array.from(row.getElementsByTagName('c'))) {
      const ref = c.getAttribute('r');
      const col = ref.replace(/\d+/g, '').split('').reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = c.getAttribute('t');
      const v = c.getElementsByTagName('v')[0]?.textContent;
      let val;
      if (t === 's') val = shared[Number(v)];
      else if (t === 'inlineStr') val = Array.from(c.getElementsByTagName('t')).map((x) => x.textContent).join('');
      else if (t === 'str' || t === 'b') val = v;
      else val = v != null && v !== '' ? Number(v) : '';
      arr[col] = val;
    }
    rows[r] = Array.from(arr, (x) => x ?? '');
  }
  return Array.from(rows, (x) => x || []);
};

U.parseCsv = (text) => {
  const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [],
    cur = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => (c !== '' && !isNaN(Number(c.replace(',', '.'))) ? Number(c.replace(',', '.')) : c)));
};

/* ---------- SVG charts ---------- */
U.chartLine = ({ labels, series, height = 260, yFmt = (v) => U.num(v / 1e6, 0), unit = 'մլն ֏' }) => {
  const W = 760,
    H = height,
    pl = 56,
    pr = 16,
    pt = 16,
    pb = 34;
  const all = series.flatMap((s) => s.values.filter((v) => v != null));
  const max = Math.max(1, ...all) * 1.08;
  const x = (i) => pl + (labels.length <= 1 ? 0 : (i * (W - pl - pr)) / (labels.length - 1));
  const y = (v) => pt + (H - pt - pb) * (1 - v / max);
  const ticks = 4;
  let g = '';
  for (let t = 0; t <= ticks; t++) {
    const v = (max * t) / ticks;
    g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${pl - 8}" y="${y(v) + 4}" text-anchor="end" class="ax">${yFmt(v)}</text>`;
  }
  const step = Math.ceil(labels.length / 12);
  labels.forEach((l, i) => {
    if (i % step === 0 || i === labels.length - 1) g += `<text x="${x(i)}" y="${H - 12}" text-anchor="middle" class="ax">${U.esc(l)}</text>`;
  });
  const lines = series
    .map((s) => {
      const pts = s.values.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`)).filter(Boolean);
      const dots = s.values
        .map((v, i) => (v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${s.color}"><title>${U.esc(s.name)} · ${U.esc(labels[i])}: ${yFmt(v)} ${unit}</title></circle>`))
        .join('');
      return `<polyline points="${pts.join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.4" ${s.dash ? 'stroke-dasharray="6 5"' : ''}/>${dots}`;
    })
    .join('');
  const legend = series
    .map((s) => `<span class="lg"><i style="background:${s.color}"></i>${U.esc(s.name)}</span>`)
    .join('');
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${g}${lines}</svg><div class="legend">${legend}<span class="lg muted">${unit}</span></div></div>`;
};

U.chartBars = ({ items, height = 240, fmt = (v) => U.mln(v), series }) => {
  // items: [{label, values:[..]}], series: [{name,color}]
  const W = 760,
    H = height,
    pl = 8,
    pr = 8,
    pt = 12,
    pb = 54;
  const max = Math.max(1, ...items.flatMap((it) => it.values)) * 1.1;
  const gw = (W - pl - pr) / Math.max(1, items.length);
  const bw = Math.min(26, (gw * 0.7) / series.length);
  let out = '';
  items.forEach((it, i) => {
    const gx = pl + i * gw + (gw - bw * series.length) / 2;
    it.values.forEach((v, k) => {
      const h = ((H - pt - pb) * v) / max;
      out += `<rect x="${gx + k * bw}" y="${H - pb - h}" width="${bw - 2}" height="${Math.max(0, h)}" rx="2" fill="${series[k].color}"><title>${U.esc(it.label)} · ${U.esc(series[k].name)}: ${fmt(v)}</title></rect>`;
    });
    const lbl = it.label.length > 14 ? it.label.slice(0, 13) + '…' : it.label;
    out += `<text x="${pl + i * gw + gw / 2}" y="${H - pb + 16}" text-anchor="middle" class="ax">${U.esc(lbl)}</text>`;
  });
  const legend = series.map((s) => `<span class="lg"><i style="background:${s.color}"></i>${U.esc(s.name)}</span>`).join('');
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto"><line x1="0" x2="${W}" y1="${H - pb}" y2="${H - pb}" class="grid"/>${out}</svg><div class="legend">${legend}</div></div>`;
};

U.ring = (value, color = 'var(--accent)', label = '') => {
  const v = value == null || !isFinite(value) ? 0 : U.clamp(value, 0, 1);
  const r = 34,
    c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 84 84"><circle cx="42" cy="42" r="${r}" class="ring-bg"/><circle cx="42" cy="42" r="${r}" stroke="${color}" stroke-dasharray="${c * v} ${c}" transform="rotate(-90 42 42)" class="ring-fg"/><text x="42" y="46" text-anchor="middle">${value == null ? '—' : Math.round(v * 100) + '%'}</text></svg>${label}`;
};

U.bar = (v, cls = '') =>
  `<div class="pbar ${cls}"><i style="width:${U.clamp((v || 0) * 100, 0, 100)}%"></i></div>`;
