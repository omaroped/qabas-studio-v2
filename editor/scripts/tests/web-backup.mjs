#!/usr/bin/env node
// Web edition: the full backup moves a whole studio to a clean browser. One browser makes posts, a carousel set,
// versions of both, a component, a brand identity, taste rules, a content-library item and two uploaded fonts
// (one whose licence forbids copying). The Posts panel's Backup button saves the file; a second browser with
// empty storage restores it with the Restore button and must get everything back, the versions pointing at the
// restored posts, the restricted font left out, nothing newer overwritten, and a working PNG export.
//   npm run build:web && npm run test:web-backup
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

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
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'qabas-web-backup-'));

// Two test fonts from the build: one free to copy, one patched to fsType 2 ("restricted licence").
const FREE_FONT = path.join(OUT, 'fonts', 'AMoshref-Naskh.ttf'), FREE_FAMILY = 'AMoshref-Naskh';
const RESTRICTED_FONT = path.join(TMP, 'Restricted.ttf'), RESTRICTED_FAMILY = 'DejaVu Sans';
{
  const bytes = fs.readFileSync(path.join(OUT, 'fonts', 'DejaVuSans.ttf'));
  const tables = bytes.readUInt16BE(4);
  let os2 = -1;
  for (let i = 0; i < tables; i++) if (bytes.toString('latin1', 12 + i * 16, 16 + i * 16) === 'OS/2') os2 = bytes.readUInt32BE(12 + i * 16 + 8);
  if (os2 < 0) throw new Error('DejaVuSans.ttf has no OS/2 table');
  bytes.writeUInt16BE(0x0002, os2 + 8);   // fsType
  fs.writeFileSync(RESTRICTED_FONT, bytes);
}

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const api = (page, url, init) => page.evaluate(async ({ url, init }) => {
  const r = await fetch(url, init ? { ...init, headers: { 'Content-Type': 'application/json' } } : undefined);
  return { status: r.status, body: await r.json().catch(() => null) };
}, { url, init });
const ready = (page) => page.waitForFunction(() => window.__studio?.getState().currentPost(), null, { timeout: 60_000 });
const storedIds = async (page) => new Set((await api(page, '/api/posts')).body.posts.map((p) => p.id));
async function waitStored(page, ids) {
  for (let i = 0; i < 80; i++) { const have = await storedIds(page); if (ids.every((id) => have.has(id))) return true; await page.waitForTimeout(250); }
  return false;
}
const toastText = (page) => page.locator('[data-state=open]').filter({ hasText: /restored|backup/i }).last().textContent({ timeout: 15_000 }).catch(() => '');

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
try {
  // ── Browser 1: make a studio worth keeping ──
  const one = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  await one.addInitScript(() => localStorage.setItem('qabas-lang', JSON.stringify({ state: { lang: 'en' }, version: 0 }))); // the web edition opens in Arabic; these checks read the English messages
  const a = await one.newPage();
  a.on('pageerror', (e) => console.error('page error (1):', e.message));
  await a.goto(BASE + '/', { waitUntil: 'load' });
  await ready(a);
  const single = await a.evaluate(() => {
    const s = window.__studio.getState();
    s.updatePost({ title: 'Backup single post' });
    return window.__studio.getState().currentPost();
  });
  const slides = await a.evaluate((post) => {
    const s = window.__studio.getState();
    const n = s.importPosts([0, 1].map((i) => ({ ...post, title: `Backup slide ${i + 1}`, carousel: { id: 'bkset', index: i } })));
    return window.__studio.getState().posts.slice(-n);
  }, single);
  check('the carousel set is made', slides.length === 2 && slides[0].carousel.id === slides[1].carousel.id && slides[0].carousel.id !== 'bkset');
  check('the posts are saved in browser 1', await waitStored(a, [single.id, ...slides.map((s) => s.id)]));

  const at = Date.now();
  const v1 = await api(a, `/api/versions/${single.id}`, { method: 'POST', body: JSON.stringify({ id: 'bkv-post', name: 'Before the edit', at, post: { ...single, title: 'Old title' } }) });
  const setKey = `set-${slides[0].carousel.id}`;
  const v2 = await api(a, `/api/versions/${setKey}`, { method: 'POST', body: JSON.stringify({ id: 'bkv-set', name: 'Set as first made', at: at + 1, slides: slides.map((s) => ({ ...s, title: `${s.title} (old)` })) }) });
  const comp = await api(a, '/api/components', { method: 'PUT', body: JSON.stringify({ components: [{ id: 'bk-comp', name: 'Signature block', createdAt: at, updatedAt: at, parts: [single.elements[0]] }] }) });
  const kit = { format: 'qabas-brand', version: 1, name: 'Backup test identity', palette: { paper: '#F4EFE6', ink: '#1E1A16', accent: '#A83224', muted: '#8A7F72' }, fonts: { body: 'Amiri', display: 'Aref Ruqaa', brand: 'Amiri' }, texture: { id: 'laid-paper', tint: '#B8AE9C', intensity: 0.4, scale: 1, blend: 'multiply' } };
  const prof = await api(a, '/api/profile', { method: 'PUT', body: JSON.stringify({ activePresetId: null, brandKit: kit }) });
  const taste = await api(a, '/api/taste', { method: 'PUT', body: JSON.stringify({ bannedFonts: ['Comic Neue'], rules: ['Keep the tashkeel'], favoriteFonts: ['Amiri'], unfavoriteFonts: [] }) });
  const content = await api(a, '/api/content', { method: 'POST', body: JSON.stringify({ posts: [{ id: 'bk-content-1', day: 999, type: 'quote', text: { body: 'نص للاختبار' } }] }) });
  const review = await api(a, '/api/content', { method: 'PATCH', body: JSON.stringify({ id: 'bk-content-1', status: 'checked', postId: single.id }) });
  check('versions, component, identity, taste and library item are stored in browser 1',
    [v1, v2, comp, prof, taste, content, review].every((r) => r.status === 200),
    [v1, v2, comp, prof, taste, content, review].map((r) => r.status).join(','));
  const uploads = [];
  for (const f of [FREE_FONT, RESTRICTED_FONT]) {
    const r = await a.evaluate(async ({ name, data }) => {
      const form = new FormData();
      form.append('font', new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name));
      const res = await fetch('/api/fonts', { method: 'POST', body: form });
      return { status: res.status, body: await res.json().catch(() => null) };
    }, { name: path.basename(f), data: fs.readFileSync(f).toString('base64') });
    uploads.push(r);
  }
  check('both test fonts upload in browser 1', uploads.every((u) => u.status === 200), uploads.map((u) => `${u.status} ${u.body?.family}`).join(', '));

  await a.evaluate(() => window.__studio.getState().setLeftDock('posts'));
  const [download] = await Promise.all([a.waitForEvent('download', { timeout: 30_000 }), a.getByTestId('posts-backup').click()]);
  const file = path.join(TMP, download.suggestedFilename());
  await download.saveAs(file);
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  const backupToast = await toastText(a);
  check('the backup is a version 2 file with every post', backup.kind === 'qabas-studio-backup' && backup.version === 2 && [single.id, ...slides.map((s) => s.id)].every((id) => backup.posts.some((p) => p.id === id)), download.suggestedFilename());
  check('the backup holds both versions', backup.versions?.[single.id]?.[0]?.id === 'bkv-post' && backup.versions?.[setKey]?.[0]?.slides?.length === 2, Object.keys(backup.versions ?? {}).join(', '));
  check('the backup holds component, identity, taste and library item',
    backup.components?.some((c) => c.id === 'bk-comp') && backup.profile?.brandKit?.name === kit.name && backup.taste?.rules?.includes('Keep the tashkeel') &&
    backup.content?.posts?.some((p) => p.id === 'bk-content-1') && backup.content?.review?.['bk-content-1']?.status === 'checked');
  check('the backup leaves out the AI feedback log', !('feedback' in (backup.taste ?? {})));
  check('the free font is in the backup, the restricted one is not',
    backup.fonts?.length === 1 && backup.fonts[0].family === FREE_FAMILY && !backup.fonts.some((f) => f.family === RESTRICTED_FAMILY), (backup.fonts ?? []).map((f) => f.family).join(', '));
  check('the person is told which font was left out and why', backupToast.includes(RESTRICTED_FAMILY) && /licen[cs]e/i.test(backupToast), backupToast);
  await one.close();

  // ── Browser 2: empty storage, restore from the file ──
  const two = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  await two.addInitScript(() => localStorage.setItem('qabas-lang', JSON.stringify({ state: { lang: 'en' }, version: 0 }))); // the web edition opens in Arabic; these checks read the English messages
  const b = await two.newPage();
  b.on('pageerror', (e) => console.error('page error (2):', e.message));
  await b.goto(BASE + '/', { waitUntil: 'load' });
  await ready(b);
  check('browser 2 starts empty of the test data',
    !(await b.evaluate(() => window.__studio.getState().posts.some((p) => p.title.startsWith('Backup')))) &&
    !(await api(b, '/api/profile')).body?.brandKit && !(await api(b, '/api/components')).body?.components?.length);
  const before = await b.evaluate(() => window.__studio.getState().posts.length);
  await b.evaluate(() => window.__studio.getState().setLeftDock('posts'));
  await b.getByTestId('posts-restore-file').setInputFiles(file);
  const restoreToast = await toastText(b);
  check('Restore reports posts, versions, component, font, library item and identity',
    restoreToast.includes(`${backup.posts.length} posts restored`) && /2 versions/.test(restoreToast) && /1 component/.test(restoreToast) && /1 font/.test(restoreToast) && /1 library item/.test(restoreToast) && /brand identity restored/.test(restoreToast), restoreToast);

  const after = await b.evaluate(() => window.__studio.getState().posts);
  const added = after.slice(before);
  const copyOf = (id) => added[backup.posts.findIndex((p) => p.id === id)];
  const single2 = copyOf(single.id), slides2 = slides.map((s) => copyOf(s.id));
  check('every post comes back as a new post', added.length === backup.posts.length && single2?.title === 'Backup single post' && slides2.every((s, i) => s?.title === `Backup slide ${i + 1}`));
  check('the restored posts are saved in browser 2', await waitStored(b, added.map((p) => p.id)));
  const pv = (await api(b, `/api/versions/${single2.id}`)).body?.versions ?? [];
  check('the post version follows the post to its new id', pv.length === 1 && pv[0].name === 'Before the edit');
  const setKey2 = `set-${slides2[0].carousel.id}`;
  const sv = (await api(b, `/api/versions/${setKey2}?id=bkv-set`)).body?.version;
  check('the set version follows the set and names the restored slides',
    !!sv && sv.slides.map((s) => s.id).join() === slides2.map((s) => s.id).join() && sv.slides.every((s) => s.carousel.id === slides2[0].carousel.id),
    sv ? sv.slides.map((s) => `${s.id}/${s.carousel.id}`).join(', ') : 'missing');
  check('the component comes back', (await api(b, '/api/components')).body?.components?.some((c) => c.id === 'bk-comp' && c.name === 'Signature block'));
  check('the brand identity comes back', (await api(b, '/api/profile')).body?.brandKit?.name === kit.name);
  const taste2 = (await api(b, '/api/taste')).body;
  check('the taste rules come back', taste2?.rules?.includes('Keep the tashkeel') && taste2?.bannedFonts?.includes('Comic Neue') && taste2?.favoriteFonts?.includes('Amiri'));
  const lib2 = (await api(b, '/api/content')).body;
  check('the library item comes back, checked, pointing at the restored post',
    lib2?.posts?.some((p) => p.id === 'bk-content-1') && lib2?.review?.['bk-content-1']?.status === 'checked' && lib2.review['bk-content-1'].postIds.includes(single2.id),
    JSON.stringify(lib2?.review?.['bk-content-1']));
  // DejaVu Sans is also a built-in font, so read this browser's uploaded fonts themselves, not the merged list.
  const uploaded2 = await b.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('qabas-studio');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const get = open.result.transaction('kv').objectStore('kv').get('uploaded-fonts');
      get.onerror = () => reject(get.error);
      get.onsuccess = () => { resolve((get.result ?? []).map((f) => f.family)); open.result.close(); };
    };
  }));
  const families = ((await api(b, '/api/fonts')).body?.families ?? []).map((f) => f.family);
  check('the free font is uploaded in browser 2 and usable, the restricted one is not uploaded',
    uploaded2.length === 1 && uploaded2[0] === FREE_FAMILY && families.includes(FREE_FAMILY), `uploaded: ${uploaded2.join(', ')}`);

  // Restoring into a studio that already has things adds; it never replaces what is there.
  const other = { ...kit, name: 'Newer identity in this browser' };
  await api(b, '/api/profile', { method: 'PUT', body: JSON.stringify({ activePresetId: null, brandKit: other }) });
  await b.getByTestId('posts-restore-file').setInputFiles(file);
  const again = await b.locator('[data-state=open]').filter({ hasText: /current brand identity was kept/ }).last().textContent({ timeout: 15_000 }).catch(() => '');
  check('a second restore keeps the newer identity and says so', /current brand identity was kept/.test(again) && (await api(b, '/api/profile')).body?.brandKit?.name === other.name, again);
  check('a second restore does not double the component or library item',
    (await api(b, '/api/components')).body.components.filter((c) => c.id === 'bk-comp').length === 1 &&
    (await api(b, '/api/content')).body.posts.filter((p) => p.id === 'bk-content-1').length === 1);

  // The restored post exports from the clean browser.
  await b.evaluate((id) => { const s = window.__studio.getState(); s.selectPost(id); s.setLeftDock('render'); }, single2.id);
  const exported = b.waitForEvent('download', { timeout: 60_000 });
  await b.getByTestId('export-btn').click();
  if (await b.getByTestId('export-anyway').isVisible({ timeout: 2_000 }).catch(() => false)) await b.getByTestId('export-anyway').click();
  const png = await exported;
  const meta = await sharp(await png.path()).metadata();
  check('the restored post exports as a PNG in the clean browser', meta.format === 'png' && meta.width > 500 && meta.height > 500, `${png.suggestedFilename()} ${meta.width}×${meta.height}`);
  await b.evaluate(() => window.__studio.getState().setLeftDock('posts'));
  await b.screenshot({ path: path.join(process.env.SHOT || TMP, 'web-backup.png') });
} finally {
  await browser.close();
  server.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll web-backup checks passed');
process.exit(failures ? 1 : 0);
