// قارئ المرفقات (OCR عربي + PDF) — نافذة مخفية تعمل عند الحاجة فقط ثم تُغلق. نفس معالجة ocr.js بالبرنامج السابق
(function(){
  const BASE = 'vendor/';
  const state = {worker: null, loading: null};
  function loadScript(src){
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(s); });
  }
  async function getWorker(){
    if(state.worker) return state.worker;
    if(!state.loading) state.loading = (async () => {
      if(!window.Tesseract) await loadScript(BASE + 'tesseract.min.js');
      const abs = p => new URL(p, location.href).href;
      const w = await Tesseract.createWorker('ara', 1, {
        workerPath: abs(BASE + 'worker.min.js'), corePath: abs(BASE), langPath: abs(BASE), gzip: true, cacheMethod: 'none',
      });
      state.worker = w; return w;
    })();
    return state.loading;
  }
  async function ocrImage(src){
    const w = await getWorker();
    const r = await w.recognize(src);
    return (r && r.data && r.data.text || '').trim();
  }
  function bitmapToCanvas(img, maxDim){
    const sc = Math.min(1, maxDim / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); return c;
  }
  // ---- معالجة مسبقة: تدرّج رمادي + تباين + عتبة محلية (تُحسّن صور الهويات والكتب المصوّرة بالهاتف) ----
  function grayCanvas(src, binarize){
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data, n = c.width * c.height; const gr = new Uint8Array(n);
    for(let k = 0, p = 0; k < n; k++, p += 4) gr[k] = (d[p] * 299 + d[p + 1] * 587 + d[p + 2] * 114) / 1000;
    let lo = 255, hi = 0; const hist = new Uint32Array(256); for(let k = 0; k < n; k++) hist[gr[k]]++;
    let acc = 0, a = 0, b = 255; for(let v = 0; v < 256; v++){ acc += hist[v]; if(acc > n * 0.01){ a = v; break; } } acc = 0; for(let v = 255; v >= 0; v--){ acc += hist[v]; if(acc > n * 0.01){ b = v; break; } }
    const span = Math.max(1, b - a); for(let k = 0; k < n; k++) gr[k] = Math.max(0, Math.min(255, (gr[k] - a) * 255 / span));
    let out = gr;
    if(binarize){
      const w = c.width, h = c.height, integ = new Float64Array((w + 1) * (h + 1));
      for(let y = 0; y < h; y++){ let row = 0; for(let x = 0; x < w; x++){ row += gr[y * w + x]; integ[(y + 1) * (w + 1) + x + 1] = integ[y * (w + 1) + x + 1] + row; } }
      const r = Math.max(12, Math.round(Math.min(w, h) / 40)); out = new Uint8Array(n);
      for(let y = 0; y < h; y++){ const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
        for(let x = 0; x < w; x++){ const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
          const sum = integ[y1 * (w + 1) + x1] - integ[y0 * (w + 1) + x1] - integ[y1 * (w + 1) + x0] + integ[y0 * (w + 1) + x0];
          const mean = sum / ((x1 - x0) * (y1 - y0)); out[y * w + x] = gr[y * w + x] < mean * 0.88 ? 0 : 255; } }
    }
    for(let k = 0, p = 0; k < n; k++, p += 4){ d[p] = d[p + 1] = d[p + 2] = out[k]; d[p + 3] = 255; }
    g.putImageData(im, 0, 0); return c;
  }
  function rotCanvas(src, deg){
    const c = document.createElement('canvas'); const sw = deg % 180 !== 0; c.width = sw ? src.height : src.width; c.height = sw ? src.width : src.height;
    const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(deg * Math.PI / 180); g.drawImage(src, -src.width / 2, -src.height / 2); return c;
  }
  const arCount = t => (String(t).match(/[\u0621-\u064A]/g) || []).length;
  async function pass(canvas, psm){
    const w = await getWorker();
    try{ await w.setParameters({tessedit_pageseg_mode: String(psm)}); }catch(e){}
    const r = await w.recognize(canvas); const text = (r && r.data && r.data.text || '').trim(); const conf = (r && r.data && r.data.confidence) || 0;
    return {text, conf, score: arCount(text) * (0.4 + conf / 100)};
  }
  // هويات البطاقة: عزل الحبر الداكن عن زخارف الخلفية (عتبة ثابتة تُحسب من توزيع الدرجات)
  function inkCanvas(src, x0, y0, x1, y1, pct){
    const sx = Math.round(src.width * x0), sy = Math.round(src.height * y0), sw = Math.round(src.width * (x1 - x0)), sh = Math.round(src.height * (y1 - y0));
    const c = document.createElement('canvas'); c.width = sw; c.height = sh; const g = c.getContext('2d'); g.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
    const im = g.getImageData(0, 0, sw, sh), d = im.data, n = sw * sh, gr = new Uint8Array(n), hist = new Uint32Array(256);
    for(let k = 0, p = 0; k < n; k++, p += 4){ const v = (d[p] * 299 + d[p + 1] * 587 + d[p + 2] * 114) / 1000; gr[k] = v; hist[v | 0]++; }
    let acc = 0, t = 80; for(let v = 0; v < 256; v++){ acc += hist[v]; if(acc >= n * pct){ t = v; break; } }
    t = Math.max(50, Math.min(115, t));
    for(let k = 0, p = 0; k < n; k++, p += 4){ const o = gr[k] > t ? 255 : 0; d[p] = d[p + 1] = d[p + 2] = o; d[p + 3] = 255; }
    g.putImageData(im, 0, 0); return c;
  }
  async function readCard(img, say, left){
    const big = bitmapToCanvas(img, 2600); const out = [];
    say('هوية بطاقة: عزل الحروف عن الزخارف…');
    for(const pct of [0.055, 0.075]){
      const a = await pass(inkCanvas(big, 0.52, 0.38, 1, 0.95, pct), 6); out.push(a.text);
      if(/الاب/.test(a.text.replace(/[أإآ]/g, 'ا')) && /الجد|الحد|الجذ/.test(a.text)) return out.join('\n');
      if(left() < 15000) break;
    }
    for(const pct of [0.055, 0.075]){
      if(left() < 12000) break;
      const b = await pass(inkCanvas(big, 0, 0, 1, 0.62, pct), 6); out.push(b.text);
      if(/الولاد|الاصدار/.test(b.text)) break;
    }
    return out.join('\n');
  }
  async function readImageBlob(blob, onStatus, budgetMs){
    const t0 = Date.now(); budgetMs = budgetMs || 75000;
    const left = () => budgetMs - (Date.now() - t0);
    const say = m => { try{ if(onStatus) onStatus(m); }catch(_){} };
    const url = URL.createObjectURL(blob);
    try{
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const asp = img.naturalWidth / img.naturalHeight;
      if(asp > 1.35 && asp < 1.9 && img.naturalWidth >= 1000){
        say('جارٍ تحميل محرك القراءة…'); await getWorker();
        const ct = await readCard(img, say, left);
        if(arCount(ct) >= 25 || /\d{4}\s*[\/\-]\s*\d{1,2}\s*[\/\-]\s*\d{1,2}/.test(ct)) return ct;
      }
      const base = bitmapToCanvas(img, 2200);
      const tries = [];
      say('جارٍ تحميل محرك القراءة…'); await getWorker();
      say('القراءة الأولى…');
      const first = await pass(base, 3); tries.push(first);
      const good = r => arCount(r.text) >= 120 && r.conf >= 55;
      if(!good(first) && left() > 12000){
        say('تحسين الصورة وإعادة القراءة…');
        const bin = grayCanvas(base, true);
        tries.push(await pass(bin, 6));
        let best = tries.reduce((a, b) => b.score > a.score ? b : a);
        if(!good(best) && left() > 12000){ say('تجربة وضع قراءة آخر…'); tries.push(await pass(bin, 11)); best = tries.reduce((a, b) => b.score > a.score ? b : a); }
        if(best.score < 40 && left() > 25000){
          for(const deg of [90, 270]){ if(left() < 12000) break; say('تجربة تدوير الصورة ' + deg + '°…'); const r = await pass(rotCanvas(bin, deg), 6); tries.push(r); if(r.score > best.score) best = r; if(good(best)) break; }
        }
      }
      try{ const w = await getWorker(); await w.setParameters({tessedit_pageseg_mode: '3'}); }catch(e){}
      tries.sort((a, b) => b.score - a.score);
      const best = tries[0], second = tries[1];
      return (second && second.score > best.score * 0.5) ? best.text + '\n' + second.text : best.text;
    } finally { URL.revokeObjectURL(url); }
  }
  async function readPdfBlob(blob){
    if(!window.pdfjsLib) await loadScript(BASE + 'pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(BASE + 'pdf.worker.min.js', location.href).href;
    const doc = await pdfjsLib.getDocument({data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false}).promise;
    const n = Math.min(doc.numPages, 40); let out = [], method = 'text';
    for(let i = 1; i <= n; i++){
      const page = await doc.getPage(i);
      let txt = '';
      try{ const tc = await page.getTextContent(); txt = tc.items.map(x => x.str).join(' ').trim(); }catch(e){}
      if(txt.replace(/\s/g, '').length < 40){
        const vp = page.getViewport({scale: 2.2}); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await page.render({canvasContext: g, viewport: vp}).promise;
        txt = await ocrImage(c); method = 'ocr';
      }
      out.push(txt);
    }
    return {text: out.join('\n\n'), pages: doc.numPages, method};
  }
  async function processBlob(blob, mime, name, onStatus){
    const isPdf = /pdf/i.test(mime || '') || /\.pdf$/i.test(name || '');
    if(isPdf){ const r = await readPdfBlob(blob); return {text: r.text, pages: r.pages, method: r.method}; }
    if(/^image\//i.test(mime || '') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(name || '')) return {text: await readImageBlob(blob, onStatus), pages: 1, method: 'ocr'};
    return null;
  }
  // الطلب من العملية الرئيسية: {id, b64, mime, name} ← {text, pages, method}
  window.ocrHost.onJob(async job => {
    try{
      const bin = atob(job.b64), u8 = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const blob = new Blob([u8], {type: job.mime || ''});
      if(/\.txt$/i.test(job.name || '') || /^text\//.test(job.mime || '')) return window.ocrHost.done(job.id, {text: await blob.text(), method: 'text'});
      const r = await processBlob(blob, job.mime || blob.type, job.name, m => window.ocrHost.status(job.id, m));
      window.ocrHost.done(job.id, r || {text: '', pages: 0, method: 'none'});
    }catch(e){ window.ocrHost.done(job.id, null, String(e && e.message || e)); }
  });
  window.ocrHost.ready();
})();
