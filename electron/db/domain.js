// عمليات الكتابة على بيانات الموظفين: نفس تسلسل البرنامج القديم خطوة بخطوة (Store.put + سجل الأحداث + السجلات المرافقة + الراتب الآلي)
const fs = require('fs');
const path = require('path');
const S = require('./store');
const RwbCalc = require('../../shared/calc.js');

let st, ns, nsKey, ROOT, verifyPassword;
const init = o => ({ st, ns, nsKey, ROOT, verifyPassword } = o);
const now = () => new Date().toISOString();
const ref = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'shared', 'data', f), 'utf8'));
const fail = msg => { const e = new Error(msg); e.user = true; throw e; };

// ---------- الصلاحيات (نفس can() القديمة) ----------
const ROLE = { manager: { payroll: 'full', users: 'full', accounts: 'full', journal: 'full' }, accountant: { payroll: 'add', users: 'none', accounts: 'add', journal: 'full' }, auditor: { payroll: 'view', users: 'none', accounts: 'view', journal: 'view' } };
const lockedMonths = () => { const r = S.get('settings', nsKey('settings', 'payroll_locked_months')); return r && Array.isArray(r.value) ? r.value : []; };
const isManager = () => !!(st.user && st.user.role === 'manager');
const monthBlocked = m => !!m && lockedMonths().includes(m) && !isManager();
const activeMonth = () => { const r = S.get('settings', nsKey('settings', 'active_payroll_month')); return (r && r.value) || new Date().toISOString().slice(0, 7); };
function can(module, action, view) {
  const u = st.user; if (!u) return false;
  if (module === 'payroll' && ['add', 'edit', 'delete'].includes(action) && monthBlocked(activeMonth())) return false;
  if (u.perms && u.perms.programs && u.role !== 'manager') {
    const pp = u.perms.programs[st.program]; if (!pp || !pp.enabled || module === 'users') return false;
    const tp = (pp.tabs || {})[({ journal: 'journal_daily', accounts: 'bank_accounts_mgmt' })[module] || view];
    if (!tp) return action === 'view' && Object.values(pp.tabs || {}).some(x => x && x.view);
    return !!tp[action === 'view' || action === 'add' || action === 'delete' ? action : 'edit'];
  }
  const lv = (ROLE[u.role] || {})[module] || 'none';
  return lv === 'full' || (lv === 'add' && (action === 'view' || action === 'add')) || (lv === 'view' && action === 'view');
}
const need = (action, view) => { if (!can('payroll', action, view)) fail(monthBlocked(activeMonth()) ? 'هذا الشهر مقفل، والتعديل مقصور على المدير' : 'لا تملك صلاحية لهذا الإجراء'); };

// ---------- Store بنفس سلوك الواجهة القديمة ----------
const TRACKED = new Set(['employees', 'job_titles', 'employee_social', 'salary_changes', 'employee_job_data', 'certificate_log', 'payroll_month_attachments',
  'payroll_encoding_log', 'retired_employees', 'employee_advances', 'journal_entries', 'bank_accounts', 'dw_workers', 'dw_payroll', 'users']);
const SET_EXTRA = new Set(['contract_types', 'org_name', 'directorate_name', 'accounting_region']);
const logicalKey = k => String(k).replace(/^(ct_|dw_)/, '');
function tracked(table, rec) {
  if (!st.user) return false;
  if (TRACKED.has(table)) return true;
  if (table === 'settings' && rec && rec.key != null) {
    const k = logicalKey(rec.key);
    return SET_EXTRA.has(k) || (k.startsWith('payroll_') && !/(_seal|_backup|_log)$/.test(k) && k !== 'payroll_encoding_settings_cache');
  }
  return false;
}
const keyField = r => (r && r.id !== undefined ? 'id' : r && r.key !== undefined ? 'key' : r && r.code !== undefined ? 'code' : 'id');
const strip = r => { if (!r) return r; const c = JSON.parse(JSON.stringify(r)); delete c.password_hash; delete c.security_a_hash; delete c.pf; if (c.key != null && typeof c.key === 'string') c.key = logicalKey(c.key); return c; };
function event(action, table, key, before, after) {
  const u = st.user;
  S.put('event_log', { ts: now(), user: u ? u.username : '—', user_name: u ? (u.full_name || u.username) : '', program: st.program, table,
    key: key == null ? '' : String(logicalKey(key)), action, before: strip(before), after: strip(after), undone: false });
}
const getRaw = (table, key) => S.get(ns(table), table === 'settings' ? nsKey('settings', key) : key);


