// استيراد قوائم الرواتب من Excel: نفس منطق البرنامج السابق (importPayrollXlsx واستوديو الاستيراد والتراجع) خطوة بخطوة.
// الواجهة تقرأ الملف وتعرض المحطات الثلاث، وكل المطابقة والاحتساب والحفظ تجري هنا.
const S = require('./store');
const Dm = require('./domain');
const P = require('./payroll');
const M = require('./importmatch');
let L;
const lib = () => (L = L || Dm.lib());
const now = () => new Date().toISOString();
const fail = m => lib().fail(m);

// ---------------- أدوات التوحيد والقراءة ----------------
function rcNorm(s) {
  return String(s == null ? '' : s)
    .replace(/[​-‏‪-‮⁦-⁩﻿ ]/g, ' ')
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776))
    .replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/[ىیۍې]/g, 'ي').replace(/[ةۀ]/g, 'ه').replace(/ھ/g, 'ه').replace(/ک/g, 'ك')
    .replace(/[()（）\-_:،,.]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}
function rcNoKey(n) {
  let x = String(n == null ? '' : n).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776)).replace(/\s+/g, '').trim();
  if (/^\d+(\.0+)?$/.test(x)) x = x.replace(/\.0+$/, '').replace(/^0+(?=\d)/, '');
  return x.toLowerCase();
}
function rcCellStr(raw) {
  if (raw === undefined || raw === null) return '';
  if (typeof raw === 'number') return Number.isInteger(raw) ? String(raw) : String(raw).trim();
  return String(raw).trim();
}
function rcMoney(raw) {
  if (typeof raw === 'number') return isFinite(raw) ? raw : 0;
  let s = String(raw == null ? '' : raw).trim(); if (!s) return 0;
  s = s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776)).replace(/٫/g, '.').replace(/[٬,'\s ‎‏‪-‮]/g, '');
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/^-/.test(s) || /-$/.test(s)) { neg = true; s = s.replace(/-/g, ''); }
  s = s.replace(/[^\d.]/g, '');
  if ((s.match(/\./g) || []).length > 1 || /^\d{1,3}\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) ? (neg ? -n : n) : 0;
}
function parseFlexibleDate(txt) {
  const s = String(txt || '').trim().replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6F0);
  let d, m, y, mt;
  if ((mt = s.match(/^(\d{1,2})[\/\-.\s](\d{1,2})[\/\-.\s](\d{4})$/))) { d = +mt[1]; m = +mt[2]; y = +mt[3]; }
  else if ((mt = s.match(/^(\d{4})[\/\-.\s](\d{1,2})[\/\-.\s](\d{1,2})$/))) { y = +mt[1]; m = +mt[2]; d = +mt[3]; }
  else if ((mt = s.match(/^(\d{2})(\d{2})(\d{4})$/))) { d = +mt[1]; m = +mt[2]; y = +mt[3]; }
  else return null;
  if (m < 1 || m > 12 || d < 1 || y < 1900 || y > 2200) return null;
  if (d > new Date(y, m, 0).getDate()) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function rcIsoDate(raw) {
  if (raw === undefined || raw === null || raw === '') return '';
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) return new Date(Math.round((raw - 25569) * 86400000)).toISOString().slice(0, 10);
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return parseFlexibleDate(s) || '';
}

const RC_ALIASES = {
  employee_no: ['الرقم الوظيفي', 'رقم الموظف', 'رقم وظيفي', 'الرقم', 'employee no', 'employee number'],
  full_name: ['اسم الموظف الكامل', 'اسم الموظف', 'الاسم', 'الاسم الكامل', 'الاسم الرباعي', 'اسم الموظف الكامل الرباعي واللقب', 'name', 'full name'],
  iban: ['رقم الايبان', 'الايبان', 'ايبان', 'iban', 'رقم الحساب'],
  job_title: ['العنوان الوظيفي', 'المسمي الوظيفي', 'الوظيفه', 'job title'],
  education_level: ['التحصيل الدراسي', 'الشهاده', 'المؤهل', 'المؤهل العلمي', 'education'],
  job_grade: ['الدرجه الوظيفيه', 'الدرجه', 'grade'],
  job_stage: ['المرحله الوظيفيه', 'المرحله', 'stage'],
  gender: ['الجنس', 'النوع', 'gender'],
  marital_status: ['الحاله الاجتماعيه', 'الحاله الزوجيه', 'marital status'],
  phone: ['رقم الهاتف', 'الهاتف', 'رقم الموبايل', 'الموبايل', 'رقم الواتساب', 'واتساب', 'phone'],
  location_classification: ['تصنيف الموقع', 'الموقع الجغرافي', 'موقع العمل', 'المنطقه', 'مخصصات الموقع'],
  contract_type: ['نوع العقد'], contract_salary: ['راتب العقد', 'مبلغ العقد'], contract_no: ['رقم العقد'],
  contract_start: ['بدايه العقد', 'تاريخ بدايه العقد', 'تاريخ المباشره'], contract_end: ['نهايه العقد', 'تاريخ نهايه العقد'],
};
// عناوين حقول الواجهة في البرنامج السابق (تُقبل كعناوين أعمدة أيضاً)
const UI_LABELS = { employee_no: 'الرقم الوظيفي', full_name: 'اسم الموظف الكامل (الرباعي واللقب)', iban: 'رقم الآيبان المصرفي (IBAN)', job_title: 'العنوان الوظيفي', education_level: 'التحصيل الدراسي',
  job_grade: 'الدرجة الوظيفية', job_stage: 'المرحلة الوظيفية', gender: 'الجنس', marital_status: 'الحالة الاجتماعية', phone: 'رقم الهاتف (واتساب)' };
const RC_CHECK = {
  chk_ent: { label: 'مجموع الاستحقاقات (للمطابقة)', syn: ['الاستحقاق', 'الاستحقاقات', 'مجموع الاستحقاقات', 'اجمالي الاستحقاقات', 'مجموع الاستحقاق', 'المجموع الكلي للاستحقاقات', 'مجموع الراتب', 'الراتب الكلي', 'اجمالي الراتب', 'الراتب الاجمالي', 'المجموع', 'الاجمالي', 'مجموع المستحقات', 'المستحق الكلي'] },
  chk_ded: { label: 'مجموع الاستقطاعات (للمطابقة)', syn: ['مجموع استقطاعات', 'مجموع استقطاع', 'مجموع الاستقطاعات', 'اجمالي الاستقطاعات', 'مجموع الاستقطاع', 'مجموع المستقطع', 'المجموع الكلي للاستقطاعات', 'مجموع الاستقطاعات الكلي'] },
  chk_net: { label: 'صافي الراتب (للمطابقة)', syn: ['واجب الدفع', 'المبلغ الواجب الدفع', 'الواجب الدفع', 'صافي الراتب', 'الصافي', 'صافي', 'الراتب الصافي', 'صافي المستحق', 'المبلغ الصافي', 'صافي الاستحقاق', 'صافي المبلغ', 'الصافي المستحق'] },
};
const RC_EDU_SYN = { 'جامعيه': 'بكالوريوس', 'اولي': 'بكالوريوس', 'بكلوريوس': 'بكالوريوس', 'ثانويه': 'إعدادية', 'اعداديه': 'إعدادية', 'ابتدائي': 'ابتدائية', 'متوسط': 'متوسطة', 'معهد': 'دبلوم', 'يقرا ويكتب': 'محو أمية', 'عليا': 'دبلوم عالي' };
// مفتاح موحّد للشهادة بغض النظر عن الحركات والهمزات و«ال» التعريف والتاء المربوطة والفراغات وكلمة «شهادة»:
// ابتدائية / الابتدائية / إبتدائية / ابتدائيه / ابتدائي / الإبتدائيّة → مفتاح واحد
function eduKey(s) {
  return rcNorm(s).replace(/[ئؤء]/g, m => (m === 'ؤ' ? 'و' : 'ي')).split(' ')
    .filter(w => !/^(ال)?(شهاده|خريج|حامل|مرحله|الدراسه|دراسه)$/.test(w)).map(w => (w.length > 3 ? w.replace(/^ال/, '') : w).replace(/ه$/, '').replace(/ي$/, '')).join('');
}
const EDU_SYN_K = Object.fromEntries(Object.entries(RC_EDU_SYN).map(([k, v]) => [eduKey(k), v]));
const RC_MONEY_SYN = { university_allowance: ['مخصصات جامعيه', 'المخصصات الجامعيه', 'مخصصات بحثيه', 'المخصصات البحثيه', 'مخصصات جامعيه بحثيه', 'جامعيه', 'بحثيه', 'جامعيه بحثيه'],
  // عناوين مختصرة شائعة في قوائم الرواتب (الزوجية، الأولاد، الموقع الجغرافي، استقطاع الدائرة 15%…)
  marriage_allowance: ['الزوجيه', 'زوجيه', 'مخصصات الزوجيه', 'مخصصات زوجيه', 'المخصصات الزوجيه'],
  children_allowance: ['الاولاد', 'اولاد', 'مخصصات الاولاد', 'مخصصات اولاد'],
  location_allowance: ['الموقع الجغرافي', 'الموقع', 'مخصصات الموقع', 'مخصصات الموقع الجغرافي', 'مخصصات موقع', 'موقع جغرافي'],
  hazard_allowance: ['خطوره', 'الخطوره', 'مخصصات الخطوره', 'مخصصات خطوره'],
  engineering_allowance: ['هندسيه', 'مخصصات هندسيه', 'الهندسيه'], professional_allowance: ['مهنيه', 'مخصصات مهنيه', 'المهنيه'],
  craft_allowance: ['حرفه', 'مخصصات حرفه', 'الحرفه'], position_allowance: ['منصب', 'مخصصات المنصب', 'المنصب'],
  retirement_15_entitlement: ['مساهمه الدائره 15%', 'مساهمه الدائره', 'حصه الدائره 15%', 'حصه الدائره'],
  retirement_15_deduction: ['استقطاع الدائره 15%', 'استقطاع الدائره', 'استقطاع 15%', 'التوقيفات 15%'],
  other_deduction: ['استقطاعات اخري', 'استقطاعات اخر ي', 'استقطاع اخري', 'استقطاعات اخرى', 'اخري', 'استقطاعات متفرقه'] };
