// شرح مبدأ ضريبة الدخل وشرح احتساب الراتب بالتفصيل: منقول حرفياً من explain.js بالبرنامج السابق (buildTax / buildSalary)
// مع بيئة تحاكي متغيّراته العامة، ليطابق الشرح البرنامج السابق خطوة بخطوة. يُعرض في الواجهة ويُطبع.
/* eslint-disable */
module.exports = function make(G) {
  const { amG, fmt, esc, employeeSocialCache, employeeJobDataCache, taxTablesCache, payrollCalcSettings } = G;
  const { TAX_PRINCIPLES, taxTableFor, taxColumnIndex, taxRowIndex, isChildEligibleForAllowance, calcAge, computeEmployeeCalc, LOCATION_CLASSIFICATIONS, lookupSalaryScale,
    computeCertAllowance, computeCraftAllowance, computePositionAllowance, computeHazardAllowance, computeProfessionalAllowance, computeEngineeringAllowance, computeLocationAllowance,
    computeMarriageAllowance, computeChildrenAllowance, computeRetirement15, computeIncomeTax, computeSocialCareDeduction, computeRetirementWithholding10,
    ENTITLEMENT_FIELDS, DEDUCTION_FIELDS, MANDATORY_DEDUCTION_KEYS } = G.E;
  const isContractMode = () => G.contract;
  async function ctxFor(emp){
    return {social: employeeSocialCache.find(s => s.employee_no === emp.employee_no) || null, jd: employeeJobDataCache.find(j => j.employee_no === emp.employee_no) || null};
  }
  const L = (a, e) => amG(a, e);
  const N = v => fmt(Math.round(Number(v) || 0));
  const pctS = v => (Math.round((Number(v) || 0) * 10000) / 100) + '%';
  const E = s => esc(s == null ? '' : s);
  const step = (n, h, body) => `<section class="xp-step"><span class="xp-n">${n}</span><div class="xp-sb"><h4>${h}</h4>${body}</div></section>`;
  const kv = (a, b, cls) => `<div class="xp-kv ${cls || ''}"><span>${a}</span><b>${b}</b></div>`;

  async function buildTax(emp){
    if(!emp) return null;
    const {social, jd} = await ctxFor(emp);
    const base = Math.round(Number(emp.base_salary) || 0);
    const key = (social && taxTablesCache && taxTablesCache[social.tax_principle]) ? social.tax_principle : 'table5';
    const pr = TAX_PRINCIPLES.find(p => p.key === key) || TAX_PRINCIPLES[4];
    const table = taxTableFor(key);
    const kids = (social && social.children) || [];
    const elig = kids.filter(c => isChildEligibleForAllowance(c, emp.payroll_month));
    const usesKids = key !== 'table5';
    const ci = taxColumnIndex(key, elig.length);
    let calc = 0, idx = 0, lo = 0, hi = 0, row = null, exempt = false;
    if(table && table.brackets && table.brackets.length){
      idx = taxRowIndex(table, base);
      if(idx < 0){ exempt = true; idx = 0; }
      else { lo = table.min + idx * table.step; hi = lo + table.step - 1; row = table.brackets[idx]; calc = Math.round(row[ci]); }
    }
    const stored = Math.round(Number(emp.income_tax) || 0);
    const same = stored === calc;
    const childRows = kids.length ? kids.map(c => { const ok = isChildEligibleForAllowance(c, emp.payroll_month); const age = calcAge(c.birth_date); return `<tr class="${ok ? '' : 'xp-no'}"><td>${E(c.name || c.full_name || '—')}</td><td>${c.gender || '—'}</td><td>${age == null ? '—' : age}</td><td>${E(c.education_or_job || '—')}</td><td>${ok ? '✔ ' + L('يُحتسب', 'counted') : '✖ ' + L('لا يُحتسب', 'not counted')}</td></tr>`; }).join('') : '';
    const kidsHtml = !usesKids ? `<p class="xp-note">${L('جدول هذا المبدأ (الأعزب/المطلق…) لا يتأثر بعدد الأولاد؛ قيمة واحدة لكل شريحة.', 'This table does not depend on the number of children; a single value per bracket.')}</p>` :
      `<p>${L('عدد الأولاد المؤهلين ضريبياً', 'Eligible children for tax')}: <b>${elig.length}</b> ${L('من أصل', 'of')} ${kids.length}</p>` + (childRows ? `<div class="xp-tw"><table class="xp-t2"><thead><tr><th>${L('الولد', 'Child')}</th><th>${L('الجنس', 'Gender')}</th><th>${L('العمر', 'Age')}</th><th>${L('الحالة', 'Status')}</th><th>${L('الأثر', 'Effect')}</th></tr></thead><tbody>${childRows}</tbody></table></div>` : '');
    const strip = (row && usesKids) ? `<div class="xp-strip">${row.slice(key === 'table1' ? 1 : 0, (key === 'table1' ? 1 : 0) + 9).map((v, i) => `<div class="${i === ci - (key === 'table1' ? 1 : 0) ? 'on' : ''}"><small>${i} ${L('أولاد', 'kids')}</small><b>${N(v)}</b></div>`).join('')}</div>` : '';
    const nb = (table && table.brackets) ? [-1, 0, 1].map(d => { const i = idx + d; if(i < 0 || i >= table.brackets.length) return ''; const r = table.brackets[i]; const v = r[ci]; return `<tr class="${d === 0 ? 'on' : ''}"><td>${N(table.min + i * table.step)} – ${N(table.min + i * table.step + table.step - 1)}</td><td>${N(v)}</td></tr>`; }).join('') : '';
    const body = `
      <div class="xp-sum"><div><small>${L('الراتب الاسمي', 'Nominal salary')}</small><b>${N(base)}</b></div><div class="xp-arrow">→</div><div class="xp-res"><small>${L('ضريبة الدخل الشهرية', 'Monthly income tax')}</small><b>${N(exempt ? 0 : calc)}</b></div></div>
      <div class="xp-idea"><b>${L('الفكرة باختصار', 'The idea in short')}</b><p>${L('ضريبة الدخل على راتب الموظف لا تُحسب بنسبة ثابتة من الراتب، بل تُقرأ من «جدول الضريبة الشهري» الجاهز: يُدخل الراتب الاسمي (الأساسي) فقط — دون المخصصات — فيُحدَّد صفّ الشريحة، ثم يُقرأ المبلغ من العمود الموافق لحالة الموظف (مبدأ الضريبة) وعدد أولاده المؤهلين. الجداول هي جداول ضريبة الدخل الرسمية الصادرة عن الهيئة العامة للضرائب (قسم الاستقطاع المباشر) السارية من 1/1/2017، والبرنامج يقرأ نتيجتها جاهزة.', 'Income tax is not a flat percentage. It is read from a ready-made monthly tax table: only the nominal (basic) salary is looked up, which selects a bracket row, then the amount is read from the column matching the employee\'s status (tax principle) and eligible children. The tables are the official income-tax tables of the General Commission for Taxes (Direct Deduction Dept.), effective 1/1/2017.')}</p></div>
      ${step(1, L('مبدأ الضريبة (حالة الموظف)', 'Tax principle (status)'), `<p>${L('حالة الموظف', 'Status')}: <b>${E(social ? (social.marital_status || '—') : '—')}</b></p><p>${L('الجدول المطبّق', 'Table applied')}: <b>${key === 'table5' ? L('الجدول 1 (عمود الأعزب)', 'Table 1 (single column)') : E(key.replace('table', L('الجدول ', 'Table ')))}</b></p><p class="xp-quote">${E(pr.label)}</p>${social ? '' : `<p class="xp-warn">⚠ ${L('لا يوجد سجل بيانات اجتماعية لهذا الموظف، فاعتُمد عمود الأعزب في الجدول 1 افتراضياً.', 'No social record: the single column of table 1 is assumed.')}</p>`}`)}
      ${step(2, L('أساس الاحتساب: الراتب الاسمي', 'Basis: nominal salary'), `<p>${L('الراتب الاسمي لهذا الشهر', 'Nominal salary this month')}: <b>${N(base)}</b> ${emp.job_grade ? `<small class="xp-dim">(${L('الدرجة', 'grade')} ${E(emp.job_grade)} / ${L('المرحلة', 'stage')} ${E(emp.job_stage || '')})</small>` : ''}</p>${table ? `<p>${L('أول شريحة خاضعة في هذا الجدول تبدأ من', 'First taxable bracket starts at')} <b>${N(table.min)}</b> ${L('وطول كل شريحة', 'bracket step')} <b>${N(table.step)}</b></p>` : `<p class="xp-warn">⚠ ${L('تعذّر تحميل جدول الضريبة.', 'Tax table not loaded.')}</p>`}`)}
      ${step(3, L('تحديد الشريحة', 'Finding the bracket'), exempt ? `<p class="xp-ok">${L('الراتب أقل من أول شريحة في الجدول (', 'Salary is below the first bracket of the table (')}${N(table ? table.min : 0)}${L(') فهو معفى من الضريبة: المبلغ = 0.', ') so it is exempt: tax = 0.')}</p>` : `<p>${L('رقم الشريحة', 'Bracket index')} = ⌊(${N(base)} − ${N(table ? table.min : 0)}) ÷ ${N(table ? table.step : 0)}⌋ = <b>${idx}</b></p><p>${L('الشريحة تغطي رواتب من', 'The bracket covers salaries from')} <b>${N(lo)}</b> ${L('إلى', 'to')} <b>${N(hi)}</b></p><div class="xp-tw"><table class="xp-t2"><thead><tr><th>${L('الشريحة', 'Bracket')}</th><th>${L('الضريبة', 'Tax')}</th></tr></thead><tbody>${nb}</tbody></table></div>`)}
      ${step(4, L('عدد الأولاد المؤهلين', 'Eligible children'), kidsHtml + strip)}
      ${step(5, L('النتيجة ومطابقتها للراتب', 'Result vs. the payslip'), `${kv(L('المبلغ من الجدول', 'From the table'), N(exempt ? 0 : calc))}${kv(L('المسجّل في راتب هذا الشهر', 'Recorded on this month\'s payroll'), N(stored))}<p class="${same ? 'xp-ok' : 'xp-warn'}">${same ? '✔ ' + L('المبلغان متطابقان: الضريبة المستقطعة مصدرها الجدول مباشرة.', 'They match: the deducted tax comes straight from the table.') : '⚠ ' + L('يوجد فرق: المبلغ المسجّل عُدّل يدوياً (من «متغيرات الموظف») أو تغيّرت بيانات الموظف بعد احتساب الراتب. يمكن إعادة الاحتساب من تعديل الراتب.', 'There is a difference: the recorded amount was edited manually, or the employee data changed after the payroll was calculated.')}</p>`)}`;
    return {title: {ic: '🧾', t: L('شرح مبدأ ضريبة الدخل', 'How income tax works')}, sub: `<span class="xp-emp"><b class="xp-en">${E(emp.full_name)}</b><span class="xp-eno"># ${E(emp.employee_no)}</span></span><span class="xp-mo">${E(emp.payroll_month || '')}</span>`, body};
  }
  async function buildSalary(emp){
    if(!emp) return null;
    const {social, jd} = await ctxFor(emp);
    const base = Math.round(Number(emp.base_salary) || 0), s = payrollCalcSettings, calc = computeEmployeeCalc(emp);
    const eff = calc.effectiveFields || {};
    const safe = f => { try{ return Math.round(f()); }catch(_){ return null; } };
    const edu = emp.education_level || (jd && jd.education_level) || '';
    const rt = (s.education_allowance_rates || {})[edu] || {craft: 0, cert: 0};
    const title = emp.job_title || (jd && jd.job_title) || '';
    const kids = (social && social.children) || [], elig = kids.filter(c => isChildEligibleForAllowance(c, emp.payroll_month)).length;
    const loc = jd && LOCATION_CLASSIFICATIONS.find(x => x.key === jd.location_classification);
    const scaleV = (!isContractMode() && emp.job_grade && emp.job_stage) ? lookupSalaryScale(emp.job_grade, emp.job_stage) : null;
    const E2 = { // key: [الأساس، القيمة المتوقعة]
      base_salary: [isContractMode() ? L('راتب العقد المتفق عليه', 'Contract salary') : (scaleV ? `${L('سلم الرواتب: الدرجة', 'Salary scale: grade')} ${E(emp.job_grade)} ${L('المرحلة', 'stage')} ${E(emp.job_stage)} = ${N(scaleV)}` : L('الراتب الاسمي حسب الدرجة والمرحلة من سلم الرواتب', 'Nominal salary by grade & stage from the scale')), scaleV],
      cert_allowance: [edu ? `${E(edu)}: ${pctS(rt.cert)} × ${N(base)}` : L('بلا تحصيل دراسي مسجّل', 'No education recorded'), safe(() => computeCertAllowance(edu, base))],
      craft_allowance: [edu ? `${E(edu)}: ${pctS(rt.craft)} × ${N(base)}` : '—', safe(() => computeCraftAllowance(edu, base))],
      position_allowance: [jd && jd.position ? `${E(jd.position)}: ${L('نسبة المنصب × الراتب الاسمي', 'position rate × nominal')}` : L('لا منصب', 'No position'), jd ? safe(() => computePositionAllowance(jd.position, base)) : null],
      hazard_allowance: [L('حسب العنوان الوظيفي', 'By job title') + (title ? ` «${E(title)}»` : '') + ' — ' + L('سائق/حارس مبلغ ثابت، وقانوني/غيرها نسبة من الاسمي حسب الإعدادات', 'driver/guard fixed, legal etc. % of nominal per settings'), jd ? safe(() => computeHazardAllowance(title, emp.job_grade, base, emp.full_name)) : null],
      professional_allowance: [L('حسب العنوان والتحصيل والدرجة', 'By title, education, grade'), jd ? safe(() => computeProfessionalAllowance(title, edu, emp.job_grade, base)) : null],
      engineering_allowance: [title ? `${L('العنوان', 'Title')} «${E(title)}» — ${pctS(s.engineering_allowance_rate)} ${L('إن كان هندسياً', 'if engineering')}` : '—', safe(() => computeEngineeringAllowance(title, base))],
      location_allowance: [loc ? `${E(loc.label)}` : L('لا تصنيف موقع', 'No location class'), jd ? safe(() => computeLocationAllowance(jd.location_classification)) : null],
      marriage_allowance: [social ? `${L('الحالة', 'Status')}: ${E(social.marital_status || '—')} — ${social.spouse_takes_marriage_allowance ? L('الزوج/ة يتقاضاها من دائرته — لا تُصرف', 'paid to the spouse by their employer — not paid') : L('مبلغ ثابت', 'fixed') + ' ' + N(s.marriage_allowance_amount)}` : '—', safe(() => computeMarriageAllowance(social))],
      children_allowance: [`${elig} ${L('ولد مؤهل (الحد الأقصى', 'eligible (max')} ${s.child_allowance_max_count}) × ${N(s.child_allowance_per_child)}`, safe(() => computeChildrenAllowance(social))],
      university_allowance: [L('تُدخل يدوياً', 'Manual entry'), null],
      retirement_15_entitlement: [`${pctS(s.retirement_15_rate)} × ${N(base)} (${L('مساهمة الدولة', 'state contribution')})`, safe(() => computeRetirement15(base))],
    };
    const badge = (stored, exp) => exp == null ? '' : (Math.round(stored) === exp ? `<i class="xp-b ok">${L('مطابق', 'matches')}</i>` : `<i class="xp-b no" title="${L('القيمة المتوقعة', 'Expected')}: ${N(exp)}">${L('معدّل: المتوقع', 'edited: exp.')} ${N(exp)}</i>`);
    const entRows = ENTITLEMENT_FIELDS.map(f => { const v = Number(emp[f.key]) || 0; const x = E2[f.key] || ['', null]; const ev = eff[f.key]; const adj = (ev != null && Math.round(ev) !== Math.round(v)) ? `<small class="xp-adj">${L('بعد التعديل (إجازة/غياب/أيام صرف)', 'after leave/absence')}: ${N(ev)}</small>` : ''; if(!v && !x[1] && f.key !== 'base_salary') return ''; return `<tr><td class="xp-l">${E(f.label)}</td><td class="xp-h">${x[0]}${adj}</td><td class="xp-v">${N(v)} ${badge(v, x[1])}</td></tr>`; }).join('');
    const DED = {
      income_tax: `${L('من جدول الضريبة الشهري حسب الحالة وعدد الأولاد', 'From the monthly tax table by status and children')} <a class="xp-a" data-tax="1">${L('اشرح كيف ← ', 'explain →')}</a>`,
      social_care: `${(s.social_care_rate * 100).toFixed(2)}% × ${N(base)}`,
      retirement_withholding_10: `${pctS(s.retirement_withholding_10_rate)} × ${N(base)} (${L('توقيفات المنتسب', 'employee withholding')})`,
      retirement_15_deduction: `${pctS(s.retirement_15_rate)} × ${N(base)}`,
      advance_deduction: L('قسط سلفة الشهر من سجل السلف', 'This month\'s advance instalment'),
      other_deduction: L('استقطاع يدوي', 'Manual deduction'),
    };
    const dexp = {income_tax: jd || social ? safe(() => computeIncomeTax(social, base)) : null, social_care: safe(() => computeSocialCareDeduction(base)), retirement_withholding_10: safe(() => computeRetirementWithholding10(base)), retirement_15_deduction: safe(() => computeRetirement15(base))};
    const dedRows = DEDUCTION_FIELDS.map(f => { const v = Number(emp[f.key]) || 0; if(!v && !dexp[f.key]) return ''; const eff2 = (calc.effectiveDebtFields || {})[f.key]; const cap = (eff2 != null && Math.round(eff2) !== Math.round(v)) ? `<small class="xp-adj">${L('بعد سقف الاستقطاع', 'after cap')}: ${N(eff2)}</small>` : ''; return `<tr><td class="xp-l">${E(f.label)}</td><td class="xp-h">${DED[f.key] || ''}${cap}</td><td class="xp-v">${N(v)} ${badge(v, dexp[f.key])}</td></tr>`; }).join('');
    const mand = MANDATORY_DEDUCTION_KEYS.reduce((a, k) => a + (Number(emp[k]) || 0), 0);
    const lv = Number(emp.leave_days) || 0, ab = Number(emp.absence_days) || 0;
    const body = `
      <div class="xp-sum"><div><small>${L('إجمالي الاستحقاقات', 'Total entitlements')}</small><b>${N(calc.totalEntitlements)}</b></div><div class="xp-arrow">−</div><div><small>${L('إجمالي الاستقطاعات', 'Total deductions')}</small><b>${N(calc.totalDeductions)}</b></div><div class="xp-arrow">=</div><div class="xp-res"><small>${L('صافي الراتب', 'Net salary')}</small><b>${N(calc.netSalary)}</b></div></div>
      <div class="xp-idea"><b>${L('القاعدة العامة', 'The general rule')}</b><p>${L('صافي الراتب = مجموع الاستحقاقات − مجموع الاستقطاعات. تبدأ الاستحقاقات من الراتب الاسمي (من سلم الرواتب أو عقد الموظف) وتُضاف إليه المخصصات التي تُحسب كنسبة من الاسمي أو كمبلغ ثابت بحسب شروط كل مخصص. أما الاستقطاعات فتُحسب أيضاً على الراتب الاسمي (ما عدا الضريبة فتُقرأ من جدول، والسلف تأتي من سجلها).', 'Net salary = total entitlements − total deductions. Entitlements start from the nominal salary and add allowances (a percentage of nominal or a fixed amount). Deductions are mostly computed on the nominal salary (tax is read from a table; advances come from their register).')}</p></div>
      ${step(1, L('جانب الاستحقاق (ما يُضاف للموظف)', 'Entitlements side (added)'), `<div class="xp-tw"><table class="xp-t2"><thead><tr><th>${L('البند', 'Item')}</th><th>${L('كيف احتُسب', 'How it is computed')}</th><th>${L('المبلغ', 'Amount')}</th></tr></thead><tbody>${entRows}<tr class="xp-tot"><td colspan="2">${L('مجموع الاستحقاقات', 'Total entitlements')}</td><td class="xp-v">${N(calc.totalEntitlements)}</td></tr></tbody></table></div>${(lv || ab || (calc.totalEntitlements !== Math.round(ENTITLEMENT_FIELDS.reduce((a, f) => a + (Number(emp[f.key]) || 0), 0)))) ? `<p class="xp-warn">⚠ ${L('المجموع يختلف عن جمع البنود لأن الراتب عُدّل بسبب', 'The total differs because the salary was adjusted by')}: ${lv ? L('إجازة', 'leave') + ' (' + lv + ' ' + L('يوم', 'd') + ') ' : ''}${ab ? L('غياب', 'absence') + ' (' + ab + ' ' + L('يوم', 'd') + ')' : ''}</p>` : ''}`)}
      ${step(2, L('جانب الاستقطاع (ما يُخصم من الموظف)', 'Deductions side (subtracted)'), `<div class="xp-tw"><table class="xp-t2"><thead><tr><th>${L('البند', 'Item')}</th><th>${L('كيف احتُسب', 'How it is computed')}</th><th>${L('المبلغ', 'Amount')}</th></tr></thead><tbody>${dedRows}<tr class="xp-tot"><td colspan="2">${L('مجموع الاستقطاعات', 'Total deductions')}</td><td class="xp-v">${N(calc.totalDeductions)}</td></tr></tbody></table></div>
        <p class="xp-note">${L('الاستقطاعات الإجبارية (الضريبة والرعاية الاجتماعية والتقاعد) تُقتطع كاملة دائماً، أما السلف والاستقطاعات الأخرى فتخضع لسقف الاستقطاع إن كان مفعّلاً في الإعدادات.', 'Mandatory deductions (tax, social care, retirement) are always taken in full; advances and other deductions respect the deduction cap if enabled.')}</p>`)}
      ${step(3, L('الصافي وحدّ الاستقطاع', 'Net and the deduction limit'), `${kv(L('الاستحقاقات', 'Entitlements'), N(calc.totalEntitlements))}${kv(L('الاستقطاعات الإجبارية', 'Mandatory deductions'), N(mand))}${kv(L('استقطاعات الديون (سلف وغيرها)', 'Debt deductions'), N(calc.totalDeductions - mand))}${kv(L('الصافي', 'Net'), N(calc.netSalary), 'xp-big')}
        <p class="${calc.deductionLimitExceeded ? 'xp-warn' : 'xp-ok'}">${calc.deductionLimitExceeded ? '⚠ ' + L('الاستقطاعات تجاوزت حدّ', 'Deductions exceed the') + ' ' + calc.deductionLimitPct + '% ' + L('من الاستحقاقات (الحد', 'of entitlements (limit') + ' ' + N(calc.deductionLimitMax) + L(') بزيادة', ') by') + ' ' + N(calc.deductionLimitExcess) : '✔ ' + L('الاستقطاعات ضمن حدّ', 'Deductions within the') + ' ' + calc.deductionLimitPct + '% ' + L('من الاستحقاقات (الحد', 'limit (') + ' ' + N(calc.deductionLimitMax) + ')'}</p>`)}`;
    return {title: {ic: '🧮', t: L('شرح احتساب الراتب', 'How the salary is calculated')}, sub: `<span class="xp-emp"><b class="xp-en">${E(emp.full_name)}</b><span class="xp-eno"># ${E(emp.employee_no)}</span></span><span class="xp-mo">${E(emp.payroll_month || '')}</span>`, body, wide: 960};
  }
  return { buildTax, buildSalary };
};
