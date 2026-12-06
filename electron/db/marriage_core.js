// استمارة بيان قيام الزوجية وعدد الأولاد (محاسبة 93): منقولة حرفياً من marriage_form.js بالبرنامج السابق (build / hashOf / html)
// مع بيئة تحاكي متغيّراته العامة، ليطابق ناتجها البرنامج السابق تماماً.
/* eslint-disable */
module.exports = function make(G) {
  const { employeesCache, employeeJobDataCache, employeeSocialCache, activePayrollMonth, payrollCalcSettings, isChildEligibleForAllowance, calcAge, computeMarriageAllowance, fmt, fmtDate, rwbHeadNames } = G;
  const window = { __orgName: G.orgName, __directorateName: G.directorateName };
  const E = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const NOTES = [
    ['1', 'تشير الى أحكام المادة الثالثة من قرار مجلس قيادة الثورة المنحل المرقم (315) في 27/2/1980، وتُعتمد البيانات التي تُدوَّن في الاستمارة التي تُقدَّم عن قيام الزوجية وعدد الأولاد أساساً لاستحقاق وصرف المخصصات الزوجية ومخصصات الأولاد وفق تعليمات تصدرها وزارة المالية، ويُحرم من المخصصات لسنة واحدة من أعطى بيانات كاذبة عن زواجه أو عن الأولاد وتُسترد منه المخصصات التي تقاضاها بصورة زائدة خلال السنة المالية علاوةً على العقوبات التي تُفرض عليه وفق القوانين المرعية.'],
    ['2', 'يُقطع استحقاق الأولاد عن المذكورين أدناه استناداً الى أحكام المادة الأولى من القرار أعلاه:'],
    ['-', '1 ـ الأولاد الذين أكملوا الثامنة عشرة وغير مستمرين على الدراسة.'],
    ['-', '2 ـ الأولاد الذين أكملوا العشرين سنة ولم ينهوا الدراسة الثانوية.'],
    ['-', '3 ـ الأولاد الذين أكملوا الرابعة والعشرين ولم ينهوا الدراسة الجامعية أو العليا.'],
    ['-', '4 ـ البنات المتزوجات أو الموظفات أو العاملات اللواتي لهن مورد لمعيشتهن.'],
    ['-', '5 ـ يُلاحَظ منشور عام وزارة المالية/الأمور المالية المرقم (10) لسنة 1985 والمنشور بالكتاب السنوي لدائرة المحاسبة (12) لسنة 1985 ص 224 منه، ومنشورها رقم 308/2/1/31 في 16/2/1986 المنشور بكتاب دائرة المحاسبة (14) لسنة 1986 ص 133 منه.'],
    ['-', '6 ـ يُراعى قرار مجلس قيادة الثورة المنحل المرقم 881 الصادر بتاريخ 29/11/1987 بشأن صرف مخصصات الطفل الرابع والذي يليه يولد بعد نفاذ القرار أعلاه (يُعتبر القرار نافذاً من 7/12/1987).']
  ];
  const num = n => (typeof fmt === 'function' ? fmt(n) : String(n));
  const isoParts = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? {y: m[1], m: m[2], d: m[3]} : {y: '', m: '', d: ''}; };
  const addYears = (iso, n) => { const p = isoParts(iso); return p.y ? (Number(p.y) + n) + '-' + p.m + '-' + p.d : ''; };

  function find(no){
    const emps = (employeesCache || []).filter(e => e.employee_no === no);
    const emp = emps.find(e => e.payroll_month === activePayrollMonth) || emps.sort((a, b) => String(a.payroll_month).localeCompare(b.payroll_month)).pop() || null;
    const jd = (employeeJobDataCache || []).find(j => j.employee_no === no) || null;
    const soc = (employeeSocialCache || []).find(s => s.employee_no === no) || null;
    return {emp, jd, soc};
  }

  // لقطة بيانات الاستمارة لموظف
  function build(no){
    const {emp, jd, soc} = find(no);
    if(!jd && !emp) return null;
    const month = emp ? emp.payroll_month : activePayrollMonth;
    const s = payrollCalcSettings, per = s.child_allowance_per_child || 0, max = s.child_allowance_max_count || 0;
    const kids = (soc && soc.children) || []; let counted = 0;
    const et = []; String((jd && jd.full_name) || (emp && emp.full_name) || '').trim().split(/\s+/).filter(Boolean).forEach(w => { if((w === 'الله' || w === 'الدين') && et.length) et[et.length - 1] += ' ' + w; else et.push(w); });
    const triple = nm => { const w = String(nm || '').trim().split(/\s+/).filter(Boolean); if(w.length >= 3 || !w.length) return String(nm || '').trim(); return [nm.trim(), et[0], et[1]].filter(Boolean).join(' '); };
    const rows = kids.map(c => {
      // الأهلية بشروط المنح فقط (تاريخ إضافة الولد في البرنامج لا يُعدّ سبب قطع)
      const elig = isChildEligibleForAllowance(Object.assign({}, c, {added_date: ''}), month); let cut = false, cutDate = '', reason = '', monthOnly = false;
      if(elig){ if(counted < max) counted++; else { cut = true; reason = 'تجاوز الحد الأعلى (' + max + ')'; } }
      else {
        cut = true; const age = calcAge(c.birth_date);
        if(c.gender === 'أنثى'){ reason = 'كاسبة'; }
        else if(c.education_or_job === 'كاسب'){ reason = 'كاسب'; cutDate = addYears(c.birth_date, s.child_male_earner_age_limit + 1); }
        else if(c.education_or_job === 'طالب'){
          if(age !== null && age > s.child_male_student_age_limit){ reason = 'تجاوز سن الدراسة'; cutDate = addYears(c.birth_date, s.child_male_student_age_limit + 1); }
          else { reason = 'بلغ 18 دون تأييد استمرار الدراسة'; cutDate = addYears(c.birth_date, 18); }
        } else reason = 'غير مستحق';
      }
      if(cut && !cutDate && /^(تجاوز الحد|كاسبة|غير مستحق)/.test(reason)) { cutDate = String(month) + '-01'; monthOnly = true; } // الشهر الذي توقف فيه الاستحقاق (شهر احتساب الاستمارة) عند عدم توفر تاريخ أدق
      return {name: triple(c.name), gender: c.gender || '', birth: c.birth_date || '', job: c.education_or_job || '', amount: per, cut, cutDate, reason, monthOnly};
    });
    const spouse = soc ? computeMarriageAllowance(soc) : 0;
    const kidsSum = rows.length * per;                        // مخصصات جميع الأولاد في الاستمارة
    const cutSum = rows.filter(r => r.cut).length * per;      // غير المستحقين حسب شروط البرنامج (من لديه تأييد دراسة يُعدّ مستحقاً)
    const sum = spouse + kidsSum;                             // المجموع = الزوجية + مخصصات جميع الأولاد
    const netKids = kidsSum - cutSum;                         // صافي مخصصات الأولاد المستحقة الصرف
    const ms = soc && soc.marital_status || '';
    return {
      empNo: no, name: (jd && jd.full_name) || (emp && emp.full_name) || '', job: (emp && emp.job_title) || (jd && jd.job_title) || '',
      org: (typeof rwbHeadNames === 'function' ? rwbHeadNames().main : ''), dept: [window.__orgName, window.__directorateName].filter(Boolean).join(' — ') || (typeof rwbHeadNames === 'function' ? rwbHeadNames().sub : ''),
      spouseJob: (soc && soc.spouse_occupation) || '', spouseNat: (soc && soc.spouse_nationality) || '',
      marital: ms, maritalDate: (soc && soc.marital_date) || '', month,
      rows, sum, cutSum, netKids, spouse, net: spouse + netKids
    };
  }

  const hashOf = d => JSON.stringify([d.empNo, d.name, d.job, d.marital, d.maritalDate, d.spouseJob, d.spouseNat, d.month, d.rows.map(r => [r.name, r.gender, r.birth, r.job, r.cut, r.cutDate]), d.net]);

  function html(d, meta){
    const B = '1px solid #000', cell = 'border:' + B + ';padding:3px 5px;', c = 'text-align:center;';
    const married = /^(متزوج|متزوجة)$/.test(d.marital), widow = /^(أرمل|أرملة)$/.test(d.marital), div = /^(مطلق|مطلقة)$/.test(d.marital);
    const md = d.maritalDate ? isoParts(d.maritalDate) : null;
    const dateSlot = (on) => '<td style="' + cell + c + 'direction:ltr;font-size:11px">' + (on && md ? md.d + ' / ' + md.m + ' / ' + md.y : '&nbsp;&nbsp;/&nbsp;&nbsp;/&nbsp;&nbsp;200') + '</td>';
    const pad = Math.max(0, 8 - d.rows.length);
    const body = d.rows.map((r, i) => { const p = isoParts(r.birth); return '<tr style="height:26px"><td style="' + cell + c + '">' + (i + 1) + '</td><td style="' + cell + '">' + E(r.name) + '</td><td style="' + cell + c + '">' + E(r.gender) + '</td>' +
      '<td style="' + cell + c + '">' + p.d + '</td><td style="' + cell + c + '">' + p.m + '</td><td style="' + cell + c + '">' + p.y + '</td><td style="' + cell + c + '">' + E(r.job) + '</td>' +
      '<td style="' + cell + c + '">' + num(r.amount) + '</td><td style="' + cell + c + 'font-size:10px">' + (r.cut ? (r.cutDate ? (r.monthOnly ? E(isoParts(r.cutDate).m + ' / ' + isoParts(r.cutDate).y) : E(fmtDate(r.cutDate))) + '<br>' : '') + '<span style="font-size:9px">' + E(r.reason) + '</span>' : '') + '</td><td style="' + cell + c + '">' + (r.cut ? num(r.amount) : '') + '</td></tr>'; }).join('') +
      Array.from({length: pad}, () => '<tr style="height:26px">' + ('<td style="' + cell + '">&nbsp;</td>').repeat(10) + '</tr>').join('');
    const box = (lab, val) => '<tr><td style="' + cell + 'width:22%;font-weight:700;background:#f4f4f4">' + lab + '</td><td style="' + cell + '">' + (val ? E(val) : '&nbsp;') + '</td></tr>';
    const front = '<div style="page-break-after:always;font-size:12px;color:#000;direction:rtl;max-width:194mm;margin:0 auto;display:flex;flex-direction:column;min-height:262mm">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b style="font-size:12px">محاسبة 93</b><div style="font-weight:800;font-size:18px;text-align:center;flex:1">استمارة بيان قيام الزوجية وعدد الأولاد</div><span style="font-size:10px;direction:ltr">' + E(meta.no) + '</span></div>' +
      '<table style="width:100%;border-collapse:collapse;margin-bottom:6px">' + box('الاسم الكامل', d.name) + box('الوظيفة', d.job) + box('الوزارة', d.dept) + box('الدائرة', d.org) + box('مهنة الزوج / الزوجة', d.spouseJob) + '</table>' +
      '<table style="width:100%;border-collapse:collapse;margin-bottom:8px"><tr><td style="' + cell + 'font-weight:700;background:#f4f4f4;width:14%">الحالة الزوجية</td>' +
      '<td style="' + cell + c + (married ? 'font-weight:800' : '') + '">متزوج ' + (married ? '☑' : '☐') + '</td>' + '<td style="' + cell + c + (widow ? 'font-weight:800' : '') + '">أرمل ' + (widow ? '☑' : '☐') + '</td>' + '<td style="' + cell + c + (div ? 'font-weight:800' : '') + '">مطلق ' + (div ? '☑' : '☐') + '</td>' +
      '<td style="' + cell + c + 'font-weight:700;background:#f4f4f4">جنسية الزوج/الزوجة</td></tr>' +
      '<tr><td style="' + cell + 'font-weight:700;background:#f4f4f4">التاريخ</td>' + dateSlot(married) + dateSlot(widow) + dateSlot(div) + '<td style="' + cell + c + '">' + E(d.spouseNat) + '</td></tr></table>' +
      '<div style="font-weight:800;margin:4px 0">أسماء الأولاد</div>' +
      '<table style="width:100%;border-collapse:collapse"><thead><tr style="background:#f4f4f4"><th rowspan="2" style="' + cell + '">ت</th><th rowspan="2" style="' + cell + '">الاسم</th><th rowspan="2" style="' + cell + '">الجنس</th><th colspan="3" style="' + cell + '">تاريخ التوليد</th><th rowspan="2" style="' + cell + 'font-size:10.5px">المهنة أو المرحلة الدراسية</th><th rowspan="2" style="' + cell + 'font-size:10.5px">المبلغ المستحق</th><th colspan="2" style="' + cell + '">قطع الاستحقاق</th></tr>' +
      '<tr style="background:#f4f4f4"><th style="' + cell + '">يوم</th><th style="' + cell + '">شهر</th><th style="' + cell + '">سنة</th><th style="' + cell + '">التاريخ</th><th style="' + cell + '">المبلغ</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<table style="width:62%;border-collapse:collapse;margin:8px 0 0 auto"><tr><td style="' + cell + '">المجموع</td><td style="' + cell + c + 'width:30%">' + num(d.sum) + '</td></tr>' +
      '<tr><td style="' + cell + '">يُطرح: مخصصات الأولاد غير المستحقة</td><td style="' + cell + c + '">' + num(d.cutSum) + '</td></tr>' +
      '<tr><td style="' + cell + '">صافي مخصصات الأولاد المستحقة الصرف</td><td style="' + cell + c + '">' + num(d.netKids) + '</td></tr>' +
      '<tr><td style="' + cell + '">مخصصات الزوجية</td><td style="' + cell + c + '">' + num(d.spouse) + '</td></tr>' +
      '<tr style="font-weight:800;background:#f4f4f4"><td style="' + cell + '">صافي الاستحقاق</td><td style="' + cell + c + '">' + num(d.net) + '</td></tr></table>' +
      '<div style="border-top:2px solid #000;margin-top:14px;padding-top:8px;line-height:1.9;font-size:11.5px">أؤيد بأن المعلومات المبينة أعلاه صحيحة ومطابقة للواقع وأتعهد بإبلاغ الدائرة عن أية تغييرات تطرأ على حالتي الاجتماعية وعدد أولادي خلال شهر واحد من تاريخ وقوعها، وقد اطلعتُ على الملاحظات المدوّنة في ظهر هذه الاستمارة وأصادق على محتويات هذا البيان.</div>' +
      '<div style="margin-top:auto;padding-top:18px;display:flex;direction:rtl">' +
      [['توقيع مقدم البيان', (function(){ const q = isoParts(meta.date); return '<bdo dir="ltr" style="font-weight:600">' + q.d + ' / ' + q.m + ' / ' + q.y + '</bdo>'; })()], ['المسؤول عن الصرف', ''], ['الأمر بالصرف', ''], ['رئيس الدائرة', '']].map(x =>
        '<div style="flex:1;height:36mm;padding:4px 6px;text-align:center"><div style="font-weight:800;font-size:11.5px">' + x[0] + '</div><div style="font-size:10.5px;margin-top:3px">' + (x[1] || '&nbsp;') + '</div></div>').join('') + '</div>' +
      '<div style="margin-top:10px;font-size:9px;color:#555;display:flex;justify-content:space-between"><span>شهر الاحتساب: ' + E(d.month || '') + '</span><span>صدرت بواسطة: ' + E(meta.by || '') + '</span></div></div>';
    return front;
  }

  return { build, hashOf, html, NOTES };
};