const RC_LABELS = { gender: 'الجنس', marital_status: 'الحالة الاجتماعية', phone: 'رقم الهاتف', location_classification: 'تصنيف الموقع',
  contract_type: 'نوع العقد', contract_salary: 'راتب العقد', contract_no: 'رقم العقد', contract_start: 'بداية العقد', contract_end: 'نهاية العقد' };
const CSV_LABELS = { employee_no: 'الرقم الوظيفي', full_name: 'اسم الموظف الكامل', iban: 'رقم الآيبان', job_title: 'العنوان الوظيفي', education_level: 'التحصيل الدراسي', job_grade: 'الدرجة الوظيفية', job_stage: 'المرحلة الوظيفية' };

const matchers = E => ({
  edu(v) { const n = rcNorm(v); if (!n) return { val: '', bad: false }; const k = eduKey(v), hit = E.EDUCATION_LEVELS.find(x => rcNorm(x) === n) || RC_EDU_SYN[n] || E.EDUCATION_LEVELS.find(x => eduKey(x) === k) || EDU_SYN_K[k]; return hit ? { val: hit, bad: false } : { val: '', bad: true }; },
  loc(v) { const n = rcNorm(v); if (!n) return { val: '', bad: false }; const hit = E.LOCATION_CLASSIFICATIONS.find(c => c.key === v.trim() || rcNorm(c.label) === n || rcNorm(c.label).startsWith(n) || (n.length > 3 && rcNorm(c.label).includes(n))); return hit ? { val: hit.key, bad: false } : { val: '', bad: true }; },
  gender(v) { const n = rcNorm(v); if (!n) return { val: '', bad: false }; if (['ذكر', 'ذ', 'male', 'm', 'رجل'].includes(n)) return { val: 'ذكر', bad: false }; if (['انثي', 'انثى', 'ا', 'female', 'f', 'امراه', 'ام'].includes(n)) return { val: 'أنثى', bad: false }; return { val: '', bad: true }; },
  marital(v, gender) {
    const n = rcNorm(v); if (!n) return { val: '', bad: false };
    const f = gender === 'أنثى';
    const map = [[['اعزب', 'عزباء', 'عازب', 'باكر', 'single'], f ? 'باكر' : 'أعزب'], [['متزوج', 'متزوجه', 'married'], f ? 'متزوجة' : 'متزوج'],
      [['مطلق', 'مطلقه', 'divorced'], f ? 'مطلقة' : 'مطلق'], [['ارمل', 'ارمله', 'widow', 'widowed'], f ? 'أرملة' : 'أرمل']];
    const hit = map.find(([ks]) => ks.includes(n));
    return hit ? { val: hit[1], bad: false } : { val: '', bad: true };
  },
});

// ---------------- كشف العناوين وربط الأعمدة ----------------
function rcDetectHdrRows(rows) {
  let n = 0;
  for (let r = 0; r < Math.min(4, rows.length - 1); r++) {
    const cells = (rows[r] || []).map(v => (v == null ? '' : String(v).trim())).filter(Boolean);
    if (cells.length < 2 && r > 0) break;
    const num = cells.filter(c => /^[\d.,\-\/ ]+$/.test(c)).length;
    if (cells.length && num / cells.length < .2) n++; else break;
  }
  return Math.max(1, n);
}
function rcMergedHeaders(rows, nHdr, ncol) {
  const out = Array(ncol).fill('');
  const parts = Array.from({ length: ncol }, () => []);
  for (let r = 0; r < nHdr; r++) {
    let carry = '';
    for (let i = 0; i < ncol; i++) {
      const v = (rows[r] || [])[i]; const c = v == null ? '' : String(v).replace(/\s+/g, ' ').trim();
      let use = c;
      if (!c && r < nHdr - 1) { use = carry; } else if (c) carry = r < nHdr - 1 ? c : '';
      if (use && parts[i][parts[i].length - 1] !== use) parts[i].push(use);
    }
  }
  parts.forEach((p, i) => { out[i] = p.join(' ').trim(); });
  return out;
}
const RC_STOP = new Set(['ال', 'من', 'في', 'عن', 'الي', 'علي', 'مبلغ', 'قيمه']);
function rcStem(w) { w = w.replace(/^ال/, ''); return w.length > 4 ? w.replace(/(يه|ات|ون|ين|ه)$/, '') : w; }
function rcTok(s) { return rcNorm(s).split(' ').map(rcStem).filter(w => w && !RC_STOP.has(w)); }
function rcFuzzyPick(name, fields, used) {
  const nt = new Set(rcTok(name)); if (!nt.size) return null;
  let best = null, bs = 0;
  fields.forEach(f => {
    if (used.has(f.id)) return;
    const labs = [f.label].concat(f.money ? (RC_MONEY_SYN[f.key] || []) : (RC_ALIASES[f.key] || []));
    labs.forEach(l => {
      const ft = new Set(rcTok(l)); if (!ft.size) return;
      const inter = [...ft].filter(w => nt.has(w)).length;
      let sc = inter / new Set([...ft, ...nt]).size;
      if (inter === ft.size) sc = Math.max(sc, .72 + .04 * inter);
      if (sc > bs) { bs = sc; best = f; }
    });
  });
  return bs >= .5 ? best : null;
}
function rcBuildColMap(E, headers) {
  const aliasNorm = {};
  Object.keys(RC_ALIASES).forEach(k => { aliasNorm[k] = RC_ALIASES[k].map(rcNorm); });
  Object.keys(UI_LABELS).forEach(k => { aliasNorm[k].push(rcNorm(UI_LABELS[k])); });
  const money = [...E.ENTITLEMENT_FIELDS, ...E.DEDUCTION_FIELDS];
  const seen = {};
  return headers.map(h => {
    const n = rcNorm(h); if (!n) return null;
    const textKey = Object.keys(aliasNorm).find(k => aliasNorm[k].includes(n));
    if (textKey) return { key: textKey, money: false };
    const ck = Object.keys(RC_CHECK).find(k => RC_CHECK[k].syn.some(x => rcNorm(x) === n));
    if (ck) return { key: ck, money: false, check: true };
    const matches = money.filter(c => rcNorm(c.label) === n || (RC_MONEY_SYN[c.key] || []).includes(n) || rcNorm(c.label).replace(/ \(.*\)$/, '') === n);
    if (!matches.length) return null;
    const occ = seen[n] || 0; seen[n] = occ + 1;
    return { key: (matches[occ] || matches[matches.length - 1]).key, money: true };
  });
}
function rcFieldList(E, contract) {
  const Lb = k => RC_LABELS[k] || CSV_LABELS[k] || k;
  const textKeys = ['employee_no', 'full_name', 'iban', 'job_title', 'education_level']
    .concat(contract ? ['contract_type', 'contract_no', 'contract_salary', 'contract_start', 'contract_end'] : ['job_grade', 'job_stage'])
    .concat(['gender', 'marital_status', 'phone', 'location_classification']);
  const out = textKeys.map(k => ({ id: 't:' + k, key: k, money: false, label: Lb(k), group: 'text' }));
  E.ENTITLEMENT_FIELDS.forEach(f => out.push({ id: 'm:' + f.key, key: f.key, money: true, label: f.label, group: 'ent' }));
  E.DEDUCTION_FIELDS.forEach(f => out.push({ id: 'm:' + f.key, key: f.key, money: true, label: f.label, group: 'ded' }));
  Object.keys(RC_CHECK).forEach(k => out.push({ id: 'c:' + k, key: k, money: false, check: true, label: RC_CHECK[k].label, group: 'chk' }));
  return out;
}
function rcDetectHdrStart(rows) {
  const cnt = r => (rows[r] || []).filter(v => v != null && String(v).trim() !== '').length;
  const lim = Math.min(10, rows.length - 1); let mx = 0;
  for (let r = 0; r < lim; r++) mx = Math.max(mx, cnt(r));
  let r = 0;
  while (r < lim - 1 && (cnt(r) <= 1 || (cnt(r) <= 2 && mx >= 6)) && cnt(r + 1) >= 2) r++;
  return r;
}
const rcColLetter = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

