// إعدادات البرنامج: بيانات الجهة والشعار، النسخ الاحتياطي والاستعادة، مجلد المرفقات وإعادة ربطها، التفريغ الشامل وتفريغ القاعدة
// نفس server.py بالبرنامج السابق (_export_all_data / _import_all_data / _write_auto_backup / _attachments_relink / _wipe_all_data)
const fs = require('fs'), path = require('path');
const S = require('./store');
const Dm = require('./domain');
const AT = require('./attach');
let L, DATA = '';
const lib = () => (L = L || Dm.lib());
const init = d => { DATA = d; };
const EXCL = new Set(['sessions', 'license_meta', 'clock_guard', 'chat_messages']);
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
const localIso = () => { const d = new Date(), p = (n, w = 2) => String(n).padStart(w, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}000`; };   // مثل datetime.now().isoformat()
const fail = m => { const e = new Error(m); e.user = true; throw e; };
const mgrOnly = () => { if (!lib().st.user || lib().st.user.role !== 'manager') fail('هذا الإجراء للمدير فقط'); };

// ---------- بيانات الجهة ----------
const backupFolder = () => S.setting('backup_folder') || path.join(DATA, 'backups');
const attFolder = () => S.setting('attachments_folder') || path.join(DATA, 'attachments');
function info() {
  lib().need('view');
  const meta = S.get('license_meta', 'backup_meta') || {};
  return { org: S.setting('org_name') || '', directorate: S.setting('directorate_name') || '', region: S.setting('accounting_region') || '', logo: S.setting('app_logo') || '',
    backup: { folder: backupFolder(), interval: S.setting('backup_interval_minutes', 60), auto: !!S.setting('backup_auto_enabled', false), onExit: S.setting('backup_on_exit', true) !== false,
      last: meta.last_backup_at || '', lastFile: meta.last_backup_file || '' },
    attFolder: attFolder(), isManager: !!(lib().st.user && lib().st.user.role === 'manager') };
}
function saveOrg({ org, directorate, region }) {
  const { put, log } = lib();
  if (!lib().can('payroll', 'edit')) fail('لا تملك صلاحية لهذا الإجراء');
  S.tx(() => {
    put('settings', { key: 'org_name', value: String(org || '').trim() });
    put('settings', { key: 'directorate_name', value: String(directorate || '').trim() });
    put('settings', { key: 'accounting_region', value: String(region || '').trim() });
    log('update', 'settings', 'program_settings', 'إعدادات البرنامج');
  });
  return true;
}
function setLogo({ value }) { if (!lib().can('payroll', 'edit')) fail('لا تملك صلاحية لهذا الإجراء'); lib().put('settings', { key: 'app_logo', value: value || '' }); return true; }

// ---------- النسخ الاحتياطي ----------
function exportAll(withFiles) {
  const tables = {};
  for (const r of S.sql('SELECT table_name, key, data FROM store')) { if (EXCL.has(r.table_name)) continue; (tables[r.table_name] = tables[r.table_name] || {})[r.key] = JSON.parse(r.data); }
  const counters = {}; for (const r of S.sql('SELECT table_name, next_id FROM counters')) counters[r.table_name] = r.next_id;
  const res = { exported_at: localIso(), app: 'رواتبي', version: 1, tables, counters };
  if (withFiles) res.attachments = exportAttachments();
  return res;
}
function exportAttachments() {
  const root = attFolder(), out = {};
  if (!fs.existsSync(root)) return out;
  const walk = d => { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, n.name); if (n.isDirectory()) walk(f); else { try { if (fs.statSync(f).size > 40 * 1024 * 1024) continue; out[path.relative(root, f).split(path.sep).join('/')] = { type: mime(f), b64: fs.readFileSync(f).toString('base64') }; } catch (_) {} } } };
  walk(root); return out;
}
const MIME = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp', '.txt': 'text/plain', '.doc': 'application/msword', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const mime = f => MIME[path.extname(f).toLowerCase()] || 'application/octet-stream';
function importAll(payload) {
  if (!payload || typeof payload !== 'object' || !payload.tables) fail('ملف النسخة الاحتياطية غير صالح');
  const tables = payload.tables || {}, counters = payload.counters || {};
  S.tx(() => {
    for (const t of Object.keys(tables)) if (!EXCL.has(t)) S.sql('DELETE FROM store WHERE table_name=?', t);
    for (const [t, rows] of Object.entries(tables)) { if (EXCL.has(t)) continue; for (const [k, v] of Object.entries(rows || {})) S.putRaw(t, k, v); }
    for (const [t, n] of Object.entries(counters)) S.sql('INSERT OR REPLACE INTO counters(table_name, next_id) VALUES(?,?)', t, n);
  });
  let n = 0;
  for (const [rel, inf] of Object.entries(payload.attachments || {})) { try { const f = AT.safePath(rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from((inf || {}).b64 || '', 'base64')); n++; } catch (_) {} }
  return { attachments: n };
}
function backupNow() {
  const folder = backupFolder();
  try {
    fs.mkdirSync(folder, { recursive: true });
    const name = 'payroll_backup_' + stamp() + '.json';
    fs.writeFileSync(path.join(folder, name), JSON.stringify(exportAll(false)));
    S.putRaw('license_meta', 'backup_meta', { last_backup_at: localIso(), last_backup_file: name });
    const old = fs.readdirSync(folder).filter(f => /^payroll_backup_\d{8}_\d{6}\.json$/.test(f)).sort();   // الاحتفاظ بآخر 60 نسخة تلقائية
    for (const f of old.slice(0, -60)) { try { fs.unlinkSync(path.join(folder, f)); } catch (_) {} }
    return { ok: true, file: name };
  } catch (e) { return { ok: false, error: e.message }; }
}
function saveBackupSettings({ folder, interval, auto, onExit }) {
  mgrOnlyOrEdit();
  if (folder) S.setSetting('backup_folder', folder);
  if (interval !== undefined) { const n = parseInt(interval, 10); if (!isNaN(n)) S.setSetting('backup_interval_minutes', Math.max(5, n)); }
  if (auto !== undefined) S.setSetting('backup_auto_enabled', !!auto);
  if (onExit !== undefined) S.setSetting('backup_on_exit', !!onExit);
  return true;
}
function mgrOnlyOrEdit() { if (!lib().can('payroll', 'edit')) fail('لا تملك صلاحية لهذا الإجراء'); }
// موعد النسخة التالية (للمؤقت في العملية الرئيسية)
function autoDue() {
  if (!S.isOpen() || !S.setting('backup_auto_enabled', false)) return false;
  let m = parseInt(S.setting('backup_interval_minutes', 60), 10); if (isNaN(m)) m = 60; m = Math.max(5, m);
  const meta = S.get('license_meta', 'backup_meta') || {};
  if (!meta.last_backup_at) return true;
  const t = Date.parse(meta.last_backup_at); return isNaN(t) || (Date.now() - t) >= m * 60000;
}

// ---------- المرفقات: إعادة الربط بعد نقل المجلد ----------
function relink() {
  const folder = attFolder(), byName = {}, byToken = {};
  if (fs.existsSync(folder)) {
    const walk = d => { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, n.name); if (n.isDirectory()) walk(f); else { const rp = path.relative(folder, f).split(path.sep).join('/'); (byName[n.name] = byName[n.name] || []).push(rp); const m = /^([0-9a-f]{12})_/.exec(n.name); if (m) (byToken[m[1]] = byToken[m[1]] || []).push(rp); } } };
    walk(folder);
  }
  const stats = { total: 0, ok: 0, relinked: 0, missing: [] };
  const findNew = rel => {
    const base = rel.replace(/\\/g, '/').split('/').pop(); let c = byName[base];
    if (!c) { const m = /^([0-9a-f]{12})_/.exec(base); c = m ? byToken[m[1]] : null; }
    if (!c) return null;
    const sub = rel.replace(/\\/g, '/').split('/')[0]; return c.find(x => x.split('/')[0] === sub) || c[0];
  };
  const fix = o => {
    let ch = false;
    if (Array.isArray(o)) { for (const v of o) if (fix(v)) ch = true; }
    else if (o && typeof o === 'object') {
      const rel = o.rel;
      if (typeof rel === 'string' && rel) {
        stats.total++;
        let ex = false; try { ex = fs.existsSync(AT.safePath(rel)); } catch (_) {}
        if (ex) stats.ok++; else { const nw = findNew(rel); if (nw) { o.rel = nw; stats.relinked++; ch = true; } else stats.missing.push(rel); }
      }
      for (const v of Object.values(o)) if (fix(v)) ch = true;
    }
    return ch;
  };
  S.tx(() => {
    for (const t of Object.keys(S.KEY_FIELD)) { if (t === 'users' || !S.KEY_FIELD[t]) continue; for (const row of S.getAll(t)) if (fix(row)) S.put(t, row); }
  });
  return stats;
}
function setAttFolder(folder) { mgrOnlyOrEdit(); S.setSetting('attachments_folder', folder); return { folder, relink: relink() }; }

// ---------- التفريغ الشامل (نسخة خام) والتفريغ الكامل للقاعدة — بكلمة مرور المستخدم ----------
async function checkPw(pw, verify) {
  const u = lib().st.user; if (!u) fail('يجب تسجيل الدخول');
  const rec = S.get('users', u.id);
  if (!rec || !(await verify(rec.password_hash, pw || ''))) fail('كلمة المرور غير صحيحة');
}
function rawDump() {
  const { getAll } = lib(), safe = t => { try { return getAll(t); } catch (_) { return []; } };
  return { exported_at: new Date().toISOString(), tables: { employees: safe('employees'), salary_changes: safe('salary_changes'), employee_social: safe('employee_social'), employee_job_data: safe('employee_job_data'),
    employee_advances: safe('employee_advances'), job_titles: safe('job_titles'), certificate_log: safe('certificate_log'), retirees: [], journal_entries: safe('journal_entries'), payroll_encoding_log: safe('payroll_encoding_log'), settings: S.getAll('settings') } };
}
function wipe() {
  S.tx(() => {
    for (const r of S.sql('SELECT DISTINCT table_name FROM store')) if (!EXCL.has(r.table_name)) S.sql('DELETE FROM store WHERE table_name=?', r.table_name);
    S.sql('DELETE FROM counters');
  });
  return true;
}
module.exports = { init, info, saveOrg, setLogo, exportAll, importAll, backupNow, saveBackupSettings, autoDue, relink, setAttFolder, checkPw, rawDump, wipe, backupFolder };
