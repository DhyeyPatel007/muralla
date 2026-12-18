// Starts the website and the working app together, in demo mode.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) { console.error(`Node 22.13 or newer is needed. You have ${process.versions.node}. Download it from https://nodejs.org`); process.exit(1); }
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const site = process.env.SITE_PORT || '3000', app = process.env.APP_PORT || '8080', password = process.env.ADMIN_PASSWORD || 'demo-larga-123';
const run = (file, env) => spawn(process.execPath, ['--disable-warning=ExperimentalWarning', here(file)], { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
const kids = [run('serve-site.mjs', { PORT: site }), run('app/server.mjs', { PORT: app, DEMO: '1', ADMIN_PASSWORD: password, DATA_DIR: here('demo-data'), SITE_URL: `http://127.0.0.1:${site}` })];
const stop = (code = 0) => { kids.forEach((k) => k.kill()); process.exit(code); };
kids.forEach((k) => k.on('exit', (c) => { console.error('One part stopped. Is port ' + site + ' or ' + app + ' already in use?'); stop(c || 1); }));
process.on('SIGINT', () => stop()); process.on('SIGTERM', () => stop());
console.log(`
  Website      http://127.0.0.1:${site}
  Working app  http://127.0.0.1:${app}
               demo@muralla.test  /  ${password}   (password from the first start)

  Press Ctrl+C to stop. Delete the demo-data folder to start from zero.
`);
