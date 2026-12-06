// طبقة القاعدة: نفس بنية payroll.db القديمة (store + counters) بدون أي تحويل
const { DatabaseSync } = require('node:sqlite');

const KEY_FIELD = {
  users: 'id', settings: 'key', activity_log: 'id', employees: 'id', job_titles: 'id', employee_social: 'id',
  salary_changes: 'id', employee_job_data: 'id', certificate_log: 'id', payroll_month_attachments: 'key',
  bank_accounts: 'id', payroll_encoding_log: 'id', retired_employees: 'id', accounts: 'code', journal_entries: 'id',
  employee_advances: 'id', event_log: 'id', assistant_ocr: 'rel', sessions: null, license_meta: null,
};
const AUTO_ID = new Set(['users', 'activity_log', 'employees', 'job_titles', 'employee_social', 'salary_changes',
  'employee_job_data', 'certificate_log', 'bank_accounts', 'payroll_encoding_log', 'retired_employees',
  'journal_entries', 'employee_advances', 'event_log']);
const PER_PROGRAM = ['employees', 'job_titles', 'employee_social', 'salary_changes', 'employee_job_data', 'certificate_log',
  'payroll_month_attachments', 'payroll_encoding_log', 'retired_employees', 'employee_advances', 'journal_entries'];
for (const px of ['ct_', 'dw_']) for (const t of PER_PROGRAM) { KEY_FIELD[px + t] = KEY_FIELD[t]; if (AUTO_ID.has(t)) AUTO_ID.add(px + t); }
KEY_FIELD.dw_workers = KEY_FIELD.dw_payroll = 'id'; AUTO_ID.add('dw_workers'); AUTO_ID.add('dw_payroll');

let db = null, q = null;

function open(file) {
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=15000;');
  db.exec('CREATE TABLE IF NOT EXISTS store (table_name TEXT, key TEXT, data TEXT, PRIMARY KEY(table_name, key));' +
          'CREATE TABLE IF NOT EXISTS counters (table_name TEXT PRIMARY KEY, next_id INTEGER);' +
          "INSERT OR IGNORE INTO counters(table_name, next_id) VALUES('users', 1);");
  q = {
    all: db.prepare('SELECT data FROM store WHERE table_name=?'),
    one: db.prepare('SELECT data FROM store WHERE table_name=? AND key=?'),
    put: db.prepare('INSERT OR REPLACE INTO store(table_name,key,data) VALUES(?,?,?)'),
    del: db.prepare('DELETE FROM store WHERE table_name=? AND key=?'),
    cnt: db.prepare('SELECT COUNT(*) c FROM store WHERE table_name=?'),
    nid: db.prepare('SELECT next_id FROM counters WHERE table_name=?'),
    nidIns: db.prepare('INSERT INTO counters(table_name, next_id) VALUES(?, 2)'),
    nidUp: db.prepare('UPDATE counters SET next_id=? WHERE table_name=?'),
  };
}
const isOpen = () => !!db;
const parse = r => (r ? JSON.parse(r.data) : null);

function nextId(t) {
  const r = q.nid.get(t);
  if (!r) { q.nidIns.run(t); return 1; }
  q.nidUp.run(r.next_id + 1, t); return r.next_id;
}
function keyOf(t, v) {
  if (AUTO_ID.has(t)) { if (v.id == null) v.id = nextId(t); return v.id; }
  return v[KEY_FIELD[t]];
}
let depth = 0;   // معاملة وحدة حتى لو تداخلت الاستدعاءات
function tx(fn) {
  if (depth) { depth++; try { return fn(); } finally { depth--; } }
  db.exec('BEGIN'); depth = 1;
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { depth = 0; }
}

const getAll = t => q.all.all(t).map(parse);
const get = (t, k) => parse(q.one.get(t, String(k)));
const count = t => q.cnt.get(t).c;
let RO = null;   // وضع «للعرض فقط» بأمر المطوّر: تُمنع الكتابة عدا الجلسات وبيانات الترخيص
const roGuard = t => { if (RO && t !== 'sessions' && t !== 'license_meta' && t !== 'cloud_links') { const e = new Error(RO || 'البرنامج في وضع العرض فقط'); e.user = true; e.readonly = true; throw e; } };
const setReadonly = msg => { RO = msg || null; };
const del = (t, k) => { roGuard(t); q.del.run(t, String(k)); };
const put = (t, v) => tx(() => { roGuard(t); const k = keyOf(t, v); q.put.run(t, String(k), JSON.stringify(v)); return k; });
const putMany = (t, list) => tx(() => { roGuard(t); return list.map(v => { const k = keyOf(t, v); q.put.run(t, String(k), JSON.stringify(v)); return k; }); });
const putRaw = (t, k, v) => { roGuard(t); q.put.run(t, String(k), JSON.stringify(v)); };   // جداول بلا حقل مفتاح (sessions, license_meta)

function setting(key, def = null) { const v = get('settings', key); return v && typeof v === 'object' && 'value' in v ? v.value : def; }
function setSetting(key, value) { putRaw('settings', key, { key, value }); }

function sql(text, ...args) { const sel = /^\s*select/i.test(text); if (!sel) roGuard('store'); const st = db.prepare(text); return sel ? st.all(...args) : st.run(...args); }

function quickCheck() { const r = db.prepare('PRAGMA quick_check').all(); return r.length === 1 && Object.values(r[0])[0] === 'ok'; }
module.exports = { quickCheck, setReadonly, open, isOpen, getAll, get, count, put, putMany, putRaw, del, setting, setSetting, sql, tx, KEY_FIELD };
