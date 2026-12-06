// التقارير: مقارنة شهرين، لوحة الإحصائيات، سجل الرواتب، وشهادة آخر راتب وسجلها. الأرقام بنفس احتساب البرنامج السابق.
const S = require('./store');
const Dm = require('./domain');
let L;
const lib = () => (L = L || Dm.lib());
const now = () => new Date().toISOString();
const NAMES = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const monthLabel = m => { if (!m) return ''; const [y, mo] = String(m).split('-'); return `${Number(mo)} - ${NAMES[Number(mo) - 1]} ${y}`; };
const NF = new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const fmt = n => typeof n === 'number' || !n ? NF.format(n || 0) : n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const canView = () => { if (!lib().can('payroll', 'view')) lib().fail('لا تملك صلاحية لهذا الإجراء'); };
const calcOf = (E, e) => { const c = E.computeEmployeeCalc(e); return { total: c.totalEntitlements, ded: c.totalDeductions, net: c.netSalary }; };

// ---------- مقارنة شهرين (على أساس صافي الراتب) ----------
// سبب الفرق = ما سُجّل في «سجل تغييرات الرواتب» للموظف بين الشهرين، بنصّه وملاحظاته وفرقه كما هو، دون أي إضافة أو استنتاج
function why(logged) {
  const out = [];
  logged.slice().sort((x, y) => String(x.payroll_month).localeCompare(String(y.payroll_month))).forEach(c => {
    const rs = c.reasons && c.reasons.length ? c.reasons : (c.reason ? [{ reason: c.reason, notes: c.notes }] : []);
    rs.forEach(r => { const t = String(r.reason || '').trim(); if (!t) return;
      out.push({ t: r.notes ? t + ' — ' + r.notes : t, d: r.old_salary != null && r.new_salary != null ? r.new_salary - r.old_salary : null, m: c.payroll_month }); });
  });
  return out;
}
function compare({ a, b }) {
  canView();
  const { getAll, activeMonth } = lib(), E = lib().engine(), all = getAll('employees');
  const months = [...new Set(all.map(e => e.payroll_month).filter(Boolean))].sort();
  if (months.length < 2) return { months, rows: null };
  const act = activeMonth();
  if (!a || !b) { b = months.includes(act) ? act : months[months.length - 1]; a = months[months.length - 2]; }
  const byNo = {};
  all.filter(e => e.payroll_month === a || e.payroll_month === b).forEach(e => { (byNo[e.employee_no] = byNo[e.employee_no] || {})[e.payroll_month] = e; });
  const [lo, hi] = [a, b].sort(), chg = new Map();
  getAll('salary_changes').filter(c => c.payroll_month > lo && c.payroll_month <= hi).forEach(c => { if (!chg.has(c.employee_no)) chg.set(c.employee_no, []); chg.get(c.employee_no).push(c); });
  const nos = Object.keys(byNo).sort((x, y) => String(x).localeCompare(String(y), 'en', { numeric: true }));
  const rows = nos.map(no => { const rA = byNo[no][a], rB = byNo[no][b];
    return { no, name: ((rA || rB).full_name || ''), A: rA ? calcOf(E, rA) : null, B: rB ? calcOf(E, rB) : null, why: why(chg.get(no) || []) }; });
  const sum = (side, k) => rows.reduce((s, r) => s + (r[side] ? r[side][k] : 0), 0);
  const totals = ['net', 'total', 'ded'].map(k => ({ k, a: sum('A', k), b: sum('B', k) }));
  return { months, a, b, rows, totals, org: (() => { const o = S.setting('org_name', '') || '', d = S.setting('directorate_name', '') || '', r = S.setting('accounting_region', '') || ''; return { org: o, dir: d, reg: r }; })() };
}

