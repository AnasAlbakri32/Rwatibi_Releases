// مستند تقرير موحّد للمعاينة والطباعة والتصدير إلى Excel (الإحصائيات، الموازنة التخطيطية، سلم الرواتب، جداول الضريبة، شرح قيد الرواتب)
// doc = { title, sub, landscape, kpis:[[label, value]], sections:[{ title, head:[...], rows:[[...]], foot:[...], note }], note, sign, file }
// الخلية: قيمة مباشرة، أو { v, b:true (عريض), span:n (دمج أعمدة), cls } — والأرقام تُنسّق بفواصل الآلاف تلقائياً
// يُحمَّل عند الطلب فقط
(function(){
  const E = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const NF = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const val = c => (c && typeof c === 'object' && 'v' in c) ? c.v : c;
  const fmt = v => typeof v === 'number' && isFinite(v) ? NF.format(v) : (v == null ? '' : String(v));
  const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`; };
  let ORG = null;
  async function org() { if (!ORG) { try { ORG = await window.R.api('rep.org'); } catch (_) { ORG = {}; } } return ORG; }

  function cell(c, tag) {
    const v = val(c), o = c && typeof c === 'object' && 'v' in c ? c : {};
    const num = typeof v === 'number';
    const st = [num ? 'text-align:center;direction:ltr' : '', o.b ? 'font-weight:800' : '', o.bg ? 'background:' + o.bg : ''].filter(Boolean).join(';');
    return `<${tag}${o.span ? ` colspan="${o.span}"` : ''}${st ? ` style="${st}"` : ''}>${o.html ? v : E(fmt(v))}</${tag}>`;
  }
  function html(doc, O) {
    O = O || {};
    const lines = [O.reg || O.org, O.reg ? O.org : '', O.dir].filter(Boolean);
    const css = `<style>@page{size:A4 ${doc.landscape ? 'landscape' : 'portrait'};margin:9mm}
      .rr{font-family:'IBM Plex Sans Arabic','Segoe UI',Tahoma,sans-serif;color:#111;font-size:11.5px}
      .rr .hd{display:grid;grid-template-columns:1fr auto 1fr;align-items:start;border-bottom:2px solid #1E2A5E;padding-bottom:8px;margin-bottom:10px}
      .rr .hd .o{line-height:1.8;font-weight:700}.rr .hd .t{text-align:center}.rr .hd .t h1{margin:0;font-size:19px;color:#1E2A5E}.rr .hd .t div{font-size:12px;color:#444;margin-top:2px}
      .rr .hd .d{text-align:left;font-size:11px;color:#444}
      .rr .k{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px;margin-bottom:10px}
      .rr .k div{border:1px solid #C6CCDD;border-radius:4px;padding:5px 8px;text-align:center}.rr .k small{display:block;color:#555;font-size:10px}.rr .k b{font-size:13.5px;direction:ltr;display:block}
      .rr h3{font-size:12.5px;margin:12px 0 5px;color:#1E2A5E}
      .rr table{width:100%;border-collapse:collapse;margin-bottom:6px;page-break-inside:auto}.rr tr{page-break-inside:avoid}
      .rr th{background:#1E2A5E;color:#fff;font-weight:700;border:1px solid #1E2A5E;padding:5px 4px;font-size:11px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .rr td{border:1px solid #C6CCDD;padding:4px 5px}.rr tbody tr:nth-child(even) td{background:#F6F8FD;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .rr tfoot td{background:#E8ECF6;font-weight:800;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .rr .n{font-size:10.5px;color:#444;margin:3px 0 8px;white-space:pre-line}
      .rr .sg{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:46px;text-align:center;font-weight:800;font-size:12px}.rr .sg small{display:block;font-weight:400;color:#666;margin-top:40px;font-size:10px}</style>`;
    const head = `<div class="hd"><div class="o"><div>جمهورية العراق</div>${lines.map(l => `<div>${E(l)}</div>`).join('')}</div>
      <div class="t"><h1>${E(doc.title)}</h1>${doc.sub ? `<div>${E(doc.sub)}</div>` : ''}</div><div class="d">تاريخ الطباعة: ${today()}</div></div>`;
    const kp = doc.kpis && doc.kpis.length ? `<div class="k">${doc.kpis.map(k => `<div><small>${E(k[0])}</small><b>${E(fmt(k[1]))}</b></div>`).join('')}</div>` : '';
    const secs = (doc.sections || []).filter(s => s && (s.rows || []).length).map(s => `${s.title ? `<h3>${E(s.title)}</h3>` : ''}<table><thead><tr>${s.head.map(h => cell(h, 'th')).join('')}</tr></thead>
      <tbody>${s.rows.map(r => `<tr>${r.map(c => cell(c, 'td')).join('')}</tr>`).join('')}</tbody>${s.foot ? `<tfoot><tr>${s.foot.map(c => cell(c, 'td')).join('')}</tr></tfoot>` : ''}</table>${s.note ? `<div class="n">${E(s.note)}</div>` : ''}`).join('');
    const sign = doc.sign ? `<div class="sg">${['المنظم', 'المدقق', 'مدير الحسابات', 'رئيس الدائرة'].map(x => `<div>${x}<small>الاسم والتوقيع</small></div>`).join('')}</div>` : '';
    return `${css}<div class="rr" dir="rtl">${head}${kp}${secs}${doc.note ? `<div class="n">${E(doc.note)}</div>` : ''}${sign}</div>`;
  }
  async function open(doc, auto) { const O = await org(); return window.R.api('print.open', { html: html(doc, O), title: doc.title + (doc.sub ? ' — ' + doc.sub : ''), auto: !!auto }); }

  async function excel(doc) {
    const X = await window.R.xlsx(), O = await org();
    const NAVY = '#1E2A5E', BD = '#C6CCDD';
    const styles = [{ font: { bold: true, size: 14, color: NAVY }, align: { h: 'center' } }, { font: { bold: true, size: 10, color: '#FFFFFF' }, fill: NAVY, border: { color: BD }, align: { h: 'center', v: 'center', wrap: true } },
      { border: { color: BD }, align: { h: 'center' } }, { border: { color: BD }, fill: '#F6F8FD', align: { h: 'center' } }, { font: { bold: true }, fill: '#E8ECF6', border: { color: BD }, align: { h: 'center' } },
      { font: { bold: true, size: 11, color: NAVY } }, { font: { size: 10, color: '#555555' } }];
    const out = [], merges = [], heights = {};
    let width = 2; (doc.sections || []).forEach(s => { width = Math.max(width, s.head.reduce((a, h) => a + ((h && h.span) || 1), 0)); });
    const push = (row) => { out.push(row); return out.length; };
    const expand = (cells, s) => { const r = []; cells.forEach(c => { const v = val(c), sp = (c && c.span) || 1; r.push({ v: c && c.html ? String(v).replace(/<[^>]+>/g, '') : (v == null ? '' : v), s }); for (let i = 1; i < sp; i++) r.push({ v: '', s }); }); return r; };
    const mergeSpans = (cells, rowNo) => { let col = 0; cells.forEach(c => { const sp = (c && c.span) || 1; if (sp > 1) merges.push([X.colLetter(col) + rowNo, X.colLetter(col + sp - 1) + rowNo]); col += sp; }); };
    let r = push([{ v: doc.title, s: 1 }]); merges.push(['A1', X.colLetter(width - 1) + '1']); heights[1] = 26;
    const info = [O.reg || O.org, O.reg ? O.org : '', O.dir, doc.sub].filter(Boolean).join(' — ');
    if (info) { r = push([{ v: info, s: 7 }]); merges.push(['A' + r, X.colLetter(width - 1) + r]); }
    push([]);
    if (doc.kpis && doc.kpis.length) { doc.kpis.forEach(k => push([{ v: k[0], s: 6 }, { v: val(k[1]), s: 3 }])); push([]); }
    (doc.sections || []).filter(s => s && (s.rows || []).length).forEach(s => {
      if (s.title) push([{ v: s.title, s: 6 }]);
      r = push(expand(s.head, 2)); mergeSpans(s.head, r); heights[r] = 30;
      s.rows.forEach((row, i) => { r = push(expand(row, i % 2 ? 4 : 3)); mergeSpans(row, r); });
      if (s.foot) { r = push(expand(s.foot, 5)); mergeSpans(s.foot, r); }
      if (s.note) push([{ v: s.note, s: 7 }]);
      push([]);
    });
    if (doc.note) push([{ v: doc.note, s: 7 }]);
    const colWidths = Array.from({ length: width }, (_, i) => ({ index: i, width: i === 0 ? 8 : 18 }));
    X.downloadWorkbook((doc.file || doc.title) + '.xlsx', String(doc.title).slice(0, 30), out, { styles, colWidths, merges, rowHeights: heights, zoom: 90,
      print: { orientation: doc.landscape ? 'landscape' : 'portrait', fitToWidth: true, paperSize: 9 } });
  }
  window.RwbReport = { html, open, excel, org };
})();
