// التواقيع في تذييل التقارير (report_signatures) — نفس rwbSigHtml بالبرنامج السابق
const S = require('./store');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const boxH = it => (it.img ? 48 : 0) + (it.label ? 1 : 0) * it.size * 1.4 + (it.name ? 1 : 0) * it.size * 1.4 + 10;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + boxH(b) && b.y < a.y + boxH(a);
const tangled = items => items.some((a, i) => items.slice(i + 1).some(b => overlap(a, b))) || items.some(a => a.x < 0 || a.x + a.w > 100.5);
function arrange(tp) {
  const items = tp.items.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = []; let cur = [], used = 0;
  items.forEach(it => { const w = clamp(it.w, 8, 100); if (cur.length && used + w > 98) { rows.push(cur); cur = []; used = 0; } cur.push(it); used += w; });
  if (cur.length) rows.push(cur);
  let y = 6;
  rows.forEach(r => {
    r.sort((a, b) => a.x - b.x);
    const tw = r.reduce((s, i) => s + clamp(i.w, 8, 100), 0), gap = (100 - tw) / (r.length + 1); let x = gap;
    r.forEach(i => { i.w = clamp(i.w, 8, 100); i.x = Math.round(x * 10) / 10; i.y = y; x += i.w + gap; });
    y += Math.max.apply(null, r.map(boxH)) + 10;
  });
  tp.h = Math.max(60, Math.ceil(y));
  return tp;
}
function itemHtml(it) {
  const st = 'position:absolute;left:' + it.x + '%;top:' + it.y + 'px;width:' + it.w + '%;text-align:' + it.align + ';font-size:' + it.size + 'px;font-weight:' + (it.bold ? 800 : 500) + ';color:#000;line-height:1.35;';
  return '<div style="' + st + '">' +
    (it.img ? '<div style="height:46px;display:flex;align-items:flex-end;justify-content:' + (it.align === 'right' ? 'flex-end' : it.align === 'left' ? 'flex-start' : 'center') + '"><img src="' + it.img + '" style="max-height:44px;max-width:100%;object-fit:contain;pointer-events:none"></div>' : '') +
    '<div style="' + (it.line ? 'border-top:1.2px solid #333;padding-top:4px;margin:0 6px' : '') + '">' + (it.label ? '<div>' + esc(it.label) + '</div>' : '') + (it.name ? '<div style="font-weight:600">' + esc(it.name) + '</div>' : '') + '</div></div>';
}
const REPORTS = ['payroll_report', 'payroll_page', 'daily', 'contract'];
function cfg() {
  const r = S.get('settings', 'report_signatures'), v = r && r.value;
  if (v && v.tpl) return v;
  if (v && v.items) { const c = { tpl: {} }; REPORTS.forEach(k => c.tpl[k] = JSON.parse(JSON.stringify(v))); return c; }
  return null;
}
function sigHtml(key) {
  const c = cfg(), src = c && c.tpl && c.tpl[key || 'payroll_report'];
  if (!src || !src.items || !src.items.length) return null;
  let tp = JSON.parse(JSON.stringify(src)); if (tangled(tp.items)) tp = arrange(tp);
  return '<div style="position:relative;height:' + tp.h + 'px;margin-top:20px;page-break-inside:avoid;break-inside:avoid">' + tp.items.map(itemHtml).join('') + '</div>';
}
// ---- شاشة الإعداد: قراءة وحفظ ومعاينة ----
const fail = m => { const e = new Error(m); e.user = true; throw e; };
const lib = () => require('./domain').lib();
function getAll() { lib().need('view'); const c = cfg(); return { reports: REPORTS, tpl: (c && c.tpl) || {} }; }
function clean(tp) {
  const items = (tp && Array.isArray(tp.items) ? tp.items : []).slice(0, 12).map((it, i, a) => ({
    x: a.length > 1 ? i * 0.01 : 0, y: a.length > 1 ? 0 : 6, w: clamp(+it.w || 25, 8, 100), align: ['right', 'center', 'left'].includes(it.align) ? it.align : 'center',
    size: clamp(+it.size || 12, 8, 22), bold: !!it.bold, line: it.line !== false, label: String(it.label || '').slice(0, 80), name: String(it.name || '').slice(0, 80),
    img: typeof it.img === 'string' && /^data:image\//.test(it.img) && it.img.length < 1500000 ? it.img : '' }));
  return { items, h: 60 };
}
function save({ key, tpl }) {
  if (!lib().can('payroll', 'edit')) fail('لا تملك صلاحية لهذا الإجراء');
  if (!REPORTS.includes(key)) fail('تقرير غير معروف');
  const c = cfg() || { tpl: {} }; c.tpl = c.tpl || {};
  const t = clean(tpl); if (t.items.length) c.tpl[key] = t; else delete c.tpl[key];
  const L = lib(); L.put('settings', { key: 'report_signatures', value: c });
  return true;
}
function preview({ tpl }) {
  const t = clean(tpl); if (!t.items.length) return '';
  const tp = arrange(t);
  return '<div style="position:relative;height:' + tp.h + 'px;page-break-inside:avoid">' + tp.items.map(itemHtml).join('') + '</div>';
}
function items(key) { const c = cfg(), src = c && c.tpl && c.tpl[key || 'payroll_report']; return src && Array.isArray(src.items) ? src.items.slice().sort((a, b) => a.y - b.y || a.x - b.x).map(i => ({ label: i.label || '', name: i.name || '' })) : []; }
module.exports = { sigHtml, getAll, save, preview, items };