// ---------- لوحة الإحصائيات ----------
const gradeKey = g => { g = String(g == null ? '' : g).trim(); const n = Number(g); return Number.isFinite(n) && g !== '' ? n : 900 + g.charCodeAt(0); };
function analytics() {
  canView();
  const { getAll, activeMonth, st } = lib(), E = lib().engine(), all = getAll('employees'), act = activeMonth(), ctr = st.program === 'contract';
  const months = [...new Set(all.map(e => e.payroll_month).filter(Boolean))].sort();
  const memo = new Map(); const c = e => { let r = memo.get(e); if (!r) { r = E.computeEmployeeCalc(e); memo.set(e, r); } return r; };
  const monthly = months.map(m => { const list = all.filter(e => e.payroll_month === m); return { m, n: list.length, ents: list.reduce((s, e) => s + c(e).totalEntitlements, 0), deds: list.reduce((s, e) => s + c(e).totalDeductions, 0), nets: list.reduce((s, e) => s + c(e).netSalary, 0) }; });
  const last = months.length ? months[months.length - 1] : null, lastList = last ? all.filter(e => e.payroll_month === last) : [];
  const byGrade = {}; lastList.forEach(e => { const g = e.job_grade || '—'; byGrade[g] = (byGrade[g] || 0) + 1; });
  const grades = Object.entries(byGrade).sort((x, y) => String(y[0]).localeCompare(String(x[0]), 'en', { numeric: true })).map(([g, n]) => ({ g, n }));
  const sums = fields => fields.map(f => ({ key: f.key, label: f.label, v: lastList.reduce((s, e) => s + (Number(e[f.key]) || 0), 0) }));
  const ent = sums(E.ENTITLEMENT_FIELDS), ded = sums(E.DEDUCTION_FIELDS);
  // إحصائيات الملاك الوظيفي للشهر المفعّل
  const nos = new Set(all.filter(e => e.payroll_month === act).map(e => e.employee_no).filter(Boolean)), jd = new Map(getAll('employee_job_data').map(j => [j.employee_no, j]));
  const G = new Map(), GS = new Map(), T = new Map(), ED = new Map(), U = 'غير محدد';
  nos.forEach(no => { const j = jd.get(no); if (!j) return;
    const g = (ctr ? (j.contract_type || '') : (j.job_grade || '')).toString().trim() || U, s = (ctr ? (j.education_level || '') : (j.job_stage || '')).toString().trim() || '—';
    const t = (j.job_title || '').toString().trim() || U, ed = (j.education_level || '').toString().trim() || U;
    G.set(g, (G.get(g) || 0) + 1); GS.set(g + '||' + s, (GS.get(g + '||' + s) || 0) + 1); T.set(t, (T.get(t) || 0) + 1); ED.set(ed, (ED.get(ed) || 0) + 1); });
  const order = E.EDUCATION_LEVELS || [];
  const jobs = {
    grade: [...G.entries()].sort((a, b) => ctr ? (b[1] - a[1]) : (gradeKey(a[0]) - gradeKey(b[0]))).map(([k, n]) => ({ k, n })),
    gradeStage: [...GS.entries()].map(([key, n]) => { const [g, s] = key.split('||'); return { g, s, n }; }).sort((a, b) => gradeKey(a.g) - gradeKey(b.g) || (Number(a.s) || 0) - (Number(b.s) || 0)),
    title: [...T.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n })),
    edu: [...ED.entries()].sort((a, b) => { const ia = order.indexOf(a[0]), ib = order.indexOf(b[0]); if (ia !== -1 && ib !== -1) return ia - ib; if (ia !== -1) return -1; if (ib !== -1) return 1; return b[1] - a[1]; }).map(([k, n]) => ({ k, n })),
  };
  const sE = all.reduce((s, e) => s + c(e).totalEntitlements, 0), sD = all.reduce((s, e) => s + c(e).totalDeductions, 0), sN = all.reduce((s, e) => s + c(e).netSalary, 0);
  return { act, last, contract: ctr, monthly, grades, ent, ded, jobs, meta: { months: months.length, records: all.length, distinct: new Set(all.map(e => e.employee_no)).size, ents: sE, deds: sD, nets: sN, avg: all.length ? Math.round(sN / all.length) : 0 } };
}

