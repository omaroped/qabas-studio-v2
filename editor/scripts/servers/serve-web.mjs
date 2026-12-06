#!/usr/bin/env node
// Preview the built web edition exactly as a static host serves it:  npm run preview:web
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'out');
const PORT = Number(process.env.PORT || 8790);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.txt': 'text/plain', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
if (!fs.existsSync(OUT)) { console.error('No out/ folder. Run: npm run build:web'); process.exit(1); }

const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; } // a bad %-escape used to crash the server
  let file = path.join(OUT, path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
  if (file !== OUT && !file.startsWith(OUT + path.sep)) { res.writeHead(403).end(); return; } // not a sibling like out-old/
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
  if (!fs.existsSync(file)) { file = path.join(OUT, '404.html'); res.statusCode = 404; }
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).on('error', (e) => { console.error(`Could not read ${file}:`, e); if (!res.headersSent) res.writeHead(500); res.end(); }).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`Web edition preview: http://127.0.0.1:${PORT}`));
// stop cleanly on Ctrl+C / kill: finish open requests, then exit
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 2000).unref(); });
