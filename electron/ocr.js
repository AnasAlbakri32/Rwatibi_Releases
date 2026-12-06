// قراءة المرفقات آلياً (OCR): نافذة مخفية تُفتح عند أول طلب وتُغلق بعد دقيقتين من الخمول (لا تبقى بالذاكرة)
const { BrowserWindow, ipcMain, protocol, net } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
let ROOT = '', win = null, ready = null, idle = null, seq = 0;
const jobs = new Map();
// بروتوكول داخلي للنافذة المخفية فقط (يحتاجه محرك القراءة لتحميل ملفاته)
function register() { protocol.registerSchemesAsPrivileged([{ scheme: 'rwbocr', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]); }
function init(root) {
  ROOT = root;
  const base = path.join(ROOT, 'dist', 'ocr');
  protocol.handle('rwbocr', req => {
    const p = path.normalize(path.join(base, decodeURIComponent(new URL(req.url).pathname)));
    if (!p.startsWith(base)) return new Response('', { status: 403 });
    return net.fetch(pathToFileURL(p).toString());
  });
  ipcMain.on('ocr-ready', () => { if (ready) ready.ok(); });
  ipcMain.on('ocr-done', (_e, { id, res, err }) => { const j = jobs.get(id); if (!j) return; jobs.delete(id); err ? j.no(new Error(err)) : j.ok(res); arm(); });
  ipcMain.on('ocr-status', () => {});
}
function arm() { clearTimeout(idle); if (!jobs.size) idle = setTimeout(close, 120000); }
function close() { if (win) { try { win.destroy(); } catch (_) {} } win = null; ready = null; }
function start() {
  if (ready) return ready.p;
  let ok, no; const p = new Promise((a, b) => { ok = a; no = b; }); ready = { p, ok, no };
  win = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, 'ocr-preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  win.on('closed', () => { win = null; ready = null; for (const [id, j] of jobs) { jobs.delete(id); j.no(new Error('توقف قارئ المرفقات')); } });
  win.loadURL('rwbocr://app/ocr.html').catch(e => no(e));
  setTimeout(() => no(new Error('تعذّر تشغيل قارئ المرفقات')), 30000);
  return p;
}
async function read({ b64, mime, name }) {
  clearTimeout(idle);
  await start();
  const id = ++seq;
  return new Promise((ok, no) => {
    jobs.set(id, { ok, no });
    win.webContents.send('ocr-job', { id, b64, mime, name });
    setTimeout(() => { if (jobs.has(id)) { jobs.delete(id); no(new Error('استغرقت القراءة وقتاً أطول من المسموح')); arm(); } }, 180000);
  });
}
module.exports = { register, init, read };