// ---- لقطة بيانات الموظف الشهرية (pf): لكل شهر بياناته الوظيفية والاجتماعية مستقلة عن الأشهر الأخرى ----
// الأشهر السابقة للشهر النشط تُجمَّد، والشهر النشط وما بعده يتبعان بيانات الموظف الحالية.
const PF_JOB = ['iban', 'salary_bank_id', 'education_level', 'job_title', 'job_grade', 'job_stage', 'location_classification', 'position', 'position_only', 'contract_type', 'contract_no', 'contract_salary', 'contract_start', 'contract_end'];
const PF_SOC = ['gender', 'marital_status', 'marital_date', 'tax_principle', 'spouse_occupation', 'spouse_nationality', 'spouse_takes_marriage_allowance'];
function buildPf(rec, jd, so, keepOwn) {
  const job = {}, soc = {};
  PF_JOB.forEach(k => { const v = (jd && jd[k] !== undefined && !(keepOwn && rec[k] !== undefined && rec[k] !== null && rec[k] !== '')) ? jd[k] : rec[k]; if (v !== undefined && v !== null) job[k] = v; });
  if (keepOwn) PF_JOB.forEach(k => { if (rec[k] !== undefined && rec[k] !== null && rec[k] !== '' && ['iban', 'education_level', 'job_title', 'job_grade', 'job_stage'].includes(k)) job[k] = rec[k]; });
  if (so) { PF_SOC.forEach(k => { if (so[k] !== undefined) soc[k] = so[k]; }); soc.children = (so.children || []).map(c => ({ name: c.name, gender: c.gender, birth_date: c.birth_date, added_date: c.added_date, education_or_job: c.education_or_job, study_continuation: c.study_continuation })); }
  return { job, soc };
}
function withPf(v, jdBy, soBy, am) {
  if (!v || typeof v !== 'object' || !v.employee_no) return v;
  const follow = !v.pf || String(v.payroll_month || '') >= am;
  if (!follow) return v;
  const no = String(v.employee_no).trim();
  const jd = jdBy ? jdBy.get(no) : S.getAll(ns('employee_job_data')).find(x => String(x.employee_no).trim() === no);
  const so = soBy ? soBy.get(no) : S.getAll(ns('employee_social')).find(x => String(x.employee_no).trim() === no);
  if (!jd && !so && v.pf) return v;
  return Object.assign({}, v, { pf: buildPf(v, jd, so, !v.pf && String(v.payroll_month || '') < am) });
}
const noKey = x => String(x.employee_no).trim();
// عند تعديل بيانات الموظف الرئيسية: تُحدَّث لقطة الشهر النشط وما بعده فقط
let _pfBusy = false;
function refreshPf(nos) {
  if (_pfBusy || !nos.size) return; _pfBusy = true;
  try {
    const am = activeMonth(), jdBy = new Map(S.getAll(ns('employee_job_data')).map(j => [noKey(j), j])), soBy = new Map(S.getAll(ns('employee_social')).map(x => [noKey(x), x]));
    const out = S.getAll(ns('employees')).filter(e => e.employee_no && nos.has(noKey(e)) && String(e.payroll_month || '') >= am).map(e => withPf(Object.assign({}, e, { pf: undefined }), jdBy, soBy, am)).map(e => { return e; });
    if (out.length) S.putMany(ns('employees'), out.map(v => JSON.parse(JSON.stringify(v))));
  } finally { _pfBusy = false; }
}
// ترحيل لمرة واحدة: سجلات الرواتب القديمة بلا لقطة تأخذ لقطتها من بياناتها الخاصة وبيانات الموظف
function migratePf() {
  if (st.program === 'daily') return;
  if (S.get('settings', nsKey('settings', 'pf_migrated_v1'))) return;
  const all = S.getAll(ns('employees')).filter(e => e.employee_no && !e.pf);
  if (all.length) {
    const am = activeMonth(), jdBy = new Map(S.getAll(ns('employee_job_data')).map(j => [noKey(j), j])), soBy = new Map(S.getAll(ns('employee_social')).map(x => [noKey(x), x]));
    S.putMany(ns('employees'), all.map(e => JSON.parse(JSON.stringify(withPf(e, jdBy, soBy, am)))));
  }
  S.put('settings', { key: nsKey('settings', 'pf_migrated_v1'), value: new Date().toISOString() });
}

function put(table, value) {
  if ((table === 'employee_social' || table === 'employee_job_data') && value && value.id == null && value.employee_no) {
    const k = String(value.employee_no).trim(), ex = S.getAll(ns(table)).find(x => String(x.employee_no).trim() === k);
    if (ex) { const filled = {}; Object.keys(value).forEach(f => { const v = value[f]; if (v !== '' && v != null && !(Array.isArray(v) && !v.length)) filled[f] = v; }); value = Object.assign({}, ex, filled, { id: ex.id }); }
  }
  if ((table === 'employees' || table === 'salary_changes') && value && monthBlocked(value.payroll_month)) fail('هذا الشهر مقفل، والتعديل مقصور على المدير');
  if (table === 'employees' && !_pfBusy) value = withPf(value, null, null, activeMonth());
  if (table === 'settings' && value && value.key != null) value = Object.assign({}, value, { key: nsKey('settings', value.key) });
  const logical = table === 'settings' && value && value.key != null ? Object.assign({}, value, { key: logicalKey(value.key) }) : value;
  const track = tracked(table, logical);
  let before = null;
  if (track) { const k = value[keyField(value)]; if (k !== undefined && k !== null) before = getRaw(table, table === 'settings' ? logicalKey(k) : k); }
  if (value && typeof value === 'object' && !/^(settings|activity_log|event_log)$/.test(table)) value = Object.assign({}, value, { updated_at: now() });
  const key = S.put(ns(table), JSON.parse(JSON.stringify(value)));
  if ((table === 'employee_job_data' || table === 'employee_social') && value && value.employee_no) refreshPf(new Set([noKey(value)]));
  if (track) event(before ? 'update' : 'create', table, key, before, Object.assign({}, logical, keyField(logical) === 'id' && logical.id == null ? { id: key } : {}));
  return key;
}
function putMany(table, list) {
  if (!list.length) return [];
  if ((table === 'employees' || table === 'salary_changes') && list.some(v => v && monthBlocked(v.payroll_month))) fail('هذا الشهر مقفل، والتعديل مقصور على المدير');
  if (table === 'employees' && !_pfBusy) { const am = activeMonth(), jb = new Map(S.getAll(ns('employee_job_data')).map(j => [noKey(j), j])), sb = new Map(S.getAll(ns('employee_social')).map(x => [noKey(x), x])); list = list.map(v => withPf(v, jb, sb, am)); }
  const ks = S.putMany(ns(table), list.map(v => JSON.parse(JSON.stringify(v))));
  if (table === 'employee_job_data' || table === 'employee_social') refreshPf(new Set(list.filter(v => v && v.employee_no).map(noKey)));
  return ks;
}
function del(table, key) {
  if (table === 'employees' || table === 'salary_changes') { const cur = getRaw(table, key); if (cur && monthBlocked(cur.payroll_month)) fail('هذا الشهر مقفل، والتعديل مقصور على المدير'); }
  const track = tracked(table, { key });
  const before = track ? getRaw(table, key) : null;
  S.del(ns(table), table === 'settings' ? nsKey('settings', key) : key);
  if (track && before) event('delete', table, key, before, null);
}
const getAll = t => S.getAll(ns(t));
const setting = k => { const r = getRaw('settings', k); return r ? r.value : null; };
function log(action, entity, id, desc, snapshot) {
  put('activity_log', { timestamp: now(), user: st.user ? st.user.username : '—', action, entity_type: entity, entity_id: id ? String(id) : '', description: desc || '', snapshot: snapshot || null, restored: false });
}

