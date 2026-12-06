// المتقاعدون (والمنتهية عقودهم): الإحالة، الأرشيف، الاضبارة الشخصية، الإعادة إلى الوظيفة والحذف. نفس تسلسل البرنامج السابق.
const S = require('./store');
const Dm = require('./domain');
let L;
const lib = () => (L = L || Dm.lib());
const now = () => new Date().toISOString();
const ADV = { staff: 'سلف منتسبين', marriage: 'سلف زواج', debt: 'ديون موظفين' };
const LEAVE = { none: 'بدون', regular: 'إجازة اعتيادية', sick: 'إجازة مرضية', maternity: 'إجازة أمومة', year1: 'إجازة سنة', year5: 'إجازة 5 سنوات' };
const SOC = { gender: 'الجنس', marital_status: 'الحالة الاجتماعية', phone: 'رقم الهاتف', spouse_nationality: 'جنسية الزوج/ة', spouse_occupation: 'مهنة الزوج/ة', tax_principle: 'مبدأ احتساب الضريبة' };
const JOB = { iban: 'رقم الآيبان', education_level: 'التحصيل الدراسي', job_grade: 'الدرجة الوظيفية', job_stage: 'المرحلة الوظيفية', job_title: 'العنوان الوظيفي', location_classification: 'تصنيف الموقع الجغرافي', service_start: 'تاريخ مباشرة الخدمة', years_in_grade: 'سنوات بالدرجة' };
// موظفو العقود: «التقاعد» ← «إنهاء التعاقد» (نفس قواعد CT_TERMS بالقديم)
const CT = [[/أرشيف المتقاعدين/g, 'أرشيف المنتهية عقودهم'], [/إحالة موظف للتقاعد/g, 'إنهاء تعاقد موظف'], [/(?:الإحالة|إحالة|الاحالة)\s+(?:(?:إلى|الى)\s+التقاعد|للتقاعد)/g, 'إنهاء التعاقد'],
  [/المحالون\s+(?:إلى\s+التقاعد|للتقاعد)/g, 'المنتهية عقودهم'], [/بيانات التقاعد/g, 'بيانات إنهاء التعاقد'], [/المتقاعدين/g, 'المنتهية عقودهم'], [/متقاعدون/g, 'منتهية عقودهم'],
  [/المتقاعد/g, 'المنتهي عقده'], [/متقاعد/g, 'منتهي العقد'], [/إلى الوظيفة/g, 'إلى التعاقد'], [/عند الإحالة/g, 'عند إنهاء التعاقد']];
const T = s => lib().st.program === 'contract' ? CT.reduce((v, [re, to]) => v.replace(re, to), s) : s;
const need = a => { if (!lib().can('payroll', a)) lib().fail('لا تملك صلاحية لهذا الإجراء'); };

function list() {
  need('view');
  const { getAll, can } = lib();
  const rows = getAll('retired_employees').sort((a, b) => (b.retired_at || '').localeCompare(a.retired_at || ''))
    .map(r => ({ id: r.id, no: r.employee_no, name: r.full_name, date: r.retirement_date || '', auto: !!r.auto_retired, reason: r.auto_reason || '', first: r.first_payroll_month || '', last: r.last_payroll_month || '', months: (r.payroll_records_snapshot || []).length }));
  return { rows, canEdit: can('payroll', 'edit'), canDelete: can('payroll', 'delete'), contract: lib().st.program === 'contract' };
}

