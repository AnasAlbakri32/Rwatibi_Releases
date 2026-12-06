// جداول ضريبة الدخل: عرض ومراجعة، والتعديل بصلاحية المدير ورمزه السري، والاستعادة الجداول الرسمية بأي وقت
R.views.tax = {
  async mount(el) {
    const E = R.esc, N = R.num, ACT = { edit: 'تعديل', reset: 'استعادة الرسمية', restore: 'استرجاع المعتمدة', accept_external: 'اعتماد تعديل خارجي', initial: 'ختم أول' };
    let d, tab = 'table1', q = '', edit = false, pw = null;
    async function load() { d = await R.api('tax.info'); if (!d.tables[tab]) tab = 'table1'; draw(); }
    const cols = k => k === 'table1' ? ['single', 0, 1, 2, 3, 4, 5, 6, 7, 8] : [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const colName = c => c === 'single' ? 'أعزب' : 'أولاد ' + c;
    const label = k => (d.principles.find(p => p.key === k) || {}).label || k;
    function draw() {
      const tb = d.tables[tab], off = d.official[tab], cs = cols(tab), seal = d.seal;
      let rows = tb.brackets.map((r, i) => i);
      const qn = +String(q).replace(/[^\d]/g, ''); if (qn) rows = [Math.min(Math.max(0, Math.floor((qn - tb.min) / tb.step)), tb.brackets.length - 1)];
      el.innerHTML = `<div class="page">
        <div class="bar">${['table1', 'table2', 'table3', 'table4'].filter(k => d.tables[k]).map(k => `<button class="btn ${k === tab ? 'primary' : ''}" data-t="${k}">الجدول ${k.slice(5)}</button>`).join('')}
          <span class="lg-grow"></span>${R.repBtns()}${d.canEdit ? `<button class="btn ${edit ? 'primary' : ''}" id="x-ed">${edit ? 'وضع التعديل مفعّل' : 'تعديل'}</button>${d.isCustom ? '<button class="btn" id="x-reset">استعادة الجداول الرسمية</button>' : ''}` : ''}<button class="btn" id="x-log">سجل التعديلات</button></div>
        ${d.status === 'tampered' ? `<div class="alert bad"><b>جرى تغيير على الجداول من خارج البرنامج.</b> ${d.recovered ? 'يجري الاحتساب على آخر نسخة معتمدة.' : 'لا توجد نسخة معتمدة سليمة.'}
          ${d.canEdit ? '<button class="btn sm" id="x-rest">استرجاع المعتمدة</button><button class="btn sm" id="x-acc">اعتماد التعديل</button>' : ''}</div>`
          : `<div class="alert ${d.isCustom ? 'warn' : 'ok'}">${d.isCustom ? 'الجداول <b>معدّلة</b> عن الرسمية' : 'الجداول الرسمية'} ومحمية بختم${seal ? ` — آخر اعتماد: ${E(seal.by)} بتاريخ ${R.fmtDT(seal.at)}` : ''}</div>`}
        <p class="note"><b>الجدول ${tab.slice(5)}:</b> ${E(label(tab))}${tab === 'table1' ? ' — عمود «أعزب» للأعزب والباكر والمطلق (الحالة 5)' : ''}</p>
        <div class="bar"><input class="search" id="x-q" inputmode="numeric" placeholder="اكتب الراتب للعثور على شريحته" value="${E(q)}">
          <span class="note">الصفوف: ${tb.brackets.length} · من ${N(tb.min)} بزيادة ${N(tb.step)} · الراتب الأعلى من آخر صف يُحسب بآخر صف</span></div>
        <div class="scroll x tall"><table class="lg-grid tax"><thead><tr><th>الراتب</th>${cs.map(c => `<th>${colName(c)}</th>`).join('')}</tr></thead><tbody>
        ${rows.map(i => { const lo = tb.min + i * tb.step; return `<tr><th>${N(lo)} – ${N(lo + tb.step - 1)}</th>${tb.brackets[i].map((v, c) => { const o = off && off.brackets[i] ? off.brackets[i][c] : v;
          return `<td class="n ${edit ? 'ed' : ''} ${v !== o ? 'chg' : ''}" data-r="${i}" data-c="${c}" ${v !== o ? `title="الرسمي: ${N(o)}"` : ''}>${N(v)}</td>`; }).join('')}</tr>`; }).join('')}</tbody></table></div></div>`;
      el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      const qi = R.$('#x-q', el); qi.oninput = () => { q = qi.value; draw(); const n = R.$('#x-q', el); n.focus(); n.setSelectionRange(q.length, q.length); };
      R.bindRep(el, () => { const tb = d.tables[tab], cs = cols(tab); return { title: 'جدول ضريبة الدخل — الجدول ' + tab.slice(5), sub: label(tab) + (d.isCustom ? ' (معدّل عن الرسمي)' : ''), file: 'جدول الضريبة ' + tab.slice(5), landscape: true,
        sections: [{ head: ['الراتب من', 'الراتب إلى', ...cs.map(colName)], rows: tb.brackets.map((r, i) => { const lo = tb.min + i * tb.step; return [lo, lo + tb.step - 1, ...r.map(Number)]; }) }],
        note: `الصفوف: ${tb.brackets.length} — من ${N(tb.min)} بزيادة ${N(tb.step)} — الراتب الأعلى من آخر صف يُحسب بآخر صف` + (tab === 'table1' ? '\nعمود «أعزب» للأعزب والباكر والمطلق (الحالة 5)' : '') }; });
      R.$('#x-log', el).onclick = () => R.modal('سجل تعديلات جداول الضريبة', d.log.length ? d.log.map(l => `<div class="logi"><b>${ACT[l.action] || E(l.action)}</b> — ${E(l.by)} <span class="dim">${R.fmtDT(l.at)}</span>
        ${(l.diffs || []).map(x => `<div>${E(x)}</div>`).join('')}</div>`).join('') : '<p class="note">لا توجد تعديلات بعد.</p>', { wide: true });
      if (!d.canEdit) return;
      const ask = async () => pw != null ? pw : (pw = await R.password('جداول الضريبة أساس احتساب الضريبة، ولاعتماد التغيير أدخل كلمة المرور. يُسجَّل التعديل باسمك.'));
      const run = async (args, msg) => { const p = await ask(); if (p == null) return; const r = await R.try(() => R.api('tax.op', { ...args, password: p }), msg); if (!r) pw = null; else load(); };
      R.$('#x-ed', el).onclick = async () => { if (!edit && await ask() == null) return; edit = !edit; draw(); };
      el.querySelectorAll('td.ed').forEach(td => td.onclick = async () => {
        const r = +td.dataset.r, c = +td.dataset.c, tb = d.tables[tab], cur = tb.brackets[r][c];
        const v = await R.prompt(`${label(tab)}\n${N(tb.min + r * tb.step)} – ${N(tb.min + r * tb.step + tb.step - 1)} / ${colName(cols(tab)[c])}`, String(cur));
        if (v === null) return; const n = Math.round(+String(v).replace(/[^\d.\-]/g, ''));
        if (!isFinite(n) || n < 0 || String(v).trim() === '') return R.toast('الرقم غير صحيح');
        if (n !== cur) run({ op: 'edit', table: tab, row: r, col: c, value: n }, 'تم الحفظ');
      });
      const rb = R.$('#x-reset', el); if (rb) rb.onclick = async () => { if (await R.confirm('هل تريد استعادة الجداول الرسمية؟')) run({ op: 'reset' }, 'تمت استعادة الجداول الرسمية'); };
      const rs = R.$('#x-rest', el); if (rs) rs.onclick = () => run({ op: 'restore' }, 'تم الحفظ');
      const ac = R.$('#x-acc', el); if (ac) ac.onclick = async () => { if (await R.confirm('هل تريد اعتماد التعديل الذي جرى من خارج البرنامج؟')) run({ op: 'accept' }, 'تم الحفظ'); };
    }
    await load();
    return () => { pw = null; };
  },
};