// محطة ربط الأعمدة: الكشف التلقائي (نفس autoIds في البرنامج السابق)
function payAuto({ rows, off, hdrN }) {
  const E = lib().engine(), contract = lib().st.program === 'contract';
  const fields = rcFieldList(E, contract), byId = new Map(fields.map(f => [f.id, f]));
  const all = rows || [];
  if (off == null || off < 0) off = rcDetectHdrStart(all);
  const rs = all.slice(off);
  if (hdrN == null || hdrN < 0) hdrN = rcDetectHdrRows(rs);
  const ncol = Math.max(...all.slice(0, 50).map(r => (r || []).length), 1);
  const N = Math.max(1, hdrN);
  const headers = rcMergedHeaders(rs, N, ncol);
  const lower = Array.from({ length: ncol }, (_, i) => { const v = (rs[N - 1] || [])[i]; return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); });
  const lowerOnly = [];
  let ids = Array(ncol).fill('');
  if (hdrN > 0) {
    const toId = c => c ? (c.check ? 'c:' : (c.money ? 'm:' : 't:')) + c.key : '';
    const res = rcBuildColMap(E, headers).map(toId);
    const low = hdrN > 1 ? lower : headers;
    const lowMap = hdrN > 1 ? rcBuildColMap(E, low).map(toId) : [];
    const dup = new Set(); res.forEach(x => { if (x) dup.add(x); });
    lowMap.forEach((x, i) => { if (!res[i] && x && !dup.has(x) && (x.startsWith('m:') || headers[i] === low[i])) { res[i] = x; dup.add(x); lowerOnly.push(i); } });
    const used = new Set(res.filter(Boolean));
    const isTotal = h => /(^| )(مجموع|اجمالي|الاجمالي|المجموع|صافي|الصافي)( |$)/.test(rcNorm(h));
    headers.forEach((h, i) => { if (res[i] || !h || isTotal(h)) return; const f = rcFuzzyPick(h, fields, used); if (f) { res[i] = f.id; used.add(f.id); } });
    lowMap.forEach((x, i) => { if (!res[i] && x && !used.has(x)) { res[i] = x; used.add(x); lowerOnly.push(i); } });
    // عمود رُبط تلقائياً بحقل نصي وقيمه أرقام مبالغ (مثل «الموقع الجغرافي» و«الزوجية» في قوائم الرواتب) يُربط بحقل المبلغ المقابل
    const NUMERIC_TWIN = { 't:location_classification': 'm:location_allowance', 't:marital_status': 'm:marriage_allowance', 't:education_level': 'm:cert_allowance', 't:job_title': null };
    const numericCol = i => { let num = 0, all = 0; for (const r of rs.slice(N, N + 400)) { const v = (r || [])[i]; if (v == null || String(v).trim() === '') continue; all++; const x = rcMoney(v); if (x !== null && x !== undefined && !isNaN(x) && /^[\s\d.,٠-٩٫٬-]+$/.test(String(v).trim())) num++; } return all >= 3 && num / all >= .8; };
    res.forEach((x, i) => { const tw = NUMERIC_TWIN[x]; if (tw && !res.includes(tw) && numericCol(i)) res[i] = tw; });
    ids = res; while (ids.length < ncol) ids.push('');
  }
  return { off, hdrN, ncol, headers, lower, lowerOnly, ids, sig: headers.map(rcNorm).join('|'), fields: fields.map(f => ({ id: f.id, label: f.label, group: f.group })), letters: Array.from({ length: ncol }, (_, i) => rcColLetter(i)) };
}

// ---------------- المحطة ١: الأشهر وعدد رواتب كل شهر ----------------
const UNDO_KEY = 'import_undo', LINKS_KEY = 'import_links', TABLES = ['employee_job_data', 'employee_social', 'employees', 'salary_changes', 'retired_employees'];
const undoList = () => { const v = lib().setting(UNDO_KEY); return Array.isArray(v) ? v : []; };
function payStart() {
  const { getAll, activeMonth, lockedMonths, can } = lib();
  if (!can('payroll', 'add')) fail('لا تملك صلاحية لهذا الإجراء');
  const cnt = {}; getAll('employees').forEach(e => { if (e.payroll_month) cnt[e.payroll_month] = (cnt[e.payroll_month] || 0) + 1; });
  return { cnt, active: activeMonth(), locked: lockedMonths(), manager: lib().isManager(), hasUndo: undoList().some(x => !x.undone) };
}

