// استمارات الزوجية وعدد الأولاد: الإصدار (أو إعادة استعمال آخر إصدار مطابق) وحفظه في البيانات الاجتماعية، السجل، الحذف، الإصدار الجماعي
// نفس issue / nextNo / openList / bulk في marriage_form.js بالبرنامج السابق
const S = require('./store');
const Dm = require('./domain');
const make = require('./marriage_core');
let L;
const lib = () => (L = L || Dm.lib());
const MARRIED = ['متزوج', 'أرمل', 'مطلق', 'متزوجة', 'أرملة', 'مطلقة'];
const PAGE = '<style>@page{size:A4 portrait;margin:8mm}</style>';

function core() {
  const { getAll, setting } = lib(), E = lib().engine();
  const org = setting('org_name') || '', region = setting('accounting_region') || '', dir = setting('directorate_name') || '';
  return make({ employeesCache: getAll('employees'), employeeJobDataCache: getAll('employee_job_data'), employeeSocialCache: getAll('employee_social'),
    activePayrollMonth: E.month, payrollCalcSettings: E.settings(), isChildEligibleForAllowance: E.isChildEligibleForAllowance, calcAge: E.calcAge,
    computeMarriageAllowance: E.computeMarriageAllowance, fmt: E.fmt, fmtDate: E.fmtDate, orgName: org || null, directorateName: dir,
    rwbHeadNames: () => ({ main: region || org || 'رواتبي', sub: [region ? org : '', dir].filter(Boolean).join(' — ') }) });
}
function nextNo() {
  const { put, getRaw } = lib(), rec = getRaw('settings', 'counter_marriage_form') || { key: 'counter_marriage_form', value: 0 };
  const value = (Number(rec.value) || 0) + 1; put('settings', { key: 'counter_marriage_form', value }); return 'ZG-' + String(value).padStart(5, '0');
}
const who = () => { const u = lib().st.user; return (u && (u.full_name || u.username)) || ''; };
function issueOne(C, no) {
  const { getAll, put } = lib();
  const d = C.build(no); if (!d) return null;
  const soc = getAll('employee_social').find(s => s.employee_no === no);
  const h = C.hashOf(d), forms = (soc && soc.marriage_forms) || [];
  let rec = forms.find(f => f.hash === h);
  if (!rec) {
    rec = { no: nextNo(), date: new Date().toISOString().slice(0, 10), by: who(), hash: h, data: d };
    if (soc) put('employee_social', Object.assign({}, soc, { marriage_forms: [rec].concat(forms).slice(0, 30) }));
  }
  return { d, meta: rec, saved: !!soc };
}
// سجل استمارات موظف
function list({ no }) {
  lib().need('view');
  const soc = lib().getAll('employee_social').find(s => s.employee_no === no);
  return { name: (soc && soc.full_name) || no, hasSocial: !!soc, canEdit: lib().can('payroll', 'edit', 'employee_data'),
    forms: ((soc && soc.marriage_forms) || []).map((f, i) => ({ i, no: f.no, date: f.date, by: f.by || '', kids: ((f.data && f.data.rows) || []).length, net: (f.data && f.data.net) || 0 })) };
}
function issue({ no }) {
  lib().need('view');
  const C = core(); const r = S.tx(() => issueOne(C, no));
  if (!r) lib().fail('لا توجد بيانات لهذا الموظف');
  return { html: PAGE + C.html(r.d, r.meta), saved: r.saved, no: r.meta.no };
}
function printSaved({ no, i }) {
  lib().need('view');
  const soc = lib().getAll('employee_social').find(s => s.employee_no === no), f = soc && (soc.marriage_forms || [])[i];
  if (!f) lib().fail('لم يُعثر على الاستمارة');
  return { html: PAGE + core().html(f.data, f) };
}
function remove({ no, i }) {
  lib().need('edit', 'employee_data');
  const { getAll, put } = lib(), soc = getAll('employee_social').find(s => s.employee_no === no);
  if (!soc || !(soc.marriage_forms || [])[i]) lib().fail('لم يُعثر على الاستمارة');
  put('employee_social', Object.assign({}, soc, { marriage_forms: soc.marriage_forms.filter((_, k) => k !== i) })); return { ok: true };
}
function scope() {
  const { getAll } = lib(), soc = getAll('employee_social');
  const all = getAll('employee_job_data').map(j => j.employee_no).filter(Boolean);
  const withData = all.filter(no => { const s = soc.find(x => x.employee_no === no); return s && (MARRIED.includes(s.marital_status) || (s.children || []).length); });
  return { all, withData };
}
function bulkInfo() { lib().need('view'); const s = scope(); return { all: s.all.length, withData: s.withData.length }; }
function bulk({ which }) {
  lib().need('view');
  const s = scope(), nos = which === 'all' ? s.all : s.withData;
  if (!nos.length) lib().fail('لا يوجد موظفون مطابقون');
  const C = core(); let out = '';
  S.tx(() => { for (const no of nos) { const r = issueOne(C, no); if (r) out += C.html(r.d, r.meta); } });
  return { html: PAGE + out, count: nos.length };
}
module.exports = { list, issue, printSaved, remove, bulkInfo, bulk, _core: core };
