// الأقراص والملفات وحرق الأقراص الضوئية (IMAPI2 بويندوز عبر PowerShell)، بدون أي سيرفر
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const WIN = process.platform === 'win32';
const clean = s => String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').trim();

function ps(script, params, { timeout = 60000, track } = {}) {
  return new Promise(resolve => {
    if (!WIN) return resolve({ ok: false, out: 'windows_only' });
    const td = fs.mkdtempSync(path.join(os.tmpdir(), 'rwb_ps_')), sp = path.join(td, 's.ps1'), pj = path.join(td, 'p.json');
    fs.writeFileSync(sp, '﻿' + script, 'utf8'); fs.writeFileSync(pj, JSON.stringify(params || {}), 'utf8');
    const pr = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', sp, pj], { windowsHide: true });
    if (track) track(pr);
    let out = '', err = '';
    pr.stdout.on('data', d => { out += d; }); pr.stderr.on('data', d => { err += d; });
    const tm = setTimeout(() => { try { pr.kill(); } catch (_) {} }, timeout);
    pr.on('close', code => {
      clearTimeout(tm); fs.rmSync(td, { recursive: true, force: true });
      if (code === 0) return resolve({ ok: true, out: out.trim() });
      const m = err.split(/\r?\n/).find(l => l.trim()) || 'failed';
      resolve({ ok: false, out: ['no_recorder', 'no_media', 'not_blank'].find(k => m.includes(k)) || m.slice(0, 200) });
    });
  });
}

// ---------- الأقراص ----------
async function drives() {
  if (WIN) {
    const r = await ps("Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID,DriveType,VolumeName,FileSystem,Size,FreeSpace | ConvertTo-Json -Compress", {}, { timeout: 20000 });
    if (!r.ok) return [];
    let a = []; try { a = JSON.parse(r.out); } catch (_) {} if (!Array.isArray(a)) a = [a];
    const K = { 2: 'usb', 3: 'internal', 4: 'network', 5: 'optical', 6: 'ram' };
    return a.map(d => ({ path: d.DeviceID + '\\', letter: d.DeviceID, label: d.VolumeName || '', fs: d.FileSystem || '', kind: K[d.DriveType] || 'unknown', ready: d.Size != null, total: Number(d.Size) || 0, free: Number(d.FreeSpace) || 0 }));
  }
  const out = [], seen = new Set();
  try {
    fs.readFileSync('/proc/mounts', 'utf8').split('\n').forEach(ln => {
      const [, mp0, fst] = ln.split(' '); if (!mp0) return; const mp = mp0.replace(/\\040/g, ' ');
      if (seen.has(mp) || !/^(\/$|\/media|\/run\/media|\/mnt\/|\/home)/.test(mp) || /^(proc|sysfs|tmpfs|overlay)$/.test(fst)) return; seen.add(mp);
      try { const s = fs.statfsSync(mp); out.push({ path: mp, letter: mp, label: path.basename(mp) || 'root', fs: fst, kind: /^\/(media|run\/media|mnt\/)/.test(mp) ? 'usb' : 'internal', ready: true, total: s.blocks * s.bsize, free: s.bavail * s.bsize }); } catch (_) {}
    });
  } catch (_) {}
  return out;
}
function browse(p) {
  p = path.normalize(p || os.homedir());
  try {
    const dirs = [], files = [];
    for (const n of fs.readdirSync(p).sort((a, b) => a.localeCompare(b))) {
      if (n.startsWith('.') || n.startsWith('$')) continue;
      try { const st = fs.statSync(path.join(p, n)); if (st.isDirectory()) dirs.push(n); else if (files.length < 300) files.push({ name: n, size: st.size }); } catch (_) {}
    }
    let writable = true; try { fs.accessSync(p, fs.constants.W_OK); } catch (_) { writable = false; }
    const parent = path.dirname(p); return { ok: true, path: p, parent: parent === p ? '' : parent, dirs, files, writable };
  } catch (e) { return { ok: false, error: e.code === 'EACCES' || e.code === 'EPERM' ? 'لا تملك صلاحية قراءة هذا المجلد' : 'تعذّرت قراءة المجلد' }; }
}
// يكتب ملف بمجلد (وإذا الاسم موجود يضيف رقم، إلا إذا overwrite)
function writeTo(dir, subdir, name, buf, overwrite) {
  let d = path.normalize(dir); if (subdir) d = path.join(d, clean(subdir));
  fs.mkdirSync(d, { recursive: true });
  const nm = clean(path.basename(name || 'file')) || 'file', ext = path.extname(nm), base = nm.slice(0, nm.length - ext.length);
  let full = path.join(d, nm), n = 1;
  while (!overwrite && fs.existsSync(full)) { n++; full = path.join(d, `${base} (${n})${ext}`); }
  fs.writeFileSync(full, buf); return full;
}
function readFrom(dir, subdir, name) {
  let d = path.normalize(dir); if (subdir) d = path.join(d, clean(subdir));
  const f = path.join(d, path.basename(name)); return fs.readFileSync(f);
}