// ---------- محرك الاحتساب ببيانات طازجة (مثل load*Cache بالقديم) ----------
function engine() {
  const E = RwbCalc(), ct = S.get('settings', 'contract_types');
  E.set({ program: st.program, contractTypes: ct && Array.isArray(ct.value) ? ct.value : [], user: st.user });
  const sc = E.resolveScale(ref('payroll_salary_scale.json'), setting('payroll_salary_scale_custom'), setting('payroll_salary_scale_seal'), setting('payroll_salary_scale_backup'));
  const tc = setting('payroll_tax_tables_custom');
  const tx = E.resolveTax(ref('payroll_tax_tables.json'), tc && tc.table1 ? tc : null, setting('payroll_tax_tables_seal'), setting('payroll_tax_tables_backup'));
  E.set({ month: activeMonth(), employees: getAll('employees'), jobData: getAll('employee_job_data'), social: getAll('employee_social'), jobTitles: getAll('job_titles'),
    officialTitles: ref('payroll_job_titles.json'), scale: sc.scale, tax: tx.tables, advances: getAll('employee_advances'), journal: getAll('journal_entries'),
    calcSettings: getRaw('settings', 'payroll_calc_settings') || null, hiddenTitles: setting('hidden_official_job_titles') || [], promoYears: setting('payroll_promo_years') || {} });
  E.guard = { scale: sc, tax: tx };
  return E;
}

// الختم الأول للسلم والجداول (scaleGuardVerify / taxGuardVerify عند أول تحميل بصلاحية تعديل)
function ensureSeals() {
  if (st.program === 'daily' || !st.user || !can('payroll', 'edit')) return;
  const E = engine();
  if (!setting('payroll_salary_scale_seal')) sealScale(E.guard.scale.scale, 'system', 'initial');
  if (E.guard.tax.status === 'ok' && !setting('payroll_tax_tables_seal')) sealTax(E.guard.tax.tables, 'initial');
}

// ---------- الراتب الآلي والسجلات المرافقة ----------
function tryAutoCreate(no) {
  const E = engine(), month = E.month;
  const social = getAll('employee_social').find(s => s.employee_no === no), jd = getAll('employee_job_data').find(j => j.employee_no === no);
  if (!social || !jd) return false;
  if (getAll('employees').some(e => e.employee_no === no && e.payroll_month === month)) return false;
  const rec = E.autoRecordFor(no, social, jd);
  if (!rec) return false;
  put('employees', rec);
  log('create', 'employees', rec.id, `إنشاء راتب تلقائي: ${social.full_name} (${no})`);
  const net = E.computeEmployeeCalc(rec);
  put('salary_changes', { employee_no: no, employee_name: social.full_name, payroll_month: month, old_salary: 0, new_salary: net.netSalary, difference: Math.round(net.netSalary),
    reasons: [{ reason: 'اضافة موظف جديد', notes: '', changed_by: st.user ? st.user.username : '', changed_at: now() }] });
  return true;
}
function tryUpdate(no, oldJob, oldSocial) {
  const E = engine(), month = E.month;
  const emp = getAll('employees').find(e => e.employee_no === no && e.payroll_month === month);
  if (!emp) return false;
  const so = getAll('employee_social').find(s => s.employee_no === no), jd = getAll('employee_job_data').find(j => j.employee_no === no);
  if (!so || !jd) return false;
  const upd = E.payrollUpdateFor(emp, oldJob, oldSocial, jd, so);
  if (!upd) return false;
  put('employees', upd);
  log('update', 'employees', upd.id, `تحديث راتب تلقائي: ${so.full_name} (${no})`);
  return true;
}
const notes = [];
function linkCounterpart(kind, rec) {
  const E = engine(), no = rec.employee_no, name = rec.full_name;
  if (kind === 'social') {
    const jd = getAll('employee_job_data').find(j => j.employee_no === no);
    if (!jd) { put('employee_job_data', E.rcJobStub(no, name)); notes.push('أُنشئ سجل بيانات وظيفية لهذا الموظف، يُرجى إكمال النواقص فيه'); }
    else if (jd.full_name !== name) put('employee_job_data', Object.assign({}, jd, { full_name: name }));
  } else {
    const so = getAll('employee_social').find(s => s.employee_no === no);
    if (!so) { put('employee_social', E.rcSocialStub(no, name)); notes.push('أُنشئ سجل بيانات اجتماعية لهذا الموظف، يُرجى إكمال النواقص فيه'); }
    else if (so.full_name !== name) put('employee_social', Object.assign({}, so, { full_name: name }));
  }
  const month = activeMonth(), pr = getAll('employees').find(e => e.employee_no === no && e.payroll_month === month);
  if (pr && pr.full_name !== name) put('employees', Object.assign({}, pr, { full_name: name }));
}
// linkSyncAll + linkDedupe: تنفَّذ لما تنفتح شاشة بيانات الموظف
function syncAll() {
  try { migratePf(); } catch (_) {}
  let fixed = 0;
  for (const table of ['employee_social', 'employee_job_data']) {
    const groups = new Map();
    getAll(table).forEach(r => { const k = String(r.employee_no || '').trim(); if (!k) return; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const score = r => Object.keys(r).filter(f => !/^(id|employee_no|full_name|updated_at|created_at)$/.test(f) && r[f] !== '' && r[f] != null && !(Array.isArray(r[f]) && !r[f].length)).length;
      list.sort((a, b) => (score(b) - score(a)) || String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
      const keep = Object.assign({}, list[0]);
      list.slice(1).forEach(o => Object.keys(o).forEach(f => { const v = keep[f]; if ((v === '' || v == null || (Array.isArray(v) && !v.length)) && o[f] !== '' && o[f] != null) keep[f] = o[f]; }));
      S.put(ns(table), keep); list.slice(1).forEach(o => S.del(ns(table), o.id)); fixed += list.length - 1;
    }
  }
  if (fixed) log('update', 'employee_social', '', 'دمج سجلات مكررة لنفس الموظف: ' + fixed);
  const E = engine(), jobs = getAll('employee_job_data'), socs = getAll('employee_social');
  const js = new Set(jobs.map(j => j.employee_no)), ss = new Set(socs.map(s => s.employee_no));
  const nj = socs.filter(s => s.employee_no && !js.has(s.employee_no)).map(s => E.rcJobStub(s.employee_no, s.full_name));
  const nso = jobs.filter(j => j.employee_no && !ss.has(j.employee_no)).map(j => E.rcSocialStub(j.employee_no, j.full_name));
  if (!nj.length && !nso.length) return 0;
  putMany('employee_job_data', nj); putMany('employee_social', nso);
  log('create', 'employee_job_data', '', `ربط سجلات ناقصة تلقائياً: ${nj.length + nso.length}`);
  return nj.length + nso.length;
}

// ---------- حفظ الموظف (النافذة الموحّدة: الوظيفية ثم الاجتماعية) ----------
const ibanRaw = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6F0)).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const docs = list => (list || []).map(d => ({ name: String(d.name || '').trim(), file: d.file || '' })).filter(d => d.name || d.file);

