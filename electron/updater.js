// تحديث البرنامج من مستودع GitHub عام دون أي مفتاح (الملفات في جذر المستودع ومعها update_manifest.json): مقارنة بصمة SHA-256 لكل ملف،
// تنزيل المتغيّر فقط والتحقق منه، نسخة احتياطية من الملفات القديمة، ثم إعادة تشغيل البرنامج. البيانات لا تُمس.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const S = require('./db/store');
const R = require('./db/remote');
const UPDATE_REPO = 'AnasAlbakri32/Rwatibi_Releases', OLD_REPO = 'AnasAlbakri32/Rwatibi_Desktop';
// مصدر التحديث: المستودع المحقون عن بعد أو المعدّل من المستخدم، وإلا مستودع البرنامج (لا مستودع البرنامج السابق)
const ucfg = () => { const c = { ...R.cfg() }; if (!c.hidden && [R.DEFAULT_REPO, OLD_REPO].some(x => x.toLowerCase() === String(c.repo).toLowerCase())) { c.repo = UPDATE_REPO; c.token = ''; } return c; };
const isRel = c => String(c.repo).toLowerCase() === UPDATE_REPO.toLowerCase();
const at = (c, rel) => (String(c.repo).toLowerCase() === R.DEFAULT_REPO.toLowerCase() ? 'rawatbi_desktop/' : 'app/') + rel;
// مستودع عام: قراءة مباشرة من raw دون API ولا مفتاح (تخزين مؤقت لدقائق: عدم تطابق البصمة يوقف التحديث ويُعاد لاحقاً)
async function relGet(c, rel, raw) {
  const r = await fetch(`https://raw.githubusercontent.com/${c.repo}/main/${rel.split('/').map(encodeURIComponent).join('/')}`, { headers: { 'User-Agent': 'Rawatibi-Updater' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('http_' + r.status);
  return raw ? Buffer.from(await r.arrayBuffer()) : r.text();
}
const get = (c, rel, raw) => isRel(c) ? relGet(c, rel, raw) : R.gh({ ...c, _retried: true }, at(c, rel), raw);
const OK = rel => !rel.includes('..') && !rel.startsWith('/') && !rel.includes('\\') && (rel === 'package.json' || /^(dist|electron|shared)\//.test(rel));
let ROOT = '', DATA = '', VERSION = '';
const init = (root, data, version) => { ROOT = root; DATA = data; VERSION = version; };
const local = rel => { const p = path.join(ROOT, ...rel.split('/')); return fs.existsSync(p) ? crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') : null; };
// مستودع التحديث الافتراضي لا يُعرض في الواجهة
const isDef = r => [UPDATE_REPO, OLD_REPO, R.DEFAULT_REPO].some(x => x.toLowerCase() === String(r || '').toLowerCase());
const scrub = v => String(v == null ? '' : v).replace(/[\w.-]+\/Rwatibi_[\w.-]+/gi, '…');
const cfgPub = c => ({ repo: c.hidden || isDef(c.repo) ? '' : c.repo, has_token: !!c.token, hidden: c.hidden });
async function manifest(c) { return JSON.parse(await get(c, 'update_manifest.json')); }
async function check() {
  const c = ucfg();
  let man; try { man = await manifest(c); } catch (e) { return { ok: false, error: 'fetch_failed', detail: scrub(e.message), ...cfgPub(c) }; }
  const changed = []; let total = 0;
  for (const [rel, inf] of Object.entries(man.files || {})) { if (!OK(rel)) continue; const h = local(rel); if (h !== inf.sha256) { changed.push({ path: rel, size: Number(inf.size || 0), new: h === null }); total += Number(inf.size || 0); } }
  const ver = String(man.version || '');
  return { ok: true, current: VERSION, latest: ver, notes: (Array.isArray(man.notes) ? man.notes : []).slice(0, 30).map(x => String(x).slice(0, 300)), changed, total_size: total, skipped: !!(ver && ver === c.skipped), ...cfgPub(c) };
}
const JOB = { state: 'idle' };
function start() {
  if (['checking', 'downloading', 'installing'].includes(JOB.state)) return { ok: true, running: true };
  Object.keys(JOB).forEach(k => delete JOB[k]); Object.assign(JOB, { state: 'checking', t_start: Date.now() });
  run().then(r => Object.assign(JOB, { state: r.ok ? 'done' : 'error', result: r }), e => Object.assign(JOB, { state: 'error', result: { ok: false, error: 'update_failed', detail: scrub(e.message) } }));
  return { ok: true };
}
async function run() {
  const c = ucfg(), chk = await check(); if (!chk.ok) return chk;
  const man = await manifest(c), total = chk.changed.reduce((s, x) => s + x.size, 0), staged = [];
  Object.assign(JOB, { state: 'downloading', total_bytes: total, done_bytes: 0, files_total: chk.changed.length, files_done: 0, file: '' });
  for (const x of chk.changed) {
    JOB.file = x.path;
    const data = await get(c, x.path, true);
    if (crypto.createHash('sha256').update(data).digest('hex') !== man.files[x.path].sha256) return { ok: false, error: 'hash_mismatch', path: x.path };
    staged.push([x.path, data]); JOB.done_bytes += data.length; JOB.files_done = staged.length;
  }
  JOB.state = 'installing';
  const d = new Date(), p = n => String(n).padStart(2, '0'), bk = path.join(DATA, 'update_backup', `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`);
  for (const [rel, data] of staged) {
    const dst = path.join(ROOT, ...rel.split('/'));
    if (fs.existsSync(dst)) { const b = path.join(bk, ...rel.split('/')); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(dst, b); }
    fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst + '.upd_tmp', data); fs.renameSync(dst + '.upd_tmp', dst);
  }
  const cur = S.get('cloud_links', '_update') || {}; cur.skipped = ''; cur.applied_at = new Date().toISOString(); S.putRaw('cloud_links', '_update', cur);
  return { ok: true, updated: staged.map(x => x[0]), latest: chk.latest };
}
const progress = () => ({ ...JOB, result: JOB.result, now: Date.now() });
function skip({ version }) { const cur = S.get('cloud_links', '_update') || {}; cur.skipped = String(version || ''); S.putRaw('cloud_links', '_update', cur); return true; }
function config({ repo, token, clear_token }) {
  if (R.cfg().hidden) return true;
  const cur = S.get('cloud_links', '_update') || {};
  if (repo !== undefined && String(repo).trim()) cur.repo = String(repo).trim();
  if (token) cur.token = R.cleanTok(token);
  if (clear_token) cur.token = '';
  S.putRaw('cloud_links', '_update', cur); return true;
}
module.exports = { init, check, start, progress, skip, config };
