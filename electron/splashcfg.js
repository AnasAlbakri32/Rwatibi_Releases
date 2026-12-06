// إعدادات شاشة البداية (تُحفظ في مجلد البيانات لأن الشاشة تظهر قبل فتح قاعدة البيانات)
const fs = require('fs');
const path = require('path');
const PRESETS = {
  ink: { name: 'حبر داكن (الافتراضي)', ink: '#17130F', ink2: '#241D17', cream: '#F6F1E7', mut: '#A99D8C', dim: '#5E5447', pri: '#D97757', pri2: '#F0A27F', glow: '#3A2A20' },
  graphite: { name: 'رصاصي', ink: '#14171A', ink2: '#1E2328', cream: '#EEF1F4', mut: '#9AA4AE', dim: '#55606A', pri: '#4FA3E0', pri2: '#8CC4EE', glow: '#1F3345' },
  forest: { name: 'أخضر داكن', ink: '#0F1814', ink2: '#16241D', cream: '#EAF4EE', mut: '#93AA9D', dim: '#4C6256', pri: '#3FB27F', pri2: '#86D4B0', glow: '#1B3A2D' },
  royal: { name: 'بنفسجي ملكي', ink: '#150F1E', ink2: '#1E1630', cream: '#F2EEFA', mut: '#A99FC2', dim: '#5B5073', pri: '#9B7BEA', pri2: '#C2ADF5', glow: '#2E2250' },
  navy: { name: 'كحلي', ink: '#0C1424', ink2: '#121E36', cream: '#EAF0FB', mut: '#8FA0BF', dim: '#46556F', pri: '#E0A93F', pri2: '#F2CB7C', glow: '#1B2D52' },
  paper: { name: 'ورق فاتح', ink: '#F7F3EA', ink2: '#EDE6D6', cream: '#2A241C', mut: '#7A6F5F', dim: '#B5A993', pri: '#C4562F', pri2: '#E08A63', glow: '#FFFFFF', light: true },
  snow: { name: 'أبيض نقي', ink: '#FFFFFF', ink2: '#F1F4F8', cream: '#1B2430', mut: '#6B7788', dim: '#B9C2CF', pri: '#1F6FEB', pri2: '#6AA1F5', glow: '#E8F0FE', light: true },
};
const DEF = {
  preset: 'ink', accent: '', bg: 'ledger', ring: 'segments', font: 'Cairo', size: 'md', speed: 'normal', radius: 22,
  title: 'رواتبي', sub: 'نظام إعداد الرواتب وفق النظام المحاسبي الموحد', titleDot: true, stamp: 'جاهز', stampSub: 'تم الفحص',
  ringText: 'رواتبي ✦ فحص البرنامج وتهيئته ✦ مطابقة التفعيل مع الجهاز ✦ النظام المحاسبي الموحد ✦',
  showLogo: true, showSteps: true, showDetails: true, showFp: true, showVer: true, showRingText: true, showPct: true, showBar: true, rotate: true, animate: true,
};
let file = '';
const init = DATA => { file = path.join(DATA, 'splash_cfg.json'); };
function get() {
  let o = {}; try { o = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) {}
  const c = { ...DEF, ...o }; if (!PRESETS[c.preset]) c.preset = 'ink'; return c;
}
function clean(a) {
  const c = { ...DEF };
  for (const k of Object.keys(DEF)) if (a && k in a && typeof a[k] === typeof DEF[k]) c[k] = a[k];
  c.title = String(c.title).slice(0, 40); c.sub = String(c.sub).slice(0, 90); c.stamp = String(c.stamp).slice(0, 12); c.stampSub = String(c.stampSub).slice(0, 20); c.ringText = String(c.ringText).slice(0, 160);
  if (!PRESETS[c.preset]) c.preset = 'ink'; if (c.accent && !/^#[0-9a-f]{6}$/i.test(c.accent)) c.accent = '';
  if (!['ledger', 'plain', 'glow', 'grid'].includes(c.bg)) c.bg = 'ledger'; if (!['segments', 'dots', 'none'].includes(c.ring)) c.ring = 'segments';
  if (!['sm', 'md', 'lg'].includes(c.size)) c.size = 'md'; if (!['fast', 'normal', 'slow'].includes(c.speed)) c.speed = 'normal';
  if (!['Cairo', 'Plex', 'Segoe'].includes(c.font)) c.font = 'Cairo'; c.radius = Math.max(0, Math.min(40, Math.round(+c.radius || 0)));
  return c;
}
function set(a) { const c = clean(a); fs.writeFileSync(file, JSON.stringify(c, null, 1)); return c; }
function reset() { try { fs.unlinkSync(file); } catch (_) {} return get(); }
const SIZE = { sm: 0.84, md: 1, lg: 1.2 }, DELAY = { fast: 120, normal: 260, slow: 520 }, HOLD = { fast: 350, normal: 900, slow: 1700 };
module.exports = { init, get, set, reset, clean, PRESETS, DEF, SIZE, DELAY, HOLD };