// ---------- سجل الرواتب (من قائمة رواتب الشهر المفعّل) ----------
const ACC = [['3111', 'الراتب الاسمي'], ['3112', 'مخصصات الشهادة'], ['3113', 'مخصصات المنصب'], ['3114', 'مخصصات عائلية'], ['3115', 'مخصصات مهنية'], ['3117', 'مخصصات تعويضية'], ['3119', 'مخصصات أخرى']];
function register() {
  canView();
  const { getAll, activeMonth } = lib(), E = lib().engine(), month = activeMonth();
  const map = E.accrMap(), legalKw = (E.settings().hazard_legal_keywords) || [];
  const rows = getAll('employees').filter(e => e.payroll_month === month).map(emp => {
    const calc = E.computeEmployeeCalc(emp), eff = E.getEffectiveEntitlementValues(emp) || {};
    const acc = {}; ACC.forEach(a => acc[a[0]] = 0);
    const put = (k, v) => { const a = map[k]; const code = (a && acc[a] !== undefined) ? a : '3119'; acc[code] += Number(v) || 0; };
    ['base_salary', 'cert_allowance', 'craft_allowance', 'university_allowance', 'position_allowance', 'marriage_allowance', 'children_allowance', 'engineering_allowance', 'professional_allowance', 'location_allowance'].forEach(k => put(k, eff[k]));
    put(legalKw.some(kw => (emp.job_title || '').includes(kw)) ? 'hazard_legal' : 'hazard_other', eff.hazard_allowance);
    const ded = E.DEDUCTION_FIELDS.map(f => { const x = calc.effectiveDebtFields && calc.effectiveDebtFields[f.key]; return x !== undefined ? x : (Number(emp[f.key]) || 0); });
    return { no: emp.employee_no || '', name: emp.full_name || '', title: emp.job_title || '', gs: [emp.job_grade, emp.job_stage].filter(x => x !== undefined && x !== '').join(' / '), acc, ent: calc.totalEntitlements, ded, dedT: calc.totalDeductions, net: calc.netSalary };
  });
  return { month, acc: ACC, dedFields: E.DEDUCTION_FIELDS.map(f => f.label), rows, org: orgNames() };
}
function orgNames() { const org = S.setting('org_name', '') || '', dir = S.setting('directorate_name', '') || '', reg = S.setting('accounting_region', '') || ''; return { org, dir, reg }; }

