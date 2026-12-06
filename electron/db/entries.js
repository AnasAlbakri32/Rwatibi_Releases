// القيود والحسابات المصرفية والتوطين وتشفير الرواتب: كل عملية كتابة بنفس تسلسل البرنامج القديم
const S = require('./store');
const Dm = require('./domain');
let L;
const lib = () => (L = L || Dm.lib());
const now = () => new Date().toISOString();
const user = () => (lib().st.user ? lib().st.user.username : '');
const NAMES = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const ENC_NAMES = ['كانون الثاني', 'شباط', 'اذار', 'نيسان', 'ايار', 'حزيران', 'تموز', 'آب', 'ايلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const ML = m => { if (!m) return ''; const [y, mo] = m.split('-'); return `${+mo} - ${NAMES[+mo - 1]} ${y}`; };
const fail = m => Dm.lib().fail(m);
const canA = a => lib().can('accounts', a, 'bank_accounts_mgmt');
const canJ = a => lib().can('journal', a, 'journal_daily');
const needJ = a => { if (!canJ(a)) fail('لا تملك صلاحية لهذا الإجراء'); };
const needA = a => { if (!canA(a)) fail('لا تملك صلاحية لهذا الإجراء'); };
const banks = () => S.getAll('bank_accounts');
const setting = k => { const r = S.get('settings', k); return r ? r.value : null; };

// ---------- الحسابات المصرفية ----------
function bankList() {
  const jobs = lib().getAll('employee_job_data'), cnt = {};
  jobs.forEach(j => { if (j.salary_bank_id) cnt[Number(j.salary_bank_id)] = (cnt[Number(j.salary_bank_id)] || 0) + 1; });
  return { list: banks(), def: setting('default_bank_account_id') ? Number(setting('default_bank_account_id')) : null, counts: cnt, unassigned: jobs.filter(j => !j.salary_bank_id).length,
    canAdd: canA('add'), canEdit: canA('edit'), canDelete: canA('delete'), canDomic: lib().can('payroll', 'edit', 'domic_accounts_mgmt') || canA('edit') };
}
// openBankAccountModal (حساب صرف) و openDomicAccountModal (حساب توطين)
function bankSave({ id, a }) {
  const { put, log } = lib(), ex = id != null ? banks().find(b => b.id === id) : null; needA(ex ? 'edit' : 'add');
  const domic = ex ? !!ex.is_domiciliation : !!a.domic;
  if (!String(a.bank_name || '').trim() || !String(a.account_name || '').trim()) fail('اسم المصرف واسم الحساب مطلوبان');
  const rec = ex ? { ...ex } : {};
  if (domic) {
    const bic = String(a.receiver_bic || '').trim().toUpperCase();
    if (!/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic)) fail('يجب أن يتكون رمز BIC من 8 أو 11 حرفاً/رقماً مثل RAFIIQBA');
    if (!String(a.details_of_charges || '').trim()) fail('يُرجى اختيار تفاصيل الرسوم');
    Object.assign(rec, { bank_name: a.bank_name.trim(), branch_name: (a.branch_name || '').trim(), branch_no: (a.branch_no || '').trim(), customer_name: (a.customer_name || '').trim(),
      account_name: a.account_name.trim(), account_no: (a.account_no || '').trim(), details_of_charges: a.details_of_charges, receiver_bic: bic, is_domiciliation: true });
    delete rec.iban;
  } else {
    Object.assign(rec, { bank_name: a.bank_name.trim(), branch_name: (a.branch_name || '').trim(), branch_no: (a.branch_no || '').trim(), customer_name: (a.customer_name || '').trim(),
      account_name: a.account_name.trim(), account_no: (a.account_no || '').trim() });
    rec.iban = String(a.iban || '').replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    rec.is_domiciliation = false;
  }
  return S.tx(() => { put('bank_accounts', rec); log(ex ? 'update' : 'create', 'bank_accounts', rec.id, `${rec.bank_name} — ${rec.account_name}`); return { ok: true }; });
}
function bankDelete({ id }) { needA('delete'); lib().del('bank_accounts', id); return { ok: true }; }
function bankDefault({ id }) { const cur = setting('default_bank_account_id'); lib().put('settings', { key: 'default_bank_account_id', value: Number(cur) === id ? null : id }); return { ok: true }; }
// لوحة التوطين: ربط الموظفين بحساب توطين أو فكّهم عنه
function domicAssign({ ids, accId, undo }) {
  const { getAll, putMany, log } = lib(), acc = accId ? banks().find(a => a.id === accId) : null;
  const recs = getAll('employee_job_data').filter(j => ids.includes(j.id)); if (!recs.length) return { n: 0 };
  return S.tx(() => {
    putMany('employee_job_data', recs.map(j => Object.assign({}, j, { salary_bank_id: accId || null })));
    if (!undo) {
      if (acc) log('update', 'employee_job_data', '', `توطين بالسحب: ${recs.length} → ${acc.bank_name}`);
      else { const from = banks().find(a => a.id === Number(recs[0].salary_bank_id)); log('update', 'employee_job_data', '', `إزالة من حساب التوطين: ${recs.length} ← ${from ? from.bank_name : ''}`); }
    }
    return { n: recs.length };
  });
}
function domicPeople() {
  const { getAll, engine } = lib(), E = engine(), pay = new Map(getAll('employees').filter(e => e.payroll_month === E.month).map(e => [String(e.employee_no), e]));
  const soc = new Map(getAll('employee_social').map(s => [s.employee_no, s]));
  return { month: E.month, list: getAll('employee_job_data').map(j => { const e = pay.get(String(j.employee_no)), so = soc.get(j.employee_no) || {};
    return { id: j.id, no: j.employee_no, name: j.full_name || '', title: j.job_title || '', edu: j.education_level || '', grade: j.job_grade || '', iban: j.iban || '', acc: j.salary_bank_id ? Number(j.salary_bank_id) : null,
      net: e ? E.computeEmployeeCalc(e).netSalary : null, gender: so.gender || '', marital: so.marital_status || '', kids: (so.children || []).length }; }) };
}

