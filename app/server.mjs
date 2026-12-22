// Muralla server. Node 22.13+ only, no third-party packages.
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readFileSync, mkdirSync, existsSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scrypt = promisify(scryptCb);
const here = dirname(fileURLToPath(import.meta.url));
const env = process.env;
const cfg = {
  port: Number(env.PORT || 8080),
  host: env.HOST || '127.0.0.1',
  data: env.DATA_DIR || join(here, 'data'),
  demo: env.DEMO === '1',
  https: env.HTTPS === '1',
  proxy: env.TRUST_PROXY === '1',
  org: env.ORG_NAME || (env.DEMO === '1' ? 'Caja Valle Claro (ficticia)' : 'Muralla'),
  hook: env.RESPONSE_WEBHOOK || '',
  hookKey: env.RESPONSE_SECRET || '',
  site: /^https?:\/\//.test(env.SITE_URL || '') ? env.SITE_URL : '',
  retention: Number(env.RETENTION_DAYS || 730),
  drillStep: Number(env.DRILL_STEP_MS || 1900),
};
const log = (level, msg, extra = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), level, msg, ...extra }));
if (!Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535) {
  log('fatal', 'PORT must be an integer between 1 and 65535');
  process.exit(1);
}
if (!Number.isInteger(cfg.retention) || cfg.retention < 1) {
  log('fatal', 'RETENTION_DAYS must be a positive integer');
  process.exit(1);
}
if (!Number.isFinite(cfg.drillStep) || cfg.drillStep <= 0) {
  log('fatal', 'DRILL_STEP_MS must be a positive number');
  process.exit(1);
}
if (cfg.hook && (!/^https:\/\//.test(cfg.hook) || cfg.hookKey.length < 24)) {
  log('fatal', 'RESPONSE_WEBHOOK must be https and RESPONSE_SECRET at least 24 characters');
  process.exit(1);
}
mkdirSync(join(cfg.data, 'backups'), { recursive: true, mode: 0o700 });

/* Secrets live beside the database, never inside it. */
const secret = (name, given) => {
  if (given) return given;
  const f = join(cfg.data, name);
  if (!existsSync(f)) writeFileSync(f, randomBytes(32).toString('hex'), { mode: 0o600 });
  return readFileSync(f, 'utf8').trim();
};
const auditKey = secret('audit.key', env.AUDIT_KEY);
const ingestToken = secret('ingest.token', env.INGEST_TOKEN);

const db = new DatabaseSync(join(cfg.data, 'muralla.db'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN('admin','analyst','auditor')), salt TEXT NOT NULL, hash TEXT NOT NULL, totp TEXT, totp_on INTEGER DEFAULT 0, totp_step INTEGER DEFAULT 0, fails INTEGER DEFAULT 0, locked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL, seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS assets(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, en TEXT);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, asset INTEGER NOT NULL REFERENCES assets(id), source TEXT NOT NULL, type TEXT NOT NULL, level INTEGER NOT NULL, actor TEXT, ip TEXT, n INTEGER DEFAULT 0, text TEXT, ext TEXT UNIQUE, drill INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS ev_actor ON events(actor,type,ts);
CREATE INDEX IF NOT EXISTS ev_ts ON events(ts);
CREATE TABLE IF NOT EXISTS incidents(id INTEGER PRIMARY KEY, opened INTEGER NOT NULL, asset INTEGER NOT NULL REFERENCES assets(id), rule TEXT NOT NULL, actor TEXT, n INTEGER DEFAULT 0, contained INTEGER, how TEXT, closed INTEGER, closed_by TEXT, drill INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS incident_events(incident INTEGER NOT NULL REFERENCES incidents(id), event INTEGER NOT NULL, ts INTEGER, type TEXT, actor TEXT, ip TEXT, n INTEGER, text TEXT, PRIMARY KEY(incident,event));
CREATE TABLE IF NOT EXISTS tasks(incident INTEGER NOT NULL REFERENCES incidents(id), k TEXT NOT NULL, by TEXT, at INTEGER, PRIMARY KEY(incident,k));
CREATE TABLE IF NOT EXISTS weak(id INTEGER PRIMARY KEY, asset INTEGER NOT NULL REFERENCES assets(id), title TEXT NOT NULL, en TEXT, level TEXT NOT NULL CHECK(level IN('high','medium','low')), source TEXT NOT NULL, found INTEGER NOT NULL, fixed INTEGER, by TEXT, ext TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS audit(seq INTEGER PRIMARY KEY, ts INTEGER NOT NULL, who TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, prev TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
`);
const cache = new Map();
const q = (sql) => cache.get(sql) || (cache.set(sql, db.prepare(sql)), cache.get(sql));
let inTx = false, head = null;
const flushHead = () => { if (head && !inTx) { writeFileSync(join(cfg.data, 'audit.head'), head, { mode: 0o600 }); head = null; } };
const tx = (fn) => { db.exec('BEGIN IMMEDIATE'); inTx = true; try { const r = fn(); db.exec('COMMIT'); inTx = false; flushHead(); return r; } catch (e) { inTx = false; head = null; db.exec('ROLLBACK'); throw e; } };
const meta = (k, v) => v === undefined ? q('SELECT v FROM meta WHERE k=?').get(k)?.v : q('INSERT INTO meta VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, String(v));

/* Append-only log. Each row is keyed to the one before it, so an edit or a removed row shows. */
const seal = (r) => createHmac('sha256', auditKey).update(JSON.stringify([r.seq, r.ts, r.who, r.action, r.detail, r.prev])).digest('hex');
function audit(who, action, detail = '') {
  const last = q('SELECT seq,hash FROM audit ORDER BY seq DESC LIMIT 1').get();
  const r = { seq: (last?.seq || 0) + 1, ts: Date.now(), who, action, detail: String(detail).slice(0, 300), prev: last?.hash || 'start' };
  r.hash = seal(r);
  q('INSERT INTO audit VALUES(?,?,?,?,?,?,?)').run(r.seq, r.ts, r.who, r.action, r.detail, r.prev, r.hash);
  head = `${r.seq} ${r.hash}`; flushHead();
}
function verifyAudit() {
  let prev = 'start', seq = 0;
  for (const r of db.prepare('SELECT * FROM audit ORDER BY seq').iterate()) {
    if (r.seq !== seq + 1 || r.prev !== prev || r.hash !== seal(r)) return { ok: false, at: seq + 1, rows: seq };
    prev = r.hash; seq = r.seq;
  }
  const f = join(cfg.data, 'audit.head');
  if (seq) { // the saved head catches rows cut from the end
    const [n, h] = existsSync(f) ? readFileSync(f, 'utf8').split(' ') : [];
    if (!h || Number(n) > seq || db.prepare('SELECT hash FROM audit WHERE seq=?').get(Number(n))?.hash !== h) return { ok: false, at: seq + 1, rows: seq };
  }
  return { ok: true, rows: seq };
}

/* Passwords and second factor */
const SC = { N: 1 << 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const hashPw = async (pw, salt) => (await scrypt(pw.normalize('NFKC'), salt, 32, SC)).toString('hex');
const same = (a, b) => { const x = createHash('sha256').update(String(a)).digest(), y = createHash('sha256').update(String(b)).digest(); return timingSafeEqual(x, y); };
const sha = (s) => createHash('sha256').update(s).digest('hex');
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32 = (buf) => { let bits = '', out = ''; for (const b of buf) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)]; return out; };
const unb32 = (s) => { let bits = ''; for (const c of s) bits += B32.indexOf(c).toString(2).padStart(5, '0'); return Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2))); };
export const totp = (key, step) => {
  const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', unb32(key)).update(m).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
};
function checkTotp(u, code) {
  const now = Math.floor(Date.now() / 30000);
  for (const s of [now - 1, now, now + 1]) if (s > u.totp_step && same(totp(u.totp, s), code || '')) { q('UPDATE users SET totp_step=? WHERE id=?').run(s, u.id); return true; }
  return false;
}
async function addUser(email, name, role, pw) {
  const salt = randomBytes(16).toString('hex');
  q('INSERT INTO users(email,name,role,salt,hash) VALUES(?,?,?,?,?)').run(email, name, role, salt, await hashPw(pw, salt));
}

/* Live updates */
const streams = new Map();
let pending = null;
const changed = () => { pending ||= setTimeout(() => { pending = null; for (const r of streams.keys()) r.write('event: change\ndata: 1\n\n'); }, 60); };
setInterval(() => { for (const [r, sid] of streams) { if (!q('SELECT 1 x FROM sessions WHERE id=? AND expires>?').get(sid, Date.now())) r.end(); else r.write(': ok\n\n'); } }, 20000).unref();

/* Detection */
const TASKS = ['sbs', 'scope', 'anpd', 'clients', 'second'];
const MIN = 60000;
function assetId(name) {
  if (name !== undefined && name !== null && typeof name !== 'string' && typeof name !== 'number') throw new Http(400, 'bad_row');
  const n = String(name || 'Sin nombre').trim().slice(0, 60) || 'Sin nombre';
  const row = q('SELECT id FROM assets WHERE name=?').get(n);
  if (row) return row.id;
  if (q('SELECT count(*) n FROM assets').get().n >= 300) throw new Http(409, 'asset_limit');
  return Number(q('INSERT INTO assets(name) VALUES(?)').run(n).lastInsertRowid);
}
function record(e) {
  let id;
  try {
    id = Number(q('INSERT INTO events(ts,asset,source,type,level,actor,ip,n,text,ext,drill) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
      .run(e.ts, e.asset, e.source, e.type, e.level, e.actor, e.ip, e.n || 0, e.text || null, e.ext || null, e.drill ? 1 : 0).lastInsertRowid);
  } catch (x) { if (/UNIQUE/.test(x.message)) return null; throw x; }
  const hit = detect(e);
  if (hit) openIncident(hit, e);
  changed();
  return id;
}
function detect(e) {
  const d = e.drill ? 1 : 0;
  const fails = (since) => q('SELECT count(*) n FROM events WHERE actor=? AND type=? AND ts BETWEEN ? AND ? AND drill=?').get(e.actor, 'login_failed', since, e.ts, d).n;
  if (e.type === 'export' && e.n >= 1000) return 'export';
  if (e.type === 'login_ok' && e.actor && fails(e.ts - 10 * MIN) >= 10) return 'takeover';
  if (e.type === 'file_changed' && q('SELECT count(*) n FROM events WHERE asset=? AND type=? AND ts BETWEEN ? AND ? AND drill=?').get(e.asset, 'file_changed', e.ts - MIN, e.ts, d).n >= 40) return 'ransom';
  if (e.level >= 12) return 'critical';
  return null;
}
function openIncident(rule, e) {
  const d = e.drill ? 1 : 0;
  const open = q('SELECT * FROM incidents WHERE closed IS NULL AND drill=? AND (asset=? OR (actor IS NOT NULL AND actor=?)) ORDER BY id DESC').get(d, e.asset, e.actor);
  let id = open?.id;
  if (!open) {
    id = Number(q('INSERT INTO incidents(opened,asset,rule,actor,n,drill) VALUES(?,?,?,?,?,?)').run(Date.now(), e.asset, rule, e.actor, e.n || 0, d).lastInsertRowid);
    for (const k of TASKS) q('INSERT INTO tasks(incident,k) VALUES(?,?)').run(id, k);
    audit('motor', 'incident_open', `#${id} ${rule}`);
  } else if (rule === 'export' && open.rule !== 'export') {
    q('UPDATE incidents SET rule=?,asset=?,n=?,contained=NULL,how=NULL WHERE id=?').run(rule, e.asset, e.n, id);
    audit('motor', 'incident_worse', `#${id} ${rule}`);
  }
  linkEvidence(id, e);
  const inc = q('SELECT * FROM incidents WHERE id=?').get(id);
  if (!inc.contained && inc.actor && ['export', 'takeover'].includes(rule)) {
    if (d) { if (rule === 'export') later(() => contain(id, 'motor'), cfg.drillStep * 2); }
    else if (meta('auto') === '1') contain(id, 'motor');
  }
}
/* Evidence is copied, so clearing old events never empties an incident. */
function linkEvidence(id, e) {
  q(`INSERT OR IGNORE INTO incident_events SELECT ?,id,ts,type,actor,ip,n,text FROM events WHERE drill=? AND ts>? AND (asset=? OR (actor IS NOT NULL AND actor=?)) ORDER BY id DESC LIMIT 200`).run(id, e.drill ? 1 : 0, e.ts - 30 * MIN, e.asset, e.actor);
}
async function contain(id, who) {
  const i = q('SELECT * FROM incidents WHERE id=?').get(id);
  if (!i || i.contained || i.closed) return;
  let how = 'drill';
  if (!i.drill) {
    if (!cfg.hook) { audit(who, 'contain_unavailable', `#${id}`); q("UPDATE incidents SET how='manual' WHERE id=?").run(id); return changed(); }
    const body = JSON.stringify({ action: 'suspend_account', incident: id, account: i.actor, at: new Date().toISOString() });
    try {
      const r = await fetch(cfg.hook, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(8000), headers: { 'content-type': 'application/json', 'x-muralla-signature': createHmac('sha256', cfg.hookKey).update(body).digest('hex') } });
      if (!r.ok) throw new Error('status ' + r.status);
      how = 'sent';
    } catch (x) { log('error', 'response webhook failed', { incident: id, err: x.message }); audit(who, 'contain_failed', `#${id}`); q("UPDATE incidents SET how='failed' WHERE id=?").run(id); return changed(); }
  }
  tx(() => { q('UPDATE incidents SET contained=?,how=? WHERE id=? AND contained IS NULL').run(Date.now(), how, id); audit(who, 'contained', `#${id} ${how}`); });
  changed();
}

/* Drill: pushes tagged events through the same detection path as real ones. */
let timers = [];
const later = (fn, ms) => timers.push(setTimeout(() => Promise.resolve().then(fn).catch((e) => log('error', 'timer', { err: e.message })), ms));
function drill(who) {
  if (q('SELECT 1 x FROM incidents WHERE drill=1 AND closed IS NULL').get() || Number(meta('drill') || 0) > Date.now()) throw new Http(409, 'drill_running');
  const s = cfg.drillStep, ids = q('SELECT id FROM assets ORDER BY id').all().map((r) => r.id);
  if (ids.length < 2) throw new Http(409, 'no_assets');
  meta('drill', Date.now() + s * 4);
  audit(who, 'drill_start');
  const door = ids[4] ?? ids[0], target = ids.slice(1).filter((x) => x !== (ids[4] ?? ids[0]))[Math.floor(ids.length * 0.5)] ?? ids[1], run = randomBytes(3).toString('hex');
  const ev = (type, asset, level, n = 0) => record({ ts: Date.now(), asset, source: 'simulacro', type, level, actor: 'proveedor-' + run, ip: '203.0.113.24', n, drill: true });
  for (let i = 0; i < 14; i++) later(() => ev('login_failed', door, 5), (i * s) / 14);
  later(() => ev('login_ok', door, 8), s * 1.5);
  later(() => ev('export', target, 13, 1240), s * 2.8);
}

/* Connectors */
// Ingest fields must be scalars: an object/array/boolean would otherwise be
// stored as "[object Object]" / "true" and pollute actor and asset grouping.
const str = (v, n = 120) => {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string' && typeof v !== 'number') throw new Http(400, 'bad_row');
  return String(v).slice(0, n);
};
const num = (v) => {
  if (v === undefined || v === null) return NaN;
  if (typeof v !== 'number' && typeof v !== 'string') throw new Http(400, 'bad_row');
  return Number(v);
};
function fromWazuh(a) {
  if (!a.rule || typeof a.rule !== 'object' || Array.isArray(a.rule)) throw new Http(400, 'bad_row');
  if (a.rule.groups !== undefined && !Array.isArray(a.rule.groups)) throw new Http(400, 'bad_row');
  if ((a.agent !== undefined && (typeof a.agent !== 'object' || a.agent === null || Array.isArray(a.agent))) || (a.data !== undefined && (typeof a.data !== 'object' || a.data === null || Array.isArray(a.data)))) throw new Http(400, 'bad_row');
  const g = a.rule.groups || [], d = a.data || {};
  const type = g.includes('authentication_failed') || g.includes('authentication_failures') ? 'login_failed' : g.includes('authentication_success') ? 'login_ok' : g.includes('syscheck') ? 'file_changed' : 'alert';
  const ts = Date.parse(a.timestamp);
  return { ts: Number.isFinite(ts) ? Math.min(ts, Date.now()) : Date.now(), asset: assetId(a.agent?.name), source: 'wazuh', type, level: Math.max(0, Math.min(16, num(a.rule.level) || 0)), actor: str(d.dstuser || d.srcuser || d.win?.eventdata?.targetUserName), ip: str(d.srcip || d.win?.eventdata?.ipAddress, 45), text: str(a.rule.description, 240), ext: a.id ? 'wz:' + str(a.id, 80) : null };
}
function fromNative(e) {
  if (!['login_failed', 'login_ok', 'export', 'file_changed', 'alert'].includes(e.type)) throw new Http(400, 'bad_type');
  const ts = Date.parse(e.time);
  return { ts: Number.isFinite(ts) ? Math.min(ts, Date.now()) : Date.now(), asset: assetId(e.system), source: str(e.source || 'api', 40), type: e.type, level: Math.max(0, Math.min(16, num(e.level) || 3)), actor: str(e.account), ip: str(e.ip, 45), n: Math.max(0, Math.min(1e12, Math.trunc(num(e.count)) || 0)), text: str(e.text, 240), ext: e.id ? 'api:' + str(e.id, 80) : null };
}
function importNuclei(rows) {
  let added = 0;
  for (const r of rows) {
    const sev = { critical: 'high', high: 'high', medium: 'medium', low: 'low' }[String(r.info?.severity || '').trim().toLowerCase()];
    if (!sev || !r['template-id']) continue;
    // Skip (like a missing severity) rather than store coerced objects.
    if ([r['template-id'], r.host, r['matched-at'], r.info?.name].some((v) => v !== undefined && v !== null && typeof v !== 'string' && typeof v !== 'number')) continue;
    let host = str(r.host || r['matched-at'] || 'web', 200);
    try { host = new URL(host).hostname; } catch { /* already a bare host */ }
    const x = q('INSERT INTO weak(asset,title,level,source,found,ext) VALUES(?,?,?,?,?,?) ON CONFLICT(ext) DO UPDATE SET fixed=NULL,by=NULL WHERE fixed IS NOT NULL').run(assetId(host), str(r.info.name || r['template-id'], 160), sev, 'nuclei', Date.now(), sha(r['template-id'] + '|' + (r['matched-at'] || host)));
    added += Number(x.changes);
  }
  meta('scan', Date.now());
  audit('nuclei', 'scan_import', `${added}`);
  changed();
  return added;
}

/* What the screen needs, in one read */
function state(me) {
  const inc = q('SELECT i.*,a.name,a.en FROM incidents i JOIN assets a ON a.id=i.asset ORDER BY i.id DESC LIMIT 60').all();
  const weak = q('SELECT w.*,a.name,a.en aen FROM weak w JOIN assets a ON a.id=w.asset ORDER BY w.fixed IS NOT NULL, CASE w.level WHEN \'high\' THEN 0 WHEN \'medium\' THEN 1 ELSE 2 END, w.id LIMIT 500').all();
  const st = new Map();
  for (const w of weak) if (!w.fixed && w.level !== 'low') st.set(w.asset, 'weak');
  for (const i of q('SELECT asset,contained FROM incidents WHERE closed IS NULL ORDER BY contained IS NULL').all()) st.set(i.asset, i.contained ? 'held' : 'breach');
  for (const i of inc) i.tasks = q('SELECT k,by,at FROM tasks WHERE incident=?').all(i.id).sort((a, b) => TASKS.indexOf(a.k) - TASKS.indexOf(b.k));
  const since = Date.now() - 864e5, act = new Map(q('SELECT asset,count(*) n FROM events WHERE ts>? GROUP BY asset').all(since).map((r) => [r.asset, r.n]));
  const hours = Array.from({ length: 24 }, () => [0, 0]);
  for (const r of q("SELECT CAST((?-ts)/3600000 AS INTEGER) h,type,count(*) n FROM events WHERE ts>? AND type IN('login_ok','login_failed') GROUP BY h,type").all(Date.now(), since)) if (r.h >= 0 && r.h < 24) hours[23 - r.h][r.type === 'login_ok' ? 0 : 1] = r.n;
  return {
    hours, now: Date.now(), org: cfg.org, site: cfg.site, demo: cfg.demo, hook: !!cfg.hook, auto: meta('auto') === '1', drillUntil: Number(meta('drill') || 0),
    me: { email: me.email, name: me.name, role: me.role, totp: !!me.totp_on },
    assets: q('SELECT * FROM assets ORDER BY id').all().map((a) => ({ ...a, state: st.get(a.id) || 'calm', n: act.get(a.id) || 0 })),
    events: q('SELECT e.id,e.ts,e.asset,e.type,e.level,e.actor,e.ip,e.n,e.text,e.drill,e.source,a.name,a.en FROM events e JOIN assets a ON a.id=e.asset ORDER BY e.ts DESC,e.id DESC LIMIT 60').all(),
    incidents: inc, weak, checks: checks(),
  };
}
let chainAt = 0, chain;
function checks() {
  if (Date.now() - chainAt > 15000) { chain = verifyAudit(); chainAt = Date.now(); }
  const day = 864e5, now = Date.now(), n = (s, ...a) => q(s).get(...a).n;
  const drillAt = q("SELECT max(ts) n FROM audit WHERE action='drill_start'").get().n;
  const late = n("SELECT count(*) n FROM incidents i JOIN tasks t ON t.incident=i.id WHERE i.drill=0 AND t.k='sbs' AND t.at IS NULL AND i.closed IS NULL");
  const users = n('SELECT count(*) n FROM users'), two = n('SELECT count(*) n FROM users WHERE totp_on=1'), scan = Number(meta('scan') || 0);
  const old = n("SELECT count(*) n FROM weak WHERE fixed IS NULL AND level='high' AND found<?", now - 30 * day);
  return [
    { k: 'drill', art: '13', ok: !!drillAt && now - drillAt < 90 * day, at: drillAt },
    { k: 'report', art: '15', ok: late === 0, n: late },
    { k: 'chain', ok: chain.ok, n: chain.ok ? chain.rows : chain.at },
    { k: 'two', ok: two === users, n: two, of: users },
    { k: 'scan', ok: now - scan < 30 * day, at: scan || null },
    { k: 'old', ok: old === 0, n: old },
  ];
}

/* HTTP */
class Http extends Error { constructor(code, key) { super(key); this.code = code; } }
const files = {};
for (const [url, f, type] of [['/', 'index.html', 'text/html; charset=utf-8'], ['/app.css', 'app.css', 'text/css'], ['/app.js', 'app.js', 'text/javascript'], ['/text.js', 'text.js', 'text/javascript'], ['/relief.js', 'relief.js', 'text/javascript'], ['/host.woff2', 'host.woff2', 'font/woff2'], ['/icon.svg', 'icon.svg', 'image/svg+xml']]) {
  const body = readFileSync(join(here, 'public', f)); files[url] = { body, type, tag: '"' + createHash('sha256').update(body).digest('hex').slice(0, 20) + '"' };
}
const HEAD = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()', ...(cfg.https ? { 'strict-transport-security': 'max-age=31536000' } : {}),
};
const buckets = new Map();
setInterval(() => { const t = Date.now(); for (const [k, b] of buckets) if (b.until < t) buckets.delete(k); }, 60000).unref();
const limit = (key, max, ms) => { const t = Date.now(); let b = buckets.get(key); if (!b || b.until < t) buckets.set(key, (b = { n: 0, until: t + ms })); if (++b.n > max) throw new Http(429, 'slow_down'); };
async function body(req, max = 1 << 20) {
  const parts = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > max) throw new Http(413, 'too_big'); parts.push(c); }
  return Buffer.concat(parts).toString('utf8');
}
const json = async (req, max = 16384) => { try { const v = JSON.parse((await body(req, max)) || '{}'); if (!v || typeof v !== 'object' || Array.isArray(v)) throw 0; return v; } catch (e) { if (e instanceof Http) throw e; throw new Http(400, 'bad_json'); } };
const send = (res, code, v, extra = {}) => { res.writeHead(code, { ...HEAD, 'content-type': 'application/json', 'cache-control': 'no-store', ...extra }); res.end(JSON.stringify(v)); };
const CK = cfg.https ? '__Host-muralla' : 'muralla';
const cookie = (v, age) => `${CK}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${cfg.https ? '; Secure' : ''}`;
const sidOf = (req) => { const m = (req.headers.cookie || '').split(/; */).find((c) => c.startsWith(CK + '=')); return m ? sha(m.slice(CK.length + 1)) : null; };
function user(req) {
  const id = sidOf(req), now = Date.now();
  const s = id && q('SELECT * FROM sessions WHERE id=? AND expires>? AND seen>?').get(id, now, now - 30 * MIN);
  if (!s) throw new Http(401, 'sign_in');
  if (now - s.seen > MIN) q('UPDATE sessions SET seen=? WHERE id=?').run(now, id);
  return { ...q('SELECT * FROM users WHERE id=?').get(s.user), sid: id };
}
const need = (u, ...roles) => { if (!roles.includes(u.role)) throw new Http(403, 'not_allowed'); };
const dummy = randomBytes(16).toString('hex');
let hashing = 0;

