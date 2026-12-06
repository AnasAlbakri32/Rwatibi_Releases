// سلم الرواتب: عرض وتعديل بصلاحية المدير ورمزه السري، مع ختم الحماية وسجل التعديلات
R.views.scale = {
  async mount(el) {
    const E = R.esc, N = R.num, ACT = { save: 'تعديل', reset: 'استعادة السلم الرسمي', restore: 'استرجاع النسخة المعتمدة', accept_external: 'اعتماد تعديل خارجي', initial: 'ختم أول', promo_years: 'سنوات الترفيع' };
    // العلاوة السنوية = الفرق بين المرحلة والتي تليها؛ وتغييرها يعيد احتساب مراحل الدرجة من راتب المرحلة الأولى
    const incOf = r => { const d = []; for (let i = 1; i < r.length; i++) d.push(+r[i] - +r[i - 1]); if (!d.length) return null; const mn = Math.min(...d), mx = Math.max(...d); return mn === mx ? mn : [mn, mx]; };
    const incTxt = r => { const v = incOf(r); return v == null ? '—' : Array.isArray(v) ? `متفاوتة ${N(v[0])}–${N(v[1])}` : N(v); };
    const yrs = g => /^\d+$/.test(g) && +g > 1 ? ((d.promoYears || {})[g] || d.promoDefault || 4) : null;
    let d;
    const ask = () => R.password('السلم أساس احتساب كل الرواتب، ولاعتماد التغيير أدخل كلمة المرور. يُسجَّل التعديل باسمك.');
    async function op(o, scale, years) { const pw = await ask(); if (pw == null) return false; return !!(await R.try(() => R.api('scale.op', { op: o, password: pw, scale, years }), 'تم الحفظ')); }
    async function load() { d = await R.api('scale.info'); draw(); }
    function draw() {
      const sc = d.scale, gs = d.grades, max = Math.max(0, ...gs.map(g => sc[g].length)), all = gs.flatMap(g => sc[g]).filter(v => +v > 0);
      const seal = d.seal;
      el.innerHTML = `<div class="page">
        <div class="bar">${d.canEdit ? '<button class="btn primary" id="s-add">+ درجة جديدة</button><button class="btn" id="s-ref">تحديث الرواتب الاسمية للشهر النشط</button><button class="btn" id="s-reset">استعادة السلم الرسمي</button>' : ''}
          <span class="lg-grow"></span>${R.repBtns()}<button class="btn" id="s-log">سجل التعديلات</button></div>
        ${d.status === 'tampered' ? `<div class="alert bad"><b>جرى تغيير على السلم من خارج البرنامج.</b> ${d.recovered ? 'يجري الاحتساب على آخر نسخة معتمدة لحين اتخاذ القرار.' : 'لا توجد نسخة معتمدة سليمة.'}
          ${d.canEdit ? '<button class="btn sm" id="s-rest">استرجاع المعتمدة</button><button class="btn sm" id="s-acc">اعتماد التعديل</button>' : ''}</div>`
          : `<div class="alert ok">السلم محمي بختم${seal ? ` — آخر اعتماد: ${E(seal.by)} بتاريخ ${R.fmtDT(seal.at)}` : ''}${d.custom ? ' — <b>معدّل عن الرسمي</b>' : ' — السلم الرسمي'}</div>`}
        <div class="tiles"><div class="tile"><small>عدد الدرجات</small><b>${gs.length}</b></div><div class="tile"><small>أقصى عدد مراحل</small><b>${max}</b></div>
          <div class="tile"><small>أقل راتب</small><b>${N(all.length ? Math.min(...all) : 0)}</b></div><div class="tile"><small>أعلى راتب</small><b>${N(all.length ? Math.max(...all) : 0)}</b></div></div>
        ${d.canEdit ? '<p class="note">اضغط على أي راتب لتعديل الدرجة كاملة. وتغيير «العلاوة السنوية» يعيد احتساب مراحل الدرجة تلقائياً: راتب المرحلة = راتب المرحلة الأولى + العلاوة × (رقم المرحلة − 1). و«سنوات الترفيع» هي مدة البقاء في الدرجة اللازمة للترفيع إلى الدرجة الأعلى.</p>' : ''}
        <div class="scroll x"><table class="lg-grid scale"><thead><tr><th>الدرجة \\ المرحلة</th>${Array.from({ length: max }, (_, i) => `<th>${i + 1}</th>`).join('')}<th class="sc-x">العلاوة السنوية</th><th class="sc-x">سنوات الترفيع</th>${d.canEdit ? '<th></th>' : ''}</tr></thead><tbody>
        ${gs.map(g => `<tr><th>${E(g)}</th>${Array.from({ length: max }, (_, i) => sc[g][i] == null ? '<td class="dim">—</td>' : `<td class="n ${d.canEdit ? 'ed' : ''}" data-g="${E(g)}" data-i="${i}">${N(sc[g][i])}</td>`).join('')}
          <td class="n sc-x ${d.canEdit ? 'ed' : ''}" data-inc="${E(g)}" title="${d.canEdit ? 'انقر لتغيير العلاوة السنوية وإعادة احتساب مراحل الدرجة' : ''}"><b>${incTxt(sc[g])}</b></td>
          <td class="n sc-x ${d.canEdit && yrs(g) ? 'ed' : ''}" data-yr="${E(g)}">${yrs(g) ? yrs(g) + ' سنوات' : '<span class="dim">أعلى درجة</span>'}</td>
          ${d.canEdit ? `<td class="acts"><button class="btn sm" data-st="${E(g)}">+ مرحلة</button><button class="btn sm danger" data-dl="${E(g)}">حذف</button></td>` : ''}</tr>`).join('')}</tbody></table></div></div>`;
      const clone = () => JSON.parse(JSON.stringify(d.scale));
      R.bindRep(el, () => { const sc = d.scale, gs = d.grades, mx = Math.max(0, ...gs.map(g => sc[g].length)); return { title: 'سلم الرواتب', sub: d.custom ? 'معدّل عن السلم الرسمي' : 'السلم الرسمي', file: 'سلم الرواتب', landscape: true,
        kpis: [['عدد الدرجات', gs.length], ['أقصى عدد مراحل', mx]],
        sections: [{ head: ['الدرجة \\ المرحلة', ...Array.from({ length: mx }, (_, i) => i + 1), 'العلاوة السنوية', 'سنوات الترفيع'], rows: gs.map(g => [{ v: g, b: true }, ...Array.from({ length: mx }, (_, i) => sc[g][i] == null ? '—' : +sc[g][i]), { v: incTxt(sc[g]), b: true }, yrs(g) || '—']) }],
        note: d.seal ? `السلم محمي بختم — آخر اعتماد: ${d.seal.by} بتاريخ ${R.fmtDT(d.seal.at)}` : '' }; });
      R.$('#s-log', el).onclick = () => R.modal('سجل تعديلات السلم', d.log.length ? d.log.map(l => `<div class="logi"><b>${ACT[l.action] || E(l.action)}</b> — ${E(l.by)} <span class="dim">${R.fmtDT(l.at)}</span>
        ${l.diffs.length ? `<ul>${l.diffs.map(x => `<li>${E(x)}</li>`).join('')}${l.more ? `<li>… +${l.more}</li>` : ''}</ul>` : ''}</div>`).join('') : '<p class="note">لا توجد تعديلات بعد.</p>', { wide: true });
      if (!d.canEdit) return;
      el.querySelectorAll('td.ed[data-g]').forEach(c => c.onclick = () => grade(c.dataset.g, +c.dataset.i));
      el.querySelectorAll('td.ed[data-inc]').forEach(c => c.onclick = async () => {
        const g = c.dataset.inc, r = d.scale[g], cur = incOf(r);
        if (!r || r.length < 2) return R.toast('الدرجة فيها مرحلة واحدة فقط، أضف مرحلة أولاً');
        const v = await R.prompt(`العلاوة السنوية للدرجة ${g}\nتُعاد مراحل الدرجة من راتب المرحلة الأولى (${N(r[0])}) بإضافة العلاوة لكل مرحلة`, Array.isArray(cur) || cur == null ? '' : String(cur));
        if (v === null) return; const inc = Math.round(+String(v).replace(/[^\d.\-]/g, ''));
        if (!(inc > 0)) return R.toast('يجب أن تكون العلاوة رقماً أكبر من صفر');
        const s = clone(); s[g] = r.map((_, i) => +r[0] + inc * i);
        if (!await R.confirm(`ستصبح مراحل الدرجة ${g}: ${s[g].map(N).join('، ')}\nهل تريد الحفظ؟`)) return;
        if (await op('save', s)) load();
      });
      el.querySelectorAll('td.ed[data-yr]').forEach(c => c.onclick = async () => {
        const g = c.dataset.yr, v = await R.prompt(`عدد سنوات البقاء في الدرجة ${g} اللازمة للترفيع`, String(yrs(g)));
        if (v === null) return; const n = Math.round(+String(v).replace(/[^\d]/g, ''));
        if (!(n > 0 && n <= 20)) return R.toast('اكتب عدد سنوات بين 1 و20');
        const y = Object.assign({}, d.promoYears || {}); y[g] = n;
        if (await op('promoYears', null, y)) load();
      });
      R.$('#s-add', el).onclick = () => grade(null);
      el.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => { const s = clone(), r = s[b.dataset.st], step = r.length > 1 ? r[r.length - 1] - r[r.length - 2] : 0; r.push(r[r.length - 1] + step); if (await op('save', s)) load(); });
      el.querySelectorAll('[data-dl]').forEach(b => b.onclick = async () => { if (!await R.confirm(`هل تريد حذف الدرجة ${b.dataset.dl} من السلم؟`)) return; const s = clone(); delete s[b.dataset.dl]; if (await op('save', s)) load(); });
      R.$('#s-reset', el).onclick = async () => { if (!await R.confirm('هل تريد استعادة السلم الرسمي؟ ستُلغى جميع التعديلات عليه.')) return; if (await op('reset')) load(); };
      R.$('#s-ref', el).onclick = refresh;
      const rs = R.$('#s-rest', el); if (rs) rs.onclick = async () => { if (await op('restore')) load(); };
      const ac = R.$('#s-acc', el); if (ac) ac.onclick = async () => { if (!await R.confirm('هل تريد اعتماد التعديل الذي جرى من خارج البرنامج؟')) return; if (await op('accept')) load(); };
    }
    function grade(g, focus) {
      let rows = g == null ? [0] : d.scale[g].slice();
      const m = R.modal(g == null ? 'درجة جديدة' : 'تعديل الدرجة ' + E(g), `<div class="form"><label>الدرجة<input id="g-n" value="${E(g || '')}" ${g == null ? '' : 'disabled'}></label>
        <div class="bar"><b class="lg-grow">الرواتب الاسمية لكل مرحلة</b><button class="btn sm" id="g-fill">تعبئة تلقائية</button><button class="btn sm" id="g-add">+ مرحلة</button></div><div id="g-rows" class="stages"></div></div>`,
        { foot: '<button class="btn" data-x>إلغاء</button><button class="btn primary" id="g-s">حفظ</button>' });
      const list = R.$('#g-rows', m), sync = () => list.querySelectorAll('input').forEach((i, k) => { rows[k] = +i.value || 0; });
      const paint = () => {
        list.innerHTML = rows.map((v, i) => `<div class="stage"><span>${i + 1}</span><input type="number" min="0" step="1000" value="${v}"><button class="btn sm danger" data-r="${i}"><i data-ic="x"></i></button></div>`).join('');
        list.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { sync(); rows.splice(+b.dataset.r, 1); paint(); });
        if (focus != null) { const i = list.querySelectorAll('input')[focus]; if (i) { i.focus(); i.select(); } focus = null; }
      };
      paint();
      R.$('#g-add', m).onclick = () => { sync(); const n = rows.length; rows.push(n > 1 ? rows[n - 1] + (rows[n - 1] - rows[n - 2]) : (rows[n - 1] || 0)); paint(); };
      R.$('#g-fill', m).onclick = async () => {
        sync(); const a = await R.prompt('راتب المرحلة الأولى', rows[0] || ''); if (a === null || !+a) return;
        const s = await R.prompt('مقدار الزيادة بين كل مرحلة والتي تليها', rows.length > 1 ? rows[1] - rows[0] : ''); if (s === null || isNaN(+s)) return;
        rows = rows.map((_, i) => +a + +s * i); paint();
      };
      R.$('#g-s', m).onclick = async () => {
        sync(); const name = R.$('#g-n', m).value.trim();
        if (!name) return R.toast('يُرجى كتابة الدرجة');
        if (!rows.length || rows.some(v => !(v > 0))) return R.toast('يجب أن تكون قيم جميع المراحل أرقاماً أكبر من صفر');
        const s = JSON.parse(JSON.stringify(d.scale)); if (g == null && s[name]) return R.toast('هذه الدرجة موجودة مسبقاً');
        s[name] = rows;
        if (await op('save', s)) { m.done(); load(); }
      };
    }
    async function refresh() {
      const p = await R.api('scale.refreshPreview'), tot = p.rows.reduce((a, r) => a + r.nominal - r.cur, 0);
      const m = R.modal('تحديث الرواتب الاسمية', `<p class="note">يُعدَّل الراتب الاسمي في رواتب شهر ${R.monthName(p.month)} وفق السلم الحالي للموظفين الذين يختلف راتبهم عنه، وتُعاد احتساب مخصصاتهم.</p>
        ${p.rows.length ? `<p><b>${p.rows.length} موظفاً، مجموع الفرق ${tot >= 0 ? '+' : ''}${N(tot)}</b></p><div class="scroll"><table class="lg-grid"><thead><tr><th>الاسم</th><th>الحالي</th><th>حسب السلم</th></tr></thead><tbody>
        ${p.rows.map(r => `<tr><td>${E(r.name)}</td><td class="n">${N(r.cur)}</td><td class="n b">${N(r.nominal)}</td></tr>`).join('')}</tbody></table></div>` : '<p>كل الرواتب مطابقة للسلم.</p>'}`,
        { foot: `<button class="btn" data-x>إغلاق</button>${p.rows.length ? '<button class="btn primary" id="r-go">تحديث</button>' : ''}` });
      const go = R.$('#r-go', m);
      if (go) go.onclick = async () => { if (!await R.confirm(`هل تريد تحديث رواتب ${p.rows.length} موظفاً؟`)) return; const r = await R.try(() => R.api('scale.refreshApply')); if (r) { m.done(); R.toast(`تم تحديث ${r.n} موظفاً`, 'ok'); } };
    }
    await load();
  },
};
