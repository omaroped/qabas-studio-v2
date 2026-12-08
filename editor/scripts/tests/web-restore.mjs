#!/usr/bin/env node
// Web edition: a change blocked by a conflict can be brought back. The "Recovery copy" file must restore
// through the Posts panel's Restore button as a new post, and the newer saved post must stay as it is.
//   npm run build:web && npm run test:web-restore
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'out');
if (!fs.existsSync(path.join(OUT, 'index.html'))) { console.error('No out/ folder. Run: npm run build:web'); process.exit(1); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  let file = path.join(OUT, path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
  if (file !== OUT && !file.startsWith(OUT + path.sep)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
  if (!fs.existsSync(file)) { file = path.join(OUT, '404.html'); res.statusCode = 404; }
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).on('error', (e) => { console.error(`Could not read ${file}:`, e); if (!res.headersSent) res.writeHead(500); res.end(); }).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'qabas-web-restore-'));

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const savedPosts = (page) => page.evaluate(async () => (await (await fetch('/api/posts')).json()).posts);

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
try {
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => localStorage.setItem('qabas-lang', JSON.stringify({ state: { lang: 'en' }, version: 0 }))); // the web edition opens in Arabic; these checks read the English messages
  let a = await context.newPage();
  a.on('pageerror', (e) => console.error('page error:', e.message));
  await a.goto(BASE + '/', { waitUntil: 'load' });
  await a.waitForFunction(() => window.__studio?.getState().currentPost(), null, { timeout: 60_000 });
  const post = await a.evaluate(() => window.__studio.getState().currentPost());
  // wait until the first post is on disk, so its revision is known to this tab
  for (let i = 0; i < 60 && !(await savedPosts(a)).some((p) => p.id === post.id); i++) await a.waitForTimeout(250);
  const disk = (await savedPosts(a)).find((p) => p.id === post.id);
  check('the open post is saved in this browser', !!disk, `revision ${disk?.revision}`);

  // Another tab saves the same post first, so this tab's next save is a conflict.
  const b = await context.newPage();
  await b.goto(BASE + '/', { waitUntil: 'load' });
  await b.waitForFunction(() => window.__studio?.getState().currentPost(), null, { timeout: 60_000 });   // its storage layer is ready
  const other = await b.evaluate(async ({ disk }) => {
    const r = await fetch(`/api/posts/${disk.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': String(disk.revision) }, body: JSON.stringify({ ...disk, title: 'Saved in the other tab' }) });
    return r.status;
  }, { disk });
  check('the other tab saves first', other === 200, String(other));
  await b.close();

  await a.evaluate(() => window.__studio.getState().updatePost({ title: 'Draft kept by recovery' }));
  await a.getByTestId('download-recovery').waitFor({ timeout: 15_000 });
  check('this tab hits the conflict and offers a recovery copy', await a.getByTestId('retry-save').count() === 0);
  const [download] = await Promise.all([a.waitForEvent('download'), a.getByTestId('download-recovery').click()]);
  const file = path.join(TMP, download.suggestedFilename());
  await download.saveAs(file);
  const recovery = JSON.parse(fs.readFileSync(file, 'utf8'));
  check('the recovery copy holds the unsaved draft', recovery.documents?.[0]?.post?.title === 'Draft kept by recovery', download.suggestedFilename());

  // A fresh tab (a reload keeps its own session copy; a new tab or device has only the file) shows the newer
  // saved post. Restore the recovery copy there.
  await a.close();
  a = await context.newPage();
  a.on('pageerror', (e) => console.error('page error:', e.message));
  await a.goto(BASE + '/', { waitUntil: 'load' });
  await a.waitForFunction(() => window.__studio?.getState().currentPost(), null, { timeout: 60_000 });
  const beforeIds = new Set(await a.evaluate(() => window.__studio.getState().posts.map((p) => p.id)));
  check('a fresh tab shows the newer saved post', (await a.evaluate((id) => window.__studio.getState().posts.find((p) => p.id === id)?.title, post.id)) === 'Saved in the other tab');
  await a.evaluate(() => window.__studio.getState().setLeftDock('posts'));
  await a.getByTestId('posts-restore').click({ trial: true });   // the visible Restore button is there
  await a.getByTestId('posts-restore-file').setInputFiles(file);
  const toast = await a.getByText(/post\(s\) restored|restored/i).first().textContent({ timeout: 10_000 }).catch(() => '');
  check('Restore accepts the recovery copy', /1 post/.test(toast), toast);

  const after = await a.evaluate(() => window.__studio.getState().posts);
  const restored = after.filter((p) => !beforeIds.has(p.id));
  check('the draft comes back as one new post', restored.length === 1 && restored[0].title === 'Draft kept by recovery', restored.map((p) => p.title).join(', '));
  check('the newer saved post is kept unchanged', after.find((p) => p.id === post.id)?.title === 'Saved in the other tab');
  let stored = [];
  for (let i = 0; i < 40; i++) { stored = await savedPosts(a); if (stored.some((p) => p.id === restored[0]?.id)) break; await a.waitForTimeout(250); }
  check('the restored post is saved in this browser', stored.some((p) => p.id === restored[0]?.id && p.title === 'Draft kept by recovery'));
  await a.screenshot({ path: path.join(process.env.SHOT || TMP, 'web-restore.png') });
} finally {
  await browser.close();
  server.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll web-restore checks passed');
process.exit(failures ? 1 : 0);