// ---------------- المحطة ٣: بناء خطة الاستيراد (قبل أي حفظ) ----------------
let plan = null;
function payPlan({ rows, hidden, colMap, startRow, headers, month, exact: exactPick, fname }) {
  const { getAll, monthBlocked, activeMonth, st, can } = lib();
  if (!can('payroll', 'add')) fail('لا تملك صلاحية لهذا الإجراء');
  if (!/^\d{4}-\d{2}$/.test(month || '')) fail('صيغة الشهر غير صحيحة');
  if (monthBlocked(month)) fail('هذا الشهر مقفل، والتعديل مقصور على المدير');
  rows = rows || []; const hid = new Set(hidden || []);
  if (rows.length < 2) fail('لا توجد بيانات');
  const has = k => colMap.some(c => c && c.key === k);
  if (!has('full_name')) fail('اربط عمود اسم الموظف');
  const anyMoney = colMap.some(c => c && c.money), hasChk = colMap.some(c => c && c.check);
  const E = lib().engine(), contract = st.program === 'contract', isActiveM = month === activeMonth();
  const exact = !!(anyMoney && exactPick);
  const employees = getAll('employees'), jobs = getAll('employee_job_data'), socs = getAll('employee_social');
  const latestMonth = employees.reduce((m, e) => (String(e.payroll_month || '') > m ? String(e.payroll_month) : m), '');
  const historical = !!latestMonth && month < latestMonth;
  const retired = getAll('retired_employees');
  const retBy = new Map(retired.map(r => [rcNoKey(r.employee_no), r]));
  const jdBy = new Map(jobs.map(j => [rcNoKey(j.employee_no), j]));
  const soBy = new Map(socs.map(s => [rcNoKey(s.employee_no), s]));
  const prBy = new Map(employees.filter(e => e.payroll_month === month).map(e => [rcNoKey(e.employee_no), e]));
  const moneyKeys = new Set([...E.ENTITLEMENT_FIELDS, ...E.DEDUCTION_FIELDS].map(f => f.key));
  const exactAbsent = exact ? [...moneyKeys].filter(k => !colMap.some(c => c && c.money && c.key === k)) : [];
  const stat = { rows: 0, created: 0, updated: 0, skipped: 0, unmatched: 0 };
  const bySheetNo = new Map();

  for (let i = startRow; i < rows.length; i++) {
    const cells = rows[i] || [];
    const v = {}, moneyVals = {}, chk = {}, blanks = [];
    colMap.forEach((c, idx) => {
      if (!c) return;
      const raw = cells[idx];
      if (raw === undefined || raw === null || String(raw).trim() === '') { if (c.money) blanks.push(c.key); return; }
      if (c.check) { chk[c.key] = Math.round(rcMoney(raw)); return; }
      if (c.money) moneyVals[c.key] = Math.round(rcMoney(raw));
      else v[c.key] = (c.key === 'contract_start' || c.key === 'contract_end') ? rcIsoDate(raw) : (c.key === 'contract_salary' ? (rcMoney(raw) || 0) : rcCellStr(raw));
    });
    if (!Object.keys(v).length && !Object.keys(moneyVals).length) continue;
    if (exact) { blanks.forEach(k => { moneyVals[k] = 0; }); exactAbsent.forEach(k => { moneyVals[k] = 0; }); }
    if (v.employee_no && !/\d/.test(String(v.employee_no)) && !Object.keys(moneyVals).some(k => Number(moneyVals[k]) > 0)) continue;
    if (!v.employee_no && v.full_name) {
      const nn = rcNorm(v.full_name);
      if (!/[ء-يa-z]{2,}/i.test(nn) || /^(المجموع|مجموع|الاجمالي|اجمالي|المجموع الكلي|الاسم|اسم الموظف|الاسم الكامل|ت|تسلسل)( |$)/.test(nn)) continue;
    }
    stat.rows++;
    if (!v.full_name) { stat.skipped++; continue; }
    const sk = v.employee_no ? rcNoKey(v.employee_no) : '~' + rcNorm(v.full_name);
    let sk2 = sk;
    if (bySheetNo.has(sk)) {
      if (sk.startsWith('~')) { stat.dupRows = (stat.dupRows || 0) + 1; (stat.dupList = stat.dupList || []).push(v.employee_no + ' — ' + v.full_name); }
      else { let n = 2; while (bySheetNo.has(sk + '#' + n)) n++; sk2 = sk + '#' + n; }
    }
    bySheetNo.set(sk2, { v, moneyVals, chk, hidden: hid.has(i), dupOf: sk2 !== sk ? sk : '' });
  }

  // مطابقة الرقم الوظيفي والاسم مع قاعدة البيانات (كل الأشهر + المتقاعدون)
  const byNo = new Map(), byName = new Map(), lastM = new Map();
  const addP = (no, name, src) => { const k = rcNoKey(no), nm = String(name || '').trim(); if (!k || !nm) return; if (!byNo.has(k)) byNo.set(k, { no: String(no), name: nm, src }); const nn = rcNorm(nm); if (nn) { if (!byName.has(nn)) byName.set(nn, new Map()); if (!byName.get(nn).has(k)) byName.get(nn).set(k, { no: String(no), name: nm, src }); } };
  jobs.forEach(j => addP(j.employee_no, j.full_name, 'cur'));
  socs.forEach(x => addP(x.employee_no, x.full_name, 'cur'));
  employees.forEach(e => { addP(e.employee_no, e.full_name, 'pay'); const k = rcNoKey(e.employee_no), m = String(e.payroll_month || ''); if (m > (lastM.get(k) || '')) lastM.set(k, m); });
  retired.forEach(r => { addP(r.employee_no, r.full_name, 'ret'); (r.payroll_records_snapshot || []).forEach(p => { const k = rcNoKey(r.employee_no), m = String(p.payroll_month || ''); if (m > (lastM.get(k) || '')) lastM.set(k, m); }); });
  const conf = [];
  const nmTag = 'بلا رقم وظيفي';
  const nearName = nn => { const out = new Map(); if (nn.split(' ').length < 2) return out; byName.forEach((m, key) => { if (key !== nn && (key.startsWith(nn + ' ') || nn.startsWith(key + ' '))) m.forEach((d, k) => out.set(k, d)); }); return out; };
  for (const [nk, ent] of bySheetNo) {
    if (!nk.startsWith('~')) continue;
    const nn = nk.slice(1), exactM = byName.get(nn) || new Map(), near = exactM.size ? new Map() : nearName(nn);
    const cand = [...(exactM.size ? exactM : near).entries()].filter(([k]) => !bySheetNo.has(k));
    const base = { nk, ent, tag: nmTag, last: '' };
    if (cand.length === 1) {
      const [k, d] = cand[0];
      conf.push(Object.assign(base, { type: 'byname', db: d, dbKey: k, last: lastM.get(k) || '', near: !exactM.size,
        opts: [['link', (exactM.size ? 'نفس الموظف: ربطه برقمه المسجل ' : 'اسم مشابه — نفس الموظف: ربطه برقم ') + d.no], ['new', 'موظف آخر: إضافته برقم مؤقت'], ['skip', 'عدم استيراده']] }));
    } else if (cand.length > 1) {
      conf.push(Object.assign(base, { type: 'multi', cands: cand,
        opts: cand.map(([k, d]) => ['link:' + k, 'ربطه بـ ' + d.no + ' — ' + d.name]).concat([['new', 'موظف آخر: إضافته برقم مؤقت'], ['skip', 'عدم استيراده']]) }));
    } else {
      conf.push(Object.assign(base, { type: 'nono', opts: [['new', 'إضافته كموظف جديد برقم مؤقت'], ['skip', 'عدم استيراده']] }));
    }
  }
  {
    const grp = new Map(); bySheetNo.forEach((e, k) => { if (e.dupOf) { if (!grp.has(e.dupOf)) grp.set(e.dupOf, []); grp.get(e.dupOf).push(k); } });
    grp.forEach((dks, nk) => {
      const db = byNo.get(nk); if (db) { const own = [nk, ...dks].find(k => rcNorm(bySheetNo.get(k).v.full_name) === rcNorm(db.name)); if (own && own !== nk) { const a = bySheetNo.get(nk), b = bySheetNo.get(own); bySheetNo.set(nk, Object.assign(b, { dupOf: '' })); bySheetNo.set(own, Object.assign(a, { dupOf: nk })); } }
      const prim = bySheetNo.get(nk), allNames = [nk, ...dks].map(k => bySheetNo.get(k).v.full_name);
      dks.forEach(dk => {
        const ent = bySheetNo.get(dk), nn = rcNorm(ent.v.full_name), same = rcNorm(prim.v.full_name) === nn;
        const cand = [...(byName.get(nn) || new Map()).entries()].filter(([k]) => !bySheetNo.has(k));
        const linkOpts = cand.map(([k, d]) => ['link:' + k, 'ربطه بـ ' + d.no + ' — ' + d.name]);
        const seen = new Set(cand.map(([k]) => k));
        const others = [...byNo.entries()].filter(([k]) => !seen.has(k) && !bySheetNo.has(k)).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name), 'ar')).map(([k, d]) => ['link:' + k, 'ربطه بـ ' + d.no + ' — ' + d.name]);
        const opts = (same ? [['skip', 'صف مكرر: عدم استيراده']] : []).concat(linkOpts, [['new', 'موظف آخر: إضافته برقم مؤقت']], same ? [] : [['skip', 'عدم استيراده']], others);
        conf.push({ type: 'dup', nk: dk, ent, tag: 'رقم مكرر في الملف', last: '', dupNo: nk, dupNames: allNames, opts });
      });
    });
  }
  for (const [nk, ent] of bySheetNo) {
    if (nk.startsWith('~') || ent.dupOf) continue;
    const fn = String(ent.v.full_name || '').trim(), db = byNo.get(nk);
    if (db) {
      if (rcNorm(db.name) !== rcNorm(fn)) conf.push({ type: 'name', nk, ent, db, last: lastM.get(nk) || '', tag: 'الاسم مختلف',
        opts: [['keep', 'استيراد الراتب مع إبقاء الاسم المسجل'], ['upd', 'استيراد وتحديث الاسم من الملف'], ['skip', 'عدم استيراد هذا الموظف']] });
    } else {
      const same = byName.get(rcNorm(fn));
      if (same && same.size) { const [ok, d] = [...same.entries()].find(([k]) => !bySheetNo.has(k)) || []; if (ok) conf.push({ type: 'no', nk, ent, db: d, dbKey: ok, last: lastM.get(ok) || '', tag: 'الرقم مختلف',
        opts: [['link', 'نفس الموظف: استيراده على رقمه المسجل'], ['new', 'موظف آخر: استيراده كموظف جديد'], ['skip', 'عدم استيراد هذا الموظف']] }); }
    }
  }
  if (!bySheetNo.size) fail('لا توجد بيانات');
  // الروابط الدائمة (قرارات سابقة للمحاسب) تُقدَّم كخيار أول
  const links = (() => { const v = lib().setting(LINKS_KEY); return Array.isArray(v) ? v : []; })();
  if (links.length) conf.forEach(c => { const l = M.findLink(links, { name: c.ent.v.full_name, empno: c.ent.v.employee_no, iban: c.ent.v.iban }); if (!l) return;
    const idx = c.opts.findIndex(o => o[0] === 'link:' + l.key || (o[0] === 'link' && c.dbKey === l.key));
    if (idx > 0) { const [o1] = c.opts.splice(idx, 1); c.opts.unshift(o1); c.savedLink = true; } else if (idx === 0) c.savedLink = true; });

  plan = { month, fname, exact, historical, anyMoney, hasChk, isActiveM, contract, colMap, startRow, rows, headers: headers || [], stat, conf, bySheetNo, jdBy, soBy, prBy, retBy, byNo, lastM, moneyKeys, retired, E };
  plan.prNet = new Map(); prBy.forEach((r, k) => plan.prNet.set(k, netOf(E, r)));
  const items = [], confBy = new Map(conf.map((c, i) => [c.nk, i]));
  for (const [nk, ent] of bySheetNo) { const ci = confBy.has(nk) ? confBy.get(nk) : -1; items.push({ nk, v: ent.v, hidden: ent.hidden, ci, choice: ci >= 0 ? conf[ci].opts[0][0] : null, on: !ent.hidden }); }
  plan.items = items;
  return { month, exact, historical, fname, items, conf: conf.map(c => ({ type: c.type, nk: c.nk, tag: c.tag, opts: c.opts, dbKey: c.dbKey || null, near: !!c.near, savedLink: !!c.savedLink, why: confWhy(c) })),
    pool: [...byNo.entries()].map(([k, d]) => ({ k, no: d.no, name: d.name })), ...analyzeAll(items) };
}
const netOf = (E, r) => { try { return E.computeEmployeeCalc(r).netSalary; } catch (_) { return 0; } };
function rcMakeExact(pr) {
  pr.absence_days = 0; pr.absence_deduct = false; pr.leave_days = 0; pr.leave_type = 'regular';
  if (pr.pay_days) delete pr.pay_days;
  pr.no_debt_cap = true; pr.from_file = true;
  return pr;
}

