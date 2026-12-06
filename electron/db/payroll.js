// رواتب الشهر: الأشهر، النسخ من الشهر السابق، حفظ راتب الموظف، المتغيرات، الحذف والسلة، سجل التغييرات، السلف، الإعدادات، الموازنة، قفل الشهر
// كل عملية تتبع تسلسل البرنامج القديم خطوة بخطوة
const S = require('./store');
const Dm = require('./domain');
let L;
const lib = () => (L = L || Dm.lib());
const now = () => new Date().toISOString();
const NAMES = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const monthLabel = m => { if (!m) return ''; const [y, mo] = m.split('-'); const n = Number(mo); return `${n} - ${NAMES[n - 1]} ${y}`; };
const user = () => (lib().st.user ? lib().st.user.username : '');

// ---------- الأشهر ----------
function months() {
  const { getAll, activeMonth, lockedMonths, can, isManager } = lib(), by = {};
  getAll('employees').forEach(e => { const m = e.payroll_month; if (m) by[m] = (by[m] || 0) + 1; });
  return { active: activeMonth(), by, locked: lockedMonths(), canAdd: can('payroll', 'add', 'payroll_financial'), manager: isManager() };
}
function monthNet({ month }) { const { getAll, engine } = lib(), E = engine(); let n = 0; getAll('employees').filter(e => e.payroll_month === month).forEach(e => { n += E.computeEmployeeCalc(e).netSalary; }); return n; }
// setActivePayrollMonth + rwbRosterSync (النقل التلقائي للمتقاعدين والإرجاع)
function setMonth({ month, confirm }) {
  const { put } = lib();
  if (!/^\d{4}-\d{2}$/.test(month || '')) Dm.lib().fail('صيغة الشهر غير صحيحة');
  if (confirm === undefined) put('settings', { key: 'active_payroll_month', value: month });
  return roster(month, confirm);
}
function roster(month, confirm) {
  const { st, getAll, put, del, log, lockedMonths } = lib();
  if (st.program === 'daily') return { moved: 0, back: 0 };
  if (!getAll('employees').some(e => e.payroll_month === month)) return { moved: 0, back: 0 };
  return S.tx(() => {
    let moved = 0, back = 0, skipped = 0;
    for (const r of getAll('retired_employees').filter(x => x.auto_retired && (x.payroll_records_snapshot || []).some(p => p.payroll_month === month))) {
      if (getAll('employee_job_data').some(j => j.employee_no === r.employee_no)) continue;
      if (r.job_data_snapshot) put('employee_job_data', r.job_data_snapshot);
      if (r.social_data_snapshot && !getAll('employee_social').some(s => s.employee_no === r.employee_no)) put('employee_social', r.social_data_snapshot);
      (r.payroll_records_snapshot || []).forEach(p => S.put(lib().ns('employees'), JSON.parse(JSON.stringify(p))));
      del('retired_employees', r.id); back++;
    }
    const emps = getAll('employees'), last = new Map();
    emps.forEach(e => { const m = String(e.payroll_month || ''); if (!last.has(e.employee_no) || m > last.get(e.employee_no)) last.set(e.employee_no, m); });
    const jobs = getAll('employee_job_data'), cands = jobs.filter(j => last.has(j.employee_no) && last.get(j.employee_no) < month);
    const withPay = jobs.filter(j => last.has(j.employee_no)).length;
    if (cands.length && cands.length > 5 && cands.length > withPay * 0.3) {
      if (confirm === undefined) return { ask: { n: cands.length, withPay, month: monthLabel(month) }, back };
      if (!confirm) cands.length = 0;
    }
    const locked = lockedMonths(), socs = getAll('employee_social');
    for (const j of cands) {
      const recs = emps.filter(e => e.employee_no === j.employee_no).sort((a, b) => String(a.payroll_month).localeCompare(String(b.payroll_month)));
      if (recs.some(r => locked.includes(r.payroll_month))) { skipped++; continue; }
      const so = socs.find(s => s.employee_no === j.employee_no) || null, lm = last.get(j.employee_no);
      put('retired_employees', { employee_no: j.employee_no, full_name: j.full_name || (recs[0] && recs[0].full_name) || '', retirement_date: '', service_start: j.service_start || null,
        auto_retired: true, auto_reason: 'لا راتب له بعد شهر ' + (lm ? monthLabel(lm) : '—'), retired_by: user(), retired_at: now(),
        job_data_snapshot: j, social_data_snapshot: so, payroll_records_snapshot: recs, first_payroll_month: recs.length ? recs[0].payroll_month : null, last_payroll_month: recs.length ? recs[recs.length - 1].payroll_month : null });
      recs.forEach(p => del('employees', p.id)); del('employee_job_data', j.id); if (so) del('employee_social', so.id);
      moved++;
    }
    if (moved || back) log('update', 'retired_employees', '', 'مزامنة الموظفين مع شهر ' + month + ': نُقل ' + moved + '، أُعيد ' + back);
    return { moved, back, skipped };
  });
}
// نسخ رواتب أحدث شهر سابق إلى الشهر النشط
function copyPrev({ force }) {
  const { getAll, put, engine, need } = lib(); need('add', 'payroll_financial');
  const E = engine(), month = E.month, emps = getAll('employees');
  const months = [...new Set(emps.map(e => e.payroll_month).filter(Boolean))]; months.push(month);
  const list = [...new Set(months)].sort().reverse().filter(m => m !== month);
  if (!list.length) Dm.lib().fail('لا توجد بيانات في شهر سابق لنسخها');
  const src = list.find(m => m < month) || list[0];
  if (emps.some(e => e.payroll_month === month) && !force) return { ask: true };
  const recs = emps.filter(e => e.payroll_month === src);
  const jobBy = new Map(getAll('employee_job_data').map(j => [j.employee_no, j])), socBy = new Map(getAll('employee_social').map(x => [x.employee_no, x]));
  return S.tx(() => {
    for (const s0 of recs) {
      const { id, ...rest } = s0; rest.payroll_month = month; delete rest.pf;
      const srcCalc = E.computeEmployeeCalc(s0);
      const hadAbs = Number(s0.absence_days) || 0, hadArr = Number(s0.arrears_in_base) || 0, hadPd = Number(s0.pay_days) || 0;
      rest.absence_days = 0; rest.absence_entries = []; rest.pay_days = 0;
      if (hadPd > 0 && s0.ded_gross) ['income_tax', 'social_care', 'retirement_withholding_10', 'retirement_15_deduction'].forEach(k => { if (s0.ded_gross[k] != null) rest[k] = s0.ded_gross[k]; });
      delete rest.ded_gross;
      rest.base_salary = Math.max(0, (Number(rest.base_salary) || 0) - hadArr); rest.arrears_in_base = 0;
      if (lib().st.program === 'contract') { rest.notes = ''; rest.absence_deduct = false; }
      rest.advance_deduction = E.computeAdvanceDeduction(s0.employee_no, month);
      // مزامنة مع بيانات الموظف الحالية: علاوة أو ترفيع مُنحا قبل إنشاء راتب هذا الشهر (أو بعد الشهر السابق) تنعكس على الاسمي والمخصصات والاستقطاعات تلقائياً
      let synced = null;
      if (hadArr > 0 && lib().st.program !== 'contract') {   // انتهاء الفروقات: تعود المخصصات والاستقطاعات إلى الاسمي دونها
        const jd0 = jobBy.get(s0.employee_no), so0 = socBy.get(s0.employee_no);
        if (jd0 && so0) { const u = E.payrollUpdateFor(rest, jd0, so0, jd0, so0, Number(s0.base_salary) || 0, Number(rest.base_salary) || 0); if (u) Object.assign(rest, u); }
      }
      if (lib().st.program !== 'contract') {
        const jd = jobBy.get(s0.employee_no), so = socBy.get(s0.employee_no), nominal = jd && so && !jd.position_only ? E.nominalFromJobData(jd) : null, cur = Number(rest.base_salary) || 0;
        if (nominal && Math.abs(nominal - cur) > 0.5) { const upd = E.payrollUpdateFor(rest, jd, so, jd, so, cur); if (upd) { Object.assign(rest, upd); synced = { from: cur, to: nominal }; } }
      }
      put('employees', rest);
      const rs = [];
      if (synced) rs.push(`تحديث الراتب الاسمي من ${E.fmt(synced.from)} إلى ${E.fmt(synced.to)} حسب بيانات الموظف (استيراد تلقائي)`);
      if (hadAbs > 0) rs.push(`انتهاء غياب ${hadAbs} يوم في شهر ${monthLabel(src)} (استيراد تلقائي)`);
      if (hadArr > 0) rs.push(`انتهاء صرف فروقات بمبلغ ${E.fmt(hadArr)} في شهر ${monthLabel(src)} (استيراد تلقائي)`);
      if (hadPd > 0) rs.push(`انتهاء أيام الصرف الجزئية (${hadPd} يوماً) في شهر ${monthLabel(src)} (استيراد تلقائي)`);
      if (rs.length) {
        const nc = E.computeEmployeeCalc(rest), entries = rs.map(r => ({ reason: r, notes: 'أُدرج تلقائياً عند استيراد الرواتب من الشهر السابق', changed_by: user(), changed_at: now() }));
        const ex = getAll('salary_changes').find(c => c.employee_no === s0.employee_no && c.payroll_month === month);
        if (ex) { ex.new_salary = nc.netSalary; ex.difference = Math.round(nc.netSalary - ex.old_salary); ex.reasons = [...(ex.reasons || []), ...entries]; put('salary_changes', ex); }
        else put('salary_changes', { employee_no: s0.employee_no, employee_name: s0.full_name, payroll_month: month, old_salary: srcCalc.netSalary, new_salary: nc.netSalary, difference: Math.round(nc.netSalary - srcCalc.netSalary), reasons: entries });
      }
    }
    return { n: recs.length, from: src, fromLabel: monthLabel(src) };
  });
}

