// Serves ./site for local use and small deployments. Node 22+, no packages.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./site', import.meta.url)), port = Number(process.env.PORT || 3000), host = process.env.HOST || '127.0.0.1';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
const headers = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};
http.createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, headers).end();
  let path;
  try { path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { return res.writeHead(400, headers).end(); }
  if (path.endsWith(sep)) path += 'index.html';
  const file = join(root, path);
  try {
    if (!file.startsWith(root + sep)) throw 0;
    const st = await stat(file);
    if (!st.isFile()) throw 0;
    const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    const h = { ...headers, 'content-type': types[extname(file)] || 'application/octet-stream', etag, 'cache-control': extname(file) === '.woff2' ? 'public, max-age=31536000' : 'no-cache' };
    const inm = req.headers['if-none-match'];
    // RFC 9110 weak comparison: "*" or any list entry, W/ prefix ignored.
    if (inm && (inm.trim() === '*' || inm.split(',').some((t) => t.trim().replace(/^W\//, '') === etag))) return res.writeHead(304, h).end();
    const body = await readFile(file);
    res.writeHead(200, h).end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(404, { ...headers, 'content-type': types['.html'] }).end(await readFile(join(root, '404.html'))); }
}).listen(port, host, () => console.log(`Muralla site: http://${host}:${port}`));
