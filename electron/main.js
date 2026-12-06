// العملية الرئيسية: نافذة وحدة، بدون سيرفر ولا منفذ، والواجهة تطلب البيانات برسائل داخلية
const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');
const S = require('./db/store');
const L = require('./db/license');
const NT = require('./db/nettime');
// الساعة: أولاً التحقق عبر الإنترنت (غير متصل/وقت مختلف)، ثم حارس الساعة المحلي أثناء التشغيل
// الإنترنت مطلوب فقط عند الاشتباه بالتلاعب: يُقارَن وقت الجهاز بالوقت الحقيقي، فإن تطابق يُلغى الإنذار ويعمل البرنامج
const clk = () => { const c = L.clockCheck(); if (!c.tampered) return c; const n = NT.status(); return { ...c, reason: n.online ? (n.ok ? '' : 'mismatch') : 'offline', real: n.real, local: Date.now() }; };
async function clockVerify() { if (S.isOpen() && L.clockCheck().tampered) { const n = await NT.ensure(true); if (n.ok) L.clockTrust(); } }
const A = require('./db/auth');
const D = require('./db/domain');
const OCR = require('./ocr');
const SY = require('./db/system');
const RM = require('./db/remote');
const UP = require('./updater');

const VERSION = require('../package.json').version;
const ROOT = path.join(__dirname, '..');
// النسخة المجمّعة: البيانات بمجلد data جنب رواتبي.exe، وإذا ما موجود وكان البرنامج داخل مجلد فيه data (مجلد التطوير) يستعمله
const EXE_DIR = path.dirname(process.execPath);
const DATA = !app.isPackaged ? path.join(ROOT, 'data') : fs.existsSync(path.join(EXE_DIR, 'data')) || !fs.existsSync(path.join(EXE_DIR, '..', 'data', 'payroll.db')) ? path.join(EXE_DIR, 'data') : path.join(EXE_DIR, '..', 'data');
const SC = require('./splashcfg');
const DB_FILE = path.join(DATA, 'payroll.db');

if (!app.requestSingleInstanceLock()) { app.quit(); return; }
OCR.register();
let win = null;
const st = { user: null, token: null, program: 'perm' };

const { ns, nsKey, H: DH } = require('./db/api')(st, ROOT);

// الدليل المحاسبي: إن كان جدول الحسابات فارغاً يُملأ من الدليل المعتمد (seed_accounts_if_empty بالبرنامج السابق) — منه حسابات 31 للموازنة والقيود
function seedAccounts() {
  try { if (S.count('accounts') > 0) return; const f = path.join(ROOT, 'shared', 'data', 'accounts.json'); if (!fs.existsSync(f)) return;
    S.putMany('accounts', JSON.parse(fs.readFileSync(f, 'utf8'))); } catch (e) { console.error('seed accounts', e.message); }
}
function openDb() { fs.mkdirSync(DATA, { recursive: true }); S.open(DB_FILE); RM.apply(); seedAccounts(); }
const mgr = () => { if (!st.user || st.user.role !== 'manager') { const e = new Error('هذا الإجراء للمدير فقط'); throw e; } };

// نسخ قاعدة قديمة: ننسخ الملف (والـ wal) لمكان مؤقت ثم VACUUM INTO — الأصل ما ينلمس
function importDb(src) {
  const tmp = path.join(app.getPath('temp'), 'rwb_import_' + Date.now());
  fs.mkdirSync(tmp, { recursive: true });
  const t = path.join(tmp, 'payroll.db');
  fs.copyFileSync(src, t);
  if (fs.existsSync(src + '-wal')) fs.copyFileSync(src + '-wal', t + '-wal');
  fs.mkdirSync(DATA, { recursive: true });
  const d = new DatabaseSync(t);
  const ok = d.prepare("SELECT count(*) c FROM sqlite_master WHERE name='store'").get().c === 1;
  if (ok) d.exec(`VACUUM INTO '${DB_FILE.replace(/'/g, "''")}'`);
  d.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!ok) throw new Error('هذا الملف ليس قاعدة بيانات رواتبي');
  openDb();
}

// ---------- الطلبات من الواجهة ----------
const open = new Set(['win.fullscreen', 'app.boot', 'app.quit', 'db.import', 'db.create', 'license.status', 'license.activate', 'license.remote', 'auth.login', 'auth.restore', 'auth.setup']);
const clockOpen = new Set(['app.boot', 'app.quit', 'license.status']);
const needLicense = m => /^(xp|mf|prep|store|imp|rep|cert|aud|ret|ct|dw|att|rf|ocr|ev|stats|calc|emp|promo|titles|scale|tax|pay|adv|chg|trash|budget|pset|bank|domic|jr|enc|file|burn|drives|print)\./.test(m);

