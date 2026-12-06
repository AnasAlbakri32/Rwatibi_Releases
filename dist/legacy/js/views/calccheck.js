// فحص الحسابات: يحسب كل موظف بمحرك الاحتساب الجديد حتى تقارنه ويا البرنامج القديم (الصافي، المجاميع، قيد الاستحقاق)
R.views.calccheck = {
  async mount(el) {
    el.innerHTML = '<div class="loading">جارٍ الاحتساب…</div>';
    const C = await R.engine(), d = C.data, E = R.esc, N = R.num;
    const ACC = { 3111: 'الرواتب الاسمية', 3112: 'مخصصات الشهادة', 3113: 'مخصصات المنصب', 3114: 'مخصصات عائلية', 3115: 'مخصصات مهنية وفنية',
      3117: 'مخصصات تعويضية', 3119: 'مخصصات أخرى', 3141: 'حصة الوحدة في التقاعد', 2664: 'رواتب وأجور مستحقة', 2666: 'هيئة التقاعد الوطنية',
      2671: 'استقطاعات لحساب الغير', 1672: 'سلف المنتسبين', 1673: 'سلف الزواج', 183: 'النقود لدى المصارف' };
    const accName = a => ACC[a] || ACC[String(a).replace(/^312/, '311').replace(/^3151$/, '3141')] || '';
    const PAGE = 100;
    let month = d.month, page = 0;

    if (d.program === 'daily') {
      const workers = new Map(d.dwWorkers.map(w => [String(w.id), w]));
      const months = [...new Set(d.dwRows.map(r => r.payroll_month))].sort().reverse();
      if (!months.includes(month)) month = months[0] || month;
      const draw = () => {
        const rows = d.dwRows.filter(r => r.payroll_month === month), info = C.dwMonthInfo(month);
        let sum = 0;
        const body = rows.map((r, i) => { const w = workers.get(String(r.worker_id)) || {}, tot = C.dwTotal(r); sum += tot;
          return `<tr><td>${i + 1}</td><td>${E(w.full_name || r.worker_id)}</td><td class="n">${N(r.daily_wage)}</td><td class="n">${C.dwAbsenceCount(r)}</td><td class="n">${C.dwAttendance(r)}</td><td class="n b">${N(tot)}</td></tr>`; }).join('');
        el.innerHTML = `<div class="page"><div class="bar">${monthSelect(months)}<span class="chip">أيام العمل بالشهر: ${info.work}</span></div>
          ${rows.length ? `<table class="lg-grid"><thead><tr><th>ت</th><th>الاسم</th><th>الأجرة اليومية</th><th>الغياب</th><th>الحضور</th><th>الأجر</th></tr></thead><tbody>${body}</tbody>
          <tfoot><tr><td colspan="5">المجموع</td><td class="n b">${N(sum)}</td></tr></tfoot></table>` : '<p class="note">لا توجد بيانات أجراء في هذا الشهر.</p>'}</div>`;
        bindMonth(draw);
      };
      draw();
      return () => R.unlib('RwbCalc');
    }

    const months = [...new Set(d.employees.map(e => e.payroll_month))].filter(Boolean).sort().reverse();
    if (!months.includes(month)) month = months[0] || month;
    const disc = new Map();
    C.auditCheckPayrollDiscrepancies().forEach(x => { const k = x.employeeNo + '|' + x.payrollMonth; (disc.get(k) || disc.set(k, []).get(k)).push(x); });

    function monthSelect(list) { return `<label class="sel">الشهر <select id="cc-m">${list.map(m => `<option value="${m}" ${m === month ? 'selected' : ''}>${R.monthName(m)}</option>`).join('')}</select></label>`; }
    function bindMonth(draw) { const s = R.$('#cc-m', el); if (s) s.onchange = () => { month = s.value; page = 0; draw(); }; }

    function draw() {
      const list = d.employees.filter(e => e.payroll_month === month);
      const calcs = list.map(e => ({ e, c: C.computeEmployeeCalc(e) }));
      const T = calcs.reduce((a, x) => (a.ent += x.c.totalEntitlements, a.ded += x.c.totalDeductions, a.net += x.c.netSalary, a), { ent: 0, ded: 0, net: 0 });
      const pages = Math.max(1, Math.ceil(calcs.length / PAGE)), part = calcs.slice(page * PAGE, page * PAGE + PAGE);
      const acc = C.computeSalaryAccrualEntry(month);
      const g = C.guard;
      el.innerHTML = `<div class="page">
        <div class="bar">${monthSelect(months)}
          <span class="chip ${g.scale === 'tampered' ? 'warn' : ''}">سلم الرواتب: ${g.scale === 'tampered' ? 'جرى تغييره من خارج البرنامج' : 'سليم'}</span>
          <span class="chip ${g.tax === 'tampered' ? 'warn' : ''}">جداول الضريبة: ${g.tax === 'tampered' ? 'جرى تغييرها من خارج البرنامج' : 'سليمة'}</span></div>
        <div class="tiles">
          <div class="tile"><small>عدد الموظفين</small><b>${N(list.length)}</b></div>
          <div class="tile"><small>مجموع الاستحقاقات</small><b>${N(T.ent)}</b></div>
          <div class="tile"><small>مجموع الاستقطاعات</small><b>${N(T.ded)}</b></div>
          <div class="tile"><small>مجموع الصافي</small><b>${N(T.net)}</b></div>
        </div>
        <p class="note">قارن هذه الأرقام مع قائمة رواتب الشهر نفسه في البرنامج القديم. يبيّن عمود «يختلف عن المعادلة» الحقول المحفوظة التي تختلف قيمتها عما تنتجه المعادلة (مثل التعديل اليدوي أو الاستيراد من Excel)، وهذا أمر طبيعي ومطابق للبرنامج القديم.</p>
        <table class="lg-grid"><thead><tr><th>ت</th><th>الرقم الوظيفي</th><th>الاسم</th><th>الراتب الاسمي</th><th>الاستحقاقات</th><th>الاستقطاعات</th><th>الصافي</th><th>يختلف عن المعادلة</th></tr></thead>
        <tbody>${part.map((x, i) => { const dd = disc.get(x.e.employee_no + '|' + month) || [];
          return `<tr><td>${page * PAGE + i + 1}</td><td>${E(x.e.employee_no)}</td><td>${E(x.e.full_name)}</td><td class="n">${N(x.e.base_salary)}</td>
            <td class="n">${N(x.c.totalEntitlements)}</td><td class="n">${N(x.c.totalDeductions)}</td><td class="n b">${N(x.c.netSalary)}</td>
            <td>${dd.length ? `<details><summary>${dd.length} حقل</summary>${dd.map(z => `<div class="dz">${E(z.field)}: محفوظ ${N(z.actual)} — المعادلة ${N(z.expected)}</div>`).join('')}</details>` : '—'}</td></tr>`; }).join('')}</tbody></table>
        ${pages > 1 ? `<div class="pager">${Array.from({ length: pages }, (_, i) => `<button class="btn ${i === page ? 'primary' : ''}" data-p="${i}">${i + 1}</button>`).join('')}</div>` : ''}
        <h3>قيد استحقاق رواتب ${R.monthName(month)}</h3>
        ${acc.hasActivity ? `<table class="lg-grid narrow"><thead><tr><th>الحساب</th><th>الاسم</th><th>مدين</th><th>دائن</th></tr></thead><tbody>
          ${acc.lines.map(l => `<tr><td>${l.account}</td><td>${accName(l.account)}</td><td class="n">${l.side === 'debit' ? N(l.amount) : ''}</td><td class="n">${l.side === 'credit' ? N(l.amount) : ''}</td></tr>`).join('')}</tbody>
          <tfoot><tr><td colspan="2">المجموع</td><td class="n b">${N(acc.totalDebit)}</td><td class="n b">${N(acc.totalCredit)}</td></tr></tfoot></table>` : '<p class="note">لا توجد رواتب في هذا الشهر.</p>'}
      </div>`;
      bindMonth(draw);
      el.querySelectorAll('.pager [data-p]').forEach(b => b.onclick = () => { page = +b.dataset.p; draw(); el.scrollTop = 0; });
    }
    draw();
    return () => R.unlib('RwbCalc');
  },
};
