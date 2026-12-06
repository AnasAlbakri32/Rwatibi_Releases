/* محرك مطابقة الاستيراد: توحيد الأسماء + مطابقة بالنقاط + تصنيف + روابط دائمة.
   دوال نقية (بلا واجهة) تعمل في المتصفح وفي Node للاختبار. الاسم الأصلي لا يتغير أبداً: التوحيد نسخة للمقارنة فقط. */
(function(root){
  'use strict';
  const TITLES = new Set(['السيد', 'السيده', 'المهندس', 'المهندسه', 'الدكتور', 'الدكتوره', 'الست', 'الاستاذ', 'الاستاذه', 'الحاج', 'الحاجه', 'د', 'م', 'دكتور', 'مهندس', 'استاذ', 'ست', 'سيد', 'سيده']);
  const DEFAULT_W = {iban: 50, nid_or_birth: 40, name3: 30, empno: 15, mother: 10, hire: 10, dept: 10, grade_ok: 10, salary_higher: -20, empno_other_name: -40, confirm_min: 80, probable_min: 50};

  const digits = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  // توحيد الاسم → نص للمقارنة
  function normName(s){
    let x = String(s == null ? '' : s).replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ؤ]/g, 'و').replace(/[ئ]/g, 'ي').replace(/[^؀-ۿa-zA-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    let tk = x.split(' ').filter(Boolean);
    // إزالة الألقاب الوظيفية (إن بقي اسم)
    const noT = tk.filter(w => !TITLES.has(w)); if(noT.length) tk = noT;
    // دمج «عبد + اسم»: عبد الله / عبدالله / عبد اللة → عبدالله ؛ وكذلك «أبو/ابو» لا تُدمج
    const out = [];
    for(let i = 0; i < tk.length; i++){
      if(tk[i] === 'عبد' && tk[i + 1]){ out.push('عبد' + tk[i + 1]); i++; }
      else if(/^عبد.+/.test(tk[i]) && tk[i] !== 'عبد') out.push(tk[i]);
      else out.push(tk[i]);
    }
    return out;
  }
  function splitName(s){
    const t = normName(s);
    return {tokens: t, name: t[0] || '', father: t[1] || '', grand: t[2] || '', fourth: t[3] || '', surname: t.slice(4).join(' '), text: t.join(' ')};
  }
  const lev1 = (a, b) => { if(a === b) return true; if(Math.abs(a.length - b.length) > 1) return false; let i = 0; while(i < a.length && i < b.length && a[i] === b[i]) i++; if(a.length === b.length) return a.slice(i + 1) === b.slice(i + 1); return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i); };
  // مستوى تطابق اسمين: exact | core3 | prefix | partial | fuzzy | none  (اللقب لا يُعتمد عليه؛ التشابه التقريبي لا يطابق أبداً)
  function nameLevel(a, b){
    const x = Array.isArray(a) ? a : normName(a), y = Array.isArray(b) ? b : normName(b);
    if(!x.length || !y.length) return 'none';
    if(x.join(' ') === y.join(' ')) return 'exact';
    const n = Math.min(x.length, y.length); let same = 0; while(same < n && x[same] === y[same]) same++;
    if(same >= 3) return 'core3';                       // ثلاثي متطابق مهما اختلف الرابع/اللقب
    if(same === n && n >= 2) return n >= 3 ? 'prefix' : 'partial';   // الأقصر بادئة للأطول
    if(x.length >= 3 && y.length >= 3){      // مقطع واحد متقارب فقط (حسن/حسين، محمد/محمود)
      let diff = 0, ok = true; for(let i = 0; i < 3; i++){ if(x[i] !== y[i]){ diff++; if(!lev1(x[i], y[i])) ok = false; } }
      if(diff === 1 && ok) return 'fuzzy';
    }
    return 'none';
  }
  const nameIsMatch = lv => lv === 'exact' || lv === 'core3' || lv === 'prefix';
  const numKey = v => String(digits(v)).replace(/\s+/g, '').replace(/\.0+$/, '').replace(/^0+(?=\d)/, '').toLowerCase();
  const ibanKey = v => String(digits(v)).replace(/\s+/g, '').toUpperCase();
  const dateKey = v => { const s = String(digits(v)).trim(); const m = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s) || /(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s); if(!m) return ''; return m[1].length === 4 ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; };
  const txt = v => normName(v).join(' ');
  const gnum = v => { if(v == null || String(v).trim() === '') return null; const n = Number(digits(v)); return isFinite(n) ? n : null; };

  // نقاط التطابق بين صف الملف وموظف البرنامج. الحقول: name, empno, iban, nid, birth, mother, hire, dept, grade, stage, nominal
  function scorePair(f, e, W){
    W = Object.assign({}, DEFAULT_W, W || {});
    let score = 0; const why = [];
    const add = (pts, txtAr) => { score += pts; why.push({pts, text: txtAr}); };
    const lv = nameLevel(f.name, e.name);
    if(f.iban && e.iban && ibanKey(f.iban) === ibanKey(e.iban)) add(W.iban, 'الآيبان مطابق');
    if((f.nid && e.nid && numKey(f.nid) === numKey(e.nid)) || (dateKey(f.birth) && dateKey(f.birth) === dateKey(e.birth))) add(W.nid_or_birth, f.nid && e.nid && numKey(f.nid) === numKey(e.nid) ? 'الرقم الوطني مطابق' : 'تاريخ الميلاد مطابق');
    if(nameIsMatch(lv)) add(W.name3, lv === 'exact' ? 'الاسم مطابق بعد التوحيد' : 'الاسم الثلاثي مطابق بعد التوحيد');
    const noSame = f.empno && e.empno && numKey(f.empno) === numKey(e.empno);
    if(noSame) add(W.empno, 'الرقم الوظيفي مطابق');
    if(f.mother && e.mother && txt(f.mother) === txt(e.mother)) add(W.mother, 'اسم الأم مطابق');
    if(dateKey(f.hire) && dateKey(f.hire) === dateKey(e.hire)) add(W.hire, 'تاريخ التعيين مطابق');
    if(f.dept && e.dept && txt(f.dept) === txt(e.dept)) add(W.dept, 'القسم مطابق');
    const gf = gnum(f.grade), ge = gnum(e.grade);
    if(gf != null && ge != null){
      // الدرجة 1 أعلى درجة: القديم لا يكون أعلى من الحالي، والمرحلة القديمة ≤ الحالية في نفس الدرجة
      const sf = gnum(f.stage), se = gnum(e.stage);
      if(gf > ge || (gf === ge && (sf == null || se == null || sf <= se))) add(W.grade_ok, 'الدرجة والمرحلة منطقية (القديم ≤ الحالي)');
    }
    const nf = Number(f.nominal), ne = Number(e.nominal);
    if(nf > 0 && ne > 0 && nf > ne && !f.justified) add(W.salary_higher, 'الاسمي القديم أعلى من الحالي دون مبرر');
    if(noSame && (lv === 'none')) add(W.empno_other_name, 'نفس الرقم الوظيفي لكن الاسم مختلف تماماً');
    return {score, why, level: lv, fuzzy: lv === 'fuzzy', partial: lv === 'partial'};
  }
  // تعارضات داخل الملف: رقم واحد لشخصين، آيبان واحد لشخصين، وصفوف مكررة
  function fileIssues(rows){
    const byNo = new Map(), byIban = new Map(), seen = new Map(), out = {conflict: new Set(), dupRow: new Set(), reasons: new Map()};
    const note = (i, t) => { (out.reasons.get(i) || out.reasons.set(i, []).get(i)).push(t); };
    rows.forEach((r, i) => {
      const k = r.empno ? numKey(r.empno) : '', ib = r.iban ? ibanKey(r.iban) : '', sig = [k, ib, txt(r.name)].join('|');
      if(seen.has(sig)){ out.dupRow.add(i); note(i, 'صف مكرر في الملف'); } else seen.set(sig, i);
      if(k){ const o = byNo.get(k); if(o !== undefined && !nameIsMatch(nameLevel(rows[o].name, r.name))){ out.conflict.add(i); out.conflict.add(o); note(i, 'رقم وظيفي واحد لشخصين مختلفين في الملف'); } else if(o === undefined) byNo.set(k, i); }
      if(ib){ const o = byIban.get(ib); if(o !== undefined && !nameIsMatch(nameLevel(rows[o].name, r.name))){ out.conflict.add(i); out.conflict.add(o); note(i, 'آيبان واحد لشخصين مختلفين في الملف'); } else if(o === undefined) byIban.set(ib, i); }
    });
    return out;
  }
  // تصنيف صف: confirmed | probable | conflict | new | dupfile
  function classify(f, emps, W, ctx){
    W = Object.assign({}, DEFAULT_W, W || {}); ctx = ctx || {};
    if(ctx.dupRow) return {status: 'dupfile', cands: [], best: null, reasons: ['صف مكرر في الملف']};
    const cands = emps.map(e => Object.assign({e}, scorePair(f, e, W))).filter(c => c.score >= W.probable_min || c.fuzzy || c.partial).sort((a, b) => b.score - a.score);
    // آيبان واحد لشخصين: مطابقة الآيبان مع اسم مختلف تماماً
    const ibanClash = emps.find(e => f.iban && e.iban && ibanKey(f.iban) === ibanKey(e.iban) && nameLevel(f.name, e.name) === 'none');
    const noClash = emps.filter(e => f.empno && e.empno && numKey(f.empno) === numKey(e.empno) && nameLevel(f.name, e.name) === 'none' && !(f.iban && e.iban && ibanKey(f.iban) === ibanKey(e.iban)));
    if(ctx.fileConflict || ibanClash || (noClash.length && !cands.some(c => nameIsMatch(c.level))))
      return {status: 'conflict', cands, best: cands[0] || null, reasons: (ctx.fileReasons || []).concat(ibanClash ? ['الآيبان مسجل لموظف باسم مختلف'] : [], noClash.length ? ['الرقم الوظيفي مسجل لموظف باسم مختلف'] : [])};
    if(!cands.length) return {status: 'new', cands, best: null, reasons: ['لا مقابل له في البرنامج']};
    const best = cands[0], strong = cands.filter(c => c.score >= W.probable_min);
    if(best.score >= W.confirm_min && strong.length === 1 && !best.fuzzy) return {status: 'confirmed', cands, best, reasons: best.why.map(w => w.text)};
    return {status: 'probable', cands, best, reasons: best.why.map(w => w.text).concat(best.fuzzy ? ['اسم متقارب (لا يُطابق تلقائياً)'] : [], strong.length > 1 ? ['أكثر من مرشح'] : [])};
  }

  // روابط دائمة (قرارات المحاسب): تُحفظ في الإعدادات تحت المفتاح import_links وتُطبَّق قبل النقاط. الربط الداخلي بمفتاح الموظف.
  const linkSig = f => [normName(f.name).join(' '), f.empno ? numKey(f.empno) : '', f.iban ? ibanKey(f.iban) : ''].join('|');
  function findLink(links, f){
    const s = linkSig(f), nm = normName(f.name).join(' ');
    return (links || []).find(l => l.sig === s) || (links || []).find(l => l.nm === nm && l.no === (f.empno ? numKey(f.empno) : '')) || null;
  }
  const api = {DEFAULT_W, normName, splitName, nameLevel, nameIsMatch, scorePair, fileIssues, classify, linkSig, findLink, numKey, ibanKey};
  if(typeof module !== 'undefined' && module.exports) module.exports = api; else root.RwbImportMatch = api;
})(typeof window !== 'undefined' ? window : globalThis);