// سبب الاختلاف بين صف الملف والمسجل في البرنامج
const lev1 = (a, b) => { if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1); return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i); };
function nameWhy(fileName, dbName) {
  const f = rcNorm(String(fileName || '')).split(' ').filter(Boolean), d = rcNorm(String(dbName || '')).split(' ').filter(Boolean);
  if (!f.length || !d.length) return '';
  const n = Math.min(f.length, d.length); let same = 0; while (same < n && f[same] === d[same]) same++;
  if (same === n) return f.length === d.length ? '' : 'الاسم الأقصر بداية للأطول: الملف ' + f.length + ' مقاطع والبرنامج ' + d.length + ' (ثلاثي مقابل رباعي أو لقب زائد)';
  const near = f[same] && d[same] && lev1(f[same], d[same]);
  if (same >= 2 && near) return 'المقطع ' + (same + 1) + ' متقارب: «' + f[same] + '» في الملف و«' + d[same] + '» في البرنامج (قد يكون خطأ كتابة أو شخصاً آخر)';
  if (same >= 2) return 'أول ' + same + ' مقاطع متطابقة ثم يختلفان: «' + (f[same] || '—') + '» في الملف و«' + (d[same] || '—') + '» في البرنامج';
  if (same === 1) return 'المقطع الأول فقط متطابق (' + f[0] + ') والباقي مختلف';
  return 'اسم مختلف تماماً عن المسجل بهذا الرقم';
}
function confWhy(c) {
  const fn = c.ent.v.full_name || '', no = c.ent.v.employee_no || '';
  const score = () => { try { if (!c.db) return ''; const v = c.ent.v, r = M.scorePair({ name: v.full_name, empno: v.employee_no, iban: v.iban }, { name: c.db.name, empno: c.db.no, iban: c.db.iban }); return ' — النقاط ' + r.score + ' (' + r.why.map(w => w.text).join('، ') + ')'; } catch (_) { return ''; } };
  switch (c.type) {
    case 'name': return { chip: 'نفس الرقم · الاسم مختلف', text: 'الرقم ' + no + ' موجود في البرنامج باسم «' + (c.db && c.db.name) + '» وفي الملف باسم «' + fn + '». ' + nameWhy(fn, c.db && c.db.name) + score() };
    case 'no': return { chip: 'نفس الاسم · الرقم مختلف', text: 'الاسم مطابق لـ«' + (c.db && c.db.name) + '» لكن رقمه في الملف ' + (no || 'فارغ') + ' وفي البرنامج ' + (c.db && c.db.no) + '.' };
    case 'byname': return { chip: c.near ? 'بلا رقم · اسم مقارب' : 'بلا رقم · اسم مطابق', text: c.near ? 'لا رقم وظيفي للصف؛ الاسم قريب من «' + (c.db && c.db.name) + '» (' + (c.db && c.db.no) + '). ' + nameWhy(fn, c.db && c.db.name) : 'لا رقم وظيفي للصف؛ الاسم مطابق لـ«' + (c.db && c.db.name) + '» (' + (c.db && c.db.no) + ').' };
    case 'multi': return { chip: 'بلا رقم · أكثر من موظف', text: 'لا رقم وظيفي للصف والاسم يطابق أكثر من موظف في البرنامج.' };
    case 'nono': return { chip: 'بلا رقم · لا مقابل له', text: 'لا رقم وظيفي للصف ولا يوجد موظف بهذا الاسم في البرنامج.' };
    case 'dup': return { chip: 'رقم مكرر في الملف', text: 'الرقم ' + (c.dupNo || no) + ' مكتوب في الملف لأكثر من اسم.' };
  }
  return null;
}

// ---------------- تحليل لوحة المطابقة (يُعاد مع كل قرار) ----------------
const TXT_LBL = { full_name: 'الاسم', job_title: 'العنوان الوظيفي', education_level: 'الشهادة', job_grade: 'الدرجة', job_stage: 'المرحلة', iban: 'الآيبان', gender: 'الجنس', marital_status: 'الحالة الاجتماعية' };
function analyzeAll(items) {
  const { month, conf, bySheetNo, jdBy, soBy, prBy, retBy, byNo, lastM, exact, historical, moneyKeys, E, prNet } = plan;
  const LBL = {}; [...E.ENTITLEMENT_FIELDS, ...E.DEDUCTION_FIELDS].forEach(f => { LBL[f.key] = f.label; });
  const mt = matchers(E), normT = x => rcNorm(String(x == null ? '' : x)), gradeN = x => /^\d+(\.0+)?$/.test(String(x || '')) ? String(Number(x)) : String(x || '');
  const base = { absence_days: 0, absence_deduct: false, leave_days: 0, leave_type: 'regular' };
  const targetKey = it => {
    const c = it.ci >= 0 ? conf[it.ci] : null; if (!c) return it.nk;
    const ch = it.choice;
    if (c.type === 'name' && !(ch && ch.startsWith('link:'))) return it.nk;
    if (ch === 'new' || ch === 'skip') return null;
    return ch && ch.startsWith('link:') ? ch.slice(5) : c.dbKey;
  };
  const out = items.map(it => {
    const ent = bySheetNo.get(it.nk), v = ent.v, mv = ent.moneyVals, k = targetKey(it), c = it.ci >= 0 ? conf[it.ci] : null;
    const jd = k ? jdBy.get(k) : null, so = k ? soBy.get(k) : null, pr = k ? prBy.get(k) : null, ret = k ? retBy.get(k) : null, db = k ? byNo.get(k) : null;
    let ex = 'new';
    if (ret && !jd) ex = 'ret'; else if (pr) ex = 'diff'; else if (jd || so || db) ex = 'addpay';
    const diffs = [];
    if (pr) {
      Object.keys(mv).forEach(f => { if (moneyKeys.has(f)) { const pv = Number(pr[f]) || 0, fv = Number(mv[f]) || 0; if (pv !== fv) diffs.push({ k: 'm', f, label: LBL[f] || f, pv, fv }); } });
      if (!diffs.length) ex = 'match';
    }
    const keepProf = historical && !!jd, prof = jd || so;
    if (prof) {
      const cur = Object.assign({}, so || {}, jd || {});
      const addT = (f, fileVal, curVal, note) => { if (fileVal && curVal !== undefined && normT(fileVal) !== normT(curVal)) diffs.push({ k: 't', f, label: TXT_LBL[f] || f, pv: curVal || '—', fv: fileVal, info: !!note || keepProf, note }); else if (fileVal && !curVal) diffs.push({ k: 't', f, label: TXT_LBL[f] || f, pv: '—', fv: fileVal, info: keepProf }); };
      if (v.full_name && cur.full_name) addT('full_name', v.full_name, cur.full_name, c && c.type === 'name' && it.choice === 'keep' ? 'يبقى الاسم المسجل' : '');
      if (v.job_title) addT('job_title', v.job_title, cur.job_title);
      if (v.education_level) { const e = mt.edu(v.education_level); addT('education_level', e.val || v.education_level, cur.education_level); }
      if (v.job_grade) addT('job_grade', gradeN(v.job_grade), gradeN(cur.job_grade));
      if (v.job_stage) addT('job_stage', gradeN(v.job_stage), gradeN(cur.job_stage));
      if (v.iban) addT('iban', v.iban, cur.iban);
      if (v.gender) { const g = mt.gender(v.gender); addT('gender', g.val || v.gender, cur.gender); }
      if (v.marital_status) { const m = mt.marital(v.marital_status, cur.gender || ''); addT('marital_status', m.val || v.marital_status, cur.marital_status); }
      if (ex === 'match' && diffs.some(d => !d.info)) ex = 'diff';
    }
    const merged = Object.assign({}, base, pr || {}, mv, { employee_no: (pr && pr.employee_no) || v.employee_no || '', payroll_month: month });
    if (exact) rcMakeExact(merged);
    const after = netOf(E, merged), before = pr ? prNet.get(k) : null;
    const off = !it.on || it.choice === 'skip';
    const status = off ? 'off' : (c ? 'conf' : ex);
    const money = pr ? null : Object.keys(mv).filter(f => moneyKeys.has(f) && Number(mv[f])).map(f => ({ label: LBL[f] || f, v: mv[f] }));
    return { key: k, ex, diffs, before, after, off, status, db: db ? { no: db.no, name: db.name } : null, hasPr: !!pr, ret: ret ? { auto: !!ret.auto_retired } : null, last: k ? (lastM.get(k) || '') : '', money };
  });
  // الغائبون عن الملف
  const hit = new Set(); items.forEach((it, i) => { if (out[i].key) hit.add(out[i].key); if (!it.nk.startsWith('~')) hit.add(it.nk); });
  const missing = []; prBy.forEach((r, k) => { if (!hit.has(k)) missing.push({ k, no: r.employee_no, name: r.full_name, net: prNet.get(k) || 0 }); });
  missing.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
  // الميزان والمجاميع
  let now = 0; prNet.forEach(v => { now += v; }); let aft = now;
  out.forEach(a => { if (a.off) return; if (a.hasPr) aft += a.after - a.before; else aft += a.after; });
  const keys = [...moneyKeys].filter(f => LBL[f]), totals = [];
  keys.forEach(f => {
    let n = 0, file = 0, af = 0; prBy.forEach(r => { n += Number(r[f]) || 0; }); af = n;
    items.forEach((it, i) => { const a = out[i], mv = bySheetNo.get(it.nk).moneyVals; if (a.off || !(f in mv)) return; const fv = Number(mv[f]) || 0; const pr = a.key ? prBy.get(a.key) : null; file += fv; af += fv - (pr ? (Number(pr[f]) || 0) : 0); });
    if (n || file || af) totals.push({ l: LBL[f], now: n, file, aft: af });
  });
  let nFile = 0; out.forEach(a => { if (!a.off) nFile += a.after; });
  return { analysis: out, missing, balance: { now, aft, nFile }, totals };
}
function payAnalyze({ items }) {
  if (!plan) fail('انتهت جلسة الاستيراد، يُرجى البدء من جديد');
  (items || []).forEach((x, i) => { const it = plan.items[i]; if (it && it.nk === x.nk) { it.choice = x.choice; it.on = x.on; } });
  return analyzeAll(plan.items);
}

