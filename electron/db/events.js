// سجل الأحداث والتراجع: كل حدث يحمل لقطة قبل/بعد، ويمكن التراجع عن الإضافة والتعديل والحذف (نفس events.js بالبرنامج السابق)
const S = require('./store');
const Dm = require('./domain');
let L;
const lib = () => (L = L || Dm.lib());
const TBL = { employees: 'راتب موظف', employee_social: 'بيانات اجتماعية', employee_job_data: 'بيانات وظيفية', job_titles: 'عنوان وظيفي', salary_changes: 'تغيير راتب', certificate_log: 'شهادة آخر راتب',
  payroll_month_attachments: 'مرفق قائمة الشهر', payroll_encoding_log: 'تشفير رواتب', retired_employees: 'إحالة/إنهاء خدمة', employee_advances: 'سلفة', journal_entries: 'قيد يومية', bank_accounts: 'حساب مصرفي',
  dw_workers: 'أجير/عامل', dw_payroll: 'أجور شهرية للأجير', settings: 'إعدادات', users: 'مستخدم' };
const ACT = { create: 'إضافة', update: 'تعديل', delete: 'حذف', undo: 'تراجع' };
const FLD = { full_name: 'اسم الموظف الكامل (الرباعي واللقب)', employee_no: 'الرقم الوظيفي', iban: 'رقم الآيبان IBAN', job_title: 'العنوان الوظيفي', education_level: 'التحصيل الدراسي', payroll_month: 'شهر الرواتب',
  notes: 'ملاحظات', absence_days: 'عدد أيام الغياب', leave_days: 'عدد أيام الإجازة', daily_wage: 'الأجرة اليومية', plan: 'خطة التشغيل', contract_type: 'نوع العقد', username: 'اسم المستخدم', role: 'الصلاحية' };
const PROG = { perm: 'رواتبي للموظفين الدائمين', contract: 'رواتبي لموظفي العقود', daily: 'رواتبي للأجراء اليوميين والعمال' };
const PX = { contract: 'ct_', daily: 'dw_' };
const PER_TABLES = new Set(['employees', 'job_titles', 'employee_social', 'salary_changes', 'employee_job_data', 'certificate_log', 'payroll_month_attachments', 'payroll_encoding_log', 'retired_employees', 'employee_advances', 'journal_entries']);
const PER_KEYS = new Set(['active_payroll_month', 'counter_salary_certificate', 'hidden_official_job_titles']);
const nsT = (p, t) => (PX[p] && PER_TABLES.has(t) ? PX[p] + t : t);
const nsK = (p, t, k) => (t === 'settings' && PX[p] && typeof k === 'string' && (PER_KEYS.has(k) || k.startsWith('payroll_')) ? PX[p] + k : k);
const NAMES = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const ml = m => { if (!m) return ''; const [y, mo] = String(m).split('-'); const n = Number(mo); return n ? `${n} - ${NAMES[n - 1]} ${y}` : String(m); };
let FL = null;
const fieldLabel = k => { if (!FL) { const E = lib().engine(); FL = {}; E.ENTITLEMENT_FIELDS.concat(E.DEDUCTION_FIELDS).forEach(f => { FL[f.key] = f.label; }); } return FL[k] || FLD[k] || k; };
const tblLabel = t => TBL[t] || t;
function evName(t, r, workers) {
  if (!r) return '';
  if (t === 'dw_payroll') { const w = workers.find(x => String(x.id) === String(r.worker_id)); return `${w ? w.full_name : '#' + r.worker_id} — ${ml(r.payroll_month)}`; }
  if (t === 'settings') return String(r.key || '');
  if (t === 'employees') return `${r.full_name || ''} (${r.employee_no || ''}) — ${ml(r.payroll_month)}`;
  if (t === 'journal_entries') return `${r.entry_no || '#' + (r.id || '')}`;
  if (t === 'payroll_month_attachments') return ml(r.key);
  return r.full_name || r.employee_name || r.name || (r.employee_no ? String(r.employee_no) : '') || r.username || r.bank_name || (r.id != null ? '#' + r.id : '');
}
const desc = (e, w) => e.action === 'undo' ? `تراجع عن: ${e.desc || ''}` : `${tblLabel(e.table)}: ${evName(e.table, e.action === 'delete' ? e.before : (e.after || e.before), w)}`;
const val = v => { if (v === undefined || v === null || v === '') return '—'; if (typeof v === 'object') { const s = JSON.stringify(v); return s.length > 140 ? s.slice(0, 140) + '…' : s; } return String(v); };
const HID = new Set(['id', 'created_at', 'updated_at']);
function changes(b, a) { const out = []; new Set([...Object.keys(b || {}), ...Object.keys(a || {})]).forEach(k => { const x = b ? b[k] : undefined, y = a ? a[k] : undefined; if (JSON.stringify(x) !== JSON.stringify(y)) out.push({ k, o: x, n: y }); }); return out; }
function details(e) {
  if (e.action === 'update') return { kind: 'diff', rows: changes(e.before, e.after).filter(c => !HID.has(c.k)).map(c => [fieldLabel(c.k), val(c.o), val(c.n)]) };
  const r = e.action === 'delete' ? e.before : (e.after || e.before); if (!r) return { kind: 'rec', rows: [] };
  return { kind: 'rec', rows: Object.keys(r).filter(k => !HID.has(k) && r[k] !== '' && r[k] !== null && r[k] !== undefined).map(k => [fieldLabel(k), val(r[k])]) };
}
const canUndo = e => { const u = lib().st.user; if (e.undone || e.action === 'undo' || e.table === 'users' || !u) return false; if (u.role === 'manager') return true; return e.program === lib().st.program && lib().can('payroll', 'delete'); };

