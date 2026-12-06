// نسخ ملف التشفير على قرص CD/DVD (حرق فعلي IMAPI2) أو على وحدة USB/قرص/مجلد (نسخ فعلي)، مع التحقق بعد الكتابة (SHA-256)
window.RwbBurn = (() => {
  const E = R.esc, SUB = 'تشفير_الرواتب', HK = 'rwb_burn_hist';
  const enc = s => new TextEncoder().encode(s);
  const sha = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
  const size = n => n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(2) + ' MB' : n >= 1e3 ? (n / 1e3).toFixed(1) + ' KB' : n + ' B';
  const hist = () => { try { return JSON.parse(localStorage.getItem(HK) || '[]'); } catch (_) { return []; } };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const MEDIA = { 2: 'CD-R', 3: 'CD-RW', 5: 'DVD-RAM', 6: 'DVD+R', 7: 'DVD+RW', 8: 'DVD+R DL', 9: 'DVD-R', 10: 'DVD-RW', 11: 'DVD-R DL', 13: 'DVD+RW DL' };

  function open(rec, HEADER) {
    const m = rec.payroll_month || '', bp = String(rec.domic_bank_name || '').trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '_'), tag = (bp ? '_' + bp : '') + '_' + m;
    const files = [
      { id: 'enc', name: `رواتب_مشفَّر${tag}.csv`, label: 'ملف التشفير (للمصرف)', bytes: enc(rec.file_content || ''), on: true, req: true },
      { id: 'unenc', name: `رواتب_بدون_تشفير${tag}.csv`, label: 'نسخة بدون تشفير (للمراجعة)', bytes: enc('﻿' + (rec.unencoded_content || [HEADER.join('|')].concat((rec.unencoded_rows || []).map(r => r.join('|'))).join('\r\n'))), on: false },
      { id: 'man', name: 'CHECKSUMS.txt', label: 'بصمات SHA-256 وبيانات الدفعة', bytes: null, on: true },
    ];
    let drives = [], drv = '', st = null, running = false, abort = false;
    const S = { label: ('PAYROLL_' + m.replace('-', '')).slice(0, 16), fs: 3, finalize: true, verify: true };
    const md = R.modal('نسخ ملف التشفير على CD / USB — ' + R.ml(m), '<div id="bn"></div>', { wide: true, onClose: () => { abort = true; } });
    const $ = s => R.$(s, md), D = () => drives.find(d => d.path === drv), opt = () => !!(D() && D().kind === 'optical');
    const log = t => { const l = $('#bn-log'); if (!l) return; l.textContent += (l.textContent ? '\n' : '') + '[' + new Date().toTimeString().slice(0, 8) + '] ' + t; l.scrollTop = l.scrollHeight; };
    async function list() {
      const out = [];
      for (const f of files.filter(x => x.on && x.bytes)) out.push({ name: f.name, bytes: f.bytes });
      if (files[2].on) { let t = `Payroll encoding batch\r\nMonth: ${m}\r\nBank: ${rec.domic_bank_name || ''}\r\nEmployees: ${rec.employee_count || ''}\r\nTotal: ${rec.total_amount || ''}\r\nGenerated: ${rec.generated_at || ''}\r\nLabel: ${S.label}\r\n\r\nSHA-256:\r\n`; for (const f of out) t += `${await sha(f.bytes)}  ${f.name}\r\n`; out.push({ name: 'CHECKSUMS.txt', bytes: enc(t) }); }
      return out;
    }
    function paint() {
      const d = D(), used = files.reduce((s, f) => s + (f.on ? (f.bytes ? f.bytes.length : 400) : 0), 0);
      $('#bn').innerHTML = `<div class="enc"><div>
        <h4>الوحدة</h4><div class="bar"><select id="bn-d" style="flex:1"><option value="">— اختر القرص أو الوحدة —</option>${drives.map(x => `<option value="${E(x.path)}" ${x.path === drv ? 'selected' : ''}>${{ optical: '', usb: '', internal: '', network: '' }[x.kind] || ''} ${E(x.letter + ' ' + (x.label || ''))}${x.kind === 'optical' ? ' (مشغّل أقراص)' : x.total ? ' — ' + (x.free / 1e9).toFixed(1) + ' GB متاح' : ''}</option>`).join('')}</select><button class="btn sm" id="bn-r">⟳ تحديث</button></div>
        ${!d ? '<p class="note">اختر مشغّل الأقراص للحرق على CD/DVD، أو وحدة USB/قرصاً لنسخ الملفات في مجلد «تشفير_الرواتب».</p>' : opt() ? `<div class="box">${st == null ? 'جارٍ قراءة القرص…' : !st.ok ? `<span class="bad">${E(st.error)}</span>` : !st.present ? '<span class="warn">لا يوجد قرص في المشغّل — ضع قرصاً فارغاً وأغلق الدرج.</span>' : st.blank ? `<span class="ok"><i data-ic="check"></i> قرص فارغ جاهز${MEDIA[st.type] ? ' — ' + MEDIA[st.type] : ''} — المتاح ${size(st.free)}</span>` : '<span class="bad">القرص غير فارغ أو مغلق — استخدم قرصاً جديداً.</span>'}</div>
          <div class="bar"><button class="btn sm" id="bn-op">⏏ فتح الدرج</button><button class="btn sm" id="bn-cl">⏏ إغلاق الدرج وقراءة القرص</button><button class="btn sm" id="bn-st">فحص القرص</button></div>
          <div class="form grid2"><label>اسم القرص (Volume Label)<input id="bn-l" dir="ltr" maxlength="16" value="${E(S.label)}"></label><label>نظام الملفات<select id="bn-fs"><option value="3" ${S.fs === 3 ? 'selected' : ''}>ISO 9660 + Joliet</option><option value="1" ${S.fs === 1 ? 'selected' : ''}>ISO 9660</option><option value="4" ${S.fs === 4 ? 'selected' : ''}>UDF</option><option value="7" ${S.fs === 7 ? 'selected' : ''}>ISO + Joliet + UDF</option></select></label>
            <label class="chk full"><input type="checkbox" id="bn-fin" ${S.finalize ? 'checked' : ''}> إغلاق القرص بعد الكتابة (لا يمكن إضافة ملفات إليه لاحقاً)</label></div>`
          : `<p class="box">ستُكتب الملفات في مجلد <b>${E(d.path)}${SUB}</b>${d.total ? ` — المتاح ${size(d.free)}` : ''}</p>`}
        <label class="chk" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="bn-v" ${S.verify ? 'checked' : ''}> التحقق بعد الكتابة (مقارنة SHA-256)</label>
        <h4>المحتويات</h4>${files.map((f, i) => `<label class="chk" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-i="${i}" ${f.on ? 'checked' : ''} ${f.req ? 'disabled' : ''}> ${f.label} <small class="dim" dir="ltr">${E(f.name)}</small><span class="lg-grow"></span><small>${f.bytes ? size(f.bytes.length) : '—'}</small></label>`).join('')}
        <p class="dim">الحجم: ${size(used)}</p></div>
        <div><h4>العملية</h4><div class="prog"><i id="bn-p" style="width:0"></i></div><div class="bn-log" id="bn-log"></div><div id="bn-res"></div>
          <div class="bar" style="margin-top:10px"><button class="btn primary" id="bn-go" ${d && !running ? '' : 'disabled'}>${opt() ? '<i data-ic="disc"></i> بدء الحرق' : '<i data-ic="save"></i> بدء النسخ'}</button><button class="btn" id="bn-x" ${running ? '' : 'disabled'}>إيقاف</button></div>
          <h4>العمليات السابقة</h4><div class="dim">${hist().map(h => `<div>${h.ok ? '<i data-ic="check"></i>' : '<i data-ic="x"></i>'} ${E(h.where)} — ${E(h.month)} <small dir="ltr">${E(h.when)}</small></div>`).join('') || 'لا توجد'}</div></div></div>`;
      $('#bn-d').onchange = e => { drv = e.target.value; st = null; paint(); if (opt()) status(); };
      $('#bn-r').onclick = loadDrives;
      md.querySelectorAll('[data-i]').forEach(c => c.onchange = () => { files[+c.dataset.i].on = c.checked; paint(); });
      $('#bn-v').onchange = e => { S.verify = e.target.checked; };
      if (opt()) {
        $('#bn-l').oninput = e => { S.label = e.target.value = e.target.value.replace(/[^A-Za-z0-9_ -]/g, '').toUpperCase(); };
        $('#bn-fs').onchange = e => { S.fs = +e.target.value; }; $('#bn-fin').onchange = e => { S.finalize = e.target.checked; };
        $('#bn-op').onclick = async () => { const r = await R.try(() => R.api('burn.tray', { drive: drv, action: 'open' })); if (r && !r.ok) R.toast(r.error, 'bad'); st = { ok: true, present: false }; paint(); };
        $('#bn-cl').onclick = async () => { const r = await R.try(() => R.api('burn.tray', { drive: drv, action: 'close' })); if (r && !r.ok) R.toast(r.error, 'bad'); await sleep(2500); status(); };
        $('#bn-st').onclick = status;
      }
      $('#bn-go').onclick = start; $('#bn-x').onclick = () => { abort = true; if (opt()) R.api('burn.cancel').catch(() => {}); };
    }
    async function status() { st = null; paint(); for (let i = 0; i < 6; i++) { st = await R.api('burn.status', { drive: drv }).catch(e => ({ ok: false, error: e.message })); if (!st.ok || st.present) break; await sleep(1800); } paint(); }
    async function loadDrives() { drives = (await R.api('drives.list').catch(() => [])).filter(d => d.ready || d.kind === 'optical'); paint(); }
    const prog = p => { const b = $('#bn-p'); if (b) b.style.width = p + '%'; };
    async function start() {
      if (running) return;
      const d = D(); if (!d) return;
      const L = await list(), bytes = L.reduce((s, f) => s + f.bytes.length, 0);
      if (opt()) {
        const s = await R.api('burn.status', { drive: drv }).catch(e => ({ ok: false, error: e.message })); st = s;
        if (!s.ok) return R.toast(s.error, 'bad'); if (!s.present) { paint(); return R.toast('ضع قرصاً فارغاً أولاً', 'bad'); } if (!s.blank) { paint(); return R.toast('القرص غير فارغ', 'bad'); }
        if (s.free && bytes > s.free) return R.toast('حجم الملفات أكبر من سعة القرص', 'bad');
      }
      running = true; abort = false; paint(); log(`${opt() ? 'حرق' : 'نسخ'} ${L.length} ملفات (${size(bytes)}) على ${d.letter} ${d.label || ''}`);
      let ok = false, err = '';
      try {
        if (opt()) {
          const r = await R.api('burn.start', { drive: drv, label: S.label, fs: S.fs, finalize: S.finalize, files: L.map(f => ({ name: f.name, b64: R.b64(f.bytes) })) });
          if (!r.ok) throw new Error(r.error);
          log('جارٍ بناء صورة القرص والكتابة عليه…');
          const t0 = Date.now(), est = Math.max(40000, bytes / 1e6 * 3000);
          for (;;) { // متابعة الحرق كل ثانية لحد ما يخلص، والمتابعة تتوقف وياه
            if (abort) throw new Error('أُلغيت العملية');
            const j = await R.api('burn.job'); if (j.state === 'error') throw new Error(j.error); if (j.state === 'done') break;
            prog(85 * (1 - Math.exp(-(Date.now() - t0) / est))); await sleep(1000);
          }
          log(`اكتملت الكتابة (${Math.round((Date.now() - t0) / 1000)} ثانية)`);
        } else {
          for (let i = 0; i < L.length; i++) { if (abort) throw new Error('أُلغيت العملية'); await R.api('file.save', { name: L[i].name, b64: R.b64(L[i].bytes), dir: drv, subdir: SUB, overwrite: true }); log('' + L[i].name); prog((i + 1) * 80 / L.length); }
        }
        if (S.verify) {
          log('التحقق بعد الكتابة (SHA-256)…');
          for (let i = 0; i < L.length; i++) {
            const f = L[i], a = await sha(f.bytes); let b2 = null;
            for (let k = 0; k < 6 && !b2; k++) { try { const r = await R.api('file.read', { dir: drv, subdir: opt() ? '' : SUB, name: f.name }); b2 = Uint8Array.from(atob(r.b64), c => c.charCodeAt(0)); } catch (_) { await sleep(2000); } }
            const b = b2 ? await sha(b2) : '';
            log(`${f.name}  ${a === b ? 'مطابق ' : 'غير مطابق '}`); if (a !== b) throw new Error('الملف المكتوب لا يطابق الأصل');
            prog(80 + (i + 1) * 20 / L.length);
          }
        }
        prog(100); ok = true; log('اكتملت العملية بنجاح');
      } catch (e) { err = e.message; log('' + err); }
      running = false;
      const where = (opt() ? 'قرص ' + (MEDIA[st && st.type] || 'CD/DVD') : 'وحدة ') + d.letter, when = R.fmtDT(new Date().toISOString());
      try { localStorage.setItem(HK, JSON.stringify([{ ok, where, month: R.ml(m), when }].concat(hist()).slice(0, 40))); } catch (_) {}
      R.api('enc.op', { op: 'burnlog', id: rec.id, notes: `${where} — ${ok ? 'OK' : err}` }).catch(() => {});
      const logTxt = $('#bn-log').textContent; paint(); $('#bn-log').textContent = logTxt;
      $('#bn-res').innerHTML = ok ? `<div class="box ok"><i data-ic="check"></i> اكتملت العملية — ${L.length} ملف · ${size(bytes)}${S.verify ? ' · SHA-256 <i data-ic="check"></i>' : ''}</div>` : `<div class="box warn"><i data-ic="x"></i> فشلت العملية — ${E(err)}</div>`;
      if (ok && opt()) st = null;
    }
    paint(); loadDrives().then(async () => { const o = drives.find(x => x.kind === 'optical'); if (o && !drv) { drv = o.path; paint(); status(); } });
  }
  return { open };
})();