async function login(req, res, ip) {
  limit('login:' + ip, 20, 10 * MIN);
  const b = await json(req), now = Date.now();
  if (hashing >= 4) throw new Http(503, 'slow_down');
  const u = q('SELECT * FROM users WHERE email=?').get(String(b.email || '').trim().toLowerCase());
  hashing++;
  let ok; try { ok = same(await hashPw(String(b.password || '').slice(0, 200), u?.salt || dummy), u?.hash || 'x'); } finally { hashing--; }
  if (u && u.locked > now) throw new Http(429, 'locked');
  if (!u || !ok) {
    if (u) { const f = u.fails + 1; q('UPDATE users SET fails=?,locked=? WHERE id=?').run(f >= 5 ? 0 : f, f >= 5 ? now + 15 * MIN : 0, u.id); audit(u.email, f >= 5 ? 'login_locked' : 'login_failed', ip); }
    throw new Http(401, 'bad_login');
  }
  if (u.totp_on) {
    if (!b.code) throw new Http(401, 'need_code');
    if (!checkTotp(u, String(b.code).replace(/\D/g, ''))) {
      const f = u.fails + 1; q('UPDATE users SET fails=?,locked=? WHERE id=?').run(f >= 5 ? 0 : f, f >= 5 ? now + 15 * MIN : 0, u.id);
      audit(u.email, 'login_failed', ip + ' code'); throw new Http(401, 'bad_code');
    }
  }
  const tok = randomBytes(32).toString('base64url');
  q('UPDATE users SET fails=0,locked=0 WHERE id=?').run(u.id);
  q('INSERT INTO sessions VALUES(?,?,?,?)').run(sha(tok), u.id, now + 8 * 60 * MIN, now);
  audit(u.email, 'login', ip);
  send(res, 200, { ok: true }, { 'set-cookie': cookie(tok, 8 * 3600) });
}