// ---------- شهادة آخر راتب ----------
// رقم الشهادة ثابت لنفس الموظف والشهر والصافي، ويتجدد إذا تغيّر الراتب أو الشهر
function certNo(emp, net) {
  const { getAll, put, setting, st } = lib();
  const ex = getAll('certificate_log').find(c => c.employee_no === emp.employee_no && c.payroll_month === emp.payroll_month && c.net_salary === net);
  if (ex) return ex.cert_no;
  const v = (Number(setting('counter_salary_certificate')) || 0) + 1;
  put('settings', { key: 'counter_salary_certificate', value: v });
  const no = 'CERT-' + String(v).padStart(5, '0');
  put('certificate_log', { cert_no: no, employee_no: emp.employee_no, employee_name: emp.full_name, payroll_month: emp.payroll_month, net_salary: net, issued_by: st.user ? st.user.username : '', issued_at: now() });
  return no;
}
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ibanFmt = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6F0)).replace(/[^A-Za-z0-9]/g, '').toUpperCase().replace(/(.{4})(?=.)/g, '$1 ');
function certIssue({ no, month, upTo }) {
  canView();
  const { getAll } = lib();
  const emp = getAll('employees').find(e => e.employee_no === no && e.payroll_month === month);
  if (!emp) lib().fail('تعذّر إيجاد سجل الموظف بهذا الشهر');
  return { html: certHtml(emp, upTo || ''), title: 'شهادة آخر راتب', subject: emp.full_name };
}
function certHtml(emp, upToDate) {
  const E = lib().engine(), { getAll } = lib(), O = orgNames(), org = O.org, region = O.reg, directorate = O.dir;
  const calc = E.computeEmployeeCalc(emp);
  const cn = certNo(emp, calc.netSalary);
  const serial = String((String(cn).match(/\d+/) || ['0'])[0]).padStart(6, '0');
  const jd = getAll('employee_job_data').find(j => j.employee_no === emp.employee_no) || {};
  const ym = emp.payroll_month || '';
  const [yy, mm] = ym.split('-'); const lastDay = ym ? new Date(Number(yy), Number(mm), 0).getDate() : '';
  const _ud = /^\d{4}-\d{2}-\d{2}$/.test(upToDate || '') ? upToDate : '';
  const upTo = _ud ? `${_ud.slice(8, 10)} / ${_ud.slice(5, 7)} / ${_ud.slice(0, 4)}` : (ym ? `${lastDay} / ${mm} / ${yy}` : '&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;/&nbsp;20');
  const fromTo = ym ? `01 / 01 / ${yy}` : '&nbsp;&nbsp;/&nbsp;&nbsp;/&nbsp;20';
  const num = x => Number(x) || 0;
  const fl = n => { n = num(n); return Math.round((n - Math.floor(n)) * 1000); };
  const cell = n => n === '' || n == null ? '' : fmt(Math.floor(num(n)));
  const flc = n => n === '' || n == null ? '' : String(fl(n)).padStart(3, '0');
  const base = num(emp.base_salary);
  const retire = num(calc.effectiveDebtFields ? calc.effectiveDebtFields.retirement_withholding_10 : emp.retirement_withholding_10);
  const yearRecs = getAll('employees').filter(e => e.employee_no === emp.employee_no && ym && String(e.payroll_month || '').slice(0, 4) === yy && String(e.payroll_month) <= ym);
  let ytdEnt = 0, ytdRet = 0, ytdTax = 0;
  yearRecs.forEach(e => { try { const c = E.computeEmployeeCalc(e); ytdEnt += c.totalEntitlements; const d = c.effectiveDebtFields || {}; ytdRet += num(d.retirement_withholding_10 !== undefined ? d.retirement_withholding_10 : e.retirement_withholding_10); ytdTax += num(d.income_tax !== undefined ? d.income_tax : e.income_tax); } catch (_) {} });
  const adv = getAll('employee_advances').filter(a => a.employee_no === emp.employee_no && !a.cancelled).map(a => ({ a, d: E.advanceDueForMonth(a, ym) })).filter(x => !x.d.done);
  const effE = calc.effectiveFields || {};
  const entRows = [{ l: 'الراتب الاسمي', v: base }];
  E.ENTITLEMENT_FIELDS.filter(f => f.key !== 'base_salary').forEach(f => { const v = num(effE[f.key] !== undefined ? effE[f.key] : emp[f.key]); if (v > 0) entRows.push({ l: f.label, v }); });
  entRows.push({ l: 'مجموع المخصصات', v: entRows.slice(1).reduce((a, r) => a + r.v, 0), sum: true });
  const dedRows = [];
  E.DEDUCTION_FIELDS.forEach(f => { const v = num(calc.effectiveDebtFields && calc.effectiveDebtFields[f.key] !== undefined ? calc.effectiveDebtFields[f.key] : emp[f.key]); if (v > 0) dedRows.push({ l: f.label, v }); });
  if (!dedRows.length) dedRows.push({ l: 'التوقيفات التقاعدية', v: retire });
  dedRows.push({ l: 'مجموع الاستقطاعات', v: dedRows.reduce((a, r) => a + r.v, 0), sum: true });
  const Lb = 'border:1.4px solid #000';
  const th = `${Lb};background:#fff;padding:5px 4px;text-align:center;font-weight:700;font-size:13px`;
  const td = `${Lb};padding:3px 6px;vertical-align:top;font-size:13px`;
  const dots = (txt, w) => `<span style="display:inline-block;min-width:${w}px;border-bottom:1.4px dotted #000;padding:0 6px;text-align:center;font-weight:700;line-height:1.5">${txt || '&nbsp;'}</span>`;
  const lines = arr => arr.map(x => `<div style="min-height:21px;line-height:21px">${x == null || x === '' ? '&nbsp;' : x}</div>`).join('');
  const noW = 'font-weight:700;font-size:12px';
  const qty = v => `<div dir="ltr" style="text-align:center">${v}</div>`;
  const debtRows = adv.length ? adv.map(({ a, d }) => `<tr style="height:30px">
      <td style="${td}">${esc(a.type_label || a.note || 'نوع السلفة')}</td>
      <td style="${td}">${qty(cell(d.remaining))}</td><td style="${td}">${qty(flc(d.remaining))}</td>
      <td style="${td}">${qty(cell(d.deduction))}</td><td style="${td}">${qty(flc(d.deduction))}</td>
      <td style="${td}">${esc(monthLabel(a.start_month || ''))}</td><td style="${td}">${esc(a.notes || '')}</td></tr>`).join('')
    : '<tr style="height:64px"><td style="' + td + '">&nbsp;</td><td style="' + td + '"></td><td style="' + td + '"></td><td style="' + td + '"></td><td style="' + td + '"></td><td style="' + td + '"></td><td style="' + td + '"></td></tr>';
  const _rowsN = Math.max(entRows.length, dedRows.length);
  const certFit = Math.min(1, Math.round(266 / (258 + Math.max(0, _rowsN - 4) * 5.6 + Math.max(0, adv.length - 1) * 8) * 100) / 100);
  return `<style>@page{size:A4 portrait;margin:8mm}</style>
  <div data-no-digits dir="rtl" style="max-width:196mm;margin:0 auto;color:#000;font-size:13px;line-height:1.5;font-family:inherit;zoom:${certFit};page-break-inside:avoid;break-inside:avoid">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
      <div style="flex:1.4;line-height:2.1">
        <div>الوزارة / المحافظة : ${dots(esc(org || region), 190)}</div>
        <div>المديرية / الدائرة : ${dots(esc([directorate, region].filter((v, i, a) => v && a.indexOf(v) === i).join(' / ')), 260)}</div>
      </div>
      <div style="flex:1;text-align:right;direction:rtl;line-height:1.7;padding-top:12px">
        <div style="font-weight:700">محاسبة / ٣٠ آ</div><div style="font-weight:700">رقم</div>
        <div dir="ltr" style="font-family:'Courier New',monospace;font-weight:900;font-size:17px;letter-spacing:1px;text-align:left">№ ${serial}</div>
      </div>
    </div>
    <div style="text-align:center;margin:2px 0 10px">
      <div style="font-weight:800;font-size:16px">وثيقة مسيطر عليها</div>
      <div style="font-weight:800;font-size:17px;text-decoration:underline">استمارة شهادة اخر راتب</div>
    </div>
    <div style="display:flex;gap:10px;align-items:baseline;line-height:2.2"><span>الاسم</span>${dots(esc(emp.full_name || ''), 250)}<span>عنوان الوظيفة المنقول اليها</span>${dots('', 180)}</div>
    <div style="display:flex;gap:8px;align-items:baseline;line-height:2.2"><span>عنوان الوظيفة المنقول منها</span>${dots(esc(emp.job_title || jd.job_title || ''), 190)}<span>تاريخ انفكاكه من الوظيفة المنقول منها</span><bdo dir="ltr" style="white-space:nowrap;unicode-bidi:bidi-override;direction:ltr;font-weight:700">20<span style="display:inline-block;width:78px"></span>/<span style="display:inline-block;width:78px"></span>/<span style="display:inline-block;width:40px"></span></bdo></div>
    <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:0 4px"><span>( ١ )</span><span style="margin-inline-end:42%">( ٢ )</span><span></span></div>
    <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-top:2px">
      <colgroup><col style="width:10%"><col style="width:14%"><col style="width:31%"><col style="width:10%"><col style="width:11%"><col style="width:24%"></colgroup>
      <thead><tr><th style="${th}">فلس</th><th style="${th}">دينار</th><th style="${th}">الاستحقــــــاق</th><th style="${th}">فلس</th><th style="${th}">دينــار</th><th style="${th}">الاستقطاعات القانونية</th></tr></thead>
      <tbody><tr style="height:128px">
        <td style="${td}"><div style="height:26px"></div>${lines(entRows.map(r => r.sum || r.v != null ? qty(flc(r.v)) : ''))}</td>
        <td style="${td}"><div style="height:26px"></div>${lines(entRows.map(r => qty(cell(r.v))))}</td>
        <td style="${td}"><div style="height:26px"></div>${lines(entRows.map(r => r.sum ? '<b>' + r.l + '</b>' : r.l))}</td>
        <td style="${td}">${lines(dedRows.map(r => qty(flc(r.v))))}</td>
        <td style="${td}">${lines(dedRows.map(r => qty(cell(r.v))))}</td>
        <td style="${td}">${lines(dedRows.map(r => r.sum ? '<b>' + r.l + '</b>' : r.l))}</td></tr></tbody>
    </table>
    <div style="display:flex;justify-content:space-between;align-items:center;margin:8px 4px 3px"><span>( ٣ )</span><span style="font-weight:700">تقاضى راتبه ومخصصاته لغاية <span dir="ltr" style="letter-spacing:1px">${upTo}</span></span><span></span></div>
    <table style="width:100%;border-collapse:collapse;table-layout:fixed">
      <colgroup><col style="width:78%"><col style="width:22%"></colgroup>
      <tbody>
        <tr style="height:36px"><td style="${td};text-align:center;direction:ltr;font-weight:700;vertical-align:middle">${esc(emp.employee_no || '')}</td><td style="${td};${noW};vertical-align:middle">الرقــم الوظيفــــي</td></tr>
        <tr style="height:36px"><td style="${td}">&nbsp;</td><td style="${td};${noW};vertical-align:middle">رقم بطاقة الماستر كارد</td></tr>
        <tr style="height:36px"><td style="${td};text-align:center;direction:ltr;font-weight:700;letter-spacing:1.5px;vertical-align:middle">${emp.iban || jd.iban ? esc(ibanFmt(emp.iban || jd.iban)) : '&nbsp;'}</td><td style="${td};${noW};vertical-align:middle">رقم الحساب IBN</td></tr>
      </tbody>
    </table>
    <div style="text-align:right;margin:6px 4px 2px;font-size:12.5px">( ٤ )</div>
    <table style="width:100%;border-collapse:collapse;table-layout:fixed">
      <colgroup><col style="width:70%"><col style="width:19%"><col style="width:11%"></colgroup>
      <thead><tr><th style="${th}">تفاصيل مدخولاته والضريبة المتحققة عليها عن السنة المالية الحالية</th><th style="${th}">دينار</th><th style="${th}">فلس</th></tr></thead>
      <tbody><tr style="height:96px">
        <td style="${td}">${lines([`مجموع الراتب والمخصصات التي تقاضاها من <span dir="ltr">${fromTo}</span> ولغاية <span dir="ltr">${upTo}</span>`, '&quot; بعد تنزيل الاستقطاعات القانونية ( كالتوقيفات التقاعدية ) &quot;', 'السماح القانوني الذي يستحقه بموجب قانون ضريبة الدخل', 'ضريبة الدخل المستقطعة عن السنة المالية الحالية لغاية تاريخ انفكاكه'])}</td>
        <td style="${td}">${lines([qty(cell(ytdEnt)), qty(cell(ytdEnt - ytdRet)), '', qty(cell(ytdTax))])}</td>
        <td style="${td}">${lines([qty(flc(ytdEnt)), qty(flc(ytdEnt - ytdRet)), '', qty(flc(ytdTax))])}</td></tr></tbody>
    </table>
    <div style="text-align:left;margin:8px 4px 2px;font-size:12.5px;display:flex;justify-content:space-between"><b style="font-size:13.5px;margin-inline-start:30px">تفاصيل الديون المترتبة بذمة الموظف</b><span>( ٥ )</span></div>
    <table style="width:100%;border-collapse:collapse;table-layout:fixed">
      <colgroup><col style="width:20%"><col style="width:11%"><col style="width:9%"><col style="width:11%"><col style="width:9%"><col style="width:17%"><col style="width:23%"></colgroup>
      <thead>
        <tr><th rowspan="2" style="${th}">اسم الجهة الدائنة</th><th colspan="2" style="${th}">مبلغ الدين (الرصيد)</th><th colspan="2" style="${th}">القسط الشهـــري</th><th rowspan="2" style="${th}">الشهر الذي يطلب منه الاستقطاع</th><th rowspan="2" style="${th}">الملاحظــــــــات</th></tr>
        <tr><th style="${th}">دينــار</th><th style="${th}">فلــس</th><th style="${th}">دينــار</th><th style="${th}">فلــس</th></tr>
      </thead>
      <tbody>${debtRows}</tbody>
    </table>
    <div style="margin-top:8px">١ - لا نؤيد براءة ذمته من اموال الدولة عن مدة اشتغاله في هذه الدائرة عدا ما ذكر اعلاه</div>
    <div style="display:flex;justify-content:space-between;margin:14px 70px 0 70px;font-weight:600"><span>الموظف الحسابي</span><span>رئيس الدائرة</span></div>
    <div style="margin-top:12px">٢ - نؤيد براءة ذمته من اموال الدولة عن مدة اشتغاله في هذه الدائرة للأسباب الاتية :-</div>
    <div style="min-height:24px">أ -</div>
    <div style="display:flex;justify-content:space-between;margin-top:20px;font-weight:700;text-align:center">
      <span>الموظف الحسابي</span><span>مسؤول شعبة التدقيق</span><span>مسؤول شعبة الامور المالية</span><span>المدير العام</span>
    </div>
  </div>`;
}
function certLog() {
  canView();
  const emps = new Set(lib().getAll('employees').map(e => e.employee_no + '|' + e.payroll_month));
  return lib().getAll('certificate_log').slice().sort((a, b) => (b.issued_at || '').localeCompare(a.issued_at || ''))
    .map(c => ({ id: c.id, cert_no: c.cert_no, no: c.employee_no, name: c.employee_name || '', month: c.payroll_month || '', net: c.net_salary, at: c.issued_at || '', by: c.issued_by || '', has: emps.has(c.employee_no + '|' + c.payroll_month) }));
}

module.exports = { compare, analytics, register, certIssue, certLog, _t: { certHtml, monthLabel, fmt } };