// ---------- حرق الأقراص (نفس سكربتات IMAPI2 بالبرنامج القديم) ----------
const FIND = `
$ErrorActionPreference = 'Stop'
$p = Get-Content -Raw -Encoding UTF8 $args[0] | ConvertFrom-Json
$mm = New-Object -ComObject IMAPI2.MsftDiscMaster2
$rec = $null
foreach($id in $mm){
  $r = New-Object -ComObject IMAPI2.MsftDiscRecorder2
  $r.InitializeDiscRecorder($id)
  foreach($vp in $r.VolumePathNames){ if($vp.ToString().TrimEnd('\\').ToUpper() -eq $p.drive.TrimEnd('\\').ToUpper()){ $rec = $r } }
  if($rec){ break }
}
if(-not $rec){ throw 'no_recorder' }
$df = New-Object -ComObject IMAPI2.MsftDiscFormat2Data
$df.Recorder = $rec
$df.ClientName = 'Rawatibi'
`;
const STATUS = FIND + `
$out = @{ok=$true; present=$false; blank=$false; free=0; type=0}
try{
  if($df.IsCurrentMediaSupported($rec)){
    $out.present = $true
    $out.blank = [bool]$df.MediaHeuristicallyBlank
    $out.free = [double]$df.FreeSectorsOnMedia * 2048
    $out.type = [int]$df.CurrentPhysicalMediaType
  }
}catch{ }
$out | ConvertTo-Json -Compress
`;
const BURN = FIND + `
if(-not $df.IsCurrentMediaSupported($rec)){ throw 'no_media' }
if(-not [bool]$df.MediaHeuristicallyBlank){ throw 'not_blank' }
$df.ForceMediaToBeClosed = [bool]$p.finalize
$img = New-Object -ComObject IMAPI2FS.MsftFileSystemImage
$img.ChooseImageDefaultsForMediaType($df.CurrentPhysicalMediaType)
$img.FileSystemsToCreate = [int]$p.fs
$img.VolumeName = [string]$p.label
$img.Root.AddTree($p.dir, $false)
$res = $img.CreateResultImage()
$df.Write($res.ImageStream)
'OK'
`;
const TRAY = FIND + `
if($p.action -eq 'open'){ $rec.EjectMedia() } else { $rec.CloseTray() }
'{"ok":true}'
`;
const JOB = { state: 'idle', error: '', started: 0, proc: null };
const ERR = { no_recorder: 'المشغّل غير موجود', no_media: 'لا يوجد قرص صالح في المشغّل', not_blank: 'القرص غير فارغ', windows_only: 'الحرق متاح على نظام ويندوز فقط', busy: 'توجد عملية حرق قيد التنفيذ' };
const msg = e => ERR[e] || e;
async function burnStatus(drive) { const r = await ps(STATUS, { drive }); if (!r.ok) return { ok: false, error: msg(r.out) }; try { return JSON.parse(r.out.split(/\r?\n/).pop()); } catch (_) { return { ok: false, error: 'تعذّرت قراءة حالة القرص' }; } }
async function burnTray(drive, action) { if (JOB.state === 'running') return { ok: false, error: msg('busy') }; const r = await ps(TRAY, { drive, action: action === 'open' ? 'open' : 'close' }); return r.ok ? { ok: true } : { ok: false, error: msg(r.out) }; }
function burnStart({ drive, label, fs: fsMask, finalize, files }) {
  if (JOB.state === 'running') return { ok: false, error: msg('busy') };
  if (!WIN) return { ok: false, error: msg('windows_only') };
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'rwb_stage_'));
  try { for (const f of files) fs.writeFileSync(path.join(stage, clean(path.basename(f.name))), Buffer.from(f.b64, 'base64')); }
  catch (e) { fs.rmSync(stage, { recursive: true, force: true }); return { ok: false, error: e.message }; }
  Object.assign(JOB, { state: 'running', error: '', started: Date.now() });
  ps(BURN, { drive, label: String(label || 'DISC').slice(0, 16), fs: Number(fsMask) || 3, finalize: !!finalize, dir: stage }, { timeout: 2400000, track: p => { JOB.proc = p; } })
    .then(r => Object.assign(JOB, { state: r.ok ? 'done' : 'error', error: r.ok ? '' : msg(r.out) }))
    .finally(() => { JOB.proc = null; fs.rmSync(stage, { recursive: true, force: true }); });
  return { ok: true };
}
const burnJob = () => ({ ok: true, state: JOB.state, error: JOB.error, elapsed: JOB.started ? Math.round((Date.now() - JOB.started) / 1000) : 0 });
function burnCancel() { try { if (JOB.proc) JOB.proc.kill(); } catch (_) {} return { ok: true }; }

module.exports = { drives, browse, writeTo, readFrom, burnStatus, burnTray, burnStart, burnJob, burnCancel };
