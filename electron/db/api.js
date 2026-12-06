// معالجات البيانات (بدون Electron): تستعملها النافذة، وتستعملها أدوات الفحص بنفس الشكل
const fs = require('fs');
const path = require('path');
const S = require('./store');
const D = require('./domain');
const P = require('./payroll');
const N = require('./entries');
const F = require('./files');
const IM = require('./imports');
const PI = require('./payimport');
const RP = require('./reports');
const AU = require('./audit');
const RT = require('./retirees');
const CT = require('./contracts');
const DW = require('./daily');
const AT = require('./attach');
const MF = require('./marriage');
const GS = require('./gsearch');
const XP = require('./explain');
const RF = require('./retireform');
const SY = require('./system');
const EV = require('./events');
const US = require('./users');
const PR = require('./payreport');

module.exports = (st, ROOT) => {
  // نطاق البرامج: العقود ct_ والأجراء dw_ (نفس قواعد البرنامج القديم)
  const PX = { contract: 'ct_', daily: 'dw_' };
  const PER_TABLES = new Set(['employees', 'job_titles', 'employee_social', 'salary_changes', 'employee_job_data', 'certificate_log',
    'payroll_month_attachments', 'payroll_encoding_log', 'retired_employees', 'employee_advances', 'journal_entries']);
  const PER_KEYS = new Set(['active_payroll_month', 'counter_salary_certificate', 'hidden_official_job_titles']);
  const ns = t => (PX[st.program] && PER_TABLES.has(t) ? PX[st.program] + t : t);
  const nsKey = (t, k) => (t === 'settings' && PX[st.program] && typeof k === 'string' && (PER_KEYS.has(k) || k.startsWith('payroll_')) ? PX[st.program] + k : k);
  const mgr = () => { if (!st.user || st.user.role !== 'manager') throw new Error('هذا الإجراء مقصور على المدير'); };
  const H = {
    // الملفات والأقراص والحرق (الكتابة على قرص/مجلد مباشرة والحرق بس للمدير، مثل القديم)
    'file.save': ({ name, b64, dir, subdir, overwrite }) => { mgr(); return { path: F.writeTo(dir, subdir, name, Buffer.from(b64, 'base64'), overwrite) }; },
    'file.read': ({ dir, subdir, name }) => { mgr(); return { b64: F.readFrom(dir, subdir, name).toString('base64') }; },
    'drives.list': () => F.drives(), 'drives.browse': ({ path: p }) => F.browse(p),
    'burn.status': ({ drive }) => { mgr(); return F.burnStatus(drive); }, 'burn.tray': ({ drive, action }) => { mgr(); return F.burnTray(drive, action); },
    'burn.start': a => { mgr(); return F.burnStart(a); }, 'burn.job': () => F.burnJob(), 'burn.cancel': () => { mgr(); return F.burnCancel(); },
    'emp.list': () => D.empList(),
    'emp.get': a => D.empGet(a),
    'emp.sync': () => D.syncAll(),
    'emp.save': a => D.saveEmployee(a),
    'emp.delete': a => D.deleteEmployee(a),
    'imp.ibanPreview': a => IM.ibanPreview(a), 'imp.ibanApply': a => IM.ibanApply(a),
    'ret.list': () => RT.list(), 'ret.dossier': a => RT.dossier(a), 'ret.reinstate': a => RT.reinstate(a), 'ret.remove': a => RT.remove(a), 'ret.prep': a => RT.retirePrep(a), 'ret.retire': a => RT.retire(a),
    'dw.sheet': a => DW.sheet(a), 'dw.create': () => DW.create(), 'dw.setRow': a => DW.setRow(a), 'dw.setAbsence': a => DW.setAbsence(a), 'dw.delRow': a => DW.delRow(a), 'dw.report': a => DW.report(a),
    'dw.workers': () => DW.workers(), 'dw.saveWorker': a => DW.saveWorker(a), 'dw.archive': a => DW.archive(a), 'dw.reinstate': a => DW.reinstate(a), 'dw.history': a => DW.history(a),
    'dw.settings': () => DW.settings(), 'dw.saveSettings': a => DW.saveSettings(a), 'dw.budget': a => DW.budget(a), 'dw.saveBudget': a => DW.saveBudget(a),
    'att.upload': a => AT.upload(a), 'att.open': a => AT.open(a), 'att.remove': a => AT.remove(a), 'att.read': a => AT.read(a), 'att.openAny': a => AT.openAny(a), 'att.thumb': a => AT.thumb(a), 'att.b64': a => AT.b64Any(a),
    'prep.meta': () => PR.meta(), 'prep.count': a => PR.count(a), 'prep.report': a => PR.report(a), 'prep.excel': a => PR.excel(a),
    'usr.list': () => US.list(), 'usr.save': a => US.save(a), 'usr.toggle': a => US.toggle(a), 'usr.remove': a => US.remove(a),
    'ev.list': a => EV.list(a), 'ev.undo': a => EV.undo(a),
    'sys.info': () => SY.info(), 'sig.get': () => require('./sig').getAll(), 'sig.save': a => require('./sig').save(a), 'sig.preview': a => require('./sig').preview(a), 'sys.saveOrg': a => SY.saveOrg(a), 'sys.logo': a => SY.setLogo(a), 'sys.backupNow': () => SY.backupNow(), 'sys.relink': () => SY.relink(),
    'rf.people': () => RF.people(), 'rf.photo': a => RF.photo(a), 'rf.gather': a => RF.gather(a), 'rf.draft': a => RF.draft(a), 'rf.saveDraft': a => RF.saveDraft(a), 'rf.delDraft': a => RF.delDraft(a),
    'gs.index': () => GS.index(), 'xp.explain': a => XP.explain(a),
    'mf.list': a => MF.list(a), 'mf.issue': a => MF.issue(a), 'mf.print': a => MF.printSaved(a), 'mf.remove': a => MF.remove(a), 'mf.bulkInfo': () => MF.bulkInfo(), 'mf.bulk': a => MF.bulk(a),
    'rf.docs': a => RF.docs(a), 'rf.ocrCache': a => RF.ocrCache(a), 'rf.ocrSave': a => RF.ocrSave(a),
    'ct.list': () => CT.list(), 'ct.save': a => CT.save(a), 'ct.remove': a => CT.remove(a),
    'aud.info': () => AU.info(), 'aud.run': a => AU.run(a || {}), 'aud.summary': a => AU.summary(a || {}), 'aud.toggle': a => AU.toggle(a), 'aud.del': a => AU.del(a), 'aud.learn': a => AU.learn(a),
    'rep.compare': a => RP.compare(a || {}), 'rep.analytics': () => RP.analytics(), 'rep.org': () => { const S = require('./store'); return { org: S.setting('org_name', '') || '', dir: S.setting('directorate_name', '') || '', reg: S.setting('accounting_region', '') || '' }; }, 'rep.register': () => RP.register(), 'cert.issue': a => RP.certIssue(a), 'cert.log': () => RP.certLog(),
    'imp.payStart': () => PI.payStart(), 'imp.payAuto': a => PI.payAuto(a), 'imp.payPlan': a => PI.payPlan(a), 'imp.payAnalyze': a => PI.payAnalyze(a),
    'imp.payCommit': a => PI.payCommit(a), 'imp.recalcFields': () => PI.recalcFields(), 'imp.payFinish': a => PI.payFinish(a), 'imp.undoList': () => PI.undoInfo(), 'imp.undo': a => PI.undo(a),
    'promo.preview': a => D.promoPreview(a),
    'promo.apply': a => D.promoApply(a),
    'titles.list': () => D.titlesList(),
    'titles.save': a => D.titleSave(a),
    'titles.delete': a => D.titleDelete(a),
    'scale.info': () => D.scaleInfo(),
    'scale.op': a => D.scaleOp(a),
    'scale.refreshPreview': () => D.scaleRefreshPreview(),
    'scale.refreshApply': () => D.scaleRefreshApply(),
    'tax.info': () => D.taxInfo(),
    'tax.op': a => D.taxOp(a),
    'pay.months': () => P.months(), 'pay.monthNet': a => P.monthNet(a), 'pay.setMonth': a => P.setMonth(a), 'pay.copyPrev': a => P.copyPrev(a),
    'pay.list': () => P.list(), 'pay.avail': () => P.avail(), 'pay.get': a => P.get(a), 'pay.save': a => P.save(a), 'pay.remove': a => P.remove(a), 'pay.removeMany': a => P.removeMany(a),
    'pay.lock': a => P.lock(a), 'pay.att': () => P.monthAtt(), 'pay.attSet': a => P.monthAttSet(a), 'pay.attDel': () => P.monthAttDel(),
    'trash.list': () => P.trash(), 'trash.op': a => P.trashOp(a),
    'chg.list': () => P.changes(), 'chg.op': a => P.changeOp(a),
    'adv.list': () => P.advances(), 'adv.cap': a => P.advanceCap(a), 'adv.save': a => P.advanceSave(a), 'adv.delete': a => P.advanceDelete(a),
    'pset.get': a => P.settingsGet(a), 'pset.save': a => P.settingsSave(a),
    'bank.list': () => N.bankList(), 'bank.save': a => N.bankSave(a), 'bank.delete': a => N.bankDelete(a), 'bank.default': a => N.bankDefault(a),
    'domic.people': () => N.domicPeople(), 'domic.assign': a => N.domicAssign(a),
    'jr.list': () => N.journalList(), 'jr.save': a => N.journalSave(a), 'jr.delete': a => N.journalDelete(a), 'jr.accr': a => N.accrSave(a),
    'enc.info': () => N.encInfo(), 'enc.prepare': a => N.encPrepare(a), 'enc.generate': a => N.encGenerate(a), 'enc.op': a => N.encOp(a),
    'budget.get': () => P.budget(), 'budget.save': a => P.budgetSave(a),
    'store.get': ({ table, key }) => S.get(ns(table), nsKey(table, key)),
    'store.getAll': ({ table }) => S.getAll(ns(table)),
    'store.count': ({ table }) => S.count(ns(table)),
  // كل ما يحتاجه محرك الاحتساب للبرنامج الحالي، بطلب واحد
    'calc.data': () => {
    const ref = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'shared', 'data', f), 'utf8'));
    const set = k => S.get('settings', nsKey('settings', k)), val = r => (r ? r.value : null);
    const ct = S.get('settings', 'contract_types');
    return {
      program: st.program, month: val(set('active_payroll_month')) || new Date().toISOString().slice(0, 7),
      employees: S.getAll(ns('employees')), jobData: S.getAll(ns('employee_job_data')), social: S.getAll(ns('employee_social')),
      jobTitles: S.getAll(ns('job_titles')), advances: S.getAll(ns('employee_advances')), journal: S.getAll(ns('journal_entries')),
      contractTypes: ct && Array.isArray(ct.value) ? ct.value : [], calcSettings: set('payroll_calc_settings') || null, promoYears: val(set('payroll_promo_years')) || {},
      dwSettings: set('payroll_dw_settings') || null, dwRows: st.program === 'daily' ? S.getAll('dw_payroll') : [], dwWorkers: st.program === 'daily' ? S.getAll('dw_workers') : [],
      officialTitles: ref('payroll_job_titles.json'),
      scaleIn: [ref('payroll_salary_scale.json'), val(set('payroll_salary_scale_custom')), val(set('payroll_salary_scale_seal')), val(set('payroll_salary_scale_backup'))],
      taxIn: [ref('payroll_tax_tables.json'), val(set('payroll_tax_tables_custom')), val(set('payroll_tax_tables_seal')), val(set('payroll_tax_tables_backup'))],
    };
  },
    'stats.home': () => {
    const month = S.setting(nsKey('settings', 'active_payroll_month')) || new Date().toISOString().slice(0, 7);
    const c = (t, w = '', ...a) => S.sql(`SELECT count(*) n FROM store WHERE table_name=? ${w}`, ns(t), ...a)[0].n;
    return {
      month, org: S.setting('org_name', ''), directorate: S.setting('directorate_name', ''), region: S.setting('accounting_region', ''),
      payroll: c('employees', "AND json_extract(data,'$.payroll_month')=?", month),
      job: c('employee_job_data'), social: c('employee_social'), retired: c('retired_employees'),
      months: S.sql("SELECT count(DISTINCT json_extract(data,'$.payroll_month')) n FROM store WHERE table_name=?", ns('employees'))[0].n,
    };
  },
  };
  return { ns, nsKey, H };
};