// المسارات النسبية لكل مرفقات سجل (لحذف الملفات التي استُبدلت أو أُزيلت بعد الحفظ)
const relsOf = r => { const out = []; const add = a => { if (a && typeof a === 'object' && a.rel) out.push(a.rel); };
  if (!r) return out; Object.keys(r).forEach(k => { if (/^doc_/.test(k) || k === 'photo') add(r[k]); }); (r.other_docs || []).forEach(d => add(d.file)); (r.children || []).forEach(c => { add(c.id_front); add(c.id_back); }); return out; };
const attVal = v => (v && typeof v === 'object') ? v : (v || '');
function saveEmployee({ jobId, socialId, job, social, docs: D }) {
  notes.length = 0;
  const jobs = getAll('employee_job_data'), socs = getAll('employee_social');
  const exJob = jobId != null ? jobs.find(j => j.id === jobId) : null, exSoc = socialId != null ? socs.find(s => s.id === socialId) : null;
  need(exJob ? 'edit' : 'add', 'employee_data');
  const fullName = String(job.full_name || '').trim(), no = String(job.employee_no || '').trim();
  if (!fullName || !no) fail('الاسم والرقم الوظيفي مطلوبان');
  const before = D ? relsOf(exJob).concat(relsOf(exSoc)) : [];
  const res = S.tx(() => {
    // 1) البيانات الوظيفية
    if (!exJob && jobs.some(j => j.employee_no === no)) fail('هذا الرقم الوظيفي مسجّل لموظف آخر');
    const jr = exJob ? { ...exJob } : {};
    Object.assign(jr, { full_name: fullName, employee_no: no, iban: ibanRaw(job.iban), education_level: job.education_level || '',
      salary_bank_id: job.salary_bank_id === undefined ? ((exJob && exJob.salary_bank_id) || null) : (Number(job.salary_bank_id) || null),
      job_grade: job.job_grade || '', job_stage: job.job_stage || '', job_title: String(job.job_title || '').trim(),
      location_classification: job.location_classification || '', position: job.position || '', position_only: !!job.position_only });
    if (st.program === 'contract') {
      Object.assign(jr, { contract_type: job.contract_type || '', contract_salary: Number(job.contract_salary) || 0, contract_no: String(job.contract_no || '').trim(),
        contract_start: job.contract_start || '', contract_end: job.contract_end || '' });
      if (jr.contract_start && jr.contract_end && jr.contract_end < jr.contract_start) fail('تاريخ نهاية العقد قبل بدايته');
    }
    jr.doc_appointment_order = exJob ? (exJob.doc_appointment_order || '') : ''; jr.doc_start_work_order = exJob ? (exJob.doc_start_work_order || '') : '';
    jr.photo = (exJob && exJob.photo) || null; jr.other_docs = docs(exJob && exJob.other_docs);
    if (D && D.job) { jr.doc_appointment_order = attVal(D.job.doc_appointment_order); jr.doc_start_work_order = attVal(D.job.doc_start_work_order); jr.photo = attVal(D.job.photo) || null; jr.other_docs = docs((D.job.other_docs || []).map(d => ({ name: d.name, file: attVal(d.file) }))); }
    put('employee_job_data', jr);
    log(exJob ? 'update' : 'create', 'employee_job_data', jr.id, `${fullName} (${no})`);
    linkCounterpart('job', jr);
    if (exJob) tryUpdate(no, exJob, getAll('employee_social').find(s => s.employee_no === no));
    // سجل الراتب التلقائي يُنشأ بعد حفظ البيانات الاجتماعية (لا من السجل المؤقت) حتى تُحتسب الزوجية والأطفال ومبدأ الضريبة من بيانات الموظف الفعلية
    // 2) البيانات الاجتماعية (الاسم والرقم من الوظيفية)
    const socNow = getAll('employee_social');
    const stub = !exSoc ? socNow.find(s => s.employee_no === no) : null;
    const sr = exSoc ? { ...exSoc } : (stub ? { ...stub } : {});
    Object.assign(sr, { full_name: fullName, employee_no: no, gender: social.gender || '', marital_status: social.marital_status || '', marital_date: social.marital_date || '',
      phone: String(social.phone || '').trim(), spouse_nationality: social.spouse_nationality || '', spouse_occupation: social.spouse_occupation || '',
      spouse_takes_marriage_allowance: !!social.spouse_takes_marriage_allowance, tax_principle: social.tax_principle || '' });
    sr.children = (social.children || []).map(c => ({ name: String(c.name || '').trim(), gender: c.gender || 'ذكر', birth_date: c.birth_date || '', added_date: c.added_date || '',
      education_or_job: String(c.education_or_job || '').trim(), study_continuation: !!c.study_continuation, id_front: attVal(c.id_front), id_back: attVal(c.id_back) })).filter(c => c.name);
    ['doc_marriage_contract', 'doc_husband_id_front', 'doc_husband_id_back', 'doc_wife_id_front', 'doc_wife_id_back'].forEach(k => { sr[k] = exSoc ? (exSoc[k] || '') : ''; });
    sr.other_docs = docs(exSoc && exSoc.other_docs);
    if (D && D.social) { ['doc_marriage_contract', 'doc_husband_id_front', 'doc_husband_id_back', 'doc_wife_id_front', 'doc_wife_id_back'].forEach(k => { sr[k] = attVal(D.social[k]); });
      sr.other_docs = docs((D.social.other_docs || []).map(d => ({ name: d.name, file: attVal(d.file) }))); }
    put('employee_social', sr);
    log(exSoc ? 'update' : 'create', 'employee_social', sr.id, `${fullName} (${no})`);
    linkCounterpart('social', sr);
    if (exSoc) tryUpdate(no, getAll('employee_job_data').find(j => j.employee_no === no), exSoc);
    tryAutoCreate(no);
    return { ok: true, notes: notes.slice(), _rels: relsOf(jr).concat(relsOf(sr)) };
  });
  if (D) { const keep = new Set(res._rels); before.filter(r => !keep.has(r)).forEach(rel => require('./attach').remove({ rel })); }   // الملفات المستبدلة أو المزالة تُحذف من القرص بعد نجاح الحفظ
  delete res._rels; return res;
}