// الاضبارة الشخصية: كل بياناته الوظيفية والمالية خلال مدة الخدمة
function dossier({ id }) {
  need('view');
  const { getAll, activeMonth } = lib(), E = lib().engine();
  const r = getAll('retired_employees').find(x => x.id === id); if (!r) lib().fail('لم يُعثر على السجل');
  const jd = r.job_data_snapshot || {}, sd = r.social_data_snapshot || {};
  const payroll = (r.payroll_records_snapshot || []).slice().sort((a, b) => (a.payroll_month || '').localeCompare(b.payroll_month || ''));
  const lbl = { tax_principle: E.TAX_PRINCIPLES, location_classification: E.LOCATION_CLASSIFICATIONS }, show = (k, v) => { const x = (lbl[k] || []).find(o => o.key === v); return x ? x.label : String(v); };   // الرموز تُعرض بأسمائها العربية
  const kv = (obj, map) => Object.keys(obj || {}).map(k => { const v = obj[k]; return map[k] && v !== '' && v != null && typeof v !== 'object' ? { l: map[k], v: show(k, v) } : null; }).filter(Boolean);
  const sum = v => Object.values(v).reduce((s, x) => s + (Number(x) || 0), 0);
  const eff = x => E.getEffectiveEntitlementValues(x);
  const months = payroll.map(p => {
    let c; try { c = E.computeEmployeeCalc(p); } catch (_) { c = { totalEntitlements: 0, netSalary: 0 }; }
    const ef = eff(p);
    return { month: p.payroll_month, base: Number(p.base_salary) || 0, gross: c.totalEntitlements, ded: Math.max(0, c.totalEntitlements - c.netSalary), net: c.netSalary,
      ent: E.ENTITLEMENT_FIELDS.filter(f => (ef[f.key] || 0) !== 0 || f.key === 'base_salary').map(f => ({ l: f.label, v: Math.round(ef[f.key] || 0) })),
      deds: E.DEDUCTION_FIELDS.filter(f => Number(p[f.key]) > 0).map(f => ({ l: f.label, v: Number(p[f.key]) })),
      absence: Number(p.absence_days) || 0, leave: Number(p.leave_days) || 0, leaveType: p.leave_type ? (LEAVE[p.leave_type] || p.leave_type) : '', payDays: Number(p.pay_days) || 0, notes: p.notes || '' };
  });
  const absence = payroll.filter(x => Number(x.absence_days) > 0).map(x => ({ month: x.payroll_month, days: Number(x.absence_days), amount: Math.max(0, sum(eff({ ...x, absence_days: 0 })) - sum(eff(x))), notes: x.notes || '',
    dates: (x.absence_entries || []).map(e => (e.dates || []).map(d => Number(d.slice(8))).join('، ')).join(' | '), books: (x.absence_entries || []).map(e => `${e.book_no || '—'} / ${e.book_date ? e.book_date.replace(/-/g, '/') : '—'}`) }));
  const leaves = payroll.filter(x => Number(x.leave_days) > 0).map(x => ({ month: x.payroll_month, days: Number(x.leave_days), type: LEAVE[x.leave_type || 'regular'] || x.leave_type, amount: Math.max(0, sum(eff({ ...x, leave_days: 0, leave_type: 'regular' })) - sum(eff(x))), notes: x.notes || '' }));
  const byType = {}; leaves.forEach(x => { byType[x.type] = (byType[x.type] || 0) + x.days; });
  const advances = getAll('employee_advances').filter(a => a.employee_no === r.employee_no).map(a => { const d = E.advanceDueForMonth(a, r.last_payroll_month || activeMonth()); return { type: ADV[a.advance_type] || a.advance_type || '—', cancelled: !!a.cancelled, grant: a.grant_date || '', amount: a.amount, inst: a.installments || 1, paid: d.paid, remaining: d.remaining }; });
  const changes = getAll('salary_changes').filter(c => c.employee_no === r.employee_no).sort((a, b) => (a.payroll_month || '').localeCompare(b.payroll_month || '')).map(c => ({ month: c.payroll_month, old: c.old_salary || 0, nw: c.new_salary || 0, reason: (c.reasons || []).map(x => x.reason).join('، ') }));
  const hist = E.computeSalaryHistory(r.employee_no, payroll);
  const start = r.service_start || jd.service_start, end = r.retirement_date || now().slice(0, 10);
  let dur = '—'; if (start && end) { const a = new Date(start), b = new Date(end); if (!isNaN(a) && !isNaN(b) && b >= a) { let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()); if (b.getDate() < a.getDate()) m--; m = Math.max(0, m); dur = `${Math.floor(m / 12)} سنة ${m % 12} شهر`; } }
  return { id: r.id, no: r.employee_no, name: r.full_name, title: jd.job_title || '', grade: jd.job_grade || '', retDate: r.retirement_date || '', auto: !!r.auto_retired, reason: r.auto_reason || '',
    serviceStart: r.service_start || '', first: r.first_payroll_month || '', last: r.last_payroll_month || '', gratuity: r.end_service_gratuity != null ? r.end_service_gratuity : null, duration: dur,
    personal: kv(sd, SOC), children: (Array.isArray(sd.children) ? sd.children : []).map(c => ({ name: c.name || '', gender: c.gender || '—', birth: c.birth_date || '', edu: c.education_or_job || '—' })),
    job: kv(jd, JOB), months, totalNet: months.reduce((s, m) => s + m.net, 0), absence, leaves, leaveByType: byType, advances, changes,
    hist: hist ? { avg: hist.avgNominal, count: hist.count, last: hist.lastMonth, nominalYear: hist.nominalYear, allow: hist.allowRows.map(a => ({ l: a.label, m: a.amount, y: a.year })), allowYear: hist.allowYear, total: hist.total, rows: hist.rows } : null };
}

