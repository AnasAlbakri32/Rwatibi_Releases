// فهرس البحث الشامل (Ctrl+K): الموظفون (اسم/رقم/عنوان/آيبان/درجة/حالة زوجية)، أشهر الرواتب، القيود — نفس مصادر gsearch.js بالبرنامج السابق
const Dm = require('./domain');
let L;
const lib = () => (L = L || Dm.lib());
function index() {
  const { getAll, st, activeMonth } = lib();
  if (st.program === 'daily') {
    const w = (() => { try { return require('./daily').workers().rows; } catch (_) { return []; } })();
    return { emps: w.map(x => ({ id: x.id, no: '', name: x.name, title: x.plan || '', iban: '', grade: '', marital: '', archived: x.archived })), months: [], entries: [] };
  }
  const am = activeMonth();
  if (!lib().can('payroll', 'view', 'employee_data')) return { emps: [], months: [], entries: [], active: am };
  const by = new Map();
  getAll('employee_job_data').forEach(j => by.set(j.employee_no, { ...j }));
  getAll('employee_social').forEach(s => { const o = by.get(s.employee_no) || {}; by.set(s.employee_no, { ...o, full_name: o.full_name || s.full_name, employee_no: s.employee_no, marital: s.marital_status }); });
  const pay = getAll('employees');
  pay.forEach(e => { if (!by.has(e.employee_no) || e.payroll_month === am) by.set(e.employee_no, { ...(by.get(e.employee_no) || {}), ...e }); });
  const emps = [...by.values()].filter(e => e.employee_no).map(e => ({ no: String(e.employee_no), name: e.full_name || '', title: e.job_title || '', iban: e.iban || '', grade: e.job_grade || '', marital: e.marital || '' }));
  const months = [...new Set(pay.map(e => e.payroll_month).filter(Boolean))].sort().reverse();
  let entries = [];
  try { if (lib().can('journal', 'view')) entries = getAll('journal_entries').map(x => ({ id: x.id, no: x.entry_no || '#' + x.id, desc: x.description || '', party: x.party_name || '', doc: x.doc_no || '', date: x.date || '' })); } catch (_) {}
  return { emps, months, entries, active: am };
}
module.exports = { index };
