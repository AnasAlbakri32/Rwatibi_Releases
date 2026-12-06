// الحسابات المصرفية: حسابات الصرف وحسابات التوطين (مع لوحة توطين الموظفين وتقريرها)
R.views.banks = {
  async mount(el, ctx) {
    const E = R.esc, N = R.num, domic = ctx.key === 'domic_accounts_mgmt';
    const DOCS = [['SLEV', 'SLEV — مستوى الخدمة (الافتراضي)'], ['SHA', 'SHA — مشتركة'], ['OUR', 'OUR — على المحوِّل'], ['BEN', 'BEN — على المستفيد']];
    const BIC = /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/;
    const ibanF = s => String(s || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().replace(/(.{4})(?=.)/g, '$1 ');
    let d, people = null, q = '', sel = new Set();

    async function load() { d = await R.api('bank.list'); if (domic) people = await R.api('domic.people'); draw(); }
    const mine = () => d.list.filter(a => !!a.is_domiciliation === domic);
    function draw() {
      const list = mine();
      el.innerHTML = `<div class="page"><div class="bar"><span class="note" style="margin:0">${domic ? 'حسابات توطين الرواتب منفصلة عن حسابات الصرف. منها يُؤخذ رمز BIC وتفاصيل الرسوم لملف التشفير.' : 'الحساب المؤشّر بالنجمة هو الافتراضي للصرف.'}</span>
        <span class="lg-grow"></span>${domic && list.length ? '<button class="btn" id="b-rep">تقرير إحصائي شامل</button>' : ''}${d.canAdd ? `<button class="btn primary" id="b-add">+ ${domic ? 'حساب توطين' : 'حساب مصرفي'}</button>` : ''}</div>
        ${domic ? '<div id="b-board"></div>' : ''}
        ${!list.length ? `<p class="note">${domic ? 'لا توجد حسابات توطين بعد.' : 'لا توجد حسابات مصرفية بعد. أضف حساب الدائرة لتتمكن من تشفير الرواتب.'}</p>` : `<table class="lg-grid"><thead><tr><th></th><th>المصرف</th><th>اسم الحساب</th><th>رقم الحساب</th><th>${domic ? 'BIC · تفاصيل الرسوم' : 'الآيبان'}</th>${domic ? '<th>الموظفين</th>' : ''}</tr></thead><tbody>
        ${list.map(a => `<tr data-m="${a.id}" title="انقر بزر الماوس الأيمن لعرض الإجراءات"><td>${domic ? '' : `<button class="btn sm star-b ${a.id === d.def ? 'on' : ''}" data-def="${a.id}" title="${a.id === d.def ? 'الافتراضي' : 'اجعله الافتراضي'}">${a.id === d.def ? '<i data-ic="star"></i>' : '<i data-ic="star"></i>'}</button>`}</td>
          <td>${E(a.bank_name)}${domic && !(BIC.test(String(a.receiver_bic || '')) && a.details_of_charges) ? ' <span class="tag bad" title="بيانات التوجيه ناقصة"><i data-ic="triangle-alert"></i></span>' : ''}</td><td>${E(a.account_name)}</td><td dir="ltr">${E(a.account_no)}</td>
          <td dir="ltr">${domic ? E((a.receiver_bic || '—') + ' · ' + (a.details_of_charges || 'SLEV')) : E(ibanF(a.iban))}</td>${domic ? `<td class="n"><b>${d.counts[a.id] || 0}</b></td>` : ''}</tr>`).join('')}</tbody></table>`}
</div>`;
      const on = (s, f) => { const b = R.$(s, el); if (b) b.onclick = f; };
      on('#b-add', () => editor(null)); on('#b-rep', () => report(null));
      el.querySelectorAll('[data-def]').forEach(b => b.onclick = async () => { if (await R.try(() => R.api('bank.default', { id: +b.dataset.def }), 'تم الحفظ')) load(); });
      el.querySelectorAll('tr[data-m]').forEach(b => b.oncontextmenu = e => {
        e.preventDefault(); const a = d.list.find(x => x.id === +b.dataset.m);
        R.menu(e, [domic && ['الموظفين الموطّنين', () => members(a)], domic && ['تقرير إحصائي', () => report(a.id)], ['بطاقة الحساب', () => card(a)], d.canEdit && ['تعديل', () => editor(a)],
          d.canDelete && ['حذف', async () => { if (await R.confirm(`هل تريد حذف حساب «${a.bank_name} — ${a.account_name}»؟`, 'حذف') && await R.try(() => R.api('bank.delete', { id: a.id }), 'تم الحذف')) load(); }, 'bad']]);
      });
      if (domic) board();
    }
    function editor(a) {
      const ed = !!a, x = a || {}, isD = ed ? !!a.is_domiciliation : domic;
      let doc = x.details_of_charges || 'SLEV';
      const md = R.modal(ed ? 'تعديل الحساب' : (isD ? 'حساب توطين جديد' : 'حساب مصرفي جديد'), `<div class="form grid2">
        <label>اسم المصرف *<input id="ba-bank" value="${E(x.bank_name || '')}"></label><label>اسم الفرع<input id="ba-br" value="${E(x.branch_name || '')}"></label>
        <label>رقم الفرع<input id="ba-brn" value="${E(x.branch_no || '')}"></label><label>اسم الزبون<input id="ba-cust" value="${E(x.customer_name || '')}"></label>
        <label>اسم الحساب *<input id="ba-acc" value="${E(x.account_name || '')}"></label><label>رقم الحساب<input id="ba-no" dir="ltr" value="${E(x.account_no || '')}"></label>
        ${isD ? `<label class="full">رمز SWIFT / BIC *<input id="ba-bic" dir="ltr" maxlength="11" placeholder="RAFIIQBA" value="${E(String(x.receiver_bic || '').toUpperCase())}"><small id="ba-bicm"></small></label>
          <div class="full"><b style="font-size:13px">تفاصيل الرسوم *</b><div class="tabs" id="ba-docs" style="margin-top:6px">${DOCS.map(([k, v]) => `<button type="button" class="chipbtn ${k === doc ? 'on' : ''}" data-d="${k}">${v}</button>`).join('')}</div></div>`
        : `<label class="full">الآيبان<input id="ba-iban" dir="ltr" value="${E(ibanF(x.iban))}"></label>`}</div>`, { foot: '<button class="btn" data-x>إلغاء</button><button class="btn primary" id="ba-ok">حفظ</button>' });
      const $ = s => R.$(s, md);
      if (isD) {
        const chk = () => { const v = $('#ba-bic').value = $('#ba-bic').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); const m = $('#ba-bicm'); m.className = BIC.test(v) ? 'ok' : 'bad'; m.textContent = !v ? '' : BIC.test(v) ? 'الصيغة صحيحة' : 'يجب أن يتكون من 8 أو 11 حرفاً/رقماً مثل RAFIIQBA'; };
        $('#ba-bic').oninput = chk; chk();
        md.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { doc = b.dataset.d; md.querySelectorAll('[data-d]').forEach(y => y.classList.toggle('on', y === b)); });
      }
      $('#ba-ok').onclick = async () => {
        const a2 = { domic: isD, bank_name: $('#ba-bank').value, branch_name: $('#ba-br').value, branch_no: $('#ba-brn').value, customer_name: $('#ba-cust').value, account_name: $('#ba-acc').value, account_no: $('#ba-no').value };
        if (isD) Object.assign(a2, { receiver_bic: $('#ba-bic').value, details_of_charges: doc }); else a2.iban = $('#ba-iban').value;
        if (await R.try(() => R.api('bank.save', { id: ed ? a.id : null, a: a2 }), 'تم الحفظ')) { md.done(); load(); }
      };
    }
    // بطاقة الحساب (عرض وطباعة)
    function cardHtml(a) {
      const row = (l, v, ltr) => `<tr><th style="width:38%">${l}</th><td ${ltr ? 'dir="ltr"' : ''}>${E(v || '—')}</td></tr>`;
      return `<div class="rh"><b>بطاقة الحساب المصرفي</b><small>${E(a.bank_name)}</small></div><table>${row('المصرف', a.bank_name)}${row('الفرع', [a.branch_name, a.branch_no].filter(Boolean).join(' • '))}${row('اسم الزبون', a.customer_name)}
        ${row('اسم الحساب', a.account_name)}${row('رقم الحساب', a.account_no, 1)}${a.is_domiciliation ? row('رمز BIC', a.receiver_bic, 1) + row('تفاصيل الرسوم', a.details_of_charges || 'SLEV', 1) + row('نوع الحساب', 'حساب توطين رواتب') : row('الآيبان', ibanF(a.iban), 1) + row('نوع الحساب', 'حساب الصرف')}</table>
        <p style="text-align:left;font-size:11px;color:#555;margin-top:10px">تاريخ الطباعة: ${R.fmtDate(new Date().toISOString())}</p>`;
    }
    function card(a) { const md = R.modal('بطاقة الحساب', `<div class="cardv">${cardHtml(a)}</div>`, { foot: '<button class="btn" data-x>إغلاق</button><button class="btn primary" id="cd-p">طباعة</button>' }); R.$('#cd-p', md).onclick = () => R.print(cardHtml(a), 'بطاقة الحساب — ' + a.bank_name); }

    // ---- لوحة التوطين (domicboard.js بالبرنامج السابق): غير الموطّنين يُسحبون ويُفلتون على بطاقة حساب التوطين ----
    // تحديد متعدد (نقرة / Ctrl أو Shift لنطاق / تحديد الكل) وسحب المجموعة دفعة واحدة بالماوس أو اللمس، بحث فوري، عدّاد حيّ، وتراجع عن آخر عملية
    const TONES = [['#0A84FF', '#5E5CE6'], ['#10B981', '#0EA5A5'], ['#F59E0B', '#EF4444'], ['#A855F7', '#EC4899'], ['#14B8A6', '#3B82F6'], ['#F43F5E', '#F97316']];
    const toneOf = id => TONES[Math.abs(Number(id) || 0) % TONES.length];
    const initials = n => String(n || '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('');
    let lastId = -1, aq = '';
    function board() {
      const box = R.$('#b-board', el); if (!box) return;
      const accs = mine().filter(a => !aq || R.hit([a.bank_name, a.account_name, a.iban, ...people.list.filter(p => p.acc === a.id).map(p => p.name)].join(' '), aq));
      const all = people.list.filter(p => !p.acc), pool = all.filter(p => !q || R.hit([p.name, p.no, p.title].join(' '), q)), canEdit = !!d.canDomic;
      box.innerHTML = `<div class="dcb" id="dcb">
        <div class="dcb-pool">
          <div class="dcb-h"><i data-ic="users"></i> غير موطّنين<span class="n">${all.length}</span></div>
          <input class="search" id="bd-q" placeholder="ابحث بالاسم أو الرقم الوظيفي…" value="${E(q)}">
          <div class="dcb-tools"><a id="bd-all">تحديد الكل المعروض</a><span>·</span><a id="bd-none">إلغاء التحديد</a><span style="margin-inline-start:auto">${sel.size ? sel.size + ' محدد' : ''}</span></div>
          <div class="dcb-list">${pool.length ? pool.slice(0, 600).map(p => { const c = toneOf(p.no); return `<div class="dcb-chip ${sel.has(p.id) ? 'sel' : ''}" data-id="${p.id}" style="--c1:${c[0]};--c2:${c[1]}"><span class="dcb-av">${E(initials(p.name))}</span><span><b>${E(p.name)}</b><small>${E(p.no)}${p.title ? ' · ' + E(p.title) : ''}${p.iban ? '' : ' · بلا آيبان'}</small></span></div>`; }).join('')
            : `<div class="dcb-empty">${all.length ? 'لا نتائج مطابقة' : 'كل الموظفين موطّنون على حسابات. لا يوجد من يحتاج توطيناً.'}</div>`}</div>
          ${canEdit ? '<p class="note" style="margin:0">اسحب موظفاً (أو المحددين) وأفلته على بطاقة الحساب.</p>' : '<p class="note" style="margin:0">لا تملك صلاحية التعديل</p>'}
        </div>
        <div><input class="search" id="bd-aq" style="margin-bottom:10px;width:100%" placeholder="ابحث باسم الموظف أو اسم المصرف أو الحساب…" value="${E(aq)}">
          <div class="dcb-accs">${accs.length ? accs.map(a => { const c = toneOf(a.id); return `<div class="dcb-acc" data-acc="${a.id}" style="--c1:${c[0]};--c2:${c[1]}" title="اضغط لعرض الموظفين الموطّنين">
            <div class="bk">${E(a.bank_name)}</div><div class="an">${E(a.account_name || '')}</div><div class="no">${E(ibanF(a.iban || ''))}</div>
            <div class="ct"><b>${d.counts[a.id] || 0}</b><span>موظف موطّن</span></div><div class="drop">أفلت هنا</div></div>`; }).join('')
            : `<div class="dcb-empty" style="grid-column:1/-1">${mine().length ? 'لا نتائج مطابقة' : 'أضف حساب توطين أولاً ثم اسحب الموظفين إليه'}</div>`}</div></div></div>`;
      const root = R.$('#dcb', box);
      const qi = R.$('#bd-q', box); qi.oninput = () => { q = qi.value; board(); const n = R.$('#bd-q', box); n.focus(); n.setSelectionRange(q.length, q.length); };
      const ai = R.$('#bd-aq', box); ai.oninput = () => { aq = ai.value; board(); const n = R.$('#bd-aq', box); n.focus(); n.setSelectionRange(aq.length, aq.length); };
      R.$('#bd-all', box).onclick = () => { pool.forEach(p => sel.add(p.id)); board(); }; R.$('#bd-none', box).onclick = () => { sel.clear(); board(); };
      box.querySelectorAll('.dcb-acc').forEach(c => c.onclick = () => { const a = d.list.find(x => x.id === +c.dataset.acc); if (a) members(a); });
      let drag = null;
      const hitAcc = (x, y) => { const t = document.elementFromPoint(x, y); return t ? t.closest('[data-acc]') : null; };
      const clearOver = () => box.querySelectorAll('.dcb-acc.over').forEach(x => x.classList.remove('over'));
      box.querySelectorAll('.dcb-chip').forEach(ch => ch.onpointerdown = e => {
        if (e.button > 0) return;
        drag = { id: +ch.dataset.id, x0: e.clientX, y0: e.clientY, on: false, pid: e.pointerId, t0: Date.now(), touch: e.pointerType !== 'mouse', mod: e.ctrlKey || e.metaKey || e.shiftKey };
        const move = ev => {
          if (!drag || ev.pointerId !== drag.pid) return;
          if (!drag.on) {
            const dist = Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0);
            if (drag.touch && dist > 8 && Date.now() - drag.t0 < 250) { cleanup(); return; }   // لمس + حركة سريعة = تمرير القائمة
            if (dist < 7 || !canEdit) return;
            drag.on = true; drag.ids = sel.has(drag.id) && sel.size ? [...sel] : [drag.id];
            root.classList.add('drag'); box.querySelectorAll('.dcb-chip').forEach(c => { if (drag.ids.includes(+c.dataset.id)) c.classList.add('lift'); });
            const one = people.list.find(p => p.id === drag.ids[0]);
            drag.ghost = document.createElement('div'); drag.ghost.className = 'dcb-ghost'; drag.ghost.innerHTML = E((one && one.name) || '') + (drag.ids.length > 1 ? `<em>+${drag.ids.length - 1}</em>` : '');
            document.body.appendChild(drag.ghost);
          }
          ev.preventDefault();
          drag.ghost.style.left = ev.clientX + 'px'; drag.ghost.style.top = ev.clientY + 'px';
          clearOver(); const h = hitAcc(ev.clientX, ev.clientY); if (h) h.classList.add('over');
        };
        const up = async ev => {
          if (!drag || ev.pointerId !== drag.pid) return;
          const dd = drag; cleanup();
          if (!dd.on) {
            if (dd.mod && lastId >= 0) { const arr = pool.map(p => p.id), a = arr.indexOf(lastId), b = arr.indexOf(dd.id); if (a >= 0 && b >= 0) arr.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => sel.add(x)); }
            else if (sel.has(dd.id)) sel.delete(dd.id); else sel.add(dd.id);
            lastId = dd.id; board(); return;
          }
          const h = hitAcc(ev.clientX, ev.clientY);
          if (h && ev.type !== 'pointercancel') await assign(dd.ids, +h.dataset.acc); else board();
        };
        const cleanup = () => {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
          if (drag && drag.ghost) drag.ghost.remove(); root.classList.remove('drag'); clearOver(); box.querySelectorAll('.dcb-chip.lift').forEach(c => c.classList.remove('lift')); drag = null;
        };
        document.addEventListener('pointermove', move, { passive: false }); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
      });
    }
    async function assign(ids, accId) {
      const a = d.list.find(x => x.id === accId); if (!a || !ids.length) return;
      const r = await R.try(() => R.api('domic.assign', { ids, accId })); if (!r) return board();
      sel.clear(); await load();
      const card = el.querySelector(`.dcb-acc[data-acc="${accId}"]`); if (card) { card.classList.add('bump'); setTimeout(() => card.classList.remove('bump'), 600); }
      document.querySelectorAll('.dcb-undo').forEach(x => x.remove());
      const bar = document.createElement('div'); bar.className = 'dcb-undo';
      bar.innerHTML = `<span>وُطِّن ${r.n} موظفاً على <b>${E(a.bank_name)}</b></span><button type="button">تراجع</button>`;
      document.body.appendChild(bar); const k = setTimeout(() => bar.remove(), 8000);
      bar.querySelector('button').onclick = async () => { clearTimeout(k); bar.remove(); if (await R.try(() => R.api('domic.assign', { ids, accId: null, undo: true }))) load(); };
    }
    function members(a) {
      let mq = '', msel = new Set();
      const md = R.modal(`${E(a.bank_name)} — ${E(a.account_name)}`, '<div id="mb"></div>', { wide: true, onClose: load });
      const paint = () => {
        const all = people.list.filter(p => p.acc === a.id), list = all.filter(p => !mq || R.hit([p.name, p.no].join(' '), mq)), nets = all.map(p => p.net).filter(v => v != null), sum = nets.reduce((x, y) => x + y, 0);
        R.$('#mb', md).innerHTML = `<div class="kpis"><div class="kpi"><small>الموظفون الموطّنون</small><b>${all.length}</b></div><div class="kpi"><small>صافي رواتب ${R.ml(people.month)}</small><b>${nets.length ? N(sum) : '—'}</b></div><div class="kpi"><small>المتوسط</small><b>${nets.length ? N(Math.round(sum / nets.length)) : '—'}</b></div></div>
          <div class="bar"><input class="search" id="mb-q" placeholder="بحث" value="${E(mq)}">${d.canDomic ? `<span class="lg-grow"></span><button class="btn sm" id="mb-all">تحديد الكل</button><button class="btn sm bad" id="mb-rm" ${msel.size ? '' : 'disabled'}>إزالة المحددين (${msel.size})</button>` : ''}</div>
          ${list.length ? `<table class="lg-grid"><thead><tr>${d.canDomic ? '<th></th>' : ''}<th>الرقم</th><th>الاسم</th><th>العنوان</th><th>الآيبان</th><th>الصافي</th></tr></thead><tbody>${list.map(p => `<tr>${d.canDomic ? `<td><input type="checkbox" data-s="${p.id}" ${msel.has(p.id) ? 'checked' : ''}></td>` : ''}<td>${E(p.no)}</td><td>${E(p.name)}</td><td>${E(p.title)}</td><td dir="ltr">${p.iban ? E(p.iban) : '<span class="bad">بلا آيبان</span>'}</td><td class="n">${p.net == null ? '—' : N(p.net)}</td></tr>`).join('')}</tbody></table>` : '<p class="note">لا يوجد موظفون موطّنون على هذا الحساب.</p>'}`;
        const qi = R.$('#mb-q', md); qi.oninput = () => { mq = qi.value; paint(); const n = R.$('#mb-q', md); n.focus(); n.setSelectionRange(mq.length, mq.length); };
        md.querySelectorAll('[data-s]').forEach(c => c.onchange = () => { c.checked ? msel.add(+c.dataset.s) : msel.delete(+c.dataset.s); paint(); });
        const al = R.$('#mb-all', md); if (al) al.onclick = () => { list.forEach(p => msel.add(p.id)); paint(); };
        const rm = R.$('#mb-rm', md); if (rm) rm.onclick = async () => { if (await R.confirm(`هل تريد إزالة ${msel.size} موظفاً من هذا الحساب؟`) && await R.try(() => R.api('domic.assign', { ids: [...msel], accId: null }), 'تمت الإزالة')) { msel.clear(); people = await R.api('domic.people'); paint(); } };
      };
      paint();
    }
    // تقرير إحصائي للموظفين الموطّنين (حساب واحد أو الكل)
    function report(accId) {
      const accs = mine().filter(a => !accId || a.id === accId), ids = new Set(accs.map(a => a.id)), jobs = people.list.filter(p => ids.has(p.acc));
      if (!jobs.length) return R.toast('لا يوجد موظفون موطّنون على هذا الحساب');
      const nets = jobs.map(p => p.net).filter(v => v != null), sum = nets.reduce((a, b) => a + b, 0);
      const grp = f => { const m = new Map(); jobs.forEach(j => { const k = f(j) || 'غير محدد'; m.set(k, (m.get(k) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1]); };
      const tbl = (t, rows) => `<h4>${t}</h4><table><thead><tr><th>${t}</th><th class="n">العدد</th><th class="n">النسبة</th></tr></thead><tbody>${rows.map(([k, n]) => `<tr><td>${E(k)}</td><td class="n">${n}</td><td class="n">${(n * 100 / jobs.length).toFixed(1)}%</td></tr>`).join('')}</tbody></table>`;
      const kv = (k, v) => `<tr><th style="width:45%">${k}</th><td class="n">${v}</td></tr>`, male = jobs.filter(j => j.gender === 'ذكر').length, female = jobs.filter(j => j.gender === 'أنثى').length;
      const html = `<div class="rh"><b>تقرير إحصائي — الموظفون الموطّنة رواتبهم</b><small>${accId ? E(accs[0].bank_name + ' — ' + accs[0].account_name) : 'كل حسابات التوطين'} · ${R.ml(people.month)}</small></div>
        <table>${kv('عدد الموظفين', jobs.length)}${kv('ذكور', male)}${kv('إناث', female)}${kv('مجموع الأولاد', jobs.reduce((a, j) => a + j.kids, 0))}${kv('بلا آيبان', jobs.filter(j => !j.iban).length)}${!accId ? kv('غير موطّنين على حساب', people.list.filter(p => !p.acc).length) : ''}
        ${nets.length ? kv('مجموع الصافي', N(sum)) + kv('المتوسط', N(Math.round(sum / nets.length))) + kv('الأدنى', N(Math.min(...nets))) + kv('الأعلى', N(Math.max(...nets))) : ''}</table>
        ${!accId ? `<h4>ملخص الحسابات</h4><table><thead><tr><th>المصرف</th><th>الحساب</th><th>رقم الحساب</th><th class="n">الموظفين</th></tr></thead><tbody>${accs.map(a => `<tr><td>${E(a.bank_name)}</td><td>${E(a.account_name)}</td><td dir="ltr">${E(a.account_no)}</td><td class="n">${d.counts[a.id] || 0}</td></tr>`).join('')}</tbody></table>` : ''}
        ${tbl('حسب الحالة الاجتماعية', grp(j => j.marital))}${tbl('حسب التحصيل الدراسي', grp(j => j.edu))}${tbl('حسب الدرجة الوظيفية', grp(j => j.grade ? String(j.grade) : ''))}${tbl('حسب العنوان الوظيفي', grp(j => j.title))}
        <h4>قائمة الموظفين</h4><table><thead><tr><th>الرقم</th><th>الاسم</th><th>الآيبان</th><th class="n">الصافي</th></tr></thead><tbody>${jobs.map(j => `<tr><td>${E(j.no)}</td><td>${E(j.name)}</td><td dir="ltr">${E(j.iban || '—')}</td><td class="n">${j.net == null ? '—' : N(j.net)}</td></tr>`).join('')}<tr><th colspan="3">المجموع</th><th class="n">${N(sum)}</th></tr></tbody></table>`;
      R.print(html, 'تقرير التوطين');
    }
    await load();
  },
};