// ---------------- الحفظ: نفس تسلسل importPayrollXlsx بعد لوحة المطابقة ----------------
function payCommit({ items }) {
  if (!plan) fail('انتهت جلسة الاستيراد، يُرجى البدء من جديد');
  const Lb = lib(), { getAll, put, putMany, del, log, st, monthBlocked } = Lb;
  (items || []).forEach((x, i) => { const it = plan.items[i]; if (it && it.nk === x.nk) { it.choice = x.choice; it.on = x.on; } });
  const p = plan, { month, exact, historical, anyMoney, hasChk, isActiveM, contract, colMap, startRow, rows, stat, conf, bySheetNo, byNo, moneyKeys } = p;
  if (monthBlocked(month)) fail('هذا الشهر مقفل، والتعديل مقصور على المدير');
  let { jdBy, soBy, prBy, retBy, E } = p;
  const mt = matchers(E);
  // قرارات اللوحة
  const choice = [], excluded = new Set();
  p.items.forEach(it => { const off = !it.on || it.choice === 'skip'; if (it.ci >= 0) choice[it.ci] = off ? 'skip' : it.choice; else if (off) excluded.add(it.nk); });
  // حفظ الروابط الدائمة
  {
    const links = (() => { const v = Lb.setting(LINKS_KEY); return Array.isArray(v) ? v : []; })(), add = [];
    conf.forEach((c, i) => { const a = choice[i]; if (!a || a === 'skip' || a === 'new') return;
      let key = null; if (a.startsWith('link:')) key = a.slice(5); else if (a === 'link') key = c.dbKey; else if (c.type === 'name' && (a === 'keep' || a === 'upd')) key = c.nk;
      if (!key) return; const f = { name: c.ent.v.full_name, empno: c.ent.v.employee_no, iban: c.ent.v.iban };
      add.push({ sig: M.linkSig(f), nm: M.normName(f.name).join(' '), no: f.empno ? M.numKey(f.empno) : '', iban: f.iban ? M.ibanKey(f.iban) : '', key, at: now().slice(0, 16) }); });
    if (add.length) { const sigs = new Set(add.map(x => x.sig)); put('settings', { key: LINKS_KEY, value: links.filter(l => !sigs.has(l.sig)).concat(add).slice(-5000) }); }
  }
  const nameFix = new Set(), tempNos = new Set();
  excluded.forEach(nk => { bySheetNo.delete(nk); stat.excluded = (stat.excluded || 0) + 1; });
  let tmpN = 0; byNo.forEach((d, k) => { const m = /^t(\d+)$/.exec(k); if (m) tmpN = Math.max(tmpN, Number(m[1])); });
  const reKey = (c, k, no) => { bySheetNo.delete(c.nk); if (bySheetNo.has(k)) { stat.dupRows = (stat.dupRows || 0) + 1; (stat.dupList = stat.dupList || []).push(no + ' — ' + c.ent.v.full_name); } c.ent.v.employee_no = no; bySheetNo.set(k, c.ent); };
  conf.forEach((c, i) => {
    const a = choice[i];
    if (a === 'skip') { bySheetNo.delete(c.nk); stat.idSkipped = (stat.idSkipped || 0) + 1; return; }
    if (c.type === 'byname' || c.type === 'multi' || c.type === 'nono' || c.type === 'dup' || (typeof a === 'string' && a.startsWith('link:'))) {
      if (a === 'new') { const no = 'T' + String(++tmpN).padStart(5, '0'); reKey(c, rcNoKey(no), no); tempNos.add(rcNoKey(no)); stat.tempNo = (stat.tempNo || 0) + 1; }
      else { const k = a.startsWith('link:') ? a.slice(5) : c.dbKey, d = byNo.get(k) || c.db; reKey(c, k, d.no); if (c.type === 'dup') stat.dupLinked = (stat.dupLinked || 0) + 1; else stat.byName = (stat.byName || 0) + 1; }
      return;
    }
    if (c.type === 'name') {
      if (a === 'keep') { c.ent.v.full_name = c.db.name; stat.nameKept = (stat.nameKept || 0) + 1; }
      else { nameFix.add(c.nk); stat.nameUpd = (stat.nameUpd || 0) + 1; }
    } else if (a === 'link') {
      bySheetNo.delete(c.nk); c.ent.v.employee_no = c.db.no; bySheetNo.set(c.dbKey, c.ent); stat.noLinked = (stat.noLinked || 0) + 1;
    } else stat.noNew = (stat.noNew || 0) + 1;
  });
  plan = null;   // الخطة تُستعمل مرة واحدة

  const res = S.tx(() => {
    // من في الملف وهو في المتقاعدين: المنقول تلقائياً يُعاد، والمُحال يدوياً تُضاف رواتبه إلى أرشيفه
    const manualRet = new Map(), retUpd = [];
    for (const nk of bySheetNo.keys()) {
      if (jdBy.has(nk) || !retBy.has(nk)) continue;
      const r = retBy.get(nk);
      if (r.auto_retired) { if (retireRestore(r)) stat.back = (stat.back || 0) + 1; }
      else manualRet.set(nk, r);
    }
    if (stat.back) {
      jdBy = new Map(getAll('employee_job_data').map(j => [rcNoKey(j.employee_no), j]));
      soBy = new Map(getAll('employee_social').map(s => [rcNoKey(s.employee_no), s]));
      prBy = new Map(getAll('employees').filter(e => e.payroll_month === month).map(e => [rcNoKey(e.employee_no), e]));
      E = Lb.engine();
    }
    const jobsNow = getAll('employee_job_data'), nameKeys = new Map(); jobsNow.forEach(j => { const nm = rcNorm(j.full_name || ''); if (nm) nameKeys.set(nm, rcNoKey(j.employee_no)); });
    const outJ = [], outS = [], outP = [], outChanges = [], touched = [], checks = [];
    const cs = E.settings();
    for (const [nk, { v, moneyVals, chk }] of bySheetNo) {
      if (manualRet.has(nk)) {
        const r = Object.assign({}, manualRet.get(nk)), recs = (r.payroll_records_snapshot || []).filter(x => x.payroll_month !== month);
        const old = (r.payroll_records_snapshot || []).find(x => x.payroll_month === month) || { employee_no: r.employee_no, payroll_month: month, absence_days: 0, leave_days: 0, leave_type: 'regular', notes: '' };
        const pr = Object.assign({}, old, { full_name: v.full_name || r.full_name });
        if (nameFix.has(nk)) r.full_name = v.full_name;
        Object.keys(moneyVals).forEach(k => { if (moneyKeys.has(k)) pr[k] = moneyVals[k]; });
        if (exact) rcMakeExact(pr);
        recs.push(pr); recs.sort((a, b) => String(a.payroll_month).localeCompare(String(b.payroll_month)));
        r.payroll_records_snapshot = recs; r.first_payroll_month = recs[0].payroll_month; r.last_payroll_month = recs[recs.length - 1].payroll_month;
        retUpd.push(r); stat.toRetiree = (stat.toRetiree || 0) + 1; continue;
      }
      const keepProfile = historical && jdBy.has(nk);
      const no = ((jdBy.get(nk) || soBy.get(nk) || prBy.get(nk)) || {}).employee_no || v.employee_no;
      const name = v.full_name;
      const edu = mt.edu(v.education_level || ''), loc = mt.loc(v.location_classification || '');
      if (edu.bad) stat.unmatched++; if (loc.bad) stat.unmatched++;
      const incJ = { full_name: name };
      if (v.iban) incJ.iban = v.iban;
      if (v.job_title) incJ.job_title = v.job_title;
      if (edu.val) incJ.education_level = edu.val;
      if (loc.val) incJ.location_classification = loc.val;
      if (moneyVals.location_allowance !== undefined) {
        const amt = Math.round(Number(moneyVals.location_allowance) || 0);
        if (amt > 0) {
          const hit = E.LOCATION_CLASSIFICATIONS.find(c => Math.round(Number(cs[c.settingsKey]) || 0) === amt);
          if (hit) { if (incJ.location_classification !== hit.key) { stat.locFixed = (stat.locFixed || 0) + 1; } incJ.location_classification = hit.key; }
          else stat.locNoMatch = (stat.locNoMatch || 0) + 1;
        } else {
          const prev = jdBy.get(nk);
          if ((prev && prev.location_classification) || incJ.location_classification) { stat.locFixed = (stat.locFixed || 0) + 1; }
          incJ.location_classification = '';
        }
      }
      if (contract) {
        ['contract_type', 'contract_no', 'contract_start', 'contract_end'].forEach(k => { if (v[k]) incJ[k] = v[k]; });
        const csal = v.contract_salary || moneyVals.base_salary;
        if (csal) incJ.contract_salary = csal;
      } else {
        if (v.job_grade) incJ.job_grade = /^\d+(\.0+)?$/.test(v.job_grade) ? String(Number(v.job_grade)) : v.job_grade;
        if (v.job_stage) incJ.job_stage = /^\d+(\.0+)?$/.test(v.job_stage) ? String(Number(v.job_stage)) : v.job_stage;
      }
      let jd = jdBy.get(nk);
      const isNewJd = !jd;
      jd = Object.assign(jd ? { ...jd } : E.rcJobStub(no, name), incJ);
      if (tempNos.has(nk)) jd.temp_no = true;
      if (!contract && !jd.job_grade && jd.job_title) { const g = E.findOfficialGradeForTitle(jd.job_title); if (g) jd.job_grade = g; }
      if (!keepProfile || nameFix.has(nk)) outJ.push(keepProfile ? Object.assign({ ...jdBy.get(nk) }, { full_name: name }) : jd);
      const g = mt.gender(v.gender || '');
      if (g.bad) stat.unmatched++;
      let so = soBy.get(nk);
      const gender = g.val || (so && so.gender) || '';
      const m = mt.marital(v.marital_status || '', gender);
      if (m.bad) stat.unmatched++;
      so = so ? { ...so } : E.rcSocialStub(no, name);
      so.full_name = name;
      if (g.val) so.gender = g.val;
      if (m.val) so.marital_status = m.val;
      if (v.phone) { let ph = v.phone.replace(/[\s-]/g, ''); if (/^7\d{9}$/.test(ph)) ph = '0' + ph; so.phone = ph; }
      if (!so.tax_principle && so.gender && so.marital_status && !['متزوج', 'متزوجة'].includes(so.marital_status)) so.tax_principle = E.taxFor(so.gender, so.marital_status, '');
      if (!keepProfile) outS.push(so); else { stat.payOnly = (stat.payOnly || 0) + 1; if (nameFix.has(nk) && soBy.has(nk)) outS.push(Object.assign({ ...soBy.get(nk) }, { full_name: name })); }
      let pr = prBy.get(nk);
      const isNewPr = !pr;
      if (anyMoney || pr) {
        pr = pr ? { ...pr } : { employee_no: no, payroll_month: month, absence_days: 0, absence_deduct: false, leave_days: 0, leave_type: 'regular', notes: '' };
        pr.full_name = name;
        const src = keepProfile ? Object.assign({}, v, incJ.education_level ? { education_level: incJ.education_level } : {}) : jd;
        ['iban', 'job_title', 'education_level', 'job_grade', 'job_stage'].forEach(k => { let val = src[k]; if (keepProfile && (k === 'job_grade' || k === 'job_stage') && /^\d+(\.0+)?$/.test(String(val || ''))) val = String(Number(val)); if (val !== undefined && val !== '') pr[k] = val; else if (keepProfile && (pr[k] === undefined || pr[k] === '') && jd[k]) pr[k] = jd[k]; });
        Object.keys(moneyVals).forEach(k => { if (moneyKeys.has(k)) pr[k] = moneyVals[k]; });
        if (exact) rcMakeExact(pr);
        outP.push(pr);
        if (Object.keys(chk).length) checks.push({ no, name, pr, chk });
        if (isNewPr) {
          const net = E.computeEmployeeCalc(pr).netSalary;
          outChanges.push({ employee_no: no, employee_name: name, payroll_month: month, old_salary: 0, new_salary: net, difference: Math.round(net),
            reasons: [{ reason: 'اضافة موظف جديد', notes: '', changed_by: st.user ? st.user.username : '', changed_at: now() }] });
        }
      }
      if (isNewJd && !prBy.has(nk) && !soBy.has(nk)) { stat.created++; const other = nameKeys.get(rcNorm(name)); if (other && other !== nk) stat.nameDup = (stat.nameDup || 0) + 1; } else if (!keepProfile) stat.updated++;
      touched.push(no);
    }
    // نسخة ما قبل الاستيراد للتراجع
    const cacheOf = { employee_job_data: getAll('employee_job_data'), employee_social: getAll('employee_social'), employees: getAll('employees'), salary_changes: [], retired_employees: p.retired };
    const parts = { employee_job_data: outJ, employee_social: outS, employees: outP, salary_changes: outChanges, retired_employees: retUpd };
    const snap = {}; TABLES.forEach(t => { const mp = new Map((cacheOf[t] || []).map(x => [x.id, x])); const prior = [], fresh = []; (parts[t] || []).forEach((x, i) => { if (x && x.id != null && mp.has(x.id)) prior.push(JSON.parse(JSON.stringify(mp.get(x.id)))); else fresh.push(i); }); snap[t] = { prior, fresh }; });
    const keys = {};
    keys.employee_job_data = putMany('employee_job_data', outJ);
    keys.employee_social = putMany('employee_social', outS);
    keys.employees = putMany('employees', outP);
    keys.salary_changes = putMany('salary_changes', outChanges);
    keys.retired_employees = []; for (const r of retUpd) keys.retired_employees.push(put('retired_employees', r));
    {
      const rec = { id: Date.now(), at: now(), month, file: p.fname || '', by: st.user ? st.user.username : '', n: touched.length, undone: false, t: {} };
      TABLES.forEach(t => { const s = snap[t]; const ks = keys[t] || []; rec.t[t] = { prior: s.prior, created: s.fresh.map(i => ks[i]).filter(k => k != null) }; });
      put('settings', { key: UNDO_KEY, value: undoList().concat([rec]).slice(-5) }); stat.undoId = rec.id;
    }
    log('create', 'employees', '', `استيراد رواتب من Excel: ${touched.length} (${month})`);
    return { touched, checks };
  });
  const { touched, checks } = res;
  if (!anyMoney && isActiveM) { for (const no of touched) { try { Lb.tryAutoCreate(no); } catch (_) {} } }
  stat.exact = exact;
  finishCtx = { stat, touched, checks, month, hasChk, anyMoney, isActiveM, contract, colMap, startRow, rows, headers: p.headers };
  return { recalc: !!(anyMoney && !exact && touched.length), n: touched.length, month };
}
// بعد قرار إعادة الاحتساب: مطابقة مجاميع الملف، الأعمدة غير المربوطة، مزامنة الشهر المفعّل، والملخص
let finishCtx = null;
function payFinish({ keys }) {
  if (!finishCtx) fail('انتهت جلسة الاستيراد، يُرجى البدء من جديد');
  const Lb = lib(), { getAll } = Lb, f = finishCtx; finishCtx = null;
  const { stat, touched, checks, month, hasChk, anyMoney, isActiveM, contract, colMap, startRow, rows } = f;
  let recalcN = 0;
  if (keys && keys.length && anyMoney && !stat.exact && touched.length) recalcN = recalc(touched, month, keys);
  if (hasChk) {
    const E2 = Lb.engine(), emps = getAll('employees'), bad = [];
    checks.forEach(c => {
      const rec = emps.find(e => e.employee_no === c.no && e.payroll_month === month) || c.pr;
      let k; try { k = E2.computeEmployeeCalc(rec); } catch (_) { return; }
      const got = { chk_ent: k.totalEntitlements, chk_ded: k.totalDeductions, chk_net: k.netSalary }, diffs = [];
      Object.keys(c.chk).forEach(key => { const d = Math.round(got[key] - c.chk[key]); if (Math.abs(d) > 1) diffs.push({ key, label: RC_CHECK[key].label.replace(/ \(.*\)$/, ''), file: c.chk[key], prog: got[key], d }); });
      if (diffs.length) bad.push({ no: c.no, name: c.name, diffs, why: whyDiff(rec, k) });
    });
    stat.chk = { n: checks.length, bad };
  }
  if (anyMoney) {
    const hdr = f.headers || [], un = [];
    colMap.forEach((c, idx) => {
      if (c) return;
      let num = 0;
      for (let i = startRow; i < Math.min(rows.length, startRow + 400); i++) { const x = (rows[i] || [])[idx]; if (x !== '' && x != null && Math.abs(rcMoney(x)) >= 250 && !/[a-zA-Z\u0621-\u064A]{3,}/.test(String(x))) num++; }
      if (num >= 1) un.push(rcColLetter(idx) + (hdr[idx] ? ' «' + hdr[idx] + '»' : ''));
    });
    if (un.length) stat.unmappedCols = un;
  }
  stat.month = month; stat.otherMonth = !isActiveM;
  if (isActiveM) { try { const rs = P.setMonth({ month, confirm: true }); stat.moved = rs.moved; stat.back = (stat.back || 0) + (rs.back || 0); } catch (_) {} }
  // اكتمال البيانات لمن شملهم الاستيراد
  const cnt = { full: 0, part: 0, min: 0 }, E3 = Lb.engine();
  const jm = new Map(getAll('employee_job_data').map(j => [j.employee_no, j])), sm = new Map(getAll('employee_social').map(s => [s.employee_no, s]));
  const jf = ['iban', 'education_level', 'job_title', 'location_classification', ...(contract ? ['contract_type', 'contract_salary', 'contract_start', 'contract_end'] : ['job_grade', 'job_stage'])], sf = ['gender', 'marital_status', 'tax_principle'];
  const filled = (r, k) => !!r && (k === 'contract_salary' ? E3.contractBaseSalary(r) > 0 : r[k] !== undefined && r[k] !== null && String(r[k]).trim() !== '');
  const memo = new Map();
  touched.forEach(no => { if (!memo.has(no)) { const have = jf.filter(k => filled(jm.get(no), k)).length + sf.filter(k => filled(sm.get(no), k)).length, tot = jf.length + sf.length; memo.set(no, have === tot ? 'full' : (have === 0 ? 'min' : 'part')); } cnt[memo.get(no)]++; });
  return { stat, cnt, recalcN };
}
function whyDiff(rec, k) {
  const w = [];
  if (Number(rec.absence_days) > 0) w.push('غياب ' + rec.absence_days + ' يوم مطبق على السجل');
  if (Number(rec.leave_days) > 0) w.push('إجازة ' + rec.leave_days + ' يوم مطبقة على السجل');
  if (Number(rec.pay_days) > 0 && Number(rec.pay_days) < 30) w.push('أيام صرف ' + rec.pay_days);
  if (k.capApplied) w.push('سقف استقطاع الديون خفّض السلفة/الاستقطاع');
  if (!w.length) w.push('على الأغلب عمود مبالغ غير مربوط أو مربوط بحقل آخر');
  return w.join('، ');
}
// إعادة المنقول تلقائياً إلى المتقاعدين (rwbRetireRestore)
function retireRestore(r) {
  const { getAll, put, del, ns } = lib();
  if (getAll('employee_job_data').some(j => j.employee_no === r.employee_no)) return false;
  if (r.job_data_snapshot) put('employee_job_data', r.job_data_snapshot);
  if (r.social_data_snapshot && !getAll('employee_social').some(s => s.employee_no === r.employee_no)) put('employee_social', r.social_data_snapshot);
  (r.payroll_records_snapshot || []).forEach(x => S.put(ns('employees'), JSON.parse(JSON.stringify(x))));
  del('retired_employees', r.id);
  return true;
}

