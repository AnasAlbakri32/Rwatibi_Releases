// شاشة البداية: تفحص البرنامج وتهيّئه قبل فتح النافذة الرئيسية
// الخطوات حقيقية: سلامة الملفات (مقارنة ببيان التحديث)، مجلد البيانات، القاعدة وسلامتها، الدليل المحاسبي، بصمة الجهاز، مطابقة التفعيل، حارس الساعة، تهيئة الواجهة
// لا تمنع التشغيل أبداً: أي خلل يُعرض في الشاشة، وبوابة البرنامج تتولى معالجته بعدها
const { BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const SC = require('./splashcfg');
const UP = require('./updater');

const STEPS = [
  ['files', 'فحص سلامة ملفات البرنامج'], ['data', 'تهيئة مجلد البيانات'], ['db', 'فتح قاعدة البيانات وفحص سلامتها'], ['seed', 'تهيئة الدليل المحاسبي'],
  ['hw', 'قراءة بصمة الجهاز'], ['lic', 'مطابقة رمز التفعيل مع الجهاز'], ['clock', 'فحص تاريخ الجهاز ووقته'], ['upd', 'البحث عن تحديث للبرنامج'], ['ui', 'تهيئة الواجهة'],
];
const wait = ms => new Promise(r => setTimeout(r, ms));
const TERM = { '1m': 'شهر', '3m': 'ثلاثة أشهر', '6m': 'ستة أشهر', '1y': 'سنة', lifetime: 'دائم' };

async function checkFiles(ROOT, VERSION) {
  const mf = path.join(ROOT, 'update_manifest.json');
  if (!fs.existsSync(mf)) {
    const must = ['dist/index.html', 'dist/legacy/js/calc.js', 'electron/main.js', 'shared/calc.js', 'shared/data/accounts.json'];
    const miss = must.filter(f => !fs.existsSync(path.join(ROOT, f)));
    return miss.length ? ['bad', `ملفات أساسية مفقودة: ${miss.length}`] : ['ok', 'الملفات الأساسية موجودة'];
  }
  let m; try { m = JSON.parse(fs.readFileSync(mf, 'utf8')); } catch (_) { return ['warn', 'بيان الملفات تالف']; }
  const list = Object.entries(m.files || {}).filter(([k]) => !/^dist\/ocr\//.test(k) || /\.js$/.test(k));
  let bad = 0, missing = 0;
  for (const [k, v] of list) {
    try { const b = await fs.promises.readFile(path.join(ROOT, k)); if (crypto.createHash('sha256').update(b).digest('hex') !== v.sha256) bad++; }
    catch (_) { missing++; }
  }
  if (missing) return ['bad', `${missing} ملفاً مفقوداً — أعد تثبيت التحديث`];
  if (bad) return ['warn', `${bad} ملفاً معدّلاً عن النسخة ${m.version}`];
  return ['ok', `${list.length} ملفاً مطابقاً للإصدار ${m.version === VERSION ? VERSION : m.version}`];
}

function makeWindow(ROOT, VERSION, cfg) {
  const k = SC.SIZE[cfg.size] || 1;
  const sp = new BrowserWindow({
    width: Math.round(760 * k), height: Math.round(440 * k), frame: false, transparent: true, resizable: false, movable: true, show: false, skipTaskbar: false, title: 'رواتبي',
    backgroundColor: '#00000000', icon: path.join(ROOT, 'dist', 'icon.ico'), center: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  const shown = new Promise(r => { sp.once('ready-to-show', () => { sp.show(); r(); }); setTimeout(r, 2500); });
  sp.loadFile(path.join(__dirname, 'splash.html'), { query: { v: VERSION, c: JSON.stringify({ ...cfg, P: SC.PRESETS[cfg.preset], zoom: k }) } }).catch(() => {});
  return { sp, shown };
}

// معاينة الإعدادات الحالية بخطوات وهمية (من شاشة إعدادات البرنامج)
async function preview(ROOT, VERSION, cfg) {
  const { sp, shown } = makeWindow(ROOT, VERSION, cfg);
  const send = ev => { if (!sp.isDestroyed()) sp.webContents.executeJavaScript(`window.S && window.S(${JSON.stringify(ev)})`).catch(() => {}); };
  await shown; await wait(250);
  const demo = [['files', 'ok', '199 ملفاً مطابقاً'], ['data', 'ok', '…\\data'], ['db', 'ok', 'سليمة (3.2 م.ب)'], ['seed', 'ok', '412 حساباً في الدليل'], ['hw', 'ok', 'A1B2-••••-••••-C3D4'], ['lic', 'warn', 'نسخة تجريبية — المتبقي 30 يوماً'], ['clock', 'ok', 'التاريخ والوقت سليمان'], ['upd', 'ok', 'أنت على أحدث إصدار'], ['ui', 'ok', 'جاهز خلال 1.2 ثانية']];
  for (const [id, st, d] of demo) { send({ id, st: 'run' }); await wait(SC.DELAY[cfg.speed] + 140); if (id === 'hw') send({ fp: 'a1b2c3d4e5f6a7b8' }); send({ id, st, d }); }
  send({ done: true }); await wait(SC.HOLD[cfg.speed] + 600);
  if (!sp.isDestroyed()) sp.destroy();
}

async function run({ ROOT, DATA, DB_FILE, VERSION, S, L, openDb, createWindow }) {
  const cfg = SC.get();
  const { sp, shown } = makeWindow(ROOT, VERSION, cfg);
  const send = ev => { if (!sp.isDestroyed()) sp.webContents.executeJavaScript(`window.S && window.S(${JSON.stringify(ev)})`).catch(() => {}); };
  await shown; await wait(250);

  let main = null, mainReady = null;
  const t0 = Date.now();
  const step = async (id, fn) => {
    const s = Date.now(); send({ id, st: 'run' });
    let r; try { r = await fn(); } catch (e) { r = ['bad', e.message]; }
    const left = SC.DELAY[cfg.speed] - (Date.now() - s); if (left > 0) await wait(left);
    send({ id, st: r[0], d: r[1] }); return r;
  };

  await step('files', () => checkFiles(ROOT, VERSION));
  await step('data', () => {
    fs.mkdirSync(DATA, { recursive: true });
    const t = path.join(DATA, '.rwb_write_test'); fs.writeFileSync(t, '1'); fs.unlinkSync(t);
    return ['ok', DATA.length > 46 ? '…' + DATA.slice(-45) : DATA];
  });
  const hasDb = fs.existsSync(DB_FILE);
  await step('db', () => {
    if (!hasDb) return ['warn', 'لا توجد قاعدة بيانات بعد — ستُطلب بعد قليل'];
    openDb();
    const okq = S.quickCheck();
    const mb = (fs.statSync(DB_FILE).size / 1048576).toFixed(1);
    return okq ? ['ok', `سليمة (${mb} م.ب)`] : ['bad', 'القاعدة تحتاج إلى فحص — استعد نسخة احتياطية'];
  });
  // النافذة الرئيسية تبدأ التحميل بالخلفية بعد فتح القاعدة
  main = createWindow();
  mainReady = new Promise(r => { main.once('ready-to-show', r); setTimeout(r, 15000); });
  await step('seed', () => {
    if (!S.isOpen()) return ['skip', 'بانتظار قاعدة البيانات'];
    const n = S.count('accounts'); return n ? ['ok', `${n} حساباً في الدليل`] : ['warn', 'الدليل المحاسبي فارغ'];
  });
  let guid = '';
  await step('hw', async () => {
    await L.loadHw(); guid = L.machineGuid();
    send({ fp: guid });
    return ['ok', String(guid).toUpperCase().slice(0, 4) + '-••••-••••-' + String(guid).toUpperCase().slice(-4)];
  });
  await step('lic', () => {
    if (!S.isOpen()) return ['skip', 'يُفحص بعد إنشاء القاعدة'];
    const s = L.fresh();
    if (s.mismatch) return ['bad', 'رمز التفعيل المسجّل لا يطابق هذا الجهاز'];
    if (s.mode === 'licensed') return ['ok', `مطابق — مرخّص لـ ${s.org}${s.expires ? ' لغاية ' + s.expires.replace(/-/g, '/') : ' (' + (TERM[s.kind] || 'دائم') + ')'}`];
    if (s.mode === 'trial') return ['warn', `نسخة تجريبية — المتبقي ${s.trial_remaining} يوماً`];
    if (s.mode === 'expired') return ['bad', 'انتهت مدة التفعيل'];
    return ['bad', 'انتهت الفترة التجريبية — يلزم رمز تفعيل'];
  });
  await step('clock', () => {
    if (!S.isOpen()) return ['skip', '—'];
    const c = L.clockCheck(); return c.tampered ? ['bad', 'التاريخ مختلف عن آخر تشغيل — سيُطلب التحقق عبر الإنترنت'] : ['ok', 'التاريخ والوقت سليمان'];
  });
  await step('upd', async () => {
    // بلا اتصال أو بطء: لا يمنع التشغيل (مهلة 7 ثوانٍ)
    const r = await Promise.race([UP.check(), wait(7000).then(() => null)]).catch(() => null);
    if (!r || !r.ok) return ['skip', 'تعذّر الفحص — لا اتصال بالإنترنت'];
    if (r.latest && r.changed.length && !r.skipped) return ['warn', `تحديث متاح: الإصدار ${r.latest} — من «التحديث» في الإعدادات`];
    return ['ok', 'أنت على أحدث إصدار'];
  });
  await step('ui', async () => { await mainReady; return ['ok', `جاهز خلال ${((Date.now() - t0) / 1000).toFixed(1)} ثانية`]; });

  send({ done: true }); await wait(SC.HOLD[cfg.speed]);
  if (main && !main.isDestroyed()) { main.maximize(); main.show(); main.focus(); }
  await wait(120);
  if (!sp.isDestroyed()) sp.destroy();
}

module.exports = { run, preview, STEPS };
