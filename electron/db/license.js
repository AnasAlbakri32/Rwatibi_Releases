// الترخيص: منقول حرفياً من server.py القديم (نفس المفتاح، نفس صيغة الكود، نفس بصمة الجهاز، نفس الفترة التجريبية وحارس الساعة)
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const S = require('./store');

const SECRET = 'payroll-sa-2026-anas-albakri-0e3f8a';
const TERMS = { trial: 30, '1m': 31, '3m': 93, '6m': 186, '1y': 366, lifetime: null };
const CLOCK_TOL = 600;

const sha = s => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');
const hmacHex = (k, s) => crypto.createHmac('sha256', k).update(s, 'utf8').digest('hex');
const eqStr = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const fromB64url = s => { s = String(s || '').trim(); if (!s) throw new Error('empty'); return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64'); };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dayNum = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const daysBetween = (a, b) => dayNum(b) - dayNum(a);

const meta = k => S.get('license_meta', k);
let lsCache = null, lsAt = 0;
const metaWrite = (k, v) => { lsCache = null; S.putRaw('license_meta', k, v); };
const metaDelete = k => { lsCache = null; S.del('license_meta', k); };

// ---------- بصمة الجهاز ----------
const BAD = new Set(['', 'none', 'null', 'n/a', 'na', 'unknown', 'to be filled by o.e.m.', 'to be filled by oem', 'default string',
  'system serial number', 'system product name', 'not specified', 'not applicable', 'base board serial number',
  'ffffffff-ffff-ffff-ffff-ffffffffffff', '00000000-0000-0000-0000-000000000000', '0', '123456789', 'chassis serial number']);
function clean(v) { v = String(v == null ? '' : v).trim(); const l = v.toLowerCase(); return BAD.has(l) || new Set(l.replace(/-/g, '')).size <= 1 ? '' : v; }
const run = (cmd, args, ms) => new Promise(res => execFile(cmd, args, { windowsHide: true, timeout: ms }, (e, out) => res(e ? '' : String(out || ''))));

// عناوين MAC المرشّحة (بديل uuid.getnode في بايثون): بطاقات حقيقية فقط
function macs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const n of list || []) {
    if (n.internal || !n.mac || n.mac === '00:00:00:00:00:00') continue;
    const m = n.mac.replace(/:/g, '').toLowerCase();
    if ((parseInt(m.slice(0, 2), 16) & 1) === 0 && !out.includes(m)) out.push(m);
  }
  return out;
}

