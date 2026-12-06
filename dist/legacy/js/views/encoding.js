// تشفير الرواتب: الشهر والحساب الدافع وحساب التوطين، فحص الجاهزية، توليد الملف (ملف لكل مصرف)، جدول التدقيق، والأرشيف مع النسخ على CD/USB
R.views.encoding = {
  async mount(el) {
    const E = R.esc, N = R.num;
    const HEADER = ['Reference', 'Value Date', 'Payer Name', 'Payer Account', 'Amount', 'Currency', 'Receiver BIC', 'Beneficiary Name', 'Beneficiary Account', 'Remittance Information', 'Details of Charges'];
    const STY = [{ font: { size: 11, name: 'Calibri' }, align: { h: 'center', v: 'center' } }, { font: { bold: true, size: 11, name: 'Arial' }, align: { h: 'center', v: 'center' } },
      { font: { bold: true, size: 12, name: 'Arial' }, align: { h: 'center', v: 'center' } }, { font: { bold: true, size: 11, name: 'Arial', color: '#B3261E' }, fill: '#FCE8E6', align: { h: 'center', v: 'center' } },
      { font: { bold: true, size: 12, name: 'Arial', color: '#B3261E' }, fill: '#FCE8E6', align: { h: 'center', v: 'center' } }, { font: { size: 10, name: 'Arial' }, align: { h: 'right', v: 'center', wrap: true } },
      { font: { bold: true, size: 10, name: 'Arial', color: '#B3261E' }, fill: '#FCE8E6', align: { h: 'right', v: 'center', wrap: true } }];
    const WID = [19.75, 9, 17.375, 25.375, 10.625, 7.375, 13.25, 17.375, 25.125, 14.625, 12].map((width, index) => ({ index, width }));
    let I, S = {}, saveTo = '', custom = null, drv = [];
    const bankPart = r => { const n = String((r && r.domic_bank_name) || '').trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '_'); return n ? '_' + n : ''; };

    async function load() {
      I = await R.api('enc.info');
      const payers = I.banks.filter(a => !a.is_domiciliation), domics = I.banks.filter(a => a.is_domiciliation);
      S.month = I.months.includes(S.month) ? S.month : I.month;
      S.payers = payers.length ? payers : I.banks;
      if (!S.payers.some(a => a.id === S.payer)) S.payer = S.payers[0] ? S.payers[0].id : null;
      S.domics = domics;
      if (!(S.domic === 'all' && domics.length > 1) && !domics.some(a => a.id === S.domic)) S.domic = domics.length > 1 ? 'all' : domics[0] ? domics[0].id : null;
      if (S.incl === undefined) S.incl = !I.anyAssigned;
      draw();
    }
    // نفس منطق encodingEmployeesForBank (للعد والجاهزية بالشاشة)
    function targets() {
      if (S.domic === 'all') { const m = new Map(); S.domics.forEach(a => { const k = String(a.bank_name || '').trim(); if (!m.has(k) || (!m.get(k).receiver_bic && a.receiver_bic)) m.set(k, a); }); return [...m.values()]; }
      const d = S.domics.find(a => a.id === S.domic); return d ? [d] : [];
    }
    function count(da, incl) { const bankOf = id => { const a = I.banks.find(x => x.id === Number(id)); return a ? String(a.bank_name || '').trim() : ''; }, t = String(da.bank_name || '').trim();
      return (I.by[S.month] || []).filter(e => e.acc ? bankOf(e.acc) === t : !!incl); }
    function draw() {
      const tg = targets(), all = S.domic === 'all', lists = tg.map(da => count(da, !all && S.incl)), n = lists.reduce((s, l) => s + l.length, 0), sum = lists.reduce((s, l) => s + l.reduce((a, e) => a + e.net, 0), 0);
      const noBic = tg.filter(d => !String(d.receiver_bic || '').trim()), tot = (I.by[S.month] || []).length, payer = I.banks.find(a => a.id === S.payer);
      const ck = [[!!S.month, 'الشهر محدد', R.ml(S.month)], [!!payer, 'الحساب الدافع محدد', payer ? payer.bank_name : ''], [tg.length > 0 && !noBic.length, 'بيانات التوجيه (BIC وتفاصيل الرسوم) كاملة', noBic.map(d => d.bank_name).join('، ')],
        [!!I.region, 'اسم الجهة الدافعة (البلدية) محدد', I.region || 'يُدخل من إعدادات البرنامج'], [n > 0, 'يوجد موظفون مشمولون بالملف', n + ' / ' + tot]];
      const pct = Math.round(ck.filter(c => c[0]).length / ck.length * 100);
      const card = (on, attr, a, extra) => `<button class="ecard ${on ? 'on' : ''}" ${attr}><b>${E(a.bank_name || '')}</b><small>${E(a.account_name || '')}</small>${extra || ''}</button>`;
      el.innerHTML = `<div class="page"><div class="enc">
        <div><h4>1. شهر الراتب</h4><div class="tabs">${I.months.slice(0, 12).map(m => `<button class="chipbtn ${m === S.month ? 'on' : ''}" data-mo="${m}">${R.ml(m)} <b>${(I.by[m] || []).length}</b></button>`).join('')}</div>
          <h4>2. الحساب الدافع</h4><div class="ecards">${S.payers.map(a => card(a.id === S.payer, `data-py="${a.id}"`, a, `<code dir="ltr">${E(String(a.iban || a.account_no || '').replace(/(.{4})/g, '$1 ').trim())}</code>`)).join('') || '<p class="bad">أضف حساب صرف أولاً من «الحسابات المصرفية».</p>'}</div>
          <h4>3. مصرف التوطين</h4><div class="ecards">${S.domics.length > 1 ? `<button class="ecard ${all ? 'on' : ''}" data-dm="all"><b><i data-ic="star"></i> كل حسابات التوطين</b><small>ملف لكل مصرف</small><span class="en">${tg.length && all ? n : ''}</span></button>` : ''}
            ${S.domics.map(a => card(S.domic === a.id, `data-dm="${a.id}"`, a, `<em class="${a.receiver_bic ? 'ok' : 'bad'}">${a.receiver_bic ? 'BIC <i data-ic="check"></i>' : 'BIC <i data-ic="x"></i>'}</em><span class="en">${count(a, S.incl).length}</span>`)).join('') || '<p class="bad">أضف حساب توطين (مع رمز BIC) أولاً من «حسابات التوطين».</p>'}</div>
            ${all ? '' : `<label class="chk" style="display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" id="e-un" ${S.incl ? 'checked' : ''}> تضمين الموظفين غير المحدد لهم مصرف توطين</label>`}
          <h4>4. الملف والحفظ</h4><div class="form grid2"><label>تاريخ الملف<input type="date" id="e-date" value="${S.date || new Date().toISOString().slice(0, 10)}"></label>
            <label>مكان الحفظ<select id="e-to"><option value="">نافذة «حفظ باسم»</option>${drv.map(d => `<option value="d:${E(d.path)}">${{ usb: '', internal: '', network: '' }[d.kind] || ''} ${E(d.letter + ' ' + d.label)}${d.total ? ' — ' + (d.free / 1e9).toFixed(1) + ' GB متاح' : ''}</option>`).join('')}${custom ? `<option value="f:${E(custom)}">${E(custom)}</option>` : ''}<option value="__pick">اختيار مجلد…</option></select></label></div></div>
        <aside class="card"><div class="lg-ring ${pct === 100 ? 'ok' : ''}"><b>${pct}%</b><small>جاهزية</small></div><ul class="cks">${ck.map(c => `<li class="${c[0] ? 'ok' : 'bad'}">${c[0] ? '<i data-ic="check"></i>' : '!'} ${c[1]}${c[2] ? `<small>${E(c[2])}</small>` : ''}</li>`).join('')}</ul>
          <div class="figs"><div><small>مجموع الصافي</small><b>${N(sum)}</b></div><div><small>عدد الملفات</small><b>${lists.filter(l => l.length).length}</b></div></div>
          ${I.canAdd ? '<button class="btn primary lg-block" id="e-gen"><i data-ic="lock-keyhole"></i> توليد ملف التشفير</button>' : ''}<button class="btn lg-block" id="e-rev"><i data-ic="file-spreadsheet"></i> جدول تدقيق قبل التشفير (Excel)</button>
          <small class="dim">جدول التدقيق بأعمدة ملف المصرف نفسها، وتُلوَّن الصفوف التي فيها ملاحظة.</small></aside></div>
        <div id="e-diag"></div>
        <h3>أرشيف ملفات التشفير (${I.log.length})</h3><div id="e-arch"></div></div>`;
      el.querySelectorAll('[data-mo]').forEach(b => b.onclick = () => { S.month = b.dataset.mo; draw(); });
      el.querySelectorAll('[data-py]').forEach(b => b.onclick = () => { S.payer = +b.dataset.py; draw(); });
      el.querySelectorAll('[data-dm]').forEach(b => b.onclick = () => { S.domic = b.dataset.dm === 'all' ? 'all' : +b.dataset.dm; draw(); });
      const un = R.$('#e-un', el); if (un) un.onchange = () => { S.incl = un.checked; draw(); };
      R.$('#e-date', el).onchange = e => { S.date = e.target.value; };
      const to = R.$('#e-to', el); to.value = saveTo;
      to.onfocus = async () => { const n = await R.api('drives.list').catch(() => []); const f = n.filter(d => d.ready && d.kind !== 'optical'); if (JSON.stringify(f) !== JSON.stringify(drv)) { drv = f; draw(); R.$('#e-to', el).focus(); } };
      to.onchange = async () => { if (to.value !== '__pick') { saveTo = to.value; return; } const p = await R.api('file.pickDir', { title: 'مجلد حفظ ملفات التشفير' }); if (p) { custom = p; saveTo = 'f:' + p; } draw(); };
      const g = R.$('#e-gen', el); if (g) g.onclick = generate;
      R.$('#e-rev', el).onclick = review;
      archive();
    }
    const args = () => ({ month: S.month, payerId: S.payer, domic: S.domic, inclUn: S.incl, fileDate: R.$('#e-date', el).value });
    async function generate() {
      R.$('#e-diag', el).innerHTML = '';
      const r = await R.try(() => R.api('enc.generate', args())); if (!r) return;
      if (r.issues) { diag(r.issues); return R.toast('توجد ملاحظات يجب معالجتها قبل التوليد', 'bad'); }
      R.toast('تم توليد ملف التشفير وحفظه في الأرشيف' + (r.n > 1 ? ` (${r.n})` : ''), 'ok'); load();
    }
    function diag(issues) {
      R.$('#e-diag', el).innerHTML = `<div class="box warn"><b><i data-ic="triangle-alert"></i> ملاحظات يجب معالجتها (${issues.length})</b><table class="lg-grid" style="margin-top:8px"><thead><tr><th>الرقم</th><th>الاسم</th><th>الآيبان</th><th>الصافي</th><th>المشكلة</th></tr></thead><tbody>
        ${issues.map(i => `<tr><td>${E(i.no)}</td><td>${E(i.name)}</td><td dir="ltr" class="${i.field === 'iban' ? 'bad' : ''}">${E(i.iban || '—')}</td><td class="n ${i.field === 'net_salary' ? 'bad' : ''}">${N(i.net)}</td><td class="bad">${E(i.message)}</td></tr>`).join('')}</tbody></table>
        <p class="note">يُصحَّح الآيبان والاسم من «بيانات الموظف»، والصافي من «إدارة الرواتب».</p></div>`;
      R.$('#e-diag', el).scrollIntoView({ behavior: 'smooth' });
    }
    // يحفظ حسب «مكان الحفظ»: قرص (بمجلد تشفير_الرواتب) أو مجلد أو نافذة حفظ باسم
    const dest = () => saveTo.startsWith('d:') ? { dir: saveTo.slice(2), subdir: 'تشفير_الرواتب' } : saveTo.startsWith('f:') ? { dir: saveTo.slice(2) } : {};
    async function xlsx(name, sheet, rows, opts) { const X = await R.xlsx(); await R.saveFile(name, X.writeWorkbook(sheet, rows, opts), dest()); }
    async function review() {
      if (!S.month) return R.toast('يُرجى اختيار الشهر');
      const r = await R.try(() => R.api('enc.prepare', { ...args(), sync: true })); if (!r) return;
      if (!r.jobs.length) return R.toast('لا يوجد موظفون مشمولون');
      for (const j of r.jobs) {
        const by = new Map(); j.issues.forEach(i => { const k = i.no || i.id; by.set(k, (by.get(k) || []).concat(i.message)); });
        const rows = [[...HEADER, 'ملاحظات (تدقيق)'].map(v => ({ v, s: 1 })), ...j.rows.map(v => { const msg = by.get(String(v[0]).replace(/-\d{8}$/, '')) || [], bad = msg.length > 0;
          return [...v.map((x, ci) => ({ v: x, s: ci === 4 ? (bad ? 5 : 3) : (bad ? 4 : 2) })), { v: msg.join(' — '), s: bad ? 7 : 6 }]; })];
        await xlsx(`جدول تدقيق التشفير قبل الرفع للمصرف_${S.month}.xlsx`, 'جدول تدقيق التشفير', rows, { styles: STY, colWidths: [...WID, { index: 11, width: 40 }], rowHeights: { 1: 30 }, freezeRow: 1, zoom: 110 });
      }
    }
    // ---- الأرشيف ----
    function validateFile(c) {
      const p = [], lines = String(c || '').split(/\r\n|\n/).filter(l => l.trim()); if (!lines.length) return ['الملف فارغ'];
      if (lines[0] !== HEADER.join('|')) p.push('رأس الملف لا يطابق الصيغة المتوقَّعة');
      const refs = new Set(), ibs = new Set(), bad = new Set(), d = new Date(), today = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`, sh = s => /^\d{8}$/.test(s) ? `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}` : s;
      for (let i = 1; i < lines.length; i++) {
        const c2 = lines[i].split('|'), L = i + 1; if (c2.length !== 11) { p.push(`السطر ${L}: عدد حقول غير صحيح`); continue; }
        const rd = (String(c2[0]).match(/-(\d{8})$/) || [])[1];
        if (!/^\d{8}$/.test(c2[1])) p.push(`السطر ${L}: تاريخ القيمة (Value Date) غير صالح`); else if (c2[1] !== today) bad.add(c2[1]);
        if (rd && rd !== c2[1]) p.push(`السطر ${L}: تاريخ المرجع (Reference) لا يطابق تاريخ القيمة`);
        if (c2.some(x => !x.trim())) p.push(`السطر ${L}: يحتوي حقلاً فارغاً`);
        if (String(c2[7] || '').trim().length > 32) p.push(`السطر ${L}: عدد أحرف الاسم ${String(c2[7]).trim().length} (الحد الأقصى 32 حرفاً مع المسافات) — ${c2[7]}`);
        if (isNaN(Number(c2[4])) || Number(c2[4]) <= 0) p.push(`السطر ${L}: مبلغ غير صالح`);
        if (refs.has(c2[0])) p.push(`السطر ${L}: رقم مرجعي مكرَّر بنفس الملف`); refs.add(c2[0]);
        if (ibs.has(c2[8])) p.push(`السطر ${L}: رقم ايبان مكرَّر بنفس الملف`); ibs.add(c2[8]);
      }
      if (bad.size) p.unshift(`تاريخ ملف التشفير (${[...bad].map(sh).join(' ، ')}) لا يطابق تاريخ اليوم (${sh(today)}) — سيرفض المصرف الملف. عدّل تاريخ الملف من «تعديل التاريخ».`);
      return p;
    }
    const fileDate = r => { const ln = String(r.file_content || '').split(/\r\n|\n/).filter(l => l.trim())[1] || '', d = (ln.split('|')[1] || '').trim(); return /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : (r.generated_at || '').slice(0, 10); };
    function archive() {
      const box = R.$('#e-arch', el);
      if (!I.log.length) { box.innerHTML = '<p class="note">لا توجد ملفات تشفير بعد.</p>'; return; }
      box.innerHTML = I.log.map(r => `<div class="card arc" data-id="${r.id}"><div class="bar" style="margin:0"><b>${R.ml(r.payroll_month)}</b>${r.domic_bank_name ? ` <span class="tag"><i data-ic="landmark"></i> ${E(r.domic_bank_name)}</span>` : ''}
        <span class="dim">— ${r.employee_count} موظفاً — ${N(r.total_amount)} — ${R.fmtDate((r.generated_at || '').slice(0, 10))}</span><span class="lg-grow"></span>
        <button class="btn sm" data-a="view">عرض المشفّر</button><button class="btn sm" data-a="dl">تنزيل المشفّر</button><button class="btn sm" data-a="uview">عرض بدون تشفير</button><button class="btn sm" data-a="udl">تنزيل بدون تشفير</button>
        <button class="btn sm" data-a="check">فحص الملف</button>${I.manager ? '<button class="btn sm primary" data-a="burn"><i data-ic="disc"></i> نسخ على CD / USB</button>' : ''}${I.canDelete ? '<button class="btn sm" data-a="del">حذف</button>' : ''}</div>
        <div class="bar" style="margin:8px 0 0"><label class="sel">تاريخ الملف <input type="date" class="cell" data-f="date" value="${fileDate(r)}" style="width:auto"></label><button class="btn sm" data-a="date">تعديل التاريخ</button>
        <input class="search" data-f="notes" placeholder="ملاحظات" value="${E(r.notes || '')}"></div><div data-f="res"></div></div>`).join('');
      box.querySelectorAll('.arc').forEach(c => {
        const r = I.log.find(x => x.id === +c.dataset.id), $ = s => c.querySelector(s);
        c.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
          const a = b.dataset.a;
          if (a === 'view') R.modal('ملف التشفير — ' + R.ml(r.payroll_month), `<textarea readonly dir="ltr" style="width:100%;height:60vh;font:12px monospace">${E(r.file_content || '')}</textarea>`, { wide: true });
          if (a === 'uview') R.modal('بدون تشفير — ' + R.ml(r.payroll_month) + (r.domic_bank_name ? ' — ' + E(r.domic_bank_name) : ''), `<div style="overflow:auto;direction:ltr"><table class="lg-grid"><thead><tr>${HEADER.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${(r.unencoded_rows || []).map(v => `<tr>${v.map(x => `<td>${E(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, { wide: true });
          if (a === 'dl') R.saveFile(`رواتب_مشفَّر${bankPart(r)}_${r.payroll_month}.csv`, r.file_content || '', dest());
          if (a === 'udl') { if (r.unencoded_rows) xlsx(`رواتب_بدون_تشفير${bankPart(r)}_${r.payroll_month}.xlsx`, 'جدول تدقيق التشفير قبل الرفع للمصرف', [HEADER.map(v => ({ v, s: 1 })), ...r.unencoded_rows.map(v => v.map((x, ci) => ({ v: x, s: ci === 4 ? 3 : 2 })))], { styles: STY, colWidths: WID, rowHeights: { 1: 30 }, freezeRow: 1, zoom: 110 }); else R.saveFile(`رواتب_بدون_تشفير${bankPart(r)}_${r.payroll_month}.csv`, '﻿' + (r.unencoded_content || ''), dest()); }
          if (a === 'check') { const p = validateFile(r.file_content); $('[data-f=res]').innerHTML = p.length ? `<div class="box warn">${p.map(x => `<div><i data-ic="triangle-alert"></i> ${E(x)}</div>`).join('')}</div>` : '<div class="box ok"><i data-ic="check"></i> الملف سليم — كل البيانات صحيحة وكاملة</div>'; }
          if (a === 'date') { const v = $('[data-f=date]').value; if (!v) return; if (await R.confirm(`هل تريد تغيير تاريخ ملف التشفير إلى ${R.fmtDate(v)} (المرجع وتاريخ القيمة) دون إعادة توليده؟`) && await R.try(() => R.api('enc.op', { op: 'date', id: r.id, date: v }), 'تم الحفظ')) load(); }
          if (a === 'del') { if (await R.confirm('هل تريد حذف ملف التشفير من الأرشيف؟', 'حذف') && await R.try(() => R.api('enc.op', { op: 'delete', id: r.id }), 'تم الحذف')) load(); }
          if (a === 'burn') { const B = await R.lib('burn.js', 'RwbBurn'); B.open(r, HEADER); }
        });
        $('[data-f=notes]').onchange = e => R.try(() => R.api('enc.op', { op: 'notes', id: r.id, notes: e.target.value }), 'تم حفظ الملاحظة');
      });
    }
    await load();
    return () => R.unlib('RwbBurn');
  },
};
