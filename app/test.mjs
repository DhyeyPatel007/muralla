// Run: node --test test.mjs   Starts real servers on spare ports with throwaway data.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const PW = 'una-clave-larga-1';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function boot(port, env = {}, dir = mkdtempSync(join(tmpdir(), 'mur-'))) {
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.mjs'], { cwd: import.meta.dirname, env: { PATH: process.env.PATH, PORT: port, DATA_DIR: dir, ADMIN_EMAIL: 'a@b.pe', ADMIN_PASSWORD: PW, DRILL_STEP_MS: 150, ...env } });
  let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  for (let i = 0; i < 60 && !out.includes('listening'); i++) await wait(100);
  const base = `http://127.0.0.1:${port}`;
  const c = { dir, p, base, jar: '', out: () => out, token: readFileSync(join(dir, 'ingest.token'), 'utf8') };
  c.call = async (path, body, h = {}) => { const r = await fetch(base + '/api' + path, { method: body === undefined ? 'GET' : 'POST', headers: { cookie: c.jar, 'x-muralla': '1', ...h }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); const s = r.headers.get('set-cookie'); if (s && r.ok) c.jar = s.split(';')[0]; return { code: r.status, body: await r.json() }; };
  c.ingest = (rows, t = c.token) => c.call('/ingest', rows, { authorization: 'Bearer ' + t });
  c.login = (o = {}) => c.call('/login', { email: 'a@b.pe', password: PW, ...o });
  c.state = async () => (await c.call('/state')).body;
  c.stop = () => new Promise((r) => { p.on('exit', r); p.kill('SIGTERM'); });
  return c;
}
let A; before(async () => { A = await boot(18101, { DEMO: '1' }); }); after(() => A.stop());