// ---------------- إعادة احتساب الحقول التلقائية بعد الاستيراد (اختياري) ----------------
const RECALC_KEYS = ['cert_allowance', 'craft_allowance', 'retirement_15_entitlement', 'engineering_allowance', 'hazard_allowance', 'professional_allowance', 'location_allowance', 'marriage_allowance', 'children_allowance', 'income_tax', 'social_care', 'retirement_withholding_10', 'retirement_15_deduction', 'advance_deduction'];
function recalcFields() { const E = lib().engine(), all = [...E.ENTITLEMENT_FIELDS, ...E.DEDUCTION_FIELDS]; return RECALC_KEYS.map(k => ({ key: k, label: (all.find(x => x.key === k) || {}).label || k })); }
function recalc(touched, month, keys) {
  const { getAll, putMany, log } = lib();
  const chosen = (keys || []).filter(k => RECALC_KEYS.includes(k)); if (!chosen.length) return 0;
  const E = lib().engine(), socs = getAll('employee_social'), jobs = getAll('employee_job_data');
  const out = getAll('employees').filter(e => e.payroll_month === month && touched.includes(e.employee_no)).map(r => {
    const soc = socs.find(x => x.employee_no === r.employee_no), jd = jobs.find(x => x.employee_no === r.employee_no);
    const base = Number(r.base_salary) || 0, edu = r.education_level || (jd && jd.education_level) || '', title = r.job_title || (jd && jd.job_title) || '', grade = r.job_grade || (jd && jd.job_grade) || '';
    const set = {
      cert_allowance: () => E.computeCertAllowance(edu, base), craft_allowance: () => E.computeCraftAllowance(edu, base),
      retirement_15_entitlement: () => E.computeRetirement15(base), engineering_allowance: () => E.computeEngineeringAllowance(title, base),
      hazard_allowance: () => E.computeHazardAllowance(title, grade, base, r.full_name), professional_allowance: () => E.computeProfessionalAllowance(title, edu, grade, base),
      location_allowance: () => E.computeLocationAllowance(jd ? jd.location_classification : null),
      marriage_allowance: () => E.computeMarriageAllowance(soc), children_allowance: () => E.computeChildrenAllowance(soc),
      income_tax: () => E.computeIncomeTax(soc, base), social_care: () => E.computeSocialCareDeduction(base),
      retirement_withholding_10: () => E.computeRetirementWithholding10(base), retirement_15_deduction: () => E.computeRetirement15(base),
      advance_deduction: () => E.computeAdvanceDeduction(r.employee_no, r.payroll_month),
    };
    const n = Object.assign({}, r), tn = (jd && jd.contract_type) || '';
    chosen.forEach(k => { try { n[k] = (lib().st.program === 'contract' && E.ctHiddenOf(tn).includes(k)) ? 0 : Math.round(E.ctWith(tn, set[k]) || 0); } catch (_) {} });
    return n;
  });
  putMany('employees', out);
  log('update', 'employees', '', `إعادة احتساب البيانات المستوردة: ${out.length} × ${chosen.length}`);
  return out.length;
}