// ---------- قائمة رواتب الشهر ----------
function list() {
  const { getAll, engine, can } = lib(), E = engine(), month = E.month, ctr = lib().st.program === 'contract';
  const jobs = new Map(getAll('employee_job_data').map(j => [j.employee_no, j])), banks = S.getAll('bank_accounts'), socs0 = new Map(getAll('employee_social').map(x => [x.employee_no, x]));
  const rows = getAll('employees').filter(e => e.payroll_month === month).map(e => {
    const c = E.computeEmployeeCalc(e), j = jobs.get(e.employee_no), b = j && j.salary_bank_id ? banks.find(x => x.id === Number(j.salary_bank_id)) : null;
    return { id: e.id, no: e.employee_no, name: e.full_name, title: e.job_title || '', edu: e.education_level || '', grade: e.job_grade || '', stage: e.job_stage || '', iban: e.iban || '',
      ctype: ctr ? E.contractTypeOf(e) : '', absence: Number(e.absence_days) || 0, bank: b ? (b.bank_name || '—') : '—', notes: (e.notes || '').trim(),
      ent: c.totalEntitlements, ded: c.totalDeductions, net: c.netSalary, eff: c.effectiveFields || {}, loc: (j && j.location_classification) || e.location_classification || '', gender: (socs0.get(e.employee_no) || {}).gender || '', marital: (socs0.get(e.employee_no) || {}).marital_status || '', kids: ((socs0.get(e.employee_no) || {}).children || []).length, phone: (socs0.get(e.employee_no) || {}).phone || '', tax: (socs0.get(e.employee_no) || {}).tax_principle || '', cap: c.capApplied ? c.capShaved : 0, over: c.deductionLimitExceeded ? c.deductionLimitExcess : 0, overPct: c.deductionLimitPct };
  });
  const have = new Set(rows.map(r => r.no)), socs = getAll('employee_social');
  const avail = socs.filter(s => jobs.has(s.employee_no) && !have.has(s.employee_no)).length;
  return { month, rows, avail, locked: lib().monthBlocked(month), canAdd: can('payroll', 'add', 'payroll_financial'), canEdit: can('payroll', 'edit', 'payroll_financial'), canDelete: can('payroll', 'delete', 'payroll_financial') };
}
function avail() {
  const { getAll, engine } = lib(), month = engine().month, have = new Set(getAll('employees').filter(e => e.payroll_month === month).map(e => e.employee_no)), jobs = new Set(getAll('employee_job_data').map(j => j.employee_no));
  return getAll('employee_social').filter(s => jobs.has(s.employee_no) && !have.has(s.employee_no)).map(s => ({ no: s.employee_no, name: s.full_name }));
}
function get({ id }) { return lib().getAll('employees').find(e => e.id === id) || null; }

