// أوامر المطوّر عن بعد (نفس قناة البرنامج السابق): remote_ops.json (تفعيل/إلغاء تفعيل هذا الجهاز وحقن مصدر التحديث)
// و control.json (إيقاف البرنامج أو جعله «للعرض فقط» برسالة). الملفات موقّعة بـ HMAC، ويُرفض الأقدم منها.
// يُفحص عند الاستعمال فقط (كل 30 دقيقة، أو كل دقيقتين لغير المفعّل) دون مؤقت دائم. عند انقطاع الإنترنت تبقى آخر حالة محفوظة.
const crypto = require('crypto');
const S = require('./store');
const L = require('./license');
const { SECRET, verifyKey, metaWrite, metaDelete } = L._internal;
const DEFAULT_REPO = 'AnasAlbakri32/Rwatibi_Apk', UPD_KEY = Buffer.from('rwb-upd-v1');
const meta = k => S.get('license_meta', k);
const sign = (pfx, s) => crypto.createHmac('sha256', pfx + '|' + SECRET).update(s, 'utf8').digest('hex');
const safeEq = (a, b) => { a = Buffer.from(String(a || '')); b = Buffer.from(String(b || '')); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const cleanTok = t => String(t || '').replace(/[\s​-‏‪-‮⁦-⁩﻿"'`]+/g, '').replace(/^(?:bearer|token)(?=gh|github_pat_)/i, '');
function xorTxt(b64) { const raw = Buffer.from(b64, 'base64'); return Buffer.from(raw.map((b, i) => b ^ UPD_KEY[i % UPD_KEY.length])).toString('utf8'); }
// مصدر المستودع: المحقون عن بعد له الأولوية، ثم إعداد المستخدم (cloud_links/_update)، ثم الافتراضي
function cfg() {
  const c = S.get('cloud_links', '_update') || {};
  const out = { repo: String(c.repo || DEFAULT_REPO).trim(), token: cleanTok(c.token), branch: String(c.branch || 'main').trim(), skipped: c.skipped || '', hidden: false };
  try { const inj = meta('injected_src'); if (inj && inj.v) { const [repo, tok] = xorTxt(inj.v).split('|'); if (repo && repo.trim()) Object.assign(out, { repo: repo.trim(), token: (tok || '').trim(), hidden: true }); } } catch (_) {}
  return out;
}
async function gh(c, rel, raw) {
  const url = `https://api.github.com/repos/${c.repo}/contents/${rel.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(c.branch)}`;
  const h = { Accept: 'application/vnd.github.raw', 'User-Agent': 'Rawatibi-Updater', 'X-GitHub-Api-Version': '2022-11-28' };
  if (c.token) h.Authorization = (c._scheme === 'token' ? 'token ' : 'Bearer ') + c.token;
  const r = await fetch(url, { headers: h, signal: AbortSignal.timeout(60000) });
  if (r.status === 401 && c.token && !c._scheme) return gh({ ...c, _scheme: 'token' }, rel, raw);
  if (r.status === 404 && c.repo !== DEFAULT_REPO && !c._retried) return gh({ ...c, repo: DEFAULT_REPO, _retried: true }, rel, raw);
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch (_) {} throw new Error('http_' + r.status + (m ? ' ' + m.slice(0, 60) : '')); }
  return raw ? Buffer.from(await r.arrayBuffer()) : r.text();
}
async function opsRefresh() {
  const doc = JSON.parse(await gh(cfg(), 'payroll_app/remote_ops.json')), payload = doc.payload || '';
  if (!safeEq(doc.sig, sign('ops', payload))) return;
  const rec = JSON.parse(payload), old = meta('remote_ops') || {};
  if (Number(rec.seq || 0) < Number(old.seq || 0)) return;
  const lic = (rec.licenses || {})[L.machineGuid()], applied = meta('remote_lic_applied') || {};
  if (lic && Number(lic.at || 0) > Number(applied.at || 0)) {
    if (lic.action === 'activate') { const r = verifyKey(lic.key); if (!r.error) { metaWrite('activation', r.key); metaDelete('revoked'); metaWrite('remote_lic_applied', { at: Number(lic.at || 0), action: 'activate' }); } }
    else if (lic.action === 'revoke') { metaDelete('activation'); metaWrite('revoked', { at: Number(lic.at || 0) }); metaWrite('remote_lic_applied', { at: Number(lic.at || 0), action: 'revoke' }); }
  }
  const inj = rec.inject; if (inj && inj.v) { const cur = meta('injected_src') || {}; if (cur.v !== inj.v) metaWrite('injected_src', { v: inj.v, at: Number(rec.seq || 0) }); }
  metaWrite('remote_ops', { seq: Number(rec.seq || 0) });
}
async function ctlRefresh() {
  const doc = JSON.parse(await gh(cfg(), 'payroll_app/control.json')), payload = doc.payload || '';
  if (!safeEq(doc.sig, sign('ctl', payload))) return;
  const rec = JSON.parse(payload), old = meta('remote_ctl') || {};
  if (Number(rec.seq || 0) < Number(old.seq || 0)) return;
  metaWrite('remote_ctl', rec);
}
// التفعيل بالمسح (QR): التطبيق المرافق للمطوّر يكتب act/<معرّف الجهاز>.json في مستودع التحديثات العام: {key, at}
// المعرّف = أول 32 خانة من sha256 لرمز الجهاز (أحرف كبيرة وأرقام فقط). المفتاح موقّع ومربوط بالجهاز فلا ينفع غيره، ويُهمل ما لا يزيد at عمّا طُبّق سابقاً.
const devTopic = () => 'rwb-dev-' + sign('devpush', 'topic').slice(0, 24);
const ACT_REPO = 'AnasAlbakri32/Rwatibi_Releases';
const actId = m => crypto.createHash('sha256').update(String(m).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex').slice(0, 32);
// raw.githubusercontent يُبقي الملف (والغائب أيضاً) نحو 5 دقائق مهما تغيّر الاستعلام، فنقرأ رمز آخر إيداع أولاً (طلب شرطي ETag لا يُحسب في حد الاستعمال)
// ثم الملف من مسار ذلك الإيداع فيصل خلال لحظات. إن تعذّر رمز الإيداع نرجع إلى مسار main القديم.
let actSha = '', actEtag = '', actDone = '';
async function headSha() {
  const r = await fetch(`https://api.github.com/repos/${ACT_REPO}/commits/main`, { headers: { Accept: 'application/vnd.github.sha', 'User-Agent': 'Rawatibi', ...(actEtag ? { 'If-None-Match': actEtag } : {}) }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (r.status === 304) return actSha;
  if (!r.ok) throw new Error('api_' + r.status);
  actEtag = r.headers.get('etag') || ''; return (actSha = (await r.text()).trim());
}
async function actPoll() {
  await L.loadHw(); const m = L.machineGuid(); if (!m || !S.isOpen()) return { ok: false };
  let ref = 'main'; try { const h = await headSha(); if (/^[0-9a-f]{40,64}$/.test(h)) ref = h; } catch (_) {}
  if (ref !== 'main' && ref === actDone) return { ok: false };   // لا إيداع جديد منذ آخر فحص
  const r = await fetch(`https://raw.githubusercontent.com/${ACT_REPO}/${ref}/act/${actId(m)}.json` + (ref === 'main' ? `?t=${Date.now()}` : ''), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!r.ok) { if (r.status === 404 && ref !== 'main') actDone = ref; return { ok: false }; }
  const d = await r.json(), at = Number(d.at || 0), done = meta('act_applied') || {};
  if (ref !== 'main') actDone = ref;
  if (!at || at <= Number(done.at || 0)) return { ok: false };
  if (d.revoke) { metaDelete('activation'); metaWrite('revoked', { at }); metaWrite('act_applied', { at }); report(true); return { ok: true, revoked: true }; } // إطفاء التفعيل من تطبيق Dev Tools
  const res = L.activate(String(d.key || '')); if (res.ok) { metaDelete('revoked'); metaWrite('act_applied', { at }); report(true); }
  return res;
}
// إعلام المطوّر بحالة التفعيل لدى الزبون: رسالة صغيرة (الحالة والإصدار والوقت فقط) إلى قناة ntfy باسم مشتق من معرّف الجهاز، فلا يقرؤها إلا من يملك رمز الجهاز.
// تُرسل عند التغيّر وكل 10 ساعات كحد أدنى، ولا يُرسل شيء لنسخة تجريبية لم يسبق تفعيلها.
async function report(force) {
  try {
    await L.loadHw(); const m = L.machineGuid(); if (!m || !S.isOpen()) return;
    const on = L.state().mode === 'licensed', st = on ? 'on' : 'off', last = meta('rep') || {};
    if (!on && !meta('revoked') && last.s !== 'on') return;
    if (!force && last.s === st && Date.now() - Number(last.at || 0) < 36e6) return;
    let v = ''; try { v = require('../../package.json').version; } catch (_) {}
    const r = await fetch('https://ntfy.sh/rwb-' + actId(m), { method: 'POST', body: JSON.stringify({ s: st, v, at: Date.now() }), signal: AbortSignal.timeout(8000) });
    if (r.ok) metaWrite('rep', { s: st, at: Date.now() });
    if (r.ok && (force || last.s !== st)) {   // إشعار فوري على هاتف المطوّر عبر تطبيق ntfy: قناة سرّية مشتقة من مفتاح التوقيع، عند تغيّر الحالة فقط
      const di = L.deviceInfo(), who = [di.n, di.u].filter(Boolean).join(' — ');
      await fetch('https://ntfy.sh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ topic: devTopic(), title: on ? 'رواتبي: تم تفعيل البرنامج لدى الزبون' : 'رواتبي: أُطفئ التفعيل لدى الزبون', message: (who || 'جهاز') + (v ? ' — النسخة ' + v : ''), priority: 4, tags: [on ? 'white_check_mark' : 'no_entry'] }) }).catch(() => {});
    }
  } catch (_) {}
}
let at = -1e15, busy = false;
function poke() {
  if (!S.isOpen() || busy) return;
  const ttl = L.state().mode === 'licensed' ? 1800000 : 120000;
  if (Date.now() - at < ttl) return;
  at = Date.now(); busy = true;
  (async () => { try { await actPoll(); } catch (_) {} try { await opsRefresh(); } catch (_) {} try { await ctlRefresh(); } catch (_) {} await report(); })().finally(() => { busy = false; apply(); });
}
// الحالة الفعلية: global ثم قواعد الجهة (org) وهذا الجهاز (install)
function effective() {
  const eff = { enabled: true, mode: 'readonly', features: {}, message: '' };
  try {
    const rec = meta('remote_ctl') || {}, g = rec.global || {};
    Object.assign(eff.features, Object.fromEntries(Object.entries(g.features || {}).map(([k, v]) => [k, !!v]))); eff.message = g.message || '';
    const act = meta('activation') || {}, org = String(act.org || '').trim(), rules = [];
    if (org && (rec.orgs || {})[org]) rules.push(rec.orgs[org]);
    const mg = L.machineGuid(); if (mg && (rec.installs || {})[mg]) rules.push(rec.installs[mg]);
    for (const r of rules) { if (r.enabled === false) { eff.enabled = false; eff.mode = r.mode || 'readonly'; } Object.assign(eff.features, Object.fromEntries(Object.entries(r.features || {}).map(([k, v]) => [k, !!v]))); if (r.message) eff.message = r.message; }
  } catch (_) {}
  return eff;
}
function apply() { try { const e = S.isOpen() ? effective() : { enabled: true }; S.setReadonly(e.enabled ? null : (e.message || 'أوقف المطوّر التعديل على هذه النسخة — البرنامج للعرض فقط')); } catch (_) {} }
module.exports = { devTopic, actPoll, report, poke, effective, apply, cfg, gh, cleanTok, DEFAULT_REPO };
