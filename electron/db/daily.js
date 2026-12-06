// الأجراء اليوميون والعمال: الأجر = الأجرة اليومية × أيام الحضور، أيام العمل = أيام الشهر − أيام العطل الأسبوعية.
// نفس تسلسل البرنامج السابق (daily.js) وحساباته من المحرك المشترك (dwMonthInfo / dwAttendance / dwTotal).
const S = require('./store');
const Dm = require('./domain');
const { sigHtml } = require('./sig');
let L;
const lib = () => (L = L || Dm.lib());
const SET = 'payroll_dw_settings', BUD = 'payroll_dw_budget';
const WD_SHORT = ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];
const NAMES = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const ml = m => { if (!m) return ''; const [y, mo] = String(m).split('-'); return `${Number(mo)} - ${NAMES[Number(mo) - 1]} ${y}`; };
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const canEdit = () => lib().can('payroll', 'edit') || lib().can('payroll', 'add');
const needEdit = () => { if (!canEdit()) lib().fail('لا تملك صلاحية لهذا الإجراء'); };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

// المحرك مع إعدادات الأجراء + الأجراء مرتبين (حسب ترتيب خطط التشغيل ثم الاسم) كما في dwLoadData
function ctx() {
  const { getAll, getRaw } = lib(), E = lib().engine();
  E.set({ dwSettings: getRaw('settings', SET) || null });
  const s = Object.assign({ off_days: [5], print_title: '', plans: ['ميزانية البلدية', 'تخصيصات التنظيفات'] }, (getRaw('settings', SET) || {}).value || {});
  if (!Array.isArray(s.off_days)) s.off_days = [s.off_day !== undefined ? Number(s.off_day) : 5];
  const plans = Array.isArray(s.plans) ? s.plans : [];
  const rank = p => { const i = plans.indexOf(p || ''); return i < 0 ? 999 : i; };
  const workers = getAll('dw_workers').sort((a, b) => rank(a.plan) - rank(b.plan) || String(a.full_name || '').localeCompare(String(b.full_name || '')));
  const rows = getAll('dw_payroll'), map = new Map(workers.map(w => [String(w.id), w])), idx = new Map(workers.map((w, i) => [w, i]));
  return { E, s, plans, rank, workers, rows, map, idx, month: E.month };
}
const groups = (c, list) => {
  const by = new Map();
  list.forEach(x => { const k = x.w.plan || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(x); });
  return [...by.keys()].sort((a, b) => c.rank(a) - c.rank(b)).map(k => ({ plan: k, items: by.get(k), sum: by.get(k).reduce((s, x) => s + c.E.dwTotal(x.r), 0) }));
};
const planPass = (w, plan) => !plan || plan === '__all' || (plan === '__none' ? !w.plan : w.plan === plan);
const monthList = (c, plan) => c.rows.filter(r => r.payroll_month === c.month).map(r => ({ r, w: c.map.get(String(r.worker_id)) })).filter(x => x.w && planPass(x.w, plan))
  .sort((a, b) => c.idx.get(a.w) - c.idx.get(b.w));
const infoOut = i => ({ days: i.days, off: i.off, work: i.work, offDays: [...i.offSet], wd: i.wd, y: i.y, m: i.m });
const rowOut = (c, x) => ({ id: x.r.id, wid: x.w.id, name: x.w.full_name || '', plan: x.w.plan || '', wage: Number(x.r.daily_wage) || 0, att: c.E.dwAttendance(x.r), abs: c.E.dwAbsenceCount(x.r),
  absDays: c.E.dwAbsentDays(x.r) || [], total: c.E.dwTotal(x.r), notes: x.r.notes || '' });

