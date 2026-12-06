// الاستمارة التقاعدية الموحدة (بلديات نينوى): بيانات الموظف للتعبئة، المسودات، المرفقات وذاكرة القراءة الآلية (OCR)
// نفس listPeople / gather / collectDocs في retire_form.js بالبرنامج السابق
const fs = require('fs');
const S = require('./store');
const Dm = require('./domain');
const AT = require('./attach');
let L;
const lib = () => (L = L || Dm.lib());
const ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'];
const dmy = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
const digits = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
function words(name) {
  const out = []; String(name || '').trim().split(/\s+/).filter(Boolean).forEach(w => { if ((w === 'الله' || w === 'الدين') && out.length) out[out.length - 1] += ' ' + w; else out.push(w); });
  return out;
}
const triple = (nm, parent) => { const w = words(nm); if (w.length >= 3 || !w.length) return String(nm || '').trim(); return [String(nm).trim()].concat(words(parent).slice(0, 3 - w.length)).join(' '); };

function people() {
  lib().need('view');
  const { getAll } = lib(), act = new Map();
  getAll('employee_job_data').forEach(j => act.set(j.employee_no, { no: j.employee_no, name: j.full_name || '' }));
  getAll('employees').forEach(e => { if (!act.has(e.employee_no)) act.set(e.employee_no, { no: e.employee_no, name: e.full_name || '' }); });
  const arr = [...act.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
  const rr = getAll('retired_employees').map(r => ({ no: r.employee_no, name: r.full_name || '' })).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
  return { arr, rr };
}
function src({ no, ret }) {
  const { getAll } = lib();
  if (ret) { const r = getAll('retired_employees').find(x => x.employee_no === no); if (!r) lib().fail('لم يُعثر على السجل'); return { ret: true, rec: r, jd: r.job_data_snapshot || {}, soc: r.social_data_snapshot || {}, recs: (r.payroll_records_snapshot || []).slice() }; }
  return { ret: false, jd: getAll('employee_job_data').find(j => j.employee_no === no) || {}, soc: getAll('employee_social').find(s => s.employee_no === no) || {}, recs: getAll('employees').filter(e => e.employee_no === no) };
}

// جمع بيانات الموظف من البرنامج
function gather({ no, ret, name }) {
  lib().need('view');
  const E = lib().engine(), p = src({ no, ret }), { jd, soc, recs } = p;
  recs.sort((a, b) => String(a.payroll_month).localeCompare(String(b.payroll_month)));
  const fullName = (recs.length && recs[recs.length - 1].full_name) || jd.full_name || soc.full_name || name || '';
  const w = words(fullName); let first = '', father = '', grand = '', fourth = '', sur = '';
  if (w.length >= 5) { [first, father, grand, fourth] = w; sur = w.slice(4).join(' '); }
  else if (w.length === 4) { [first, father, grand, sur] = w; }
  else { [first, father, grand] = w; }
  const last = recs[recs.length - 1] || null;
  const nomOf = r => { const v = Number(r && r.base_salary) || 0; if (v > 0) return v; let c = null; try { c = E.nominalFromJobData(r); } catch (e) {} return Number(c) || 0; };
  let bank = ''; try { const a = jd.salary_bank_id ? lib().getAll('bank_accounts').find(x => x.id === Number(jd.salary_bank_id)) : null; bank = a ? (a.bank_name || '') : ''; } catch (e) {}
  const endM0 = p.ret && p.rec.last_payroll_month ? p.rec.last_payroll_month : (last ? last.payroll_month : '');
  const L0 = (recs.find(r => r.payroll_month === endM0)) || last || {};
  const pick = k => { const v = L0[k]; return (v !== undefined && v !== null && String(v).trim() !== '') ? v : (jd[k] || ''); };
  const gradeNo = Number(pick('job_grade')) || 0;
  const endM = p.ret && p.rec.last_payroll_month ? p.rec.last_payroll_month : (last ? last.payroll_month : E.month || '');
  const months = []; if (/^\d{4}-\d{2}$/.test(endM || '')) { let y = Number(endM.slice(0, 4)), m = Number(endM.slice(5, 7)); for (let i = 0; i < 36; i++) { months.unshift(y + '-' + String(m).padStart(2, '0')); m--; if (m < 1) { m = 12; y--; } } }
  const byM = {}; recs.forEach(r => { byM[r.payroll_month] = r; });
  const sal = months.map(mm => { const r = byM[mm]; return { m: mm, v: r ? nomOf(r) : 0 }; });
  const lastRec = byM[endM] || last;
  const nominal = lastRec ? nomOf(lastRec) : (E.nominalFromJobData(jd) || 0);
  const al = {};
  if (lastRec) {
    const v = k => Number(lastRec[k]) || 0;
    al['حرفية'] = v('craft_allowance'); al['مهنية'] = v('professional_allowance'); al['أطفال'] = v('children_allowance'); al['زوجية'] = v('marriage_allowance');
    al['شهادة'] = v('cert_allowance'); al['هندسية'] = v('engineering_allowance'); al['اخرى'] = v('position_allowance') + v('hazard_allowance') + v('location_allowance') + v('university_allowance');
  }
  const spouse = [];
  if (soc.spouse_name) spouse.push([soc.spouse_name, soc.gender === 'أنثى' ? 'ذكر' : 'أنثى', soc.gender === 'أنثى' ? 'زوج' : 'زوجة', '', soc.spouse_occupation || '', '']);
  const fam = spouse.concat((soc.children || []).map(c => [triple(c.name, fullName.split(/\s+/).slice(1).join(' ') ? fullName : ''), c.gender || 'ذكر', (c.gender === 'أنثى') ? 'ابنة' : 'ابن', dmy(c.birth_date), c.education_or_job || '', '']));
  return { first, father, grand, fourth, sur, gender: soc.gender || '', marital: soc.marital_status || '', phone: digits(soc.phone), fam,
    edu: pick('education_level'), grade: gradeNo ? ORD[gradeNo - 1] || '' : '', stage: String(pick('job_stage')), title: pick('job_title'), no, nominal,
    iban: pick('iban'), bank, appoint: dmy(jd.service_start), retireDate: p.ret ? dmy(p.rec.retirement_date) : '', sal, al, ext: '', month: endM };
}

// المسودة المحفوظة لكل موظف (settings: retire_form_<الرقم>)
const draftKey = no => 'retire_form_' + no;
function draft({ no }) { lib().need('view'); const r = lib().getRaw('settings', draftKey(no)); return r && r.value ? r.value : null; }
function saveDraft({ no, value }) {
  if (!no) return false;
  lib().put('settings', { key: draftKey(no), value, saved_at: new Date().toISOString() });
  return true;
}
function delDraft({ no }) { if (lib().getRaw('settings', draftKey(no))) lib().del('settings', draftKey(no)); return true; }

// مرفقات الموظف القابلة للقراءة (أمر التعيين، أمر المباشرة، والمرفقات الأخرى الوظيفية والاجتماعية)
const attOut = a => typeof a === 'string' ? { data: a } : a && a.rel ? { rel: a.rel, filename: a.filename || '', mime_type: a.mime_type || '' } : a && a.file ? { data: a.file, filename: a.filename || a.name || '', mime_type: a.mime_type || '' } : null;
function docs({ no, ret }) {
  lib().need('view');
  const { jd, soc } = src({ no, ret }), out = [];
  const add = (label, att, forced) => { const a = attOut(att); if (a) out.push({ label, att: a, forced }); };
  if (jd.doc_appointment_order) add('أمر التعيين', jd.doc_appointment_order, 'appoint');
  if (jd.doc_start_work_order) add('أمر المباشرة', jd.doc_start_work_order, 'start');
  (jd.other_docs || []).forEach(d => { if (d && d.file) add(d.name || 'مرفق وظيفي', d.file); });
  (soc.other_docs || []).forEach(d => { if (d && d.file) add(d.name || 'مرفق اجتماعي', d.file); });
  return out;
}
function ocrCache({ rels }) {
  const out = {}; (rels || []).forEach(r => { const x = S.get('assistant_ocr', r); if (x) out[r] = x; }); return out;
}
function ocrSave(rec) { if (rec && rec.rel) S.put('assistant_ocr', rec); return true; }
// صورة الموظف المحفوظة في بياناته (photo) لتعبئة خانة الصورة في الاستمارة — data URL للصورة فقط
function photo({ no, ret }) {
  lib().need('view');
  const { jd, soc } = src({ no, ret }), a = jd.photo || soc.photo; if (!a) return { src: '' };
  return AT.thumb({ att: a });
}
module.exports = { photo, people, gather, draft, saveDraft, delDraft, docs, ocrCache, ocrSave };
