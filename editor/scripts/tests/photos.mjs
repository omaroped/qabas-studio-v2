#!/usr/bin/env node
// Stock photo panel (Unsplash) against a fake Unsplash server, so no real key and no internet are needed.
//   Start the "photos-test-studio" (port 8794: UNSPLASH_ACCESS_KEY=qabas-fake-unsplash-key UNSPLASH_API_BASE=http://127.0.0.1:8793), then
//   STUDIO_URL=http://127.0.0.1:8794 npm run test:photos
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const BASE = process.env.STUDIO_URL;
if (!BASE) { console.error('Set STUDIO_URL to the photos test studio, e.g. http://127.0.0.1:8794'); process.exit(1); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOT = process.env.SHOT || path.join(ROOT, '..', 'docs', 'screenshots', 'photos-2026-12-08');
fs.mkdirSync(SHOT, { recursive: true });
const FAKE_PORT = 8793, FAKE = `http://127.0.0.1:${FAKE_PORT}`, KEY = 'qabas-fake-unsplash-key';
const picture = fs.readFileSync(path.join(ROOT, 'public', 'og-image.png')); // 1200×630

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

// the fake Unsplash: remembers what it was asked
const asked = [];
const fake = http.createServer((req, res) => {
  const u = new URL(req.url, FAKE);
  if (u.pathname.startsWith('/img/')) { res.writeHead(200, { 'Content-Type': 'image/png' }); res.end(picture); return; }
  asked.push({ path: u.pathname, query: u.searchParams.get('query'), page: u.searchParams.get('page'), auth: req.headers.authorization });
  if (req.headers.authorization !== `Client-ID ${KEY}`) { res.writeHead(401); res.end('{}'); return; }
  if (u.pathname.endsWith('/download')) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"url":"x"}'); return; }
  if (u.searchParams.get('query') === 'limit') { res.writeHead(403, { 'X-Ratelimit-Remaining': '0' }); res.end('Rate Limit Exceeded'); return; }
  const page = Number(u.searchParams.get('page') || 1);
  const none = u.searchParams.get('query') === 'nothing';
  const photos = none ? [] : Array.from({ length: 6 }, (_, i) => {
    const id = page * 100 + i;
    return { id: `ph-${id}`, width: 1200, height: 630, alt_description: `Sample ${id}`, links: { html: `https://unsplash.com/photos/ph-${id}` },
      user: { name: `Photographer ${id}`, links: { html: 'https://unsplash.com/@someone' } },
      urls: { raw: `${FAKE}/img/${id}-raw.png?ixid=1`, small: `${FAKE}/img/${id}-small.png` } };
  });
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(u.pathname === '/photos' ? photos : { results: photos, total: none ? 0 : 12, total_pages: none ? 0 : 2 }));
});
await new Promise((ok, bad) => fake.once('error', bad).listen(FAKE_PORT, '127.0.0.1', ok));

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  // the server side first
  const bad = await fetch(`${BASE}/api/stock/file?u=${encodeURIComponent('https://example.com/a.png')}`);
  check('the file door fetches Unsplash images only', bad.status === 400, `status ${bad.status}`);
  const local = await fetch(`${BASE}/api/stock/file?u=${encodeURIComponent('file:///etc/hostname')}`);
  check('the file door refuses a file address', local.status === 400, `status ${local.status}`);
  const found = await (await fetch(`${BASE}/api/stock/search?q=desert`)).json();
  check('search returns photos with the photographer', found.photos?.length === 6 && found.photos[0].by === 'Photographer 100' && found.more === true && /[?&]w=2400/.test(found.photos[0].full) && /utm_source=qabas_studio/.test(found.photos[0].byUrl));
  check('the key goes to Unsplash, never to the browser', asked.at(-1).auth === `Client-ID ${KEY}` && !JSON.stringify(found).includes(KEY));
  const limit = await fetch(`${BASE}/api/stock/search?q=limit`);
  check('a used-up limit is said plainly', limit.status === 429 && /limit/.test((await limit.json()).error));

  // the panel
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on('pageerror', (e) => { failures++; console.log('FAIL  page error — ' + e.message); });
  await page.goto(BASE);
  await page.waitForSelector('[data-testid="studio-shell"]', { timeout: 90_000 });
  await page.waitForFunction(() => window.__studio?.getState().currentPost(), null, { timeout: 60_000 });
  const startId = await page.evaluate(() => window.__studio.getState().currentPostId);
  await page.evaluate(() => { const s = window.__studio.getState(); s.newPost(); s.setLeftDock('photos'); });
  await page.waitForSelector('[data-testid="photos-result"]', { timeout: 60_000 });
  check('the panel opens with photos already there', (await page.locator('[data-testid="photos-result"]').count()) === 6);
  check('with no words it asks for the newest photos', asked.some((a) => a.path === '/photos'));
  await page.fill('[data-testid="photos-query"]', 'mosque');
  await page.click('[data-testid="photos-search"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="photos-by"]')?.textContent === 'Photographer 100');
  // the first page already shows 'Photographer 100', so also give the search request up to 10 s to reach the fake Unsplash
  for (let t = 0; t < 100 && !asked.some((a) => a.query === 'mosque'); t++) await new Promise((ok) => setTimeout(ok, 100));
  check('a search asks Unsplash for those words', asked.some((a) => a.query === 'mosque' && a.page === '1'));
  await page.click('[data-testid="photos-more"]');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="photos-result"]').length === 12);
  check('«صور أكثر» adds the next page', (await page.locator('[data-testid="photos-more"]').count()) === 0);
  await page.screenshot({ path: path.join(SHOT, 'photos-panel.png') });

  const images = () => page.evaluate(() => window.__studio.getState().currentPost().elements.filter((e) => e.type === 'image').map((e) => ({ id: e.id, src: e.src.slice(0, 22), w: e.width, h: e.height, name: e.name })));
  const before = await images();
  await page.evaluate(() => window.__studio.getState().selectElement(null));
  await page.locator('[data-testid="photos-result"]').first().click();
  await page.waitForFunction((n) => window.__studio.getState().currentPost().elements.filter((e) => e.type === 'image').length === n + 1, before.length, { timeout: 30_000 });
  const added = (await images()).find((e) => !before.some((b) => b.id === e.id));
  check('a click adds the photo to the post', !!added);
  check('the photo is stored inside the post (exports, works offline)', added.src.startsWith('data:image/'), added.src);
  const ratio = (added.w * 1080) / (added.h * 1350);
  check('the photo keeps its shape', Math.abs(ratio - 1200 / 630) < 0.02, `ratio ${ratio.toFixed(3)}`);
  check('Unsplash is told the photo was used', asked.some((a) => a.path === '/photos/ph-100/download'));
  check('the layer is named after the photographer', /Unsplash · Photographer/.test(added.name), added.name);
  check('the new photo is selected', (await page.evaluate(() => window.__studio.getState().selectedElementId)) === added.id);
  // the added photo can be dragged with the mouse (left button held)
  const box = await page.locator(`.studio-canvas [data-el-id="${added.id}"]`).boundingBox();
  const xBefore = await page.evaluate((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id).x, added.id);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + box.width / 2 - i * 8, box.y + box.height / 2 + i * 3);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const xAfter = await page.evaluate((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id).x, added.id);
  check('the photo moves when dragged with the mouse', Math.abs(xAfter - xBefore) > 2, `x ${xBefore.toFixed(1)} → ${xAfter.toFixed(1)}`);
  await page.locator('[data-testid="photos-result"]').nth(3).click();
  await page.waitForTimeout(2500);
  check('with a photo selected, a click replaces it instead of adding one', (await images()).length === before.length + 1);
  await page.screenshot({ path: path.join(SHOT, 'photo-in-post.png') });

  await page.fill('[data-testid="photos-query"]', 'nothing');
  await page.click('[data-testid="photos-search"]');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="photos-result"]').length === 0);
  check('no results are said plainly', (await page.locator('[data-testid="photos-panel"]').innerText()).length > 0 && (await page.locator('[data-testid="photos-more"]').count()) === 0);

  // leave the test studio as it was: the test post goes to data/_to_delete (never deleted outright)
  const testId = await page.evaluate((id) => { const s = window.__studio.getState(); const mine = s.currentPostId; s.setCurrentPost?.(id); return mine; }, startId);
  console.log(`   test post ${testId} left in the test studio`);
} catch (e) {
  failures++;
  console.error('FAIL  the test stopped early:', e);
} finally {
  await browser.close();
  fake.close();
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll photo checks passed');
process.exit(failures ? 1 : 0);