// حفظ نافذة راتب الموظف (openEmployeeModal → finalizeSave)
function save({ rec, existingId, reason, notes }) {
  const { getAll, put, log, engine, need } = lib(), E = engine();
  const existing = existingId != null ? getAll('employees').find(e => e.id === existingId) : null;
  need(existing ? 'edit' : 'add', 'payroll_financial');
  const so = getAll('employee_social').find(s => s.employee_no === rec.employee_no);
  if (!rec.employee_no || !so) Dm.lib().fail('يجب إدخال البيانات الاجتماعية للموظف أولاً');
  if (rec.leave_type === 'maternity' && so.gender !== 'أنثى') Dm.lib().fail('إجازة الأمومة مخصصة للموظفات فقط');
  const r = existing ? { ...existing, ...rec } : { ...rec };
  if (r.leave_type === 'year5') E.ENTITLEMENT_FIELDS.forEach(f => { if (f.key !== 'base_salary') r[f.key] = 0; });   // إجازة 5 سنوات: الراتب الاسمي فقط وكل المخصصات صفر إجبارياً
  r.full_name = so.full_name; r.payroll_month = existing ? (existing.payroll_month || E.month) : E.month;
  if (!(r.pay_days > 0)) delete r.ded_gross;
  if (existing && Math.abs(E.computeEmployeeCalc(r).netSalary - E.computeEmployeeCalc(existing).netSalary) > 0.001 && reason === undefined) return { ask: { old: E.computeEmployeeCalc(existing).netSalary, new: E.computeEmployeeCalc(r).netSalary } };
  return S.tx(() => {
    put('employees', r);
    log(existing ? 'update' : 'create', 'employees', r.id, `${r.full_name} (${r.employee_no})`);
    const month = r.payroll_month || E.month;
    if (reason !== undefined && existing) {
      const oc = E.computeEmployeeCalc(existing), nc = E.computeEmployeeCalc(r);
      const entry = { reason, notes: notes || '', changed_by: user(), changed_at: now(), old_salary: oc.netSalary, new_salary: nc.netSalary };
      const ex = getAll('salary_changes').find(c => c.employee_no === r.employee_no && c.payroll_month === month);
      if (ex) { ex.new_salary = nc.netSalary; ex.difference = Math.round(nc.netSalary - ex.old_salary); ex.reasons = [...(ex.reasons || []), entry]; put('salary_changes', ex); }
      else put('salary_changes', { employee_no: r.employee_no, employee_name: r.full_name, payroll_month: month, old_salary: oc.netSalary, new_salary: nc.netSalary, difference: Math.round(nc.netSalary - oc.netSalary), reasons: [entry] });
    } else if (!existing) {
      const nc = E.computeEmployeeCalc(r);
      put('salary_changes', { employee_no: r.employee_no, employee_name: r.full_name, payroll_month: month, old_salary: 0, new_salary: nc.netSalary, difference: Math.round(nc.netSalary),
        reasons: [{ reason: 'اضافة موظف جديد', notes: '', changed_by: user(), changed_at: now() }] });
    }
    return { ok: true };
  });
}
// حذف براتب الشهر مع السبب (يروح للسلة)
function remove({ id, reason, destination }) {
  const { getAll, del, put, need } = lib(); need('delete', 'payroll_financial');
  const emp = getAll('employees').find(e => e.id === id); if (!emp) return { ok: false };
  return S.tx(() => {
    emp._deletion_reason = reason; if (destination) emp._deletion_destination = destination;
    del('employees', emp.id);
    lib().log('delete', 'employees', emp.id, `${emp.full_name} (${emp.employee_no})`, emp);
    return { ok: true };
  });
}
// الحذف المتعدد (multidel.js): سبب واحد يُطبَّق على الجميع، وكل سجل يذهب إلى سلة المحذوفات كما في الحذف الفردي
function removeMany({ ids, reason, destination }) {
  const { getAll, del, need } = lib(); need('delete', 'payroll_financial');
  const set = new Set(ids || []), emps = getAll('employees').filter(e => set.has(e.id));
  if (!emps.length) return { ok: false, n: 0 };
  return S.tx(() => {
    for (const emp of emps) {
      emp._deletion_reason = reason; if (destination) emp._deletion_destination = destination;
      del('employees', emp.id);
      lib().log('delete', 'employees', emp.id, `${emp.full_name} (${emp.employee_no})`, emp);
    }
    return { ok: true, n: emps.length };
  });
}