// ---------- القيود ----------
function journalList() {
  const list = lib().getAll('journal_entries').sort((a, b) => new Date(b.date) - new Date(a.date) || b.id - a.id);
  return { list, accounts: S.getAll('accounts').map(a => ({ code: String(a.code), name: a.name_ar || '', leaf: !!a.is_leaf, parent: a.parent == null ? '' : String(a.parent) })),
    org: { org: setting('org_name') || '', region: setting('accounting_region') || '', directorate: setting('directorate_name') || '', logo: setting('app_logo') || '' }, canAdd: canJ('add'), canEdit: canJ('edit'), canDelete: canJ('delete') };
}
// openJournalEntryModal → حفظ
function journalSave({ id, e, prefill }) {
  const { getAll, put, log } = lib(), ex = id != null ? getAll('journal_entries').find(x => x.id === id) : null; needJ(ex ? 'edit' : 'add');
  if (!e.date || !String(e.description || '').trim()) fail('التاريخ والبيان مطلوبان');
  const lines = (e.lines || []).filter(l => l.account && Number(l.amount) > 0).map(l => ({ account: String(l.account).trim(), side: l.side === 'credit' ? 'credit' : 'debit', amount: Math.round(Number(l.amount) * 1000) / 1000 }));
  if (!lines.length) fail('يُرجى إضافة سطر واحد على الأقل');
  const td = Math.round(lines.filter(l => l.side === 'debit').reduce((s, l) => s + l.amount, 0)), tc = Math.round(lines.filter(l => l.side === 'credit').reduce((s, l) => s + l.amount, 0));
  if (Math.abs(td - tc) > 0.001) fail('القيد غير متوازن');
  return S.tx(() => {
    const entry = ex ? { ...ex } : { created_at: now(), created_by: user() };
    Object.assign(entry, { type: 'daily', date: e.date, description: e.description.trim(), doc_no: (e.doc_no || '').trim(), party_name: (e.party_name || '').trim(), notes: (e.notes || '').trim(), lines });
    if (prefill && prefill.entry_kind) entry.entry_kind = prefill.entry_kind;
    if (prefill && prefill.accrual_month) entry.accrual_month = prefill.accrual_month;
    if (!ex) { const r = S.get('settings', 'counter_daily') || { key: 'counter_daily', value: 0 }; r.value = (Number(r.value) || 0) + 1; put('settings', r); entry.entry_no = `JV-${String(r.value).padStart(4, '0')}`; }
    put('journal_entries', entry);
    log(ex ? 'update' : 'create', 'journal_entries', entry.id, `قيد الاستحقاق ${entry.entry_no || ('#' + entry.id)}`, entry);
    return { ok: true, entry_no: entry.entry_no };
  });
}
function journalDelete({ id }) {
  needJ('delete'); const { getAll, del, log } = lib(), entry = getAll('journal_entries').find(x => x.id === id);
  return S.tx(() => { del('journal_entries', id); log('delete', 'journal_entries', id, entry ? `قيد الاستحقاق ${entry.entry_no || ('#' + id)}` : `#${id}`, entry || null); return { ok: true }; });
}
// إعدادات قيد الاستحقاق (accrRender → حفظ التوزيع)
function accrSave({ map }) {
  const { put, log, engine, need } = lib(); need('edit', 'journal_settings');
  const s = Object.assign({}, engine().settings(), { accr_map: map });
  return S.tx(() => { put('settings', { key: 'payroll_calc_settings', value: s }); log('update', 'settings', 'payroll_calc_settings', 'إعدادات قيد الاستحقاق'); return { ok: true }; });
}

