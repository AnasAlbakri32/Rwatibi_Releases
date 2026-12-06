// المرفقات: ملفات فعلية في مجلد المرفقات (إعداد attachments_folder أو data/attachments) بمسارات نسبية rel — نفس تخزين البرنامج السابق
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const S = require('./store');
let DATA = '';
const init = dir => { DATA = dir; };
const folder = () => { const r = S.get('settings', 'attachments_folder'); return (r && r.value) || path.join(DATA, 'attachments'); };
function safe(rel) {
  const f = path.normalize(folder()), full = path.normalize(path.join(f, String(rel || '').trim().replace(/^[\\/]+/, '')));
  if (!full.startsWith(f + path.sep) && full !== f) throw Object.assign(new Error('مسار غير صالح'), { user: true });
  return full;
}
function upload({ subfolder, filename, mime_type, b64 }) {
  const sub = String(subfolder || 'misc').replace(/[^A-Za-z0-9_\-]/g, '_');
  const name = String(filename || 'file').replace(/[^A-Za-z0-9_.\-؀-ۿ ]/g, '_');
  const rel = sub + '/' + crypto.randomBytes(6).toString('hex') + '_' + name, full = safe(rel);
  const buf = Buffer.from(String(b64 || '').replace(/^data:[^,]*,/, ''), 'base64');
  fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, buf);
  return { rel, filename: filename || name, mime_type: mime_type || 'application/octet-stream', size: buf.length, uploaded_at: new Date().toISOString() };
}
function remove({ rel }) { if (!rel) return true; try { const f = safe(rel); if (fs.existsSync(f)) fs.unlinkSync(f); } catch (_) {} return true; }
async function open({ rel }) {
  const f = safe(rel);
  if (!fs.existsSync(f)) throw Object.assign(new Error('ملف المرفق غير موجود في مجلد المرفقات'), { user: true });
  const err = await require('electron').shell.openPath(f);
  if (err) throw Object.assign(new Error('تعذّر فتح الملف: ' + err), { user: true });
  return true;
}
function read({ rel }) {
  const f = safe(rel);
  if (!fs.existsSync(f)) throw Object.assign(new Error('ملف المرفق غير موجود في مجلد المرفقات'), { user: true });
  return { b64: fs.readFileSync(f).toString('base64') };
}
// مرفق بأي صيغة مخزنة: كائن {rel} حديث، أو نص base64 قديم (أو {file}) — يُكتب القديم في ملف مؤقت ثم يُفتح
function bytesOf(att) {
  if (att && att.rel) return { buf: Buffer.from(read({ rel: att.rel }).b64, 'base64'), name: att.filename || path.basename(att.rel) };
  const d = typeof att === 'string' ? att : (att && att.file) || '';
  if (!d) throw Object.assign(new Error('لا يوجد مرفق'), { user: true });
  const m = /^data:([^;,]*)/.exec(d) || [], ext = ({ 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' })[m[1]] || 'bin';
  return { buf: Buffer.from(d.replace(/^data:[^,]*,/, ''), 'base64'), name: (att && att.filename) || ('attachment.' + ext) };
}
async function openAny({ att }) {
  if (att && att.rel) return open({ rel: att.rel });
  const { buf, name } = bytesOf(att), dir = path.join(require('os').tmpdir(), 'rwb_att');
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, Date.now() + '_' + name.replace(/[\\/:*?"<>|]/g, '_')); fs.writeFileSync(f, buf);
  const err = await require('electron').shell.openPath(f);
  if (err) throw Object.assign(new Error('تعذّر فتح الملف: ' + err), { user: true });
  return true;
}
// معاينة مصغّرة: data URL للصور فقط (لا يُقرأ ملف غير صورة)
function thumb({ att }) {
  if (!att) return { src: '' };
  const mime = (att && att.mime_type) || (/^data:([^;,]*)/.exec(typeof att === 'string' ? att : att.file || '') || [])[1] || '';
  if (!/^image\//.test(mime) && !(att.rel && /\.(png|jpe?g|gif|webp|bmp)$/i.test(att.rel))) return { src: '', mime };
  try { const { buf } = bytesOf(att); return { src: 'data:' + (mime || 'image/png') + ';base64,' + buf.toString('base64'), mime }; } catch (_) { return { src: '', missing: true, mime }; }
}
function b64Any({ att }) { const { buf, name } = bytesOf(att); return { b64: buf.toString('base64'), name }; }

module.exports = { openAny, thumb, b64Any, init, upload, remove, open, read, safePath: safe, folder };