// ---------- كشف الأجور الشهري ----------
function sheet({ plan } = {}) {
  lib().need('view');
  const c = ctx(), list = monthList(c, plan);
  const has = new Set(c.rows.filter(r => r.payroll_month === c.month).map(r => String(r.worker_id)));
  const total = c.rows.filter(r => r.payroll_month === c.month && c.map.get(String(r.worker_id))).reduce((s, r) => s + c.E.dwTotal(r), 0);   // المجموع الكلي للشهر (كل الخطط)
  return { month: c.month, info: infoOut(c.E.dwMonthInfo(c.month)), plans: c.plans, canEdit: canEdit(), workers: c.workers.length, missing: c.workers.filter(w => !w.archived && !has.has(String(w.id))).length,
    total, groups: groups(c, list).map(g => ({ plan: g.plan, sum: g.sum, rows: g.items.map(x => rowOut(c, x)) })) };
}
function create() {
  needEdit();
  const c = ctx(), info = c.E.dwMonthInfo(c.month); let n = 0;
  for (const w of c.workers.filter(w => !w.archived)) {
    if (c.rows.some(r => r.payroll_month === c.month && String(r.worker_id) === String(w.id))) continue;
    lib().put('dw_payroll', { worker_id: w.id, payroll_month: c.month, daily_wage: Number(w.daily_wage) || 0, attendance_days: info.work, absence_days: 0, absence_dates: [], notes: '' });
    n++;
  }
  return { n };
}
const rowOf = id => { const r = lib().getAll('dw_payroll').find(x => x.id === id); if (!r) lib().fail('لم يُعثر على السجل'); return r; };
function setRow({ id, daily_wage, notes }) {
  needEdit();
  const row = rowOf(id);
  if (notes !== undefined) row.notes = notes; else row.daily_wage = Math.max(0, Number(daily_wage) || 0);
  lib().put('dw_payroll', row);
  const c = ctx(), r = c.rows.find(x => x.id === id);
  return { total: c.E.dwTotal(r), att: c.E.dwAttendance(r) };
}
function setAbsence({ id, days }) {
  needEdit();
  const row = rowOf(id), c = ctx(), info = c.E.dwMonthInfo(row.payroll_month);
  const arr = [...new Set((days || []).map(Number))].filter(d => d >= 1 && d <= info.days && !info.offSet.has(d)).sort((a, b) => a - b);
  row.absence_dates = arr.map(d => `${info.y}-${String(info.m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  row.absence_days = arr.length;
  row.attendance_days = Math.max(0, info.work - arr.length);
  lib().put('dw_payroll', row);
  return true;
}
function delRow({ id }) { needEdit(); rowOf(id); lib().del('dw_payroll', id); return true; }

// كشف الطباعة على هيئة رزنامة (✓ حضور / ✗ غياب / أيام العطل بالأحمر) — dwReportHtml
function report({ plan } = {}) {
  lib().need('view');
  const c = ctx(), E = c.E, info = E.dwMonthInfo(c.month), list = monthList(c, plan), total = list.reduce((s, x) => s + E.dwTotal(x.r), 0);
  const { setting } = lib(), org0 = setting('org_name') || '', region0 = setting('accounting_region') || '', dir0 = setting('directorate_name') || '';
  const org = region0 || org0 || 'رواتبي', region = [region0 ? org0 : '', dir0].filter(Boolean).join(' — ');
  const th = 'border:1px solid #444;padding:2px 1px;background:#E8E8E8;color:#000;font-size:7.5px;line-height:1.15';
  const td = 'border:1px solid #666;padding:2px 1px;color:#000;font-size:8px;text-align:center';
  const RED = '#F4B6B6', fmt = E.fmt;
  const days = Array.from({ length: info.days }, (_, i) => i + 1);
  const dayHead = days.map(d => { const off = info.offSet.has(d); return `<th style="${th};${off ? 'background:#E53935;color:#fff;font-weight:800' : ''}">${d}<br>${WD_SHORT[info.wd[d - 1]]}</th>`; }).join('');
  const cols = 2 + info.days + 4;
  const rowHtml = (x, i) => { const abs = new Set(E.dwAbsentDays(x.r) || []);
    return `<tr><td style="${td}">${i}</td><td style="${td};text-align:start;white-space:nowrap;font-size:8.5px">${esc(x.w.full_name)}</td>
      ${days.map(d => info.offSet.has(d) ? `<td style="${td};background:${RED}"></td>` : (abs.has(d) ? `<td style="${td};color:#B71C1C;font-weight:800">✗</td>` : `<td style="${td}">✓</td>`)).join('')}
      <td style="${td};font-weight:700">${E.dwAttendance(x.r)}</td><td style="${td}">${E.dwAbsenceCount(x.r) || ''}</td><td style="${td}">${fmt(x.r.daily_wage)}</td><td style="${td};font-weight:800">${fmt(E.dwTotal(x.r))}</td></tr>`; };
  const gs = groups(c, list); let n = 0;
  const body = gs.map(g => (gs.length > 1 || g.plan ? `<tr><td colspan="${cols}" style="${td};background:#EEE;font-weight:800;text-align:start">خطة التشغيل: ${g.plan ? esc(g.plan) : 'غير محددة'} (${g.items.length})</td></tr>` : '')
    + g.items.map(x => rowHtml(x, ++n)).join('')
    + (gs.length > 1 ? `<tr><td colspan="${cols - 1}" style="${td};background:#F3F3F3;font-weight:700">مجموع الخطة</td><td style="${td};background:#F3F3F3;font-weight:700">${fmt(g.sum)}</td></tr>` : '')).join('');
  const html = `<style>@page{size:A4 landscape;margin:8mm}</style><div dir="rtl" style="color:#000;background:#fff;padding:4px;font-family:inherit">
    <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:5px;margin-bottom:6px">
      <div style="font-weight:800;font-size:15px">${esc(org)}${region ? ' — ' + esc(region) : ''}</div>
      <div style="font-weight:800;font-size:13px;margin-top:3px">${esc(c.s.print_title || 'كشف أجور الأجراء اليوميين والعمال')}</div>
      <div style="font-size:11px;margin-top:2px">شهر الرواتب: ${ml(c.month)} — أيام الشهر: ${info.days} — أيام العطلة الأسبوعية: ${info.off} — أيام العمل: ${info.work}</div>
      <div style="font-size:10px;margin-top:2px">✓ حضور &nbsp; <b style="color:#B71C1C">✗</b> غياب &nbsp; <span style="background:${RED};padding:0 8px">&nbsp;</span> عطلة</div></div>
    <table style="width:100%;border-collapse:collapse;table-layout:auto"><thead><tr><th style="${th}">ت</th><th style="${th}">اسم الموظف الكامل (الرباعي واللقب)</th>${dayHead}
      <th style="${th}">أيام الحضور</th><th style="${th}">أيام الغياب</th><th style="${th}">الأجرة اليومية</th><th style="${th}">المبلغ المستحق</th></tr></thead>
    <tbody>${body}<tr><td colspan="${cols - 1}" style="${td};background:#D9D9D9;font-weight:800">المجموع الكلي (${list.length})</td><td style="${td};background:#D9D9D9;font-weight:800">${fmt(total)}</td></tr></tbody></table>
    ${sigHtml('daily') || '<div style="display:flex;justify-content:space-around;margin-top:22px;font-size:11px;color:#000"><div>المحاسب / المنظم<br><br>............</div><div>المدقق الداخلي<br><br>............</div><div>المدير<br><br>............</div></div>'}
    <div style="text-align:end;font-size:9px;color:#333;margin-top:6px">تاريخ سحب التقرير: ${E.fmtDate(new Date().toISOString().slice(0, 10))}</div></div>`;
  // بيانات ملف Excel (dwExportXlsx)
  const xl = { title: `${org0 || 'رواتبي'} — ${c.s.print_title || 'كشف أجور الأجراء اليوميين والعمال'} — ${ml(c.month)}`, info: infoOut(info), total, count: list.length,
    groups: gs.map(g => ({ plan: g.plan, sum: g.sum, show: gs.length > 1 || !!g.plan, rows: g.items.map(x => rowOut(c, x)) })), multi: gs.length > 1 };
  return { html, xl, month: c.month };
}

// ---------- سجل الأجراء والعمال ----------
const eng = w => Array.isArray(w.engagements) ? w.engagements : [];
function workers() {
  lib().need('view');
  const c = ctx();
  return { canEdit: canEdit(), plans: c.plans, rows: c.workers.map(w => { const e = eng(w), last = e.length ? e[e.length - 1] : {};
    return { id: w.id, name: w.full_name || '', plan: w.plan || '', wage: Number(w.daily_wage) || 0, archived: !!w.archived, last, rec: w }; }) };
}
function saveWorker({ id, full_name, daily_wage, plan, engagements, attachments, removed }) {
  needEdit();
  const name = String(full_name || '').trim(), wageStr = daily_wage === null || daily_wage === undefined ? '' : String(daily_wage);
  if (!name || wageStr === '' || !(Number(wageStr) >= 0)) lib().fail('يُرجى ملء الحقول المطلوبة');
  const w = id != null ? lib().getAll('dw_workers').find(x => x.id === id) : null;
  if (id != null && !w) lib().fail('لم يُعثر على السجل');
  const all = (engagements || []).map(e => ({ ...e, start_files: e.start_files || [], end_files: e.end_files || [] }));
  const clean = all.filter(e => e.start_no || e.start_date || e.end_no || e.end_date || e.start_files.length || e.end_files.length);
  const last = clean[clean.length - 1], ended = !!(last && (last.end_no || last.end_date));
  const rec = Object.assign({}, w || {}, { full_name: name, daily_wage: Number(wageStr), plan: plan || '', engagements: clean, attachments: attachments || [] });
  for (const r of removed || []) require('./attach').remove({ rel: r });
  let auto = false;
  if (ended && !rec.archived) { rec.archived = true; rec.archived_at = new Date().toISOString(); auto = true; }
  lib().put('dw_workers', rec);
  return { auto };
}
const workerOf = id => { const w = lib().getAll('dw_workers').find(x => x.id === id); if (!w) lib().fail('لم يُعثر على السجل'); return w; };
function archive({ id }) { needEdit(); const w = workerOf(id); lib().put('dw_workers', { ...w, archived: true, archived_at: new Date().toISOString() }); return true; }
function reinstate({ id }) {
  needEdit(); const w = workerOf(id);
  lib().put('dw_workers', { ...w, archived: false, archived_at: null, engagements: [...eng(w), { start_no: '', start_date: today(), end_no: '', end_date: '' }] });
  return true;
}
// سجل الأجور التاريخي للأجير
function history({ id }) {
  lib().need('view');
  const c = ctx(), w = c.workers.find(x => x.id === id); if (!w) lib().fail('لم يُعثر على السجل');
  const rows = c.rows.filter(r => String(r.worker_id) === String(w.id)).sort((a, b) => String(b.payroll_month).localeCompare(String(a.payroll_month)));
  const out = rows.map(r => ({ month: r.payroll_month, wage: Number(r.daily_wage) || 0, work: c.E.dwMonthInfo(r.payroll_month).work, att: c.E.dwAttendance(r), abs: c.E.dwAbsenceCount(r), dates: c.E.dwAbsentDays(r) || [], total: c.E.dwTotal(r) }));
  const { setting } = lib();
  return { name: w.full_name || '', org: setting('org_name') || 'رواتبي', engagements: eng(w), rows: out, tot: out.reduce((s, r) => s + r.total, 0), att: out.reduce((s, r) => s + r.att, 0), abs: out.reduce((s, r) => s + r.abs, 0) };
}

// ---------- الإعدادات ----------
function settings() {
  lib().need('view');
  const c = ctx(), { setting } = lib();
  return { canEdit: lib().can('payroll', 'edit'), off_days: c.s.off_days, print_title: c.s.print_title || '', plans: c.plans, org: setting('org_name') || '', region: setting('accounting_region') || '' };
}
function saveSettings({ off_days, print_title, plans, org, region }) {
  if (!lib().can('payroll', 'edit')) lib().fail('لا تملك صلاحية لهذا الإجراء');
  const { put } = lib();
  S.tx(() => {
    put('settings', { key: SET, value: { off_days: (off_days || []).map(Number), print_title: String(print_title || '').trim(), plans: Array.from(new Set(String(plans || '').split('\n').map(x => x.trim()).filter(Boolean))) } });
    put('settings', { key: 'org_name', value: String(org || '').trim() });
    put('settings', { key: 'accounting_region', value: String(region || '').trim() });
  });
  return true;
}

// ---------- الميزانية التخطيطية (حسب خطة التشغيل وسنة) ----------
function budget({ year }) {
  lib().need('view');
  const c = ctx(), { getRaw } = lib(), rec = getRaw('settings', BUD);
  const all = rec && rec.value && typeof rec.value === 'object' ? rec.value : {};
  const yr = String(year), planned = Object.assign({}, all[yr] || {}), plans = c.plans.slice(), actual = {}, byMonth = {};
  c.rows.filter(r => String(r.payroll_month).startsWith(yr + '-')).forEach(r => {
    const w = c.map.get(String(r.worker_id)); if (!w) return;
    const k = w.plan || '';
    if (k && !plans.includes(k)) plans.push(k);
    actual[k] = (actual[k] || 0) + c.E.dwTotal(r);
    byMonth[k] = byMonth[k] || Array(12).fill(0);
    byMonth[k][Number(String(r.payroll_month).slice(5, 7)) - 1] += c.E.dwTotal(r);
  });
  if (actual['']) plans.push('');
  const y = Number(year), years = Array.from(new Set([y - 1, y, y + 1, ...c.rows.map(r => Number(String(r.payroll_month).slice(0, 4))).filter(Boolean)])).sort();
  return { canEdit: canEdit(), years, rows: plans.map(p => ({ plan: p, planned: Number(planned[p]) || 0, months: byMonth[p] || Array(12).fill(0), actual: actual[p] || 0 })) };
}
function saveBudget({ year, planned }) {
  needEdit();
  const { getRaw, put } = lib(), rec = getRaw('settings', BUD), all = rec && rec.value && typeof rec.value === 'object' ? rec.value : {};
  const merged = Object.assign({}, all[String(year)] || {}, planned || {}), cleaned = {};   // مثل القديم: يبدأ من المحفوظ للسنة ثم التعديلات
  Object.keys(merged).forEach(k => { if (Number(merged[k]) > 0) cleaned[k] = Number(merged[k]); });
  put('settings', { key: BUD, value: Object.assign({}, all, { [String(year)]: cleaned }) });
  return true;
}
module.exports = { sheet, create, setRow, setAbsence, delRow, report, workers, saveWorker, archive, reinstate, history, settings, saveSettings, budget, saveBudget };
