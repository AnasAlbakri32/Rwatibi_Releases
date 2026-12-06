// الدخول وكلمات المرور: نفس صيغة التخزين القديمة (pbkdf2_sha256$iter$salt$hash أو SHA-256 قديم)
const crypto = require('crypto');
const { promisify } = require('util');
const S = require('./store');
const pbkdf2 = promisify(crypto.pbkdf2);
const ITER = 200000, TTL = 30 * 24 * 3600;

async function hash(text) {
  const salt = crypto.randomBytes(16);
  const dk = await pbkdf2(Buffer.from(text || '', 'utf8'), salt, ITER, 32, 'sha256');
  return `pbkdf2_sha256$${ITER}$${salt.toString('hex')}$${dk.toString('hex')}`;
}
async function verify(stored, text) {
  stored = String(stored || ''); text = text || '';
  if (!stored) return false;
  if (stored.startsWith('pbkdf2_sha256$')) {
    try {
      const [, it, salt, h] = stored.split('$');
      const dk = await pbkdf2(Buffer.from(text, 'utf8'), Buffer.from(salt, 'hex'), parseInt(it, 10), h.length / 2, 'sha256');
      return crypto.timingSafeEqual(dk, Buffer.from(h, 'hex'));
    } catch (_) { return false; }
  }
  if (stored.length === 64) return crypto.createHash('sha256').update(text, 'utf8').digest('hex') === stored.toLowerCase();
  return false;
}
const needsRehash = s => !String(s || '').startsWith('pbkdf2_sha256$');
const clean = u => { if (!u) return u; const c = { ...u }; delete c.password_hash; delete c.security_a_hash; return c; };
const findUser = name => S.getAll('users').find(u => String(u.username || '').trim().toLowerCase() === String(name || '').trim().toLowerCase());

function logActivity(user, action, id, desc) {
  try {
    S.put('activity_log', { timestamp: new Date().toISOString(), user: user ? user.username : '—', action, entity_type: 'users',
      entity_id: id ? String(id) : '', description: desc || '', snapshot: null, restored: false });
  } catch (_) {}
}

async function login({ username, password, remember }) {
  if (!String(username || '').trim() || !password) return { ok: false, error: 'invalid_login' };
  const u = findUser(username);
  if (!u || !(await verify(u.password_hash, password))) return { ok: false, error: 'invalid_login' };
  if (needsRehash(u.password_hash)) { u.password_hash = await hash(password); S.put('users', u); }
  if (u.disabled) return { ok: false, error: 'account_disabled' };
  let token = null;
  if (remember) { token = crypto.randomBytes(32).toString('hex'); S.putRaw('sessions', token, { user_id: u.id, last_seen: Date.now() / 1000 }); }
  logActivity(u, 'login', u.id, u.username);
  return { ok: true, user: clean(u), token };
}

function restore(token) {
  if (!token) return null;
  const s = S.get('sessions', token), now = Date.now() / 1000;
  if (!s) return null;
  if (now - (s.last_seen || 0) > TTL) { S.del('sessions', token); return null; }
  const u = S.get('users', s.user_id);
  if (!u || u.disabled) return null;
  if (now - s.last_seen > 300) S.putRaw('sessions', token, { user_id: s.user_id, last_seen: now });
  return clean(u);
}

function logout(user, token) {
  if (token) S.del('sessions', token);
  if (user) logActivity(user, 'logout', user.id, user.username);
}

async function setupManager({ username, full_name, password, security_q, security_a }) {
  if (S.count('users') > 0) return { ok: false, error: 'exists' };
  username = String(username || '').trim(); full_name = String(full_name || '').trim();
  if (!username || /\s/.test(username) || !full_name) return { ok: false, error: 'invalid' };
  if (String(password || '').length < 8) return { ok: false, error: 'password_too_short' };
  const u = { username, full_name, role: 'manager', password_hash: await hash(password), created_at: new Date().toISOString() };
  if (security_q && security_a) { u.security_q = security_q; u.security_a_hash = await hash(String(security_a).trim().toLowerCase()); }
  u.id = S.put('users', u);
  logActivity(u, 'create', u.id, `${full_name} (${username})`);
  return { ok: true };
}

module.exports = { login, restore, logout, setupManager, clean, hash, verify };