test('nothing is readable without signing in', async () => {
  for (const p of ['/state', '/audit', '/stream', '/incidents/1']) assert.equal((await A.call(p)).code, 401);
  assert.equal((await A.call('/drill', {})).code, 401);
});
test('security headers and unknown paths', async () => {
  const r = await fetch(A.base + '/'); assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
  const etag = r.headers.get('etag'); assert.ok(etag);
  for (const inm of [etag, `W/${etag}`, `"stale", ${etag}`, '*']) {
    assert.equal((await fetch(A.base + '/', { headers: { 'if-none-match': inm } })).status, 304, inm);
  }
  assert.equal((await fetch(A.base + '/', { headers: { 'if-none-match': '"stale"' } })).status, 200);
  for (const p of ['/server.mjs', '/..%2fserver.mjs', '/data/muralla.db', '/../server.mjs']) assert.equal((await fetch(A.base + p)).status, 404);
});
test('sign in, cookie flags, cross-site writes refused', async () => {
  assert.equal((await A.login({ password: 'x' })).code, 401);
  const r = await fetch(A.base + '/api/login', { method: 'POST', headers: { 'x-muralla': '1' }, body: JSON.stringify({ email: 'a@b.pe', password: PW }) });
  assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.equal((await A.login()).code, 200);
  assert.equal((await A.call('/drill', {}, { 'x-muralla': '' })).code, 403);
  assert.equal((await A.call('/drill', {}, { origin: 'https://evil.example' })).code, 403);
  assert.equal((await A.call('/drill', {}, { origin: 'not a url' })).code, 403, 'malformed Origin is a refusal, not a 500');
});
test('bad input gets a clean error', async () => {
  assert.equal((await A.call('/assets', '{bad')).code, 400);
  assert.equal((await A.call('/assets', { name: 'x'.repeat(20000) })).code, 413);
  assert.equal((await A.call('/assets', { name: 'a' })).code, 400);
  assert.equal((await A.call("/incidents/1'--")).code, 404);
  assert.equal((await A.ingest([], 'wrong')).code, 401);
  assert.equal((await A.ingest('[1,2]')).code, 400);
  for (const rows of [[{ rule: 'sshd' }], [{ rule: { groups: 'authentication_failed' } }], [{ rule: {}, agent: 'core' }], [{ events: [null] }], [{ events: [{ type: 'alert', system: 'Core' }, 7] }],
    // Non-scalar fields must not be coerced to "[object Object]" / "true".
    [{ type: 'alert', system: 'Core', account: {} }], [{ type: 'alert', system: {} }],
    [{ type: 'export', system: 'Core', account: 'x', count: {} }], [{ type: 'alert', system: 'Core', level: [13] }],
    [{ rule: { level: 5, groups: [] }, agent: { name: 'core' }, data: { dstuser: {} } }],
    [{ rule: { level: 5, groups: [] }, agent: ['core'] }], [{ rule: { level: true, groups: [] } }]]) {
    assert.equal((await A.ingest(rows)).code, 400, JSON.stringify(rows));
  }
  assert.equal((await A.call('/assets', { name: {} })).code, 400);
  assert.equal((await A.call('/users', { email: 'obj@b.pe', password: {}, role: 'auditor' })).code, 400);
  assert.equal((await A.call('/users', { email: 'obj@b.pe', password: PW, role: 'auditor', name: {} })).code, 400);
});
test('drill runs the real detection path to the end', async () => {
  assert.equal((await A.call('/drill', {})).code, 202);
  assert.equal((await A.call('/drill', {})).code, 409);
  await wait(1200);
  let s = await A.state(), i = s.incidents[0];
  assert.equal(i.rule, 'export'); assert.equal(i.n, 1240); assert.ok(i.contained); assert.equal(i.how, 'drill');
  assert.equal(s.assets.find((a) => a.id === i.asset).state, 'held');
  const d = (await A.call('/incidents/' + i.id)).body;
  assert.equal(d.events.filter((e) => e.type === 'login_failed').length, 14); assert.equal(d.events.length, 16);
  assert.equal((await A.call(`/incidents/${i.id}/close`, {})).code, 200);
  assert.ok((await A.state()).checks.find((c) => c.k === 'drill').ok);
});
test('read-only role cannot change anything', async () => {
  assert.equal((await A.call('/users', { email: 'ro@b.pe', password: PW, role: 'auditor' })).code, 201);
  const admin = A.jar; assert.equal((await A.login({ email: 'ro@b.pe' })).code, 200);
  for (const [p, b] of [['/drill', {}], ['/weak/1', { fixed: true }], ['/users', {}], ['/assets', {}], ['/auto', {}], ['/incidents/1/close', {}]]) assert.equal((await A.call(p, b)).code, 403, p);
  assert.equal((await A.call('/state')).code, 200); A.jar = admin;
});
test('second factor is required once on, and codes cannot be reused', async () => {
  const key = (await A.call('/totp/start', {})).body.key;
  const code = (off = 0) => { const bits = [...key].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join(''); const k = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))); const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + off)); const h = createHmac('sha1', k).update(m).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };
  const first = code(); assert.equal((await A.call('/totp/confirm', { code: first })).code, 200);
  assert.equal((await A.login()).body.error, 'need_code');
  assert.equal((await A.login({ code: first })).body.error, 'bad_code');
  assert.equal((await A.login({ code: code(1) })).code, 200);
});
test('five wrong passwords lock the account', async () => {
  for (let i = 0; i < 5; i++) await A.login({ email: 'ro@b.pe', password: 'no' });
  assert.equal((await A.login({ email: 'ro@b.pe' })).body.error, 'locked');
});

