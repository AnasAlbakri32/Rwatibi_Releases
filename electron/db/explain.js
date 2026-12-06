// شرح الراتب ومبدأ الضريبة لسجل راتب: يجهّز بيئة البرنامج السابق ويستدعي الكود المنقول حرفياً (explain_core)
const Dm = require('./domain');
const make = require('./explain_core');
let L;
const lib = () => (L = L || Dm.lib());
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function core() {
  const { getAll, st } = lib(), E = lib().engine();
  return make({ amG: a => a, fmt: E.fmt, esc, employeeSocialCache: getAll('employee_social'), employeeJobDataCache: getAll('employee_job_data'),
    taxTablesCache: E.tax, payrollCalcSettings: E.settings(), E, contract: st.program === 'contract' });
}
async function explain({ id, kind }) {
  lib().need('view');
  const emp = lib().getAll('employees').find(e => e.id === id); if (!emp) lib().fail('لم يُعثر على سجل الراتب');
  const C = core(), x = kind === 'tax' ? await C.buildTax(emp) : await C.buildSalary(emp);
  if (!x) lib().fail('تعذّر إعداد الشرح');
  return { title: x.title.t, sub: x.sub, body: x.body, no: emp.employee_no, name: emp.full_name || '', month: emp.payroll_month };
}
module.exports = { explain, _core: core };