async function api(req, res, path, ip) {
  const M = req.method, key = M + ' ' + path;
  if (key === 'GET /api/health') { q('SELECT 1 x').get(); return send(res, 200, { ok: true }); }
  if (path === '/api/ingest' || path === '/api/import/nuclei') {
    if (M !== 'POST') throw new Http(405, 'method');
    limit('ingest:' + ip, 3000, MIN);
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ') || !same(auth.slice(7), ingestToken)) throw new Http(401, 'bad_token');
    const raw = await body(req, path === '/api/ingest' ? 1 << 20 : 8 << 20);
    let rows;
    try { const t = raw.trim(); rows = t.startsWith('[') ? JSON.parse(t) : t.split('\n').length > 1 && t.split('\n').every((l) => !l.trim() || l.trim().startsWith('{') && l.trim().endsWith('}')) ? t.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)) : [JSON.parse(t)]; } catch { throw new Http(400, 'bad_json'); }
    if (rows.length > 5000 || rows.some((r) => !r || typeof r !== 'object')) throw new Http(400, 'bad_rows');
    if (path !== '/api/ingest') return send(res, 200, { added: tx(() => importNuclei(rows)) });
    const list = rows.flatMap((r) => (Array.isArray(r.events) ? r.events : [r]));
    if (list.length > 5000 || list.some((r) => !r || typeof r !== 'object' || Array.isArray(r))) throw new Http(400, 'bad_rows');
    const n = tx(() => list.reduce((a, r) => a + (record(r.rule ? fromWazuh(r) : fromNative(r)) ? 1 : 0), 0));
    return send(res, 202, { accepted: n, duplicate: list.length - n });
  }
  limit('api:' + ip, 600, MIN);
  if (M !== 'GET') {
    const o = req.headers.origin;
    let originHost = null;
    if (o) { try { originHost = new URL(o).host; } catch { originHost = ''; } }
    if (req.headers['x-muralla'] !== '1' || (o && originHost !== req.headers.host)) throw new Http(403, 'origin');
  }
  if (key === 'POST /api/login') return login(req, res, ip);
  if (key === 'GET /api/hello') return send(res, 200, { org: cfg.org, demo: cfg.demo });
  const me = user(req);
  if (key === 'GET /api/state') return send(res, 200, state(me));
  if (key === 'GET /api/stream') {
    if ([...streams.values()].filter((s) => s === me.sid).length >= 6) throw new Http(429, 'slow_down');
    res.writeHead(200, { ...HEAD, 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    res.write('retry: 2000\nevent: change\ndata: 1\n\n'); streams.set(res, me.sid);
    return req.on('close', () => streams.delete(res));
  }
  if (key === 'POST /api/logout') { q('DELETE FROM sessions WHERE id=?').run(me.sid); audit(me.email, 'logout'); for (const [r, s] of streams) if (s === me.sid) r.end(); return send(res, 200, { ok: true }, { 'set-cookie': cookie('', 0) }); }
  if (key === 'GET /api/audit') return send(res, 200, { rows: q('SELECT seq,ts,who,action,detail,hash FROM audit ORDER BY seq DESC LIMIT 100').all(), check: verifyAudit() });
  if (key === 'POST /api/drill') { need(me, 'admin', 'analyst'); drill(me.email); changed(); return send(res, 202, { ok: true }); }
  if (key === 'POST /api/auto') { need(me, 'admin'); const b = await json(req); meta('auto', b.on ? 1 : 0); audit(me.email, 'auto', b.on ? 'on' : 'off'); changed(); return send(res, 200, { ok: true }); }
  if (key === 'POST /api/assets') { need(me, 'admin'); const rawName = (await json(req)).name; const n = (typeof rawName === 'string' ? rawName : '').trim(); if (n.length < 2 || n.length > 60) throw new Http(400, 'bad_name'); if (q('SELECT 1 x FROM assets WHERE name=?').get(n)) throw new Http(409, 'exists'); assetId(n); audit(me.email, 'asset_add', n); changed(); return send(res, 201, { ok: true }); }
  if (key === 'POST /api/users') {
    need(me, 'admin'); const b = await json(req), email = (typeof b.email === 'string' ? b.email : '').trim().toLowerCase(), pw = typeof b.password === 'string' ? b.password : '';
    if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/.test(email) || !['admin', 'analyst', 'auditor'].includes(b.role) || pw.length < 12 || pw.length > 200 || (b.name !== undefined && typeof b.name !== 'string')) throw new Http(400, 'bad_user');
    if (q('SELECT 1 x FROM users WHERE email=?').get(email)) throw new Http(409, 'exists');
    await addUser(email, str(b.name || email, 60), b.role, pw); audit(me.email, 'user_add', `${email} ${b.role}`); changed(); return send(res, 201, { ok: true });
  }
  if (key === 'POST /api/totp/start') { if (me.totp_on) throw new Http(409, 'exists'); const k = b32(randomBytes(20)); q('UPDATE users SET totp=? WHERE id=?').run(k, me.id); return send(res, 200, { key: k, uri: `otpauth://totp/Muralla:${encodeURIComponent(me.email)}?secret=${k}&issuer=Muralla` }); }
  if (key === 'POST /api/totp/confirm') { limit('totp:' + me.id, 8, 10 * MIN); const b = await json(req); if (me.totp_on || !me.totp || !checkTotp(me, String(b.code || '').replace(/\D/g, ''))) throw new Http(400, 'bad_code'); q('UPDATE users SET totp_on=1 WHERE id=?').run(me.id); q('DELETE FROM sessions WHERE user=? AND id<>?').run(me.id, me.sid); audit(me.email, 'totp_on'); changed(); return send(res, 200, { ok: true }); }
  let m;
  if ((m = path.match(/^\/api\/incidents\/(\d{1,9})(?:\/(contain|close|task))?$/))) {
    const i = q('SELECT * FROM incidents WHERE id=?').get(Number(m[1])); if (!i) throw new Http(404, 'not_found');
    if (M === 'GET' && !m[2]) return send(res, 200, { events: q('SELECT event id,ts,type,actor,ip,n,text FROM incident_events WHERE incident=? ORDER BY ts,event').all(i.id), log: q("SELECT ts,who,action,detail FROM audit WHERE (detail=? OR detail LIKE ?) ORDER BY seq").all('#' + i.id, `#${i.id} %`) });
    if (M !== 'POST') throw new Http(405, 'method');
    need(me, 'admin', 'analyst'); if (i.closed) throw new Http(409, 'closed');
    if (m[2] === 'contain') { const b = await json(req); if (b.manual && !i.drill) tx(() => { q("UPDATE incidents SET contained=?,how='manual_done' WHERE id=? AND contained IS NULL").run(Date.now(), i.id); audit(me.email, 'contained', `#${i.id} manual`); }); else await contain(i.id, me.email); }
    else if (m[2] === 'task') { const b = await json(req); if (!TASKS.includes(b.k)) throw new Http(400, 'bad_task'); tx(() => { q('UPDATE tasks SET by=?,at=? WHERE incident=? AND k=?').run(b.done ? me.email : null, b.done ? Date.now() : null, i.id, b.k); audit(me.email, b.done ? 'task_done' : 'task_undone', `#${i.id} ${b.k}`); }); }
    else if (m[2] === 'close') { if (!i.contained) throw new Http(409, 'not_contained'); if (!i.drill && q('SELECT 1 x FROM tasks WHERE incident=? AND at IS NULL').get(i.id)) throw new Http(409, 'tasks_open'); tx(() => { q('UPDATE incidents SET closed=?,closed_by=? WHERE id=?').run(Date.now(), me.email, i.id); audit(me.email, 'incident_close', `#${i.id}`); }); }
    else throw new Http(404, 'not_found');
    changed(); return send(res, 200, { ok: true });
  }
  if ((m = path.match(/^\/api\/weak\/(\d{1,9})$/)) && M === 'POST') {
    need(me, 'admin', 'analyst'); const b = await json(req);
    if (!q('SELECT 1 x FROM weak WHERE id=?').get(Number(m[1]))) throw new Http(404, 'not_found');
    tx(() => { q('UPDATE weak SET fixed=?,by=? WHERE id=?').run(b.fixed ? Date.now() : null, b.fixed ? me.email : null, Number(m[1])); audit(me.email, b.fixed ? 'weak_fixed' : 'weak_reopened', `${m[1]}`); });
    changed(); return send(res, 200, { ok: true });
  }
  throw new Http(404, 'not_found');
}