// ---------- تشفير الرواتب ----------
function nameWords(name) {
  const raw = String(name == null ? '' : name).trim().replace(/\s+/g, ' ').split(' ').filter(Boolean), PRE = new Set(['عبد', 'ابو', 'أبو', 'أبي', 'ابي', 'ام', 'أم']), SUF = /^(الله|الدين|الاسلام|الإسلام|الهادي)$/, out = [];
  for (let i = 0; i < raw.length; i++) { let w = raw[i]; if (PRE.has(w) && i + 1 < raw.length) w += ' ' + raw[++i]; else if (out.length && SUF.test(w)) { out[out.length - 1] += ' ' + w; continue; } out.push(w); }
  return out;
}
const triple = n => nameWords(n).slice(0, 3).join(' ');
const ibanRaw = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6F0)).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const HEADER = ['Reference', 'Value Date', 'Payer Name', 'Payer Account', 'Amount', 'Currency', 'Receiver BIC', 'Beneficiary Name', 'Beneficiary Account', 'Remittance Information', 'Details of Charges'];
// rwbSyncEmpIbansFromJobData: آيبان البيانات الوظيفية هو المرجع
function syncIbans(month) {
  const { getAll, putMany } = lib(), jm = new Map();
  getAll('employee_job_data').forEach(j => { const v = ibanRaw(j.iban || ''); if (v) jm.set(String(j.employee_no).trim(), v); });
  const upd = [];
  getAll('employees').forEach(e => { const v = jm.get(String(e.employee_no).trim()); if (!v) return; const cur = ibanRaw(e.iban || ''); if (cur !== v && ((month && e.payroll_month === month) || !cur)) { e.iban = v; upd.push(e); } });
  if (upd.length) putMany('employees', upd);
  return upd.length;
}
function validate(list, E) {
  const issues = [], seenNo = new Map(), seenIb = new Map(), push = (emp, field, message) => issues.push({ id: emp.id, no: emp.employee_no || '', name: emp.full_name || '', iban: emp.iban || '', net: E.computeEmployeeCalc(emp).netSalary, field, message });
  list.forEach(emp => {
    const c = E.computeEmployeeCalc(emp);
    if (!emp.employee_no) push(emp, 'employee_no', 'الرقم الوظيفي مفقود');
    if (!emp.full_name) push(emp, 'full_name', 'الاسم الكامل مفقود');
    if (!emp.iban) push(emp, 'iban', 'رقم الايبان مفقود');
    { const n = triple(emp.full_name).length; if (n > 32) push(emp, 'full_name', `عدد أحرف الاسم ${n} (الحد الأقصى 32 حرفاً مع المسافات — نظام التوطين لا يقبل اسماً أطول)`); }
    if (!c.netSalary || c.netSalary <= 0) push(emp, 'net_salary', 'صافي الراتب صفر أو غير صحيح');
    if (emp.employee_no) { if (seenNo.has(emp.employee_no)) push(emp, 'employee_no', `رقم وظيفي مكرَّر (مطابق لموظف: ${seenNo.get(emp.employee_no)})`); else seenNo.set(emp.employee_no, emp.full_name); }
    if (emp.iban) { if (!seenIb.has(emp.iban)) seenIb.set(emp.iban, []); seenIb.get(emp.iban).push(emp); }
  });
  seenIb.forEach(emps => { if (emps.length > 1) emps.forEach(emp => push(emp, 'iban', `رقم ايبان مكرَّر مع: ${emps.map(e => e.full_name).join('، ')} — قد يُحوَّل الراتب لحساب خاطئ`)); });
  return issues;
}
function encInfo() {
  const { getAll, put, engine, can } = lib(), E = engine();
  syncIbans(E.month);
  // ترحيل لمرة واحدة: BIC القديم الثابت ينتقل لحسابات التوطين اللي ما بيها
  const ob = setting('payroll_encoding_bic'), od = setting('payroll_encoding_details_of_charges');
  if (ob) banks().filter(x => x.is_domiciliation && !x.receiver_bic).forEach(a => { a.receiver_bic = ob; a.details_of_charges = od || 'SLEV'; put('bank_accounts', a); });
  const emps = getAll('employees'), months = [...new Set(emps.map(e => e.payroll_month).filter(Boolean).concat([E.month]))].sort().reverse();
  const jobs = getAll('employee_job_data'), jm = new Map(jobs.map(j => [j.employee_no, j]));
  const by = {}; months.forEach(m => { by[m] = []; }); emps.forEach(e => { if (by[e.payroll_month]) by[e.payroll_month].push({ no: e.employee_no, acc: (b => b ? Number(b) : null)(((e.pf && e.pf.job && e.pf.job.salary_bank_id) || (jm.get(e.employee_no) || {}).salary_bank_id)), net: E.computeEmployeeCalc(e).netSalary }); });
  return { month: E.month, months, by, banks: banks(), region: setting('accounting_region') || '', anyAssigned: jobs.some(j => j.salary_bank_id),
    log: getAll('payroll_encoding_log').sort((a, b) => (b.generated_at || '').localeCompare(a.generated_at || '')), canAdd: can('payroll', 'add', 'payroll_encoding'), canDelete: can('payroll', 'delete', 'payroll_encoding'), manager: lib().isManager() };
}
// يحضّر ملفات التشفير (ملف لكل مصرف توطين) مع فحص الجاهزية — نفس encodingEmployeesForBank و buildPayrollEncodingRows
function encPrepare({ month, payerId, domic, inclUn, fileDate, sync }) {
  const { getAll, engine } = lib(); if (sync) syncIbans(month);
  const E = engine(), B = banks(), account = B.find(a => a.id === Number(payerId));
  let targets;
  if (domic === 'all') { const byBank = new Map(); B.filter(a => a.is_domiciliation).forEach(a => { const k = String(a.bank_name || '').trim(); if (!byBank.has(k) || (!byBank.get(k).receiver_bic && a.receiver_bic)) byBank.set(k, a); }); targets = [...byBank.values()]; }
  else { const d = B.find(a => a.id === Number(domic)); targets = d ? [d] : []; }
  const bankOf = id => { const a = B.find(x => x.id === Number(id)); return a ? String(a.bank_name || '').trim() : ''; };
  const jm = new Map(getAll('employee_job_data').map(j => [j.employee_no, j])), all = getAll('employees').filter(e => e.payroll_month === month);
  const forBank = (da, incl) => { const t = String(da ? da.bank_name : ((account && account.bank_name) || '')).trim(); return all.filter(e => { const jd = jm.get(e.employee_no), bid = (e.pf && e.pf.job && e.pf.job.salary_bank_id) || (jd && jd.salary_bank_id); if (!bid) return !!incl; return bankOf(bid) === t; }); };
  const today = String(fileDate || new Date().toISOString().slice(0, 10)).replace(/-/g, ''), [, m] = month.split('-'), mn = ENC_NAMES[Number(m) - 1] || '';
  const org = setting('accounting_region') || '', payerAccount = account ? (account.iban || account.account_no || '') : '';
  const jobs = targets.map(da => {
    const list = forBank(da, domic !== 'all' && inclUn), bic = String(da.receiver_bic || '').trim(), doc = String(da.details_of_charges || '').trim() || 'SLEV';
    const rows = list.map(emp => [`${emp.employee_no || ''}-${today}`, Number(today), org, payerAccount, E.computeEmployeeCalc(emp).netSalary, 'IQD', bic, triple(emp.full_name), emp.iban || '', `راتب شهر ${mn}`, doc]);
    return { da: { id: da.id, bank_name: da.bank_name, account_name: da.account_name, receiver_bic: da.receiver_bic || '', details_of_charges: da.details_of_charges || 'SLEV' }, n: list.length, rows, issues: validate(list, E) };
  });
  return { account: account || null, total: all.length, targets: jobs.map(j => j.da), jobs: jobs.filter(j => j.n) };
}
function encGenerate(a) {
  const { put, log, need } = lib(); need('add', 'payroll_encoding');
  if (!a.month || !banks().some(b => b.id === Number(a.payerId))) fail('يُرجى اختيار الشهر والحساب الدافع');
  const r = encPrepare({ ...a, sync: true });
  if (!r.targets.length) fail('يُرجى إضافة حساب توطين (مع رمز BIC) أولاً');
  const nb = r.targets.find(d => !String(d.receiver_bic || '').trim()); if (nb) fail('يجب إدخال رمز BIC للحساب أولاً — ' + (nb.bank_name || ''));
  if (!setting('accounting_region')) fail('اسم البلدية غير محدد — يُرجى إدخاله من إعدادات البرنامج');
  if (!r.jobs.length) fail('لا يوجد موظفون موطّنة رواتبهم على هذا المصرف');
  const issues = r.jobs.flatMap(j => j.issues); if (issues.length) return { issues };
  return S.tx(() => {
    for (const j of r.jobs) {
      const rec = { payroll_month: a.month, bank_account_id: Number(a.payerId), file_content: [HEADER.join('|'), ...j.rows.map(v => v.join('|'))].join('\r\n'),
        domic_account_id: j.da.id, domic_bank_name: String(j.da.bank_name || '').trim(), unencoded_rows: j.rows, notes: '', employee_count: j.rows.length,
        total_amount: j.rows.reduce((s, v) => s + v[4], 0), generated_by: user(), generated_at: now() };
      const id = put('payroll_encoding_log', rec);
      log('create', 'payroll_encoding_log', id, `تشفير ملف الرواتب — ${ML(a.month)} — ${rec.domic_bank_name}`);
    }
    return { n: r.jobs.length };
  });
}
function encOp({ op, id, date, notes }) {
  const { getAll, put, del, log, need } = lib(), rec = getAll('payroll_encoding_log').find(r => r.id === id); if (!rec) return { ok: false };
  return S.tx(() => {
    if (op === 'delete') { need('delete', 'payroll_encoding'); del('payroll_encoding_log', id); log('delete', 'payroll_encoding_log', id, ML(rec.payroll_month), rec); return { ok: true }; }
    if (op === 'notes') { rec.notes = String(notes || '').trim(); put('payroll_encoding_log', rec); return { ok: true }; }
    if (op === 'date') { // changeEncodingFileDate
      const d8 = String(date).replace(/-/g, '');
      rec.file_content = String(rec.file_content || '').split(/\r\n|\n/).map((ln, i) => { if (i === 0 || !ln.trim()) return ln; const c = ln.split('|'); c[0] = String(c[0]).replace(/-\d{8}$/, '-' + d8); c[1] = d8; return c.join('|'); }).join('\r\n');
      if (Array.isArray(rec.unencoded_rows)) rec.unencoded_rows = rec.unencoded_rows.map(r => { const v = r.slice(); v[0] = String(v[0]).replace(/-\d{8}$/, '-' + d8); v[1] = Number(d8); return v; });
      rec.file_date = date; put('payroll_encoding_log', rec);
      log('update', 'payroll_encoding_log', rec.id, `تعديل التاريخ → ${date} — ${ML(rec.payroll_month)}`); return { ok: true };
    }
    if (op === 'burnlog') { log('create', 'payroll_encoding_log', rec.id, `نسخ ملف التشفير على وسائط تخزين — ${notes}`); return { ok: true }; }
  });
}

module.exports = { bankList, bankSave, bankDelete, bankDefault, domicAssign, domicPeople, journalList, journalSave, journalDelete, accrSave, encInfo, encPrepare, encGenerate, encOp, HEADER, ML };
