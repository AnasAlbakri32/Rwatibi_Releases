// تقرير الرواتب وملف Excel: يجهّز بيئة البرنامج السابق (المحرك، الأسماء، الشعار، التواقيع) ويستدعي الكود المنقول حرفياً
const fs = require('fs'), path = require('path');
const S = require('./store');
const Dm = require('./domain');
const { sigHtml, items: sigItems } = require('./sig');
const make = require('./payreport_core');
let L, ROOT = '';
const lib = () => (L = L || Dm.lib());
const init = r => { ROOT = r; };
const T = { employee_no: 'الرقم الوظيفي', employee_full_name: 'اسم الموظف الكامل (الرباعي واللقب)', job_title_field: 'العنوان الوظيفي', education_level: 'التحصيل الدراسي', job_grade: 'الدرجة الوظيفية',
  job_stage: 'المرحلة الوظيفية', iban_label: 'رقم الآيبان IBAN', booklet_notes: 'ملاحظات', total_entitlements: 'مجموع الاستحقاق', total_deductions: 'مجموع الاستقطاعات', net_salary: 'صافي الراتب',
  entitlements_side: 'جانب الاستحقاقات', deductions_side: 'جانب الاستقطاعات', payroll_report_title: 'تقرير الرواتب', payroll_month_label: 'شهر الرواتب', report_print_date: 'تاريخ سحب التقرير',
  page_label: 'صفحة', page_total_label: 'مجموع الورقة', grand_total_label: 'المجموع النهائي لكل الصفحات', sig_preparer: 'المنظم', signature_auditor_sig: 'المدقق الداخلي', signature_manager: 'المدير',
  signature_preparer: 'المحاسب / المنظم', ct_report_title: 'تقرير الرواتب حسب نوع العقد', contract_type: 'نوع العقد', ct_unspecified: 'غير محدد', ct_grand_total: 'المجموع الكلي', absence_days: 'أيام الغياب',
  app_title: 'رواتبي', payroll_financial: 'إدارة الرواتب', employees_count: 'عدد الموظفين', payslip_absence: 'أيام الغياب', no_data: 'لا توجد بيانات' };
const NAMES = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const monthLabel = m => { if (!m) return ''; const [y, mo] = m.split('-'); const n = Number(mo); return `${n} - ${NAMES[n - 1]} ${y}`; };
let DEF_LOGO = null;
const defLogo = () => { if (DEF_LOGO === null) { try { DEF_LOGO = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'dist', 'logo.png')).toString('base64'); } catch (_) { DEF_LOGO = ''; } } return DEF_LOGO; };
const colLetter = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

function env(optsJson) {
  const E = lib().engine(), set = k => S.setting(k) || '';
  const org = set('org_name'), region = set('accounting_region'), dir = set('directorate_name');
  const logo = set('app_logo') || defLogo();
  const cap = { xlsx: null, toast: null };
  const G = {
    t: k => T[k] || k, fmt: E.fmt, fmtDate: E.fmtDate, monthLabel,
    rwbHeadNames: () => ({ main: region || org || 'رواتبي', sub: [region ? org : '', dir].filter(Boolean).join(' — ') }),
    sealInnerHtml: () => logo ? `<img src="${logo}" alt="logo" style="width:100%;height:100%;object-fit:contain">` : '',
    isContractMode: () => lib().st.program === 'contract', computeEmployeeCalc: E.computeEmployeeCalc, getEffectiveEntitlementValues: E.getEffectiveEntitlementValues,
    ENTITLEMENT_FIELDS: E.ENTITLEMENT_FIELDS, DEDUCTION_FIELDS: E.DEDUCTION_FIELDS, contractTypeOf: E.contractTypeOf, ctHiddenOf: E.ctHiddenOf,
    contractTypesCache: (S.get('settings', 'contract_types') || {}).value || [], employeesCache: lib().getAll('employees'), activePayrollMonth: E.month,
    rwbSigHtml: sigHtml, sigItems: () => sigItems('payroll_report'), orgName: org || null, region, optsJson,
    toast: m => { cap.toast = m; }, XLSXLite: { colLetter, downloadWorkbook: (name, sheet, rows, opts) => { cap.xlsx = { name, sheet, rows, opts }; } },
  };
  return { R: make(G), cap, E, logo };
}
// بيانات شاشة التخصيص: الأعمدة والقوالب والفلاتر
function meta() {
  lib().need('view');
  const { R, E } = env(null), rows = lib().getAll('employees').filter(e => e.payroll_month === E.month);
  const uniq = k => [...new Set(rows.map(e => String(e[k] || '')).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar', { numeric: true }));
  return { contract: lib().st.program === 'contract', month: E.month, monthLabel: monthLabel(E.month), count: rows.length, defaults: R.defaults(), xdefaults: R.xlDefaults(),
    catalog: R.catalog().map(c => ({ key: c.key, label: c.label, cat: c.cat, off: !!c.off })), sortKeys: R.SORT_KEYS(),
    templates: Object.keys(R.TEMPLATES).map(k => ({ key: k, ...R.TEMPLATES[k], swatch: R.tokens({ tpl: k, cc: {} }).catSolid })),
    uniq: { education: uniq('education_level'), grade: uniq('job_grade'), stage: uniq('job_stage'), title: uniq('job_title') },
    ctTypes: lib().st.program === 'contract' ? R.ctTypesInMonth() : [] };
}
function count({ opts }) { const { R, E } = env(null); return R.applyFilters(lib().getAll('employees').filter(e => e.payroll_month === E.month), (opts && opts.filters) || {}).length; }
function tokens({ opts }) { const { R } = env(null); return R.tokens(opts || R.defaults()); }
function report({ opts, type }) {
  lib().need('view');
  const { R, E } = env(null);
  if (lib().st.program === 'contract') return { html: R.ctReportsHtml(type || '__all'), title: T.ct_report_title, month: E.month };
  const o = opts ? Object.assign(R.defaults(), opts) : R.defaults();
  return { html: R.payrollReportHtml(o), title: (o.title || '').trim() || T.payroll_report_title, month: E.month };
}
function excel({ type, opts }) {
  lib().need('view');
  const { R, cap } = env(null);
  if (lib().st.program === 'contract') R.ctExportXlsx(type || '__all'); else R.exportPayrollXlsx(opts || null);
  if (!cap.xlsx) lib().fail(cap.toast || T.no_data);
  return cap.xlsx;
}
module.exports = { init, meta, count, tokens, report, excel, env };