const server = http.createServer({ requestTimeout: 30000, headersTimeout: 10000, maxHeaderSize: 16384 }, async (req, res) => {
  const ip = (cfg.proxy && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress;
  try {
    const path = new URL(req.url, 'http://x').pathname;
    if (path.startsWith('/api/')) return await api(req, res, path, ip);
    const f = files[path]; if (!f || !['GET', 'HEAD'].includes(req.method)) throw new Http(404, 'not_found');
    const h = { ...HEAD, 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache' };
    const inm = req.headers['if-none-match'];
    // RFC 9110 weak comparison: "*" or any list entry, W/ prefix ignored.
    if (inm && (inm.trim() === '*' || inm.split(',').some((t) => t.trim().replace(/^W\//, '') === f.tag))) { res.writeHead(304, h); return res.end(); }
    res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : f.body);
  } catch (e) {
    const known = e instanceof Http;
    if (!known) log('error', 'request', { path: req.url?.split('?')[0], err: e.message });
    if (res.headersSent) return res.end();
    send(res, known ? e.code : 500, { error: known ? e.message : 'server' }, known && e.code === 413 ? { connection: 'close' } : {});
  }
});

/* First run */
async function seed() {
  if (meta('auto') === undefined) meta('auto', cfg.demo ? 1 : 0);
  if (!q('SELECT 1 x FROM users').get()) {
    let pw = env.ADMIN_PASSWORD; const email = (env.ADMIN_EMAIL || (cfg.demo ? 'demo@muralla.test' : '')).toLowerCase();
    if (!email || (!cfg.demo && (!pw || pw.length < 12))) { log('fatal', 'Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters) for the first start'); process.exit(1); }
    if (!pw) { pw = randomBytes(9).toString('base64url'); console.log(`\n  Demo sign-in   ${email}   ${pw}\n`); }
    await addUser(email, cfg.demo ? 'Equipo demo' : email, 'admin', pw); audit('sistema', 'first_start');
  }
  if (cfg.demo && !q('SELECT 1 x FROM assets').get()) tx(() => {
    const A = 'Banca web|Web banking;App móvil|Mobile app;Correo|Email;Contabilidad|Accounting;Proveedores|Suppliers;Servidor central|Core server;Cajeros|ATMs;Agencia Centro|Centre branch;Agencia Norte|North branch;Agencia Sur|South branch;Red interna|Internal network;VPN|VPN;Firewall|Firewall;Base de clientes|Customer data;Créditos|Loans;Pagos|Payments;Copias|Backups;Directorio|Directory;API pagos|Payments API;Portal interno|Staff portal;Cámaras|Cameras;Nómina|Payroll;Intranet|Intranet;Wifi agencias|Branch wifi';
    const id = {}; for (const x of A.split(';')) { const [n, en] = x.split('|'); id[n] = Number(q('INSERT INTO assets(name,en) VALUES(?,?)').run(n, en).lastInsertRowid); }
    const now = Date.now();
    for (const [a, es, en, l, d] of [['Proveedores', 'Cuentas sin segundo factor', 'Accounts without a second factor', 'high', 12], ['Agencia Norte', 'Contraseña compartida en ventanilla', 'Shared password at the counter', 'medium', 9], ['Banca web', 'El certificado vence en 12 días', 'Certificate expires in 12 days', 'medium', 3], ['Intranet', 'Cabecera revela la versión del servidor', 'Header reveals the server version', 'low', 20], ['Cámaras', 'Clave de fábrica sin cambiar', 'Factory password unchanged', 'high', 6]])
      q('INSERT INTO weak(asset,title,en,level,source,found) VALUES(?,?,?,?,?,?)').run(id[a], es, en, l, 'demo', now - d * 864e5);
    meta('scan', now - 2 * 864e5);
    // A day of ordinary sign-ins so the demo map has something to show. Busier in Lima office hours.
    const busy = { 'Banca web': 300, 'App móvil': 170, Correo: 84, Contabilidad: 26, Proveedores: 24, 'Servidor central': 180, Cajeros: 90, 'Agencia Centro': 30, 'Agencia Norte': 28, 'Agencia Sur': 92, 'Red interna': 96, VPN: 186, Firewall: 310, 'Base de clientes': 98, 'Créditos': 104, Pagos: 196, Directorio: 110, 'API pagos': 200, 'Portal interno': 46, Intranet: 30, 'Nómina': 10, 'Wifi agencias': 12, 'Cámaras': 8 };
    const staff = ['r.quispe', 'm.torres', 'a.rojas', 'l.flores', 'c.mamani', 'j.salas', 'p.vega', 'd.huaman'], put = q('INSERT INTO events(ts,asset,source,type,level,actor) VALUES(?,?,?,?,?,?)');
    for (const [a, n] of Object.entries(busy)) for (let k = 0; k < n; k++) {
      const ts = now - (50 + Math.random() * 1385) * MIN, hour = (new Date(ts).getUTCHours() + 19) % 24;
      if (Math.random() < (hour >= 8 && hour < 19 ? 1 : hour > 5 && hour < 22 ? 0.4 : 0.12)) put.run(ts, id[a], 'demo', Math.random() < 0.035 ? 'login_failed' : 'login_ok', 3, staff[Math.floor(Math.random() * staff.length)]);
    }
    for (const [a, t, ago, who] of [['Directorio', 'login_ok', 47, 'r.quispe'], ['Banca web', 'alert', 31, null], ['VPN', 'login_failed', 22, 'm.torres'], ['VPN', 'login_ok', 21, 'm.torres'], ['Copias', 'alert', 8, null]])
      q('INSERT INTO events(ts,asset,source,type,level,actor,text) VALUES(?,?,?,?,?,?,?)').run(now - ago * MIN, id[a], 'demo', t, 3, who, a === 'Copias' ? 'Restauración de prueba completada' : a === 'Banca web' ? 'Escaneo semanal terminado' : null);
  });
}
function housekeeping() {
  const now = Date.now();
  q('DELETE FROM sessions WHERE expires<?').run(now); q('DELETE FROM events WHERE ts<?').run(now - cfg.retention * 864e5);
  const dir = join(cfg.data, 'backups'), f = join(dir, new Date(now).toISOString().slice(0, 10) + '.db');
  if (!existsSync(f)) { db.prepare('VACUUM INTO ?').run(f); readdirSync(dir).filter((x) => /^\d{4}-\d{2}-\d{2}\.db$/.test(x)).sort().slice(0, -14).forEach((x) => unlinkSync(join(dir, x))); log('info', 'backup written', { file: f }); }
}
const stop = () => { log('info', 'stopping'); timers.forEach(clearTimeout); for (const r of streams.keys()) r.end(); server.close(() => { db.close(); process.exit(0); }); setTimeout(() => process.exit(0), 4000).unref(); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
await seed(); housekeeping(); setInterval(() => { try { housekeeping(); } catch (e) { log('error', 'housekeeping', { err: e.message }); } }, 36e5).unref();
meta('drill', 0);
for (const i of q('SELECT id FROM incidents WHERE drill=1 AND contained IS NULL AND closed IS NULL').all()) contain(i.id, 'motor');
server.listen(cfg.port, cfg.host, () => log('info', 'listening', { url: `http://${cfg.host}:${cfg.port}`, demo: cfg.demo, tokenFile: join(cfg.data, 'ingest.token') }));
