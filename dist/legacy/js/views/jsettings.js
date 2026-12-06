// إعدادات قيد الرواتب: أعمدة تقرير الرواتب يميناً وبطاقات الحسابات يساراً، والتوجيه بالسحب والإفلات
// كل بند يُقيَّد في حساب واحد. الأرقام من رواتب الشهر النشط وتتغير مباشرة مع كل نقل، ومعها شرح القيد (معاينة وطباعة وExcel)
R.views.jsettings = {
  async mount(el) {
    const E = R.esc, N = R.num, C = await R.engine();
    const ENT = C.ACCR_ENT_SOURCES, DED = C.ACCR_DED_SOURCES, isEnt = k => ENT.some(x => x.key === k);
    const saved = C.accrMap();
    let st = Object.assign({}, saved), dragKey = null, tab = (() => { try { return localStorage.getItem('rwb_jm_tab') || 'ent'; } catch (_) { return 'ent'; } })();
    const J = await R.api('jr.list').catch(() => ({ accounts: [] })), canEdit = !!J.canEdit;
    // العقود: القيد يستعمل المجموعة 312x بدل 311x و3151 بدل 3141 — تُعرض الأرقام كما ستظهر في القيد فعلاً
    const ctr = R.program === 'contract';
    const real = c => !ctr ? c : /^311[1-9]$/.test(c) ? '312' + c.slice(3) : c === '3141' ? '3151' : c;
    const nm = (c, def) => ((J && J.accounts || []).find(a => a.code === real(c)) || {}).name || def;
    const plug = real('3119'), month = C.month;
    const label = k => (ENT.concat(DED).find(x => x.key === k) || {}).label || k;
    // قيد الشهر النشط بحسب التوزيع الحالي (المحفوظ أو المعدّل قبل الحفظ)
    function entry() {
      const cs = C.settings(), keep = cs.accr_map; cs.accr_map = Object.assign({}, st);
      try { return C.computeSalaryAccrualEntry(month); } catch (_) { return null; } finally { cs.accr_map = keep; }
    }
    const DR = C.ACCR_ENT_ACCOUNTS.map(a => ({ code: a[0], name: real(a[0]) + ' — ' + nm(a[0], a[1]), side: 'ent' }));
    const CR = C.ACCR_DED_ACCOUNTS.map(a => ({ code: a[0], side: 'ded', name: a[0].startsWith('net:') ? 'يُطرح من ' + real('3111') + ' — ' + nm('3111', 'الراتب الاسمي') : a[0] + ' — ' + nm(a[0], a[1]) }));
    const accName = code => code === 'none' ? 'غير مقيّد' : ((DR.concat(CR)).find(a => a.code === code) || { name: code }).name;
    const dirty = () => ENT.concat(DED).some(x => (st[x.key] || 'none') !== (saved[x.key] || 'none'));

    function draw() {
      // إعادة الرسم تحافظ على موضع التمرير وتنهي حالة السحب
      const scs = [el, ...(function up(n, a) { while (n) { a.push(n); n = n.parentElement; } return a; })(el.parentElement, [])].filter(n => n.scrollTop), keep = scs.map(n => [n, n.scrollTop]);
      const colTop = (R.$('.jm-cols', el) || {}).scrollTop || 0;
      el.classList.remove('jm-drag', 'jm-ent', 'jm-ded'); dragKey = null;
      const r = entry(), src = r && r.sources ? r.sources : { ent: {}, ded: {} }, amt = k => (isEnt(k) ? src.ent[k] : src.ded[k]) || 0;
      const item = (x, inCard) => { const a = st[x.key] || 'none', v = amt(x.key);
        return `<div class="jm-it ${a === 'none' && !x.quiet ? 'warn' : ''} ${inCard ? 'sm' : ''}" ${canEdit ? 'draggable="true"' : ''} data-k="${x.key}" title="${canEdit ? 'اسحبه إلى بطاقة الحساب، أو انقر لاختيار الحساب' : ''}">
          ${canEdit ? '<i data-ic="grip-vertical" class="jm-grip"></i>' : ''}<span class="jm-l">${E(x.label)}</span>${inCard ? '' : `<span class="jm-to">${a === 'none' ? 'غير مقيّد' : E(a.startsWith('net:') ? '−' + real('3111') : real(a))}</span>`}<b class="n">${N(v)}</b></div>`; };
      const card = (a, list) => { const mine = list.filter(x => (st[x.key] || 'none') === a.code), tot = mine.reduce((t, x) => t + amt(x.key), 0);
        return `<div class="jm-card ${a.code === 'none' ? 'none' : ''}" data-drop="${a.code}" data-side="${a.side}">
          <div class="jm-h"><span class="tag">${a.code === 'none' ? '∅' : a.code.startsWith('net:') ? '−' : E(real(a.code))}</span><b>${E(a.code === 'none' ? 'غير مقيّد' : a.name.replace(/^\S+ — /, ''))}</b><span class="lg-grow"></span><b class="n" dir="ltr">${N(a.code.startsWith('net:') && tab !== 'net' ? -tot : tot)}</b></div>
          <div class="jm-b">${mine.map(x => item(x, true)).join('') || '<small class="dim">أفلت البنود هنا</small>'}</div></div>`; };
      const line = c => r && r.lines ? r.lines.filter(l => l.account === real(c)).reduce((t, l) => t + (l.side === 'debit' ? l.amount : -l.amount), 0) : 0;
      el.innerHTML = `<div class="page jm"><div class="bar"><span class="note" style="margin:0">اسحب كل عمود من أعمدة تقرير الرواتب وأفلته على بطاقة الحساب الذي يُقيَّد فيه. الأرقام من رواتب ${E(R.ml(month))}.</span><span class="lg-grow"></span>
          <button class="btn" id="a-x"><i data-ic="file-text"></i> شرح القيد</button>${R.repBtns()}
          ${canEdit ? `<button class="btn" id="a-rst"><i data-ic="rotate-ccw"></i> الافتراضي</button><button class="btn primary" id="a-save" ${dirty() ? '' : 'disabled'}>حفظ التوزيع${dirty() ? ' *' : ''}</button>` : ''}</div>
        ${r && r.hasActivity ? `<div class="jm-sum"><div><small>مجموع المدين</small><b class="n">${N(r.totalDebit)}</b></div><div><small>مجموع الدائن</small><b class="n">${N(r.totalCredit)}</b></div><div><small>صافي الرواتب (2664)</small><b class="n">${N(r.sumNet)}</b></div>
          <div class="${r.plugAmount ? 'bad' : 'ok'}"><small>فرق يُسوّى في ${plug}</small><b class="n">${N(Math.abs(r.plugAmount || 0))}</b></div></div>` : `<p class="box">لا توجد رواتب في الشهر النشط لعرض المبالغ، والتوجيه يعمل كالمعتاد.</p>`}
        <div class="tabs jm-tabs">${[['ent', 'الاستحقاقات (المدين)'], ['ded', 'الاستقطاعات والسلف (الدائن)'], ['net', 'الراتب الاسمي ' + real('3111')]].map(([k, l]) => `<button class="chipbtn ${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="jm-grid">
          <aside class="jm-cols"><h4>أعمدة تقرير الرواتب</h4>
            ${tab !== 'ded' ? `<div class="jm-grp"><b class="ok">الاستحقاقات</b>${ENT.map(x => item(x)).join('')}</div>` : ''}
            ${tab !== 'ent' ? `<div class="jm-grp"><b class="bad">الاستقطاعات والسلف</b>${DED.map(x => item(x)).join('')}</div>` : ''}</aside>
          <section class="jm-accs">
            ${tab === 'ent' ? `<h4>حسابات المدين (الاستخدامات)</h4><div class="jm-cards">${DR.filter(a => a.code !== '3111').map(a => card(a, ENT)).join('')}${card({ code: 'none', side: 'ent' }, ENT)}</div>
              <p class="note">حساب ${real('3111')} (الراتب الاسمي) ومعادلته في تبويب «الراتب الاسمي ${real('3111')}».</p>` : ''}
            ${tab === 'ded' ? `<h4>حسابات الدائن (الاستقطاعات والسلف)</h4><div class="jm-cards">
              <div class="jm-card auto"><div class="jm-h"><span class="tag">2664</span><b>رواتب وأجور مستحقة</b><span class="lg-grow"></span><b class="n">${N(r && r.sumNet || 0)}</b></div><div class="jm-b"><small class="dim">صافي الراتب بعد الاستقطاعات، يُحتسب آلياً دائماً.</small></div></div>
              ${CR.filter(a => !a.code.startsWith('net:')).map(a => card(a, DED)).join('')}${card({ code: 'none', side: 'ded' }, DED)}</div>
              <p class="note">الاستقطاعات التي تُطرح من الراتب الاسمي بدل قيدها دائنة تجدها في تبويب «الراتب الاسمي ${real('3111')}».</p>` : ''}
            ${tab === 'net' ? (() => { const add = ENT.filter(x => st[x.key] === '3111').reduce((t, x) => t + amt(x.key), 0), sub = DED.filter(x => st[x.key] === 'net:3111').reduce((t, x) => t + amt(x.key), 0);
              return `<h4>معادلة احتساب حساب ${real('3111')} — ${E(nm('3111', 'الراتب الاسمي'))}</h4>
              <div class="jm-eq"><div>${card(DR.find(a => a.code === '3111'), ENT)}<small class="dim">ما يُضاف (أفلت هنا أعمدة الاستحقاقات)</small></div><span class="jm-op">−</span>
                <div>${card(CR.find(a => a.code.startsWith('net:')), DED)}<small class="dim">ما يُطرح (أفلت هنا أعمدة الاستقطاعات)</small></div><span class="jm-op">=</span>
                <div class="jm-card auto jm-res"><div class="jm-h"><span class="tag">${real('3111')}</span><b>مبلغ الحساب في القيد</b></div><b class="n" dir="ltr">${N(add - sub)}</b><small class="dim">${N(add)} − ${N(sub)}</small></div></div>
              <p class="note">يُقيَّد حساب ${real('3111')} مديناً بمجموع الأعمدة الموجّهة إليه مطروحاً منها الاستقطاعات الموجّهة «للطرح منه»، فلا تظهر تلك الاستقطاعات دائنة في القيد.</p>`; })() : ''}
            ${r && r.unmapped && r.unmapped.length ? `<div class="box warn"><b><i data-ic="triangle-alert"></i> بنود غير مقيّدة لا تتقابل في ${E(R.ml(month))} (فرقها ${N(Math.abs(r.plugAmount))} يُسوّى في ${plug}):</b>
              <ul style="margin:6px 0 0">${r.unmapped.slice(0, 12).map(u => `<li>${E(u.name)}: ${u.items.map(i => `${E(i.label)} ${N(i.amount)}`).join('، ')}</li>`).join('')}${r.unmapped.length > 12 ? `<li>… و${r.unmapped.length - 12} آخرون</li>` : ''}</ul></div>` : ''}
          </section></div></div>`;
      bind();
      keep.forEach(([n, t]) => { n.scrollTop = t; }); const cc = R.$('.jm-cols', el); if (cc) cc.scrollTop = colTop;
    }
    function move(k, code) { if ((st[k] || 'none') === code) return; st[k] = code; draw(); }
    function bind() {
      el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; try { localStorage.setItem('rwb_jm_tab', tab); } catch (_) {} draw(); });
      R.bindRep(el, () => explainDoc());
      R.$('#a-x', el).onclick = explain;
      if (!canEdit) return;
      R.$('#a-rst', el).onclick = () => { st = {}; ENT.concat(DED).forEach(x => { st[x.key] = x.def; }); draw(); };
      R.$('#a-save', el).onclick = async () => { if (await R.try(() => R.api('jr.accr', { map: Object.assign({}, st) }), 'تم حفظ التوزيع')) { R.unlib('RwbCalc'); R.views.jsettings.mount(el); } };
      el.querySelectorAll('.jm-it[data-k]').forEach(it => {
        it.ondragstart = e => { dragKey = it.dataset.k; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragKey); el.classList.add('jm-drag', isEnt(dragKey) ? 'jm-ent' : 'jm-ded'); };
        it.ondragend = () => { dragKey = null; el.classList.remove('jm-drag', 'jm-ent', 'jm-ded'); el.querySelectorAll('.over').forEach(x => x.classList.remove('over')); };
        it.onclick = e => { const k = it.dataset.k, list = (isEnt(k) ? DR : CR).concat([{ code: 'none', name: 'غير مقيّد' }]);
          R.menu(e, list.map(a => [(st[k] || 'none') === a.code ? '✓ ' + a.name : a.name, () => move(k, a.code)])); };
      });
      el.querySelectorAll('[data-drop]').forEach(z => {
        const ok = () => dragKey && (z.dataset.side === 'ent') === isEnt(dragKey);
        z.ondragover = e => { if (!ok()) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; z.classList.add('over'); };
        z.ondragleave = e => { if (!z.contains(e.relatedTarget)) z.classList.remove('over'); };
        z.ondrop = e => { e.preventDefault(); z.classList.remove('over'); const k = dragKey || e.dataTransfer.getData('text/plain'); if (k && (z.dataset.side === 'ent') === isEnt(k)) move(k, z.dataset.drop); };
      });
    }
    // ---- شرح قيد الرواتب ----
    function explainDoc() {
      const r = entry();
      if (!r || !r.hasActivity) { R.toast('لا توجد رواتب في الشهر النشط لشرح قيدها'); return null; }
      const src = r.sources, amt = k => (isEnt(k) ? src.ent[k] : src.ded[k]) || 0, nameOf = c => nm(c, accName(c));
      const comp = [];
      r.lines.forEach(l => {
        const base = ctr ? l.account.replace(/^312(\d)$/, '311$1').replace(/^3151$/, '3141') : l.account;
        comp.push([{ v: l.account, b: true }, { v: nameOf(base), b: true }, { v: l.side === 'debit' ? 'مدين' : 'دائن', b: true }, { v: l.amount, b: true }]);
        if (l.account === '2664') comp.push(['', '   صافي رواتب المنتسبين بعد كل الاستقطاعات (آلي)', '', r.sumNet]);
        ENT.filter(x => st[x.key] === base && amt(x.key)).forEach(x => comp.push(['', '   + ' + x.label, 'استحقاق', amt(x.key)]));
        DED.filter(x => st[x.key] === base && amt(x.key)).forEach(x => comp.push(['', '   + ' + x.label, 'استقطاع', amt(x.key)]));
        DED.filter(x => st[x.key] === 'net:' + base && amt(x.key)).forEach(x => comp.push(['', '   − ' + x.label + ' (يُطرح من الحساب)', 'استقطاع', -amt(x.key)]));
        if (base === '3119' && r.plugAmount) comp.push(['', '   ± تسوية فرق البنود غير المقيّدة', '', r.plugAmount]);
      });
      const none = ENT.concat(DED).filter(x => (st[x.key] || 'none') === 'none' && amt(x.key));
      return { title: 'شرح قيد استحقاق الرواتب', sub: R.ml(month) + (dirty() ? ' — بحسب التوزيع المعدّل غير المحفوظ' : ''), file: 'شرح قيد الرواتب ' + month, sign: true,
        kpis: [['عدد المنتسبين', r.employeeCount], ['مجموع المدين', r.totalDebit], ['مجموع الدائن', r.totalCredit], ['صافي الرواتب', r.sumNet]],
        sections: [
          { title: 'القيد المحتسب', head: ['الحساب', 'اسم الحساب', 'مدين', 'دائن'], rows: r.lines.map(l => [l.account, nameOf(ctr ? l.account.replace(/^312(\d)$/, '311$1') : l.account), l.side === 'debit' ? l.amount : '', l.side === 'credit' ? l.amount : '']),
            foot: [{ v: 'المجموع', span: 2 }, r.totalDebit, r.totalCredit] },
          { title: 'تكوين كل حساب من أعمدة تقرير الرواتب', head: ['الحساب', 'البند', 'النوع', 'المبلغ'], rows: comp },
          { title: 'توجيه الأعمدة', head: ['العمود', 'المبلغ', 'الحساب'], rows: ENT.concat(DED).map(x => [x.label, amt(x.key), accName(st[x.key] || 'none')]) },
          none.length && { title: 'أعمدة غير مقيّدة', head: ['العمود', 'المبلغ', 'الأثر'], rows: none.map(x => [x.label, amt(x.key), x.quiet ? 'لا يدخل القيد (حسب الإعداد)' : 'يُسوّى فرقه في ' + plug]) },
        ].filter(Boolean),
        note: 'يُقيَّد كل عمود في الحساب المحدد له في إعدادات القيد. حساب 2664 يساوي صافي الرواتب الفعلي دائماً، والاستقطاعات الموجّهة «للطرح» تُنزَّل من الحساب المدين بدل قيدها دائنة. أي فرق ينتج عن أعمدة غير مقيّدة يُسوّى في حساب ' + plug + '.' };
    }
    function explain() {
      const doc = explainDoc(); if (!doc) return;
      R.lib('report.js', 'RwbReport').then(L => L.org().then(O => {
        const md = R.modal('شرح قيد الرواتب — ' + E(R.ml(month)), `<div class="voucher-paper">${L.html(doc, O)}</div>`,
          { wide: true, foot: `<span class="lg-grow"></span><button class="btn" data-x>إغلاق</button>${R.repBtns()}` });
        R.bindRep(md, () => doc);
      }));
    }
    draw();
    return () => R.unlib('RwbCalc');
  },
};
