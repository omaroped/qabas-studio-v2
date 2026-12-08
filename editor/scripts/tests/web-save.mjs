#!/usr/bin/env node
// Web edition: two saves (or a save and a delete) that carry the same revision must never both win.
// Serves the built out/ folder on its own free port, opens two tabs that share one IndexedDB, and fires
// the requests at the same moment, many times, in one tab and across both tabs.
//   npm run build:web && npm run test:web-save
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'out');
const ROUNDS = Number(process.env.ROUNDS || 20);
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

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
try {
  const context = await browser.newContext();   // one context = one IndexedDB shared by both tabs
  await context.addInitScript(() => {
    if (!window.name.startsWith('qabas-test-copy:')) return;
    sessionStorage.setItem('qabas-unsaved-v1', window.name.slice('qabas-test-copy:'.length));
    window.name = '';
  });
  const a = await context.newPage();
  const b = await context.newPage();
  for (const p of [a, b]) {
    p.on('pageerror', (e) => console.error('page error:', e.message));
    await p.goto(BASE + '/', { waitUntil: 'load' });
  }

  // A template post: the first one the web edition seeds on a fresh browser.
  let template = null;
  for (let tries = 0; !template && tries < 120; tries++) {
    template = await a.evaluate(async () => {
      const r = await fetch('/api/posts');
      return r.ok ? ((await r.json()).posts?.[0] ?? null) : null;
    });
    if (!template) await a.waitForTimeout(500);
  }
  check('web edition answers /api/posts and has a post to copy', !!template?.id, template?.id);

  // In-page helpers: every request goes through the page's own fetch, i.e. the IndexedDB API.
  const put = (page, id, revision, text) => page.evaluate(async ({ post, id, revision, text }) => {
    const body = { ...post, id, title: text, revision: undefined, updatedAt: undefined };
    const headers = { 'Content-Type': 'application/json' };
    if (revision !== null) headers['If-Match'] = String(revision);
    const r = await fetch(`/api/posts/${id}`, { method: 'PUT', headers, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) };
  }, { post: template, id, revision, text });
  const del = (page, id, revision) => page.evaluate(async ({ id, revision }) => {
    const r = await fetch(`/api/posts/${id}`, { method: 'DELETE', headers: { 'If-Match': String(revision) } });
    return { status: r.status, body: await r.json().catch(() => null) };
  }, { id, revision });
  const stored = (page, id) => page.evaluate(async (id) => (await (await fetch('/api/posts')).json()).posts.find((p) => p.id === id) ?? null, id);
  const create = async (id) => {
    const r = await put(a, id, null, 'start');
    if (r.status !== 200) throw new Error(`could not create ${id}: ${r.status} ${JSON.stringify(r.body)}`);
    return r.body.revision;
  };
  const statuses = (rs) => rs.map((r) => r.status).sort().join(',');

  const tally = { saveSave: 0, saveDelete: 0, deleteDelete: 0, staleDraft: 0, bad: [] };
  for (let i = 0; i < ROUNDS; i++) {
    const [p1, p2] = i % 2 ? [a, b] : [a, a];   // even rounds: one tab; odd rounds: across two tabs
    const where = p1 === p2 ? 'one tab' : 'two tabs';

    // 1. two saves, same revision: exactly one 200 and one 409; the stored post is the winner's
    let id = `websave-ss-${i}`;
    let rev = await create(id);
    const ss = await Promise.all([put(p1, id, rev, `first-${i}`), put(p2, id, rev, `second-${i}`)]);
    const winner = ss[0].status === 200 ? `first-${i}` : `second-${i}`;
    const after = await stored(a, id);
    if (statuses(ss) === '200,409' && after?.title === winner && after?.revision === rev + 1) tally.saveSave++;
    else tally.bad.push(`save/save ${where} round ${i}: ${statuses(ss)}, stored "${after?.title}" rev ${after?.revision}`);

    // 2. the loser's draft must still be refused on a retry with its old revision (no silent overwrite)
    const retry = await put(p2, id, rev, `stale-${i}`);
    if (retry.status === 409 && (await stored(a, id))?.title === winner) tally.staleDraft++;
    else tally.bad.push(`stale retry ${where} round ${i}: ${retry.status}`);

    // 3. a save and a delete, same revision: exactly one wins
    id = `websave-sd-${i}`;
    rev = await create(id);
    const sd = await Promise.all([put(p1, id, rev, `kept-${i}`), del(p2, id, rev)]);
    const left = await stored(a, id);
    const sdOk = statuses(sd) === '200,409' && (sd[0].status === 200 ? left?.title === `kept-${i}` : left === null);
    if (sdOk) tally.saveDelete++;
    else tally.bad.push(`save/delete ${where} round ${i}: ${statuses(sd)}, stored ${left ? `"${left.title}"` : 'nothing'}`);

    // 4. two deletes, same revision: one 200, one 409, and the post is gone
    id = `websave-dd-${i}`;
    rev = await create(id);
    const dd = await Promise.all([del(p1, id, rev), del(p2, id, rev)]);
    if (statuses(dd) === '200,409' && (await stored(a, id)) === null) tally.deleteDelete++;
    else tally.bad.push(`delete/delete ${where} round ${i}: ${statuses(dd)}`);
  }

  check(`two saves with the same revision: one wins, one gets 409 (${tally.saveSave}/${ROUNDS})`, tally.saveSave === ROUNDS);
  check(`the losing draft is refused again on retry, never written over the winner (${tally.staleDraft}/${ROUNDS})`, tally.staleDraft === ROUNDS);
  check(`a save and a delete with the same revision: exactly one wins (${tally.saveDelete}/${ROUNDS})`, tally.saveDelete === ROUNDS);
  check(`two deletes with the same revision: one wins, one gets 409 (${tally.deleteDelete}/${ROUNDS})`, tally.deleteDelete === ROUNDS);
  for (const line of tally.bad.slice(0, 10)) console.log('      ' + line);

  // 5. a save after the post was deleted is refused (the tombstone wins), so the draft stays with the user
  const gone = await put(b, 'websave-dd-0', 1, 'after delete');
  check('a save to a post deleted in another tab gets 409', gone.status === 409, `${gone.status} ${gone.body?.error ?? ''}`);

  // 6. a reload during a save: the save landed, but the reload copy still holds the old revision.
  //    Same content as stored → no false "changed elsewhere"; different content → the warning stays.
  const reloadWith = async (id, title) => {
    const r0 = await create(id);
    const r1 = (await put(a, id, r0, 'landed')).body.revision;
    const saved = await stored(a, id);
    const { revision: _r, updatedAt: _u, ...copy } = { ...saved, title };
    // the app clears the key on unload when nothing is pending, so an init script writes it as the page starts
    await a.evaluate((v) => { window.name = 'qabas-test-copy:' + JSON.stringify(v); }, [{ id, post: copy, revision: r0 }]);
    await a.reload({ waitUntil: 'load' });
    await a.getByTestId('save-state').waitFor({ timeout: 30000 });
    await a.waitForTimeout(3000);
    const banner = await a.getByTestId('save-recovery').count();
    return { banner, rev: (await stored(a, id))?.revision, r1 };
  };
  const same = await reloadWith('websave-reload-same', 'landed');
  check('a reload copy that was already saved is dropped: no conflict bar', same.banner === 0 && same.rev === same.r1, `bar ${same.banner}, rev ${same.rev}/${same.r1}`);
  const diff = await reloadWith('websave-reload-diff', 'newer edit');
  check('a reload copy with other content still shows the conflict bar and keeps the stored post', diff.banner === 1 && diff.rev === diff.r1, `bar ${diff.banner}, rev ${diff.rev}/${diff.r1}`);
  await a.evaluate(() => sessionStorage.removeItem('qabas-unsaved-v1'));
} finally {
  await browser.close();
  server.close();
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll web-save checks passed');
process.exit(failures ? 1 : 0);