const H = {
  'app.boot': async () => {
    const hasDb = S.isOpen();
    if (hasDb) await L.loadHw();
    if (hasDb) await clockVerify();
    return { version: VERSION, hasDb, users: hasDb ? S.count('users') : 0, clock: hasDb ? clk() : null };
  },
  'app.quit': () => { app.quit(); },
  'db.import': async () => {
    const r = await dialog.showOpenDialog(win, { title: 'اختيار ملف قاعدة البيانات', filters: [{ name: 'قاعدة رواتبي', extensions: ['db'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    importDb(r.filePaths[0]); return { ok: true };
  },
  'db.create': () => { openDb(); return { ok: true }; },
  'license.status': async () => { await L.loadHw(); await clockVerify(); RM.poke(); const machine = L.machineGuid(); return { ...L.fresh(), machine, qr: JSON.stringify({ v: 1, m: machine, ...L.deviceInfo() }), clock: clk(), remote: RM.effective() }; },
  'license.remote': () => RM.actPoll().catch(() => ({ ok: false })),
  'license.activate': async ({ key }) => { await L.loadHw(); const r = L.activate(key); if (r.ok) RM.report(true); return r; },
  'auth.setup': a => A.setupManager(a),
  'auth.login': async a => { const r = await A.login(a); if (r.ok) { st.user = r.user; st.token = r.token; } return r; },
  'auth.restore': ({ token }) => { const u = A.restore(token); if (u) { st.user = u; st.token = token; } return u; },
  'auth.logout': () => { A.logout(st.user, st.token); st.user = null; st.token = null; return true; },
  'auth.me': () => st.user,
  'program.set': ({ program }) => { st.program = ['perm', 'contract', 'daily'].includes(program) ? program : 'perm'; if (L.state().ok) D.ensureSeals(); return st.program; },
  ...DH,
  // الملفات: «حفظ باسم» أو الكتابة مباشرة بقرص/مجلد (للمدير)، القراءة للتحقق، الأقراص، الحرق، والطباعة
  'file.save': async a => {
    if (a.dir) return DH['file.save'](a);
    const ext = path.extname(a.name).slice(1);
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), a.name), filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : [] });
    if (r.canceled || !r.filePath) return { canceled: true };
    fs.writeFileSync(r.filePath, Buffer.from(a.b64, 'base64')); return { path: r.filePath };
  },
  'file.pickDir': async ({ title }) => { const r = await dialog.showOpenDialog(win, { title: title || 'اختيار مجلد', properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; },
  'splash.get': () => ({ cfg: SC.get(), presets: Object.fromEntries(Object.entries(SC.PRESETS).map(([k, v]) => [k, v])), def: SC.DEF }),
  'splash.set': a => SC.set(a),
  'splash.reset': () => SC.reset(),
  'splash.preview': async a => { await require('./splash').preview(ROOT, VERSION, a && a.cfg ? SC.clean(a.cfg) : SC.get()); return true; },
  'print.open': ({ html, title, auto }) => { openPrint(html, title, auto); return true; },
  'ocr.read': a => OCR.read(a),
  'win.fullscreen': () => { if (win) win.setFullScreen(!win.isFullScreen()); return true; },
  // التحديث (للمدير)
  'upd.check': () => { mgr(); return UP.check(); }, 'upd.start': () => { mgr(); return UP.start(); }, 'upd.progress': () => UP.progress(),
  'upd.skip': a => { mgr(); return UP.skip(a); }, 'upd.config': a => { mgr(); return UP.config(a); },
  'upd.restart': () => { setTimeout(() => { app.relaunch(); app.quit(); }, 400); return true; },
  // النسخ الاحتياطي والاستعادة ومجلد المرفقات (نوافذ اختيار الملفات والمجلدات)
  'sys.backupSettings': a => { SY.saveBackupSettings(a); armBackup(); return true; },
  'sys.chooseBackupFolder': async () => { const r = await dialog.showOpenDialog(win, { title: 'اختيار مجلد النسخ الاحتياطي', properties: ['openDirectory', 'createDirectory'] }); if (r.canceled || !r.filePaths[0]) return null; SY.saveBackupSettings({ folder: r.filePaths[0] }); return r.filePaths[0]; },
  'sys.chooseAttFolder': async () => { const r = await dialog.showOpenDialog(win, { title: 'اختيار مجلد المرفقات', properties: ['openDirectory', 'createDirectory'] }); if (r.canceled || !r.filePaths[0]) return null; return SY.setAttFolder(r.filePaths[0]); },
  'sys.saveAs': async ({ files }) => {
    const d = new Date(), p = n => String(n).padStart(2, '0'), name = `rawatbi_backup_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.json`;
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, JSON.stringify(SY.exportAll(!!files), null, files ? 0 : 1)); return r.filePath;
  },
  'sys.restore': async () => {
    const r = await dialog.showOpenDialog(win, { title: 'استعادة نسخة احتياطية', filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    let data; try { data = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch (_) { throw new Error('ملف النسخة الاحتياطية غير صالح'); }
    const res = SY.importAll(data); armBackup();
    st.user = null; st.token = null;   // تُستعاد الجلسة عند إعادة التحميل إن كانت صالحة في النسخة المستعادة، وإلا تظهر شاشة الدخول
    setTimeout(() => { try { if (win && !win.isDestroyed()) win.webContents.reloadIgnoringCache(); } catch (_) {} }, 700);
    return res;
  },
  'sys.rawDump': async ({ password }) => {
    await SY.checkPw(password, A.verify);
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), `raw_dump_${new Date().toISOString().slice(0, 10)}.json`), filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, JSON.stringify(SY.rawDump(), null, 2)); return r.filePath;
  },
  'sys.wipe': async ({ password }) => { if (S.count('users') > 0) await SY.checkPw(password, A.verify); SY.wipe(); st.user = null; st.token = null; armBackup(); return true; },
};

// نافذة معاينة الطباعة: تعرض التقرير بورقة بيضاء، ومنها طباعة أو حفظ PDF
const PRINTS = new Map();
function openPrint(html, title, auto) {
  const w = new BrowserWindow({ width: /@page\s*\{[^}]*landscape/i.test(html || '') ? 1240 : 980, height: 860, parent: win, show: false, title: title || 'طباعة', backgroundColor: '#e9ecef', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'print-preload.js'), contextIsolation: true, sandbox: true } });
  const id = w.webContents.id;
  let logo = ''; try { logo = S.isOpen() ? (S.setting('app_logo') || '') : ''; } catch (_) {}
  PRINTS.set(id, { html, title: title || 'تقرير', logo, auto: !!auto });
  w.once('ready-to-show', () => w.show());
  w.on('closed', () => PRINTS.delete(id));
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.loadFile(path.join(ROOT, 'dist', 'legacy', 'print.html'));
}
ipcMain.handle('print', async (e, op) => {
  const p = PRINTS.get(e.sender.id), w = BrowserWindow.fromWebContents(e.sender); if (!p) return null;
  if (op === 'get') return p;
  if (op === 'print') return new Promise(res => e.sender.print({ printBackground: true }, ok => res(ok)));
  if (op === 'pdf') {
    const r = await dialog.showSaveDialog(w, { defaultPath: path.join(app.getPath('documents'), p.title.replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return false;
    fs.writeFileSync(r.filePath, await e.sender.printToPDF({ printBackground: true, pageSize: 'A4', preferCSSPageSize: true, margins: { marginType: 'default' } })); return r.filePath;
  }
});

ipcMain.handle('rpc', async (_e, method, args) => {
  try {
    const fn = H[method];
    if (!fn) throw new Error('unknown');
    if (!open.has(method) && method !== 'auth.logout' && !S.isOpen()) return { __err: 'no_db' };
    if (S.isOpen() && !clockOpen.has(method) && clk().tampered) return { __err: 'clock_tampered' };
    if (!open.has(method) && !st.user && S.count('users') > 0) return { __err: 'unauthorized' };
    if (needLicense(method) && !L.state().ok) return { __err: 'license_required' };
    if (S.isOpen()) RM.poke();   // أوامر المطوّر عن بعد: فحص عند الاستعمال فقط
    return { ok: await fn(args || {}) };
  } catch (e) { return { __err: 'fail', msg: e.message }; }
});

function createWindow(deferShow) {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 980, minHeight: 640, show: false, title: 'رواتبي',
    backgroundColor: '#FAF9F6', icon: path.join(ROOT, 'dist', 'icon.ico'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  if (!deferShow) win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.loadFile(path.join(ROOT, 'dist', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('closed', () => { win = null; });
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  SC.init(DATA); L.init(DATA); require('./db/attach').init(DATA); OCR.init(ROOT); SY.init(DATA); UP.init(ROOT, DATA, VERSION); require('./db/payreport').init(ROOT);
  D.init({ st, ns, nsKey, ROOT, verifyPassword: A.verify });
  if (process.env.RWB_NOSPLASH) {   // التشغيل الآلي للاختبارات: بلا شاشة بداية
    if (fs.existsSync(DB_FILE)) openDb();
    L.loadHw(); createWindow(); armBackup(); return;
  }
  require('./splash').run({ ROOT, DATA, DB_FILE, VERSION, S, L, openDb, createWindow: () => { createWindow(true); return win; } }).then(() => armBackup());
});
app.on('window-all-closed', () => app.quit());
// النسخ الاحتياطي التلقائي: مؤقت يعمل فقط إذا فعّله المستخدم، ونسخة قبل الإغلاق (افتراضياً مفعّلة)
let bkTimer = null;
function armBackup() {
  clearInterval(bkTimer); bkTimer = null;
  try { if (S.isOpen() && S.setting('backup_auto_enabled', false)) bkTimer = setInterval(() => { try { if (SY.autoDue()) SY.backupNow(); } catch (_) {} }, 60000); } catch (_) {}
}
let exitDone = false;
app.on('before-quit', () => { if (exitDone) return; exitDone = true; try { if (S.isOpen() && S.count('users') > 0 && S.setting('backup_on_exit', true) !== false) SY.backupNow(); } catch (_) {} });
