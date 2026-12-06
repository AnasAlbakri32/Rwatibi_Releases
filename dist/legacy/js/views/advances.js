// سلف الموظفين: القائمة والمؤشرات والتصفية، التسجيل والتعديل والحذف، تنبيه سقف الاستقطاع، وسجل السداد
R.views.advances = {
  async mount(el) {
    const E = R.esc, N = R.num;
    const TYPES = { staff: 'سلف منتسبين', marriage: 'سلف زواج', debt: 'ديون موظفين' };
    const ST = { active: ['فعّالة', 'warn'], done: ['مسددة', 'ok'], cancelled: ['ملغاة', 'bad'] };
    const ML = R.ml;
    const addM = (k, n) => { let [y, m] = k.split('-').map(Number); m += n; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return `${y}-${String(m).padStart(2, '0')}`; };
    const maxInst = sm => { const m = parseInt(String(sm || '').slice(5, 7), 10); return m ? Math.max(1, 12 - m + 1) : 12; };
    let d, tab = 'all';
    const name = no => (d.emps.find(e => e.no === no) || {}).name || no;

    async function load() { d = await R.api('adv.list'); draw(); }
    function draw() {
      let out = 0, due = 0, act = 0, dn = 0;
      d.list.forEach(a => { if (a.status === 'cancelled') return; out += a.due.remaining; if (a.status === 'active') { act++; due += a.due.deduction; } else dn++; });
      const list = d.list.filter(a => tab === 'all' || a.status === tab);
      el.innerHTML = `<div class="page"><div class="bar"><span class="note" style="margin:0">يُضاف قسط السلفة تلقائياً إلى استقطاعات الموظف كل شهر، ويُصفَّر عند اكتمال السداد أو حذف السلفة.</span><span class="lg-grow"></span>${d.canAdd ? '<button class="btn primary" id="a-add">+ تسجيل سلفة</button>' : ''}</div>
        <div class="kpis"><div class="kpi"><small>المتبقي بذمة الموظفين</small><b>${N(out)}</b></div><div class="kpi"><small>أقساط ${ML(d.month)}</small><b>${N(due)}</b></div><div class="kpi"><small>السلف الفعّالة</small><b>${act}</b></div><div class="kpi"><small>المسددة</small><b>${dn}</b></div></div>
        <div class="tabs">${[['all', 'الكل'], ['active', 'الفعّالة'], ['done', 'المسددة'], ['cancelled', 'الملغاة']].map(([k, v]) => `<button class="chipbtn ${tab === k ? 'on' : ''}" data-t="${k}">${v}</button>`).join('')}</div>
        ${!list.length ? '<p class="note">لا توجد سلف.</p>' : `<div class="cards">${list.map(a => { const pct = Math.min(100, Math.round(a.due.paid / Math.max(1, Number(a.amount) || 1) * 100)), s = ST[a.status];
          return `<div class="card"><div class="bar" style="margin:0"><span><b>${E(name(a.employee_no))}</b><br><small class="dim">${E(a.employee_no)} — ${E(TYPES[a.advance_type] || a.advance_type || '—')}</small></span><span class="lg-grow"></span><span class="tag ${s[1]}">${s[0]}</span></div>
            <div class="prog"><i style="width:${pct}%"></i></div><small class="dim">مسدد ${pct}%</small>
            <div class="figs"><div><small>مبلغ السلفة</small><b>${N(a.amount)}</b></div><div><small>القسط الشهري</small><b>${N(Math.round((Number(a.amount) || 0) / Math.max(1, Number(a.installments) || 1)))}</b></div>
              <div><small>المسدد</small><b>${N(a.due.paid)}</b></div><div><small>المتبقي</small><b>${N(a.due.remaining)}</b></div></div>
            <div class="bar" style="margin:0"><button class="btn sm" data-h="${a.id}">سجل السداد</button><span class="lg-grow"></span>${d.canEdit ? `<button class="btn sm" data-e="${a.id}">تعديل</button>` : ''}${d.canDelete ? `<button class="btn sm" data-d="${a.id}">حذف</button>` : ''}</div></div>`; }).join('')}</div>`}</div>`;
      el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      const add = R.$('#a-add', el); if (add) add.onclick = () => editor(null);
      const get = b => d.list.find(a => a.id === +b);
      el.querySelectorAll('[data-h]').forEach(b => b.onclick = () => history(get(b.dataset.h)));
      el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => editor(get(b.dataset.e)));
      el.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { if (await R.confirm('هل تريد حذف هذه السلفة؟ سيُرفع قسطها من رواتب الأشهر اللاحقة.', 'حذف') && await R.try(() => R.api('adv.delete', { id: +b.dataset.d }), 'تم الحذف')) load(); });
    }
    function history(a) {
      const acc = {}; d.journal.forEach(e => { const p = acc[e.month]; if (!p || String(e.date || '') < String(p.date || '')) acc[e.month] = e; });
      const amount = Number(a.amount) || 0, n = Math.max(1, Number(a.installments) || 1), per = amount / n, rows = [];
      let cum = 0, paid = 0, run = amount;
      for (let i = 0; i < n; i++) { const m = addM(a.start_month, i), t = i === n - 1 ? amount : Math.round(per * (i + 1)), inst = Math.max(0, t - cum); cum = t; const e = acc[m]; if (e) paid += inst; run = Math.max(0, run - inst); rows.push({ i: i + 1, m, inst, e, bal: run }); }
      R.modal('سجل السداد', `<p class="dim">${E(a.employee_no)} — ${E(name(a.employee_no))} · المبلغ: <b>${N(amount)}</b> · الأقساط: <b>${n}</b> · المسدد: <b>${N(paid)}</b> · المتبقي: <b>${N(Math.max(0, amount - paid))}</b> (${rows.filter(r => r.e).length}/${n})</p>
        <table class="lg-grid"><thead><tr><th>#</th><th>شهر الاستحقاق</th><th>القسط</th><th>الحالة</th><th>تاريخ التسديد</th><th>المتبقي بعده</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${r.i}</td><td>${ML(r.m)}</td><td class="n">${N(r.inst)}</td><td><span class="tag ${r.e ? 'ok' : 'warn'}">${r.e ? 'مسدد' : 'متبقٍ'}</span></td><td>${r.e ? R.fmtDate(r.e.date) + (r.e.entry_no ? ` <small class="dim">(${E(r.e.entry_no)})</small>` : '') : '—'}</td><td class="n">${N(r.bal)}</td></tr>`).join('')}</tbody></table>
        <p class="note">يُعدّ القسط مسدداً عند تنظيم قيد استحقاق رواتب ذلك الشهر.</p>`, { wide: true });
    }
    function editor(ex) {
      const isEdit = !!ex, today = new Date().toISOString().slice(0, 10);
      const md = R.modal(isEdit ? 'تعديل سلفة' : 'تسجيل سلفة', `<div class="form">
        <label>الموظف<select id="av-no"><option value="">—</option>${d.emps.map(e => `<option value="${E(e.no)}" ${isEdit && e.no === ex.employee_no ? 'selected' : ''}>${E(e.no)} — ${E(e.name)}</option>`).join('')}</select></label>
        <label>النوع<select id="av-t">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${isEdit && ex.advance_type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>المبلغ<input type="number" min="0" id="av-a" value="${isEdit ? ex.amount || '' : ''}"></label>
        <label>تاريخ المنح<input type="date" id="av-g" value="${isEdit ? ex.grant_date || '' : today}"></label>
        <label>عدد الأقساط<input type="number" min="1" max="12" id="av-n" value="${isEdit ? ex.installments || 1 : 1}"><small class="dim" id="av-h"></small></label>
        <label>شهر بدء الاستقطاع<input type="month" id="av-s" value="${isEdit ? ex.start_month || d.month : d.month}"></label>
        <div class="bad" id="av-w"></div></div>`, { foot: '<button class="btn" data-x>إلغاء</button><button class="btn primary" id="av-ok">حفظ</button>' });
      const $ = s => R.$(s, md);
      const hint = () => { const sm = $('#av-s').value, mx = maxInst(sm); $('#av-n').max = mx; $('#av-h').textContent = `الحد الأقصى ${mx} أقساط لتُسدَّد السلفة قبل نهاية سنة ${sm.slice(0, 4)}`; if (+$('#av-n').value > mx) $('#av-n').value = mx; };
      let tm; const cap = () => { clearTimeout(tm); tm = setTimeout(async () => {
        const no = $('#av-no').value, amount = +$('#av-a').value || 0; if (!no || amount <= 0) { $('#av-w').textContent = ''; return; }
        const w = await R.api('adv.cap', { no, amount, installments: +$('#av-n').value || 1, excludeId: isEdit ? ex.id : null });
        $('#av-w').textContent = w ? `ستتجاوز الاستقطاعات بهذه السلفة السقف القانوني بمبلغ ${N(w.excess)} (المسموح ${N(w.room)}). يمكن الحفظ مع الانتباه لذلك.` : '';
      }, 250); };
      $('#av-g').onchange = () => { const g = $('#av-g').value, s = $('#av-s'); if (g && (!s.value || s.value.slice(0, 4) !== g.slice(0, 4) || s.value < g.slice(0, 7))) s.value = g.slice(0, 7); hint(); cap(); };
      $('#av-s').onchange = () => { hint(); cap(); }; $('#av-no').onchange = cap; $('#av-a').oninput = cap; $('#av-n').oninput = cap;
      hint(); cap();
      $('#av-ok').onclick = async () => {
        const a = { employee_no: $('#av-no').value, advance_type: $('#av-t').value, amount: +$('#av-a').value || 0, installments: +$('#av-n').value || 1, start_month: $('#av-s').value, grant_date: $('#av-g').value };
        if (await R.try(() => R.api('adv.save', { id: isEdit ? ex.id : null, a }), 'تم الحفظ')) { md.done(); load(); }
      };
    }
    await load();
  },
};