function deleteEmployee({ jobId }) {
  need('delete', 'employee_data');
  const jd = getAll('employee_job_data').find(j => j.id === jobId); if (!jd) return { ok: false };
  if (getAll('employees').some(e => e.employee_no === jd.employee_no)) fail('لا يمكن الحذف، لوجود رواتب مسجّلة له');
  return S.tx(() => {
    del('employee_job_data', jobId);
    const so = getAll('employee_social').find(x => x.employee_no === jd.employee_no); if (so) del('employee_social', so.id);
    return { ok: true };
  });
}

// ---------- العلاوة والترفيع (فردي وجماعي) ----------
function promoPreview({ ids, kind, orderDate }) {
  const E = engine(), set = new Set(ids);
  return getAll('employee_job_data').filter(j => set.has(j.id)).map(jd => { let s = E.promoStep(jd, kind, orderDate), housed = false; if (!s.ok && s.housedTitle && kind === 'promote') { const s2 = E.promoStep(jd, kind, orderDate, { manualTitle: true }); if (s2.ok) { s = s2; housed = true; } } return { housed, hk: s.housedKind || '', id: jd.id, name: jd.full_name, title0: jd.job_title || '', g0: jd.job_grade || '', s0: jd.job_stage || '', g1: s.ok ? s.upd.job_grade : '', s1: s.ok ? s.upd.job_stage : '', from: `${jd.job_grade}/${jd.job_stage}`, ok: s.ok, why: s.why || '', to: s.ok ? `${s.upd.job_grade}/${s.upd.job_stage}` : '', title: s.ok && kind === 'promote' ? (E.nextJobTitle(jd.job_title, s.upd.job_grade).title || '') : '', titleOpts: s.ok && kind === 'promote' ? Object.assign(E.titleOptions(jd.job_title, s.upd.job_grade), housed ? { manual: true, suggested: null } : {}) : null }; });
}
async function commitPromo(results) {
  if (!results.length) return;
  const month = results[0].month;
  const by = new Map(getAll('salary_changes').filter(c => c.payroll_month === month).map(c => [c.employee_no, c]));
  const E = engine(), prs = results.filter(r => r.updatedPr).map(r => r.updatedPr), chs = results.map(r => E.mergeChangeRecord(by.get(r.no), r));
  if (prs.length) putMany('employees', prs);
  putMany('salary_changes', chs);
}
async function promoApply({ ids, kind, orderNo, orderDate, arrears, chosen }) {
  need('edit', 'employee_data');
  const E = engine(), set = new Set(ids), soBy = new Map(getAll('employee_social').map(s => [s.employee_no, s]));
  const rows = getAll('employee_job_data').filter(j => set.has(j.id)).map(jd => { let step = E.promoStep(jd, kind, orderDate); const c = chosen && Object.prototype.hasOwnProperty.call(chosen, jd.id) ? String(chosen[jd.id] || '').trim() : ''; if (!step.ok && step.housedTitle && kind === 'promote' && c && c !== jd.job_title) step = E.promoStep(jd, kind, orderDate, { manualTitle: true }); return { jd, step }; }).filter(r => r.step.ok);
  if (!rows.length) fail('لا يوجد موظف مستحق من بين المحددين');
  const results = [], upds = [];
  for (const r of rows) {
    const arr = arrears && arrears[r.jd.id] ? { from: arrears[r.jd.id] } : null;
    results.push(await E.applyPromoToEmployee(r.jd, r.step.upd, soBy.get(r.jd.employee_no) || null, kind, orderNo, orderDate, arr, chosen && Object.prototype.hasOwnProperty.call(chosen, r.jd.id) ? chosen[r.jd.id] : undefined)); upds.push(r.step.upd);
  }
  S.tx(() => {
    if (ids.length === 1) {   // الفردي: مثل نافذة الترفيع القديمة
      put('employee_job_data', upds[0]);
      const jd = rows[0].jd, res = results[0];
      log('update', 'employee_job_data', upds[0].id, `${E.promoReasonText(kind, orderNo, orderDate)}: ${res.oldBase} → ${res.newBase} (${jd.job_grade}/${jd.job_stage} → ${upds[0].job_grade}/${upds[0].job_stage})`);
      commitPromoSync(results);
    } else {
      putMany('employee_job_data', upds);
      commitPromoSync(results);
      log('update', 'employee_job_data', '', `${E.promoReasonText(kind, orderNo, orderDate)} — تطبيق جماعي: ${upds.length}`);
    }
  });
  const have = new Set(getAll('employees').filter(e => e.payroll_month === E.month).map(e => e.employee_no));
  return { ok: true, n: upds.length, arrears: results.reduce((a, r) => a + (r.arrearsAmount || 0), 0), noPay: results.filter(r => !have.has(r.no)).length,
    titles: results.filter(r => r.titleInfo).map(r => ({ name: r.name, from: r.titleInfo.from, to: r.titleInfo.to, manual: r.titleInfo.manual, why: r.titleInfo.why, changes: r.titleInfo.changes || [] })) };
}
function commitPromoSync(results) {
  const month = results[0].month;
  const by = new Map(getAll('salary_changes').filter(c => c.payroll_month === month).map(c => [c.employee_no, c]));
  const E = engine(), prs = results.filter(r => r.updatedPr).map(r => r.updatedPr), chs = results.map(r => E.mergeChangeRecord(by.get(r.no), r));
  if (prs.length) putMany('employees', prs);
  putMany('salary_changes', chs);
}