// ---------------- التراجع عن آخر استيراد ----------------
function undoInfo() { return undoList().slice().reverse().map(x => ({ id: x.id, at: x.at, month: x.month, file: x.file, by: x.by, n: x.n, undone: !!x.undone })); }
function undo({ id }) {
  const { put, putMany, del, log, can } = lib();
  if (!can('payroll', 'add')) fail('لا تملك صلاحية لهذا الإجراء');
  const list = undoList(), rec = list.find(x => x.id === id), latest = list.slice().reverse().find(x => !x.undone);
  if (!rec || rec.undone || rec !== latest) fail('يمكن التراجع عن آخر استيراد فقط');
  S.tx(() => {
    for (const t of TABLES) { const s = rec.t[t]; if (!s) continue;
      for (const k of s.created) del(t, k);
      if (s.prior.length) putMany(t, s.prior); }
    rec.undone = true; rec.undone_at = now(); put('settings', { key: UNDO_KEY, value: list });
    log('update', 'employees', '', 'تراجع عن استيراد ' + rec.month);
  });
  return true;
}

module.exports = { payAuto, payStart, payPlan, payAnalyze, payCommit, payFinish, recalcFields, undoInfo, undo, _t: { eduKey, rcNorm, rcNoKey, rcMoney, rcBuildColMap } };