// ---------- السلة ----------
const trashItems = () => S.getAll('activity_log').filter(l => l.entity_type === 'employees' && l.action === 'delete' && l.snapshot && !l.restored);
function trash() { const E = lib().engine(); return trashItems().map(l => ({ ...l, net: E.computeEmployeeCalc(l.snapshot).netSalary })); }
function trashOp({ op, id }) {
  const { put, log, del } = lib();
  return S.tx(() => {
    if (op === 'empty') { trashItems().forEach(i => del('activity_log', i.id)); return { ok: true }; }
    const l = S.get('activity_log', id); if (!l) return { ok: false };
    if (op === 'purge') { del('activity_log', id); return { ok: true }; }
    put('employees', l.snapshot); l.restored = true; put('activity_log', l);
    log('update', 'employees', l.snapshot.id, `استعادة: ${l.snapshot.full_name}`);
    return { ok: true };
  });
}

// ---------- سجل تغييرات الرواتب ----------
function consolidate() {
  const { getAll, putMany, del, log, engine } = lib(), E = engine(), groups = new Map();
  getAll('salary_changes').forEach(c => { const k = (c.employee_no || '') + '|' + (c.payroll_month || ''); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); });
  const when = c => { const r = E.scLegacyReasons(c); return (r[0] && r[0].changed_at) || c.changed_at || ''; };
  const keep = [], drop = [];
  groups.forEach(list => {
    if (list.length < 2) return;
    list.sort((a, b) => when(a).localeCompare(when(b)) || (a.id - b.id));
    const first = list[0], last = list[list.length - 1], rec = { ...first };
    rec.employee_name = last.employee_name || first.employee_name; rec.new_salary = last.new_salary;
    rec.difference = Math.round((Number(last.new_salary) || 0) - (Number(first.old_salary) || 0));
    rec.reasons = list.flatMap(c => E.scLegacyReasons(c));
    if (last.new_grade !== undefined) { rec.new_grade = last.new_grade; rec.new_stage = last.new_stage; }
    const wo = list.find(c => c.old_grade !== undefined); if (wo) { rec.old_grade = wo.old_grade; rec.old_stage = wo.old_stage; }
    delete rec.reason; delete rec.notes; keep.push(rec); list.slice(1).forEach(c => drop.push(c.id));
  });
  if (!keep.length) return 0;
  S.tx(() => { putMany('salary_changes', keep); drop.forEach(id => del('salary_changes', id)); log('update', 'salary_changes', '', `دمج تغييرات مكررة بسطر واحد لكل موظف: ${drop.length}`); });
  return drop.length;
}
function changes() {
  const { getAll, engine, can } = lib(), month = engine().month;
  consolidate();
  const all = getAll('salary_changes');
  return { month, total: all.length, list: all.filter(c => c.payroll_month === month), canEdit: can('payroll', 'edit', 'salary_changes_mgmt'), canDelete: can('payroll', 'delete', 'salary_changes_mgmt') };
}
function changeOp({ op, id, idx, reason, notes }) {
  const { getAll, put, del, log, engine } = lib();
  return S.tx(() => {
    if (op === 'clear') {
      const month = engine().month, mine = getAll('salary_changes').filter(c => c.payroll_month === month);
      mine.forEach(c => del('salary_changes', c.id)); log('delete', 'salary_changes', '', `تفريغ الشهر المحدد: ${month} (${mine.length})`); return { n: mine.length };
    }
    if (op === 'delete') { del('salary_changes', id); return { ok: true }; }
    const rec = getRaw(id); if (!rec) return { ok: false };
    if (op === 'edit') {
      if (!rec.reasons || !rec.reasons.length) rec.reasons = [{ reason: rec.reason || '', notes: rec.notes || '', changed_by: '', changed_at: rec.changed_at || '' }];
      const r = rec.reasons[idx]; if (!r || !String(reason || '').trim()) return { ok: false };
      r.reason = String(reason).trim(); r.notes = String(notes || '').trim(); r.edited_by = user(); r.edited_at = now();
      put('salary_changes', rec); log('update', 'salary_changes', String(rec.id), r.reason); return { ok: true };
    }
    if (op === 'delreason') {
      const list = rec.reasons && rec.reasons.length ? rec.reasons : [], r = list[idx]; if (!r) return { ok: false };
      list.splice(idx, 1); rec.reasons = list;
      if (!list.length) del('salary_changes', rec.id); else put('salary_changes', rec);
      log('delete', 'salary_changes', String(rec.id), r.reason || ''); return { ok: true };
    }
  });
  function getRaw(k) { return lib().getRaw('salary_changes', k); }
}