let hw = null, hwP = null, machineGuidReg = undefined;
function loadHw() {
  if (hwP) return hwP;
  hwP = (async () => {
    const comp = {};
    if (process.platform === 'win32') {
      const ps = "$ErrorActionPreference='SilentlyContinue';" +
        '$p=Get-CimInstance Win32_ComputerSystemProduct;$b=Get-CimInstance Win32_BaseBoard;' +
        '$c=Get-CimInstance Win32_Processor|Select-Object -First 1;' +
        '$d=Get-CimInstance Win32_DiskDrive|Where-Object {$_.Index -eq 0}|Select-Object -First 1;' +
        '@{uuid=$p.UUID;board=$b.SerialNumber;cpu=$c.ProcessorId;disk=$d.SerialNumber}|ConvertTo-Json -Compress';
      const [out, reg] = await Promise.all([
        run('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], 25000),
        run('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], 10000),
      ]);
      let d = {}; try { d = JSON.parse(out.trim() || '{}'); } catch (_) {}
      for (const k of ['uuid', 'board', 'cpu', 'disk']) comp[k] = clean(d[k]);
      if (!comp.uuid && !comp.board && !comp.cpu) {
        const wm = async a => { const r = await run('wmic', a, 15000); const l = r.split(/\r?\n/).map(x => x.trim()).filter(Boolean); return clean(l.length ? l[l.length - 1] : ''); };
        comp.uuid = await wm(['csproduct', 'get', 'uuid']); comp.board = await wm(['baseboard', 'get', 'serialnumber']); comp.cpu = await wm(['cpu', 'get', 'processorid']);
      }
      const m = reg.match(/MachineGuid\s+REG_SZ\s+(\S+)/i); machineGuidReg = m ? m[1] : null;
    } else {
      for (const [k, f] of [['uuid', '/sys/class/dmi/id/product_uuid'], ['board', '/sys/class/dmi/id/board_serial']]) { try { comp[k] = clean(fs.readFileSync(f, 'utf8')); } catch (_) { comp[k] = ''; } }
      if (!comp.uuid) { try { comp.uuid = clean(fs.readFileSync('/etc/machine-id', 'utf8')); } catch (_) {} }
      machineGuidReg = null;
    }
    if (!comp.uuid && !comp.board && !comp.cpu) { const m = macs()[0]; if (m) comp.mac = m; }
    for (const k of Object.keys(comp)) if (!comp[k]) delete comp[k];
    hw = comp; lsCache = null;   // بعد قراءة بصمة الجهاز تُعاد حالة الترخيص (الحالة المحسوبة قبلها مؤقتة)
    if (!comp.uuid && !comp.board && !comp.cpu) hwP = null;   // نتيجة ناقصة: نعيد المحاولة بالمرة الجاية
    return comp;
  })();
  return hwP;
}

const hHash = v => sha('payroll-hw|' + v).slice(0, 16);
function hwFingerprint() {
  const keys = ['uuid', 'board', 'cpu', 'mac'].filter(k => hw && hw[k]);
  return keys.length ? sha(keys.map(k => k + ':' + hw[k]).join('|')).slice(0, 32) : null;
}
const hwHashes = () => Object.fromEntries(Object.entries(hw || {}).map(([k, v]) => [k, hHash(v)]));

let dataDir = '.';
function machineGuid() {
  const f = hwFingerprint(); if (f) return f;
  const p = path.join(dataDir, 'install_guid');
  try { if (fs.existsSync(p)) { const v = fs.readFileSync(p, 'utf8').trim(); if (v) return v; } const v = crypto.randomBytes(16).toString('hex'); fs.writeFileSync(p, v); return v; }
  catch (_) { return 'localhost'; }
}
// البصمة القديمة (MachineGuid + MAC + اسم الجهاز) — نجرّب كل بطاقة شبكة لأن طريقة بايثون باختيار البطاقة ما تنعاد حرفياً
function legacyCandidates() {
  const base = []; if (machineGuidReg) base.push('winreg:' + machineGuidReg);
  base.push('host:' + os.hostname());
  const sets = [base, ...macs().map(m => [...base, 'mac:' + m])];
  return sets.map(p => sha(p.slice().sort().join('|')).slice(0, 32));
}
function machineMatches(stored, storedHw) {
  if (!stored) return true;
  if (stored === machineGuid()) return true;
  if (legacyCandidates().includes(stored)) return true;
  if (storedHw) { const cur = hwHashes(); if (Object.entries(storedHw).filter(([k, v]) => cur[k] === v).length >= 2) return true; }
  return false;
}

// ---------- الفترة التجريبية ----------
const extPath = () => path.join(process.env.PROGRAMDATA || process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'), 'Rawatibi', 'sys.dat');
const extSig = (key, date) => sha(`trial|${SECRET}|${key}|${date}`);
function extRead(key) {
  try { const r = JSON.parse(fs.readFileSync(extPath(), 'utf8')); if (r.key === key && r.date && eqStr(r.sig || '', extSig(key, r.date))) return r.date; } catch (_) {}
  return null;
}
function extWrite(key, date) {
  try { fs.mkdirSync(path.dirname(extPath()), { recursive: true }); fs.writeFileSync(extPath(), JSON.stringify({ key, date, sig: extSig(key, date) })); } catch (_) {}
}
function trialStart() {
  const key = machineGuid(), rec = meta('trial_start'), ext = extRead(key);
  if (rec && rec.date) {
    if (rec.machine && hw && !machineMatches(rec.machine, rec.hw)) {   // المطابقة بعد قراءة البصمة فقط
      const date = today(); metaWrite('trial_start', { date, machine: key, hw: hwHashes() }); extWrite(key, date); return date;
    }
    const date = ext ? (ext < rec.date ? ext : rec.date) : rec.date;
    if (date !== rec.date || !rec.machine) { try { metaWrite('trial_start', { date, machine: key, hw: hwHashes() }); } catch (_) {} }
    if (ext !== date) extWrite(key, date);
    return date;
  }
  const date = today(); metaWrite('trial_start', { date, machine: key, hw: hwHashes() }); extWrite(key, date); return date;
}

// ---------- كود التفعيل ----------
function verifyKey(keyStr) {
  if (!keyStr) return { error: 'missing_key' };
  keyStr = String(keyStr).trim();
  if (!keyStr.startsWith('PAYLK.')) return { error: 'invalid_format' };
  const parts = keyStr.split('.');
  if (parts.length !== 3) return { error: 'invalid_format' };
  let payload, sig;
  try { payload = fromB64url(parts[1]).toString('utf8'); sig = fromB64url(parts[2]); } catch (_) { return { error: 'invalid_encoding' }; }
  const exp = crypto.createHmac('sha256', SECRET).update(payload, 'utf8').digest();
  if (sig.length !== exp.length || !crypto.timingSafeEqual(sig, exp)) return { error: 'bad_signature' };
  let rec; try { rec = JSON.parse(payload); } catch (_) { return { error: 'invalid_payload' }; }
  if (rec.v !== 1 || !rec.org || !(rec.term in TERMS)) return { error: 'invalid_payload' };
  if (rec.machine && !machineMatches(rec.machine)) return { error: 'wrong_machine' };
  rec.machine = machineGuid(); rec.hw = hwHashes();
  return { key: rec };
}

function stateRaw() {
  const ts = trialStart(), used = Math.max(0, daysBetween(ts, today())), left = Math.max(0, TERMS.trial - used);
  const base = { trial_days_used: used, trial_remaining: left };
  const act = meta('activation');
  if (act && act.term) {
    let rec = act; const { term: kind, org, expires } = rec;
    if (rec.machine && hw && !machineMatches(rec.machine, rec.hw))
      return left > 0 && !meta('revoked') ? { ok: true, mode: 'trial', kind: 'trial', org: null, expires: null, mismatch: true, ...base }
        : { ok: false, mode: 'trial_expired', kind: 'trial', org: null, expires: null, mismatch: true, trial_days_used: used, trial_remaining: 0 };
    try {
      if (rec.machine && (rec.machine !== machineGuid() || !rec.hw) && hwFingerprint()) { rec = { ...rec, machine: machineGuid(), hw: hwHashes() }; metaWrite('activation', rec); }
    } catch (_) {}
    if (kind === 'lifetime' || !expires) return { ok: true, mode: 'licensed', kind, org, expires: null, ...base };
    if (daysBetween(today(), expires) >= 0) return { ok: true, mode: 'licensed', kind, org, expires, ...base };
    return { ok: false, mode: 'expired', kind, org, expires, ...base };
  }
  if (meta('revoked')) return { ok: false, mode: 'trial_expired', kind: 'trial', org: null, expires: null, revoked: true, trial_days_used: used, trial_remaining: 0 };
  if (left > 0) return { ok: true, mode: 'trial', kind: 'trial', org: null, expires: null, ...base };
  return { ok: false, mode: 'trial_expired', kind: 'trial', org: null, expires: null, trial_days_used: used, trial_remaining: 0 };
}
function state() {
  if (!lsCache || Date.now() - lsAt > 5000) {
    const r = stateRaw();
    if (!hw) return r;   // قبل قراءة البصمة لا تُحفظ الحالة، حتى لا تبقى «تجريبية» لبرنامج مفعّل
    lsCache = r; lsAt = Date.now();
  }
  return { ...lsCache };
}

// ---------- حارس الساعة ----------
let startWall = Date.now() / 1000, startMono = performance.now() / 1000, cg = null, cgAt = 0;
function cgRead() { if (!cg || Date.now() - cgAt > 60000) { cg = meta('clock_guard') || {}; cgAt = Date.now(); } return { ...cg }; }
// fwd: تقديم مشبوه للساعة — لا يزول إلا بالتحقق من الوقت عبر الإنترنت (clockTrust)
const FWD_GAP = 31 * 86400;
function cgWrite(last_seen, tampered, detected_at, fwd) {
  const rec = { last_seen, tampered: !!tampered }; if (detected_at != null) rec.detected_at = detected_at; if (fwd) rec.fwd = true;
  metaWrite('clock_guard', rec); cg = rec; cgAt = Date.now();
}
function clockCheck() {
  const now = Date.now() / 1000, p = cgRead(), last = p.last_seen;
  if (last == null) { cgWrite(now, false); return { tampered: false, last_seen: now }; }
  if (p.tampered) {
    if (!p.fwd && now >= last - CLOCK_TOL) { startWall = now; startMono = performance.now() / 1000; cgWrite(now, false); return { tampered: false, last_seen: now }; }
    return { tampered: true, last_seen: last };
  }
  if (now < last - CLOCK_TOL) { cgWrite(last, true, now); return { tampered: true, last_seen: last }; }
  if (now - last > FWD_GAP) { cgWrite(last, true, now, true); return { tampered: true, last_seen: last }; }   // قفزة كبيرة للأمام منذ آخر تشغيل
  const drift = now - (startWall + (performance.now() / 1000 - startMono));
  if (Math.abs(drift) > CLOCK_TOL) { cgWrite(last, true, now, drift > 0); return { tampered: true, last_seen: last }; }
  const nl = Math.max(last, now);
  if (nl - last >= 60) cgWrite(nl, false);
  return { tampered: false, last_seen: nl };
}

// بعد تطابق وقت الجهاز مع الوقت الحقيقي (nettime): يُعتمد الوقت الحالي ويُلغى أي إنذار سابق للساعة
function clockTrust() { startWall = Date.now() / 1000; startMono = performance.now() / 1000; cgWrite(startWall, false); }
function activate(key) {
  const r = verifyKey(key);
  if (r.error) return { ok: false, error: r.error };
  metaWrite('activation', r.key);
  return { ok: true, license: state() };
}

// بيانات الجهاز المعروضة في رمز QR لتحفظ في محفظة تطبيق التفعيل: الاسم والمستخدم والرقم التسلسلي والمواصفات
function deviceInfo() {
  const os = require('os'); let user = ''; try { user = os.userInfo().username; } catch (_) {}
  const cpu = String((os.cpus()[0] || {}).model || '').replace(/\((R|TM)\)|\bCPU\b/g, '').replace(/\s+/g, ' ').trim();
  return { n: os.hostname(), u: user, s: (hw || {}).board || (hw || {}).uuid || (hw || {}).disk || '', p: [cpu, Math.round(os.totalmem() / 2 ** 30) + 'GB', os.type() + ' ' + os.release()].filter(Boolean).join(' | ') };
}
module.exports = {
  init(dir) { dataDir = dir; }, deviceInfo, loadHw, state, fresh: () => { lsCache = null; return state(); }, clockCheck, clockTrust, activate, machineGuid, TERMS,
  _internal: { verifyKey, metaDelete, metaWrite, SECRET, hmacHex },
};