// ---------- العناوين الوظيفية ----------
function titlesList() {
  const E = engine(), month = E.month, cnt = {};
  getAll('employees').filter(e => e.payroll_month === month).forEach(e => { const k = e.job_title || ''; cnt[k] = (cnt[k] || 0) + 1; });
  const list = E.collectAllJobTitles().sort((a, b) => (E.jobGradeRank(a.grade) - E.jobGradeRank(b.grade)) || ((a._stageMin == null ? 999 : a._stageMin) - (b._stageMin == null ? 999 : b._stageMin)) || String(a.name || '').localeCompare(String(b.name || ''), 'ar'));
  return { list: list.map(j => ({ ...j, count: cnt[j.name] || 0 })), grades: gradeList(E),
    canAdd: can('payroll', 'add', 'job_titles_mgmt'), canEdit: can('payroll', 'edit', 'job_titles_mgmt'), canDelete: can('payroll', 'delete', 'job_titles_mgmt') };
}
function gradeList(E) { const gs = E.sortedScaleGrades(E.scale || {}); ['خاصة ( أ )', 'خاصة ( ب )'].forEach(s => { if (!gs.includes(s)) gs.push(s); }); return gs; }
function hideOfficial(name, hidden) {
  if (ref('payroll_job_titles.json').some(o => o.title === name) && !hidden.includes(name)) { hidden.push(name); put('settings', { key: 'hidden_official_job_titles', value: hidden }); }
}
function titleSave({ id, prefillName, name, grade }) {
  need(id != null ? 'edit' : 'add', 'job_titles_mgmt');
  name = String(name || '').trim(); if (!name || !grade) fail('العنوان والدرجة مطلوبان');
  return S.tx(() => {
    const existing = id != null ? getAll('job_titles').find(j => j.id === id) : null;
    const rec = existing ? { ...existing } : {}, oldName = (existing ? existing.name : prefillName) || '';
    rec.name = name; rec.grade = grade;
    put('job_titles', rec);
    if (oldName && oldName !== name) {
      getAll('employee_job_data').filter(x => x.job_title === oldName).forEach(jd => put('employee_job_data', { ...jd, job_title: name }));
      getAll('employees').filter(x => x.job_title === oldName).forEach(e => put('employees', { ...e, job_title: name }));
      hideOfficial(oldName, setting('hidden_official_job_titles') || []);
    }
    return { ok: true };
  });
}
function titleDelete({ name, src, id }) {
  need('delete', 'job_titles_mgmt');
  if (getAll('employees').some(e => e.job_title === name) || getAll('employee_job_data').some(x => x.job_title === name)) fail('لا يمكن الحذف، لوجود موظفين يحملون هذا العنوان');
  return S.tx(() => {
    if (src === 'custom') del('job_titles', id);
    hideOfficial(name, setting('hidden_official_job_titles') || []);
    log('delete', 'job_titles', name, name);
    return { ok: true };
  });
}

// ---------- قائمة بيانات الموظف ----------
function empList() {
  const E = engine(), month = E.month, emps = getAll('employees'), soBy = new Map(getAll('employee_social').map(s => [s.employee_no, s]));
  const byNo = new Map(); emps.forEach(e => { if (!byNo.has(e.employee_no)) byNo.set(e.employee_no, []); byNo.get(e.employee_no).push(e); });
  const ctr = st.program === 'contract';
  const jf = [['الآيبان', 'iban'], ['التحصيل الدراسي', 'education_level'], ['العنوان الوظيفي', 'job_title'], ['الموقع الجغرافي', 'location_classification'],
    ...(ctr ? [['نوع العقد', 'contract_type'], ['راتب العقد', 'contract_salary'], ['بداية العقد', 'contract_start'], ['نهاية العقد', 'contract_end']] : [['الدرجة', 'job_grade'], ['المرحلة', 'job_stage']])];
  const sf = [['الجنس', 'gender'], ['الحالة الزوجية', 'marital_status'], ['مبدأ الضريبة', 'tax_principle']];
  const filled = (r, k) => !!r && (k === 'contract_salary' ? E.contractBaseSalary(r) > 0 : r[k] !== undefined && r[k] !== null && String(r[k]).trim() !== '');
  const order = (setting('emp_custom_order') || []).map(String);
  const due = new Map(E.checkPromotionEligibility().map(d => [d.id, d]));
  const rows = getAll('employee_job_data').map(j => {
    const so = soBy.get(j.employee_no) || {}, recs = (byNo.get(j.employee_no) || []).slice().sort((a, b) => String(a.payroll_month).localeCompare(String(b.payroll_month)));
    const cur = recs.find(e => e.payroll_month === month), last = recs[recs.length - 1];
    const miss = [...jf.filter(f => !filled(j, f[1])), ...sf.filter(f => !filled(soBy.get(j.employee_no), f[1]))].map(f => f[0]);
    const d = due.get(j.id);
    return { id: j.id, socialId: so.id, no: j.employee_no, name: j.full_name, edu: j.education_level || '', gender: so.gender || '', marital: so.marital_status || '',
      kids: (so.children || []).length, phone: so.phone || '', grade: j.job_grade || '', stage: j.job_stage || '', title: j.job_title || '', iban: j.iban || '',
      ctype: j.contract_type || '', csalary: ctr ? E.contractBaseSalary(j) : 0, cend: j.contract_end || '', cstart: j.contract_start || '', cno: j.contract_no || '', loc: j.location_classification || '', pos: j.position || '', tax: so.tax_principle || '', mdate: so.marital_date || '', socc: so.spouse_occupation || '', snat: so.spouse_nationality || '',
      net: cur ? E.computeEmployeeCalc(cur).netSalary : null, lastNet: !cur && last ? E.computeEmployeeCalc(last).netSalary : null, lastMonth: !cur && last ? last.payroll_month : '',
      months: recs.map(r => r.payroll_month), miss, pct: Math.round((jf.length + sf.length - miss.length) * 100 / (jf.length + sf.length)),
      raiseDue: !!(d && d.raiseDue), promoDue: !!(d && d.promoDue), ord: order.indexOf(String(j.employee_no)) };
  });
  return { rows, month, canAdd: can('payroll', 'add', 'employee_data'), canEdit: can('payroll', 'edit', 'employee_data'), canDelete: can('payroll', 'delete', 'employee_data') };
}
function empGet({ jobId }) {
  const E = engine(), jd = jobId != null ? getAll('employee_job_data').find(j => j.id === jobId) : null;
  const so = jd ? getAll('employee_social').find(s => s.employee_no === jd.employee_no) : null;
  const ct = S.get('settings', 'contract_types'), banks = S.getAll('bank_accounts');
  const att = r => r ? Object.keys(r).filter(k => /^doc_/.test(k) && r[k]).length + (r.other_docs || []).filter(d => d.file).length + (r.photo ? 1 : 0) + (r.children || []).filter(c => c.id_front || c.id_back).length : 0;
  return { job: jd, social: so, attachments: att(jd) + att(so), grades: gradeList(E), scale: E.scale || {}, officialTitles: st.program === 'contract' ? [] : ref('payroll_job_titles.json').map(x => ({ t: x.title, g: x.grade })),
    customTitles: getAll('job_titles').map(x => ({ t: x.name, g: x.grade })), positions: E.settings().position_rates || [], locations: E.LOCATION_CLASSIFICATIONS.map(c => ({ key: c.key, label: c.label, amount: E.computeLocationAllowance(c.key) })),
    taxPrinciples: E.TAX_PRINCIPLES, education: E.EDUCATION_LEVELS, contractTypes: ct && Array.isArray(ct.value) ? ct.value : [],
    banks: (banks.filter(a => a.is_domiciliation).length ? banks.filter(a => a.is_domiciliation) : banks).map(a => ({ id: a.id, name: (a.bank_name || '') + (a.account_name ? ' — ' + a.account_name : '') })),
    history: jd ? E.computeSalaryHistory(jd.employee_no) : null };
}

