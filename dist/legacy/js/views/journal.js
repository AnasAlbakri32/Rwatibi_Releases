// قيد اليومية: القائمة، نافذة القيد (مدين/دائن) مع الموازنة الآلية لحساب 2664، سند القيد وطباعته، وتوليد القيود الآلية من رواتب شهر
R.views.journal = {
  async mount(el, ctx) {
    const E = R.esc, N = R.num, F3 = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
    const KINDS = { accrual: ['توليد قيد استحقاق الرواتب', 'قيد استحقاق الرواتب والأجور لشهر {month}', 'computeSalaryAccrualEntry', true],
      repay: ['توليد قيد تسديد السلف', 'قيد تسديد سلف الموظفين عن شهر {month}', 'computeAdvanceRepaymentEntry'],
      saldisb: ['توليد قيد صرف الرواتب', 'قيد صرف رواتب الدائمين عن شهر {month}', 'computeSalaryDisbursementEntry'],
      deddisb: ['توليد قيد تسديد الاستقطاعات', 'قيد تسديد الاستقطاعات وحصة الوحدة للجهات المستفيدة عن شهر {month}', 'computeDeductionsDisbursementEntry'] };
    let d, q = '';
    const tot = (e, s) => e.lines.filter(l => l.side === s).reduce((a, l) => a + (Number(l.amount) || 0), 0);
    const accName = c => (d.accounts.find(a => a.code === String(c)) || {}).name || '';
    async function load() { d = await R.api('jr.list'); draw(); }
    function draw() {
      const k = q.trim().toLowerCase(), rows = !k ? d.list : d.list.filter(e => [e.entry_no, e.doc_no, e.description, e.party_name].some(x => String(x || '').toLowerCase().includes(k)) || e.lines.some(l => String(l.amount).includes(k)));
      el.innerHTML = `<div class="page"><div class="bar"><input class="search" id="j-q" placeholder="بحث برقم القيد أو المستند أو البيان أو الجهة أو المبلغ" value="${E(q)}"><span class="lg-grow"></span>
        ${d.canAdd ? Object.entries(KINDS).map(([k2, v]) => `<button class="btn sm" data-g="${k2}">${v[0]}</button>`).join('') : ''}<button class="btn sm" id="j-o"><i data-ic="printer"></i> أوامر الشهر</button><button class="btn sm" id="j-x">Excel</button>${d.canAdd ? '<button class="btn primary" id="j-add">+ قيد جديد</button>' : ''}</div>
        ${!d.list.length ? '<p class="note">لا توجد قيود بعد.</p>' : !rows.length ? '<p class="note">لا توجد نتائج.</p>' : `<table class="lg-grid"><thead><tr><th>رقم القيد</th><th>التاريخ</th><th>رقم المستند</th><th>البيان</th><th>الجهة</th><th>مدين</th><th>دائن</th></tr></thead><tbody>
        ${rows.map(e => `<tr data-id="${e.id}" data-m="${e.id}" title="انقر بزر الماوس الأيمن لعرض الإجراءات"><td>${E(e.entry_no || '#' + e.id)}${e.accrual_month ? ' <span class="tag ok" title="قيد استحقاق شهر ' + E(R.ml(e.accrual_month)) + '">استحقاق</span>' : ''}</td><td>${R.fmtDate(e.date)}</td><td>${E(e.doc_no || '—')}</td><td>${E(e.description)}</td><td>${E(e.party_name || '—')}</td>
          <td class="n">${N(tot(e, 'debit'))}</td><td class="n">${N(tot(e, 'credit'))}</td></tr>`).join('')}</tbody></table>`}</div>`;
      const qi = R.$('#j-q', el); qi.oninput = () => { q = qi.value; draw(); const n = R.$('#j-q', el); n.focus(); n.setSelectionRange(q.length, q.length); };
      const on = (s, f) => { const b = R.$(s, el); if (b) b.onclick = f; };
      on('#j-add', () => editor(null)); on('#j-x', () => excelList(rows)); on('#j-o', () => orders());
      el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => generate(b.dataset.g));
      el.querySelectorAll('tbody tr').forEach(tr => tr.ondblclick = () => view(d.list.find(e => e.id === +tr.dataset.id)));
      el.querySelectorAll('tr[data-m]').forEach(b => b.oncontextmenu = ev => {
        ev.preventDefault(); const e = d.list.find(x => x.id === +b.dataset.m);
        R.menu(ev, [['عرض السند', () => view(e)], ORD_OK(e) && ['طباعة الأمر', () => orders(e.entry_kind, e.accrual_month || String(e.date).slice(0, 7), e)], d.canEdit && ['تعديل', () => editor(e)], d.canDelete && ['حذف', async () => { if (await R.confirm(`هل تريد حذف القيد ${e.entry_no || ''}؟`, 'حذف') && await R.try(() => R.api('jr.delete', { id: e.id }), 'تم الحذف')) load(); }, 'bad']]);
      });
    }
    // ---- نافذة القيد ----
    function editor(ex, prefill) {
      const isEdit = !!ex, base = ex ? ex.lines.map(l => ({ ...l })) : prefill && prefill.lines ? prefill.lines.map(l => ({ ...l })) : [];
      const leaf = d.accounts.filter(a => a.leaf);
      const opts = c => `<option value="">— الحساب —</option>${leaf.map(a => `<option value="${a.code}">${a.code} — ${E(a.name)}</option>`).join('')}${c && !leaf.some(a => a.code === c) ? `<option value="${E(c)}">${E(c)}${accName(c) ? ' — ' + E(accName(c)) : ''}</option>` : ''}`;
      const auto = (prefill && prefill.accrual_month) || (ex && ex.accrual_month);
      const uniq = f => [...d.list.reduce((m, e) => { const v = String(f(e) || '').trim(); if (v) m.set(v, (m.get(v) || 0) + 1); return m; }, new Map())].sort((a, b) => b[1] - a[1]).slice(0, 100).map(x => `<option value="${E(x[0])}">`).join('');
      const panel = (side, t) => `<div class="jp"><div class="bar" style="margin:0 0 6px"><b>${t}</b><span class="lg-grow"></span><b id="jt-${side}">0</b></div><table class="lg-grid"><tbody id="jl-${side}"></tbody></table><button type="button" class="btn sm" data-add="${side}">+ سطر ${t}</button></div>`;
      const md = R.modal(isEdit ? `تعديل القيد ${E(ex.entry_no || '')}` : 'قيد جديد', `<div class="form grid2">
        <label>التاريخ *<input type="date" id="jv-date" value="${ex ? ex.date : (prefill && prefill.date) || new Date().toISOString().slice(0, 10)}"></label>
        <label>رقم المستند<input id="jv-doc" value="${E(ex ? ex.doc_no || '' : '')}"></label>
        <label>الجهة<input id="jv-party" list="jv-pl" value="${E(ex ? ex.party_name || '' : '')}"><datalist id="jv-pl">${uniq(e => e.party_name)}</datalist></label>
        <label>البيان *<input id="jv-desc" list="jv-dl" value="${E(ex ? ex.description : (prefill && prefill.description) || '')}"><datalist id="jv-dl">${uniq(e => e.description)}</datalist></label>
        <label class="full">ملاحظات<textarea id="jv-notes" rows="2">${E(ex ? ex.notes || '' : (prefill && prefill.notes) || '')}</textarea></label></div>
        <div class="jps">${panel('debit', 'مدين')}${panel('credit', 'دائن')}</div>
        ${auto ? '<label class="chk" style="display:flex;gap:6px;align-items:center;font-size:12.5px"><input type="checkbox" id="jv-ab" checked> موازنة آلية: أي تغيير في بقية الأسطر يُطرح من «رواتب وأجور مستحقة 2664» ليبقى القيد متوازناً</label>' : ''}`,
      { wide: true, foot: '<b id="jv-bal"></b><span class="lg-grow"></span><button class="btn" data-x>إلغاء</button><button class="btn primary" id="jv-save">حفظ القيد</button>' });
      const $ = s => R.$(s, md), rows = () => [...md.querySelectorAll('tr[data-side]')];
      const add = l => { const side = l.side === 'credit' ? 'credit' : 'debit'; $('#jl-' + side).insertAdjacentHTML('beforeend', `<tr data-side="${side}"><td><select class="jl-a">${opts(l.account)}</select></td><td style="width:170px"><input type="number" class="jl-v cell" min="0" step="0.001" value="${l.amount != null ? l.amount : ''}"></td><td style="width:40px"><button type="button" class="btn sm jl-d"><i data-ic="x"></i></button></td></tr>`); const tr = $('#jl-' + side).lastElementChild; if (l.account) tr.querySelector('.jl-a').value = l.account; };
      (base.length ? base : [{ side: 'debit' }, { side: 'credit' }]).forEach(add);
      function bal() {
        const ab = $('#jv-ab'), pay = rows().find(r => r.dataset.side === 'credit' && r.querySelector('.jl-a').value === '2664');
        if (pay) { const i = pay.querySelector('.jl-v'); i.readOnly = !!(ab && ab.checked); if (ab && ab.checked) { let oc = 0, dr = 0; rows().forEach(r => { const v = Number(r.querySelector('.jl-v').value) || 0; if (r === pay) return; r.dataset.side === 'credit' ? oc += v : dr += v; }); i.value = Math.max(0, Math.round((dr - oc) * 1000) / 1000); } }
        let td = 0, tc = 0, empty = false;
        rows().forEach(r => { const v = Number(r.querySelector('.jl-v').value) || 0; r.dataset.side === 'debit' ? td += v : tc += v; if (!r.querySelector('.jl-a').value || v <= 0) empty = true; });
        const diff = Math.round((td - tc) * 1000) / 1000; $('#jt-debit').textContent = N(td); $('#jt-credit').textContent = N(tc);
        const b = $('#jv-bal'); b.className = Math.abs(diff) < 0.001 && !empty ? 'ok' : 'bad'; b.textContent = Math.abs(diff) < 0.001 && !empty ? 'القيد متوازن' : `الفرق: ${N(Math.abs(diff))}`;
      }
      const jps = $('.jps'); jps.addEventListener('input', bal); jps.addEventListener('change', bal);
      jps.addEventListener('click', e => { const x = e.target.closest('.jl-d'); if (x) { x.closest('tr').remove(); bal(); } const a = e.target.closest('[data-add]'); if (a) { add({ side: a.dataset.add }); bal(); } });
      if ($('#jv-ab')) $('#jv-ab').onchange = bal;
      bal();
      $('#jv-save').onclick = async () => {
        const e = { date: $('#jv-date').value, description: $('#jv-desc').value, doc_no: $('#jv-doc').value, party_name: $('#jv-party').value, notes: $('#jv-notes').value,
          lines: rows().map(r => ({ account: r.querySelector('.jl-a').value, side: r.dataset.side, amount: Number(r.querySelector('.jl-v').value) || 0 })) };
        if (await R.try(() => R.api('jr.save', { id: isEdit ? ex.id : null, e, prefill: isEdit ? null : prefill }), 'تم حفظ القيد')) { md.done(); load(); }
      };
    }
    // ---- سند القيد ----
    // سند القيد بالصيغة الرسمية (entrydoc.js المنقول حرفياً من البرنامج السابق)
    async function voucherHtml(e) {
      await R.lib('qr.js', 'QR'); await R.lib('entrydoc.js', 'journalVoucherHtml');
      const o = d.org; Object.assign(window, { __orgName: o.org || null, __accountingRegion: o.region || '', __directorateName: o.directorate || '', __logoBase64: o.logo || null,
        __rwbVoucherEnv: { accounts: d.accounts.map(a => ({ code: a.code, name_ar: a.name })) } });
      return window.journalVoucherHtml(e);
    }
    async function view(e) {
      const h = await voucherHtml(e);
      const md = R.modal('سند القيد ' + E(e.entry_no || ''), `<div class="voucher-paper">${h}</div>`, { wide: true, foot: `<button class="btn" id="v-x">Excel</button>${ORD_OK(e) ? '<button class="btn" id="v-o">طباعة الأمر</button>' : ''}${d.canEdit ? '<button class="btn" id="v-e">تعديل</button>' : ''}<span class="lg-grow"></span><button class="btn" data-x>إغلاق</button><button class="btn primary" id="v-p">طباعة</button>` });
      R.$('#v-p', md).onclick = () => R.print(h, 'سند قيد ' + (e.entry_no || ''));
      R.$('#v-x', md).onclick = () => excelEntry(e);
      const vo = R.$('#v-o', md); if (vo) vo.onclick = () => { md.done(); orders(e.entry_kind, e.accrual_month || String(e.date).slice(0, 7), e); };
      const ed = R.$('#v-e', md); if (ed) ed.onclick = () => { md.done(); editor(e); };
    }
    async function excelEntry(e) {
      const X = await R.xlsx(), rows = [['رقم القيد', e.entry_no || '#' + e.id], ['التاريخ', R.fmtDate(e.date)], ['رقم المستند', e.doc_no || ''], ['البيان', e.description || ''], ['الجهة', e.party_name || ''], [],
        ['الحساب', 'مدين', 'دائن'], ...e.lines.map(l => [`${l.account} — ${accName(l.account)}`, l.side === 'debit' ? l.amount : 0, l.side === 'credit' ? l.amount : 0]), ['المجموع', tot(e, 'debit'), tot(e, 'credit')]];
      X.downloadWorkbook(`${e.entry_no || e.id}.xlsx`, 'قيد', rows);
    }
    async function excelList(rows) {
      if (!rows.length) return R.toast('لا توجد نتائج'); const X = await R.xlsx();
      X.downloadWorkbook('journal_daily.xlsx', 'قيد اليومية', [['رقم القيد', 'التاريخ', 'رقم المستند', 'البيان', 'الجهة', 'مدين', 'دائن'], ...rows.map(e => [e.entry_no || '#' + e.id, R.fmtDate(e.date), e.doc_no || '', e.description || '', e.party_name || '', tot(e, 'debit'), tot(e, 'credit')])]);
    }
    // ---- القيود الآلية من رواتب شهر ----
    async function generate(kind) {
      const K = KINDS[kind], C = await R.engine(), by = {};
      C.data.employees.forEach(e => { if (e.payroll_month) by[e.payroll_month] = (by[e.payroll_month] || 0) + 1; });
      let [y, m] = C.month.split('-').map(Number);
      const md = R.modal(K[0], `<div class="bar"><button class="btn sm" id="g-p">‹</button><b id="g-y"></b><button class="btn sm" id="g-n">›</button></div><div class="mgrid" id="g-g"></div><div class="box" id="g-i"></div>`,
        { foot: '<button class="btn" data-x>إلغاء</button><button class="btn primary" id="g-ok">توليد</button>', onClose: () => R.unlib('RwbCalc') });
      const key = () => `${y}-${String(m).padStart(2, '0')}`;
      const paint = () => {
        R.$('#g-y', md).textContent = y;
        R.$('#g-g', md).innerHTML = Array.from({ length: 12 }, (_, i) => { const k = `${y}-${String(i + 1).padStart(2, '0')}`; return `<button class="mcell ${m === i + 1 ? 'on' : ''} ${by[k] ? 'has' : ''}" data-m="${i + 1}"><span>${R.monthName(k).replace(/ \d+$/, '')}</span><small>${by[k] ? by[k] + ' موظف' : '—'}</small></button>`; }).join('');
        md.querySelectorAll('.mcell').forEach(b => b.onclick = () => { m = +b.dataset.m; paint(); });
        let net = 0; C.data.employees.filter(e => e.payroll_month === key()).forEach(e => { net += C.computeEmployeeCalc(e).netSalary; });
        R.$('#g-i', md).innerHTML = `<b>${R.ml(key())}</b> — ${by[key()] ? `${by[key()]} موظفاً، الصافي ${N(net)}` : '<span class="bad">لا توجد رواتب لهذا الشهر</span>'}`;
      };
      R.$('#g-p', md).onclick = () => { y--; paint(); }; R.$('#g-n', md).onclick = () => { y++; paint(); };
      R.$('#g-ok', md).onclick = () => {
        const month = key(); let r;
        try { r = C[K[2]](month); } catch (e) { return R.toast('حدث خطأ في الاحتساب', 'bad'); }
        if (r.merged) { md.done(); return orders('repay', month); }
        if (!r.hasActivity) return R.toast('لا توجد رواتب لهذا الشهر');
        md.done();
        const pv = R.modal(`${K[0]} — ${R.ml(month)}`, `<div class="kpis"><div class="kpi"><small>الشهر</small><b>${R.ml(month)}</b></div><div class="kpi"><small>عدد الموظفين</small><b>${r.employeeCount}</b></div><div class="kpi"><small>مجموع المدين</small><b>${N(r.totalDebit)}</b></div><div class="kpi"><small>مجموع الدائن</small><b>${N(r.totalCredit)}</b></div></div>
          <table class="lg-grid"><thead><tr><th>الحساب</th><th>الاسم</th><th>مدين</th><th>دائن</th></tr></thead><tbody>${r.lines.map(l => `<tr><td>${E(l.account)}</td><td>${E(accName(l.account))}</td><td class="n">${l.side === 'debit' ? N(l.amount) : ''}</td><td class="n">${l.side === 'credit' ? N(l.amount) : ''}</td></tr>`).join('')}</tbody></table>${r.unmapped && r.unmapped.length ? `<div class="box warn" style="margin-top:8px"><b><i data-ic="triangle-alert"></i> فرق ${N(Math.abs(r.plugAmount))} سُوّي في حساب ${E(r.plugAccount || '3119')} وفق إعدادات القيد، سببه بنود غير مقيّدة في الإعدادات:</b><ul style="margin:6px 0 0">${r.unmapped.map(u => `<li>${E(u.name)} (${E(u.employee_no)}): ${u.items.map(x => `${E(x.label)} ${N(x.amount)}`).join('، ')}</li>`).join('')}</ul><small class="dim">لتقييده في حسابه الصحيح عدّل «إعدادات القيد» ثم أعد التوليد.</small></div>` : ''}`,
        { wide: true, foot: `<b class="${r.balanced ? 'ok' : 'bad'}">${r.balanced ? '<i data-ic="check"></i> القيد متوازن' : '<i data-ic="triangle-alert"></i> القيد غير متوازن بفرق ' + N(Math.abs(r.imbalanceAmount))}</b><span class="lg-grow"></span><button class="btn" data-x>إلغاء</button><button class="btn" id="pv-o">طباعة الأمر</button><button class="btn primary" id="pv-ok">فتح القيد</button>`, onClose: () => R.unlib('RwbCalc') });
        R.$('#pv-o', pv).onclick = () => { pv.done(); orders(kind, month); };
        R.$('#pv-ok', pv).onclick = () => { pv.done(); editor(null, { date: month + '-01', description: K[1].replace('{month}', R.ml(month)), lines: r.lines, notes: r.notes || '', accrual_month: K[3] ? month : undefined, entry_kind: kind }); };
      };
      paint();
    }

    // ---- أوامر الشهر (أمر قيد الاستحقاق، أمر الصرف، أمر تسديد الاستقطاعات، أمر تسديد السلف) ----
    // المستند يعرض القيد المحتسب للشهر من المحرك نفسه، بلا أي تغيير بالمبالغ أو الحسابات
    function ORD_OK(e) { return e && ['accrual', 'saldisb', 'deddisb', 'repay'].includes(e.entry_kind || (e.accrual_month ? 'accrual' : '')); }
    const BEN = { income_tax: 'الهيئة العامة للضرائب', ret10: 'هيئة التقاعد الوطنية', d15: 'هيئة التقاعد الوطنية', d15_leave5: 'هيئة التقاعد الوطنية', social_care: 'صندوق الرعاية الاجتماعية',
      other_deduction: 'جهات أخرى حسب الكتب الرسمية', adv_debt: 'جهات أخرى حسب الكتب الرسمية', adv_staff: 'المصرف المانح للسلفة', adv_marriage: 'المصرف المانح للسلفة' };
    async function orderData(C, kind, month, banks) {
      const emps = C.data.employees.filter(e => e.payroll_month === month), ml = window.rwbOrderMonth(month);
      if (kind === 'accrual') {
        const r = C.computeSalaryAccrualEntry(month); if (!r.hasActivity) return null;
        const net = r.lines.filter(l => l.account === '2664' && l.side === 'credit').reduce((a, l) => a + l.amount, 0);
        return { r, lines: r.lines, count: r.employeeCount, block: r.balanced ? '' : 'القيد غير متوازن بفرق ' + N(Math.abs(r.imbalanceAmount)) + '، راجع إعدادات القيد قبل الطباعة.',
          text: `استناداً إلى قوائم رواتب منتسبي الدائرة لشهر ${E(ml)} المدققة والمصادق عليها، يُقيَّد استحقاق رواتب (${r.employeeCount}) منتسباً بمبلغ إجمالي قدره ({T}) دينار ({W})، ويوزَّع على الحسابات وفق التوجيه المحاسبي الآتي.`,
          summary: [['عدد المنتسبين', N(r.employeeCount)], ['إجمالي الاستحقاقات', N(r.totalDebit)], ['مجموع الاستقطاعات', N(r.totalCredit - net)], ['صافي الرواتب المستحقة', N(net)]],
          note: r.unmapped && r.unmapped.length ? `سُوّي فرق ${N(Math.abs(r.plugAmount))} في حساب ${r.plugAccount || '3119'} وفق إعدادات القيد.` : '' };
      }
      if (kind === 'saldisb') {
        const r = C.computeSalaryDisbursementEntry(month); if (!r.hasActivity) return null;
        const jd = new Map((C.data.jobData || []).map(j => [String(j.employee_no), j])), by = new Map();
        emps.forEach(e => { const j = jd.get(String(e.employee_no)) || {}, k = j.salary_bank_id ? Number(j.salary_bank_id) : 0, x = by.get(k) || { n: 0, v: 0 }; x.n++; x.v += C.computeEmployeeCalc(e).netSalary; by.set(k, x); });
        const rows = [...by.entries()].sort((a, b) => b[1].v - a[1].v).map(([k, x], i) => { const b = banks.find(a => a.id === k); return [{ v: i + 1, n: true }, E(b ? b.bank_name : 'غير موطّن'), E(b ? b.account_name : '—'), { v: E(b ? b.account_no || '' : ''), n: true }, { v: N(x.n), n: true }, { v: N(x.v), n: true }]; });
        const sn = [...by.values()].reduce((a, x) => a + x.n, 0), sv = [...by.values()].reduce((a, x) => a + x.v, 0);
        return { r, lines: r.lines, count: r.employeeCount,
          text: `يُصرف صافي رواتب منتسبي الدائرة لشهر ${E(ml)} البالغ عددهم (${r.employeeCount}) منتسباً بمبلغ قدره ({T}) دينار ({W})، ويُحوَّل إلى حسابات توطين الرواتب في المصارف وفق التفصيل الآتي، ويُقيَّد على الحسابات المبينة في التوجيه المحاسبي.`,
          detail: { title: 'توزيع الصافي على حسابات التوطين', head: ['ت', 'المصرف', 'الحساب', 'رقم الحساب', 'عدد المنتسبين', 'المبلغ'], rows, foot: [{ v: 'المجموع', span: 4 }, { v: N(sn), n: true }, { v: N(sv), n: true }] } };
      }
      if (kind === 'deddisb') {
        const r = C.computeDeductionsDisbursementEntry(month); if (!r.hasActivity) return null;
        const items = C.deductionsBreakdown(month).filter(x => x.account === '2671' || x.account === '2666');
        const rows = items.map((x, i) => [{ v: i + 1, n: true }, E(x.account === '2666' ? 'هيئة التقاعد الوطنية' : (BEN[x.key] || 'جهات أخرى')), E(x.label), { v: E(x.account), n: true }, { v: N(x.count), n: true }, { v: N(x.amount), n: true }]);
        const sv = items.reduce((a, x) => a + x.amount, 0);
        return { r, lines: r.lines, count: r.employeeCount,
          text: `تُسدَّد الاستقطاعات المستقطعة من رواتب منتسبي الدائرة لشهر ${E(ml)} إلى الجهات المستفيدة بمبلغ إجمالي قدره ({T}) دينار ({W})، وفق التفصيل الآتي.`,
          detail: { title: 'تفصيل الاستقطاعات حسب الجهة المستفيدة', head: ['ت', 'الجهة المستفيدة', 'نوع الاستقطاع', 'الحساب', 'عدد المنتسبين', 'المبلغ'], rows, foot: [{ v: 'المجموع', span: 5 }, { v: N(sv), n: true }] } };
      }
      if (kind === 'repay') {
        const R2 = C.advanceRepaymentRows(month); if (!R2.rows.length) return null;
        const code = c => String(c || '').replace(/^net:/, ''), acc = {};
        R2.rows.forEach(x => [['staff', x.staff], ['marriage', x.marriage], ['debt', x.debt]].forEach(([k, v]) => { if (v > 0) { const a = code(R2.accounts[k]); acc[a] = (acc[a] || 0) + v; } }));
        const lines = Object.entries(acc).map(([account, amount]) => ({ account, side: 'credit', amount })), total = lines.reduce((a, l) => a + l.amount, 0);
        const rows = R2.rows.map((x, i) => [{ v: i + 1, n: true }, { v: E(x.employee_no), n: true }, E(x.name), { v: x.staff ? N(x.staff) : '', n: true }, { v: x.marriage ? N(x.marriage) : '', n: true }, { v: x.debt ? N(x.debt) : '', n: true }, { v: N(x.total), n: true }, { v: N(x.remaining), n: true }]);
        const S = k => R2.rows.reduce((a, x) => a + x[k], 0);
        return { lines, merged: true, total, count: R2.rows.length,
          text: `تُستقطع أقساط السلف المستحقة على منتسبي الدائرة لشهر ${E(ml)} من رواتبهم، والبالغ عددهم (${R2.rows.length}) منتسباً بمبلغ إجمالي قدره ({T}) دينار ({W})، وتُقيَّد تسديداً لأرصدة السلف وفق التفصيل الآتي.`,
          detail: { title: 'أقساط السلف المستقطعة', head: ['ت', 'الرقم الوظيفي', 'الاسم', 'سلفة منتسب', 'سلفة زواج', 'ديون وسلف أخرى', 'القسط', 'الرصيد المتبقي'], rows,
            foot: [{ v: 'المجموع', span: 3 }, { v: N(S('staff')), n: true }, { v: N(S('marriage')), n: true }, { v: N(S('debt')), n: true }, { v: N(S('total')), n: true }, { v: N(S('remaining')), n: true }] } };
      }
      return null;
    }
    async function orders(kind, month, entry) {
      await R.lib('qr.js', 'QR'); await R.lib('entrydoc.js', 'journalVoucherHtml'); await R.lib('orders.js', 'rwbOrderHtml');
      const C = await R.engine(), banks = (await R.api('bank.list')).list || [], by = {};
      C.data.employees.forEach(e => { if (e.payroll_month) by[e.payroll_month] = (by[e.payroll_month] || 0) + 1; });
      kind = kind || 'accrual'; month = month || C.month;
      let [y, m] = month.split('-').map(Number), no = entry ? (entry.entry_no || '') : '', date = entry ? String(entry.date).slice(0, 10) : new Date().toISOString().slice(0, 10), html = '', cur = null;
      const md = R.modal('أوامر الشهر', `<div class="bar"><div class="tabs" id="o-k">${Object.entries(window.rwbOrderTitles).map(([k, v]) => `<button type="button" class="chipbtn" data-k="${k}">${v}</button>`).join('')}</div></div>
        <div class="bar"><button class="btn sm" id="o-p">‹</button><b id="o-y"></b><button class="btn sm" id="o-n">›</button><span class="lg-grow"></span>
        <label class="inl">رقم الأمر <input id="o-no" style="width:120px" value="${E(no)}"></label><label class="inl">التاريخ <input type="date" id="o-d" value="${E(date)}"></label></div>
        <div class="mgrid sm" id="o-g"></div><div id="o-msg"></div><div class="voucher-paper" id="o-v"></div>`,
        { wide: true, foot: '<span class="lg-grow"></span><button class="btn" data-x>إغلاق</button><button class="btn primary" id="o-pr"><i data-ic="printer"></i> طباعة</button>', onClose: () => R.unlib('RwbCalc') });
      const key = () => `${y}-${String(m).padStart(2, '0')}`;
      const paint = async () => {
        md.querySelectorAll('#o-k [data-k]').forEach(b => b.classList.toggle('on', b.dataset.k === kind));
        R.$('#o-y', md).textContent = y;
        R.$('#o-g', md).innerHTML = Array.from({ length: 12 }, (_, i) => { const k = `${y}-${String(i + 1).padStart(2, '0')}`; return `<button class="mcell ${m === i + 1 ? 'on' : ''} ${by[k] ? 'has' : ''}" data-m="${i + 1}"><span>${R.monthName(k).replace(/ \d+$/, '')}</span><small>${by[k] ? by[k] + ' موظف' : '—'}</small></button>`; }).join('');
        md.querySelectorAll('#o-g .mcell').forEach(b => b.onclick = () => { m = +b.dataset.m; paint(); });
        let o = null; try { o = await orderData(C, kind, key(), banks); } catch (e) { console.error(e); }
        cur = o; const msg = R.$('#o-msg', md);
        if (!o) { html = ''; R.$('#o-v', md).innerHTML = ''; msg.innerHTML = `<div class="box">${kind === 'repay' ? 'لا توجد أقساط سلف مستقطعة في' : 'لا توجد رواتب مطلوبة لهذا الأمر في'} ${E(R.ml(key()))}.</div>`; return; }
        msg.innerHTML = o.block ? `<div class="box warn"><i data-ic="triangle-alert"></i> ${E(o.block)}</div>` : '';
        html = window.rwbOrderHtml(Object.assign({ kind, month: key(), no: R.$('#o-no', md).value.trim(), date: R.$('#o-d', md).value, org: d.org, accName }, o));
        R.$('#o-v', md).innerHTML = html;
        if (R.icons) R.icons(md);
      };
      md.querySelectorAll('#o-k [data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; paint(); });
      R.$('#o-p', md).onclick = () => { y--; paint(); }; R.$('#o-n', md).onclick = () => { y++; paint(); };
      R.$('#o-no', md).onchange = paint; R.$('#o-d', md).onchange = paint;
      R.$('#o-pr', md).onclick = () => {
        if (!cur || !html) return R.toast('لا يوجد أمر للطباعة');
        if (cur.block) return R.toast(cur.block, 'bad');
        R.print(html, window.rwbOrderTitles[kind] + ' — ' + R.ml(key()));
      };
      paint();
    }
    await load();
    // من البحث الشامل: فتح قيد محدد أو بدء توليد قيد الاستحقاق
    if (ctx && ctx.entryId != null) { const e = d.list.find(x => x.id === ctx.entryId); if (e) view(e); }
    if (ctx && ctx.gen && d.canAdd) generate(ctx.gen);
    if (ctx && ctx.orders) orders(ctx.orders === true ? null : ctx.orders);
  },
};
