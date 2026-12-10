// Automated 14-Screen Live WebGL + NB3 UI Visual Verification Harness for 《满杯海风》 (Brim & Breeze)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'out', 'qa-brim-breeze');
fs.mkdirSync(outDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const full = path.join(distDir, rel);
  if (fs.existsSync(full) && fs.statSync(full).isFile()) {
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/`;

const screens = [
  'U01', 'U02', 'U03A', 'U04', 'U05', 'U06',
  'U07', 'U08', 'U09', 'U10', 'U11', 'U13', 'U14', 'U15',
];

const actions = [
  { waitFor: 'window.__dh && window.__dh.ready()', ms: 15000 },
  { wait: 350 },
];
for (const sc of screens) {
  actions.push({ eval: `window.__dh.screen('${sc}')` });
  actions.push({ wait: 320 });
  actions.push({ shot: sc });
}
actions.push({ eval: 'window.__dh.stats()' });

const actionsFile = path.join(outDir, 'actions.json');
fs.writeFileSync(actionsFile, JSON.stringify(actions, null, 2), 'utf8');

console.log(`[QA] Capturing ${screens.length} live screens from ${url} -> ${outDir}`);
const child = spawn(
  process.execPath,
  [path.join(root, 'tools', 'cap.mjs'), url, outDir, actionsFile, '412x732', '2'],
  { stdio: 'inherit' },
);
const code = await new Promise((resolve) => child.on('close', (c) => resolve(c ?? 1)));
server.close();
if (code !== 0) process.exit(code);
