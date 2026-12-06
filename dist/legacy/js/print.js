// نافذة المعاينة: تجيب التقرير من العملية الرئيسية وتعرضه، والطباعة وحفظ PDF من الأزرار
(async () => {
  const p = await window.rwbPrint.get(); if (!p) return;
  document.title = p.title; document.getElementById('t').textContent = p.title;
  document.getElementById('doc').innerHTML = p.html;
  // علامة مائية بشعار الجهة (عند اختيار شعار من الإعدادات) — مثل البرنامج السابق
  if (p.logo && /^data:image\//.test(p.logo)) { const st = document.createElement('style'); st.textContent = `#doc{position:relative}#doc::before{content:'';position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:60%;max-width:420px;aspect-ratio:1/1;background-image:url('${p.logo.replace(/'/g, '')}');background-size:contain;background-repeat:no-repeat;background-position:center;opacity:.08;z-index:0;pointer-events:none}#doc>*{position:relative;z-index:1}`; document.head.appendChild(st); }
  if (/@page\s*\{[^}]*landscape/i.test(p.html)) document.body.classList.add('land');   // تقارير أفقية (A4 بالعرض)
  document.getElementById('pr').onclick = () => window.rwbPrint.print();
  document.getElementById('pdf').onclick = async () => { const f = await window.rwbPrint.pdf(); if (f) document.getElementById('t').textContent = p.title + ' — تم الحفظ في: ' + f; };
  if (p.auto) setTimeout(() => window.rwbPrint.print(), 400);   // «طباعة» مباشرة: المعاينة تفتح ثم نافذة الطابعة
  // التقريب والتبعيد: أزرار + Ctrl+عجلة الفأرة + Ctrl مع + / − / 0
  let z = 1; const zv = document.getElementById('zv');
  const setZ = v => { z = Math.min(3, Math.max(0.4, Math.round(v * 100) / 100)); document.documentElement.style.setProperty('--z', z); zv.textContent = Math.round(z * 100) + '%'; };
  document.getElementById('zi').onclick = () => setZ(z + 0.1);
  document.getElementById('zo').onclick = () => setZ(z - 0.1);
  zv.onclick = () => setZ(1);
  document.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); setZ(z + (e.deltaY < 0 ? 0.1 : -0.1)); } }, { passive: false });
  document.addEventListener('keydown', e => { if (!e.ctrlKey) return; if (e.key === '+' || e.key === '=') { e.preventDefault(); setZ(z + 0.1); } else if (e.key === '-') { e.preventDefault(); setZ(z - 0.1); } else if (e.key === '0') { e.preventDefault(); setZ(1); } });
  document.addEventListener('keydown', e => { if (e.ctrlKey && e.key === 'p') { e.preventDefault(); window.rwbPrint.print(); } });
})();
