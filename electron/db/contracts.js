// أنواع العقود (إعدادات برنامج العقود): الاسم ورواتب مقدَّرة اختيارية حسب التحصيل الدراسي
const S = require('./store');
const Dm = require('./domain');
let L;
const lib = () => (L = L || Dm.lib());
const KEY = 'contract_types';
const types = () => { const r = S.get('settings', KEY); return r && Array.isArray(r.value) ? r.value : []; };
const canEdit = () => lib().can('payroll', 'edit') || lib().can('payroll', 'add');
function list() {
  const { getAll } = lib(), E = lib().engine(), jobs = getAll('employee_job_data');
  return { canEdit: canEdit(), edu: E.EDUCATION_LEVELS, rows: types().map((c, i) => ({ i, name: c.name, salaries: c.salaries || {}, est: Object.keys(c.salaries || {}).filter(k => Number(c.salaries[k]) > 0).length, n: jobs.filter(j => j.contract_type === c.name).length, own: !!c.settings })) };
}
function save({ idx, name, salaries }) {
  if (!canEdit()) lib().fail('لا تملك صلاحية لهذا الإجراء');
  const { getAll, put } = lib();
  name = String(name || '').trim(); if (!name) lib().fail('يُرجى ملء الحقول المطلوبة');
  const cur = types();
  if (cur.some((c, i) => c.name === name && i !== idx)) lib().fail('نوع العقد موجود مسبقاً');
  const sal = {}; Object.keys(salaries || {}).forEach(k => { if (Number(salaries[k]) > 0) sal[k] = Number(salaries[k]); });
  const listN = cur.slice(), old = idx == null ? null : (listN[idx] || {}).name;
  if (idx == null) listN.push({ name, salaries: sal }); else listN[idx] = { ...listN[idx], name, salaries: sal };
  S.tx(() => {
    put('settings', { key: KEY, value: listN });
    if (old && old !== name) for (const j of getAll('employee_job_data').filter(x => x.contract_type === old)) put('employee_job_data', { ...j, contract_type: name });   // إعادة التسمية تُحدِّث الموظفين المرتبطين
  });
  return true;
}
function remove({ idx }) {
  if (!canEdit()) lib().fail('لا تملك صلاحية لهذا الإجراء');
  lib().put('settings', { key: KEY, value: types().filter((_, k) => k !== idx) });
  return true;
}
module.exports = { list, save, remove };
