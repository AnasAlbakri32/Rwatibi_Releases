// الموازنة التخطيطية للرواتب: حسابات 31 بشجرة، المخطط والمضاف والمنزّل، والفعلي من القيود
R.views.budget = {
  async mount(el) {
    const E = R.esc, N = R.num;
    const d = await R.api('budget.get'), A = d.accounts, by = {}, plan = d.plan, add = d.add, out = d.out, open = {};
    A.forEach(a => { by[a.code] = a; });
    const kids = c => A.filter(a => a.parent === String(c) && a.code.startsWith('31')).sort((x, y) => (x.code < y.code ? -1 : x.code > y.code ? 1 : 0));
    const sum = (m, c) => (Number(m[c]) || 0) + kids(c).reduce((s, k) => s + sum(m, k.code), 0);
    const act = c => (d.actual[c] || 0) + kids(c).reduce((s, k) => s + act(k.code), 0);
    const eff = c => sum(plan, c) + sum(add, c) - sum(out, c);
    const roots = A.filter(a => a.code.startsWith('31') && (a.code === '31' || (a.parent && !a.parent.startsWith('31'))));
    const top = (roots.length ? roots : kids('31')).map(a => a.code), rows = [];
    const walk = (c, dep) => { if (!by[c]) return; const k = kids(c); rows.push({ a: by[c], dep, has: k.length > 0 }); k.forEach(x => walk(x.code, dep + 1)); };
    (top.length ? top : ['31']).forEach(c => walk(c, 0));
    const codes = A.filter(a => a.code.startsWith('31')).map(a => a.code);
    let tm;
    const save = (msg) => R.try(() => R.api('budget.save', { plan, add, out }), msg);
    function draw() {
      let P = 0, F = 0; rows.forEach(r => { if (!r.has) { P += eff(r.a.code); F += act(r.a.code); } });
      const block = []; let html = '';
      rows.forEach(r => {
        while (block.length && r.dep <= block[block.length - 1]) block.pop(); if (block.length) return;
        const c = r.a.code, pl = eff(c), ac = act(c), v = pl - ac, pct = pl ? Math.round(v / pl * 1000) / 10 : 0, cls = v < 0 ? 'bad' : v > 0 ? 'ok' : '';
        const inp = (m, k) => r.has ? `<span>${N(sum(m, c))}</span>` : `<input type="number" step="1000" class="cell" data-m="${k}" data-c="${c}" value="${m[c] != null ? m[c] : ''}">`;
        html += `<tr class="lvl${r.dep}"><td style="padding-inline-start:${10 + r.dep * 18}px">${r.has ? `<a href="#" data-t="${c}">${open[c] === false ? '▸' : '▾'}</a> ` : ''}${E(c)}</td><td>${E(r.a.name)}</td>
          <td class="n">${inp(plan, 'p')}</td><td class="n">${inp(add, 'a')}</td><td class="n">${inp(out, 'o')}</td><td class="n"><b>${N(pl)}</b></td><td class="n">${N(ac)}</td>
          <td class="n ${cls}">${N(v)}${v ? `<br><small>${v < 0 ? 'تجاوز' : 'وفر'}</small>` : ''}</td><td class="n ${cls}">${v > 0 ? '+' : ''}${pct}%</td></tr>`;
        if (open[c] === false && r.has) block.push(r.dep);
      });
      el.innerHTML = `<div class="page"><div class="bar"><span>المخطط النهائي: <b>${N(P)}</b></span><span>الفعلي من القيود: <b>${N(F)}</b></span><span>الانحراف: <b class="${P - F < 0 ? 'bad' : 'ok'}">${N(P - F)}</b></span>
        <span class="lg-grow"></span>${R.repBtns()}<button class="btn sm" id="b-ex">فتح الكل</button><button class="btn sm" id="b-co">طي الكل</button><button class="btn" id="b-clr">تصفير</button><button class="btn primary" id="b-save">حفظ</button></div>
        <p class="note" style="margin-top:0">الاعتماد النهائي = المخطط + المضاف − المنزّل. ويُستخرج الفعلي من قيود الاستحقاق على حسابات 31.</p>
        ${rows.length ? `<table class="lg-grid"><thead><tr><th>الحساب</th><th>الاسم</th><th>المخطط</th><th>المضاف</th><th>المنزّل</th><th>النهائي</th><th>الفعلي</th><th>الانحراف</th><th>%</th></tr></thead><tbody>${html}</tbody></table>` : '<p class="note">لا توجد حسابات 31 في دليل الحسابات.</p>'}</div>`;
      el.querySelectorAll('[data-t]').forEach(a => a.onclick = e => { e.preventDefault(); open[a.dataset.t] = open[a.dataset.t] === false; draw(); });
      el.querySelectorAll('input.cell').forEach(i => i.onchange = () => { ({ p: plan, a: add, o: out })[i.dataset.m][i.dataset.c] = Number(i.value) || 0; clearTimeout(tm); tm = setTimeout(() => save(), 300); draw(); });
      R.$('#b-ex', el).onclick = () => { rows.forEach(r => { if (r.has) open[r.a.code] = true; }); draw(); };
      R.$('#b-co', el).onclick = () => { rows.forEach(r => { if (r.has) open[r.a.code] = false; }); draw(); };
      R.$('#b-clr', el).onclick = async () => { if (!await R.confirm('هل تريد تصفير جميع مبالغ الموازنة؟')) return; codes.forEach(c => { plan[c] = 0; add[c] = 0; out[c] = 0; }); await save('تم التصفير'); draw(); };
      R.$('#b-save', el).onclick = () => save('تم الحفظ');
      R.bindRep(el, doc);
    }
    // مستند الموازنة للمعاينة والطباعة والتصدير (كل الحسابات مفتوحة)
    function doc() {
      let P = 0, F = 0, PL = 0, AD = 0, OU = 0; rows.forEach(r => { if (!r.has) { P += eff(r.a.code); F += act(r.a.code); PL += Number(plan[r.a.code]) || 0; AD += Number(add[r.a.code]) || 0; OU += Number(out[r.a.code]) || 0; } });
      const B = r => r.has ? { b: true } : {};
      return { title: 'الموازنة التخطيطية للرواتب', file: 'الموازنة التخطيطية', landscape: true, sign: true,
        kpis: [['المخطط النهائي', P], ['الفعلي من القيود', F], ['الانحراف', P - F]],
        sections: [{ head: ['الحساب', 'الاسم', 'المخطط', 'المضاف', 'المنزّل', 'النهائي', 'الفعلي', 'الانحراف', 'النسبة'],
          rows: rows.map(r => { const c = r.a.code, pl = eff(c), ac = act(c), v = pl - ac; return [Object.assign({ v: c }, B(r)), Object.assign({ v: '\u00a0'.repeat(r.dep * 3) + r.a.name }, B(r)), sum(plan, c), sum(add, c), sum(out, c), Object.assign({ v: pl }, B(r)), ac, v, pl ? (v > 0 ? '+' : '') + (Math.round(v / pl * 1000) / 10) + '%' : '']; }),
          foot: [{ v: 'المجموع', span: 2 }, PL, AD, OU, P, F, P - F, P ? (Math.round((P - F) / P * 1000) / 10) + '%' : ''] }],
        note: 'الاعتماد النهائي = المخطط + المضاف − المنزّل. ويُستخرج الفعلي من قيود الاستحقاق على حسابات 31.' };
    }
    draw();
    return () => clearTimeout(tm);
  },
};
