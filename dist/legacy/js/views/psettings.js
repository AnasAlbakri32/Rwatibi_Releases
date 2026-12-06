// إعدادات احتساب الرواتب: نفس حقول البرنامج القديم، ونطاق خاص لكل نوع عقد بالعقود
R.views.psettings = {
  async mount(el) {
    const E = R.esc;
    let scope = '', tab = 'fam';
    const pct = v => Math.round(v * 100 * 1000) / 1000;
    async function load() {
      const d = await R.api('pset.get', { scope }), s = d.s, ctr = d.program === 'contract';
      scope = d.scope;
      const num = (id, label, v, step = 1) => `<label>${label}<input type="number" step="${step}" id="${id}" value="${v == null ? '' : v}"></label>`;
      const kw = (id, v) => `<label>كلمات العنوان الوظيفي (تفصل بينها فاصلة)<input id="${id}" value="${E((v || []).join('، '))}"></label>`;
      const chk = (id, label, on, note) => `<label class="chk full"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> <b>${label}</b></label>${note ? `<p class="note full" style="margin:0">${note}</p>` : ''}`;
      const sec = (g, t, body) => `<div class="card ps" data-g="${g}" style="margin-bottom:12px"><h4 style="margin:0 0 6px">${t}</h4><div class="form grid2">${body}</div></div>`;
      const box = f => `<label class="chk"><input type="checkbox" class="ps-col" data-k="${f.key}" ${(s.hidden_columns || []).includes(f.key) && f.key !== 'base_salary' ? '' : 'checked'} ${f.key === 'base_salary' ? 'disabled' : ''}> ${E(f.label)}</label>`;
      el.innerHTML = `<div class="page">
        <div class="bar"><span class="note" style="margin:0">أي تغيير هنا يؤثر على كل الاحتسابات التلقائية للمخصصات والاستقطاعات من الآن فصاعداً — لا يُعاد احتساب رواتب مسبقة تلقائياً.</span><span class="lg-grow"></span>
          ${d.canEdit ? '<button class="btn" id="ps-reset"><i data-ic="rotate-ccw"></i> الافتراضي</button><button class="btn primary" id="ps-save">حفظ</button>' : ''}</div>
        ${ctr ? `<div class="card" style="margin-bottom:12px"><h4 style="margin:0 0 6px">نطاق الإعدادات</h4><p class="note" style="margin:0 0 8px">يمكن أن تكون لكل نوع عقد إعدادات خاصة به، والنوع الذي لا إعدادات له يتبع الإعدادات العامة.</p>
          <div class="form"><select id="ps-scope"><option value="">الإعدادات العامة للعقود</option>${d.types.map(c => `<option value="${E(c.name)}" ${c.name === scope ? 'selected' : ''}>${E(c.name)}${c.own ? ' ' : ''}</option>`).join('')}</select></div>
          ${scope ? `<p class="note">${d.own ? 'لهذا النوع إعدادات خاصة محفوظة' : 'يتبع حالياً الإعدادات العامة — احفظ لإنشاء إعدادات خاصة به'}</p>` : ''}</div>
          <div class="card" style="margin-bottom:12px"><h4 style="margin:0 0 6px">الأعمدة الفعّالة</h4><p class="note" style="margin:0 0 8px">ألغِ تأشير العمود الذي لا ينطبق: يُصفَّر ولا يظهر في التقارير.</p>
          <div class="form grid2"><b class="full">الاستحقاقات</b>${d.ent.map(box).join('')}<b class="full">الاستقطاعات</b>${d.ded.map(box).join('')}</div></div>` : ''}
        <div class="tabs">${[['fam', 'الزوجية والأولاد'], ['edu', 'الشهادة والمهنية'], ['job', 'الوظيفة والموقع'], ['ded', 'الاستقطاعات'], ['promo', 'العلاوة والترفيع']].map(([k, v]) => `<button class="chipbtn ${tab === k ? 'on' : ''}" data-tab="${k}">${v}</button>`).join('')}</div>
        ${sec('fam', 'مخصصات الزوجية والأولاد', num('ps-mar', 'مخصصات الزوجية', s.marriage_allowance_amount) + num('ps-ch', 'مخصصات الطفل الواحد', s.child_allowance_per_child) + num('ps-chmax', 'أكثر عدد أولاد', s.child_allowance_max_count)
          + num('ps-earn', 'عمر الابن الكاسب (حد أعلى)', s.child_male_earner_age_limit) + num('ps-stud', 'عمر الابن الطالب (حد أعلى)', s.child_male_student_age_limit))}
        ${sec('edu', 'نسب الشهادة والحرفة حسب التحصيل', `<table class="lg-grid full"><thead><tr><th>التحصيل</th><th>الحرفة %</th><th>الشهادة %</th></tr></thead><tbody>${d.edu.map(l => `<tr><td>${E(l)}</td>
          <td><input type="number" step="0.01" class="cell ps-craft" data-l="${E(l)}" value="${pct(s.education_allowance_rates[l].craft)}"></td><td><input type="number" step="0.01" class="cell ps-cert" data-l="${E(l)}" value="${pct(s.education_allowance_rates[l].cert)}"></td></tr>`).join('')}</tbody></table>`)}
        ${sec('ded', 'سقف استقطاع الديون', `<p class="note full" style="margin:0">لا يتجاوز مجموع استقطاعات الديون (السلف والاستقطاعات الأخرى) هذه النسبة من الصافي قبل الديون.</p>${chk('ps-cap', 'تفعيل السقف', s.deduction_cap_enabled)}${num('ps-caprate', 'نسبة السقف %', pct(s.deduction_cap_rate), 0.01)}
          <p class="note full" style="margin:0">يظهر تنبيه إذا تجاوز مجموع الاستقطاعات هذه النسبة من الاستحقاقات.</p>${num('ps-lim', 'حد التنبيه %', s.deduction_limit_pct)}`)}
        ${sec('ded', 'مكافأة نهاية الخدمة', num('ps-end', 'عدد الأشهر لكل سنة خدمة', s.end_service_months_per_year))}
        ${sec('ded', 'الاستقطاعات الثابتة', num('ps-sc', 'نسبة الرعاية الاجتماعية', s.social_care_rate, 0.0001) + num('ps-r15', 'التقاعد 15% (النسبة %)', pct(s.retirement_15_rate), 0.01) + num('ps-r10', 'التوقيفات التقاعدية 10% (النسبة %)', pct(s.retirement_withholding_10_rate), 0.01))}
        ${sec('job', 'المخصصات الهندسية', num('ps-eng', 'النسبة %', pct(s.engineering_allowance_rate), 0.01) + kw('ps-engk', s.engineering_keywords))}
        ${sec('job', 'مخصصات الخطورة', num('ps-hd', 'مبلغ خطورة السواق', s.hazard_driver_amount) + kw('ps-hdk', s.hazard_driver_keywords) + num('ps-hg', 'مبلغ خطورة الحراس', s.hazard_guard_amount) + kw('ps-hgk', s.hazard_guard_keywords)
          + num('ps-hl', 'نسبة خطورة القانونيين %', pct(s.hazard_legal_rate), 0.01) + kw('ps-hlk', s.hazard_legal_keywords)
          + chk('ps-hae', 'تفعيل خطورة المحاسبين', s.hazard_acct_enabled, 'تُحتسب تلقائياً = الراتب الاسمي × النسبة لكل من يتضمن عنوانه الوظيفي إحدى الكلمات.') + num('ps-har', 'النسبة %', pct(s.hazard_acct_rate == null ? 0.10 : s.hazard_acct_rate), 0.01) + kw('ps-hak', s.hazard_acct_keywords)
          + chk('ps-hce', 'تفعيل خطورة مستخدمي الكمبيوتر (مخصصات الحاسبة)', s.hazard_comp_enabled, 'تُحتسب تلقائياً = الراتب الاسمي × النسبة لكل من يتضمن عنوانه أو اسمه إحدى الكلمات.') + num('ps-hcr', 'النسبة %', pct(s.hazard_comp_rate == null ? 0.10 : s.hazard_comp_rate), 0.01)
          + `<label>كلمات العنوان أو الاسم (تفصل بينها فاصلة)<input id="ps-hck" value="${E((s.hazard_comp_keywords || []).join('، '))}"></label>`)}
        ${sec('edu', 'المخصصات المهنية', num('ps-pl', 'نسبة القانونيين %', pct(s.professional_legal_rate), 0.01) + kw('ps-plk', s.professional_legal_keywords) + num('ps-ps', 'إعدادية فما فوق %', pct(s.professional_secondary_plus_rate), 0.01)
          + num('ps-pi', 'متوسطة %', pct(s.professional_intermediate_rate), 0.01) + num('ps-pb', 'دون المتوسطة %', pct(s.professional_below_intermediate_rate), 0.01))}
        ${sec('promo', 'قواعد العلاوة والترفيع', `<p class="note full" style="margin:0">الشهادة تحدد أدنى درجة يُرفَّع إليها الموظف: بكالوريوس فما فوق=1، دبلوم=2، إعدادية=3، متوسطة=4، أقل=5. بعدها يُسكَّن ويأخذ علاوات مرحلته فقط. اترك الخانة فارغة لعدم التقييد.</p><table class="lg-grid full"><thead><tr><th>التحصيل</th><th>آخر درجة بالترفيع (التسكين)</th></tr></thead><tbody>${d.edu.map(l => `<tr><td>${E(l)}</td><td><input type="number" min="1" max="10" class="cell ps-fl" data-l="${E(l)}" value="${(s.promo_edu_floor || {})[l] || ''}" placeholder="—"></td></tr>`).join('')}</tbody></table>
          ${chk('ps-lad', 'التسكين عند انتهاء تدرج العنوان الوظيفي', s.promo_title_ladder_enabled !== false, 'يُستنتج تدرج العنوان من اسمه (أقدم/أول/ثان/ثالث…) ومن درجات العناوين المسجّلة. عطّله إذا منع ترفيعاً مستحقاً.')}`)}
        ${sec('job', 'مخصصات المنصب', `<table class="lg-grid full"><thead><tr><th>المنصب</th><th>النسبة %</th><th></th></tr></thead><tbody id="ps-pos">${(s.position_rates || []).map(r => `<tr><td><input class="cell ps-pn" style="width:100%;text-align:right;direction:rtl" value="${E(r.name)}"></td><td><input type="number" step="0.01" class="cell ps-pp" value="${r.pct}"></td><td><button type="button" class="btn sm ps-pd"><i data-ic="trash-2"></i></button></td></tr>`).join('')}</tbody></table><button type="button" class="btn sm" id="ps-padd">+ منصب</button>`)}
        ${sec('job', 'مخصصات الموقع الجغرافي', num('ps-lr', 'نائي', s.location_allowance_remote) + num('ps-lu', 'ريفي', s.location_allowance_rural) + num('ps-ls', 'مركز ناحية', s.location_allowance_subdistrict_center) + num('ps-ld', 'مركز قضاء', s.location_allowance_district_center) + num('ps-lg', 'قضاء مركز المحافظة', s.location_allowance_governorate_district))}
        ${sec('edu', 'الدرجات العليا', `<label>الدرجات (تفصل بينها فاصلة)<input id="ps-hgr" value="${E((s.high_grade_override || []).join('، '))}"></label>` + num('ps-hgp', 'نسبة المهنية للدرجات العليا %', pct(s.high_grade_professional_rate), 0.01))}
      </div>`;
      const $ = id => R.$('#' + id, el), show = () => { el.querySelectorAll('.ps').forEach(c => { c.hidden = c.dataset.g !== tab; }); el.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); };
      el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; show(); }); show();
      if ($('ps-scope')) $('ps-scope').onchange = e => { scope = e.target.value; load(); };
      const wirePos = () => el.querySelectorAll('.ps-pd').forEach(b => b.onclick = () => b.closest('tr').remove()); wirePos();
      $('ps-padd').onclick = () => { $('ps-pos').insertAdjacentHTML('beforeend', '<tr><td><input class="cell ps-pn" style="width:100%;text-align:right;direction:rtl" value=""></td><td><input type="number" step="0.01" class="cell ps-pp" value="0"></td><td><button type="button" class="btn sm ps-pd"><i data-ic="trash-2"></i></button></td></tr>'); wirePos(); };
      if (!d.canEdit) return;
      $('ps-save').onclick = async () => {
        const v = id => $(id).value, r = id => Number(v(id)) / 100, K = id => v(id).split(/[،,]/).map(x => x.trim()).filter(Boolean), I = id => Math.round(Number(v(id))) || 0;
        const edu = {}; el.querySelectorAll('.ps-craft').forEach(i => { (edu[i.dataset.l] = edu[i.dataset.l] || {}).craft = Number(i.value) / 100; });
        el.querySelectorAll('.ps-cert').forEach(i => { (edu[i.dataset.l] = edu[i.dataset.l] || {}).cert = Number(i.value) / 100; });
        const ns = {
          marriage_allowance_amount: I('ps-mar'), child_allowance_per_child: I('ps-ch'), child_allowance_max_count: Number(v('ps-chmax')) || 0,
          child_male_earner_age_limit: Number(v('ps-earn')) || 0, child_male_student_age_limit: Number(v('ps-stud')) || 0, education_allowance_rates: edu,
          social_care_rate: Number(v('ps-sc')) || 0, retirement_15_rate: r('ps-r15'), retirement_withholding_10_rate: r('ps-r10'),
          deduction_cap_enabled: !!$('ps-cap').checked, deduction_cap_user_set: true, deduction_cap_rate: r('ps-caprate') || (ctr ? 0 : 0.20),
          deduction_limit_pct: Math.max(1, Math.min(100, Number(v('ps-lim')) || 20)), end_service_months_per_year: Math.max(0, Math.round(Number(v('ps-end')))) || 0,
          engineering_allowance_rate: r('ps-eng'), engineering_keywords: K('ps-engk'), hazard_driver_amount: I('ps-hd'), hazard_driver_keywords: K('ps-hdk'),
          hazard_guard_amount: I('ps-hg'), hazard_guard_keywords: K('ps-hgk'), hazard_legal_rate: r('ps-hl'), hazard_legal_keywords: K('ps-hlk'),
          promo_title_ladder_enabled: !!$('ps-lad').checked,
          promo_edu_floor: (() => { const m = {}; el.querySelectorAll('.ps-fl').forEach(i => { const x = parseInt(i.value, 10); if (x >= 1 && x <= 10) m[i.dataset.l] = x; }); return m; })(),
          hazard_acct_enabled: !!$('ps-hae').checked, hazard_acct_rate: r('ps-har'), hazard_acct_keywords: K('ps-hak'),
          hazard_comp_enabled: !!$('ps-hce').checked, hazard_comp_rate: r('ps-hcr'), hazard_comp_keywords: K('ps-hck'),
          professional_legal_rate: r('ps-pl'), professional_legal_keywords: K('ps-plk'), professional_secondary_plus_rate: r('ps-ps'), professional_intermediate_rate: r('ps-pi'),
          professional_below_intermediate_rate: r('ps-pb'), high_grade_override: K('ps-hgr'),
          location_allowance_remote: I('ps-lr'), location_allowance_rural: I('ps-lu'), location_allowance_subdistrict_center: I('ps-ls'), location_allowance_district_center: I('ps-ld'), location_allowance_governorate_district: I('ps-lg'),
          high_grade_professional_rate: r('ps-hgp'),
          position_rates: [...el.querySelectorAll('#ps-pos tr')].map(tr => ({ name: tr.querySelector('.ps-pn').value.trim(), pct: Number(tr.querySelector('.ps-pp').value) || 0 })).filter(x => x.name),
        };
        if (ctr) ns.hidden_columns = [...el.querySelectorAll('.ps-col')].filter(c => !c.checked && c.dataset.k !== 'base_salary').map(c => c.dataset.k);
        if (await R.try(() => R.api('pset.save', { scope, s: ns }), 'تم حفظ الإعدادات')) load();
      };
      $('ps-reset').onclick = async () => { if (await R.confirm('هل تريد إعادة الإعدادات إلى الوضع الافتراضي؟ ستُلغى تعديلاتك.') && await R.try(() => R.api('pset.save', { scope, reset: true }), 'تمت الإعادة إلى الوضع الافتراضي')) load(); };
    }
    await load();
  },
};
