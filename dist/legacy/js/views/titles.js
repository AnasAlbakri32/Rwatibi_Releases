// العناوين الوظيفية: الرسمية + المضافة + المستخدمة عند الموظفين
R.views.titles = {
  async mount(el) {
    const E = R.esc, SIZE = 100;
    let data, q = '', page = 0;
    const SRC = { official: ['رسمي', ''], custom: ['مضاف', 'ok'], used: ['غير مسجّل', 'warn'] };

    async function load() { data = await R.api('titles.list'); can = data; draw(); }
    let can = {};
    function draw() {
      let list = data.list;
      if (q) list = list.filter(j => R.hit(j.name + ' ' + (j.grade || ''), q));
      const part = list.slice(page * SIZE, page * SIZE + SIZE);
      const stage = j => j._stageMin == null ? '—' : j._stageMin === j._stageMax ? j._stageMin : `${j._stageMin} – ${j._stageMax}`;
      el.innerHTML = `<div class="page">
        <div class="bar"><input class="search" id="t-q" placeholder="بحث بالعنوان أو الدرجة" value="${E(q)}">
          <span class="note">العدد: ${data.list.length}${list.length !== data.list.length ? ' — الظاهر ' + list.length : ''}</span><span class="lg-grow"></span>
          ${can.canAdd ? '<button class="btn primary" id="t-add">+ عنوان جديد</button>' : ''}</div>
        <table class="lg-grid"><thead><tr><th>العنوان الوظيفي</th><th>الدرجة</th><th>المراحل عند الموظفين</th><th>موظفو الشهر</th><th></th></tr></thead>
        <tbody>${part.map((j, i) => `<tr><td>${E(j.name)} <span class="tag ${SRC[j._src][1]}">${SRC[j._src][0]}</span></td><td>${E(j.grade || '—')}</td><td>${stage(j)}</td><td class="n">${j.count}</td>
          <td class="acts">${can.canEdit ? `<button class="btn sm" data-e="${page * SIZE + i}">تعديل</button>` : ''}${can.canDelete ? `<button class="btn sm danger" data-d="${page * SIZE + i}">حذف</button>` : ''}</td></tr>`).join('')}</tbody></table>
        ${R.pager(list.length, page, SIZE, p => { page = p; draw(); })}</div>`;
      const qi = R.$('#t-q', el); qi.oninput = () => { q = qi.value; page = 0; draw(); const n = R.$('#t-q', el); n.focus(); n.setSelectionRange(q.length, q.length); };
      const add = R.$('#t-add', el); if (add) add.onclick = () => edit(null);
      el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => edit(list[+b.dataset.e]));
      el.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
        const j = list[+b.dataset.d];
        if (!await R.confirm(`هل تريد حذف العنوان «${j.name}»؟`)) return;
        if (await R.try(() => R.api('titles.delete', { name: j.name, src: j._src, id: j.id }), 'تم الحذف')) load();
      });
    }
    function edit(j) {
      const m = R.modal(j ? 'تعديل عنوان وظيفي' : 'عنوان وظيفي جديد', `<div class="form">
        <label>العنوان الوظيفي<input id="tt-n" value="${E(j ? j.name : '')}"></label>
        <label>الدرجة<select id="tt-g"><option value="">—</option>${data.grades.concat(j && j.grade && !data.grades.includes(String(j.grade)) ? [String(j.grade)] : []).map(g => `<option ${j && String(j.grade) === g ? 'selected' : ''}>${E(g)}</option>`).join('')}</select></label>
        ${j && j._src !== 'custom' ? '<p class="note">ينشئ التعديل نسخة معتمدة مكان العنوان الأصلي، وعند تغيير الاسم يتغير لدى جميع الموظفين الحاملين له.</p>' : ''}</div>`,
        { foot: '<button class="btn" data-x>إلغاء</button><button class="btn primary" id="tt-s">حفظ</button>' });
      R.$('#tt-s', m).onclick = async () => {
        const r = await R.try(() => R.api('titles.save', { id: j && j._src === 'custom' ? j.id : null, prefillName: j && j._src !== 'custom' ? j.name : null, name: R.$('#tt-n', m).value, grade: R.$('#tt-g', m).value }), 'تم الحفظ');
        if (r) { m.done(); load(); }
      };
    }
    await load();
  },
};
