// إدارة المستخدمين والصلاحيات (للمدير): لكل برنامج تبويباته المسموحة، ولكل تبويب عرض/إضافة/تعديل/حذف — نفس users.js بالبرنامج السابق
const S = require('./store');
const Dm = require('./domain');
const A = require('./auth');
let L;
const lib = () => (L = L || Dm.lib());
const fail = m => { const e = new Error(m); e.user = true; throw e; };
const mgr = () => { const u = lib().st.user; if (!u || u.role !== 'manager') fail('هذا الإجراء للمدير فقط'); return u; };
const LBL = { dashboard: 'الرئيسية', job_titles_mgmt: 'العناوين الوظيفية', employee_data: 'بيانات الموظف', payroll_financial: 'إدارة الرواتب', salary_changes_mgmt: 'سجل تغييرات الرواتب',
  certificate_log_mgmt: 'سجل شهادات آخر راتب', advances_mgmt: 'سلف الموظفين', payroll_encoding: 'تشفير الرواتب', retirees: 'المتقاعدون', payroll_audit: 'تدقيق الرواتب', payroll_compare: 'مقارنة شهرين',
  payroll_register: 'سجل الرواتب', payroll_analytics: 'لوحة الإحصائيات', journal_daily: 'قيد الاستحقاق', journal_settings: 'إعدادات القيد', bank_accounts_mgmt: 'الحسابات المصرفية', domic_accounts_mgmt: 'حسابات التوطين',
  events_log: 'سجل الأحداث', dw_payroll: 'كشف الأجور اليومية', dw_workers: 'سجل الأجراء والعمال', dw_budget: 'الميزانية التخطيطية', dw_settings: 'إعدادات الأجراء والعمال',
  salary_scale_mgmt: 'سلم الرواتب', tax_tables_mgmt: 'جداول الضريبة', contract_types_mgmt: 'أنواع العقود', payroll_settings: 'إعدادات الرواتب', program_settings: 'إعدادات البرنامج',
  payroll_trash: 'سلة المحذوفات', payroll_budget: 'الموازنة التخطيطية', lang_settings: 'اللغة', kb_shortcuts: 'الاختصارات', app_overview: 'لمحة', about_dev: 'عن المطوّر' };
// navTabsForProgram بالبرنامج السابق (بنفس ترتيب القائمة وشروطها)
const PAY = ['job_titles_mgmt', 'employee_data', 'payroll_financial', 'salary_changes_mgmt', 'certificate_log_mgmt', 'advances_mgmt', 'payroll_encoding', 'retirees', 'payroll_audit', 'payroll_compare', 'payroll_register', 'payroll_analytics'];
const SET = [['salary_scale_mgmt', 'perm'], ['tax_tables_mgmt', 'perm'], ['contract_types_mgmt', 'contract'], ['payroll_settings'], ['program_settings'], ['payroll_trash'], ['payroll_budget'], ['lang_settings'], ['kb_shortcuts'], ['app_overview'], ['about_dev']];
function tabs(p) {
  if (p === 'daily') return ['events_log', 'dw_payroll', 'dw_workers', 'dw_budget', 'dw_settings'];
  return ['dashboard', ...PAY, 'journal_daily', 'journal_settings', 'bank_accounts_mgmt', 'domic_accounts_mgmt', 'events_log', ...SET.filter(([, o]) => !o || o === p).map(([k]) => k)];
}
const PROGS = ['perm', 'contract', 'daily'];
function list() {
  mgr();
  const rows = S.getAll('users').sort((a, b) => String(a.username).localeCompare(String(b.username))).map(u => A.clean(u));
  return { me: lib().st.user.id, rows, tabs: Object.fromEntries(PROGS.map(p => [p, tabs(p).map(k => [k, LBL[k] || k])])) };
}
async function save({ id, full_name, username, password, email, perms }) {
  const me = mgr(), all = S.getAll('users'), isEdit = id != null, u = isEdit ? all.find(x => x.id === id) : null;
  if (isEdit && !u) fail('لم يُعثر على المستخدم');
  full_name = String(full_name || '').trim(); username = String(username || '').trim(); email = String(email || '').trim().toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('صيغة البريد غير صحيحة');
  if (email && all.some(x => String(x.email || '').toLowerCase() === email && (!isEdit || x.id !== id))) fail('هذا البريد مستخدم لمستخدم آخر');
  if (!full_name || (!isEdit && !username) || (!isEdit && !password && !email)) fail('يُرجى ملء الحقول المطلوبة');
  if (password && password.length < 6) fail('كلمة المرور 6 أحرف على الأقل');
  if (!isEdit && all.some(x => String(x.username).toLowerCase() === username.toLowerCase())) fail('اسم المستخدم موجود مسبقاً');
  const rec = isEdit ? { ...u } : { username, role: 'custom', created_at: new Date().toISOString() };
  rec.full_name = full_name;
  if (password) { rec.password_hash = await A.hash(password); delete rec.no_password; }
  else if (!isEdit) { rec.password_hash = await A.hash(Math.random().toString(36) + Date.now()); rec.no_password = true; }
  if (email) rec.email = email; else delete rec.email;
  if (rec.role !== 'manager') {
    const clean = { programs: {} };
    for (const p of PROGS) { const src = (perms && perms.programs && perms.programs[p]) || {}; const tb = {}; for (const k of tabs(p)) { const x = (src.tabs || {})[k] || {}; tb[k] = { view: !!x.view, add: !!x.add, edit: !!x.edit, delete: !!x.delete }; } clean.programs[p] = { enabled: !!src.enabled, tabs: tb }; }
    rec.role = 'custom'; rec.perms = clean;
  }
  const key = lib().put('users', rec);
  if (me.id === key) { const fresh = A.clean(S.get('users', key)); lib().st.user = fresh; }
  return true;
}
function toggle({ id }) { const me = mgr(); if (me.id === id) fail('لا يمكن تعطيل حسابك'); const u = S.get('users', id); if (!u) fail('لم يُعثر على المستخدم'); lib().put('users', { ...u, disabled: !u.disabled }); return true; }
function remove({ id }) {
  const me = mgr(); if (me.id === id) fail('تعذّر حذف المستخدم');
  if (!S.get('users', id)) fail('لم يُعثر على المستخدم');
  lib().del('users', id); for (const s of S.sql("SELECT key, data FROM store WHERE table_name='sessions'")) { try { if (JSON.parse(s.data).user_id === id) S.del('sessions', s.key); } catch (_) {} }
  return true;
}
module.exports = { list, save, toggle, remove, tabs };
