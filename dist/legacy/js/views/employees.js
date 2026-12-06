// بيانات الموظف: جدول واحد (الوظيفية + الاجتماعية)، نافذة إدخال موحّدة، العلاوة والترفيع فردي وجماعي، وسجل الراتب
R.views.employees = {
  async mount(el, ctx) {
    const E = R.esc, N = R.num, SIZE = 100, ctr = R.program === 'contract';
    const MAR = { 'ذكر': ['أعزب', 'متزوج', 'مطلق', 'أرمل'], 'أنثى': ['باكر', 'متزوجة', 'مطلقة', 'أرملة'] };
    const SPOUSE = { 'ذكر': ['موظفة', 'ربة بيت'], 'أنثى': ['كاسب', 'موظف', 'عاجز عن العمل'] };
    const KID = { 'ذكر': ['طفل', 'طالب', 'كاسب'], 'أنثى': ['طفلة', 'طالبة', 'كاسبة'] };
    const taxFor = (g, m, sp) => g === 'أنثى' ? (m === 'مطلقة' || m === 'أرملة' ? 'table2' : m === 'متزوجة' && sp === 'عاجز عن العمل' ? 'table4' : 'table5')
      : m === 'متزوج' ? (sp === 'ربة بيت' ? 'table1' : 'table3') : m === 'أرمل' ? 'table3' : 'table5';
    const ls = (k, d) => { try { return localStorage.getItem(k) || d; } catch (_) { return d; } };
    const XC = [['iban','الآيبان'],['title','العنوان الوظيفي'],['loc','الموقع الجغرافي'],['pos','المنصب'],['tax','مبدأ الضريبة'],['mdate','تاريخ الزواج'],['socc','مهنة الزوج/الزوجة'],['snat','جنسية الزوج/الزوجة']].concat(ctr ? [['cstart','بداية العقد'],['cno','رقم العقد']] : []);
    let data, q = '', page = 0, filter = 'all', sort = ls('rwb_emp_sort', 'emp_no');
    const sel = new Set(); let lastPick = null;

    async function load() { data = await R.api('emp.list'); draw(); }
    const SORTS = { emp_no: ['الرقم الوظيفي', (a, b) => String(a.no).localeCompare(String(b.no), 'en', { numeric: true })], name: ['أبجدي', (a, b) => a.name.localeCompare(b.name, 'ar')],
      grade: ['الدرجة', (a, b) => (rank(a.grade) - rank(b.grade)) || ((+a.stage || 99) - (+b.stage || 99))], net: ['أعلى راتب', (a, b) => (b.net ?? -1) - (a.net ?? -1)],
      net_asc: ['أقل راتب', (a, b) => (a.net ?? 1e15) - (b.net ?? 1e15)], custom: ['مخصص', (a, b) => (a.ord < 0 ? 1e9 : a.ord) - (b.ord < 0 ? 1e9 : b.ord)] };
    function rank(g) { g = String(g || '').trim(); if (g.includes('خاصة')) return g.includes('أ') ? 0 : 0.5; return g !== '' && isFinite(+g) ? +g : 99; }
    const level = r => r.pct === 100 ? 'full' : r.miss.length === (ctr ? 11 : 9) ? 'min' : 'part';

    function draw() {
      let rows = data.rows.filter(r => !q || R.hit([r.name, r.no, r.grade, r.title, r.phone, r.marital, r.iban].join(' '), q));
      const cnt = { all: rows.length, full: 0, part: 0, min: 0 }; rows.forEach(r => cnt[level(r)]++);
      if (filter !== 'all') rows = rows.filter(r => level(r) === filter);
      rows.sort((a, b) => SORTS[sort][1](a, b) || SORTS.emp_no[1](a, b));
      const part = rows.slice(page * SIZE, page * SIZE + SIZE), bulk = !ctr && data.canEdit;
      const chip = (k, t) => `<button class="chipbtn ${filter === k ? 'on' : ''}" data-f="${k}">${t} <b>${cnt[k]}</b></button>`;
      const net = r => r.net != null ? `<b>${N(r.net)}</b>` : r.lastNet != null ? `<span class="dim" title="ليس له راتب في الشهر النشط">${N(r.lastNet)} <small>(${R.monthName(r.lastMonth)})</small></span>` : '<span class="dim">لا يوجد راتب</span>';
      const SRC = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
      const pc = k => cnt.all ? (cnt[k] / cnt.all * 100).toFixed(1) : 0;
      const seg = (k, t) => `<button class="segb ${filter === k ? 'on' : ''}" data-f="${k}">${t}<b>${cnt[k]}</b></button>`;
      el.innerHTML = `<div class="page fit">
        <div class="fixtop"><div class="deck"><div class="deck-row">
          <div class="finder">${SRC}<input id="e-q" placeholder="بحث بالاسم أو الرقم أو العنوان أو الآيبان" value="${E(q)}"><span class="finder-n">${rows.length} نتيجة</span>
            <label class="finder-s"><span>ترتيب</span><select id="e-sort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}" ${k === sort ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label></div>
          <div class="deck-act"><button class="btn" id="e-forms"><i data-ic="file-text"></i> الاستمارات ▾</button>${bulk ? '<button class="btn" id="e-smart">تحديد ذكي ▾</button>' : ''}${data.canAdd ? '<button class="btn" id="e-imp"><i data-ic="file-spreadsheet"></i> استيراد من Excel</button><button class="btn" id="e-iban"><i data-ic="landmark"></i> استيراد الآيبان من ملف التشفير</button><button class="btn primary" id="e-add">+ موظف جديد</button>' : ''}</div></div>
        <div class="scope"><div class="seg" data-nogroup="1">${seg('all', 'الكل')}${seg('full', 'بياناته كاملة')}${seg('part', 'ناقصة')}${seg('min', 'الاسم فقط')}</div>
          <span class="meter-l">اكتمال البيانات</span><div class="meter" title="كاملة ${cnt.full} — ناقصة ${cnt.part} — الاسم فقط ${cnt.min}"><i style="width:${pc('full')}%;background:var(--ok)"></i><i style="width:${pc('part')}%;background:var(--warn)"></i><i style="width:${pc('min')}%;background:var(--bad)"></i></div></div></div>
        ${bulk && sel.size ? `<div class="dock" data-nogroup="1"><b class="dock-n">${sel.size}</b><span>محدد</span><i class="dock-sep"></i><button class="btn sm primary" data-bulk="raise">علاوة للمحددين</button><button class="btn sm primary" data-bulk="promote">ترفيع للمحددين</button><button class="btn sm ghost" id="e-clr">إلغاء التحديد</button></div>` : ''}
        </div>
        <div class="tscroll"><table class="lg-grid"><thead><tr>${bulk ? `<th><input type="checkbox" id="e-all" ${rows.length && rows.every(r => sel.has(r.id)) ? 'checked' : ''}></th>` : ''}<th>الرقم الوظيفي</th><th>الاسم</th><th>التحصيل</th><th>الجنس</th><th>الحالة</th><th>الأولاد</th><th>الهاتف</th>
          ${ctr ? '<th>نوع العقد</th><th>راتب العقد</th><th>نهاية العقد</th>' : '<th>الدرجة</th><th>المرحلة</th>'}${XC.map(c => `<th data-xdef="off">${c[1]}</th>`).join('')}<th>الصافي (${R.monthName(data.month)})</th></tr></thead>
        <tbody>${part.map(r => `<tr data-m="${r.id}" title="انقر بزر الماوس الأيمن لعرض الإجراءات">${bulk ? `<td><input type="checkbox" class="e-sel" data-id="${r.id}" ${sel.has(r.id) ? 'checked' : ''}></td>` : ''}
          <td>${E(r.no)}</td><td><span class="cp ${level(r)}" title="${r.pct === 100 ? 'البيانات كاملة' : 'ناقص: ' + E(r.miss.join('، '))}">${r.pct}</span> ${E(r.name)}${r.raiseDue ? ' <span class="tag ok">مستحق علاوة</span>' : ''}${r.promoDue ? ' <span class="tag warn">مستحق ترفيع</span>' : ''}</td>
          <td>${E(r.edu)}</td><td>${E(r.gender)}</td><td>${E(r.marital)}</td><td class="n">${r.kids}</td><td dir="ltr">${E(r.phone)}</td>
          ${ctr ? `<td>${E(r.ctype || '—')}</td><td class="n">${N(r.csalary)}</td><td>${E(R.fmtDate(r.cend) || '—')}</td>` : `<td>${E(r.grade)}</td><td>${E(r.stage)}</td>`}
          ${XC.map(c => `<td>${E(c[0] === 'mdate' ? (R.fmtDate(r[c[0]]) || '—') : c[0] === 'cstart' ? (R.fmtDate(r[c[0]]) || '—') : (r[c[0]] || '—'))}</td>`).join('')}<td class="n">${net(r)}</td></tr>`).join('')}</tbody></table>
        ${rows.length ? '' : '<p class="note">لا توجد نتائج.</p>'}${R.pager(rows.length, page, SIZE, p => { page = p; draw(); })}</div></div>`;
      const qi = R.$('#e-q', el); qi.oninput = () => { q = qi.value; page = 0; draw(); const n = R.$('#e-q', el); n.focus(); n.setSelectionRange(q.length, q.length); };
      R.$('#e-sort', el).onchange = e => { sort = e.target.value; try { localStorage.setItem('rwb_emp_sort', sort); } catch (_) {} draw(); };
      el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; page = 0; draw(); });
      const add = R.$('#e-add', el); if (add) add.onclick = () => editor(null);
      const im = R.$('#e-imp', el); if (im) im.onclick = () => window.dispatchEvent(new CustomEvent('rwb:import', { detail: 'payroll' }));
      R.$('#e-forms', el).onclick = e => R.menu(e.currentTarget, [['الاستمارة التقاعدية', () => window.__rwbGo && window.__rwbGo('retire_form', { from: 'employee_data' })], ['استمارات الزوجية والأولاد', () => R.mfBulk()]]);
      const ib = R.$('#e-iban', el); if (ib) ib.onclick = () => window.dispatchEvent(new CustomEvent('rwb:import', { detail: 'iban' }));
      el.querySelectorAll('tr[data-m]').forEach(b => b.oncontextmenu = e => {
        e.preventDefault(); const r = data.rows.find(x => x.id === +b.dataset.m);
        R.menu(e, [data.canEdit && ['تعديل البيانات', () => editor(r.id)], data.canEdit && !ctr && ['علاوة أو ترفيع', () => promo([r.id])], ['سجل الراتب', () => history(r.id)], ['استمارة الزوجية والأولاد', () => R.mfList(r.no)], ['الاستمارة التقاعدية', () => window.__rwbGo && window.__rwbGo('retire_form', { no: r.no, from: 'employee_data' })],
          data.canEdit && [ctr ? 'إنهاء التعاقد' : 'إحالة للتقاعد', () => window.dispatchEvent(new CustomEvent('rwb:retire', { detail: { jobId: r.id, done: load } }))],
          data.canDelete && ['حذف', async () => { if (!await R.confirm(`هل تريد حذف «${r.name}»؟ ستُحذف بياناته الوظيفية والاجتماعية معاً.`)) return; if (await R.try(() => R.api('emp.delete', { jobId: r.id }), 'تم الحذف')) load(); }, 'bad']]);
      });
      el.querySelectorAll('tr[data-m]').forEach(tr => { if (data.canEdit) tr.ondblclick = () => editor(+tr.dataset.m); });
      if (!bulk) return;
      // تحديد متعدد: Ctrl+نقر يبدّل الصف، Shift+نقر يحدد المدى من آخر صف محدد
      if (bulk) el.querySelectorAll('tr[data-m]').forEach(tr => {
        tr.onmousedown = e => { if (e.ctrlKey || e.metaKey || e.shiftKey) e.preventDefault(); };
        tr.onclick = e => {
          if (e.target.closest('input,button,a,select')) return;
          const id = +tr.dataset.m;
          if (e.shiftKey && lastPick != null) { const ids = part.map(x => x.id), i = ids.indexOf(lastPick), j = ids.indexOf(id); if (i >= 0 && j >= 0) { ids.slice(Math.min(i, j), Math.max(i, j) + 1).forEach(x => sel.add(x)); draw(); return; } }
          if (e.ctrlKey || e.metaKey) { sel.has(id) ? sel.delete(id) : sel.add(id); lastPick = id; draw(); }
        };
      });
      el.querySelectorAll('.e-sel').forEach(c => c.onchange = () => { c.checked ? sel.add(+c.dataset.id) : sel.delete(+c.dataset.id); draw(); });
      R.$('#e-all', el).onchange = e => { rows.forEach(r => e.target.checked ? sel.add(r.id) : sel.delete(r.id)); draw(); };
      const clr = R.$('#e-clr', el); if (clr) clr.onclick = () => { sel.clear(); draw(); };
      const due = k => { sel.clear(); data.rows.filter(r => k === 'raise' ? r.raiseDue : r.promoDue).forEach(r => sel.add(r.id)); if (!sel.size) R.toast('لا يوجد مستحقون'); draw(); };
      R.$('#e-smart', el).onclick = e => R.menu(e.currentTarget, [['المستحقون للعلاوة', () => due('raise')], ['المستحقون للترفيع', () => due('promote')], ['كل النتائج الظاهرة', () => { rows.forEach(r => sel.add(r.id)); draw(); }], ['عكس التحديد', () => { rows.forEach(r => sel.has(r.id) ? sel.delete(r.id) : sel.add(r.id)); draw(); }]]);
      el.querySelectorAll('[data-bulk]').forEach(b => b.onclick = () => promo([...sel], b.dataset.bulk));
    }

    // ---------- نافذة الموظف الموحّدة ----------
    async function editor(jobId) {
      const g = await R.api('emp.get', { jobId }), j = g.job || {}, s = g.social || {};
      const opt = (list, v, blank) => (blank ? '<option value="">—</option>' : '') + list.map(x => { const [val, lab] = Array.isArray(x) ? x : [x, x]; return `<option value="${E(val)}" ${String(val) === String(v ?? '') ? 'selected' : ''}>${E(lab)}</option>`; }).join('');
      const gN = /^(أنثى|انثى|أنثي|انثي|female|f)$/i.test(String(s.gender || '').trim()) ? 'أنثى' : /^(ذكر|male|m)$/i.test(String(s.gender || '').trim()) ? 'ذكر' : (s.gender || (jobId ? '' : 'ذكر'));
      const grades = g.grades.concat(j.job_grade && !g.grades.includes(String(j.job_grade)) ? [String(j.job_grade)] : []);
      const titles = g.officialTitles.concat(g.customTitles);
      const kidRow = c => `<div class="kid"><input class="k-n" placeholder="الاسم" value="${E(c.name)}"><select class="k-g">${opt(['ذكر', 'أنثى'], c.gender || 'ذكر')}</select>
        <input type="date" class="k-b" value="${E(c.birth_date)}" title="تاريخ الميلاد"><select class="k-e">${opt(KID[c.gender === 'أنثى' ? 'أنثى' : 'ذكر'], c.education_or_job)}</select>
        <label class="chk k-cw" ${c.gender === 'أنثى' ? 'hidden' : ''}><input type="checkbox" class="k-c" ${c.study_continuation ? 'checked' : ''}> تأييد استمرار الدراسة</label>
        <label class="mini">تاريخ الإضافة<input type="date" class="k-a" value="${E(c.added_date)}"></label><button class="btn sm danger k-x" type="button"><i data-ic="x"></i></button><div class="kdocs"><div class="mini" data-kf></div><div class="mini" data-kb></div></div></div>`;
      const fresh = [];   // ملفات رُفعت في هذه النافذة: تُحذف إن أُلغيت النافذة أو لم تُعتمد
      const DOCL = { photo: 'صورة الموظف', doc_appointment_order: 'أمر التعيين', doc_start_work_order: 'أمر المباشرة', doc_marriage_contract: 'عقد الزواج',
        doc_husband_id_front: 'هوية الزوج - الوجه الأمامي', doc_husband_id_back: 'هوية الزوج - الوجه الخلفي', doc_wife_id_front: 'هوية الزوجة - الوجه الأمامي', doc_wife_id_back: 'هوية الزوجة - الوجه الخلفي' };
      const m = R.modal(jobId ? 'بيانات الموظف' : 'موظف جديد', `<div class="form grid2">
        <h4>البيانات الوظيفية</h4>
        <label>الاسم الكامل *<input id="f-name" value="${E(j.full_name)}"></label>
        <label>الرقم الوظيفي *<input id="f-no" value="${E(j.employee_no)}" ${jobId ? '' : ''}></label>
        <label>الآيبان<input id="f-iban" dir="ltr" value="${E(j.iban)}"></label>
        <label>مصرف توطين الراتب<select id="f-bank">${opt(g.banks.map(b => [b.id, b.name]), j.salary_bank_id, true)}</select></label>
        <label>التحصيل الدراسي<select id="f-edu">${opt(g.education, j.education_level, true)}</select></label>
        <label class="full">العنوان الوظيفي<input id="f-title" list="f-titles" value="${E(j.job_title)}"><datalist id="f-titles">${titles.map(t => `<option value="${E(t.t)}">`).join('')}</datalist></label>
        ${ctr ? `<label>نوع العقد<select id="f-ctype">${opt(g.contractTypes.map(c => c.name), j.contract_type, true)}</select></label>
          <label>راتب العقد<input id="f-csal" type="number" min="0" step="1000" value="${E(j.contract_salary || '')}"></label>
          <label>رقم العقد<input id="f-cno" value="${E(j.contract_no)}"></label><label>بداية العقد<input id="f-cs" type="date" value="${E(j.contract_start)}"></label>
          <label>نهاية العقد<input id="f-ce" type="date" value="${E(j.contract_end)}"></label>`
        : `<label>الدرجة<select id="f-grade">${opt(grades, j.job_grade, true)}</select></label><label>المرحلة<select id="f-stage"></select></label><p class="note full" id="f-nom"></p>`}
        <label>المنصب<select id="f-pos">${opt(g.positions.map(p => [p.name, `${p.name} (${p.pct}%)`]).concat(j.position && !g.positions.some(p => p.name === j.position) ? [[j.position, j.position]] : []), j.position, true)}</select></label>
        <label class="chk"><input type="checkbox" id="f-po" ${j.position_only ? 'checked' : ''}> منسَّب يتقاضى راتبه من دائرته (تُصفَّر جميع الحقول عدا المنصب)</label>
        <label class="full">الموقع الجغرافي<select id="f-loc">${opt(g.locations.map(l => [l.key, `${l.label} — ${N(l.amount)} د.ع`]), j.location_classification, true)}</select></label>
        <h4>البيانات الاجتماعية</h4>
        <label>رقم الهاتف<input id="f-phone" dir="ltr" placeholder="+9647xxxxxxxxx" value="${E(s.phone)}"></label>
        <label>الجنس *<select id="f-gen">${opt(['ذكر', 'أنثى'], gN, !gN)}</select></label>
        <label>الحالة الزوجية<select id="f-mar"></select></label>
        <label class="sp">تاريخ الحالة الزوجية<input id="f-md" type="date" value="${E(s.marital_date)}"></label>
        <label class="sp" id="l-nat">جنسية الزوجة<select id="f-nat">${opt(['عراقي', 'أجنبي'], s.spouse_nationality || 'عراقي')}</select></label>
        <label class="sp" id="l-occ">مهنة الزوجة<select id="f-occ"></select></label>
        <label class="chk sp full"><input type="checkbox" id="f-tma" ${s.spouse_takes_marriage_allowance ? 'checked' : ''}> <span id="l-tma"></span></label>
        <label class="full">مبدأ الضريبة *<select id="f-tax">${opt(g.taxPrinciples.map(p => [p.key, p.label]), s.tax_principle, jobId && !s.tax_principle)}</select></label>
        <h4 class="sp">الأولاد</h4><div class="full sp" id="f-kids">${(s.children || []).map(kidRow).join('')}</div>
        <div class="full sp"><button class="btn sm" type="button" id="f-addk">+ إضافة ابن/ابنة</button></div>
        <h4>الصورة والمستندات الوظيفية</h4>
        <div class="full att-grid" id="f-jdocs"><div data-s="photo"></div><div data-s="doc_appointment_order"></div><div data-s="doc_start_work_order"></div></div>
        <div class="full"><span class="note" style="margin:0 0 4px;display:block">مستندات وظيفية أخرى</span><div id="f-jo"></div><button class="btn sm" type="button" id="f-jo-add">+ إضافة مستند</button></div>
        <h4 id="f-sdh">مستندات الزواج والزوج/ـة</h4>
        <div class="full att-grid" id="f-sdocs"><div data-s="doc_marriage_contract"></div><div data-s="doc_husband_id_front"></div><div data-s="doc_husband_id_back"></div><div data-s="doc_wife_id_front"></div><div data-s="doc_wife_id_back"></div></div>
        <div class="full"><span class="note" style="margin:0 0 4px;display:block">مستندات اجتماعية أخرى</span><div id="f-so"></div><button class="btn sm" type="button" id="f-so-add">+ إضافة مستند</button></div>
      </div>`, { wide: true, foot: (jobId ? '<button class="btn" id="f-mf" type="button"><i data-ic="file-text"></i> استمارة الزوجية والأولاد</button><span class="lg-grow"></span>' : '') + '<button class="btn" data-x>إلغاء</button><button class="btn primary" id="f-save">حفظ</button>', onClose: () => fresh.forEach(rel => R.api('att.remove', { rel }).catch(() => 0)) });
      const $ = s2 => R.$(s2, m), gen = $('#f-gen'), mar = $('#f-mar'), occ = $('#f-occ');
      { const b = $('#f-mf'); if (b) b.onclick = () => R.mfList(j.employee_no); }
      const slots = {};
      [['#f-jdocs', j, 'job_data'], ['#f-sdocs', s, 'social']].forEach(([w, rec, sub]) => $(w).querySelectorAll('[data-s]').forEach(b => {
        const k = b.dataset.s; slots[k] = R.attSlot(b, { label: DOCL[k], value: rec[k], sub: k === 'photo' ? 'photos' : sub, fresh, photo: k === 'photo', accept: k === 'photo' ? 'image/*' : 'image/*,.pdf' });
      }));
      const odocRow = (wrap, sub, d) => {
        wrap.insertAdjacentHTML('beforeend', `<div class="odoc"><label style="margin:0">اسم المستند<input class="od-n" value="${E((d && d.name) || '')}"></label><div class="mini"></div><button class="btn sm danger" type="button" title="حذف"><i data-ic="x"></i></button></div>`);
        const row = wrap.lastElementChild; R.attSlot(row.querySelector('.mini'), { value: d && d.file, sub, fresh }); row.querySelector('button.danger').onclick = () => row.remove();
      };
      (j.other_docs || []).forEach(d => odocRow($('#f-jo'), 'job_data', d)); (s.other_docs || []).forEach(d => odocRow($('#f-so'), 'social', d));
      $('#f-jo-add').onclick = () => odocRow($('#f-jo'), 'job_data'); $('#f-so-add').onclick = () => odocRow($('#f-so'), 'social');
      const odocs = w => [...$(w).querySelectorAll('.odoc')].map(r => ({ name: r.querySelector('.od-n').value.trim(), file: r.querySelector('.att-slot')._val || '' })).filter(d => d.name || d.file);
      // الأعزب/الباكر: تُخفى مستندات الزواج والزوج/ـة وتبقى هوية الموظف نفسه (الزوج للموظف، الزوجة للموظفة)
      function docVis() {
        const one = ['أعزب', 'باكر'].includes(mar.value), fem = (gen.value || 'ذكر') === 'أنثى', own = fem ? ['doc_wife_id_front', 'doc_wife_id_back'] : ['doc_husband_id_front', 'doc_husband_id_back'];
        Object.entries(slots).forEach(([k, b]) => { if (/^doc_(marriage|husband|wife)/.test(k)) b.hidden = one && !own.includes(k); });
        $('#f-sdh').textContent = one ? 'هوية الموظف' : 'مستندات الزواج والزوج/ـة';
      }
      function refreshSocial(keep) {
        const gv = gen.value || 'ذكر', fem = gv === 'أنثى';
        const mv = keep ? s.marital_status : mar.value;
        mar.innerHTML = ((jobId && !s.marital_status) || !gen.value ? '<option value="">—</option>' : '') + MAR[gv].map(x => `<option ${x === mv ? 'selected' : ''}>${x}</option>`).join('');
        const ov = keep ? s.spouse_occupation : occ.value;
        occ.innerHTML = SPOUSE[gv].map(x => `<option ${x === ov ? 'selected' : ''}>${x}</option>`).join('');
        const sp = fem ? 'الزوج' : 'الزوجة';
        $('#l-nat').firstChild.textContent = 'جنسية ' + sp; $('#l-occ').firstChild.textContent = 'مهنة ' + sp;
        $('#l-tma').textContent = fem ? 'الزوج يتقاضى مخصصات الزوجية من دائرته — لا تُصرف للموظفة' : 'الزوجة تتقاضى مخصصات الزوجية من دائرتها — لا تُصرف للموظف';
        single(); tma();
      }
      // خيار «يتقاضى المخصصات من دائرته» يُعطَّل إذا لم يكن الزوج/الزوجة موظفاً (ربة بيت، كاسب، عاجز عن العمل)
      function tma() { const c = $('#f-tma'), off = !['موظف', 'موظفة'].includes(occ.value); c.disabled = off; if (off) c.checked = false; $('#l-tma').parentNode.classList.toggle('off', off); }
      function single() { const one = ['أعزب', 'باكر'].includes(mar.value); m.querySelectorAll('.sp').forEach(x => { x.hidden = one; }); if (typeof docVis === 'function') docVis(); }
      const suggest = () => { const t = $('#f-tax'); if (t.value === '' && gen.value && mar.value) t.value = taxFor(gen.value, mar.value, occ.value); };
      gen.onchange = () => { refreshSocial(false); if (jobId) setTimeout(suggest); };
      mar.onchange = () => { single(); if (jobId) suggest(); }; occ.onchange = () => { tma(); if (jobId) suggest(); };
      refreshSocial(true);
      if (!ctr) {
        const gs = $('#f-grade'), ss = $('#f-stage');
        const upd = (keepStage) => { const cur = keepStage ? j.job_stage : ss.value, row = g.scale[gs.value]; const n = Math.max(row ? row.length : 11, +cur || 0);
          ss.innerHTML = '<option value="">—</option>' + Array.from({ length: n }, (_, i) => `<option ${String(i + 1) === String(cur) ? 'selected' : ''}>${i + 1}</option>`).join('');
          const v = row && ss.value ? row[+ss.value - 1] : null; $('#f-nom').textContent = v ? `الراتب الاسمي حسب السلم: ${N(v)}` : (gs.value && ss.value ? 'لا يوجد سلم آلي لهذه الدرجة' : ''); };
        gs.onchange = () => upd(false); ss.onchange = () => upd(false); upd(true);
        $('#f-title').oninput = () => { const v = $('#f-title').value.trim(), t = g.customTitles.find(x => x.t === v && x.g) || g.officialTitles.find(x => x.t === v); if (t && t.g) { gs.value = String(t.g); upd(false); } };
      } else {
        const sug = () => { const ty = g.contractTypes.find(c => c.name === $('#f-ctype').value), v = ty && ty.salaries && ty.salaries[$('#f-edu').value]; return +v > 0 ? +v : 0; };
        const auto = () => { const i = $('#f-csal'), v = sug(); if (v && (!i.value || i.dataset.auto === '1')) { i.value = v; i.dataset.auto = '1'; } };
        $('#f-csal').oninput = e => { e.target.dataset.auto = ''; }; $('#f-ctype').onchange = auto; $('#f-edu').onchange = auto;
      }
      const kids = $('#f-kids');
      kids.querySelectorAll('.kid').forEach((k, i) => { k._c = (s.children || [])[i] || {}; });
      const bindKids = () => kids.querySelectorAll('.kid').forEach(k => {
        if (!k._docs) { const c = k._c || {}; k._docs = [R.attSlot(k.querySelector('[data-kf]'), { label: 'هوية الولد - الوجه الأمامي', value: c.id_front, sub: 'social', fresh }), R.attSlot(k.querySelector('[data-kb]'), { label: 'هوية الولد - الوجه الخلفي', value: c.id_back, sub: 'social', fresh })]; }
        k.querySelector('.k-x').onclick = () => k.remove();
        k.querySelector('.k-g').onchange = e => { const f = e.target.value === 'أنثى'; k.querySelector('.k-e').innerHTML = KID[f ? 'أنثى' : 'ذكر'].map(x => `<option>${x}</option>`).join(''); k.querySelector('.k-cw').hidden = f; if (f) k.querySelector('.k-c').checked = false; };
      });
      bindKids();
      $('#f-addk').onclick = () => { kids.insertAdjacentHTML('beforeend', kidRow({ gender: 'ذكر', added_date: new Date().toISOString().slice(0, 10) })); bindKids(); };
      $('#f-save').onclick = async () => {
        const v = x => ($(x) || {}).value;
        const job = { full_name: v('#f-name'), employee_no: v('#f-no'), iban: v('#f-iban'), salary_bank_id: v('#f-bank'), education_level: v('#f-edu'), job_title: v('#f-title'),
          job_grade: ctr ? (j.job_grade || '') : v('#f-grade'), job_stage: ctr ? (j.job_stage || '') : v('#f-stage'), position: v('#f-pos'), position_only: $('#f-po').checked, location_classification: v('#f-loc'),
          contract_type: v('#f-ctype'), contract_salary: v('#f-csal'), contract_no: v('#f-cno'), contract_start: v('#f-cs'), contract_end: v('#f-ce') };
        const social = { phone: v('#f-phone'), gender: gen.value, marital_status: mar.value, marital_date: v('#f-md'), spouse_nationality: v('#f-nat'), spouse_occupation: occ.value,
          spouse_takes_marriage_allowance: $('#f-tma').checked, tax_principle: v('#f-tax'),
          children: [...kids.querySelectorAll('.kid')].map(k => { return { name: k.querySelector('.k-n').value, gender: k.querySelector('.k-g').value, birth_date: k.querySelector('.k-b').value,
            added_date: k.querySelector('.k-a').value, education_or_job: k.querySelector('.k-e').value, study_continuation: k.querySelector('.k-c').checked, id_front: k._docs[0]._val || '', id_back: k._docs[1]._val || '' }; }) };
        const pick = (ks) => Object.fromEntries(ks.map(k => [k, slots[k]._val || (k === 'photo' ? null : '')]));
        const docs = { job: Object.assign(pick(['photo', 'doc_appointment_order', 'doc_start_work_order']), { other_docs: odocs('#f-jo') }),
          social: Object.assign(pick(['doc_marriage_contract', 'doc_husband_id_front', 'doc_husband_id_back', 'doc_wife_id_front', 'doc_wife_id_back']), { other_docs: odocs('#f-so') }) };
        const b = $('#f-save'); b.disabled = true;
        const r = await R.try(() => R.api('emp.save', { jobId: g.job ? g.job.id : null, socialId: g.social ? g.social.id : null, job, social, docs }));
        b.disabled = false;
        if (r) { const used = JSON.stringify([docs, social.children]); fresh.filter(rel => !used.includes(JSON.stringify(rel))).forEach(rel => R.api('att.remove', { rel }).catch(() => 0));
          m.done(); R.toast('تم الحفظ', 'ok'); (r.notes || []).forEach(n => R.toast(n)); load(); }
      };
    }

    // تقرير العناوين الوظيفية بعد الترفيع: ما تغيّر تلقائياً، وما يحتاج تحديداً يدوياً، والمتغيرات الناتجة عن العنوان الجديد
    function titleReport(list) {
      const fmtN = x => Number(x).toLocaleString('en-US'), manual = list.filter(t => t.manual).length;
      R.modal('العناوين الوظيفية بعد الترفيع', `<div class="form">
        <p class="note">${manual ? `<b class="bad">${manual}</b> من الموظفين تعذّر تحديد عنوانهم الجديد تلقائياً: يُرجى تحديده من بيانات الموظف ثم حفظها لتتحدّث المخصصات المرتبطة به.` : 'حُدِّدت العناوين الجديدة لجميع الموظفين تلقائياً، وتحدّثت المخصصات والاستقطاعات المرتبطة بها.'}</p>
        <div class="scroll"><table class="lg-grid"><thead><tr><th>الاسم</th><th>العنوان السابق</th><th>العنوان الجديد</th><th>المتغيرات الناتجة عن العنوان</th></tr></thead><tbody>
        ${list.map(t => `<tr><td>${E(t.name)}</td><td>${E(t.from || '—')}</td><td>${t.manual ? `<small class="bad">يُحدَّد يدوياً — ${E(t.why)}</small>` : t.to ? E(t.to) : '<small>دون تغيير</small>'}</td>
          <td>${t.changes && t.changes.length ? t.changes.map(c => `${E(c.label)}: ${fmtN(c.old)} ← ${fmtN(c.new)}`).join('<br>') : '<small>لا توجد</small>'}</td></tr>`).join('')}</tbody></table></div></div>`,
        { foot: '<button class="btn primary" data-x>موافق</button>' });
    }

    // ---------- العلاوة والترفيع ----------
    async function promo(ids, kind) {
      const one = ids.length === 1;
      const m = R.modal(one ? 'علاوة أو ترفيع' : (kind === 'raise' ? 'علاوة جماعية' : 'ترفيع جماعي'), `<div class="form grid2">
        <label>رقم الأمر<input id="p-no"></label><label>تاريخ الأمر<input type="date" id="p-date"></label>
        <p class="note full">يُسجَّل رقم الأمر وتاريخه في سجل تغييرات الرواتب.</p>
        <label class="chk full"><input type="checkbox" id="p-arr"> صرف فروقات عن الأشهر السابقة</label>
        <label class="full" id="p-arrw" hidden>${one ? 'تاريخ الاستحقاق' : 'تاريخ استحقاق موحّد (يمكن تغييره لكل موظف في الجدول)'}<input type="date" id="p-arrd"></label>
        <p class="note full" id="p-arrh" hidden>تُحتسب الفروقات من يوم الاستحقاق حتى نهاية شهره على أساس 30 يوماً (الفرق ÷ 30 × الأيام) مع الأشهر الكاملة التي تليه حتى الشهر السابق للشهر النشط، وتُضاف إلى الراتب الاسمي لهذا الشهر فقط ويُعاد احتساب الراتب تلقائياً.</p>
        <div class="full" id="p-info"></div><div class="full" id="p-prev"></div></div>`,
        { wide: true, foot: one ? '<button class="btn" data-x>إلغاء</button><button class="btn primary" data-k="raise">منح علاوة</button><button class="btn primary" data-k="promote">منح ترفيع</button>'
          : `<button class="btn" data-x>إلغاء</button><button class="btn primary" data-k="${kind}">تطبيق</button>` });
      const $ = s2 => R.$(s2, m), dates = {}, pick = {}, opts = {};
      let prev = [], staged = false;
      // مسار الترفيع الوظيفي: سلسلة العناوين مع إبراز المقترح؛ للمحاسب أن يختار ما يناسب أو يُبقي العنوان
      const ladder = (id) => {
        const o = opts[id]; if (!o) return '';
        const sel = pick[id], ng = o.newGrade;
        const node = (c) => { const can = c.grade === ng && c.title !== o.current, cls = [c.title === o.current ? 'cur' : '', can ? 'can' : 'dim', c.title === sel ? 'sel' : '', c.title === o.suggested ? 'sug' : ''].join(' ');
          return `<button type="button" class="tl-n ${cls}" data-id="${id}" data-t="${E(c.title)}" ${can || c.title === o.current ? '' : 'disabled'}><i>${E(c.grade)}</i><span>${E(c.title)}</span><small>${c.title === o.current ? 'الحالي' : (c.title === o.suggested ? 'المقترح' : E(c.levelName))}</small></button>`; };
        const others = o.gradeTitles.filter(t => !o.chain.some(c => c.title === t));
        if (o.manual) return `<div class="tl"><div class="tl-h">انتهى تدرّج هذا العنوان — اختر عنواناً وظيفياً آخر</div>
          <p class="note" style="margin:0 0 8px">يُسكَّن الموظف عادةً بالدرجة ${E(o.newGrade === undefined ? '' : String(Number(o.newGrade) + 1))} لانتهاء تدرّج «${E(o.current)}». اختر العنوان الجديد في الدرجة ${E(o.newGrade)} ليستمر التدرّج منه.</p>
          <label class="full">العنوان الوظيفي الجديد (الدرجة ${E(o.newGrade)})<input class="tl-m" data-id="${id}" list="tl-dl${id}" value="${E(sel && sel !== o.current ? sel : '')}" placeholder="ابحث أو اختر العنوان"><datalist id="tl-dl${id}">${o.gradeTitles.map(t => `<option value="${E(t)}"></option>`).join('')}</datalist></label>
          ${sel && sel !== o.current ? `<p class="tl-s">سيتغير العنوان الوظيفي من <b>${E(o.current)}</b> إلى <b>${E(sel)}</b> وتُحدَّث المخصصات تلقائياً.</p>` : '<p class="note bad" style="margin:8px 0 0">لم يُحدَّد العنوان بعد.</p>'}</div>`;
        return `<div class="tl"><div class="tl-h">مسار الترفيع الوظيفي${o.levelName ? ` <small>— المستوى الحالي: ${E(o.levelName)}</small>` : ''}</div>
          <div class="tl-r">${o.chain.map(node).join('<b class="tl-a">→</b>') || '<small class="bad">لا توجد سلسلة ترفيع لهذا العنوان</small>'}</div>
          <div class="tl-f"><label class="chk"><input type="radio" name="tk${id}" class="tl-keep" data-id="${id}" ${sel === o.current ? 'checked' : ''}> إبقاء العنوان الحالي</label>
          <label>عنوان آخر في الدرجة ${E(ng)}<input class="tl-m" data-id="${id}" list="tl-dl${id}" value="" placeholder="ابحث أو اختر عنواناً"><datalist id="tl-dl${id}">${o.gradeTitles.map(t => `<option value="${E(t)}"></option>`).join('')}</datalist></label></div>
          ${sel && sel !== o.current ? `<p class="tl-s">سيتغير العنوان الوظيفي من <b>${E(o.current)}</b> إلى <b>${E(sel)}</b> وتُحدَّث المخصصات تلقائياً.</p>` : ''}</div>`; };
      const wire = () => {
        m.querySelectorAll('.tl-n.can').forEach(b => b.onclick = () => { pick[b.dataset.id] = b.dataset.t; paint(true); });
        m.querySelectorAll('.tl-keep').forEach(b => b.onchange = () => { pick[b.dataset.id] = opts[b.dataset.id].current; paint(true); });
        m.querySelectorAll('.tl-m').forEach(b => b.onchange = () => { const v = b.value.trim(), o = opts[b.dataset.id]; if (v && o.gradeTitles.includes(v)) { pick[b.dataset.id] = v; paint(true); } else if (v) { R.toast('اختر عنواناً من قائمة عناوين الدرجة ' + o.newGrade); b.value = ''; } });
        m.querySelectorAll('.tl-o').forEach(b => b.onchange = () => { if (b.value) { pick[b.dataset.id] = b.value; paint(true); } });
      };
      const paint = async (local) => {
        if (one) {
          if (!local) { const pv = await R.api('promo.preview', { ids, kind: 'promote', orderDate: $('#p-date').value }); const p = pv[0];
            if (p) $('#p-info').innerHTML = `<div class="pi"><b>${E(p.name)}</b><span>العنوان الوظيفي الحالي: <b>${E(p.title0 || '—')}</b></span><span>الدرجة: <b>${E(p.g0 || '—')}</b></span><span>المرحلة: <b>${E(p.s0 || '—')}</b></span></div>`;
            if (p && p.ok && p.titleOpts) { opts[p.id] = p.titleOpts; if (!(p.id in pick)) pick[p.id] = p.titleOpts.manual ? '' : (p.titleOpts.suggested || p.titleOpts.current); } else delete opts[ids[0]]; }
          $('#p-prev').innerHTML = staged && opts[ids[0]] ? ladder(ids[0]) : ''; wire(); return;
        }
        if (!local) { prev = await R.api('promo.preview', { ids, kind, orderDate: $('#p-date').value });
          prev.forEach(p => { if (p.titleOpts) { opts[p.id] = p.titleOpts; if (!(p.id in pick)) pick[p.id] = p.titleOpts.manual ? '' : (p.titleOpts.suggested || p.titleOpts.current); } }); }
        const hid = kind === 'promote' ? prev.filter(p => !p.ok && p.hk === 'edu').length : 0;
        if (hid) prev = prev.filter(p => !(p.hk === 'edu' && !p.ok));   // المسكَّنون بسبب الشهادة لا يدخلون في الترفيع
        const ok = prev.filter(p => p.ok).length, arr = $('#p-arr').checked;
        $('#p-prev').innerHTML = `<p><b>ينطبق على ${ok}، ولا ينطبق على ${prev.length - ok}</b>${hid ? ` <small>— استُبعد ${hid} لتسكينهم بسبب الشهادة</small>` : ''}</p><div class="scroll"><table class="lg-grid"><thead><tr><th>الاسم</th><th>العنوان الحالي</th><th>الدرجة / المرحلة</th><th>←</th>${arr ? '<th>تاريخ الاستحقاق</th>' : ''}</tr></thead><tbody>
          ${prev.map(p => `<tr class="${p.ok ? '' : 'dim'}"><td>${E(p.name)}</td><td>${E(p.title0 || '—')}</td><td><span dir="rtl">${E(p.g0)} / ${E(p.s0)}</span></td><td>${p.ok ? `<span dir="rtl">${E(p.g1)} / ${E(p.s1)}</span>` : `<small class="bad">${E(p.why)}</small>`}</td>
          ${arr ? `<td>${p.ok ? `<input type="date" class="p-rd" data-id="${p.id}" value="${E(dates[p.id] || '')}">` : '—'}</td>` : ''}</tr>${kind === 'promote' && p.ok ? `<tr><td colspan="${arr ? 5 : 4}" style="padding:0 8px 8px">${ladder(p.id)}</td></tr>` : ''}`).join('')}</tbody></table></div>`;
        m.querySelectorAll('.p-rd').forEach(i => i.onchange = () => { dates[i.dataset.id] = i.value; });
        wire();
      };
      $('#p-arr').onchange = () => { const on = $('#p-arr').checked; $('#p-arrw').hidden = $('#p-arrh').hidden = !on; paint(); };
      $('#p-arrd').onchange = e => { ids.forEach(id => { dates[id] = e.target.value; }); paint(); };
      $('#p-date').onchange = () => paint();
      paint();
      m.querySelectorAll('[data-k]').forEach(b => b.onclick = async () => {
        const k = b.dataset.k, arr = $('#p-arr').checked;
        if (one && arr && !$('#p-arrd').value) return R.toast('يُرجى تحديد تاريخ الاستحقاق');
        if (one) dates[ids[0]] = $('#p-arrd').value;
        if (!one && arr && !ids.some(id => dates[id])) return R.toast('يُرجى تحديد تاريخ الاستحقاق');
        const label = k === 'raise' ? 'العلاوة' : 'الترفيع';
        if (k === 'promote' && staged !== false) { const miss = ids.filter(id => opts[id] && opts[id].manual && !(pick[id] && pick[id] !== opts[id].current)); if (miss.length && (staged || !one)) return R.toast(one ? 'يُرجى اختيار العنوان الوظيفي الجديد' : `يُرجى اختيار العنوان الوظيفي الجديد للموظفين المسكَّنين (${miss.length})`); }
        if (one && k === 'promote' && !staged) {   // يظهر مسار الترفيع الوظيفي فقط عند منح الترفيع
          await paint(); if (opts[ids[0]]) { staged = true; await paint(true); b.textContent = 'تأكيد الترفيع'; const rb = m.querySelector('[data-k="raise"]'); if (rb) rb.hidden = true; return; }
        }
        if (!await R.confirm(one ? `هل أنت متأكد من منح ${label}؟` : `هل تريد تطبيق ${label} على ${prev.filter(p => p.ok).length} موظفاً؟`)) return;
        const r = await R.try(() => R.api('promo.apply', { ids, kind: k, orderNo: $('#p-no').value.trim(), orderDate: $('#p-date').value, arrears: arr ? dates : null, chosen: k === 'promote' ? Object.fromEntries(Object.entries(pick).filter(([id]) => opts[id])) : null }));
        if (r) { m.done(); sel.clear(); R.toast(`طُبِّقت ${label} على ${r.n} موظفاً${r.arrears ? ' — مجموع الفروقات ' + N(r.arrears) : ''}`, 'ok'); if (k === 'promote' && r.titles && r.titles.length) titleReport(r.titles);
          if (r.noPay) R.toast(`${r.noPay} موظفاً بلا راتب في الشهر النشط: لم تُصرف لهم فروقات، وتنعكس العلاوة عند إنشاء الراتب`); load(); if (ctx && ctx.onDone) ctx.onDone(); }
      });
    }

    // ---------- سجل الراتب (آخر 36 شهر) ----------
    async function history(jobId) {
      const g = await R.api('emp.get', { jobId }), h = g.history;
      R.modal('سجل الراتب — ' + E(g.job.full_name), !h ? '<p class="note">لا توجد رواتب مسجّلة لهذا الموظف.</p>' : `
        <div class="tiles"><div class="tile"><small>معدل الراتب الاسمي (مجموع آخر 36 شهراً ÷ 36)</small><b>${N(h.avgNominal)}</b></div><div class="tile"><small>عدد الأشهر المسجّلة</small><b>${h.count}</b></div></div>
        <div class="scroll"><table class="lg-grid"><thead><tr><th>الشهر</th><th>الدرجة/المرحلة</th><th>العنوان الوظيفي</th><th>الراتب الاسمي</th><th>الصافي</th></tr></thead><tbody>${h.rows.map(r => `<tr><td>${R.monthName(r.month)}</td><td dir="ltr">${E(r.grade)}/${E(r.stage)}</td><td>${E(r.title)}</td><td class="n">${N(r.nominal)}</td><td class="n">${N(r.net)}</td></tr>`).join('')}</tbody></table></div>
        <h4>مخصصات آخر شهر (${R.monthName(h.lastMonth)})</h4><table class="lg-grid"><thead><tr><th>المخصص</th><th>الشهري</th><th>السنوي</th></tr></thead><tbody>
        <tr><td>الراتب الاسمي (المعدل × 12)</td><td class="n">${N(h.avgNominal)}</td><td class="n">${N(h.nominalYear)}</td></tr>
        ${h.allowRows.map(a => `<tr><td>${E(a.label)}</td><td class="n">${N(a.amount)}</td><td class="n">${N(a.year)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="2">المجموع السنوي</td><td class="n">${N(h.total)}</td></tr></tfoot></table>`, { wide: true });
    }

    el.innerHTML = '<div class="loading">جارٍ التحميل…</div>';
    await R.api('emp.sync').catch(() => 0);
    if (ctx && ctx.q) q = String(ctx.q);   // من البحث الشامل: تصفية القائمة على الموظف
    await load();
    if (ctx && ctx.add && data.canAdd) editor(null);
    // من إدارة الرواتب: فتح نافذة العلاوة والترفيع لموظفين محددين دون مغادرة الشاشة
    if (ctx && ctx.promoNos) { const set = new Set(ctx.promoNos.map(String)), ids = data.rows.filter(r => set.has(String(r.no))).map(r => r.id); if (!ids.length) R.toast('لا توجد بيانات وظيفية لهؤلاء الموظفين', 'warn'); else promo(ids, ctx.kind || undefined); }
    // فتح موظف محدد عند القدوم من شاشة أخرى (مثل التدقيق)
    if (ctx && ctx.open) { const r = data.rows.find(x => String(x.no) === String(ctx.open)); if (r) editor(r.id); else R.toast(ctx.missing || 'لا يوجد سجل لهذا الموظف', 'warn'); }
  },
};