test('real alerts: Wazuh format, duplicates, honest containment, restart, tampering', async () => {
  const B = await boot(18102); await B.login();
  const wz = (i, groups, level, extra = {}) => ({ timestamp: new Date().toISOString(), id: 'x' + i, rule: { level, groups, description: 'sshd' }, agent: { name: 'core-01' }, data: { srcip: '198.51.100.7', dstuser: 'ops', ...extra } });
  const fails = Array.from({ length: 10 }, (_, i) => wz(i, ['sshd', 'authentication_failed'], 5));
  assert.deepEqual((await B.ingest(fails)).body, { accepted: 10, duplicate: 0 });
  assert.deepEqual((await B.ingest(fails)).body, { accepted: 0, duplicate: 10 });
  assert.equal((await B.state()).incidents.length, 0);
  await B.ingest([wz(99, ['authentication_success'], 3)]);
  let s = await B.state(); assert.equal(s.incidents[0].rule, 'takeover'); assert.equal(s.incidents[0].contained, null);
  const id = s.incidents[0].id;
  await B.call(`/incidents/${id}/contain`, {}); s = await B.state();
  assert.equal(s.incidents[0].how, 'manual', 'must not claim containment without a connector'); assert.equal(s.incidents[0].contained, null);
  assert.equal((await B.call(`/incidents/${id}/close`, {})).code, 409);
  await B.call(`/incidents/${id}/contain`, { manual: true });
  assert.equal((await B.call(`/incidents/${id}/close`, {})).body.error, 'tasks_open');
  for (const k of ['sbs', 'scope', 'anpd', 'clients', 'second']) await B.call(`/incidents/${id}/task`, { k, done: true });
  assert.equal((await B.call(`/incidents/${id}/close`, {})).code, 200);
  assert.equal((await B.ingest([{ events: [{ type: 'export', system: 'Core', account: 'x', count: 5000 }, { type: 'nope' }] }])).code, 400);
  assert.equal((await B.state()).incidents.length, 1, 'a bad batch must leave nothing behind');
  const nu = { 'template-id': 'cve-x', host: 'https://web.caja.pe', 'matched-at': 'https://web.caja.pe/a', info: { name: '<img src=x onerror=alert(1)>', severity: 'high' } };
  const im = () => B.call('/import/nuclei', JSON.stringify(nu) + '\n' + JSON.stringify(nu), { authorization: 'Bearer ' + B.token });
  assert.equal((await im()).body.added, 1); assert.equal((await im()).body.added, 0);
  const nu2 = { ...nu, 'template-id': 'cve-y', info: { name: 'Mixed case severity', severity: 'CRITICAL' } };
  assert.equal((await B.call('/import/nuclei', JSON.stringify(nu2), { authorization: 'Bearer ' + B.token })).body.added, 1, 'severity casing must not drop findings');
  assert.ok((await B.call('/audit')).body.check.ok);
  await B.stop(); const C = await boot(18102, {}, B.dir); C.jar = B.jar;
  assert.equal((await C.state()).incidents[0].closed > 0, true, 'data and session survive a restart'); assert.ok((await C.call('/audit')).body.check.ok); await C.stop();
  const db = new DatabaseSync(join(B.dir, 'muralla.db')); db.exec("UPDATE audit SET who='nobody' WHERE seq=3"); db.close();
  const D = await boot(18102, {}, B.dir); D.jar = B.jar; assert.deepEqual((await D.call('/audit')).body.check, { ok: false, at: 3, rows: 2 }); await D.stop();
});
test('cutting rows off the end of the log is noticed', async () => {
  const B = await boot(18103); await B.login(); await B.stop();
  const db = new DatabaseSync(join(B.dir, 'muralla.db')); db.exec('DELETE FROM audit WHERE seq=(SELECT max(seq) FROM audit)'); db.close();
  const C = await boot(18103, {}, B.dir); C.jar = B.jar; assert.equal((await C.call('/audit')).body.check.ok, false); await C.stop();
});
test('refuses to start without an admin password', async () => { const B = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { PATH: process.env.PATH, DATA_DIR: mkdtempSync(join(tmpdir(), 'mur-')) } }); assert.equal(await new Promise((r) => B.on('exit', r)), 1); });
test('refuses to start with invalid numeric config, without side effects', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mur-'));
  const B = spawn(process.execPath, ['server.mjs'], { cwd: import.meta.dirname, env: { PATH: process.env.PATH, DATA_DIR: dir, RETENTION_DAYS: '-1' } });
  assert.equal(await new Promise((r) => B.on('exit', r)), 1);
  assert.deepEqual(readdirSync(dir), [], 'invalid config must fail before creating data files');
});
test('backup pruning only removes old dated database backups', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mur-'));
  mkdirSync(join(dir, 'backups'));
  writeFileSync(join(dir, 'backups', 'notes.txt'), 'keep me');
  for (let d = 1; d <= 16; d++) writeFileSync(join(dir, 'backups', `2020-01-${String(d).padStart(2, '0')}.db`), 'old');
  const B = await boot(18104, {}, dir); await B.stop();
  const files = readdirSync(join(dir, 'backups')).sort();
  assert.ok(files.includes('notes.txt'), 'unrelated files in backups/ must survive pruning');
  assert.equal(files.filter((f) => /^\d{4}-\d{2}-\d{2}\.db$/.test(f)).length, 14, 'keeps the 14 newest dated backups');
  assert.ok(!files.includes('2020-01-01.db'));
});
