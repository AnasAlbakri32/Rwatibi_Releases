// سجل تغييرات الرواتب للشهر النشط: تعديل السبب، حذف سبب أو سجل، تفريغ الشهر
R.views.changes = {
  async mount(el) {
    const E = R.esc, N = R.num;
    const ML = R.ml;
    async function load() {
      const d = await R.api('chg.list');
      const last = c => { const l = c.reasons || []; return l.length ? l[l.length - 1].changed_at || '' : (c.changed_at || ''); };
      const list = d.list.slice().sort((a, b) => last(b).localeCompare(last(a)));
      const reasons = c => c.reasons && c.reasons.length ? c.reasons : (c.reason ? [{ reason: c.reason, notes: c.notes }] : []);
      el.innerHTML = `<div class="page"><div class="bar"><b>كل السجلات: ${d.total}</b><span class="chip">${ML(d.month)}: ${list.length}</span><span class="lg-grow"></span>
        ${d.canDelete && list.length ? '<button class="btn bad" id="c-clr">تفريغ الشهر المحدد</button>' : ''}</div>
        ${!list.length ? '<p class="note">لا توجد تغييرات رواتب في هذا الشهر.</p>' : `<table class="lg-grid"><thead><tr><th>الموظف</th><th>الراتب القديم</th><th>الراتب الجديد</th><th>الفرق</th><th>السبب</th><th></th></tr></thead><tbody>
        ${list.map(c => { const rs = reasons(c); return `<tr><td>${E(c.employee_name)}${rs.length > 1 ? ` <small class="dim">(${rs.length} تغييرات)</small>` : ''}</td>
          <td class="n">${N(c.old_salary)}</td><td class="n">${N(c.new_salary)}</td><td class="n ${c.difference >= 0 ? 'ok' : 'bad'}"><b>${c.difference >= 0 ? '+' : ''}${N(c.difference)}</b></td>
          <td>${rs.map((r, i) => `<div class="rsn"><span><b>${i + 1}.</b> ${E(r.reason)}${r.notes ? ` — <span class="dim">${E(r.notes)}</span>` : ''}
            ${r.old_salary != null && r.new_salary != null ? `<br><small>قبل: <b>${N(r.old_salary)}</b> ← بعد: <b>${N(r.new_salary)}</b> <b class="${r.new_salary - r.old_salary >= 0 ? 'ok' : 'bad'}">(${r.new_salary - r.old_salary >= 0 ? '+' : ''}${N(r.new_salary - r.old_salary)})</b></small>` : ''}
            ${r.changed_at ? `<br><small class="dim">${R.fmtDT(r.changed_at)}${r.changed_by ? ' — ' + E(r.changed_by) : ''}</small>` : ''}</span>
            <span>${d.canEdit ? `<button class="btn sm" data-e="${c.id}:${i}" title="تعديل السبب"><i data-ic="pencil"></i></button>` : ''}${rs.length > 1 && d.canDelete ? ` <button class="btn sm" data-dr="${c.id}:${i}" title="حذف هذا التغيير"><i data-ic="trash-2"></i></button>` : ''}</span></div>`).join('')}</td>
          <td>${d.canDelete ? `<button class="btn sm" data-d="${c.id}" title="حذف السجل"><i data-ic="trash-2"></i></button>` : ''}</td></tr>`; }).join('')}</tbody></table>`}</div>`;
      const clr = R.$('#c-clr', el);
      if (clr) clr.onclick = async () => {
        if (!await R.confirm(`ستُحذف جميع سجلات تغييرات الرواتب لشهر ${ML(d.month)} (${list.length} سجلاً) نهائياً. هل تريد المتابعة؟`)) return;
        const r = await R.try(() => R.api('chg.op', { op: 'clear' })); if (r) { R.toast(`حُذف ${r.n} سجلاً`, 'ok'); load(); }
      };
      const find = s => { const [id, i] = s.split(':').map(Number); return [list.find(c => c.id === id), id, i]; };
      el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => {
        const [c, id, i] = find(b.dataset.e), r = reasons(c)[i];
        const md = R.modal('تعديل سبب التغيير', `<div class="form"><label>السبب<input id="r-r" value="${E(r.reason || '')}"></label><label>ملاحظات<textarea id="r-n" rows="3">${E(r.notes || '')}</textarea></label></div>`,
          { foot: '<button class="btn" data-x>إلغاء</button><button class="btn primary" id="r-ok">حفظ</button>' });
        R.$('#r-ok', md).onclick = async () => {
          const reason = R.$('#r-r', md).value.trim(); if (!reason) return;
          md.done(); if (await R.try(() => R.api('chg.op', { op: 'edit', id, idx: i, reason, notes: R.$('#r-n', md).value }), 'تم الحفظ')) load();
        };
      });
      el.querySelectorAll('[data-dr]').forEach(b => b.onclick = async () => {
        const [c, id, i] = find(b.dataset.dr);
        if (!await R.confirm(`هل تريد حذف هذا التغيير: «${reasons(c)[i].reason || ''}»؟`, 'حذف')) return;
        if (await R.try(() => R.api('chg.op', { op: 'delreason', id, idx: i }))) load();
      });
      el.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { if (await R.confirm('هل تريد حذف هذا السجل؟', 'حذف') && await R.try(() => R.api('chg.op', { op: 'delete', id: +b.dataset.d }))) load(); });
    }
    await load();
  },
};