// ---------- السلف ----------
function syncAdvance(no, fromMonth) {
  const { getAll, put, engine } = lib(), E = engine(), start = fromMonth || E.month;
  getAll('employees').filter(e => e.employee_no === no && (e.payroll_month || '').localeCompare(start) >= 0).forEach(rec => {
    const v = E.computeAdvanceDeduction(no, rec.payroll_month);
    if ((Number(rec.advance_deduction) || 0) !== v) put('employees', { ...rec, advance_deduction: v });
  });
}
function advances() {
  const { getAll, engine, can } = lib(), E = engine(), month = E.month, map = new Map();
  getAll('employee_job_data').forEach(j => { if (!map.has(j.employee_no)) { const so = getAll('employee_social').find(s => s.employee_no === j.employee_no); map.set(j.employee_no, so ? so.full_name : (j.full_name || j.employee_no)); } });
  getAll('employee_social').forEach(s => { if (!map.has(s.employee_no)) map.set(s.employee_no, s.full_name || s.employee_no); });
  const emps = [...map.entries()].map(([no, name]) => ({ no, name })).sort((a, b) => a.no.localeCompare(b.no));
  const list = getAll('employee_advances').sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')).map(a => {
    const d = E.advanceDueForMonth(a, month); return { ...a, due: d, status: a.cancelled ? 'cancelled' : d.done ? 'done' : 'active' };
  });
  const journal = getAll('journal_entries').filter(e => e.accrual_month).map(e => ({ month: e.accrual_month, date: e.date, entry_no: e.entry_no }));
  return { month, emps, list, journal, capOn: !!E.settings().deduction_cap_enabled, canAdd: can('payroll', 'add', 'advances_mgmt'), canEdit: can('payroll', 'edit', 'advances_mgmt'), canDelete: can('payroll', 'delete', 'advances_mgmt') };
}
// تنبيه سقف الاستقطاع قبل الحفظ (checkAdvanceDeductionCapWarning)
function advanceCap({ no, amount, installments, excludeId }) {
  const { getAll, engine } = lib(), E = engine(), month = E.month, s = E.settings();
  const emp = getAll('employees').find(e => e.employee_no === no && e.payroll_month === month); if (!emp) return null;
  const calc = E.computeEmployeeCalc(emp), mand = ['income_tax', 'social_care', 'retirement_withholding_10', 'retirement_15_deduction'].reduce((a, k) => a + (Number(emp[k]) || 0), 0);
  const rate = s.deduction_cap_enabled ? (Number(s.deduction_cap_rate) || 0) : 0; if (!rate) return null;
  const room = Math.round(Math.max(0, calc.totalEntitlements - mand) * rate);
  let debt = (Number(emp.other_deduction) || 0) + E.computeAdvanceDeduction(no, month);
  if (excludeId != null) { const o = getAll('employee_advances').find(a => a.id === excludeId); if (o && !o.cancelled) debt -= E.advanceDueForMonth(o, month).deduction; }
  const proj = debt + Math.round((Number(amount) || 0) / Math.max(1, Number(installments) || 1));
  return proj > room ? { room, projected: proj, excess: proj - room } : null;
}
function advanceSave({ id, a }) {
  const { getAll, put, log, need, engine } = lib(); need(id != null ? 'edit' : 'add', 'advances_mgmt');
  const E = engine(), ex = id != null ? getAll('employee_advances').find(x => x.id === id) : null;
  const amount = Number(a.amount) || 0, inst = Number(a.installments) || 1;
  if (!a.employee_no || !a.advance_type || amount <= 0 || !a.start_month) Dm.lib().fail('جميع الحقول مطلوبة');
  if (a.grant_date && a.grant_date.slice(0, 4) !== a.start_month.slice(0, 4)) Dm.lib().fail('يجب أن تُسدَّد السلفة في سنة منحها نفسها');
  if (a.grant_date && a.start_month < a.grant_date.slice(0, 7)) Dm.lib().fail('شهر بدء الاستقطاع يسبق تاريخ المنح');
  const mx = E.maxInstallmentsForStart(a.start_month); if (Math.round(inst) > mx) Dm.lib().fail(`الحد الأقصى ${mx} أقساط لتُسدَّد السلفة قبل نهاية سنة ${a.start_month.slice(0, 4)}`);
  return S.tx(() => {
    const rec = ex ? { ...ex } : { created_at: now(), created_by: user() };
    Object.assign(rec, { employee_no: a.employee_no, advance_type: a.advance_type, amount: Math.round(amount), installments: Math.max(1, Math.round(inst)), start_month: a.start_month, grant_date: a.grant_date || '', doc: ex ? (ex.doc || null) : null });
    delete rec.cancelled;
    put('employee_advances', rec);
    log(ex ? 'update' : 'create', 'employee_advances', rec.id, `تسجيل سلفة: ${a.employee_no}`);
    const earliest = ex && ex.start_month && ex.start_month < a.start_month ? ex.start_month : a.start_month;
    syncAdvance(a.employee_no, earliest);
    if (ex && ex.employee_no !== a.employee_no) syncAdvance(ex.employee_no, ex.start_month);
    return { ok: true };
  });
}
function advanceDelete({ id }) {
  const { getAll, del, log, need } = lib(); need('delete', 'advances_mgmt');
  const adv = getAll('employee_advances').find(a => a.id === id); if (!adv) return { ok: false };
  return S.tx(() => { del('employee_advances', id); log('delete', 'employee_advances', adv.id, `تسجيل سلفة: ${adv.employee_no}`); syncAdvance(adv.employee_no, adv.start_month); return { ok: true }; });
}

