// تدقيق الرواتب: الشروط المدمجة + شروط يكتبها المحاسب بنص حر (تُحلَّل محلياً دون إنترنت). نفس منطق البرنامج السابق.
const Dm = require('./domain');
let L;
const lib = () => (L = L || Dm.lib());
const NAMES = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const monthLabel = m => { if (!m) return ''; const [y, mo] = String(m).split('-'); return `${Number(mo)} - ${NAMES[Number(mo) - 1]} ${y}`; };
const NF = new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const fmt = n => typeof n === 'number' || !n ? NF.format(n || 0) : n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const LEAVE = { none: 'بدون', regular: 'إجازة اعتيادية', sick: 'إجازة مرضية', maternity: 'إجازة أمومة', year1: 'إجازة سنة', year5: 'إجازة 5 سنوات' };
const MARRIED = ['متزوج', 'متزوجة', 'مطلق', 'مطلقة', 'أرمل', 'أرملة'];

let E = null;   // محرك الاحتساب لعملية التدقيق الجارية
function fieldDefs() {
  const defs = [];
  E.ENTITLEMENT_FIELDS.forEach(f => defs.push({ key: f.key, label: f.label, get: c => Number(c.eff[f.key]) || 0 }));
  E.DEDUCTION_FIELDS.forEach(f => { if (!defs.some(d => d.key === f.key)) defs.push({ key: f.key, label: f.label, get: c => Number(c.rec[f.key]) || 0 }); });
  defs.push(
    { key: 'totalEntitlements', label: 'مجموع الاستحقاق', alias: ['اجمالي الاستحقاق', 'مجموع المستحقات', 'الراتب الاجمالي', 'اجمالي الراتب'], get: c => c.calc.totalEntitlements },
    { key: 'totalDeductions', label: 'مجموع الاستقطاعات', alias: ['اجمالي الاستقطاعات', 'مجموع الخصومات'], get: c => Math.max(0, c.calc.totalEntitlements - c.calc.netSalary) },
    { key: 'netSalary', label: 'صافي الراتب', alias: ['الصافي', 'صافي المستلم'], get: c => c.calc.netSalary },
    { key: 'absence_days', label: 'أيام الغياب', alias: ['الغياب'], get: c => Number(c.rec.absence_days) || 0 },
    { key: 'leave_days', label: 'أيام الإجازة', alias: ['الاجازة', 'ايام الاجازه'], get: c => Number(c.rec.leave_days) || 0 },
    { key: 'children_count', label: 'عدد الأولاد', alias: ['الاولاد', 'عدد الابناء'], get: c => (c.soc && c.soc.children ? c.soc.children.length : 0) },
    { key: 'scale_salary', label: 'الراتب حسب السلم', alias: ['راتب السلم', 'الراتب بالسلم'], get: c => E.nominalFromJobData(c.jd) || 0 },
    { key: 'job_grade', label: 'الدرجة الوظيفية', alias: ['الدرجه'], get: c => Number(c.jd && c.jd.job_grade) || 0 },
    { key: 'job_stage', label: 'المرحلة الوظيفية', alias: ['المرحله'], get: c => Number(c.jd && c.jd.job_stage) || 0 },
    { key: 'prev_net', label: 'صافي الراتب السابق', alias: ['صافي الشهر السابق', 'راتب الشهر السابق'], get: c => c.prevCalc ? c.prevCalc.netSalary : 0 },
  );
  return defs;
}
const norm = s => String(s || '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ً-ْـ]/g, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬،]/g, ',').toLowerCase();

function buildCtx(rec, month, D) {
  const jd = D.jobs.find(j => j.employee_no === rec.employee_no) || null;
  const soc = D.socs.find(s => s.employee_no === rec.employee_no) || null;
  const pm = E.addMonthsKey(month, -1);
  const prev = D.emps.find(e => e.employee_no === rec.employee_no && e.payroll_month === pm) || null;
  let calc; try { calc = E.computeEmployeeCalc(rec); } catch (_) { calc = { totalEntitlements: 0, netSalary: 0 }; }
  let prevCalc = null; if (prev) { try { prevCalc = E.computeEmployeeCalc(prev); } catch (_) {} }
  return { rec, calc, jd, soc, prev, prevCalc, eff: E.getEffectiveEntitlementValues(rec) };
}
const isCtr = () => lib().st.program === 'contract';
const lossAmount = (rec, patch) => { const sum = v => Object.values(v).reduce((s, x) => s + (Number(x) || 0), 0); try { return Math.max(0, sum(E.getEffectiveEntitlementValues({ ...rec, ...patch })) - sum(E.getEffectiveEntitlementValues(rec))); } catch (_) { return 0; } };

const BUILTIN = [
  { id: 'neg_net', severity: 'error', title: 'صافي الراتب صفر أو سالب', run: c => c.calc.netSalary <= 0 ? `صافي الراتب ${fmt(c.calc.netSalary)}` : null },
  { id: 'scale_mismatch', severity: 'warn', title: 'الراتب الاسمي لا يطابق سلم الرواتب', run: c => {
    const sc = E.nominalFromJobData(c.jd), base = Number(c.rec.base_salary) || 0;
    if (!(sc && base && Math.abs(sc - base) > 0.5 && !(Number(c.rec.leave_days) > 0))) return null;
    return isCtr() ? `الراتب الاسمي ${fmt(base)} والمسجَّل في العقد (البيانات الوظيفية) = ${fmt(sc)}` : `الراتب الاسمي ${fmt(base)} والمفترض حسب السلم (الدرجة ${c.jd.job_grade} / المرحلة ${c.jd.job_stage}) = ${fmt(sc)}`; } },
  { id: 'no_job_data', severity: 'warn', title: 'موظف بلا بيانات وظيفية', run: c => c.jd ? null : 'لا يوجد سجل في البيانات الوظيفية لهذا الموظف' },
  { id: 'no_social', severity: 'info', title: 'موظف بلا بيانات اجتماعية', run: c => c.soc ? null : 'لا يوجد سجل في البيانات الاجتماعية' },
  { id: 'no_iban', severity: 'warn', title: 'لا يوجد رقم آيبان', run: c => (c.jd && !String(c.jd.iban || '').trim()) ? 'رقم الآيبان فارغ في البيانات الوظيفية' : null },
  { id: 'deduction_limit', severity: 'warn', title: 'الاستقطاعات تتجاوز النسبة المسموحة', run: c => {
    const lim = Number(E.settings().deduction_limit_pct) || 20, ent = c.calc.totalEntitlements || 0; if (!ent) return null;
    const debts = (Number(c.rec.advance_deduction) || 0) + (Number(c.rec.other_deduction) || 0);
    return (debts / ent * 100 > lim + 0.01) ? `استقطاع السلف والديون ${fmt(debts)} = ${(debts / ent * 100).toFixed(1)}% من الاستحقاق (الحد ${lim}%)` : null; } },
  { id: 'big_change', severity: 'info', title: 'تغيّر كبير في الصافي عن الشهر السابق', run: c => {
    if (!c.prevCalc || !c.prevCalc.netSalary) return null;
    const ch = (c.calc.netSalary - c.prevCalc.netSalary) / c.prevCalc.netSalary * 100;
    return Math.abs(ch) >= 15 ? `الصافي ${fmt(c.calc.netSalary)} مقابل ${fmt(c.prevCalc.netSalary)} في الشهر السابق (${ch > 0 ? '+' : ''}${ch.toFixed(1)}%)` : null; } },
  { id: 'children_vs_allow', severity: 'info', title: 'مخصصات أولاد دون أولاد مسجّلين', run: c => (Number(c.rec.children_allowance) > 0 && c.soc && !(c.soc.children || []).length) ? 'توجد مخصصات أولاد لكن لا يوجد أولاد في البيانات الاجتماعية' : null },
  { id: 'absence_notice', severity: 'warn', title: 'غياب مسجّل واستقطاع', run: c => {
    const d = Number(c.rec.absence_days) || 0; if (!(d > 0)) return null;
    const amt = lossAmount(c.rec, { absence_days: 0 });
    return `${c.rec.full_name || c.rec.employee_no} لديه غياب بمقدار ${d} يوم وتم استقطاع ${fmt(amt)} دينار من استحقاقاته${c.rec.notes ? ' — ' + c.rec.notes : ''}`; } },
  { id: 'absence_not_deducted', severity: 'error', title: 'غياب دون استقطاع', run: c => {
    const d = Number(c.rec.absence_days) || 0; if (!(d > 0)) return null;
    return lossAmount(c.rec, { absence_days: 0 }) <= 0 ? `سُجّل غياب ${d} يوم لكن لم يُستقطع أي مبلغ؛ راجع الاحتساب` : null; } },
  { id: 'absence_over_month', severity: 'error', title: 'أيام الغياب أو الإجازة تتجاوز 30 يوماً', run: c => {
    const a = Number(c.rec.absence_days) || 0, l = Number(c.rec.leave_days) || 0;
    return (a > 30 || l > 30 || a + l > 30) ? `الغياب ${a} يوم + الإجازة ${l} يوم` : null; } },
  { id: 'leave_notice', severity: 'info', title: 'إجازة مسجّلة وأثرها', run: c => {
    const d = Number(c.rec.leave_days) || 0; if (!(d > 0)) return null;
    const amt = lossAmount(c.rec, { leave_days: 0, leave_type: 'regular' });
    const ty = LEAVE[c.rec.leave_type || 'regular'] || ('leave_type_' + (c.rec.leave_type || 'regular'));
    return `${c.rec.full_name || c.rec.employee_no} لديه إجازة (${ty}) بمقدار ${d} يوم ${amt > 0 ? 'وانخفض استحقاقه بمقدار ' + fmt(amt) + ' دينار' : 'دون أثر على الاستحقاق'}`; } },
  { id: 'maternity_gender', severity: 'error', title: 'إجازة أمومة لموظف غير أنثى', run: c => (c.rec.leave_type === 'maternity' && c.soc && c.soc.gender && c.soc.gender !== 'أنثى') ? 'إجازة أمومة لموظف مسجّل ذكراً' : null },
  { id: 'marriage_mismatch', severity: 'warn', title: 'مخصصات الزوجية لا تطابق الحالة الاجتماعية', run: c => {
    if (!c.soc || !c.soc.marital_status) return null;
    const married = MARRIED.includes(c.soc.marital_status), has = Number(c.rec.marriage_allowance) > 0;
    if (married && !has && !(Number(c.rec.leave_days) > 0)) return `الحالة الاجتماعية (${c.soc.marital_status}) لكن مخصصات الزوجية صفر`;
    if (!married && has) return `الحالة الاجتماعية (${c.soc.marital_status}) لكن توجد مخصصات زوجية`;
    return null; } },
  { id: 'children_count_mismatch', severity: 'warn', title: 'مخصصات الأولاد لا تطابق الأولاد المستحقين', run: c => {
    if (!c.soc || Number(c.rec.leave_days) > 0) return null;
    let exp = 0; try { exp = E.computeChildrenAllowance(c.soc); } catch (_) {}
    const got = Number(c.rec.children_allowance) || 0;
    return (Math.abs(exp - got) > 0.5 && !(c.rec.children_allowance_manual)) ? `المخصص ${fmt(got)} والمتوقع من البيانات الاجتماعية ${fmt(exp)}` : null; } },
];
const DATA_CHECKS = [
  { id: 'd_no_title', severity: 'warn', title: 'بيانات وظيفية: لا يوجد عنوان وظيفي' },
  { id: 'd_no_gradestage', severity: 'error', title: 'بيانات وظيفية: الدرجة أو المرحلة ناقصة' },
  { id: 'd_not_in_scale', severity: 'error', title: 'بيانات وظيفية: الدرجة/المرحلة غير موجودة في سلم الرواتب' },
  { id: 'd_title_grade', severity: 'warn', title: 'بيانات وظيفية: الدرجة لا تطابق العنوان الوظيفي' },
  { id: 'd_no_edu', severity: 'info', title: 'بيانات وظيفية: التحصيل الدراسي غير مدخل' },
  { id: 'd_bad_iban', severity: 'warn', title: 'بيانات وظيفية: صيغة الآيبان غير صحيحة' },
  { id: 'd_dup_no', severity: 'error', title: 'بيانات وظيفية: رقم وظيفي مكرر' },
  { id: 'c_no_type', severity: 'warn', title: 'عقد: نوع العقد غير محدد' },
  { id: 'c_no_salary', severity: 'error', title: 'عقد: الراتب المتعاقد عليه غير مدخل' },
  { id: 'c_no_dates', severity: 'warn', title: 'عقد: تاريخ بداية/نهاية العقد غير مدخل' },
  { id: 'c_expired', severity: 'error', title: 'عقد منتهي ولا يزال في كشف الرواتب' },
  { id: 'c_expiring', severity: 'warn', title: 'عقد يقترب من الانتهاء' },
  { id: 'd_no_payroll', severity: 'warn', title: 'موظف له بيانات وظيفية دون راتب في هذا الشهر' },
  { id: 's_no_jd', severity: 'warn', title: 'بيانات اجتماعية بلا بيانات وظيفية' },
  { id: 's_no_basic', severity: 'warn', title: 'بيانات اجتماعية: الجنس أو الحالة الاجتماعية ناقصة' },
  { id: 's_child_birth', severity: 'warn', title: 'بيانات اجتماعية: ولد بلا تاريخ ميلاد' },
  { id: 's_child_edu', severity: 'info', title: 'بيانات اجتماعية: ولد بلا بيان دراسة/عمل' },
  { id: 's_no_phone', severity: 'info', title: 'بيانات اجتماعية: رقم الهاتف غير مدخل' },
  { id: 's_married_spouse', severity: 'info', title: 'بيانات اجتماعية: متزوج بلا بيانات زوج/زوجة' },
];
function runData(month, recs, D, disabled) {
  const out = [], on = id => !disabled.includes(id);
  const mk = (jd, soc) => ({ rec: { employee_no: (jd || soc).employee_no, full_name: (jd || soc).full_name || '' }, jd, soc });
  const add = (id, e, detail) => { const d = DATA_CHECKS.find(x => x.id === id); if (on(id)) out.push({ emp: e, severity: d.severity, title: d.title, detail, source: 'builtin' }); };
  const nos = {}; D.jobs.forEach(j => { nos[j.employee_no] = (nos[j.employee_no] || 0) + 1; });
  const inMonth = new Set(recs.map(r => r.employee_no)), ctr = isCtr();
  D.jobs.forEach(jd => {
    const soc = D.socs.find(s => s.employee_no === jd.employee_no) || null, e = mk(jd, soc);
    if (!String(jd.job_title || '').trim()) add('d_no_title', e, 'العنوان الوظيفي فارغ');
    if (ctr) {
      if (!jd.contract_type) add('c_no_type', e, 'اختر نوع العقد من القائمة (تُملأ من الإعدادات ← أنواع العقود)');
      if (!(E.contractBaseSalary(jd) > 0)) add('c_no_salary', e, 'لا يوجد راتب في العقد ولا تقدير من نوع العقد والتحصيل الدراسي');
      if (!jd.contract_start || !jd.contract_end) add('c_no_dates', e, 'أدخل تاريخ بداية العقد ونهايته لمتابعة انتهاء المدة');
      else {
        const left = E.contractDaysLeft(jd);
        if (jd.contract_end < month + '-01' && inMonth.has(jd.employee_no)) add('c_expired', e, `انتهى العقد في ${jd.contract_end} ولا يزال مدرجاً في كشف ${monthLabel(month)}؛ جدّد العقد أو أنهِ التعاقد`);
        else if (left != null && left >= 0 && left <= 60) add('c_expiring', e, `ينتهي العقد بعد ${left} يوم (${jd.contract_end})`);
      }
    } else if (!jd.job_grade || !jd.job_stage) add('d_no_gradestage', e, `الدرجة (${jd.job_grade || 'فارغة'}) والمرحلة (${jd.job_stage || 'فارغة'})`);
    else if (!/خاصة/.test(String(jd.job_grade)) && E.lookupSalaryScale(jd.job_grade, jd.job_stage) == null) add('d_not_in_scale', e, `الدرجة ${jd.job_grade} / المرحلة ${jd.job_stage} لا وجود لها في سلم الرواتب`);
    const og = (!ctr && jd.job_title) ? E.findOfficialGradeForTitle(String(jd.job_title).trim()) : null;
    if (og && jd.job_grade && String(og) !== String(jd.job_grade)) add('d_title_grade', e, `العنوان "${jd.job_title}" درجته المعتمدة ${og} بينما المسجّل ${jd.job_grade}`);
    if (!String(jd.education_level || '').trim()) add('d_no_edu', e, 'يؤثر على مخصصات الشهادة');
    const ib = String(jd.iban || '').replace(/\s+/g, '').toUpperCase();
    if (ib && !/^IQ\d{2}[A-Z]{4}\d{15}$/.test(ib)) add('d_bad_iban', e, `الآيبان "${jd.iban}" لا يطابق صيغة الآيبان العراقي (23 خانة تبدأ بـ IQ)`);
    if (nos[jd.employee_no] > 1) add('d_dup_no', e, `الرقم الوظيفي ${jd.employee_no} مكرر ${nos[jd.employee_no]} مرات`);
    if (!inMonth.has(jd.employee_no)) add('d_no_payroll', e, `لا يوجد سجل راتب له في ${monthLabel(month)}`);
  });
  D.socs.forEach(s => {
    const jd = D.jobs.find(j => j.employee_no === s.employee_no) || null, e = mk(jd, s);
    if (!jd) add('s_no_jd', e, 'لا يوجد سجل في البيانات الوظيفية');
    if (!s.gender || !s.marital_status) add('s_no_basic', e, `الجنس (${s.gender || 'فارغ'}) والحالة الاجتماعية (${s.marital_status || 'فارغة'})`);
    (s.children || []).forEach(c => {
      if (!c.birth_date) add('s_child_birth', e, `الولد "${c.name}" بلا تاريخ ميلاد (لا يمكن التحقق من أهليته للمخصصات)`);
      else if (!String(c.education_or_job || '').trim()) add('s_child_edu', e, `الولد "${c.name}" بلا بيان دراسة/عمل`);
    });
    if (!String(s.phone || '').trim()) add('s_no_phone', e, 'رقم الهاتف فارغ');
    if (MARRIED.includes(s.marital_status) && s.marital_status.startsWith('متزوج') && !String(s.spouse_occupation || '').trim()) add('s_married_spouse', e, 'لم تُدخل مهنة الزوج/الزوجة');
  });
  return out;
}
function runDuplicates(ctxs) {
  const out = [], byIban = {};
  ctxs.forEach(c => { const ib = c.jd && String(c.jd.iban || '').trim(); if (ib) (byIban[ib] = byIban[ib] || []).push(c); });
  Object.keys(byIban).forEach(ib => { if (byIban[ib].length > 1) byIban[ib].forEach(c => out.push({ emp: c, severity: 'error', title: 'رقم آيبان مكرر', detail: `الآيبان ${ib} مستخدم لـ ${byIban[ib].length} موظفين`, source: 'builtin' })); });
  return out;
}
// ---------------- محرك الشروط ----------------
const getVal = (key, c) => { const d = fieldDefs().find(x => x.key === key); return d ? d.get(c) : null; };
function evalCond(cond, c) {
  if (!cond) return true;
  const l = getVal(cond.lhs, c); if (l == null) return true;
  let r = null; const rhs = cond.rhs || {};
  if (rhs.type === 'number') r = Number(rhs.value);
  else if (rhs.type === 'field') r = getVal(rhs.field, c);
  else if (rhs.type === 'pct') { const base = getVal(rhs.field, c); r = base == null ? null : base * Number(rhs.pct) / 100; }
  if (r == null || isNaN(r)) return true;
  switch (cond.op) { case '>=': return l >= r - 0.5; case '<=': return l <= r + 0.5; case '>': return l > r; case '<': return l < r; case '==': return Math.abs(l - r) <= 0.5; case '!=': return Math.abs(l - r) > 0.5; }
  return true;
}
function condText(cond) {
  const lab = k => { const d = fieldDefs().find(x => x.key === k); return d ? d.label : k; };
  const ops = { '>=': 'لا يقل عن', '<=': 'لا يزيد عن', '>': 'أكبر من', '<': 'أقل من', '==': 'يساوي', '!=': 'لا يساوي' };
  const rhs = cond.rhs || {};
  const r = rhs.type === 'number' ? fmt(rhs.value) : rhs.type === 'field' ? lab(rhs.field) : `${rhs.pct}% من ${lab(rhs.field)}`;
  return `${lab(cond.lhs)} ${ops[cond.op] || cond.op} ${r}`;
}
// ---------------- المحلل المحلي للتعليمات العربية ----------------
function localParse(text) {
  const defs = fieldDefs(), labels = [];
  defs.forEach(d => { labels.push({ key: d.key, n: norm(d.label) }); (d.alias || []).forEach(a => labels.push({ key: d.key, n: norm(a) })); });
  labels.sort((a, b) => b.n.length - a.n.length);
  const OPS = [['لا يقل عن', '>='], ['لا يقل عنها', '>='], ['لا يقل', '>='], ['لا يقل عن', '>='], ['لا ينقص عن', '>='], ['لا ينقص', '>='], ['لا يقل عن', '>='],
    ['لا يزيد عن', '<='], ['لا يزيد على', '<='], ['لا يتجاوز', '<='], ['لا يزيد', '<='], ['لا يفوق', '<='], ['حد اقصى', '<='],
    ['لا يساوي', '!='], ['يختلف عن', '!='], ['اكبر من', '>'], ['يزيد عن', '>'], ['يفوق', '>'], ['اقل من', '<'], ['يقل عن', '<'], ['اصغر من', '<'], ['يساوي', '=='], ['مساو', '==']]
    .map(([p, o]) => [norm(p), o]);
  OPS.slice().forEach(([p, o]) => { const f = p.replace(/(^|\s)ي(قل|زيد|تجاوز|ساوي|ختلف|نقص|فوق)/, '$1ت$2'); if (f !== p) OPS.push([f, o]); });
  function findLabels(s) { const found = []; let rest = s; labels.forEach(l => { const i = rest.indexOf(l.n); if (i >= 0) { found.push({ key: l.key, i }); rest = rest.replace(l.n, ' '.repeat(l.n.length)); } }); return found.sort((a, b) => a.i - b.i); }
  function rewrite(s) {
    s = s.replace(/الحد\s+الاعلى\s+(?:ل|لل)?\s*(.+?)\s*(?:هو|يساوي|=|:)?\s*(\d[\d,.]*)/, '$1 لا يزيد عن $2');
    s = s.replace(/الحد\s+الادنى\s+(?:ل|لل)?\s*(.+?)\s*(?:هو|يساوي|=|:)?\s*(\d[\d,.]*)/, '$1 لا يقل عن $2');
    s = s.replace(/(?:يجب|ينبغي|يلزم)\s+ان\s+(?=لا|يكون|تكون)/g, '').replace(/\bيكون\b|\bتكون\b/g, ' ');
    s = s.replace(/(لا\s+(?:ي|ت)(?:قل|نقص|زيد|تجاوز|فوق))\s+(.+?)\s+(?:عن|على)\s*(\d[\d,.]*)/, '$2 $1 عن $3');
    return s;
  }
  function parseClause(raw) {
    const s = rewrite(norm(raw)); const fl = findLabels(s); if (!fl.length) return null;
    let best = null; OPS.forEach(([p, o]) => { const i = s.indexOf(p); if (i >= 0 && (!best || i < best.i || (i === best.i && p.length > best.p.length))) best = { p, o, i }; });
    if (!best) return null;
    const op = best.o, opIdx = best.i, pct = s.match(/(\d+(?:\.\d+)?)\s*%\s*من/);
    const lhsCand = fl.filter(f => f.i < opIdx); const lhs = (lhsCand[0] || fl[0]).key;
    if (pct) { const others = fl.filter(f => f.key !== lhs); if (others.length) return { lhs, op, rhs: { type: 'pct', pct: Number(pct[1]), field: others[others.length - 1].key } }; }
    const num = s.slice(opIdx).match(/(\d[\d,]*(?:\.\d+)?)/);
    if (num) return { lhs, op, rhs: { type: 'number', value: Number(num[1].replace(/,/g, '')) } };
    const others = fl.filter(f => f.i > opIdx && f.key !== lhs);
    if (others.length) return { lhs, op, rhs: { type: 'field', field: others[0].key } };
    return null;
  }
  function extractScope(s) {
    const when = []; let rest = s;
    rest = rest.replace(/(?:ل|لل)?(?:ال)?درجه\s+(\d+)\b/g, (m, n) => { when.push({ lhs: 'job_grade', op: '==', rhs: { type: 'number', value: Number(n) } }); return ' '; });
    rest = rest.replace(/(?:ل|لل)?(?:ال)?مرحله\s+(\d+)\b/g, (m, n) => { when.push({ lhs: 'job_stage', op: '==', rhs: { type: 'number', value: Number(n) } }); return ' '; });
    return { when, rest };
  }
  const rules = [], report = [];
  String(text || '').split(/[\n.؛;]+/).map(x => x.trim()).filter(x => x.length > 3).forEach((sent, idx) => {
    const nn = norm(sent);
    let severity = 'warn';
    if (/ممنوع|يمنع|يحظر|لا يجوز|الزامي|يجب/.test(nn)) severity = /ممنوع|يمنع|يحظر|لا يجوز/.test(nn) ? 'error' : 'warn';
    if (/يفضل|ينبغي|يستحسن|توصيه/.test(nn)) severity = 'info';
    let when = [], check = null;
    const m = nn.match(/^(?:اذا|اذ|عندما|في حال|في حاله)\s+(.*?)\s+(?:ف|فان|عندها|عندئذ|فيجب ان|يجب ان)\s*(.*)$/);
    if (m) { const sc = extractScope(m[1]); const wc = parseClause(sc.rest); when = sc.when.concat(wc ? [wc] : []); const sc2 = extractScope(m[2]); when = when.concat(sc2.when); check = parseClause(sc2.rest); }
    else { const sc = extractScope(nn); when = sc.when; check = parseClause(sc.rest); }
    if (check) {
      rules.push({ id: 'r' + Date.now() + '_' + idx, title: sent.slice(0, 90), severity, enabled: true, source: 'local', text: sent, when, check });
      report.push({ text: sent, ok: true, summary: (when.length ? 'إذا ' + when.map(condText).join(' و') + ' ← ' : '') + condText(check) });
    } else report.push({ text: sent, ok: false, summary: 'لم أفهم هذه الجملة: اذكر اسم الحقل (مثل صافي الراتب، مخصصات الشهادة) ثم المعامل (لا يقل عن / لا يزيد عن / يساوي) ثم الرقم أو نسبة من حقل آخر.' });
  });
  return { rules, report };
}
const ADVICE = {
  'صافي الراتب صفر أو سالب': 'راجع الاستقطاعات والسلف لهذا الموظف؛ غالباً تجاوزت الاستقطاعات المستحقات.',
  'الراتب الاسمي لا يطابق سلم الرواتب': 'قارن الراتب الاسمي بسلم الرواتب وصحّح الدرجة/المرحلة أو الراتب، أو اعتمد التغيير في سجل تغييرات الرواتب.',
  'موظف بلا بيانات وظيفية': 'أضف سجلاً للموظف في تبويب البيانات الوظيفية.',
  'موظف بلا بيانات اجتماعية': 'أضف سجلاً في البيانات الاجتماعية لتُحتسب مخصصات الزوجية والأولاد والضريبة بدقة.',
  'لا يوجد رقم آيبان': 'أدخل رقم الآيبان في البيانات الوظيفية قبل إعداد قائمة التحويل المصرفي.',
  'الاستقطاعات تتجاوز النسبة المسموحة': 'قلّل قسط السلفة أو الدين، أو مدّد مدة السداد ليقع ضمن النسبة المسموحة.',
  'تغيّر كبير في الصافي عن الشهر السابق': 'تأكد من مبرر التغيير (ترفيع، إجازة، غياب، سلفة) وسجّله في سجل التغييرات.',
  'مخصصات أولاد دون أولاد مسجّلين': 'سجّل الأولاد في البيانات الاجتماعية أو صفّر مخصصات الأولاد.',
  'بيانات وظيفية: صيغة الآيبان غير صحيحة': 'الآيبان العراقي 23 خانة: يبدأ بـ IQ ثم رقمان ثم 4 حروف (رمز المصرف) ثم 15 رقماً. افتح البيانات الوظيفية للموظف وصحّح الرقم من بطاقة المصرف.',
  'بيانات وظيفية: لا يوجد عنوان وظيفي': 'أدخل العنوان الوظيفي في البيانات الوظيفية (تعتمد عليه مخصصات الخطورة والهندسية والمهنية).',
  'بيانات وظيفية: الدرجة أو المرحلة ناقصة': 'أكمل الدرجة والمرحلة ليُحتسب الراتب الاسمي من السلم.',
  'بيانات وظيفية: الدرجة لا تطابق العنوان الوظيفي': 'قارن الدرجة بالدرجة المعتمدة للعنوان وصحّح الأنسب.',
  'بيانات وظيفية: التحصيل الدراسي غير مدخل': 'أدخل التحصيل الدراسي ليُحتسب مخصص الشهادة.',
  'بيانات وظيفية: رقم وظيفي مكرر': 'الرقم الوظيفي يجب أن يكون فريداً؛ صحّح أحد السجلين.',
  'بيانات اجتماعية بلا بيانات وظيفية': 'أضف الموظف في البيانات الوظيفية أو احذف السجل الاجتماعي الزائد.',
  'بيانات اجتماعية: الجنس أو الحالة الاجتماعية ناقصة': 'أكملها لاحتساب الزوجية وإجازة الأمومة بدقة.',
  'بيانات اجتماعية: ولد بلا تاريخ ميلاد': 'أدخل تاريخ الميلاد للتحقق من أهلية مخصصات الولد.',
  'بيانات اجتماعية: ولد بلا بيان دراسة/عمل': 'حدّد حالة الولد (طالب/كاسب) لتحديد أهليته.',
  'بيانات اجتماعية: رقم الهاتف غير مدخل': 'ملاحظة معلوماتية فقط؛ أدخل الهاتف للتواصل.',
  'بيانات اجتماعية: متزوج بلا بيانات زوج/زوجة': 'أدخل مهنة الزوج/الزوجة إن كانت مؤثرة على الاستحقاق.',
  'عقد: نوع العقد غير محدد': 'حدّد نوع العقد في البيانات الوظيفية؛ تُضاف الأنواع من الإعدادات ← أنواع العقود.',
  'عقد: الراتب المتعاقد عليه غير مدخل': 'أدخل الراتب كما ورد في العقد، أو عرّف رواتب نوع العقد حسب التحصيل الدراسي في الإعدادات.',
  'عقد منتهي ولا يزال في كشف الرواتب': 'جدّد العقد (عدّل تاريخ النهاية) أو أنهِ التعاقد ليُنقل إلى أرشيف المنتهية عقودهم.',
  'عقد يقترب من الانتهاء': 'حضّر قرار التجديد أو إنهاء التعاقد قبل انتهاء المدة.',
  'غياب مسجّل واستقطاع': 'تأكد من توثيق الغياب (أمر إداري/كتاب) وأن الاستقطاع مطابق لقيمة اليوم = المخصصات ÷ 30.',
  'غياب دون استقطاع': 'الاستقطاع لم يُطبَّق: أعد فتح سجل الراتب واضغط إعادة الاحتساب.',
  'إجازة مسجّلة وأثرها': 'راجع نوع الإجازة وأثرها على الراتب الاسمي والزوجية والأولاد حسب قواعد الإجازة.',
  'مخصصات الزوجية لا تطابق الحالة الاجتماعية': 'حدّث الحالة الاجتماعية أو أعد احتساب مخصصات الزوجية.',
  'مخصصات الأولاد لا تطابق الأولاد المستحقين': 'راجع بيانات الأولاد (العمر/الدراسة/العمل) ثم أعد الاحتساب.',
  'بيانات وظيفية: الدرجة/المرحلة غير موجودة في سلم الرواتب': 'أضف الدرجة/المرحلة إلى سلم الرواتب أو صحّح بيانات الموظف.',
  'موظف له بيانات وظيفية دون راتب في هذا الشهر': 'أنشئ له سجل راتب لهذا الشهر أو تأكد من إحالته/نقله.',
  'رقم آيبان مكرر': 'الآيبان نفسه لأكثر من موظف؛ صحّح أحدهما قبل التحويل لتفادي دفع الراتب لحساب خاطئ.',
  'موظف غائب عن كشف هذا الشهر': 'تحقق: هل أُحيل للتقاعد أو نُقل، أم نُسي إدراجه؟',
};
// ---------------- الحفظ والتشغيل ----------------
const KEY = 'payroll_audit_rules';
const load = () => { const v = lib().setting(KEY) || {}; return { rules: v.rules || [], instructions: v.instructions || '', disabledBuiltin: v.disabledBuiltin || [] }; };
const save = s => lib().put('settings', { key: KEY, value: { rules: s.rules, instructions: s.instructions, disabledBuiltin: s.disabledBuiltin } });
const canEdit = () => lib().can('payroll', 'edit');
const needEdit = () => { if (!canEdit()) lib().fail('لا تملك صلاحية لهذا الإجراء'); };
const canView = () => { if (!lib().can('payroll', 'view')) lib().fail('لا تملك صلاحية لهذا الإجراء'); };
const sev = r => ({ id: r.id, severity: r.severity, title: r.title });
function info() {
  canView(); E = lib().engine();
  const s = load(), { getAll, activeMonth } = lib();
  return { ...s, rules: s.rules.map(r => ({ ...r, cond: ((r.when || []).length ? 'إذا ' + r.when.map(condText).join(' و') + ' ← ' : '') + condText(r.check) })), canEdit: canEdit(),
    builtin: BUILTIN.map(sev).concat([{ id: 'dup_iban', severity: 'error', title: 'رقم آيبان مكرر' }], DATA_CHECKS.map(sev)),
    months: [...new Set(getAll('employees').map(e => e.payroll_month).filter(Boolean))].sort(), active: activeMonth() };
}
function run({ month }) {
  canView(); E = lib().engine();
  const { getAll, activeMonth } = lib(), S0 = load(); month = month || activeMonth();
  const D = { emps: getAll('employees'), jobs: getAll('employee_job_data'), socs: getAll('employee_social') };
  const recs = D.emps.filter(e => e.payroll_month === month), ctxs = recs.map(r => buildCtx(r, month, D)), out = [];
  ctxs.forEach(c => {
    BUILTIN.filter(b => !S0.disabledBuiltin.includes(b.id)).forEach(b => { let msg = null; try { msg = b.run(c); } catch (_) {} if (msg) out.push({ emp: c, severity: b.severity, title: b.title, detail: msg, source: 'builtin' }); });
    S0.rules.filter(r => r.enabled).forEach(r => {
      if ((r.when || []).every(w => evalCond(w, c)) && !evalCond(r.check, c)) out.push({ emp: c, severity: r.severity, title: r.title, detail: `المخالفة: ${condText(r.check)} — القيمة الفعلية ${fmt(getVal(r.check.lhs, c))}`, source: r.source || 'manual' });
    });
  });
  if (!S0.disabledBuiltin.includes('dup_iban')) out.push(...runDuplicates(ctxs));
  out.push(...runData(month, recs, D, S0.disabledBuiltin));
  if (E.guard && E.guard.scale && E.guard.scale.status === 'tampered') out.unshift({ emp: { rec: { employee_no: '—', full_name: 'سلم الرواتب' }, jd: null }, severity: 'error', title: 'تلاعب محتمل بسلم الرواتب', detail: 'تغيّر السلم خارج البرنامج ولا يطابق الختم المعتمد — راجع تبويب سلم الرواتب', source: 'builtin' });
  const pm = E.addMonthsKey(month, -1), now = new Set(recs.map(r => r.employee_no));
  D.emps.filter(e => e.payroll_month === pm && !now.has(e.employee_no)).forEach(e => out.push({ emp: { rec: e, jd: null }, severity: 'info', title: 'موظف غائب عن كشف هذا الشهر', detail: 'كان مدرجاً في الشهر السابق ولا يظهر في هذا الشهر', source: 'builtin' }));
  const rank = { error: 0, warn: 1, info: 2 };
  out.sort((a, b) => rank[a.severity] - rank[b.severity]);
  const items = out.map(i => ({ no: i.emp.rec.employee_no, name: i.emp.rec.full_name || '', hasSal: i.emp.rec.id !== undefined && i.emp.rec.payroll_month === month, severity: i.severity, title: i.title, detail: i.detail, source: i.source }));
  return { month, checked: recs.length, items };
}
// الملخص: تجميع الملاحظات حسب النوع مع التوصية
function summary({ month }) {
  const res = run({ month }), groups = {}, rank = { error: 0, warn: 1, info: 2 };
  res.items.forEach(i => { (groups[i.title] = groups[i.title] || { sev: i.severity, n: 0, emps: [] }).n++; groups[i.title].emps.push(i.name || i.no); });
  return { month: res.month, checked: res.checked, total: res.items.length, groups: Object.keys(groups).sort((a, b) => rank[groups[a].sev] - rank[groups[b].sev]).map(title => {
    const g = groups[title];
    return { title, severity: g.sev, n: g.n, emps: g.emps.slice(0, 5).join('، ') + (g.emps.length > 5 ? ' ...' : ''), advice: ADVICE[title] || (g.sev === 'info' ? 'ملاحظة للعلم؛ لا تؤثر على الراتب مباشرة.' : 'راجع بيانات هذا الموظف في التبويب المعني وصحّحها، أو عدّل الشرط من قائمة الشروط إن كان غير مناسب.') };
  }) };
}
function toggle({ kind, id, on }) {
  needEdit(); const s = load();
  if (kind === 'b') { s.disabledBuiltin = s.disabledBuiltin.filter(x => x !== id); if (!on) s.disabledBuiltin.push(id); }
  else { const r = s.rules.find(x => x.id === id); if (r) r.enabled = !!on; }
  save(s); return true;
}
function del({ id }) { needEdit(); const s = load(); s.rules = s.rules.filter(x => x.id !== id); save(s); return true; }
// تحليل التعليمات: تستبدل شروط التحليل السابق وتُبقي ما أُدخل يدوياً، ويُحفظ تفعيل كل شرط سابق
function learn({ text }) {
  needEdit(); E = lib().engine(); const s = load();
  s.instructions = String(text || '');
  const parsed = localParse(s.instructions), oldEnabled = {};
  s.rules.filter(r => r.source === 'local').forEach(r => { oldEnabled[r.text] = r.enabled; });
  parsed.rules.forEach(r => { if (r.text in oldEnabled) r.enabled = oldEnabled[r.text]; });
  s.rules = s.rules.filter(r => r.source !== 'local').concat(parsed.rules);
  save(s);
  return { n: parsed.rules.length, report: parsed.report };
}

module.exports = { info, run, summary, toggle, del, learn, _t: { localParse: t => { E = lib().engine(); return localParse(t); } } };
