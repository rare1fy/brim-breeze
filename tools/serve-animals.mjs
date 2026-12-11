// Local HTTP server for the 《满杯海风》 7-Animal 3D Rigged Animation Showcase (art-src/animals/showcase.html).
// Usage: node tools/serve-animals.mjs [port=5188]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const animalsDir = path.join(root, 'art-src', 'animals');
const port = Number(process.argv[2] || 5188);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let fp = null;
  if (urlPath === '/' || urlPath === '/index.html') {
    fp = path.join(animalsDir, 'showcase.html');
  } else if (urlPath.startsWith('/nm/')) {
    fp = path.join(root, 'node_modules', urlPath.slice(4));
  } else if (urlPath.startsWith('/hd/')) {
    fp = path.join(animalsDir, 'rigged_hd', urlPath.slice(4));
  } else if (urlPath.startsWith('/game/')) {
    fp = path.join(animalsDir, 'rigged_game', urlPath.slice(6));
  }
  if (fp && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
    const ext = path.extname(fp).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Brim & Breeze 7-Animal 3D Animation Showcase running at: http://127.0.0.1:${port}/`);
});