// ---------- إعدادات الرواتب (renderPayrollSettingsView / ctScopedSettings / savePayrollCalcSettings) ----------
const ctTypes = () => { const r = S.get('settings', 'contract_types'); return r && Array.isArray(r.value) ? r.value : []; };
function settingsGet({ scope }) {
  const { engine, can, st } = lib(), E = engine(), types = ctTypes(), ctr = st.program === 'contract';
  const sc = ctr && scope && types.some(c => c.name === scope) ? scope : '';
  const s = !ctr ? E.settings() : !sc ? E.ctMergeSettings(E.settings()) : (E.ctSettingsFor(sc) || E.ctMergeSettings(JSON.parse(JSON.stringify(E.settings()))));
  return { s: JSON.parse(JSON.stringify(s)), scope: sc, types: types.map(c => ({ name: c.name, own: !!c.settings })), own: sc ? !!(types.find(c => c.name === sc) || {}).settings : false,
    edu: E.EDUCATION_LEVELS, ent: E.ENTITLEMENT_FIELDS, ded: E.DEDUCTION_FIELDS, canEdit: can('payroll', 'edit', 'payroll_settings'), program: st.program };
}
function settingsSave({ scope, s, reset }) {
  const { put, log, engine, st, need } = lib(); need('edit', 'payroll_settings');
  const E = engine(), types = ctTypes(), sc = st.program === 'contract' && scope && types.some(c => c.name === scope) ? scope : '';
  return S.tx(() => {
    if (reset) {
      if (sc) put('settings', { key: 'contract_types', value: types.map(c => { if (c.name !== sc) return c; const { settings, ...rest } = c; return rest; }) });
      else put('settings', { key: 'payroll_calc_settings', value: JSON.parse(JSON.stringify(E.calcDefaults())) });
      return { ok: true };
    }
    // نفس ترتيب حقول newSettings بالقديم، و accr_map يُحمل من الإعدادات العامة كما هو
    const ns = {}; Object.keys(s).forEach(k => { ns[k] = s[k]; if (k === 'hazard_acct_keywords') ns.accr_map = E.settings().accr_map || {}; });
    if (!('accr_map' in ns)) ns.accr_map = E.settings().accr_map || {};
    if (st.program !== 'contract') delete ns.hidden_columns;
    if (sc) put('settings', { key: 'contract_types', value: types.map(c => c.name === sc ? { ...c, settings: ns } : c) });
    else put('settings', { key: 'payroll_calc_settings', value: ns });
    log('update', 'settings', 'payroll_calc_settings', 'إعدادات احتساب الرواتب');
    return { ok: true };
  });
}