function list({ program, f = {}, limit = 200 }) {
  lib().need('view');
  let all = S.getAll('event_log').sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
  if (program) all = all.filter(e => e.program === program);
  const workers = (!program || program === 'daily') ? S.getAll('dw_workers') : [];
  const users = [...new Set(all.map(e => e.user))].filter(Boolean), tables = [...new Set(all.map(e => e.table))];
  const q = String(f.q || '').toLowerCase();
  const filtered = all.filter(e => (!f.action || e.action === f.action) && (!f.table || e.table === f.table) && (!f.user || e.user === f.user) && (!program && f.program ? e.program === f.program : true)
    && (!f.from || e.ts.slice(0, 10) >= f.from) && (!f.to || e.ts.slice(0, 10) <= f.to) && (!q || (desc(e, workers) + ' ' + JSON.stringify(e.after || e.before || {})).toLowerCase().includes(q)));
  const rows = filtered.slice(0, limit).map(e => ({ id: e.id, ts: e.ts, user: e.user, userName: e.user_name || e.user, program: e.program, progLabel: PROG[e.program] || e.program, action: e.action, actLabel: ACT[e.action] || e.action,
    desc: desc(e, workers), undone: !!e.undone, undoneBy: e.undone_by || '', canUndo: canUndo(e), details: details(e) }));
  return { total: filtered.length, rows, users, tables: tables.map(t => [t, tblLabel(t)]), progs: PROG };
}
const strip = r => { if (!r) return r; const c = JSON.parse(JSON.stringify(r)); delete c.id; delete c.created_at; delete c.updated_at; return c; };
const same = (a, b) => JSON.stringify(strip(a)) === JSON.stringify(strip(b));
// التراجع: confirm=true بعد موافقة المستخدم على التحذير (السجل تغيّر بعد الحدث / يوجد سجل بنفس المفتاح)
function undo({ id, confirm }) {
  const { st } = lib(), ev = S.get('event_log', id); if (!ev) lib().fail('لم يُعثر على الحدث');
  if (!canUndo(ev)) lib().fail('لا تملك صلاحية لهذا الإجراء');
  const sv = st.program, workers = S.getAll('dw_workers');
  let note = '';
  try {
    st.program = ev.program || 'perm';
    const t = ev.table, tn = nsT(st.program, t), key = t === 'settings' ? nsK(st.program, t, ev.key) : ev.key, cur = S.get(tn, key);
    const guard = rec => { if ((t === 'employees' || t === 'salary_changes') && rec && lib().monthBlocked(rec.payroll_month)) lib().fail('هذا الشهر مقفل، والتعديل مقصور على المدير'); };
    const write = v => { guard(v); v = t === 'settings' ? Object.assign({}, v, { key }) : Object.assign({}, v, { updated_at: new Date().toISOString() }); S.put(tn, v); };
    if (ev.action === 'create') {
      if (!cur) note = 'السجل محذوف أصلاً';
      else { if (!same(cur, ev.after) && !confirm) return { ask: 'تغيّر هذا السجل بعد الحدث. المتابعة ستكتب فوق التغييرات اللاحقة. متابعة؟' }; guard(cur); S.del(tn, key); }
    } else if (ev.action === 'update') {
      if (cur && !same(cur, ev.after) && !confirm) return { ask: 'تغيّر هذا السجل بعد الحدث. المتابعة ستكتب فوق التغييرات اللاحقة. متابعة؟' };
      write(ev.before);
    } else if (ev.action === 'delete') {
      if (cur && !confirm) return { ask: 'يوجد سجل بنفس المفتاح الآن. استبداله بالنسخة المحذوفة؟' };
      write(ev.before);
    }
  } finally { st.program = sv; }
  const u = st.user, now = new Date().toISOString();
  S.put('event_log', Object.assign({}, ev, { undone: true, undone_at: now, undone_by: u ? u.username : '' }));
  S.put('event_log', { ts: now, user: u ? u.username : '—', user_name: u ? (u.full_name || u.username) : '', program: ev.program, table: ev.table, key: ev.key, action: 'undo', ref: ev.id,
    desc: `${ACT[ev.action]} — ${desc(ev, workers)}`, before: ev.before, after: ev.after, undone: false });
  return { ok: true, note };
}
module.exports = { list, undo };
