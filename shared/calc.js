// محرك الاحتساب لبرنامج رواتبي — دوال منقولة حرفياً من البرنامج القديم (payroll.js / contract.js / daily.js / scale_guard.js / taxtables.js / db.js / utils.js)
// لا تعدّل أجسام الدوال هنا: أي فرق عنها يغيّر أرقام الرواتب. البيانات تدخل من set() فقط.
(function (root) {
function RwbCalc() {
let currentProgram = 'perm';
function isContractMode(){ return currentProgram === 'contract'; }
function isDailyMode(){ return currentProgram === 'daily'; }
const __fmtNF = new Intl.NumberFormat('en-US', {minimumFractionDigits:0, maximumFractionDigits:2});
function fmt(n){
  return typeof n === 'number' || !n ? __fmtNF.format(n||0) : n.toLocaleString('en-US', {minimumFractionDigits:0, maximumFractionDigits:2});
}
function fmtDate(iso){
  if(!iso) return '';
  const s = String(iso).slice(0,10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m) return s;
  return `${m[3]}/${m[2]}/${m[1]}`;
}
let currentUser = null;
const __T = {dd_tax: 'ضريبة الدخل', dd_retirement10: 'توقيفات تقاعدية 10%', dd_retirement15: 'حصة الوحدة 15%',
  promo_housed_edu: 'مُسكَّن في الدرجة {grade} بحسب الشهادة — لا يُرفَّع منها، ويأخذ علاواتها فقط',
  promo_housed_title: 'مُسكَّن في الدرجة {grade} لانتهاء تدرج عنوانه الوظيفي — لا يُرفَّع منها، ويأخذ علاواتها فقط',
  salary_change_reason_new_employee: 'اضافة موظف جديد', salary_change_reason_promotion: 'ترفيع وظيفي', salary_change_reason_raise: 'علاوة سنوية',
  order_no_short: 'أمر رقم', order_date_short: 'بتاريخ', arrears_reason_part: 'صرف فروقات من {from} ({n}) بمبلغ {amount}',
  bulk_skip_nogrades: 'لا توجد درجة/مرحلة محددة بعد', promo_not_due: 'غير مستحق حالياً',
  promo_special_grade: 'الدرجات الخاصة لا تخضع للأتمتة — عدّلها يدوياً من تعديل البيانات الوظيفية',
  promo_grade1_hint: 'الدرجة 1 لا تُرفَّع وظيفياً — علاوة سنوية فقط (حتى المرحلة 5)'};
function t(k) { return __T[k] || k; }

// ---- payroll.js ----
let employeesCache = [];
let activePayrollMonth = new Date().toISOString().slice(0,7);
let jobTitlesCache = [];
let employeeSocialCache = [];
let employeeJobDataCache = [];
const TAX_PRINCIPLES = [
  {key:'table1', label:'الموظف المتزوج وزوجته ربة بيت او الموظفة المتزوجة وزوجها عاطل عن العمل'},
  {key:'table2', label:'الموظفة المطلقة او الارملة'},
  {key:'table3', label:'الموظف المفرق عن زوجته او المتوفاة زوجته او الموظف المتزوج ودخله مفصول عن دخل زوجته'},
  {key:'table4', label:'الموظفة المتزوجة وزوجها عاجز عن العمل'},
  {key:'table5', label:'الموظف الاعزب او الموظفة الباكر او الموظف المطلق وليس لديه حضانة الاولاد او الموظفة المفصول دخلها عن دخل زوجها'},
];
let officialJobTitlesCache = null;
let salaryScaleCache = null;
let taxTablesCache = null;
function findOfficialGradeForTitle(title){
  if(isContractMode()) return null;
  const customMatch = (jobTitlesCache||[]).find(j => j.name === title);
  if(customMatch && customMatch.grade) return customMatch.grade;
  if(!officialJobTitlesCache) return null;
  const found = officialJobTitlesCache.find(j => j.title === title);
  return found ? found.grade : null;
}
function lookupSalaryScale(grade, stage){
  if(isContractMode()) return null; // العقود: لا سلم رواتب
  if(!salaryScaleCache || !grade || !stage) return null;
  const row = salaryScaleCache[String(grade)];
  if(!row) return null; // الدرجات الخاصة (أ/ب) لا يوجد لها سلم آلي
  const idx = Number(stage) - 1;
  if(idx < 0 || idx >= row.length) return null;
  return row[idx];
}
function taxTableFor(tableKey){
  if(!taxTablesCache) return null;
  return taxTablesCache[tableKey === 'table5' ? 'table1' : tableKey] || null;
}
function taxRowIndex(table, salary){
  if(!table || !table.brackets || !table.brackets.length || salary < table.min) return -1;
  return Math.min(Math.floor((salary - table.min) / table.step), table.brackets.length - 1);
}
function taxColumnIndex(tableKey, numChildren){
  const k = Math.max(0, Math.min(Number(numChildren) || 0, 8));
  if(tableKey === 'table5') return 0;
  return tableKey === 'table1' ? 1 + k : k;
}
function lookupTaxAmount(tableKey, salary, numChildren){
  const table = taxTableFor(tableKey);
  const idx = taxRowIndex(table, salary);
  if(idx < 0) return 0; // أقل من أول شريحة في الجدول
  return table.brackets[idx][taxColumnIndex(tableKey, numChildren)] || 0;
}
function computeIncomeTax(social, baseSalary){
  if(!social || !baseSalary) return 0;
  const tableKey = social.tax_principle || 'table5';
  const eligibleChildrenForTax = (social.children||[]).filter(c => isChildEligibleForAllowance(c)).length;
  return Math.round(lookupTaxAmount(tableKey, Math.round(baseSalary), eligibleChildrenForTax));
}
function calcAge(birthDateStr){
  if(!birthDateStr) return null;
  const birth = new Date(birthDateStr);
  if(isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if(m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}
const MARRIED_OR_WAS_MARRIED_STATUSES = ['متزوج','أرمل','مطلق','متزوجة','أرملة','مطلقة'];
const PAYROLL_CALC_DEFAULTS = {
  position_rates: [{name: 'مدير الدائرة', pct: 20}, {name: 'مسؤول شعبة', pct: 15}],   // نسبة مخصصات المنصب من الراتب الاسمي
  marriage_allowance_amount: 50000,
  child_allowance_per_child: 10000,
  child_allowance_max_count: 4,
  child_male_earner_age_limit: 18,
  child_male_student_age_limit: 24,
  location_allowance_remote: 60000,
  location_allowance_rural: 50000,
  location_allowance_subdistrict_center: 40000,
  location_allowance_district_center: 30000,
  location_allowance_governorate_district: 20000,
  education_allowance_rates: {
    'أمي':          {craft: 0.15, cert: 0},
    'محو أمية':      {craft: 0.15, cert: 0},
    'ابتدائية':      {craft: 0.15, cert: 0},
    'متوسطة':        {craft: 0.15, cert: 0},
    'إعدادية':       {craft: 0,    cert: 0.25},
    'دبلوم':         {craft: 0,    cert: 0.35},
    'بكالوريوس':      {craft: 0,    cert: 0.45},
    'دبلوم عالي':     {craft: 0,    cert: 0.65},
    'ماجستير':       {craft: 0,    cert: 0.75},
    'دكتوراه':       {craft: 0,    cert: 1.00},
  },
  social_care_rate: 0.0025,
  retirement_15_rate: 0.15,
  retirement_withholding_10_rate: 0.10,
  deduction_cap_enabled: false,
  deduction_cap_rate: 0.20,
  deduction_limit_pct: 20,
  end_service_months_per_year: 1,
  high_grade_override: ['8','9','10'],
  high_grade_professional_rate: 0.5,
  engineering_allowance_rate: 0.35,
  engineering_keywords: ['مهندس'],
  hazard_driver_amount: 87500,
  hazard_driver_keywords: ['سائق','سواق'],
  hazard_guard_amount: 43750,
  hazard_guard_keywords: ['حارس','حراس'],
  hazard_legal_rate: 0.30,
  hazard_legal_keywords: ['قانوني'],
  promo_title_ladder_enabled: true,
  promo_edu_floor: {'أمي':5,'محو أمية':5,'ابتدائية':5,'متوسطة':4,'إعدادية':3,'دبلوم':2,'بكالوريوس':1,'دبلوم عالي':1,'ماجستير':1,'دكتوراه':1},
  hazard_acct_enabled: false,
  hazard_acct_rate: 0.10,
  hazard_acct_keywords: ['محاسب','حاسب'],
  accr_3141_enabled: true,
  accr_2666_enabled: true,
  hazard_comp_enabled: false,
  hazard_comp_rate: 0.10,
  hazard_comp_keywords: ['حاسوب','كمبيوتر','حاسبة','مبرمج','مدخل بيانات','طابع'],
  professional_legal_rate: 0.30,
  professional_legal_keywords: ['قانوني'],
  professional_secondary_plus_rate: 0.30,
  professional_intermediate_rate: 0.25,
  professional_below_intermediate_rate: 0.20,
};
const SECONDARY_OR_ABOVE_LEVELS = ['إعدادية','دبلوم','بكالوريوس','دبلوم عالي','ماجستير','دكتوراه'];
const LOCATION_CLASSIFICATIONS = [
  {key:'remote', label:'المناطق النائية', settingsKey:'location_allowance_remote'},
  {key:'rural', label:'المناطق الريفية', settingsKey:'location_allowance_rural'},
  {key:'subdistrict_center', label:'مركز الناحية (عدا النواحي الواقعة في مراكز المحافظات والأقضية)', settingsKey:'location_allowance_subdistrict_center'},
  {key:'district_center', label:'مركز القضاء (عدا أقضية مراكز المحافظات)', settingsKey:'location_allowance_district_center'},
  {key:'governorate_district', label:'قضاء مركز المحافظة', settingsKey:'location_allowance_governorate_district'},
];
function positionOptions(){ return ((payrollCalcSettings && payrollCalcSettings.position_rates) || []).filter(x => x && x.name); }
function computePositionAllowance(position, baseSalary){
  if(!position) return 0;
  const r = positionOptions().find(x => x.name === position);
  return r ? Math.round((Number(baseSalary) || 0) * (Number(r.pct) || 0) / 100) : 0;
}
function applyPositionOnly(rec, jd){
  if(!jd || !jd.position_only) return rec;
  ENTITLEMENT_FIELDS.forEach(f => { if(f.key !== 'position_allowance') rec[f.key] = 0; });
  DEDUCTION_FIELDS.forEach(f => { rec[f.key] = 0; });
  return rec;
}
function computeLocationAllowance(classificationKey){
  const item = LOCATION_CLASSIFICATIONS.find(c => c.key === classificationKey);
  return item ? (payrollCalcSettings[item.settingsKey] || 0) : 0;
}
let payrollCalcSettings = JSON.parse(JSON.stringify(PAYROLL_CALC_DEFAULTS));
function computeCertAllowance(educationLevel, baseSalary){
  const rate = payrollCalcSettings.education_allowance_rates[educationLevel];
  return rate ? Math.round((rate.cert * (Number(baseSalary)||0))) : 0;
}
function computeCraftAllowance(educationLevel, baseSalary){
  const rate = payrollCalcSettings.education_allowance_rates[educationLevel];
  return rate ? Math.round((rate.craft * (Number(baseSalary)||0))) : 0;
}
function computeSocialCareDeduction(baseSalary){
  return Math.round((Number(baseSalary)||0) * payrollCalcSettings.social_care_rate);
}
function computeRetirement15(baseSalary){
  return Math.round((Number(baseSalary)||0) * payrollCalcSettings.retirement_15_rate);
}
function computeRetirementWithholding10(baseSalary){
  return Math.round((Number(baseSalary)||0) * payrollCalcSettings.retirement_withholding_10_rate);
}
function computeEngineeringAllowance(jobTitle, baseSalary){
  const title = jobTitle || '';
  if(payrollCalcSettings.engineering_keywords.some(kw => title.includes(kw))){
    return Math.round((Number(baseSalary)||0) * payrollCalcSettings.engineering_allowance_rate);
  }
  return 0;
}
function computeHazardAllowance(jobTitle, jobGrade, baseSalary, empName){
  if(payrollCalcSettings.high_grade_override.includes(String(jobGrade))) return 0;
  const title = jobTitle || '';
  if(payrollCalcSettings.hazard_driver_keywords.some(kw => title.includes(kw))) return payrollCalcSettings.hazard_driver_amount;
  if(payrollCalcSettings.hazard_guard_keywords.some(kw => title.includes(kw))) return payrollCalcSettings.hazard_guard_amount;
  if(payrollCalcSettings.hazard_legal_keywords.some(kw => title.includes(kw))) return Math.round((Number(baseSalary)||0) * payrollCalcSettings.hazard_legal_rate);
  // مخصصات خطورة المحاسبين: (الراتب الاسمي × النسبة) إن فعّلها المستخدم
  if(payrollCalcSettings.hazard_acct_enabled && (payrollCalcSettings.hazard_acct_keywords || []).some(kw => kw && title.includes(kw))) return Math.round((Number(baseSalary)||0) * (Number(payrollCalcSettings.hazard_acct_rate) || 0));
  // مخصصات خطورة مستخدمي الكمبيوتر (مخصصات الحاسبة): الراتب الاسمي × النسبة، لمن يحوي عنوانه الوظيفي أو اسمه إحدى الكلمات
  if(payrollCalcSettings.hazard_comp_enabled){
    const hay = title + ' ' + (empName || '');
    if((payrollCalcSettings.hazard_comp_keywords || []).some(kw => kw && hay.includes(kw))) return Math.round((Number(baseSalary)||0) * (Number(payrollCalcSettings.hazard_comp_rate) || 0));
  }
  return 0;
}
function computeProfessionalAllowance(jobTitle, educationLevel, jobGrade, baseSalary){
  const salary = Number(baseSalary) || 0;
  const s = payrollCalcSettings;
  if(s.high_grade_override.includes(String(jobGrade))){
    return Math.round(salary * s.high_grade_professional_rate);
  }
  const title = jobTitle || '';
  if(s.professional_legal_keywords.some(kw => title.includes(kw))){
    return Math.round(salary * s.professional_legal_rate);
  }
  if(SECONDARY_OR_ABOVE_LEVELS.includes(educationLevel)){
    return Math.round(salary * s.professional_secondary_plus_rate);
  }
  if(educationLevel === 'متوسطة'){
    return Math.round(salary * s.professional_intermediate_rate);
  }
  return Math.round(salary * s.professional_below_intermediate_rate); // أمي / محو أمية / ابتدائية أو غير محدد
}
function computeMarriageAllowance(social){
  if(!social) return 0;
  // الزوج/الزوجة يتقاضى مخصصات الزوجية من دائرته: لا تُصرف مرتين، فلا يستحقها هذا الموظف
  if(social.spouse_takes_marriage_allowance) return 0;
  return MARRIED_OR_WAS_MARRIED_STATUSES.includes(social.marital_status) ? payrollCalcSettings.marriage_allowance_amount : 0;
}
function isChildEligibleForAllowance(child, month){
  // تاريخ إضافة الطفل: لا تُطبَّق مخصصاته/تخفيضه الضريبي على الأشهر السابقة لشهر الإضافة
  const _m = month || activePayrollMonth;
  if(child.added_date && _m && String(_m) < String(child.added_date).slice(0,7)) return false;
  const age = calcAge(child.birth_date);
  if(child.gender === 'أنثى'){
    return child.education_or_job !== 'كاسبة';
  }
  // ذكر (أو غير محدد يُعامل كذكر احتياطاً)
  if(age === null) return true; // بيانات عمر ناقصة - نفترض الأهلية حتى تُستكمل البيانات
  if(child.education_or_job === 'كاسب' && age > payrollCalcSettings.child_male_earner_age_limit) return false;
  if(child.education_or_job === 'طالب'){
    if(age > payrollCalcSettings.child_male_student_age_limit) return false;
    if(age >= 18 && !child.study_continuation) return false; // بلغ 18 دون تأييد استمرار الدراسة - يُقطع ويُستبدل
  }
  return true;
}
function computeChildrenAllowance(social){
  if(!social || !social.children) return 0;
  const eligibleCount = social.children.filter(c => isChildEligibleForAllowance(c)).length;
  return Math.min(eligibleCount, payrollCalcSettings.child_allowance_max_count) * payrollCalcSettings.child_allowance_per_child;
}
function addYearsToDate(dateStr, years){
  const d = new Date(dateStr);
  if(isNaN(d.getTime())) return null;
  const res = new Date(d);
  res.setFullYear(d.getFullYear() + years);
  return res;
}
function childrenContinuationWatch(){
  const upcoming = [];
  const missing = [];
  const today = new Date();
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  employeeSocialCache.forEach(s => {
    (s.children||[]).forEach(c => {
      if(c.gender !== 'ذكر') return;
      const age = calcAge(c.birth_date);
      if(age === null) return;
      const eighteenth = addYearsToDate(c.birth_date, 18);
      if(!eighteenth) return;
      const daysTo18 = Math.round((eighteenth - midnight) / 86400000);
      if(age >= 18 && c.education_or_job === 'طالب' && !c.study_continuation){
        missing.push({employeeName: s.full_name, employeeNo: s.employee_no, childName: c.name, age, birthDate: c.birth_date, daysTo18});
        return;
      }
      if(daysTo18 >= 0 && daysTo18 <= 45){
        upcoming.push({employeeName: s.full_name, employeeNo: s.employee_no, childName: c.name, age, birthDate: c.birth_date, daysTo18});
      }
    });
  });
  return {upcoming, missing};
}
const EDUCATION_LEVELS = ['أمي','محو أمية','ابتدائية','متوسطة','إعدادية','دبلوم','بكالوريوس','دبلوم عالي','ماجستير','دكتوراه'];
const ENTITLEMENT_FIELDS = [
  {key:'base_salary', label:'الراتب الاسمي'},
  {key:'cert_allowance', label:'مخصصات الشهادة'},
  {key:'craft_allowance', label:'مخصصات حرفة'},
  {key:'position_allowance', label:'مخصصات المنصب'},
  {key:'hazard_allowance', label:'مخصصات خطورة'},
  {key:'professional_allowance', label:'مخصصات مهنية'},
  {key:'engineering_allowance', label:'مخصصات هندسية'},
  {key:'location_allowance', label:'مخصصات موقع جغرافي'},
  {key:'marriage_allowance', label:'مخصصات الزوجية'},
  {key:'children_allowance', label:'مخصصات الأولاد'},
  {key:'university_allowance', label:'مخصصات جامعية (بحثية)'},
  {key:'retirement_15_entitlement', label:'المساهمة التقاعدية 15%'},
];
const DEDUCTION_FIELDS = [
  {key:'income_tax', label:'ضريبة الدخل'},
  {key:'social_care', label:'رعاية اجتماعية'},
  {key:'retirement_withholding_10', label:'التوقيفات التقاعدية 10%'},
  {key:'retirement_15_deduction', label:'المساهمة التقاعدية 15%'},
  {key:'advance_deduction', label:'استقطاع سلفة'},
  {key:'other_deduction', label:'استقطاع أخرى'},
];
let advancesCache = [];
let accruedPayrollMonths = new Set();
function addMonthsKey(ym, n){
  const y = Number(String(ym).slice(0,4)), m = Number(String(ym).slice(5,7));
  const d = (y*12 + (m-1)) + n;
  return `${Math.floor(d/12)}-${String(d%12+1).padStart(2,'0')}`;
}
function monthsElapsed(fromMonth, toMonth){
  const [fy,fm] = String(fromMonth||'').split('-').map(Number);
  const [ty,tm] = String(toMonth||'').split('-').map(Number);
  if(!fy || !fm || !ty || !tm) return 0;
  return (ty - fy) * 12 + (tm - fm);
}
function advanceDueForMonth(adv, month){
  const amount = Number(adv.amount) || 0;
  const installments = Math.max(1, Number(adv.installments) || 1);
  const per = amount / installments;
  const elapsed = Math.max(0, monthsElapsed(adv.start_month, month) + 1);
  const dueTotal = Math.min(amount, Math.round(per * elapsed));
  const prevTotal = Math.min(amount, Math.round(per * (elapsed - 1)));
  // المسدَّد فعلياً = الأقساط التي أُعدّ لشهرها قيد استحقاق رواتب فقط
  let accruedCount = 0;
  for(let i = 0; i < Math.min(elapsed, installments); i++){
    if(accruedPayrollMonths.has(addMonthsKey(adv.start_month, i))) accruedCount++;
  }
  const paid = accruedCount >= installments ? amount : Math.min(amount, Math.round(per * accruedCount));
  return {
    deduction: Math.max(0, dueTotal - prevTotal), // المقرَّر استقطاعه من راتب هذا الشهر
    scheduled: dueTotal,
    paid,
    remaining: Math.max(0, amount - paid),
    done: paid >= amount - 0.5,
  };
}
function computeAdvanceDeduction(employeeNo, month){
  let total = 0;
  advancesCache.forEach(adv => {
    if(adv.cancelled) return;
    if(adv.employee_no !== employeeNo) return;
    if((adv.start_month||'').localeCompare(month) > 0) return;
    total += advanceDueForMonth(adv, month).deduction;
  });
  return Math.round(total);
}
function maxInstallmentsForStart(startMonth){
  const m = parseInt(String(startMonth||'').slice(5,7), 10);
  if(!m) return 12;
  return Math.max(1, 12 - m + 1);
}
const ABSENCE_AFFECTED_FIELDS = ENTITLEMENT_FIELDS.map(f => f.key);
const LEAVE_BASKET_FIELDS = ['base_salary', 'cert_allowance', 'marriage_allowance', 'children_allowance'];
const LONG_LEAVE_MIN_DAYS = 30;
const LONG_LEAVE_MAX_DAYS = 365;
const MATERNITY_HALF_PAY_THRESHOLD_DAYS = 180;
const RETIREMENT_ZERO_THRESHOLD_DAYS = 1825;
function payDaysFactor(emp){
  const d = Number(emp && emp.pay_days) || 0;
  return (d > 0 && d < 30) ? d / 30 : 1;
}
function payDaysFromRetirement(dateStr, afternoon, month){
  const d = new Date(dateStr);
  if(isNaN(d.getTime())) return null;
  if(month && dateStr.slice(0,7) !== month) return null;
  // الشهر المالي 30 يوماً دائماً (حتى شباط و31): آخر يوم في الشهر يُعدّ اليوم 30
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const day = d.getDate() >= last ? 30 : d.getDate();
  return Math.max(0, Math.min(30, day - (afternoon ? 0 : 1)));
}
function getEffectiveEntitlementValues(emp){
  const values = {};
  ENTITLEMENT_FIELDS.forEach(f => { values[f.key] = Number(emp[f.key]) || 0; });

  const leaveDays = Number(emp.leave_days) || 0;
  const leaveType = emp.leave_type || 'regular';
  const retirementKey = 'retirement_15_entitlement';
  const preservedRetirement = values[retirementKey]; // نحتفظ بالقيمة الأصلية لنعيدها إن لم تنطبق شروط تصفيرها الخاصة

  if(leaveType === 'maternity' && leaveDays > 0){
    const factor = leaveDays > MATERNITY_HALF_PAY_THRESHOLD_DAYS ? 0.5 : 1;
    ENTITLEMENT_FIELDS.forEach(f => {
      values[f.key] = LEAVE_BASKET_FIELDS.includes(f.key) ? Math.round(values[f.key] * factor) : 0;
    });
  } else if(leaveType === 'year5'){
    // إجازة 5 سنوات (إلزامي بمجرد اختيار نوعها): يبقى الراتب الاسمي فقط حسب الدرجة والمرحلة وتُصفَّر جميع المخصصات (الشهادة والزوجية والأولاد وغيرها)
    ENTITLEMENT_FIELDS.forEach(f => { if(f.key !== 'base_salary') values[f.key] = 0; });
  } else if(leaveDays > 0 && (leaveType === 'year1' || (leaveDays >= LONG_LEAVE_MIN_DAYS && leaveDays <= LONG_LEAVE_MAX_DAYS))){
    ENTITLEMENT_FIELDS.forEach(f => {
      if(!LEAVE_BASKET_FIELDS.includes(f.key)) values[f.key] = 0;
    });
  }
  // المساهمة التقاعدية 15% لا تُصفَّر لمجرد الإجازة (بغض النظر عن نوعها أو مدتها) إلا إذا بلغت 5 سنوات فأكثر
  values[retirementKey] = (leaveType === 'year5') || leaveDays >= RETIREMENT_ZERO_THRESHOLD_DAYS ? 0 : preservedRetirement;

  const absenceDays = (isContractMode() && !emp.absence_deduct) ? 0 : (Number(emp.absence_days) || 0); // العقود: استقطاع الغياب اختياري
  if(absenceDays > 0){
    ABSENCE_AFFECTED_FIELDS.forEach(key => {
      const current = values[key] || 0;
      const daily = current / 30;
      values[key] = Math.round(current - daily * absenceDays);
    });
  }
  // أيام صرف الراتب (مثلاً الموظف المُحال على التقاعد في منتصف الشهر): تُحتسب الاستحقاقات بنسبة الأيام إلى 30
  const _pf = payDaysFactor(emp);
  if(_pf < 1) Object.keys(values).forEach(k => { values[k] = Math.round(values[k] * _pf); });
  if(isContractMode()) ctHiddenOf(contractTypeOf(emp)).forEach(k => { if(k in values) values[k] = 0; });

  return values;
}
function payrollUpdateFor(emp, oldJobData, oldSocial, newJobData, newSocial, oldBaseOverride, newBaseOverride){
  let oldBaseSalary = (oldJobData && !isContractMode()) ? (nominalFromJobData(oldJobData) || 0) : (isContractMode() && oldJobData ? (nominalFromJobData(oldJobData) || Number(emp.base_salary) || 0) : (Number(emp.base_salary)||0));
  if(oldBaseOverride !== undefined && oldBaseOverride !== null) oldBaseSalary = oldBaseOverride;
  const arrIn = Number(emp.arrears_in_base) || 0;   // فروقات مضافة للاسمي هذا الشهر: لا تُعدّ تعديلاً يدوياً
  const newBaseSalary = (newBaseOverride !== undefined && newBaseOverride !== null) ? newBaseOverride : nominalFromJobData(newJobData);   // الاسمي الفعلي (يشمل الفروقات المضافة) تُحتسب عليه المخصصات والاستقطاعات
  const effectiveBaseSalary = newBaseSalary !== null ? newBaseSalary : (Number(emp.base_salary)||0);

  const fieldChecks = ctWith(newJobData.contract_type, () => [
    {key:'base_salary', old: oldBaseSalary, new: effectiveBaseSalary, skip: newBaseSalary === null},
    {key:'cert_allowance', old: computeCertAllowance(oldJobData?oldJobData.education_level:'', oldBaseSalary), new: computeCertAllowance(newJobData.education_level, effectiveBaseSalary)},
    {key:'craft_allowance', old: computeCraftAllowance(oldJobData?oldJobData.education_level:'', oldBaseSalary), new: computeCraftAllowance(newJobData.education_level, effectiveBaseSalary)},
    {key:'hazard_allowance', old: computeHazardAllowance(oldJobData?oldJobData.job_title:'', oldJobData?oldJobData.job_grade:'', oldBaseSalary, emp && emp.full_name), new: computeHazardAllowance(newJobData.job_title, newJobData.job_grade, effectiveBaseSalary, emp && emp.full_name)},
    {key:'professional_allowance', old: computeProfessionalAllowance(oldJobData?oldJobData.job_title:'', oldJobData?oldJobData.education_level:'', oldJobData?oldJobData.job_grade:'', oldBaseSalary), new: computeProfessionalAllowance(newJobData.job_title, newJobData.education_level, newJobData.job_grade, effectiveBaseSalary)},
    {key:'engineering_allowance', old: computeEngineeringAllowance(oldJobData?oldJobData.job_title:'', oldBaseSalary), new: computeEngineeringAllowance(newJobData.job_title, effectiveBaseSalary)},
    {key:'position_allowance', old: computePositionAllowance(oldJobData?oldJobData.position:'', oldBaseSalary), new: computePositionAllowance(newJobData.position, effectiveBaseSalary)},
    {key:'location_allowance', old: computeLocationAllowance(oldJobData?oldJobData.location_classification:null), new: computeLocationAllowance(newJobData.location_classification)},
    {key:'marriage_allowance', old: computeMarriageAllowance(oldSocial), new: computeMarriageAllowance(newSocial)},
    {key:'children_allowance', old: computeChildrenAllowance(oldSocial), new: computeChildrenAllowance(newSocial)},
    {key:'retirement_15_entitlement', old: computeRetirement15(oldBaseSalary), new: computeRetirement15(effectiveBaseSalary)},
    {key:'income_tax', old: computeIncomeTax(oldSocial, oldBaseSalary), new: computeIncomeTax(newSocial, effectiveBaseSalary)},
    {key:'social_care', old: computeSocialCareDeduction(oldBaseSalary), new: computeSocialCareDeduction(effectiveBaseSalary)},
    {key:'retirement_withholding_10', old: computeRetirementWithholding10(oldBaseSalary), new: computeRetirementWithholding10(effectiveBaseSalary)},
    {key:'retirement_15_deduction', old: computeRetirement15(oldBaseSalary), new: computeRetirement15(effectiveBaseSalary)},
  ]);

  const zeroOld = !!(oldJobData && oldJobData.position_only), zeroNew = !!newJobData.position_only;
  fieldChecks.forEach(fc => { if(fc.key !== 'position_allowance'){ if(zeroOld) fc.old = 0; if(zeroNew) fc.new = 0; } });
  const oldCalc = computeEmployeeCalc(emp);
  const updated = {...emp};
  let changedAny = false;
  fieldChecks.forEach(fc => {
    if(fc.skip) return;
    const currentValue = (Number(emp[fc.key]) || 0) - (fc.key === 'base_salary' ? arrIn : 0);
    // يُحدَّث الحقل إذا لم يُعدَّل يدوياً، أو إذا غيّر التعديل الحالي ناتج صيغته (إعادة احتساب تلقائية للشهر النشط فقط)
    if(Math.abs(currentValue - fc.old) <= 0.5 || Math.abs(fc.new - fc.old) > 0.5){
      if(Math.abs(fc.new - currentValue) > 0.5) changedAny = true;
      updated[fc.key] = Math.round(fc.new) + (fc.key === 'base_salary' ? arrIn : 0);
    }
    // وإلا: يبقى كما هو (تعديل يدوي محفوظ)
  });
  ctZeroHidden(updated, newJobData.contract_type);
  if(zeroNew){ applyPositionOnly(updated, newJobData); if(JSON.stringify(updated) !== JSON.stringify(emp)) changedAny = true; }
  updated.iban = newJobData.iban || updated.iban;
  updated.job_title = newJobData.job_title || updated.job_title;
  updated.education_level = newJobData.education_level || updated.education_level;
  updated.job_grade = newJobData.job_grade || updated.job_grade;
  updated.job_stage = newJobData.job_stage || updated.job_stage;
  updated.full_name = newSocial.full_name || updated.full_name;

  if(!changedAny) return null;
  return updated;
}
const MANDATORY_DEDUCTION_KEYS = ['income_tax','social_care','retirement_withholding_10','retirement_15_deduction'];
const DEBT_DEDUCTION_KEYS = ['advance_deduction','other_deduction'];
function applyLegalDeductionCaps(emp, netBeforeDebts){
  const s = payrollCalcSettings;
  // سجل محفوظ «كما في الملف» (رواتب شهر سابق): الاستقطاع المسجّل هو ما استُقطع فعلاً فلا يُطبَّق عليه السقف
  const rate = (s.deduction_cap_enabled && !(emp && emp.no_debt_cap)) ? (Number(s.deduction_cap_rate) || 0) : 0;
  const applied = {};
  let available = netBeforeDebts;
  let capApplied = false;
  let effectiveDebtTotal = 0;
  DEBT_DEDUCTION_KEYS.forEach(key => {
    const value = Number(emp[key]) || 0;
    if(rate > 0 && value > 0 && available > 0){
      const eff = Math.max(0, Math.min(value, Math.round(available * rate)));
      applied[key] = eff;
      available = Math.max(0, available - eff);
      if(eff < value) capApplied = true;
    } else {
      applied[key] = value;
      available = Math.max(0, available - value);
    }
    effectiveDebtTotal += applied[key];
  });
  return {applied, effectiveDebtTotal, capApplied};
}
function computeEmployeeCalc(emp){
  if(!isContractMode()) return computeEmployeeCalcBase(emp);
  return ctWith(contractTypeOf(emp), () => {
    const hid = payrollCalcSettings.hidden_columns || [];
    let e = emp;
    if(hid.length){ e = Object.assign({}, emp); hid.forEach(k => { if(DEDUCTION_FIELDS.some(f => f.key === k)) e[k] = 0; }); }
    return computeEmployeeCalcBase(e);
  });
}
function computeEmployeeCalcBase(emp){
  const effective = getEffectiveEntitlementValues(emp);
  const totalEntitlements = ENTITLEMENT_FIELDS.reduce((s,f) => s + (effective[f.key]||0), 0);
  const mandatoryDeductions = DEDUCTION_FIELDS
    .filter(f => MANDATORY_DEDUCTION_KEYS.includes(f.key))
    .reduce((s,f) => s + (Number(emp[f.key])||0), 0);
  const storedDeductions = DEDUCTION_FIELDS.reduce((s,f) => s + (Number(emp[f.key])||0), 0);
  const netBeforeDebts = Math.max(0, totalEntitlements - mandatoryDeductions);
  const caps = applyLegalDeductionCaps(emp, netBeforeDebts);
  const mand = mandatoryDeductions + caps.effectiveDebtTotal;
  const netSalary = Math.max(0, totalEntitlements - mand);

  const limitPct = payrollCalcSettings.deduction_limit_pct || 20;
  const maxDeductions = Math.round(totalEntitlements * limitPct / 100);
  const deductionLimitExceeded = mand > maxDeductions;
  const deductionLimitExcess = deductionLimitExceeded ? mand - maxDeductions : 0;

  return {
    totalEntitlements: Math.round(totalEntitlements),
    totalDeductions: Math.round(mand),
    storedDeductions: Math.round(storedDeductions),
    netSalary: Math.round(netSalary),
    effectiveFields: effective,
    capApplied: caps.capApplied,
    capShaved: Math.round(storedDeductions - mand),
    effectiveDebtFields: caps.applied,
    deductionLimitExceeded,
    deductionLimitExcess: Math.round(deductionLimitExcess),
    deductionLimitMax: maxDeductions,
    deductionLimitPct: limitPct,
  };
}
function computeEndServiceBonus(jobData, retirementMonth){
  const empNo = jobData.employee_no;
  const records = (employeesCache||[]).filter(e => e.employee_no === empNo && (!retirementMonth || e.payroll_month <= retirementMonth))
    .sort((a,b) => (b.payroll_month||'').localeCompare(a.payroll_month||''));
  if(!records.length) return {bonus: 0, avgBase: 0, lastAllowances: 0, monthsCount: 0};

  const last36 = records.slice(0, 36);
  const avgBase = last36.reduce((s, e) => s + (Number(e.base_salary)||0), 0) / last36.length;

  const lastRecord = records[0];
  const calc = computeEmployeeCalc(lastRecord);
  const totalAllowances = calc.totalEntitlements - (Number(lastRecord.base_salary)||0);

  const bonus = Math.round(avgBase + totalAllowances);

  return {
    bonus,
    avgBase: Math.round(avgBase),
    lastAllowances: Math.round(totalAllowances),
    monthsCount: last36.length,
  };
}
function auditCheckPayrollDiscrepancies(){
  const results = [];
  (employeesCache||[]).forEach(emp => {
    const social = (employeeSocialCache||[]).find(s => s.employee_no === emp.employee_no);
    const baseSalary = Number(emp.base_salary) || 0;
    const checks = ctWith(contractTypeOf(emp), () => [
      {key:'cert_allowance', label:'مخصصات الشهادة', expected: computeCertAllowance(emp.education_level, baseSalary)},
      {key:'craft_allowance', label:'مخصصات حرفة', expected: computeCraftAllowance(emp.education_level, baseSalary)},
      {key:'retirement_15_entitlement', label:'المساهمة التقاعدية 15% (استحقاق)', expected: computeRetirement15(baseSalary)},
      {key:'engineering_allowance', label:'مخصصات هندسية', expected: computeEngineeringAllowance(emp.job_title, baseSalary)},
      {key:'hazard_allowance', label:'مخصصات خطورة', expected: computeHazardAllowance(emp.job_title, emp.job_grade, baseSalary, emp.full_name)},
      {key:'professional_allowance', label:'مخصصات مهنية', expected: computeProfessionalAllowance(emp.job_title, emp.education_level, emp.job_grade, baseSalary)},
      {key:'marriage_allowance', label:'مخصصات الزوجية', expected: computeMarriageAllowance(social)},
      {key:'children_allowance', label:'مخصصات الأولاد', expected: computeChildrenAllowance(social)},
      {key:'income_tax', label:'ضريبة الدخل', expected: computeIncomeTax(social, baseSalary)},
      {key:'social_care', label:'الرعاية الاجتماعية', expected: computeSocialCareDeduction(baseSalary)},
      {key:'retirement_withholding_10', label:'التوقيفات التقاعدية 10%', expected: computeRetirementWithholding10(baseSalary)},
      {key:'retirement_15_deduction', label:'المساهمة التقاعدية 15% (استقطاع)', expected: computeRetirement15(baseSalary)},
    ]);
    const _hid = isContractMode() ? ctHiddenOf(contractTypeOf(emp)) : [];
    checks.forEach(c => {
      if(_hid.includes(c.key)) return;
      const actual = Number(emp[c.key]) || 0;
      if(Math.abs(actual - c.expected) > 0.5){
        results.push({
          employeeName: emp.full_name, employeeNo: emp.employee_no, payrollMonth: emp.payroll_month,
          field: c.label, actual, expected: c.expected, diff: Math.round(actual - c.expected),
        });
      }
    });
  });
  return results;
}
function advanceDeductionSplit(emp, payrollMonth){
  const out = {};
  const advDed = Math.round(Number(emp.advance_deduction)||0);
  if(advDed <= 0) return out;
  const dues = {};
  (advancesCache||[]).forEach(a => {
    if(a.cancelled || a.employee_no !== emp.employee_no) return;
    if((a.start_month||'').localeCompare(payrollMonth) > 0) return;
    const d = advanceDueForMonth(a, payrollMonth).deduction;
    if(d > 0) dues[a.advance_type||'staff'] = (dues[a.advance_type||'staff']||0) + d;
  });
  const keys = Object.keys(dues);
  const totalDue = keys.reduce((x,k)=>x+dues[k],0);
  if(!keys.length){ out.staff = advDed; return out; }
  let left = advDed;
  keys.forEach((k,i) => {
    const share = i === keys.length-1 ? left : Math.round(advDed * dues[k] / totalDue);
    out[k] = share; left -= share;
  });
  return out;
}
function computeAdvanceRepaymentEntry(payrollMonth){
  return {hasActivity: false, merged: true};
}
function computeSalaryDisbursementEntry(payrollMonth){
  const acc = computeSalaryAccrualEntry(payrollMonth);
  if(!acc.hasActivity) return {hasActivity: false};
  const net = acc.lines.filter(l => l.account === '2664' && l.side === 'credit').reduce((s,l) => s + l.amount, 0);
  if(!net) return {hasActivity: false};
  return {hasActivity: true, lines: [
    {account:'2664', side:'debit', amount: net}, {account:'183', side:'credit', amount: net}],
    totalDebit: net, totalCredit: net, employeeCount: acc.employeeCount, balanced: true, imbalanceAmount: 0};
}
function computeDeductionsDisbursementEntry(payrollMonth){
  const list = employeesCache.filter(e => e.payroll_month === payrollMonth);
  if(!list.length) return {hasActivity: false};
  const acc = computeSalaryAccrualEntry(payrollMonth);
  if(!acc.hasActivity) return {hasActivity: false};
  const amt = (code) => acc.lines.filter(l => l.account === code && l.side === 'credit').reduce((x,l) => x + l.amount, 0);
  const d2671 = amt('2671'), d2666 = amt('2666');
  const map = accrMap();
  const inPaid = (k) => map[k] === '2671' || map[k] === '2666';   // البنود المقيّدة في الحسابين المسدَّدين فقط
  const lbl = {social_care:'استقطاع الرعاية الاجتماعية', other_deduction:'استقطاعات أخرى', adv_staff:'قسط سلفة منتسب', adv_marriage:'قسط سلفة زواج', adv_debt:'استقطاع ديون',
    income_tax:t('dd_tax'), ret10:t('dd_retirement10'), d15:t('dd_retirement15'), d15_leave5:t('dd_retirement15')};
  const notes = [];
  list.forEach(emp => {
    const d = computeEmployeeCalc(emp).effectiveDebtFields || {}, sp = advanceDeductionSplit(emp, payrollMonth) || {};
    const ld = Number(emp.leave_days)||0, leave5 = (emp.leave_type === 'year5') || ld >= RETIREMENT_ZERO_THRESHOLD_DAYS;
    const d15 = Math.round(Number(emp.retirement_15_deduction)||0);
    const advTotal = Math.round(Number(d.advance_deduction !== undefined ? d.advance_deduction : emp.advance_deduction)||0);
    const spSum = Math.round((sp.staff||0) + (sp.marriage||0) + (sp.debt||0));
    const v = {
      social_care: Math.round(Number(emp.social_care)||0),
      other_deduction: Math.round(Number(d.other_deduction !== undefined ? d.other_deduction : emp.other_deduction)||0),
      adv_staff: Math.round(sp.staff||0), adv_marriage: Math.round(sp.marriage||0), adv_debt: Math.round(sp.debt||0) + Math.max(0, advTotal - spSum),
      income_tax: Math.round(Number(d.income_tax !== undefined ? d.income_tax : emp.income_tax)||0),
      ret10: Math.round(Number(d.retirement_withholding_10 !== undefined ? d.retirement_withholding_10 : emp.retirement_withholding_10)||0),
      d15: leave5 ? 0 : d15, d15_leave5: leave5 ? d15 : 0,
    };
    const parts = [];
    let sum = 0;
    ['social_care','other_deduction','adv_staff','adv_marriage','adv_debt','income_tax','ret10','d15','d15_leave5'].forEach(k => {
      if(inPaid(k) && v[k] > 0){ parts.push(`${lbl[k]} ${fmt(v[k])}`); sum += v[k]; }
    });
    if(sum > 0) notes.push(`${emp.full_name||emp.employee_no}: ${fmt(sum)} (${parts.join('، ')})`);
  });
  const total = d2671 + d2666;
  if(!total) return {hasActivity: false};
  const lines = [];
  if(d2671) lines.push({account:'2671', side:'debit', amount: d2671});
  if(d2666) lines.push({account:'2666', side:'debit', amount: d2666});
  lines.push({account:'183', side:'credit', amount: total});
  return {hasActivity: true, lines, notes: notes.join('\n'),
    totalDebit: total, totalCredit: total, employeeCount: notes.length, balanced: true, imbalanceAmount: 0};
}
// ---- تفصيل أوامر الشهر (للطباعة فقط؛ لا يغيّر القيود) ----
// تفصيل الاستقطاعات حسب البند لكل الموظفين، بنفس قيم computeDeductionsDisbursementEntry، مع حساب كل بند من إعدادات القيد
function deductionsBreakdown(payrollMonth){
  const list = employeesCache.filter(e => e.payroll_month === payrollMonth);
  const map = accrMap(), tot = {}, cnt = {};
  const KEYS = ['social_care','other_deduction','adv_staff','adv_marriage','adv_debt','income_tax','ret10','d15','d15_leave5'];
  list.forEach(emp => {
    const d = computeEmployeeCalc(emp).effectiveDebtFields || {}, sp = advanceDeductionSplit(emp, payrollMonth) || {};
    const ld = Number(emp.leave_days)||0, leave5 = (emp.leave_type === 'year5') || ld >= RETIREMENT_ZERO_THRESHOLD_DAYS;
    const d15 = Math.round(Number(emp.retirement_15_deduction)||0);
    const advTotal = Math.round(Number(d.advance_deduction !== undefined ? d.advance_deduction : emp.advance_deduction)||0);
    const spSum = Math.round((sp.staff||0) + (sp.marriage||0) + (sp.debt||0));
    const v = {
      social_care: Math.round(Number(emp.social_care)||0),
      other_deduction: Math.round(Number(d.other_deduction !== undefined ? d.other_deduction : emp.other_deduction)||0),
      adv_staff: Math.round(sp.staff||0), adv_marriage: Math.round(sp.marriage||0), adv_debt: Math.round(sp.debt||0) + Math.max(0, advTotal - spSum),
      income_tax: Math.round(Number(d.income_tax !== undefined ? d.income_tax : emp.income_tax)||0),
      ret10: Math.round(Number(d.retirement_withholding_10 !== undefined ? d.retirement_withholding_10 : emp.retirement_withholding_10)||0),
      d15: leave5 ? 0 : d15, d15_leave5: leave5 ? d15 : 0,
    };
    KEYS.forEach(k => { if(v[k] > 0){ tot[k] = (tot[k]||0) + v[k]; cnt[k] = (cnt[k]||0) + 1; } });
  });
  return KEYS.filter(k => tot[k]).map(k => ({key: k, amount: tot[k], count: cnt[k], account: map[k] || 'none',
    label: (ACCR_DED_SOURCES.find(x => x.key === k) || {}).label || k}));
}
// أقساط السلف المستقطعة في الشهر لكل موظف، مع الرصيد المتبقي بعد القسط
function advanceRepaymentRows(payrollMonth){
  const map = accrMap(), out = [];
  employeesCache.filter(e => e.payroll_month === payrollMonth).forEach(emp => {
    const sp = advanceDeductionSplit(emp, payrollMonth) || {};
    const staff = Math.round(sp.staff||0), marriage = Math.round(sp.marriage||0), debt = Math.round(sp.debt||0);
    if(staff + marriage + debt <= 0) return;
    let remaining = 0, amount = 0;
    (advancesCache||[]).forEach(a => {
      if(a.cancelled || a.employee_no !== emp.employee_no) return;
      if((a.start_month||'').localeCompare(payrollMonth) > 0) return;
      const r = advanceDueForMonth(a, payrollMonth);
      amount += Number(a.amount)||0; remaining += Math.max(0, (Number(a.amount)||0) - r.scheduled);
    });
    out.push({employee_no: emp.employee_no, name: emp.full_name || '', staff, marriage, debt, total: staff + marriage + debt, amount: Math.round(amount), remaining: Math.round(remaining)});
  });
  return {rows: out, accounts: {staff: map.adv_staff || '1672', marriage: map.adv_marriage || '1673', debt: map.adv_debt || '2671'}};
}
const ACCR_ENT_SOURCES = [
  {key:'base_salary', label:'الراتب الاسمي', def:'3111'},
  {key:'cert_allowance', label:'مخصصات الشهادة', def:'3112'},
  {key:'craft_allowance', label:'مخصصات الحرفة', def:'3112'},
  {key:'university_allowance', label:'المخصص الجامعي (شهادة عليا)', def:'3112'},
  {key:'position_allowance', label:'مخصصات المنصب', def:'3113'},
  {key:'marriage_allowance', label:'مخصصات الزوجية', def:'3114'},
  {key:'children_allowance', label:'مخصصات الأولاد', def:'3114'},
  {key:'engineering_allowance', label:'مخصصات هندسية', def:'3115'},
  {key:'professional_allowance', label:'مخصصات مهنية', def:'3115'},
  {key:'hazard_legal', label:'خطورة قانونية', def:'3115'},
  {key:'hazard_other', label:'خطورة (أخرى، منها الحاسبة)', def:'3117'},
  {key:'location_allowance', label:'مخصصات الموقع الجغرافي', def:'3117'},
  {key:'e15', label:'حصة الوحدة 15% (تقاعد)', def:'none', quiet:true},
];
const ACCR_DED_SOURCES = [
  {key:'income_tax', label:'ضريبة الدخل', def:'net:3111'},
  {key:'ret10', label:'التوقيفات التقاعدية 10%', def:'net:3111'},
  {key:'d15_leave5', label:'مساهمة 15% للمجاز 5 سنوات', def:'net:3111'},
  {key:'d15', label:'المساهمة التقاعدية 15%', def:'none', quiet:true},
  {key:'social_care', label:'الرعاية الاجتماعية', def:'2671'},
  {key:'other_deduction', label:'استقطاع أخرى', def:'2671'},
  {key:'adv_staff', label:'قسط سلفة منتسب', def:'1672'},
  {key:'adv_marriage', label:'قسط سلفة زواج', def:'1673'},
  {key:'adv_debt', label:'قسط ديون / سلف أخرى', def:'2671'},
];
const ACCR_ENT_ACCOUNTS = [
  ['3111','الرواتب الاسمية'],['3112','مخصصات الشهادة'],['3113','مخصصات المنصب'],['3114','مخصصات عائلية'],
  ['3115','مخصصات مهنية وفنية'],['3117','مخصصات تعويضية'],['3119','مخصصات أخرى'],['3141','حصة الوحدة في التقاعد']];
const ACCR_DED_ACCOUNTS = [
  ['net:3111','يُطرح من الراتب الاسمي (3111)'],['2666','هيئة التقاعد الوطنية'],['2671','استقطاعات لحساب الغير'],
  ['1672','سلف المنتسبين'],['1673','سلف الزواج']];
function accrMap(){
  const m = {};
  ACCR_ENT_SOURCES.concat(ACCR_DED_SOURCES).forEach(x => { m[x.key] = x.def; });
  const st = payrollCalcSettings || {};
  Object.assign(m, st.accr_map || {});
  return m;
}
function computeSalaryAccrualEntry(payrollMonth){
  const list = employeesCache.filter(e => e.payroll_month === payrollMonth);
  if(!list.length) return {hasActivity: false};
  const map = accrMap();
  const ent = {}, ded = {};          // مجاميع كل مصدر
  const add = (o,k,v) => { o[k] = (o[k]||0) + (Number(v)||0); };
  let sumNetSalary = 0, sumUniversity = 0, sumE15 = 0, sumD15All = 0;

  const resid = [];                  // لكل موظف: ما لم يُقيَّد من بنوده ولم يتقابل (سبب أي فرق في القيد)
  list.forEach(emp => {
    const ent0 = Object.assign({}, ent), ded0 = Object.assign({}, ded);
    const effective = getEffectiveEntitlementValues(emp); // يراعي أثر الغياب والإجازة
    const calc = computeEmployeeCalc(emp);
    const d = calc.effectiveDebtFields || {};
    const eff = (k) => effective[k]||0;
    ['base_salary','cert_allowance','craft_allowance','university_allowance','position_allowance','marriage_allowance',
     'children_allowance','engineering_allowance','professional_allowance','location_allowance'].forEach(k => add(ent,k,eff(k)));
    const isLegalHazard = (payrollCalcSettings.hazard_legal_keywords||[]).some(kw => (emp.job_title||'').includes(kw));
    add(ent, isLegalHazard ? 'hazard_legal' : 'hazard_other', eff('hazard_allowance'));
    add(ent,'e15', eff('retirement_15_entitlement'));
    sumE15 += eff('retirement_15_entitlement'); sumUniversity += eff('university_allowance');
    sumNetSalary += calc.netSalary;

    add(ded,'income_tax', Math.round(Number(d.income_tax !== undefined ? d.income_tax : emp.income_tax)||0));
    add(ded,'ret10', Math.round(Number(d.retirement_withholding_10 !== undefined ? d.retirement_withholding_10 : emp.retirement_withholding_10)||0));
    add(ded,'social_care', Math.round(Number(emp.social_care)||0));
    add(ded,'other_deduction', Math.round(Number(d.other_deduction !== undefined ? d.other_deduction : emp.other_deduction)||0));
    const d15 = Math.round(Number(emp.retirement_15_deduction)||0), ld = Number(emp.leave_days)||0;
    const leave5 = (emp.leave_type === 'year5') || ld >= RETIREMENT_ZERO_THRESHOLD_DAYS;
    add(ded, leave5 ? 'd15_leave5' : 'd15', d15); sumD15All += d15;

    // توزيع استقطاع السلف الفعلي (بعد السقف القانوني) على أنواع سلف الموظف
    const advDed = Math.round(Number(d.advance_deduction !== undefined ? d.advance_deduction : emp.advance_deduction)||0);
    if(advDed > 0){
      const dues = {};
      (advancesCache||[]).forEach(a => {
        if(a.cancelled || a.employee_no !== emp.employee_no) return;
        if((a.start_month||'').localeCompare(payrollMonth) > 0) return;
        const dd = advanceDueForMonth(a, payrollMonth).deduction;
        if(dd > 0){ const t = a.advance_type === 'marriage' ? 'adv_marriage' : (a.advance_type === 'debt' ? 'adv_debt' : 'adv_staff'); dues[t] = (dues[t]||0) + dd; }
      });
      const keys = Object.keys(dues), totalDue = keys.reduce((x,k)=>x+dues[k],0);
      if(!keys.length) add(ded,'adv_staff',advDed);
      else { let left = advDed; keys.forEach((k,i) => { const sh = i === keys.length-1 ? left : Math.round(advDed*dues[k]/totalDue); add(ded,k,sh); left -= sh; }); }
    }
    // البنود غير المقيّدة لهذا الموظف: استحقاق غير مقيّد يزيد المدين الناقص، واستقطاع غير مقيّد يُنقص الدائن
    const items = [];
    ACCR_ENT_SOURCES.forEach(x => { const v = (ent[x.key]||0) - (ent0[x.key]||0); if(v && (!map[x.key] || map[x.key] === 'none')) items.push({key:x.key, label:x.label, side:'ent', amount:v}); });
    ACCR_DED_SOURCES.forEach(x => { const v = (ded[x.key]||0) - (ded0[x.key]||0); if(v && (!map[x.key] || map[x.key] === 'none')) items.push({key:x.key, label:x.label, side:'ded', amount:v}); });
    const r = Math.round(items.reduce((t,i) => t + (i.side === 'ded' ? i.amount : -i.amount), 0));
    if(r) resid.push({employee_no: emp.employee_no, name: emp.full_name || emp.employee_no, amount: r, items: items.filter(i => i.amount)});
  });

  // ── تجميع الأسطر حسب الحساب المُسنَد إليه كل مصدر ──
  const debit = {}, credit = {};
  ACCR_ENT_SOURCES.forEach(x => { const a = map[x.key]; if(a && a !== 'none') add(debit, a, ent[x.key]); });
  ACCR_DED_SOURCES.forEach(x => {
    const a = map[x.key], v = ded[x.key]||0;
    if(!a || a === 'none') return;
    if(a.startsWith('net:')) add(debit, a.slice(4), -v);   // يُطرح من حساب المدين
    else add(credit, a, v);
  });
  const lines = [];
  const addLine = (account, side, amount) => { if(Math.abs(amount) > 0.5) lines.push({account, side, amount: Math.abs(Math.round(amount))}); };
  Object.keys(debit).sort().forEach(a => addLine(a,'debit',debit[a]));
  // ترتيب الدائن كما في القيد المعتمد: 2671 ثم 2665 (رواتب وأجور معادة) ثم 2664 (مستحقة = صافي الرواتب)
  credit['2664'] = (credit['2664']||0) + sumNetSalary;
  const crOrder = a => ({'2671':0,'2665':1,'2664':2}[a] ?? 3);
  Object.keys(credit).sort((a,b) => crOrder(a) - crOrder(b) || a.localeCompare(b)).forEach(a => addLine(a,'credit',credit[a]));

  let totalDebit = Math.round(lines.filter(l=>l.side==='debit').reduce((x,l)=>x+l.amount,0));
  let totalCredit = Math.round(lines.filter(l=>l.side==='credit').reduce((x,l)=>x+l.amount,0));
  let imbalance = totalDebit - totalCredit;
  const plugAmount = imbalance;
  // القيد يتبع إعدادات قيد الاستحقاق حرفياً: كل بند في حسابه المحدد، و2664 = صافي الرواتب الفعلي دائماً.
  // أي فرق سببه بنود غير مقيّدة (لا تتقابل) يُسوّى في حساب 3119 كما تنص الإعدادات، ويُعرض سببه بالأسماء.
  if(imbalance !== 0){
    const amount = Math.abs(imbalance), side = imbalance < 0 ? 'debit' : 'credit';
    const same = lines.find(l => l.account === '3119' && l.side === side), other = lines.find(l => l.account === '3119' && l.side !== side);
    if(same) same.amount += amount;
    else if(other && other.amount > amount) other.amount -= amount;
    else if(other){ const rest = amount - other.amount; lines.splice(lines.indexOf(other), 1); if(rest) lines.push({account:'3119', side, amount: rest}); }
    else lines.push({account:'3119', side, amount});
    totalDebit = Math.round(lines.filter(l=>l.side==='debit').reduce((x,l)=>x+l.amount,0));
    totalCredit = Math.round(lines.filter(l=>l.side==='credit').reduce((x,l)=>x+l.amount,0));
    imbalance = totalDebit - totalCredit;
  }

  // العقود: القيد مطابق للموظفين الدائمين مع استبدال حسابات المجموعة 311x بالمجموعة 312x
  if(typeof isContractMode === 'function' && isContractMode()){
    lines.forEach(l => { if(/^311[1-9]$/.test(l.account)) l.account = '312' + l.account.slice(3); });
    lines.forEach(l => { if(l.account === '3141') l.account = '3151'; });   // حصة الوحدة في الضمان للعمال (315)
  }
  return {
    hasActivity: true, lines, totalDebit, totalCredit, employeeCount: list.length,
    balanced: Math.abs(imbalance) < 1, imbalanceAmount: imbalance, plugAmount, plugAccount: (typeof isContractMode === 'function' && isContractMode()) ? '3129' : '3119', unmapped: resid,
    sumUniversity: Math.round(sumUniversity),
    sumRetirementEntDedDiff: Math.round(sumE15 - sumD15All),
    sources: {ent: Object.fromEntries(Object.entries(ent).map(([k,v]) => [k, Math.round(v)])), ded: Object.fromEntries(Object.entries(ded).map(([k,v]) => [k, Math.round(v)]))}, sumNet: Math.round(sumNetSalary),
  };
}
function auditCheckSalaryScaleMismatch(){
  const results = [];
  (employeesCache||[]).forEach(emp => {
    const scaleValue = nominalFromJobData(emp);
    if(scaleValue === null) return; // درجة خاصة أو بيانات ناقصة، لا يوجد سلم للمقارنة
    const actual = Number(emp.base_salary) || 0;
    if(Math.abs(actual - scaleValue) > 0.5){
      results.push({
        employeeName: emp.full_name, employeeNo: emp.employee_no, payrollMonth: emp.payroll_month,
        jobGrade: emp.job_grade, jobStage: emp.job_stage,
        actual, expected: scaleValue, diff: Math.round(actual - scaleValue),
      });
    }
  });
  return results;
}
function checkPromotionEligibility(){
  const results = [];
  (employeeJobDataCache||[]).forEach(jd => {
    const today = new Date();
    const startStr = jd.service_start || '';
    let currentGradeStart = null;
    if(startStr){
      const start = new Date(startStr);
      const elapsed = Math.floor((today - start) / (365.25 * 86400000));
      currentGradeStart = new Date(start);
      currentGradeStart.setFullYear(currentGradeStart.getFullYear() + Math.floor(elapsed / 4) * 4);
      currentGradeStart.setDate(1);
    } else {
      currentGradeStart = new Date(jd.years_in_grade || today.getFullYear(), 0, 1);
    }
    const yearsInGrade = jd.years_in_grade != null
      ? Number(jd.years_in_grade)
      : (currentGradeStart ? Math.floor((today - currentGradeStart) / (365.25 * 86400000)) : 0);
    const step = computePromotionStep(jd, yearsInGrade);
    const due = (step.raiseResult.due && yearsInGrade >= 1) || step.promoResult.due;
    if(due) results.push({...jd, yearsInGrade, raiseDue: step.raiseResult.due && yearsInGrade >= 1, promoDue: step.promoResult.due});
  });
  return results;
}
const EDU_PROMO_FLOOR = {'بكالوريوس':1,'دبلوم عالي':1,'ماجستير':1,'دكتوراه':1,'دبلوم':2,'إعدادية':3,'متوسطة':4,'أمي':5,'محو أمية':5,'ابتدائية':5};
const TITLE_RANK_SUFFIX = /(\s+(أقدم|أول|أولى|ثان|ثانية|ثالث|ثالثة|رابع|رابعة|خامس|خامسة|سادس|سادسة|مبتدئ|مبتدء|متدرب|متدرج|متدربة|مدرب))+$/;
let _titleFamilyCache = null, _titleFamilySig = '';
function titleFamilyKey(title){
  let x = String(title || '').replace(/[\u064B-\u0652]/g, '').replace(/[إآٱ]/g, 'أ').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
  x = x.replace(/اقدم/g, 'أقدم').replace(/(^|\s)اول/g, '$1أول').replace(/(^|\s)اولى/g, '$1أولى').replace(/(^|\s)ثانٍ/g, '$1ثان');
  return x.replace(TITLE_RANK_SUFFIX, '').trim();
}
function titleLadderTopGrade(title){
  const key = titleFamilyKey(title);
  if(!key) return null;
  const official = officialJobTitlesCache || [], custom = (typeof jobTitlesCache !== 'undefined' && jobTitlesCache) || [];
  const sig = official.length + ':' + custom.length;
  if(!_titleFamilyCache || _titleFamilySig !== sig){
    const m = new Map();
    const add = (name, g) => { const gn = Number(g); if(!/^\d+$/.test(String(g)) || !gn) return; const k = titleFamilyKey(name); if(!k) return; const cur = m.get(k); if(cur == null || gn < cur) m.set(k, gn); };
    official.forEach(o => add(o.title, o.grade)); custom.forEach(c => add(c.name, c.grade));
    _titleFamilyCache = m; _titleFamilySig = sig;
  }
  const v = _titleFamilyCache.get(key);
  return v == null ? null : v;
}
function promotionFloor(jd){
  const eduMap = (payrollCalcSettings && payrollCalcSettings.promo_edu_floor) || EDU_PROMO_FLOOR;
  const eduF = Number(eduMap[String(jd.education_level || '').trim()]) || null;
  const titleF = ((typeof isContractMode === 'function' && isContractMode()) || payrollCalcSettings.promo_title_ladder_enabled === false) ? null : titleLadderTopGrade(jd.job_title);
  if(!eduF && !titleF) return null;
  if(eduF && (!titleF || eduF >= titleF)) return {floor: eduF, by: 'edu'};
  return {floor: titleF, by: 'title'};
}
function _housed(jd, skipTitle){
  const g = String(jd.job_grade || '').trim();
  if(!/^\d+$/.test(g)) return {reason: '', kind: ''};
  const gn = Number(g);
  const eduMap = (payrollCalcSettings && payrollCalcSettings.promo_edu_floor) || EDU_PROMO_FLOOR;
  const eduF = Number(eduMap[String(jd.education_level || '').trim()]) || null;
  const titleF = (skipTitle || isContractMode()||payrollCalcSettings.promo_title_ladder_enabled === false) ? null : titleLadderTopGrade(jd.job_title);
  const eduHoused = !!(eduF && gn <= eduF);
  const titleHoused = !!(titleF && gn <= titleF && !nextJobTitle(jd.job_title, gn - 1).title);
  if(eduHoused && (!titleHoused || eduF >= titleF)) return {reason: t('promo_housed_edu').replace('{grade}', eduF), kind: 'edu'};
  if(titleHoused) return {reason: t('promo_housed_title').replace('{grade}', titleF), kind: 'title'};
  return {reason: '', kind: ''};
}
function promotionHousedReason(jd, skipTitle){ return _housed(jd, skipTitle).reason; }
// عدد سنوات البقاء في الدرجة اللازمة للترفيع: من شاشة سلم الرواتب لكل درجة، والافتراضي 4 سنوات (كما كان)
const PROMO_YEARS_DEFAULT = 4;
let promoYearsMap = {};
function promoYearsFor(grade){ const v = Number(promoYearsMap && promoYearsMap[String(grade)]); return v > 0 ? v : PROMO_YEARS_DEFAULT; }
function computePromotionStep(jd, yearsInGrade){
  const gradeRaw = String(jd.job_grade || '').trim();
  const grade = Number(gradeRaw);
  const stage = Number(jd.job_stage) || 1;
  const numeric = /^\d+$/.test(gradeRaw);
  const years = Number(yearsInGrade) || 0;
  // الحد الأقصى للمرحلة يُشتَق من طول سلّم الرواتب الفعلي لهذه الدرجة (11 مرحلة رسمياً)، لا رقماً ثابتاً
  const scaleRow = numeric ? (salaryScaleCache && salaryScaleCache[gradeRaw]) : null;
  const maxStage = scaleRow ? scaleRow.length : 11;

  const housed = _housed(jd).kind === 'edu';   // المسكَّن بسبب الشهادة فقط يُستبعد؛ المسكَّن بسبب انتهاء تدرّج العنوان يُرفَّع باختيار عنوان يدوياً
  const raiseResult = {
    grade: gradeRaw, stage: Math.min(maxStage, stage + 1),
    allowed: !numeric || stage < maxStage,
    due: !numeric || stage < maxStage,
  };
  const promoResult = {
    grade: numeric && grade > 1 ? String(grade - 1) : gradeRaw,
    stage: 1,
    allowed: numeric && grade > 1 && years >= promoYearsFor(gradeRaw) && !housed,
    due: numeric && grade > 1 && years >= promoYearsFor(gradeRaw) && stage >= maxStage && !housed,
  };
  return {numeric, grade, stage, raiseResult, promoResult};
}
function sortedScaleGrades(scale){
  return Object.keys(scale).sort((a,b) => {
    const na = /^\d+$/.test(a), nb = /^\d+$/.test(b);
    if(na && nb) return Number(a) - Number(b);
    if(na) return -1; if(nb) return 1;
    return a.localeCompare(b);
  });
}
function computeSalaryHistory(employeeNo, records){
  const recs = (records || (employeesCache||[]).filter(e => e.employee_no === employeeNo))
    .slice().sort((a,b) => (b.payroll_month||'').localeCompare(a.payroll_month||''));
  if(!recs.length) return null;
  const last36 = recs.slice(0, 36);
  const rows = last36.map(r => { const j = (r.pf && r.pf.job) || {}; return {month: r.payroll_month, nominal: Number(r.base_salary)||0, net: computeEmployeeCalc(r).netSalary, grade: j.job_grade || r.job_grade || '', stage: j.job_stage || r.job_stage || '', title: j.job_title || r.job_title || ''}; });
  const avgNominal = rows.reduce((s,r) => s + r.nominal, 0) / 36; // مجموع الراتب الاسمي ÷ 36
  const lastRec = last36[0];
  const eff = getEffectiveEntitlementValues(lastRec);
  const allowances = ENTITLEMENT_FIELDS.filter(f => f.key !== 'base_salary' && f.key !== 'retirement_15_entitlement' && (eff[f.key]||0) > 0)
    .map(f => ({key: f.key, label: f.label, amount: Math.round(eff[f.key])}));
  const nominalYear = Math.round(avgNominal) * 12;
  const allowRows = allowances.map(a => ({...a, year: a.amount * 12}));
  const allowYear = allowRows.reduce((s,a) => s + a.year, 0);
  return {rows, count: last36.length, avgNominal: Math.round(avgNominal), lastMonth: lastRec.payroll_month, nominalYear, allowRows, allowYear, total: nominalYear + allowYear};
}
let hiddenOfficialTitles = [];
function jobGradeRank(g){
  const x = String(g||'').trim();
  if(x.includes('خاصة')) return x.includes('أ') ? 0 : 0.5;
  const n = Number(x);
  return Number.isFinite(n) && x !== '' ? n : 99;
}
function collectAllJobTitles(){
  const map = new Map(); // اسم مصغّر -> سجل
  const keyOf = n => String(n||'').trim().toLowerCase();
  (isContractMode() ? [] : (officialJobTitlesCache||[])).forEach(o => {
    const name = String(o.title||'').trim();
    if(!name || hiddenOfficialTitles.includes(name)) return;
    map.set(keyOf(name), {id: null, name, grade: o.grade, _src: 'official'});
  });
  (jobTitlesCache||[]).forEach(j => { // المضاف يدوياً يغطّي الرسمي بنفس الاسم
    map.set(keyOf(j.name), {...j, _src: 'custom'});
  });
  (employeeJobDataCache||[]).forEach(jd => {
    const name = String(jd.job_title||'').trim();
    if(!name || map.has(keyOf(name))) return;
    map.set(keyOf(name), {id: null, name, grade: jd.job_grade || '', _src: 'used', _virtual: true});
  });
  // المراحل الوظيفية الفعلية للموظفين الحاملين لكل عنوان
  const stages = new Map();
  (employeeJobDataCache||[]).forEach(jd => {
    const k = keyOf(jd.job_title); const st = Number(jd.job_stage);
    if(!k || !st) return;
    if(!stages.has(k)) stages.set(k, []);
    stages.get(k).push(st);
  });
  map.forEach((v,k) => { const st = stages.get(k); v._stageMin = st ? Math.min(...st) : null; v._stageMax = st ? Math.max(...st) : null; });
  return [...map.values()];
}

// ---- bulk.js (العلاوة والترفيع) ----
function promoReasonText(kind, orderNo, orderDate){
  const base = t('salary_change_reason_' + (kind === 'promote' ? 'promotion' : 'raise'));
  return base + (orderNo ? ` — ${t('order_no_short')} ${orderNo}` : '') + (orderDate ? ` ${t('order_date_short')} ${fmtDate(orderDate)}` : '');
}
function promoStep(jd, kind, orderDate, opts){
  const gradeRaw = String(jd.job_grade || '').trim();
  if(!gradeRaw) return {ok: false, why: t('bulk_skip_nogrades')};
  const numeric = /^\d+$/.test(gradeRaw), grade = Number(gradeRaw), stage = Number(jd.job_stage) || 1;
  // الحد الأقصى للمرحلة من طول سلّم الرواتب الفعلي لهذه الدرجة (11 رسمياً)
  const scaleRow = numeric ? (salaryScaleCache && salaryScaleCache[gradeRaw]) : null;
  const maxStage = scaleRow ? scaleRow.length : 11;
  let newGrade = jd.job_grade, newStage = String(stage);
  if(kind === 'raise'){
    if(numeric && stage >= maxStage) return {ok: false, why: t('promo_not_due')};
    newStage = String(Math.min(maxStage, stage + 1));
  } else {
    if(!numeric) return {ok: false, why: t('promo_special_grade')};
    if(grade <= 1) return {ok: false, why: t('promo_grade1_hint')};
    const hh = _housed(jd, opts && opts.manualTitle); if(hh.reason) return {ok: false, why: hh.reason, housedTitle: hh.kind === 'title', housedKind: hh.kind};
    newGrade = String(grade - 1); newStage = '1';
  }
  const date = orderDate || new Date().toISOString().slice(0, 10);
  const upd = {...jd, job_grade: newGrade, job_stage: newStage};
  if(kind === 'promote') upd.last_promo_date = date; else upd.last_raise_date = date;
  if(kind === 'promote' || newStage === '1') upd.years_in_grade = '0';
  return {ok: true, upd};
}
// الفروقات: أيام شهر الاستحقاق من يوم الاستحقاق حتى 30 (الأشهر كلها 30 يوماً) + الأشهر الكاملة بعده حتى الشهر السابق للشهر النشط
// full = عدد الأشهر الكاملة، days = أيام شهر الاستحقاق، factor = المكافئ بالأشهر
function arrearsSpan(fromDate, month){
  const none = {full: 0, days: 0, factor: 0};
  if(!fromDate || !/^\d{4}-\d{2}-\d{2}/.test(fromDate) || !/^\d{4}-\d{2}$/.test(month || '')) return none;
  const [fy, fm, fd] = fromDate.slice(0, 10).split('-').map(Number), [ay, am] = month.split('-').map(Number);
  const gap = (ay * 12 + am) - (fy * 12 + fm);
  if(gap <= 0) return none;
  const days = Math.max(1, 30 - Math.min(fd, 30) + 1), full = gap - 1;
  return {full, days, factor: full + days / 30};
}
function arrearsMonths(fromDate, month){ return arrearsSpan(fromDate, month).factor; }
function arrearsText(sp){
  const d = `${sp.days} ${sp.days === 1 ? 'يوم' : 'يوماً'}`;
  return sp.full ? `${sp.full} ${sp.full <= 10 ? 'أشهر' : 'شهراً'} و${d}` : d;
}
// سلاسل الترفيع: كل عنوان له مسار (كاتب / معاون / أساسي / أقدم / معاون رئيس أو مدير / رئيس أو مدير / أقدم / أول)
// تُجمع العناوين بجذور كلماتها بعد حذف كلمات الرتبة، ويُفصل ما اختلف اسمه فعلاً (محاسب ≠ حاسبة)، ويُردّ الجمع إلى المفرد.
const TITLE_RANK_WORDS = new Set(['اول','اقدم','ثاني','ثان','ثالث','رابع','خامس','سادس','معاون','رئيس','مدير','كاتب']);
const TITLE_LEVEL_NAMES = {1:'كاتب',2:'معاون',3:'أساسي',4:'أقدم',5:'معاون رئيس / مدير',6:'رئيس / مدير',7:'رئيس / مدير أقدم',8:'رئيس / مدير أقدم أول'};
function _titleNorm(x){ return String(x||'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/[ً-ْ]/g,'').replace(/\s+/g,' ').trim(); }
function _skel(w){
  w = w.replace(/^ال/, '').replace(/(ات|ون|ين)$/, '').replace(/[اويةءئؤى]/g, '');
  return (w.length > 3 && w[0] === 'م') ? w.slice(1) : w;
}
function _sing(w){
  w = w.replace(/^ال/, '');
  if(w.endsWith('ة')) return w;
  if(w.length > 4) w = /(ات|ون|ين)$/.test(w) ? w.replace(/(ات|ون|ين)$/, '') : (w.endsWith('ي') ? w.slice(0, -1) : w);
  if(w.length === 4 && w[2] === 'ا' && w[1] !== 'ا' && w[0] !== 'ا') w = w[0] + 'ا' + w[1] + w[3];
  return w;
}
function _titleParse(title){
  const w = _titleNorm(title).split(' ').filter(Boolean);
  if(!w.length) return null;
  const last = w[w.length-1], suf = last === 'اول' ? 2 : (last === 'اقدم' ? 1 : 0);
  let L;
  if(w[0] === 'كاتب') L = 1;
  else if(w[0] === 'معاون' && w[1] && (w[1] === 'رئيس' || w[1] === 'مدير')) L = 5;
  else if(w[0] === 'معاون') L = 2;
  else if(w[0] === 'رئيس' || w[0] === 'مدير') L = [6,7,8][suf];
  else L = suf === 0 ? 3 : 4;
  const core = w.filter(x => !TITLE_RANK_WORDS.has(x));
  return {L, sk: [...new Set(core.map(_skel).filter(Boolean))].sort().join('|'), ex: core.map(_sing).sort().join('|')};
}
// السلسلة التي ينتمي إليها العنوان: مرتبة بالمستوى ثم الدرجة (من الأدنى إلى الأعلى)
function titleChain(title){
  const me = _titleParse(title);
  if(!me || !me.sk) return {items: [], level: null};
  const all = collectAllJobTitles().map(j => ({name: j.name, grade: String(j.grade||''), p: _titleParse(j.name)})).filter(x => x.p && x.p.sk === me.sk);
  const myLv = new Set(all.filter(x => x.p.ex === me.ex).map(x => x.p.L)); myLv.add(me.L);
  const items = all.filter(x => x.p.ex === me.ex || !myLv.has(x.p.L)).filter((x, i, a) => a.findIndex(y => _titleNorm(y.name) === _titleNorm(x.name)) === i);
  const gn = g => /^\d+$/.test(g) ? Number(g) : -1;
  items.sort((a, b) => a.p.L - b.p.L || gn(b.grade) - gn(a.grade) || a.name.localeCompare(b.name, 'ar'));
  return {level: me.L, items: items.map(x => ({title: x.name, grade: x.grade, level: x.p.L, levelName: TITLE_LEVEL_NAMES[x.p.L]}))};
}
// خيارات العنوان بعد الترفيع إلى درجة جديدة: المقترح أولاً (أقرب مستوى أعلى من الحالي)
function titleOptions(title, newGrade){
  const cur = String(title||'').trim(), ch = titleChain(cur), ng = String(newGrade);
  const inGrade = ch.items.filter(x => x.grade === ng && x.title !== cur);
  const nextLv = inGrade.filter(x => x.level >= (ch.level || 0));
  let suggested = null;
  if(inGrade.length === 1) suggested = inGrade[0].title;
  else if(inGrade.length > 1){
    const lv = Math.min(...(nextLv.length ? nextLv : inGrade).map(x => x.level)), at = (nextLv.length ? nextLv : inGrade).filter(x => x.level === lv);
    if(at.length === 1) suggested = at[0].title;
  }
  const gradeTitles = [...new Set(collectAllJobTitles().filter(j => String(j.grade) === ng && j._src !== 'used').map(j => j.name))].sort((a, b) => a.localeCompare(b, 'ar'));
  return {current: cur, newGrade: ng, level: ch.level, levelName: ch.level ? TITLE_LEVEL_NAMES[ch.level] : '', chain: ch.items, options: inGrade, suggested, gradeTitles};
}
function nextJobTitle(title, newGrade){
  if(!String(title||'').trim()) return {title: null, why: 'العنوان الحالي فارغ'};
  const o = titleOptions(title, newGrade);
  if(!o.chain.length) return {title: null, why: 'لا توجد سلسلة ترفيع لهذا العنوان'};
  if(o.suggested) return {title: o.suggested};
  return {title: null, why: o.options.length ? 'يوجد أكثر من عنوان مناسب في الدرجة الجديدة' : 'لا يوجد عنوان في الدرجة الجديدة ضمن سلسلة هذا العنوان'};
}
async function applyPromoToEmployee(jd, upd, social, kind, orderNo, orderDate, arrears, chosenTitle){
  const month = activePayrollMonth;
  // العنوان الوظيفي الجديد عند الترفيع (تلقائياً إن أمكن)، وما يترتب عليه من مخصصات
  let titleInfo = null;
  if(kind === 'promote'){
    const nt = (chosenTitle !== undefined && chosenTitle !== null) ? {title: String(chosenTitle).trim() || null, why: 'لم يُحدَّد عنوان'} : nextJobTitle(jd.job_title, upd.job_grade), from = jd.job_title || '';
    titleInfo = {from, to: nt.title && nt.title !== from ? nt.title : null, manual: !nt.title, why: nt.why || ''};
    if(titleInfo.to) upd.job_title = titleInfo.to;
  }
  const oldBase = nominalFromJobData(jd) || 0, newBase = nominalFromJobData(upd) || 0;
  const pr = employeesCache.find(e => e.employee_no === jd.employee_no && e.payroll_month === month);
  // الفروقات تُضاف إلى الاسمي أولاً، ثم تُحتسب المخصصات والاستقطاعات والصافي على الاسمي الجديد (شاملاً الفروقات) دون تدخل المحاسب
  let arrearsAmount = 0, arrearsMonthsN = 0, sp = null;
  if(arrears && arrears.from && pr && social){
    sp = arrearsSpan(arrears.from, month);
    arrearsMonthsN = sp.factor;
    arrearsAmount = Math.round((newBase - oldBase) * sp.factor);
  }
  const effBase = newBase + arrearsAmount;
  const updatedPr = (pr && social) ? payrollUpdateFor(pr, jd, social, upd, social, undefined, effBase) : null;
  if(titleInfo && titleInfo.to && pr && social){   // المتغيرات الناتجة عن تغيّر العنوان وحده
    const p0 = payrollUpdateFor(pr, jd, social, {...upd, job_title: jd.job_title}, social, undefined, effBase) || pr, p1 = updatedPr || pr;
    titleInfo.changes = [...ENTITLEMENT_FIELDS, ...DEDUCTION_FIELDS].map(f => ({label: f.label, old: Math.round(Number(p0[f.key]) || 0), new: Math.round(Number(p1[f.key]) || 0)})).filter(x => x.old !== x.new);
  }
  const net0 = (r) => computeEmployeeCalc(r).netSalary;
  const oldNet = pr ? net0(pr) : oldBase;
  const newNet = updatedPr ? net0(updatedPr) : (pr ? oldNet : newBase);
  let reason = promoReasonText(kind, orderNo, orderDate);
  if(titleInfo && titleInfo.to) reason += ` — تحديث العنوان الوظيفي من ${titleInfo.from} إلى ${titleInfo.to}`;
  if(sp && sp.factor > 0 && arrearsAmount !== 0 && updatedPr){
    updatedPr.arrears_in_base = (Number(pr.arrears_in_base) || 0) + arrearsAmount;
    reason += ` — ${t('arrears_reason_part').replace('{from}', fmtDate(arrears.from)).replace('{n}', arrearsText(sp)).replace('{amount}', fmt(arrearsAmount))}`;
  } else { arrearsAmount = 0; arrearsMonthsN = 0; }
  return {
    no: jd.employee_no, name: jd.full_name || '', month, oldBase, newBase, oldNet, newNet, updatedPr, arrearsAmount, arrearsMonthsN, titleInfo,
    entry: {reason, notes: '', order_no: orderNo || '', order_date: orderDate || '', kind,
      ...(arrearsAmount ? {arrears_from: arrears.from, arrears_amount: arrearsAmount, arrears_months: arrearsMonthsN} : {}),
      changed_by: currentUser ? currentUser.username : '', changed_at: new Date().toISOString()},
    extra: {old_grade: jd.job_grade, old_stage: jd.job_stage, new_grade: upd.job_grade, new_stage: upd.job_stage},
  };
}
function scLegacyReasons(c){
  return (c.reasons && c.reasons.length) ? c.reasons : (c.reason ? [{reason: c.reason, notes: c.notes || '', changed_by: '', changed_at: c.changed_at || ''}] : []);
}
function mergeChangeRecord(ex, d){
  if(ex){
    const rec = {...ex};
    rec.employee_name = d.name || rec.employee_name;
    rec.new_salary = d.newNet; rec.difference = Math.round(d.newNet - (Number(rec.old_salary) || 0));
    rec.reasons = [...scLegacyReasons(ex), d.entry];
    delete rec.reason; delete rec.notes;
    if(d.extra){ if(rec.old_grade === undefined) { rec.old_grade = d.extra.old_grade; rec.old_stage = d.extra.old_stage; } rec.new_grade = d.extra.new_grade; rec.new_stage = d.extra.new_stage; }
    return rec;
  }
  return Object.assign({employee_no: d.no, employee_name: d.name, payroll_month: d.month, old_salary: d.oldNet, new_salary: d.newNet, difference: Math.round(d.newNet - d.oldNet), reasons: [d.entry]}, d.extra || {});
}

// ---- records.js (السجلات المرافقة) ----
function rcJobStub(no, name){
  const jd = {full_name: name, employee_no: no, iban: '', education_level: '', job_title: '', job_grade: '', job_stage: '', location_classification: '', other_docs: []};
  if(isContractMode()) Object.assign(jd, {contract_type: '', contract_salary: 0, contract_no: '', contract_start: '', contract_end: ''});
  return jd;
}
function rcSocialStub(no, name){
  return {full_name: name, employee_no: no, gender: '', marital_status: '', phone: '', spouse_nationality: 'عراقي', spouse_occupation: '', tax_principle: '', children: [], other_docs: []};
}
// من QuickAdd.taxFor (quickadd.js): اقتراح مبدأ الضريبة
function taxFor(g, marital, spouse){
    if(g === 'أنثى'){
      if(marital === 'مطلقة' || marital === 'أرملة') return 'table2';
      if(marital === 'متزوجة' && spouse === 'عاجز عن العمل') return 'table4';
      return 'table5';
    }
    if(marital === 'متزوج') return spouse === 'ربة بيت' ? 'table1' : 'table3';
    if(marital === 'أرمل') return 'table3';
    return 'table5';
}

// ---- contract.js ----
let contractTypesCache = [];
function contractEstimatedSalary(typeName, education){
  const ty = contractTypesCache.find(c => c.name === typeName);
  const v = ty && ty.salaries && ty.salaries[education];
  return Number(v) > 0 ? Number(v) : 0;
}
function contractBaseSalary(jd){
  if(!jd) return 0;
  const explicit = Number(jd.contract_salary) || 0;
  return explicit > 0 ? explicit : contractEstimatedSalary(jd.contract_type, jd.education_level);
}
function nominalFromJobData(x){
  if(!x) return null;
  if(!isContractMode()) return lookupSalaryScale(x.job_grade, x.job_stage);
  const jd = (x.contract_salary !== undefined || x.contract_type !== undefined) ? x : jobDataByNo(x.employee_no);
  const v = contractBaseSalary(jd);
  return v > 0 ? v : null;
}
let _jdMapSrc = null, _jdMapLen = -1, _jdMap = null;
function jobDataByNo(no){
  const src = employeeJobDataCache || [];
  if(_jdMapSrc !== src || _jdMapLen !== src.length){ _jdMap = new Map(src.map(j => [j.employee_no, j])); _jdMapSrc = src; _jdMapLen = src.length; }
  return _jdMap.get(no);
}
function contractTypeOf(emp){
  if(emp && emp.contract_type) return emp.contract_type;
  const jd = jobDataByNo(emp && emp.employee_no);
  return (jd && jd.contract_type) || '';
}
function contractDaysLeft(jd, fromDate){
  if(!jd || !jd.contract_end) return null;
  const a = new Date((fromDate || new Date().toISOString().slice(0, 10)) + 'T00:00:00'), b = new Date(jd.contract_end + 'T00:00:00');
  return Math.round((b - a) / 86400000);
}
function ctZeroDefaults(){
  const d = JSON.parse(JSON.stringify(PAYROLL_CALC_DEFAULTS));
  ['social_care_rate','retirement_15_rate','retirement_withholding_10_rate','deduction_cap_rate','high_grade_professional_rate',
   'engineering_allowance_rate','hazard_legal_rate','professional_legal_rate','professional_secondary_plus_rate',
   'professional_intermediate_rate','professional_below_intermediate_rate'].forEach(k => { d[k] = 0; });
  Object.keys(d.education_allowance_rates).forEach(k => { d.education_allowance_rates[k] = {craft: 0, cert: 0}; });
  d.hidden_columns = [];
  return d;
}
function calcDefaults(){
  return isContractMode() ? ctZeroDefaults() : JSON.parse(JSON.stringify(PAYROLL_CALC_DEFAULTS));
}
function ctMergeSettings(raw){
  const d = ctZeroDefaults();
  const m = Object.assign({}, d, raw || {});
  m.education_allowance_rates = Object.assign({}, d.education_allowance_rates, (raw && raw.education_allowance_rates) || {});
  if(!Array.isArray(m.hidden_columns)) m.hidden_columns = [];
  return m;
}
function ctSettingsFor(typeName){
  const ty = contractTypesCache.find(c => c.name === typeName);
  return (ty && ty.settings) ? ctMergeSettings(ty.settings) : null;
}
function ctWith(typeName, fn){
  if(!isContractMode()) return fn();
  const st = ctSettingsFor(typeName);
  if(!st) return fn();
  const sv = payrollCalcSettings;
  payrollCalcSettings = st;
  try{ return fn(); } finally { payrollCalcSettings = sv; }
}
function ctHiddenOf(typeName){
  if(!isContractMode()) return [];
  const st = ctSettingsFor(typeName) || payrollCalcSettings;
  return (st.hidden_columns || []).filter(k => k !== 'base_salary');
}
function ctZeroHidden(rec, typeName){
  ctHiddenOf(typeName).forEach(k => { if(k in rec || ENTITLEMENT_FIELDS.some(f => f.key === k) || DEDUCTION_FIELDS.some(f => f.key === k)) rec[k] = 0; });
}

// ---- daily.js ----
const DW_DEFAULTS = {off_days: [5], print_title: '', plans: ['ميزانية البلدية', 'تخصيصات التنظيفات']};
let dwSettings = Object.assign({}, DW_DEFAULTS);
const _dwInfoMemo = new Map();
function dwMonthInfo(ym){
  const mk = ym + '|' + (dwSettings.off_days || []).join(',');
  let hit = _dwInfoMemo.get(mk);
  if(!hit){ hit = _dwMonthInfoCalc(ym); if(_dwInfoMemo.size > 60) _dwInfoMemo.clear(); _dwInfoMemo.set(mk, hit); }
  return hit;
}
function _dwMonthInfoCalc(ym){
  const [y, m] = String(ym).split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const offs = (dwSettings.off_days || []).map(Number);
  const offSet = new Set(), wd = [];
  for(let d = 1; d <= days; d++){ const w = new Date(y, m - 1, d).getDay(); wd.push(w); if(offs.includes(w)) offSet.add(d); }
  return {days, off: offSet.size, work: days - offSet.size, offSet, wd, y, m};
}
function dwDateKey(info, d){ return `${info.y}-${String(info.m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
function dwAbsentDays(row){
  const info = dwMonthInfo(row.payroll_month);
  if(Array.isArray(row.absence_dates)){
    return Array.from(new Set(row.absence_dates.map(x => Number(String(x).slice(8, 10))))).filter(d => d >= 1 && d <= info.days && !info.offSet.has(d)).sort((a, b) => a - b);
  }
  return null;
}
function dwAbsenceCount(row){ const a = dwAbsentDays(row); return a ? a.length : (Number(row.absence_days) || 0); }
function dwAttendance(row){ return Math.max(0, dwMonthInfo(row.payroll_month).work - dwAbsenceCount(row)); }
function dwTotal(row){ return Math.round((Number(row.daily_wage) || 0) * dwAttendance(row)); }

// ---- scale_guard.js / taxtables.js (بصمات الحماية) ----
function sha256Hex(msg){
  const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const bytes = Array.from(new TextEncoder().encode(msg));
  const l = bytes.length * 8;
  bytes.push(0x80); while(bytes.length % 64 !== 56) bytes.push(0);
  for(let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (l >>> (i * 8)) & 0xff);
  let h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const rr = (x, n) => (x >>> n) | (x << (32 - n));
  for(let o = 0; o < bytes.length; o += 64){
    const w = new Array(64);
    for(let i = 0; i < 16; i++) w[i] = (bytes[o+i*4] << 24) | (bytes[o+i*4+1] << 16) | (bytes[o+i*4+2] << 8) | bytes[o+i*4+3];
    for(let i = 16; i < 64; i++){
      const s0 = rr(w[i-15],7) ^ rr(w[i-15],18) ^ (w[i-15] >>> 3), s1 = rr(w[i-2],17) ^ rr(w[i-2],19) ^ (w[i-2] >>> 10);
      w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;
    }
    let [a,b,c,d,e,f,g,hh] = h;
    for(let i = 0; i < 64; i++){
      const S1 = rr(e,6) ^ rr(e,11) ^ rr(e,25), ch = (e & f) ^ (~e & g), t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
      const S0 = rr(a,2) ^ rr(a,13) ^ rr(a,22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h = [h[0]+a|0, h[1]+b|0, h[2]+c|0, h[3]+d|0, h[4]+e|0, h[5]+f|0, h[6]+g|0, h[7]+hh|0];
  }
  return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
function scaleCanon(scale){
  const keys = Object.keys(scale || {}).sort();
  return keys.map(k => k + ':' + (scale[k] || []).map(Number).join(',')).join('|');
}
function scaleHash(scale){ return sha256Hex('RWB-SCALE-v1|' + scaleCanon(scale) + '|rawatbi'); }
const TAXT_OFFICIAL_HASH = 'e85c8dcff32080cb2309f34b639081192bc044b28554204f6e66299db95e2843';
function taxCanon(tb){ return ['table1', 'table2', 'table3', 'table4'].map(k => { const x = (tb || {})[k]; return x ? k + ':' + x.min + ':' + x.step + ':' + x.brackets.map(r => r.join(',')).join(';') : k + ':-'; }).join('|'); }
function taxHash(tb){ return sha256Hex('RWB-TAX-v1|' + taxCanon(tb) + '|rawatbi'); }
const taxValid = tb => !!(tb && tb.table1 && Array.isArray(tb.table1.brackets));

// ---- أجزاء من دوال تحميل/إنشاء قديمة، منقولة حرفياً بعد إزالة الانتظار والحفظ ----
// من loadPayrollCalcSettings
function applyCalcSettingsRecord(rec){
  if(rec && rec.value){
    // دمج مع الافتراضي حتى لو أُضيفت حقول جديدة لاحقاً لا تكون موجودة بإعدادات محفوظة قديمة
    payrollCalcSettings = Object.assign({}, calcDefaults(), rec.value);
    // سقف الديون غير فعّال ما لم يفعّله المحاسب صراحةً (الإعدادات القديمة لا تحمل هذه العلامة)
    if(!rec.value.deduction_cap_user_set) payrollCalcSettings.deduction_cap_enabled = false;
    payrollCalcSettings.education_allowance_rates = Object.assign({}, calcDefaults().education_allowance_rates, rec.value.education_allowance_rates||{});
  } else {
    payrollCalcSettings = JSON.parse(JSON.stringify(calcDefaults()));
  }
  return payrollCalcSettings;
}
// من dwLoadSettings
function applyDwSettingsRecord(r){
  dwSettings = Object.assign({}, DW_DEFAULTS, (r && r.value) || {});
  if(!Array.isArray(dwSettings.off_days)) dwSettings.off_days = [dwSettings.off_day !== undefined ? Number(dwSettings.off_day) : 5]; // ترحيل الإعداد القديم
  return dwSettings;
}
// من tryAutoCreatePayrollRecord: سجل الراتب الآلي لموظف من بياناته الوظيفية والاجتماعية
function autoRecordFor(employeeNo, social, jobData){
  const baseSalary = nominalFromJobData(jobData) || 0;
  if(!(baseSalary > 0)) return null; // لا أساس لراتب بعد (بيانات وظيفية ناقصة) — يُنشأ سجل الراتب عند اكتمال الدرجة/المرحلة أو راتب العقد
  const rec = ctWith(jobData.contract_type, () => ({
    employee_no: employeeNo, full_name: social.full_name, payroll_month: activePayrollMonth,
    iban: jobData.iban||'', job_title: jobData.job_title||'', education_level: jobData.education_level||'',
    job_grade: jobData.job_grade||'', job_stage: jobData.job_stage||'',
    base_salary: baseSalary,
    cert_allowance: computeCertAllowance(jobData.education_level, baseSalary),
    craft_allowance: computeCraftAllowance(jobData.education_level, baseSalary),
    position_allowance: computePositionAllowance(jobData.position, baseSalary),
    hazard_allowance: computeHazardAllowance(jobData.job_title, jobData.job_grade, baseSalary, social && social.full_name),
    professional_allowance: computeProfessionalAllowance(jobData.job_title, jobData.education_level, jobData.job_grade, baseSalary),
    engineering_allowance: computeEngineeringAllowance(jobData.job_title, baseSalary),
    location_allowance: computeLocationAllowance(jobData.location_classification),
    marriage_allowance: computeMarriageAllowance(social),
    children_allowance: computeChildrenAllowance(social),
    university_allowance: 0,
    retirement_15_entitlement: computeRetirement15(baseSalary),
    income_tax: computeIncomeTax(social, baseSalary),
    social_care: computeSocialCareDeduction(baseSalary),
    retirement_withholding_10: computeRetirementWithholding10(baseSalary),
    retirement_15_deduction: computeRetirement15(baseSalary),
    advance_deduction: computeAdvanceDeduction(employeeNo, activePayrollMonth),
    other_deduction: 0,
    absence_days: 0, absence_deduct: false, leave_days: 0, leave_type: 'regular', notes: '',
  }));
  ctZeroHidden(rec, jobData.contract_type);
  applyPositionOnly(rec, jobData);
  return rec;
}
// من scaleGuardVerify: أي سلم يُعتمد للاحتساب
function resolveScale(official, custom, seal, backup){
  const cur = (custom && typeof custom === 'object') ? custom : official;
  if(!seal) return {scale: cur, status: 'unsealed'};
  if(scaleHash(cur) === seal.hash) return {scale: cur, status: 'ok'};
  if(backup && scaleHash(backup) === seal.hash) return {scale: backup, status: 'tampered', recovered: true};
  return {scale: cur, status: 'tampered', recovered: false};
}
// من taxGuardVerify: أي جداول ضريبة تُعتمد للاحتساب
function resolveTax(official, customVal, seal, bkVal){
  const custom = customVal && taxValid(customVal) ? customVal : null;
  const bk = bkVal && taxValid(bkVal) ? bkVal : null;
  const offOk = taxValid(official) && taxHash(official) === TAXT_OFFICIAL_HASH;
  const eff = custom || official;
  const effOk = custom ? (!!seal && taxHash(custom) === seal.hash) : offOk;
  if(effOk) return {tables: eff, status: 'ok'};
  let use = null;
  if(bk && ((seal && taxHash(bk) === seal.hash) || taxHash(bk) === TAXT_OFFICIAL_HASH)) use = bk; else if(offOk) use = official;
  return {tables: use || eff, status: 'tampered', recovered: !!use};
}

// ---- إدخال البيانات ----
function set(d){
  if('program' in d) currentProgram = d.program;
  if('month' in d) activePayrollMonth = d.month;
  if('employees' in d) employeesCache = d.employees;
  if('jobData' in d) employeeJobDataCache = d.jobData;
  if('social' in d) employeeSocialCache = d.social;
  if('jobTitles' in d) jobTitlesCache = d.jobTitles;
  if('officialTitles' in d) officialJobTitlesCache = d.officialTitles;
  if('scale' in d) salaryScaleCache = d.scale;
  if('tax' in d) taxTablesCache = d.tax;
  if('advances' in d) advancesCache = d.advances;
  if('promoYears' in d) promoYearsMap = d.promoYears || {};
  if('journal' in d) accruedPayrollMonths = new Set((d.journal || []).filter(e => e.accrual_month).map(e => e.accrual_month));
  if('contractTypes' in d) contractTypesCache = d.contractTypes;
  if('calcSettings' in d) applyCalcSettingsRecord(d.calcSettings);
  if('dwSettings' in d) applyDwSettingsRecord(d.dwSettings);
  if('user' in d) currentUser = d.user;
  if('hiddenTitles' in d) hiddenOfficialTitles = d.hiddenTitles || [];
}
const settings = () => payrollCalcSettings;

return { set, settings, applyCalcSettingsRecord, autoRecordFor, resolveScale, resolveTax,
  ENTITLEMENT_FIELDS, DEDUCTION_FIELDS, EDUCATION_LEVELS, TAX_PRINCIPLES, LOCATION_CLASSIFICATIONS, PAYROLL_CALC_DEFAULTS,
  findOfficialGradeForTitle, lookupSalaryScale, lookupTaxAmount, computeIncomeTax, calcAge, computePositionAllowance, applyPositionOnly,
  computeLocationAllowance, computeCertAllowance, computeCraftAllowance, computeSocialCareDeduction, computeRetirement15, computeRetirementWithholding10,
  computeEngineeringAllowance, computeHazardAllowance, computeProfessionalAllowance, computeMarriageAllowance, isChildEligibleForAllowance,
  computeChildrenAllowance, childrenContinuationWatch, addMonthsKey, monthsElapsed, advanceDueForMonth, computeAdvanceDeduction, maxInstallmentsForStart,
  payDaysFactor, payDaysFromRetirement, getEffectiveEntitlementValues, payrollUpdateFor, applyLegalDeductionCaps, computeEmployeeCalc,
  computeEndServiceBonus, auditCheckPayrollDiscrepancies, advanceDeductionSplit, computeSalaryDisbursementEntry, computeDeductionsDisbursementEntry,
  accrMap, ACCR_ENT_SOURCES, ACCR_DED_SOURCES, ACCR_ENT_ACCOUNTS, ACCR_DED_ACCOUNTS, computeSalaryAccrualEntry, auditCheckSalaryScaleMismatch, checkPromotionEligibility, promotionFloor, promotionHousedReason,
  computePromotionStep, sortedScaleGrades, computeSalaryHistory, contractBaseSalary, nominalFromJobData, contractTypeOf, contractDaysLeft,
  ctWith, ctHiddenOf, ctZeroHidden, ctSettingsFor, ctMergeSettings, ctZeroDefaults, calcDefaults, dwMonthInfo, dwAbsentDays, dwAbsenceCount, dwAttendance, dwTotal,
  taxTableFor, taxRowIndex, taxColumnIndex, MANDATORY_DEDUCTION_KEYS, deductionsBreakdown, advanceRepaymentRows, promoYearsFor, PROMO_YEARS_DEFAULT,
  scaleHash, taxHash, taxValid, scaleCanon, TAXT_OFFICIAL_HASH, fmt, fmtDate, jobGradeRank, collectAllJobTitles,
  promoReasonText, promoStep, nextJobTitle, titleChain, titleOptions, arrearsMonths, arrearsSpan, applyPromoToEmployee, scLegacyReasons, mergeChangeRecord, rcJobStub, rcSocialStub, taxFor,
  get month(){ return activePayrollMonth; }, get scale(){ return salaryScaleCache; }, get tax(){ return taxTablesCache; } };
}
if (typeof module !== 'undefined' && module.exports) module.exports = RwbCalc; else root.RwbCalc = RwbCalc;
})(this);