// ---------- سلم الرواتب ----------
function scaleDiffs(o, n) {
  const E = RwbCalc(), diffs = []; o = o || {}; n = n || {};
  Object.keys(n).forEach(g => { if (!o[g]) diffs.push(`＋ درجة ${g} (${n[g].length} مراحل)`); });
  Object.keys(o).forEach(g => { if (!n[g]) diffs.push(`－ حذف الدرجة ${g}`); });
  Object.keys(n).forEach(g => { if (o[g]) { const len = Math.max(o[g].length, n[g].length); for (let i = 0; i < len; i++) if (o[g][i] !== n[g][i]) diffs.push(`الدرجة ${g}/المرحلة ${i + 1}: ${o[g][i] == null ? '—' : E.fmt(o[g][i])} ← ${n[g][i] == null ? '—' : E.fmt(n[g][i])}`); } });
  return diffs;
}
function scaleLog(action, before, after) {
  const diffs = scaleDiffs(before, after), log = setting('payroll_salary_scale_log') || [];
  log.unshift({ at: now(), by: st.user ? (st.user.full_name || st.user.username) : '', action, diffs: diffs.slice(0, 60), more: Math.max(0, diffs.length - 60) });
  put('settings', { key: 'payroll_salary_scale_log', value: log.slice(0, 200) });
}
function sealScale(scale, by, action) {
  const E = RwbCalc();
  put('settings', { key: 'payroll_salary_scale_seal', value: { hash: E.scaleHash(scale), by: by || (st.user && st.user.username) || 'system', at: now(), action: action || '' } });
  put('settings', { key: 'payroll_salary_scale_backup', value: scale });
}
async function authorize(password) {
  if (!can('payroll', 'edit', 'salary_scale_mgmt')) fail('هذا الإجراء مقصور على المدير');
  const u = S.get('users', st.user.id);
  if (!u || !(await verifyPassword(u.password_hash, password || ''))) fail('كلمة المرور غير صحيحة');
}
function scaleInfo() {
  const E = engine(), g = E.guard.scale;
  return { scale: E.scale || {}, grades: E.sortedScaleGrades(E.scale || {}), status: g.status, recovered: !!g.recovered, seal: setting('payroll_salary_scale_seal'), canEdit: can('payroll', 'edit', 'salary_scale_mgmt'),
    log: setting('payroll_salary_scale_log') || [], custom: !!setting('payroll_salary_scale_custom'), promoYears: setting('payroll_promo_years') || {}, promoDefault: E.PROMO_YEARS_DEFAULT };
}
async function scaleOp({ op, password, scale, years }) {
  await authorize(password);
  const E = engine(), cur = E.scale;
  return S.tx(() => {
    if (op === 'save') { put('settings', { key: 'payroll_salary_scale_custom', value: scale }); scaleLog('save', cur, scale); sealScale(scale, null, 'save'); }
    else if (op === 'reset') { const off = ref('payroll_salary_scale.json'); del('settings', 'payroll_salary_scale_custom'); scaleLog('reset', cur, off); sealScale(off, null, 'reset'); }
    else if (op === 'restore') {
      const bk = setting('payroll_salary_scale_backup'), seal = setting('payroll_salary_scale_seal');
      if (!bk || !seal || E.scaleHash(bk) !== seal.hash) fail('لا توجد نسخة معتمدة سليمة');
      put('settings', { key: 'payroll_salary_scale_custom', value: bk }); scaleLog('restore', E.guard.scale.scale, bk); sealScale(bk, null, 'restore');
    } else if (op === 'promoYears') {   // سنوات الترفيع لكل درجة (لا تغيّر مبالغ السلم)
      const before = setting('payroll_promo_years') || {}, after = {};
      Object.entries(years || {}).forEach(([g, v]) => { const n = Math.round(Number(v)); if (n > 0 && n <= 20) after[g] = n; });
      put('settings', { key: 'payroll_promo_years', value: after });
      const diffs = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(g => (before[g] || E.PROMO_YEARS_DEFAULT) !== (after[g] || E.PROMO_YEARS_DEFAULT)).map(g => `سنوات ترفيع الدرجة ${g}: ${before[g] || E.PROMO_YEARS_DEFAULT} ← ${after[g] || E.PROMO_YEARS_DEFAULT}`);
      const lg = setting('payroll_salary_scale_log') || [];
      lg.unshift({ at: now(), by: st.user ? (st.user.full_name || st.user.username) : '', action: 'promo_years', diffs, more: 0 });
      put('settings', { key: 'payroll_salary_scale_log', value: lg.slice(0, 200) });
      return { ok: true };
    } else if (op === 'accept') {
      const vals = setting('payroll_salary_scale_custom') || ref('payroll_salary_scale.json');
      put('settings', { key: 'payroll_salary_scale_custom', value: vals }); scaleLog('accept_external', cur, vals); sealScale(vals, null, 'accept_external');
    }
    return { ok: true };
  });
}
// تحديث الرواتب الاسمية للشهر النشط بعد تعديل السلم (openScaleRefreshModal)
function scaleRefreshRows(E) {
  const month = E.month, jdBy = new Map(getAll('employee_job_data').map(j => [j.employee_no, j])), soBy = new Map(getAll('employee_social').map(x => [x.employee_no, x]));
  const rows = [];
  getAll('employees').filter(e => e.payroll_month === month).forEach(pr => {
    const jd = jdBy.get(pr.employee_no), so = soBy.get(pr.employee_no);
    if (!jd || !so || jd.position_only) return;
    const nominal = E.nominalFromJobData(jd); if (!nominal) return;
    const cur = (Number(pr.base_salary) || 0) - (Number(pr.arrears_in_base) || 0);
    if (Math.abs(nominal - cur) <= 0.5) return;
    const upd = E.payrollUpdateFor(pr, jd, so, jd, so, cur); if (!upd) return;
    rows.push({ pr, upd, jd, cur, nominal, oldNet: E.computeEmployeeCalc(pr).netSalary, newNet: E.computeEmployeeCalc(upd).netSalary });
  });
  return rows;
}
function scaleRefreshPreview() { const E = engine(); return { month: E.month, rows: scaleRefreshRows(E).map(r => ({ name: r.jd.full_name, cur: r.cur, nominal: r.nominal })) }; }
function scaleRefreshApply() {
  need('edit', 'salary_scale_mgmt');
  const E = engine(), month = E.month, rows = scaleRefreshRows(E), t0 = now(), by = st.user ? st.user.username : '';
  if (!rows.length) return { ok: true, n: 0 };
  S.tx(() => {
    commitPromoSync(rows.map(r => ({ no: r.pr.employee_no, name: r.jd.full_name || '', month, oldNet: r.oldNet, newNet: r.newNet, updatedPr: r.upd,
      entry: { reason: 'تحديث الراتب الاسمي بعد تعديل سلم الرواتب', notes: '', kind: 'scale', changed_by: by, changed_at: t0 } })));
    log('update', 'employees', '', `تحديث الراتب الاسمي بعد تعديل سلم الرواتب: ${rows.length}`);
  });
  return { ok: true, n: rows.length };
}

