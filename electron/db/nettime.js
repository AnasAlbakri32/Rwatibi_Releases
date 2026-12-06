// التحقق من وقت الجهاز عبر الإنترنت: يُقارَن بالوقت الحقيقي (ترويسة Date من خوادم موثوقة).
// يُستدعى فقط عند الاشتباه بتلاعب بالساعة: غير متصل → «اربط الجهاز بالإنترنت»، ووقت مختلف → «صحّح التاريخ والوقت».
const { net } = require('electron');
const HOSTS = ['https://www.google.com', 'https://www.cloudflare.com', 'https://www.microsoft.com', 'https://www.apple.com'];
const TOL_MS = 5 * 60 * 1000, RECHECK_MS = 10 * 60 * 1000;
let st = { ok: false, reason: 'offline', checkedAt: 0, verified: false }, busy = null;

async function realTime(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await net.fetch(url, { method: 'HEAD', signal: ctl.signal, cache: 'no-store' });
    const d = Date.parse(r.headers.get('date') || ''); return isFinite(d) ? d : null;
  } catch (_) { return null; } finally { clearTimeout(t); }
}
function check() {
  if (busy) return busy;
  busy = (async () => {
    let real = null;
    for (const h of HOSTS) { const t0 = Date.now(); real = await realTime(h); if (real) { real += (Date.now() - t0) / 2; break; } }
    const now = Date.now();
    if (real == null) st = { ...st, checkedAt: now, online: false, ok: st.verified, reason: st.verified ? st.reason : 'offline' };   // بعد تحقق ناجح يكفي حارس الساعة المحلي
    else { const off = now - real, ok = Math.abs(off) <= TOL_MS; st = { ok, verified: ok, online: true, reason: ok ? '' : 'mismatch', offsetMs: off, real, checkedAt: now }; }
    busy = null; return status();
  })();
  return busy;
}
const status = () => ({ ok: st.ok, reason: st.reason, offsetMs: st.offsetMs || 0, real: st.real || null, local: Date.now(), online: !!st.online });
// قبل الرد: تحقق إن لم يكن هناك تحقق ناجح أو مضى عليه وقت (بلا انتظار طويل)
async function ensure(force) { if (force || !st.ok || Date.now() - st.checkedAt > RECHECK_MS) await check(); return status(); }
module.exports = { ensure, status, check };
