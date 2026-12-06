// النواة: الاتصال بالعملية الرئيسية، تحميل الشاشات عند الطلب وتفريغها بعد الخروج منها، وأدوات صغيرة
(function () {
  const R = window.R = { views: {}, user: null, program: 'perm', license: null };

  R.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  R.$ = (s, r) => (r || document).querySelector(s);
  R.num = v => Number(v || 0).toLocaleString('en-US');
  const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
  R.ml = ym => { const [y, m] = String(ym || '').split('-'); return m ? `${+m} - ${MONTHS[+m - 1]} ${y}` : ''; };
  R.monthName = ym => { const [y, m] = String(ym || '').split('-'); return m ? MONTHS[+m - 1] + ' ' + y : '—'; };

  R.toast = (msg, kind) => {
    msg = String(msg == null ? '' : msg).trim() || (kind === 'bad' ? 'تعذّر تنفيذ العملية' : 'تمت العملية');
    if (window.__toast) return window.__toast(msg, kind);
    const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg;
    R.$('#toasts').appendChild(t); setTimeout(() => t.remove(), 3500);
  };

  // كل طلب يمر من هنا؛ حالات القفل تحوّل لشاشتها مباشرة
  R.api = async (m, a) => {
    const r = await window.rwb.call(m, a);
    if (r && '__err' in r) {
      if (r.__err === 'clock_tampered') R.screen('gate', { mode: 'clock' });
      else if (r.__err === 'license_required') R.screen('gate', { mode: 'license' });
      else if (r.__err === 'unauthorized') R.screen('gate', { mode: 'login' });
      else if (r.__err === 'no_db') R.screen('gate', { mode: 'db' });
      const e = new Error(r.msg || 'تعذّر تنفيذ العملية'); e.code = r.__err; if (r.__err === 'fail') console.error(m, r.msg); throw e;
    }
    return r.ok;
  };

  // تحميل ملف شاشة مرة وحدة، وعند الخروج منها ينشال الملف وكل شي يخصها حتى تنفرغ من الذاكرة
  const loading = {};
  R.load = name => {
    if (R.views[name]) return Promise.resolve(R.views[name]);
    if (loading[name]) return loading[name];
    return (loading[name] = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = 'legacy/js/views/' + name + '.js'; s.dataset.view = name;
      s.onload = () => { delete loading[name]; R.views[name] ? ok(R.views[name]) : no(new Error(name)); };
      s.onerror = () => { delete loading[name]; s.remove(); no(new Error('تعذّر فتح الشاشة: ' + name)); };
      document.head.appendChild(s);
    }));
  };
  R.unload = name => {
    delete R.views[name];
    const s = document.querySelector('script[data-view="' + name + '"]'); if (s) s.remove();
  };

  // مكان يعرض شاشة وحدة بالمرة: يسد القديمة ويفتح الجديدة
  R.slot = el => {
    let cur = null, cleanup = null;
    const fn = async (name, ctx) => {
      if (cleanup) { try { cleanup(); } catch (_) {} cleanup = null; }
      if (cur && cur !== name) R.unload(cur);
      el.innerHTML = ''; cur = name;
      const v = await R.load(name);
      if (cur !== name) return;
      cleanup = (await v.mount(el, ctx || {})) || null;
    };
    fn.close = () => { if (cleanup) { try { cleanup(); } catch (_) {} } cleanup = null; if (cur) R.unload(cur); cur = null; el.innerHTML = ''; };
    return fn;
  };

  // مكتبات تنحمّل عند الحاجة فقط (مثل محرك الاحتساب) وتنشال بعد ما تخلص الشاشة منها
  R.lib = (file, global) => window[global] ? Promise.resolve(window[global]) : new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'legacy/js/' + file; s.dataset.lib = global;
    s.onload = () => ok(window[global]); s.onerror = () => { s.remove(); no(new Error(file)); };
    document.head.appendChild(s);
  });
  R.unlib = global => { delete window[global]; const s = document.querySelector('script[data-lib="' + global + '"]'); if (s) s.remove(); };

  // يجهّز محرك الاحتساب ببيانات البرنامج الحالي (نفس طريقة تحميل البرنامج القديم)
  R.engine = async () => {
    const C = (await R.lib('calc.js', 'RwbCalc'))(), d = await R.api('calc.data');
    C.set({ program: d.program, contractTypes: d.contractTypes });
    const sc = C.resolveScale(...d.scaleIn), tc = d.taxIn[1] && d.taxIn[1].table1 ? d.taxIn[1] : null;
    const tx = C.resolveTax(d.taxIn[0], tc, d.taxIn[2], d.taxIn[3]);
    C.set({ month: d.month, employees: d.employees, jobData: d.jobData, social: d.social, jobTitles: d.jobTitles, officialTitles: d.officialTitles,
      scale: sc.scale, tax: tx.tables, advances: d.advances, journal: d.journal, calcSettings: d.calcSettings, dwSettings: d.dwSettings, promoYears: d.promoYears || {} });
    C.guard = { scale: sc.status, tax: tx.status };
    C.data = d;
    return C;
  };

  // التقارير: معاينة وطباعة وتصدير Excel بمستند موحّد (report.js يُحمَّل عند الطلب)
  R.report = async (doc, mode) => { try { if (!doc) return; const L = await R.lib('report.js', 'RwbReport'); if (mode === 'excel') await L.excel(doc); else await L.open(doc, mode === 'print'); } catch (e) { R.toast(e.message || 'تعذّر إعداد التقرير', 'bad'); } };
  R.repBtns = () => '<button class="btn sm" data-rep="preview"><i data-ic="eye"></i> معاينة</button><button class="btn sm" data-rep="print"><i data-ic="printer"></i> طباعة</button><button class="btn sm" data-rep="excel"><i data-ic="file-spreadsheet"></i> Excel</button>';
  R.bindRep = (el, build) => el.querySelectorAll('[data-rep]').forEach(b => b.onclick = async () => R.report(await build(), b.dataset.rep));

  // نافذة منبثقة: ترجع العنصر، وتنسد بـ Esc أو زر الإغلاق
  R.modal = (title, body, opts = {}) => {
    const ov = document.createElement('div'); ov.className = 'ov';
    ov.innerHTML = `<div class="dlg ${opts.wide ? 'wide' : ''}"><div class="dlg-h"><b>${title}</b><button class="x" data-x><i data-ic="x"></i></button></div><div class="dlg-b">${body}</div>${opts.foot ? `<div class="dlg-f">${opts.foot}</div>` : ''}</div>`;
    let done = false;
    const close = () => { if (done) return; done = true; ov.remove(); document.removeEventListener('keydown', esc); if (opts.onClose) opts.onClose(); };
    const esc = e => { if (e.key === 'Escape' && [...document.querySelectorAll('.ov')].pop() === ov) close(); };
    document.addEventListener('keydown', esc);
    ov.querySelectorAll('[data-x]').forEach(b => b.onclick = close);
    ov.close = close; ov.done = () => { done = true; ov.remove(); document.removeEventListener('keydown', esc); };
    document.body.appendChild(ov);
    return ov;
  };
  R.confirm = (msg, ok = 'نعم') => new Promise(res => {
    const m = R.modal('تأكيد', `<p>${R.esc(msg)}</p>`, { foot: `<button class="btn" data-x>لا</button><button class="btn primary" id="cf-ok">${ok}</button>`, onClose: () => res(false) });
    R.$('#cf-ok', m).onclick = () => { m.done(); res(true); };
  });
  // الرمز السري للتغييرات الحساسة (السلم وجداول الضريبة)
  R.password = msg => new Promise(res => {
    const m = R.modal('التأكيد بكلمة المرور', `<p class="note">${R.esc(msg)}</p><div class="form"><label>كلمة المرور<input type="password" id="pw-in"></label></div>`,
      { foot: `<button class="btn" data-x>إلغاء</button><button class="btn primary" id="pw-ok">اعتماد</button>`, onClose: () => res(null) });
    const i = R.$('#pw-in', m), go = () => { m.done(); res(i.value); };
    R.$('#pw-ok', m).onclick = go; i.onkeydown = e => { if (e.key === 'Enter') go(); }; i.focus();
  });
  R.prompt = (msg, val = '') => new Promise(res => {
    const m = R.modal('إدخال', `<div class="form"><label>${R.esc(msg)}<input id="pr-in" value="${R.esc(val)}"></label></div>`,
      { foot: `<button class="btn" data-x>إلغاء</button><button class="btn primary" id="pr-ok">موافق</button>`, onClose: () => res(null) });
    const i = R.$('#pr-in', m), go = () => { m.done(); res(i.value); };
    R.$('#pr-ok', m).onclick = go; i.onkeydown = e => { if (e.key === 'Enter') go(); }; i.select();
  });
  // طلب مع إظهار الخطأ للمستخدم
  R.try = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) R.toast(okMsg, 'ok'); return r; } catch (e) { if (!e.code || e.code === 'fail') R.toast(e.message, 'bad'); return undefined; } };
  // ترقيم الصفحات
  R.pager = (total, page, size, onGo) => {
    const pages = Math.ceil(total / size); if (pages <= 1) return '';
    const id = 'pg' + Math.random().toString(36).slice(2, 7);
    setTimeout(() => { const el = document.getElementById(id); if (el) el.onclick = e => { const b = e.target.closest('[data-p]'); if (b) onGo(+b.dataset.p); }; });
    const nums = []; for (let i = 0; i < pages; i++) if (i < 2 || i > pages - 3 || Math.abs(i - page) < 2) nums.push(i); else if (nums[nums.length - 1] !== -1) nums.push(-1);
    return `<div class="pager" id="${id}">${nums.map(i => i < 0 ? '<span>…</span>' : `<button class="btn ${i === page ? 'primary' : ''}" data-p="${i}">${i + 1}</button>`).join('')}<span class="note">${total} سجل</span></div>`;
  };
  // قائمة إجراءات: عند المؤشر (زر الماوس الأيمن) أو جنب العنصر
  R.menu = (anchor, items) => {
    document.querySelectorAll('.pop').forEach(x => x.remove());
    const p = document.createElement('div'); p.className = 'pop';
    items.filter(Boolean).forEach(([label, fn, cls]) => { const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls; b.onclick = () => { p.remove(); fn(); }; p.appendChild(b); });
    document.body.appendChild(p);
    const h = p.offsetHeight, w = p.offsetWidth;
    if (anchor && anchor.clientX !== undefined) {   // قائمة زر الماوس الأيمن: تظهر عند المؤشر
      p.style.top = Math.max(8, Math.min(anchor.clientY, innerHeight - h - 8)) + 'px'; p.style.left = Math.max(8, Math.min(anchor.clientX, innerWidth - w - 8)) + 'px';
    } else { const r = anchor.getBoundingClientRect(); p.style.top = Math.min(r.bottom + 4, innerHeight - h - 8) + 'px'; p.style.left = Math.max(8, r.left) + 'px'; }
    const esc = e => { if (e.key === 'Escape') { p.remove(); document.removeEventListener('keydown', esc); } }; document.addEventListener('keydown', esc);
    document.addEventListener('contextmenu', function off2(e) { if (!p.contains(e.target) && e.target.closest && !e.target.closest('tr[data-m]')) { p.remove(); } document.removeEventListener('contextmenu', off2, true); }, true);
    setTimeout(() => document.addEventListener('click', function off() { p.remove(); document.removeEventListener('click', off); }));
  };
  // التواريخ تظهر بصيغة سنة/شهر/يوم
  R.fmtDate = iso => { const m = String(iso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[1]}/${m[2]}/${m[3]}` : (iso || ''); };
  R.fmtDT = iso => { const d = new Date(iso); if (isNaN(d)) return iso || ''; const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

  // ---- منتقي التاريخ العربي: يحل محل حقول التاريخ والشهر الأصلية (صيغة سنة/شهر/يوم وأسماء الأشهر العربية) ----
  // الحقل الأصلي يبقى مخفياً ويحمل القيمة بصيغة yyyy-mm-dd حتى يبقى كل الكود يتعامل وياه بنفس الطريقة
  const VAL = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const pad = n => String(n).padStart(2, '0');
  const DAYS = ['سبت', 'أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];
  function dpEnhance(inp) {
    if (inp._dp) return; const kind = inp.type; inp._dp = kind;
    const show = document.createElement('input');
    show.type = 'text'; show.className = 'dp ' + (inp.className || ''); show.dir = 'ltr'; show.autocomplete = 'off';
    show.placeholder = kind === 'date' ? 'يوم/شهر/سنة' : 'شهر/سنة'; show.style.cssText = inp.style.cssText; show.disabled = inp.disabled;
    const fmt = v => kind === 'date' ? (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.replace(/-/g, '/') : '') : (/^\d{4}-\d{2}$/.test(v) ? v.replace('-', '/') : '');
    const cur = VAL.get.call(inp); inp.type = 'hidden'; VAL.set.call(inp, cur);
    Object.defineProperty(inp, 'value', { configurable: true, get() { return VAL.get.call(inp); }, set(v) { VAL.set.call(inp, v == null ? '' : String(v)); show.value = fmt(VAL.get.call(inp)); } });
    // الإدخال بصيغة يوم/شهر/سنة، والعرض بعد الانتهاء بصيغة سنة/شهر/يوم
    const dmy = v => kind === 'date' ? (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : '') : (/^\d{4}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : '');
    show.addEventListener('focus', () => { show.value = dmy(VAL.get.call(inp)); show.select(); });
    show.addEventListener('blur', () => { setTimeout(() => { if (document.activeElement !== show) show.value = fmt(VAL.get.call(inp)); }); });
    show.value = fmt(cur); inp.after(show);
    const commit = v => { if (VAL.get.call(inp) === v) { show.value = fmt(v); return; } inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); };
    show.addEventListener('change', () => {
      const t = show.value.trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); if (!t) return commit('');
      const a = t.split(/[\/\-.\s]+/), ymd = a[0] && a[0].length === 4;
      const m = kind === 'date' ? (a.length === 3 && a.every(x => /^\d+$/.test(x)) ? (ymd ? a : [a[2], a[1], a[0]]) : null) : (a.length === 2 && a.every(x => /^\d+$/.test(x)) ? (ymd ? a : [a[1], a[0]]) : null);
      if (!m || m[0].length !== 4) { show.value = document.activeElement === show ? dmy(VAL.get.call(inp)) : fmt(VAL.get.call(inp)); return R.toast(kind === 'date' ? 'يُرجى كتابة التاريخ بصيغة يوم/شهر/سنة' : 'يُرجى كتابة الشهر بصيغة شهر/سنة', 'bad'); }
      const v = kind === 'date' ? `${m[0]}-${pad(m[1])}-${pad(m[2])}` : `${m[0]}-${pad(m[1])}`;
      if (kind === 'date' ? isNaN(new Date(v + 'T00:00:00Z')) || new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) !== v : +m[1] < 1 || +m[1] > 12) { show.value = fmt(VAL.get.call(inp)); return R.toast(kind === 'date' ? 'التاريخ غير صحيح' : 'الشهر غير صحيح', 'bad'); }
      commit(v);
    });
    show.addEventListener('click', () => dpOpen(show, inp, kind, commit));
    show.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || (e.key === 'Enter' && !show.value)) { e.preventDefault(); dpOpen(show, inp, kind, commit); } });
  }
  function dpOpen(show, inp, kind, commit) {
    if (show.disabled || show.readOnly) return;
    document.querySelectorAll('.dpk').forEach(x => x.remove());
    const v = VAL.get.call(inp), now = new Date();
    let y = +(v.slice(0, 4)) || now.getFullYear(), m = +(v.slice(5, 7)) || now.getMonth() + 1, mode = kind === 'month' ? 'months' : 'days';
    const p = document.createElement('div'); p.className = 'dpk';
    const close = () => { p.remove(); document.removeEventListener('mousedown', out, true); document.removeEventListener('keydown', esc, true); };
    const out = e => { if (!p.contains(e.target) && e.target !== show) close(); };
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    function paint() {
      let body = '';
      if (mode === 'days') {
        const first = (new Date(y, m - 1, 1).getDay() + 1) % 7, dim = new Date(y, m, 0).getDate();
        body = '<div class="dpk-g">' + DAYS.map(d => `<i>${d}</i>`).join('') + '<span></span>'.repeat(first);
        for (let d = 1; d <= dim; d++) { const k = `${y}-${pad(m)}-${pad(d)}`, w = (first + d - 1) % 7; body += `<button type="button" data-d="${k}" class="${k === v ? 'on' : ''} ${k === today ? 'td' : ''} ${w === 6 ? 'fr' : ''}">${d}</button>`; }
        body += '</div>';
      } else body = '<div class="dpk-m">' + MONTHS.map((n, i) => `<button type="button" data-m="${i + 1}" class="${kind === 'month' && v === `${y}-${pad(i + 1)}` ? 'on' : ''}">${n}</button>`).join('') + '</div>';
      p.innerHTML = `<div class="dpk-h"><button type="button" data-n="1">‹</button><button type="button" class="t" data-t>${mode === 'days' ? MONTHS[m - 1] + ' ' + y : y}</button><button type="button" data-n="-1">›</button></div>${body}
        <div class="dpk-f"><button type="button" data-today>${kind === 'date' ? 'اليوم' : 'الشهر الحالي'}</button><button type="button" data-clear>مسح</button></div>`;
    }
    p.addEventListener('mousedown', e => e.preventDefault());
    p.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.n) { const n = +b.dataset.n; if (mode === 'days') { m += n; if (m > 12) { m = 1; y++; } if (m < 1) { m = 12; y--; } } else y += n; return paint(); }
      if ('t' in b.dataset) { if (kind === 'date') { mode = mode === 'days' ? 'months' : 'days'; paint(); } return; }
      if (b.dataset.m) { m = +b.dataset.m; if (kind === 'month') { commit(`${y}-${pad(m)}`); return close(); } mode = 'days'; return paint(); }
      if (b.dataset.d) { commit(b.dataset.d); return close(); }
      if ('today' in b.dataset) { commit(kind === 'date' ? today : today.slice(0, 7)); return close(); }
      if ('clear' in b.dataset) { commit(''); return close(); }
    });
    paint(); document.body.appendChild(p);
    const r = show.getBoundingClientRect(), h = p.offsetHeight, w = p.offsetWidth;
    p.style.top = (r.bottom + h + 6 > innerHeight ? Math.max(6, r.top - h - 4) : r.bottom + 4) + 'px';
    p.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.right - w)) + 'px';
    setTimeout(() => { document.addEventListener('mousedown', out, true); document.addEventListener('keydown', esc, true); });
  }
  const dpScan = root => { if (root.matches && root.matches('input[type=date],input[type=month]')) dpEnhance(root); if (root.querySelectorAll) root.querySelectorAll('input[type=date],input[type=month]').forEach(dpEnhance); };
  new MutationObserver(ms => ms.forEach(mu => mu.addedNodes.forEach(n => { if (n.nodeType === 1) dpScan(n); }))).observe(document.documentElement, { childList: true, subtree: true });
  // بحث عربي مرن (بدون همزات وتاء مربوطة)
  R.norm = s => String(s || '').toLowerCase().replace(/[ً-ْ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  R.hit = (text, q) => { const t = R.norm(text); return R.norm(q).split(/\s+/).filter(Boolean).every(w => t.includes(w)); };

  // حفظ ملف: نافذة «حفظ باسم»، أو مباشرة بمجلد/قرص (opts.dir). ملفات Excel و CSV ينضاف لاسمها التاريخ مثل القديم
  R.b64 = u8 => { let b = ''; for (let i = 0; i < u8.length; i += 8000) b += String.fromCharCode.apply(null, u8.subarray(i, i + 8000)); return btoa(b); };
  R.saveFile = async (name, data, opts = {}) => {
    const ext = (/\.([A-Za-z0-9]+)$/.exec(name) || [])[1] || '';
    if (/^(xlsx|xls|csv)$/i.test(ext) && !/\d{4}-\d{2}-\d{2}\.[a-z]+$/i.test(name)) { const d = new Date(); name = name.slice(0, -(ext.length + 1)).replace(/[\s_]+$/, '') + '_' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.' + ext; }
    const u8 = data instanceof Uint8Array ? data : data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : new TextEncoder().encode(String(data));
    const r = await R.try(() => R.api('file.save', { name, b64: R.b64(u8), dir: opts.dir, subdir: opts.subdir, overwrite: opts.overwrite }));
    if (r && r.path && !opts.quiet) R.toast('تم الحفظ في: ' + r.path, 'ok');
    return r && r.path ? r.path : null;
  };
  window.saveFileAs = (name, blob) => R.saveFile(name, blob);   // تستعمله مكتبة Excel
  // المرفقات: اختيار ملف ورفعه إلى مجلد المرفقات، وحجم المرفق، وبطاقة مرفق قائمة الشهر الموقّعة
  R.pickFile = (accept, multiple) => new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; if (multiple) i.multiple = true;
    i.onchange = () => res(multiple ? [...i.files] : i.files[0] || null); i.click();
  });
  R.fileB64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('تعذّرت قراءة الملف')); r.readAsDataURL(f); });
  R.upload = async (file, subfolder) => R.api('att.upload', { subfolder, filename: file.name, mime_type: file.type, b64: await R.fileB64(file) });
  R.attSize = a => {
    let n = a && typeof a.size === 'number' ? a.size : null;
    if (n == null) { const d = typeof a === 'string' ? a : (a && a.file) || ''; if (!d) return ''; n = Math.round((d.split(',')[1] || '').length * 0.75); }
    return n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  };
  R.attIcon = a => { const m = (a && a.mime_type) || '', x = String((a && a.filename) || '').split('.').pop().toLowerCase();
    return m.startsWith('image/') ? 'image' : (m === 'application/pdf' || x === 'pdf') ? 'file-text' : /xlsx?$/.test(x) || m.includes('spreadsheet') ? 'file-spreadsheet' : 'paperclip'; };
  R.attOpen = a => R.try(() => R.api('att.openAny', { att: a }));
  R.attDownload = async a => { const r = await R.try(() => R.api('att.b64', { att: a })); if (!r) return; const bin = atob(r.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); R.saveFile(r.name, u8); };
  // خانة مرفق واحد داخل نافذة: معاينة مصغّرة للصور، فتح، إزالة، استبدال بالنقر. الحالة في box._val، والمرفوع حديثاً يُسجَّل في fresh
  R.attSlot = (box, { label, value, sub, accept = 'image/*,.pdf', fresh, photo, onChange }) => {
    box._val = value || ''; box.classList.add('att-slot'); if (photo) box.classList.add('photo');
    const draw = () => {
      const a = box._val, has = !!(a && (typeof a === 'string' || a.rel || a.file));
      box.innerHTML = `${label ? `<span class="att-l">${R.esc(label)}</span>` : ''}<div class="att-b" title="${has ? 'اضغط للاستبدال' : 'اضغط لاختيار ملف'}">${has ? `<img alt="" hidden><span class="att-ic"><i data-ic="${R.attIcon(typeof a === 'object' ? a : {})}"></i></span>` : `<span class="note" style="margin:0"><i data-ic="${photo ? 'image' : 'paperclip'}"></i> ${photo ? 'اختر صورة' : 'رفع مستند'}</span>`}</div>
        ${has ? `<div class="att-a"><button type="button" class="btn sm" data-o><i data-ic="eye"></i> فتح</button><button type="button" class="btn sm danger" data-d title="إزالة"><i data-ic="trash-2"></i></button></div>` : ''}`;
      if (has) R.api('att.thumb', { att: a }).then(t => { if (box._val !== a || !t.src) return; const im = box.querySelector('img'), ic = box.querySelector('.att-ic'); if (im) { im.src = t.src; im.hidden = false; } if (ic) ic.remove(); }).catch(() => 0);
      box.querySelector('.att-b').onclick = async () => {
        const f = await R.pickFile(accept); if (!f) return;
        if (photo && !/^image\//.test(f.type)) return R.toast('الملف المختار ليس صورة');
        const ff = photo ? await R.shrink(f, 480) : f, up = await R.try(() => R.upload(ff, sub)); if (!up) return;
        if (fresh) fresh.push(up.rel); box._val = up; draw(); onChange && onChange(up);
      };
      const o = box.querySelector('[data-o]'); if (o) o.onclick = () => R.attOpen(box._val);
      const d = box.querySelector('[data-d]'); if (d) d.onclick = () => { box._val = ''; draw(); onChange && onChange(''); };
    };
    draw(); return box;
  };
  // تصغير الصورة قبل الرفع (صورة الموظف) — كما في photos.js القديم
  R.shrink = async (file, max) => {
    try {
      const url = await R.fileB64(file), img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
      return new File([blob], (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
    } catch (_) { return file; }
  };
  // استمارة بيان قيام الزوجية وعدد الأولاد (محاسبة 93): سجل استمارات موظف، إصدار حديث، الإصدار الجماعي
  R.mfList = async no => {
    const d = await R.try(() => R.api('mf.list', { no })); if (!d) return;
    const E = R.esc, m = R.modal('استمارة الزوجية وعدد الأولاد — ' + E(d.name), `<div class="bar" style="margin-top:0"><button class="btn primary" id="mf-new"><i data-ic="printer"></i> إصدار / طباعة استمارة حديثة</button></div>
      ${d.forms.length ? `<table class="lg-grid"><thead><tr><th>الرقم</th><th>التاريخ</th><th>صدرت بواسطة</th><th>الأولاد</th><th>صافي الاستحقاق</th><th></th></tr></thead><tbody>${d.forms.map(f => `<tr><td dir="ltr">${E(f.no)}</td><td>${R.fmtDate(f.date)}</td><td>${E(f.by)}</td><td class="n">${f.kids}</td><td class="n">${R.num(f.net)}</td>
        <td><button class="btn sm" data-p="${f.i}" title="طباعة"><i data-ic="printer"></i></button>${d.canEdit ? ` <button class="btn sm danger" data-d="${f.i}" title="حذف"><i data-ic="trash-2"></i></button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="note">لم تُصدر استمارات لهذا الموظف بعد.</p>'}
      <p class="note">تُملأ الاستمارة من بيانات الموظف (الوظيفة، الحالة الزوجية، الزوج/الزوجة، الأولاد والمبالغ)، وتُحفظ نسخة منها في بياناته الاجتماعية. إن لم تتغير البيانات تُعاد طباعة آخر استمارة بالرقم نفسه.</p>`, { wide: true });
    R.$('#mf-new', m).onclick = async () => { const r = await R.try(() => R.api('mf.issue', { no })); if (!r) return; m.done(); R.print(r.html, 'استمارة الزوجية وعدد الأولاد ' + r.no);
      if (!r.saved) R.toast('طُبعت الاستمارة؛ لم تُحفظ لأن الموظف ليس لديه سجل بيانات اجتماعية بعد.'); };
    m.querySelectorAll('[data-p]').forEach(b => b.onclick = async () => { const r = await R.try(() => R.api('mf.print', { no, i: +b.dataset.p })); if (r) { m.done(); R.print(r.html, 'استمارة الزوجية وعدد الأولاد'); } });
    m.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { if (!await R.confirm('حذف هذه الاستمارة من السجل؟')) return; if (await R.try(() => R.api('mf.remove', { no, i: +b.dataset.d }), 'تم الحذف')) { m.done(); R.mfList(no); } });
  };
  R.mfBulk = async () => {
    const c = await R.try(() => R.api('mf.bulkInfo')); if (!c) return;
    const m = R.modal('إصدار استمارات الزوجية وعدد الأولاد', `<p class="note" style="margin-top:0">تُملأ كل استمارة من بيانات الموظف (الوظيفة، الحالة الزوجية، الزوج/الزوجة، الأولاد والمبالغ) وتُحفظ نسخة منها في بياناته الاجتماعية.</p>
      <label class="chk"><input type="radio" name="mf-s" value="data" checked> الموظفون المتزوجون أو لديهم أولاد (${c.withData})</label>
      <label class="chk"><input type="radio" name="mf-s" value="all"> جميع الموظفين (${c.all})</label>`, { foot: '<button class="btn" data-x>إلغاء</button><button class="btn primary" id="mf-go">إصدار وطباعة</button>' });
    R.$('#mf-go', m).onclick = async () => { const b = R.$('#mf-go', m); b.disabled = true; b.textContent = 'جارٍ الإصدار…';
      const r = await R.try(() => R.api('mf.bulk', { which: m.querySelector('input[name=mf-s]:checked').value })); b.disabled = false;
      if (r) { m.done(); R.print(r.html, 'استمارات الزوجية وعدد الأولاد'); R.toast('صدرت ' + r.count + ' استمارة', 'ok'); } };
  };
  R.signedList = async box => {
    const { month, att } = await R.api('pay.att'), E = R.esc;
    const pick = async () => { const f = await R.pickFile(); if (!f) return; const up = await R.try(() => R.upload(f, 'payroll_month')); if (!up) return;
      if (await R.try(() => R.api('pay.attSet', { file: up }), 'تم الحفظ')) R.signedList(box); else R.api('att.remove', { rel: up.rel }); };
    box.innerHTML = `<div class="box"><p class="note" style="margin:0 0 8px">أرفق نسخة مصوّرة من قائمة الراتب بعد اكتمال التدقيق والتوقيعات الرسمية لهذا الشهر (${R.ml(month)}).</p>${att ? `
      <div class="bar" style="margin:0;max-width:560px"><i data-ic="${R.attIcon(att)}"></i><span style="flex:1;min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${E(att.filename || 'قائمة الراتب بعد التدقيق المستندي والتواقيع الأصولية')}</b>
        <span class="note" style="margin:0"><bdi>${R.attSize(att)}</bdi> — ${R.fmtDate(att.uploaded_at)}${att.uploaded_by ? ' — ' + E(att.uploaded_by) : ''}</span></span>
        <button class="btn sm" data-a="open"><i data-ic="eye"></i> فتح</button><button class="btn sm" data-a="dl" title="تنزيل المرفق"><i data-ic="download"></i></button>
        <button class="btn sm" data-a="rep" title="استبدال المرفق"><i data-ic="refresh-cw"></i></button><button class="btn sm danger" data-a="del" title="حذف"><i data-ic="trash-2"></i></button></div>`
      : `<button class="btn" data-a="rep"><i data-ic="paperclip"></i> رفع مستند</button>`}</div>`;
    const on = (a, fn) => { const b = box.querySelector(`[data-a="${a}"]`); if (b) b.onclick = fn; };
    on('open', () => R.attOpen(att)); on('dl', () => R.attDownload(att)); on('rep', pick);
    on('del', async () => { if (!await R.confirm('هل تريد حذف مرفق قائمة الشهر؟')) return; if (await R.try(() => R.api('pay.attDel'), 'تم الحذف')) R.signedList(box); });
  };
  R.xlsx = () => R.lib('xlsx.js', 'XLSXLite');
  // الطباعة: نافذة معاينة مستقلة بورقة بيضاء
  R.print = (html, title) => R.api('print.open', { html, title });
  R.setTheme = t => { document.documentElement.dataset.theme = t; try { localStorage.setItem('rwb_theme', t); } catch (_) {} };

  // الواجهة الجديدة (React) هي اللي تدير البوابة والتنقل؛ هذي النواة تشغّل الشاشات القديمة داخلها لحين نقلها
  R.screen = (name, ctx) => window.dispatchEvent(new CustomEvent('rwb:gate', { detail: { name, ctx } }));
})();
