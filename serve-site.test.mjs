// Run: node --test serve-site.test.mjs   Starts the real site server on a spare port.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';

const PORT = 18111;
let server;

// Raw http.request so traversal paths reach the server exactly as written;
// fetch/URL would normalise dot segments away before sending.
const req = (method, path, headers = {}) => new Promise((resolve, reject) => {
  const r = http.request({ host: '127.0.0.1', port: PORT, method, path, headers }, (res) => {
    let body = '';
    res.setEncoding('utf8');
    res.on('data', (d) => (body += d));
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
  });
  r.on('error', reject);
  r.end();
});

before(async () => {
  server = spawn(process.execPath, ['serve-site.mjs'], {
    cwd: import.meta.dirname,
    env: { PATH: process.env.PATH, HOST: '127.0.0.1', PORT: String(PORT) },
  });
  let out = '';
  server.stdout.on('data', (d) => (out += d));
  server.stderr.on('data', (d) => (out += d));
  for (let i = 0; i < 50 && !out.includes('Muralla site:'); i++) {
    if (server.exitCode !== null) throw new Error('serve-site exited early: ' + out);
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.match(out, /Muralla site:/);
});
after(async () => {
  server.kill('SIGTERM');
  await new Promise((r) => server.on('exit', r));
});

test('serves the index with security headers', async () => {
  const r = await req('GET', '/');
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /^text\/html/);
  assert.match(r.headers['content-security-policy'], /default-src 'none'/);
  assert.match(r.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
  assert.ok(r.headers['referrer-policy']);
  assert.ok(r.headers['permissions-policy']);
  assert.match(r.body, /<!doctype html>/i);
});

test('HEAD returns headers and no body', async () => {
  const r = await req('HEAD', '/');
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /^text\/html/);
  assert.match(r.headers['content-security-policy'], /default-src 'none'/);
  assert.equal(r.body, '');
  const missing = await req('HEAD', '/no-such-page.html');
  assert.equal(missing.status, 404);
  assert.equal(missing.body, '');
});

test('path traversal never serves files outside site/', async () => {
  for (const path of [
    '/../package.json',
    '/%2e%2e/package.json',
    '/%2e%2e%2fpackage.json',
    '/..%2fpackage.json',
    '/%2e%2e/app/server.mjs',
    '/....//package.json',
  ]) {
    const r = await req('GET', path);
    assert.equal(r.status, 404, path);
    assert.doesNotMatch(r.body, /"name":\s*"muralla"/, path);
    assert.doesNotMatch(r.body, /DatabaseSync/, path);
  }
});

test('non-GET/HEAD methods are refused, unknown and malformed paths handled', async () => {
  for (const method of ['POST', 'PUT', 'DELETE']) {
    const r = await req(method, '/');
    assert.equal(r.status, 405, method);
    assert.match(r.headers['content-security-policy'], /default-src 'none'/);
  }
  const missing = await req('GET', '/no-such-page.html');
  assert.equal(missing.status, 404);
  assert.match(missing.headers['content-type'], /^text\/html/);
  assert.equal(missing.headers['x-content-type-options'], 'nosniff');
  assert.equal((await req('GET', '/%E0%A4%A')).status, 400);
});

test('conditional requests get 304 with a matching ETag', async () => {
  const first = await req('GET', '/');
  assert.ok(first.headers.etag, 'responses carry an ETag');
  const again = await req('GET', '/', { 'if-none-match': first.headers.etag });
  assert.equal(again.status, 304);
  assert.equal(again.body, '');
  const stale = await req('GET', '/', { 'if-none-match': '"stale"' });
  assert.equal(stale.status, 200);
  // Weak validators, lists and "*" must also match (RFC 9110).
  for (const inm of [`W/${first.headers.etag}`, `"stale", ${first.headers.etag}`, '*']) {
    const r = await req('GET', '/', { 'if-none-match': inm });
    assert.equal(r.status, 304, inm);
    assert.equal(r.body, '', inm);
  }
  const staleList = await req('GET', '/', { 'if-none-match': '"a", W/"b"' });
  assert.equal(staleList.status, 200);
});