// ---------- الموازنة (renderPayrollBudgetView) ----------
function budget() {
  const { setting, getAll } = lib(), obj = v => (v && typeof v === 'object' ? v : {});
  const actual = {};
  getAll('journal_entries').forEach(e => (e.lines || []).forEach(l => { const c = String(l.account || ''); if (!c.startsWith('31')) return; const a = Number(l.amount) || 0; actual[c] = (actual[c] || 0) + (l.side === 'debit' ? a : -a); }));
  return { accounts: S.getAll('accounts').map(a => ({ code: String(a.code), parent: a.parent == null ? '' : String(a.parent), name: a.name_ar || '' })),
    plan: obj(setting('payroll_budget_plan')), add: obj(setting('payroll_budget_add')), out: obj(setting('payroll_budget_out')), actual };
}
function budgetSave({ plan, add, out }) {
  const { put, log } = lib();
  const codes = S.getAll('accounts').map(a => String(a.code)).filter(c => c.startsWith('31')), pick = m => Object.fromEntries(codes.map(c => [c, Number((m || {})[c]) || 0]));
  return S.tx(() => {
    put('settings', { key: 'payroll_budget_plan', value: pick(plan) }); put('settings', { key: 'payroll_budget_add', value: pick(add) }); put('settings', { key: 'payroll_budget_out', value: pick(out) });
    log('update', 'settings', 'payroll_budget_plan', 'الموازنة التخطيطية للرواتب'); return { ok: true };
  });
}