function reinstate({ id }) {
  need('edit');
  const { getAll, put, del, log } = lib();
  const r = getAll('retired_employees').find(x => x.id === id); if (!r) lib().fail('لم يُعثر على السجل');
  if (getAll('employee_job_data').some(j => j.employee_no === r.employee_no)) lib().fail(T('لا يمكن الإعادة: يوجد موظف بنفس الرقم الوظيفي في البيانات الوظيفية'));
  if ((r.payroll_records_snapshot || []).some(p => lib().monthBlocked(p.payroll_month))) lib().fail('للموظف رواتب في شهر مقفل، والتعديل مقصور على المدير');
  S.tx(() => {
    if (r.job_data_snapshot) put('employee_job_data', r.job_data_snapshot);
    if (r.social_data_snapshot && !getAll('employee_social').some(s => s.employee_no === r.employee_no)) put('employee_social', r.social_data_snapshot);
    for (const p of (r.payroll_records_snapshot || [])) put('employees', p);
    del('retired_employees', r.id);
    log('update', 'retired_employees', r.id, T('إعادته إلى الوظيفة') + `: ${r.full_name} (${r.employee_no})`);
  });
  return true;
}
function remove({ id }) {
  need('delete');
  const { getAll, del, log } = lib();
  const r = getAll('retired_employees').find(x => x.id === id); if (!r) lib().fail('لم يُعثر على السجل');
  del('retired_employees', r.id);
  log('delete', 'retired_employees', r.id, `${r.full_name} (${r.employee_no})`, r);
  return true;
}

// الإحالة: المعاينة (مكافأة نهاية الخدمة) ثم النقل إلى الأرشيف
function retirePrep({ jobId }) {
  need('edit');
  const { getAll } = lib(), E = lib().engine();
  const jd = getAll('employee_job_data').find(j => j.id === jobId); if (!jd) lib().fail('لم يُعثر على الموظف');
  const recs = getAll('employees').filter(e => e.employee_no === jd.employee_no).sort((a, b) => (a.payroll_month || '').localeCompare(b.payroll_month || ''));
  const last = recs[recs.length - 1];
  return { name: jd.full_name, no: jd.employee_no, n: recs.length, first: recs.length ? recs[0].payroll_month : '', last: last ? last.payroll_month : '', lastBase: last ? (Number(last.base_salary) || 0) : 0,
    serviceStart: jd.service_start || '', monthsPerYear: Number(E.settings().end_service_months_per_year) || 0, eos: E.computeEndServiceBonus(jd, last ? last.payroll_month : null),
    contract: lib().st.program === 'contract' };
}
function retire({ jobId, retDate, start, base }) {
  need('edit');
  const { getAll, put, del, log, st, monthBlocked } = lib(), E = lib().engine();
  const jd = getAll('employee_job_data').find(j => j.id === jobId); if (!jd) lib().fail('لم يُعثر على الموظف');
  const recs = getAll('employees').filter(e => e.employee_no === jd.employee_no).sort((a, b) => (a.payroll_month || '').localeCompare(b.payroll_month || ''));
  if (recs.some(p => monthBlocked(p.payroll_month))) lib().fail('للموظف رواتب في شهر مقفل، والتعديل مقصور على المدير');
  const soc = getAll('employee_social').find(s => s.employee_no === jd.employee_no) || null;
  const last = recs[recs.length - 1], eos = E.computeEndServiceBonus(jd, last ? last.payroll_month : null);
  const mpy = Number(E.settings().end_service_months_per_year) || 0; base = Number(base) || 0;
  const years = (start && retDate) ? (new Date(retDate) - new Date(start)) / (365.25 * 86400000) : 0;
  const grat = eos.bonus > 0 ? eos.bonus : (base > 0 && years > 0 ? Math.round(Math.max(0, years * mpy) * base) : null);
  S.tx(() => {
    const id = put('retired_employees', { employee_no: jd.employee_no, full_name: jd.full_name, retirement_date: retDate, service_start: start || null, end_service_base: base, end_service_gratuity: grat,
      retired_by: st.user ? st.user.username : '', retired_at: now(), job_data_snapshot: jd, social_data_snapshot: soc, payroll_records_snapshot: recs,
      first_payroll_month: recs.length ? recs[0].payroll_month : null, last_payroll_month: recs.length ? recs[recs.length - 1].payroll_month : null });
    log('create', 'retired_employees', id, T('إحالة موظف للتقاعد') + `: ${jd.full_name}`);
    for (const p of recs) del('employees', p.id);
    del('employee_job_data', jd.id);
    if (soc) del('employee_social', soc.id);
  });
  return true;
}

module.exports = { list, dossier, reinstate, remove, retirePrep, retire };