// ---------- جداول الضريبة ----------
function sealTax(tables, action) {
  const E = RwbCalc();
  put('settings', { key: 'payroll_tax_tables_seal', value: { hash: E.taxHash(tables), by: (st.user && st.user.username) || 'system', at: now(), action: action || '' } });
  put('settings', { key: 'payroll_tax_tables_backup', value: tables });
}
function taxLog(action, diffs) {
  const log = setting('payroll_tax_tables_log') || [];
  log.unshift({ at: now(), by: st.user ? (st.user.full_name || st.user.username) : '', action, diffs: (diffs || []).slice(0, 60), more: 0 });
  put('settings', { key: 'payroll_tax_tables_log', value: log.slice(0, 300) });
}
function taxInfo() {
  const E = engine(), g = E.guard.tax, official = ref('payroll_tax_tables.json');
  return { tables: E.tax, official, status: g.status, recovered: !!g.recovered, seal: setting('payroll_tax_tables_seal'), canEdit: can('payroll', 'edit', 'tax_tables_mgmt'),
    isCustom: E.taxValid(official) && E.taxHash(E.tax) !== E.TAXT_OFFICIAL_HASH, principles: E.TAX_PRINCIPLES, log: setting('payroll_tax_tables_log') || [] };
}
async function taxOp({ op, password, table, row, col, value }) {
  await authorize(password);
  const E = engine(), official = ref('payroll_tax_tables.json');
  return S.tx(() => {
    if (op === 'edit') {
      const nt = JSON.parse(JSON.stringify(E.tax)), old = nt[table].brackets[row][col], n = Math.round(Number(value));
      if (!isFinite(n) || n < 0) fail('الرقم غير صحيح');
      if (n === old) return { ok: true };
      nt[table].brackets[row][col] = n;
      const cols = table === 'table1' ? ['single', 0, 1, 2, 3, 4, 5, 6, 7, 8] : [0, 1, 2, 3, 4, 5, 6, 7, 8], c = cols[col];
      const label = `الجدول ${table.replace('table', '')} / ${E.fmt(nt[table].min + row * nt[table].step)} / ${c === 'single' ? 'أعزب' : String(c)}`;
      put('settings', { key: 'payroll_tax_tables_custom', value: nt }); taxLog('edit', [`${label}: ${E.fmt(old)} ← ${E.fmt(n)}`]); sealTax(nt, 'edit');
    } else if (op === 'reset') { del('settings', 'payroll_tax_tables_custom'); taxLog('reset', []); sealTax(official, 'reset'); }
    else if (op === 'restore') {
      const bk = setting('payroll_tax_tables_backup'), seal = setting('payroll_tax_tables_seal');
      const use = (bk && E.taxValid(bk) && (E.taxHash(bk) === (seal && seal.hash) || E.taxHash(bk) === E.TAXT_OFFICIAL_HASH)) ? bk : (E.taxHash(official) === E.TAXT_OFFICIAL_HASH ? official : null);
      if (!use) fail('لا توجد نسخة معتمدة سليمة');
      if (E.taxHash(use) === E.TAXT_OFFICIAL_HASH) del('settings', 'payroll_tax_tables_custom'); else put('settings', { key: 'payroll_tax_tables_custom', value: use });
      taxLog('restore', []); sealTax(use, 'restore');
    } else if (op === 'accept') {
      const tc = setting('payroll_tax_tables_custom'), vals = tc && tc.table1 ? tc : official;
      if (!E.taxValid(vals)) fail('الجداول غير صالحة');
      put('settings', { key: 'payroll_tax_tables_custom', value: vals }); taxLog('accept_external', []); sealTax(vals, 'accept_external');
    }
    return { ok: true };
  });
}

module.exports = { lib: () => ({ st, ns, nsKey, put, putMany, del, getAll, getRaw, setting, log, engine, can, need, fail, monthBlocked, activeMonth, lockedMonths, isManager, ref, tryAutoCreate, commitPromoSync }), init, engine, ensureSeals, syncAll, saveEmployee, deleteEmployee, promoPreview, promoApply, titlesList, titleSave, titleDelete, empList, empGet,
  scaleInfo, scaleOp, scaleRefreshPreview, scaleRefreshApply, taxInfo, taxOp, can, _test: { put, putMany, del, log, tryAutoCreate, tryUpdate, linkCounterpart, commitPromo } };