// ---------- قفل الشهر ----------
function lock({ on }) {
  const { put, log, lockedMonths, isManager, engine } = lib();
  if (!isManager()) Dm.lib().fail('قفل الشهر مقصور على المدير');
  const m = engine().month, cur = lockedMonths(), next = on ? Array.from(new Set(cur.concat([m]))) : cur.filter(x => x !== m);
  return S.tx(() => { put('settings', { key: 'payroll_locked_months', value: next }); log('update', 'settings', 'payroll_locked_months', (on ? 'قفل الشهر' : 'إلغاء قفل الشهر') + ' ' + m); return { ok: true }; });
}

// ---------- مرفق قائمة الشهر الموقّعة (payroll_month_attachments بمفتاح الشهر) — renderSignedPayrollAttachment ----------
function monthAtt() { const { activeMonth } = lib(), m = activeMonth(); return { month: m, att: lib().getRaw('payroll_month_attachments', m) || null }; }
function monthAttSet({ file }) {
  const { put, activeMonth } = lib(), m = activeMonth(), old = lib().getRaw('payroll_month_attachments', m);
  if (!file || !file.rel) Dm.lib().fail('لم يُرفع الملف');
  const rec = { key: m, rel: file.rel, filename: file.filename, mime_type: file.mime_type, size: file.size, uploaded_by: user(), uploaded_at: file.uploaded_at };
  put('payroll_month_attachments', rec);
  if (old && old.rel && old.rel !== rec.rel) require('./attach').remove({ rel: old.rel });   // يستبدل الملف القديم فعلياً على القرص
  return rec;
}
function monthAttDel() {
  const { del, activeMonth } = lib(), m = activeMonth(), old = lib().getRaw('payroll_month_attachments', m);
  if (old && old.rel) require('./attach').remove({ rel: old.rel });
  del('payroll_month_attachments', (old && old.key) || m); return { ok: true };
}

module.exports = { removeMany, monthAtt, monthAttSet, monthAttDel, months, monthNet, setMonth, roster, copyPrev, list, avail, get, save, remove, trash, trashOp, changes, changeOp, advances, advanceCap, advanceSave, advanceDelete, settingsGet, settingsSave, budget, budgetSave, lock, monthLabel };
