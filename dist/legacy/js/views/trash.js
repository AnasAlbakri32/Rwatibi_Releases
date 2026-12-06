// سلة محذوفات الرواتب: عرض اللقطة، الاستعادة، الحذف النهائي، وتفريغ السلة
R.views.trash = {
  async mount(el) {
    const E = R.esc, N = R.num;
    const ML = R.ml;
    async function load() {
      const list = await R.api('trash.list');
      el.innerHTML = `<div class="page"><div class="bar"><b>المحذوفات: ${list.length}</b><span class="lg-grow"></span>${list.length ? '<button class="btn bad" id="t-empty">تفريغ السلة</button>' : ''}</div>
        ${!list.length ? '<p class="note">السلة فارغة.</p>' : `<table class="lg-grid"><thead><tr><th>وقت الحذف</th><th>الاسم</th><th>الرقم</th><th>الشهر</th><th>الصافي</th><th>سبب الحذف</th><th>بواسطة</th><th></th></tr></thead><tbody>
        ${list.map(l => `<tr><td>${R.fmtDT(l.timestamp)}</td><td>${E(l.snapshot.full_name)}</td><td>${E(l.snapshot.employee_no)}</td><td>${ML(l.snapshot.payroll_month)}</td><td class="n">${N(l.net)}</td>
          <td>${E(l.snapshot._deletion_reason || '—')}${l.snapshot._deletion_destination ? ` (${E(l.snapshot._deletion_destination)})` : ''}</td><td>${E(l.user)}</td>
          <td><button class="btn sm" data-r="${l.id}"><i data-ic="undo-2"></i> استعادة</button> <button class="btn sm" data-p="${l.id}" title="حذف نهائي"><i data-ic="trash-2"></i></button></td></tr>`).join('')}</tbody></table>`}</div>`;
      const em = R.$('#t-empty', el);
      if (em) em.onclick = async () => { if (await R.confirm('هل تريد تفريغ السلة؟ لا يمكن التراجع بعد ذلك.', 'تفريغ') && await R.try(() => R.api('trash.op', { op: 'empty' }), 'تم تفريغ السلة')) load(); };
      el.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { if (await R.confirm('هل تريد استعادة هذا الراتب؟', 'استعادة') && await R.try(() => R.api('trash.op', { op: 'restore', id: +b.dataset.r }), 'تمت الاستعادة')) load(); });
      el.querySelectorAll('[data-p]').forEach(b => b.onclick = async () => { if (await R.confirm('هل تريد حذفه نهائياً؟ لا يمكن التراجع بعد ذلك.', 'حذف نهائي') && await R.try(() => R.api('trash.op', { op: 'purge', id: +b.dataset.p }), 'تم الحذف')) load(); });
    }
    await load();
  },
};
