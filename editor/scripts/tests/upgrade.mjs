// Run against a studio started with the SAME disposable QABAS_DATA_DIR.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
// some top-bar and rail controls live in a menu now: open it (if it is not open yet), then hand back the control
const inMenu = async (pg, menu, id) => { const b = pg.getByTestId(menu); if ((await b.getAttribute('aria-expanded')) !== 'true') { await b.click(); await pg.waitForTimeout(150); } return id.startsWith('nav ') ? pg.locator(id) : pg.getByTestId(id); };
const DATA = process.env.QABAS_DATA_DIR;
if (!DATA || path.resolve(DATA) === path.resolve('data')) throw new Error('Set QABAS_DATA_DIR to a disposable copy; this suite exercises write failures.');
const URL = process.env.STUDIO_URL || 'http://127.0.0.1:8765';
const evidence = path.resolve('../docs/upgrade-evidence'); fs.mkdirSync(evidence, { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage(), results = [], errors = [], made = [];
page.on('pageerror', (e) => errors.push(e.message));
const read = (id) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'posts', `${id}.json`), 'utf8')); } catch { return null; } };
const poll = async (fn, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error('Condition timed out'); };
const test = async (name, fn) => { try { const detail = await fn(); results.push({ name, ok: true, detail }); console.log('PASS', name, detail || ''); } catch (error) { results.push({ name, ok: false, error: error.message }); console.log('FAIL', name, error.message); } };
const create = async () => { const id = await page.evaluate(() => { const s = window.__studio.getState(); const id = s.newPost('hairline-classic', 'feed'); window.__studio.getState().setPostLook('style'); return id; }); made.push(id); await poll(() => read(id)); return id; };
const patchTitle = (title) => page.evaluate((title) => window.__studio.getState().updatePost({ title }), title);
const api = async (url, body, method = 'POST', headers = {}) => fetch(`${URL}${url}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
let id;
try {
  let failLoad = true;
  await page.route('**/api/posts', (route) => failLoad ? route.fulfill({ status: 503, json: { error: 'Test outage' } }) : route.continue());
  await page.goto(URL);
  await test('Startup failure has a working retry, without creating replacement documents', async () => {
    await page.getByTestId('startup-retry').waitFor(); assert.equal(await page.locator('.studio-canvas').count(), 0);
    failLoad = false; await page.getByTestId('startup-retry').click(); await page.getByTestId('studio-shell').waitFor(); await page.unroute('**/api/posts');
  });
  id = await create();
  await test('No-op element edits do not add undo entries or disk writes', async () => {
    const r = await page.evaluate(() => { const s = window.__studio.getState(), p = s.currentPost(), el = p.elements[0], n = s.undoStack[p.id].length; s.updateElement(el.id, { x: el.x }); return { same: window.__studio.getState().currentPost() === p, n, after: window.__studio.getState().undoStack[p.id].length }; });
    assert.ok(r.same); assert.equal(r.n, r.after);
  });
  await test('Temporary save failure remains visible and retries the latest document', async () => {
    let fail = true;
    await page.route(`**/api/posts/${id}`, (route) => fail && route.request().method() === 'PUT' ? route.fulfill({ status: 503, json: { error: 'Test disk unavailable' } }) : route.continue());
    await patchTitle('Recovered after outage'); await page.getByTestId('save-recovery').waitFor(); assert.equal(await page.getByTestId('save-state').innerText(), 'Not saved');
    await patchTitle('Latest words survive'); fail = false; await page.getByTestId('retry-save').click(); await poll(() => read(id)?.title === 'Latest words survive'); await page.unroute(`**/api/posts/${id}`);
  });
  await test('Rapid edits are serialized behind an in-flight save', async () => {
    let active = 0, max = 0, calls = 0;
    await page.route(`**/api/posts/${id}`, async (route) => {
      if (route.request().method() !== 'PUT') return route.continue();
      active++; max = Math.max(max, active); calls++;
      if (calls === 1) await new Promise((r) => setTimeout(r, 1000));
      const res = await route.fetch(); active--; await route.fulfill({ response: res });
    });
    await patchTitle('First slow save'); await poll(() => calls > 0); await patchTitle('Newest ordered save'); await poll(() => read(id)?.title === 'Newest ordered save' && active === 0); assert.equal(max, 1); // the file is written before the reply reaches the handler: unroute only once no save is in flight await page.unroute(`**/api/posts/${id}`);
  });
  await test('Deleting while a save is in flight cannot resurrect the post', async () => {
    const doomed = await create(); let started = false;
    await page.route(`**/api/posts/${doomed}`, async (route) => { if (route.request().method() === 'PUT') { started = true; await new Promise((r) => setTimeout(r, 800)); } await route.continue(); });
    await patchTitle('Delete after this save'); await poll(() => started);
    await page.evaluate((id) => window.__studio.getState().deletePost(id), doomed); await poll(() => !read(doomed)); await new Promise((r) => setTimeout(r, 1000)); assert.equal(read(doomed), null);
    assert.ok(fs.existsSync(path.join(DATA, 'deleted-posts', `${doomed}.json`))); await page.unroute(`**/api/posts/${doomed}`);
    await page.evaluate((id) => window.__studio.getState().selectPost(id), id);
  });
  await test('Reload recovers a pending save after the server returns', async () => {
    let blocked = true;
    await page.route(`**/api/posts/${id}`, (route) => blocked && route.request().method() === 'PUT' ? route.fulfill({ status: 503, json: { error: 'Test offline' } }) : route.continue());
    await patchTitle('Recovered across reload'); await page.getByTestId('save-recovery').waitFor();
    blocked = false; await page.reload(); await page.getByTestId('studio-shell').waitFor(); await poll(() => read(id)?.title === 'Recovered across reload'); await page.unroute(`**/api/posts/${id}`);
  });
  await test('A stale tab preserves the newer disk revision and offers a recovery download', async () => {
    await new Promise((r) => setTimeout(r, 600)); const disk = read(id);
    const changed = await api(`/api/posts/${id}`, { ...disk, title: 'Saved by another tab' }, 'PUT', { 'If-Match': String(disk.revision) }); assert.equal(changed.status, 200);
    await patchTitle('Local conflict copy'); await page.getByTestId('save-recovery').waitFor(); assert.match(await page.getByTestId('save-recovery').innerText(), /changed elsewhere/); assert.equal(read(id).title, 'Saved by another tab');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download-recovery').click()]);
    const recovery = JSON.parse(fs.readFileSync(await download.path(), 'utf8')); assert.equal(recovery.documents.find((x) => x.id === id).post.title, 'Local conflict copy');
    // Simulate deliberately discarding the downloaded conflict copy before a fresh session.
    await page.evaluate(() => sessionStorage.removeItem('qabas-unsaved-v1'));
  });
  // A fresh tab sees the latest disk state; close the conflicting tab only after recovery was verified.
  const clean = await context.newPage(); await clean.goto(URL); await clean.getByTestId('studio-shell').waitFor();
  await page.close({ runBeforeUnload: false });
  // API-boundary tests use their own disposable documents.
  await test('Invalid post IDs, format and geometry are rejected without overwriting valid data', async () => {
    const disk = read(id);
    for (const patch of [{ format: 'invalid' }, { id: '../escape' }, { elements: [{ ...disk.elements[0], x: null }] }]) {
      const res = await api(`/api/posts/${id}`, { ...disk, ...patch }, 'PUT'); assert.equal(res.status, 400);
    }
    assert.equal(read(id).title, disk.title);
  });
  await test('Deleted post IDs reject stale writes, including legacy revision zero', async () => {
    const post = { ...read(id), id: `upgrade-deleted-${Date.now()}`, revision: 0 }; made.push(post.id);
    assert.equal((await api(`/api/posts/${post.id}`, post, 'PUT')).status, 200);
    assert.equal((await api(`/api/posts/${post.id}`, undefined, 'DELETE')).status, 200);
    assert.equal((await api(`/api/posts/${post.id}`, post, 'PUT', { 'If-Match': '0' })).status, 409);
  });
  await test('Cross-site requests cannot invoke the local API', async () => {
    assert.equal((await api('/api/agent', { action: 'state' }, 'POST', { Origin: 'https://unrelated.example' })).status, 403);
  });
  await test('Malformed AI batches are rejected before reaching the editor', async () => {
    for (const body of [null, { commands: [{ action: 'no_such_action' }] }, { commands: [{ action: 'batch' }] }, { action: 'state', args: [] }]) assert.equal((await api('/api/agent', body)).status, 400);
  });
  await clean.evaluate((id) => window.__studio.getState().selectPost(id), id); await clean.waitForFunction(() => !!window.__agentPage);
  const agentPage = await clean.evaluate(() => window.__agentPage);
  const command = async (body) => (await api('/api/agent', { ...body, page: agentPage })).json();
  await test('AI editing batch creates one undo step, and redo restores the full batch', async () => {
    const before = await clean.evaluate(() => { const s = window.__studio.getState(), p = s.currentPost(); return { palette: p.palette, n: s.undoStack[p.id].length }; });
    const result = await command({ commands: [{ action: 'set_palette', args: { paper: '#F4E9D8' } }, { action: 'set_palette', args: { accent: '#8A3F45' } }] }); assert.equal(result.ok, true);
    assert.equal(await clean.evaluate(() => { const s = window.__studio.getState(); return s.undoStack[s.currentPostId].length; }), before.n + 1);
    await command({ action: 'undo' }); assert.deepEqual(await clean.evaluate(() => window.__studio.getState().currentPost().palette), before.palette);
    await command({ action: 'redo' }); assert.equal(await clean.evaluate(() => window.__studio.getState().currentPost().palette.paper), '#F4E9D8');
  });
  const studioNow = () => clean.evaluate(() => { const s = window.__studio.getState(), p = s.currentPost(); return { id: p.id, post: JSON.stringify(p), posts: s.posts.length, open: s.currentPostId, undo: s.undoStack[p.id].length }; });
  const filesOnDisk = () => fs.readdirSync(path.join(DATA, 'posts')).filter((f) => f.endsWith('.json')).sort();
  await test('AI batch that fails is rolled back whole: no edit of it stays in the tab or on disk', async () => {
    const before = await studioNow(), files = filesOnDisk();
    const r = await command({ commands: [{ action: 'set_palette', args: { paper: '#EFE5CF' } }, { action: 'new_post', args: {} }, { action: 'set_format', args: { format: 'bogus' } }, { action: 'set_palette', args: { ink: '#ABCDEF' } }] });
    assert.equal(r.ok, false); assert.match(r.error, /rolled back/); assert.equal(r.result.rolledBack, true);
    assert.equal(r.result.completed, 2); assert.equal(r.result.results.length, 3);
    assert.deepEqual(await studioNow(), before);
    await new Promise((res) => setTimeout(res, 1500)); // past the save pause: nothing of the batch may be written
    assert.deepEqual(filesOnDisk(), files); assert.equal(read(before.id).palette.paper, JSON.parse(before.post).palette.paper);
  });
  await test('AI batch preview lists the changes and leaves the post, history and disk untouched', async () => {
    const before = await studioNow(), files = filesOnDisk();
    const r = await command({ preview: true, commands: [{ action: 'set_palette', args: { paper: '#E8DCC4' } }, { action: 'add_element', args: { type: 'rule' } }] });
    assert.equal(r.ok, true); assert.equal(r.result.preview, true); assert.equal(r.result.rolledBack, true);
    const change = r.result.changes.posts.find((p) => p.id === before.id);
    assert.ok(change.fields.includes('palette')); assert.deepEqual(change.added.map((e) => e.type), ['rule']); assert.deepEqual(r.result.changes.newPosts, []);
    assert.deepEqual(await studioNow(), before);
    await new Promise((res) => setTimeout(res, 1500));
    assert.deepEqual(filesOnDisk(), files);
    const refused = await command({ preview: true, commands: [{ action: 'set_palette', args: { paper: '#E8DCC4' } }, { action: 'export', args: {} }] });
    assert.equal(refused.ok, false); assert.match(refused.error, /cannot be previewed: export/); assert.deepEqual(await studioNow(), before);
  });
  await test('AI rejects invalid element geometry without changing the canvas', async () => {
    const before = await clean.evaluate(() => window.__studio.getState().currentPost().elements);
    assert.equal((await command({ action: 'update_element', args: { type: 'verse', width: -5 } })).ok, false);
    assert.deepEqual(await clean.evaluate(() => window.__studio.getState().currentPost().elements), before);
  });
  await clean.evaluate(() => { const s = window.__studio.getState(); s.setPostLook('style'); s.selectElement(null); s.setWorkspacePanel('canvas'); });
  // Phones (<768 px) have their own top bar: the language switch sits in the "More" sheet.
  const pickLang = async (lang, width) => {
    if (width < 768) {
      await clean.getByTestId('phone-more').click(); const btn = clean.getByTestId(`menu-lang-${lang}`); await btn.click();
      assert.equal(await btn.getAttribute('aria-pressed'), 'true'); await clean.getByTestId('sheet-close').click(); await clean.getByTestId('sheet-menu').waitFor({ state: 'detached' });
    } else await (await inMenu(clean, 'topbar-more', `lang-${lang}`)).click();
  };
  const layouts = [];
  await test('Desktop, tablet and phone keep the canvas and export inside the viewport in both languages', async () => {
    for (const lang of ['en', 'ar']) for (const width of [320, 375, 390, 430, 768, 1440, 1920]) {
      await clean.setViewportSize({ width, height: 900 }); await clean.waitForTimeout(300); await pickLang(lang, width); await clean.waitForTimeout(600);
      const m = await clean.evaluate(() => { const c = document.querySelector('.studio-canvas').getBoundingClientRect(), e = document.querySelector('[data-testid="topbar-export"]').getBoundingClientRect(); return { width: innerWidth, scroll: document.documentElement.scrollWidth, canvas: { x: c.x, right: c.right, width: c.width }, export: { x: e.x, right: e.right } }; });
      assert.ok(m.scroll <= width); assert.ok(m.export.x >= 0 && m.export.right <= width + 1); assert.ok(m.canvas.x >= 0 && m.canvas.right <= width + 1 && m.canvas.width >= 250);
      await clean.screenshot({ path: path.join(evidence, `after-${lang}-${width}.png`) }); layouts.push({ lang, ...m });
    }
    fs.writeFileSync(path.join(evidence, 'responsive.json'), JSON.stringify(layouts, null, 2));
  });
  await test('Phone library and element settings remain reachable by touch controls', async () => {
    // phone UI: the bottom bar opens the library sheets (Posts, Styles); a selected text's "More" opens its full settings
    await clean.setViewportSize({ width: 390, height: 900 }); await clean.waitForTimeout(300); await pickLang('en', 390);
    await clean.evaluate(() => window.__studio.getState().selectElement(null));
    await clean.getByTestId('mbar-posts').click(); await clean.getByTestId('sheet-posts').waitFor(); assert.ok(await clean.getByTestId('sheet-posts').isVisible());
    await clean.getByTestId('sheet-close').click(); await clean.getByTestId('sheet-posts').waitFor({ state: 'detached' });
    await clean.getByTestId('mbar-style').click(); await clean.getByTestId('sheet-style').waitFor();
    assert.ok(await clean.getByTestId('sheet-style').isVisible() && await clean.getByTestId('sheet-style').getByTestId('styles-search').isVisible());
    await clean.getByTestId('sheet-close').click(); await clean.getByTestId('sheet-style').waitFor({ state: 'detached' });
    await clean.locator('.studio-canvas [data-el-type="verse"]').first().click(); await clean.getByTestId('mobile-bar').and(clean.locator('[data-kind="text"]')).waitFor();
    await clean.getByTestId('mbar-more').click(); await clean.getByTestId('sheet-more').waitFor(); const size = clean.getByTestId('sheet-more').getByTestId('size-input'); assert.ok(await size.isVisible());
    const before = await clean.evaluate(() => window.__studio.getState().selectedElement().fontSize);
    await size.fill(String(before - 2));
    await clean.getByTestId('sheet-close').click(); await poll(() => read(id)?.elements.some((e) => e.type === 'verse' && e.fontSize === before - 2));
    await clean.screenshot({ path: path.join(evidence, 'phone-edited.png') });
  });
  await test('The narrow phone keeps all text tools visible and restores focus after closing settings', async () => {
    await clean.setViewportSize({ width: 320, height: 640 });
    for (const lang of ['en', 'ar']) {
      await pickLang(lang, 320);
      const tools = clean.getByTestId('mobile-bar');
      assert.equal(await tools.evaluate((bar) => bar.scrollWidth - bar.clientWidth), 0);
      const settings = clean.getByTestId('mbar-more');
      await settings.focus();
      await clean.keyboard.press('Enter');
      const sheet = clean.getByTestId('sheet-more');
      await sheet.waitFor();
      assert.equal(await sheet.getByTestId('sheet-close').evaluate((button) => button === document.activeElement), true);
      await clean.keyboard.press('Shift+Tab');
      assert.equal(await sheet.evaluate((panel) => panel.contains(document.activeElement)), true);
      await clean.keyboard.press('Escape');
      await sheet.waitFor({ state: 'detached' });
      assert.equal(await settings.evaluate((button) => button === document.activeElement), true);
    }
    await pickLang('en', 320);
    await clean.setViewportSize({ width: 390, height: 900 });
  });
  await test('Quick switcher loads on demand and is keyboard operable', async () => {
    await clean.keyboard.press('Control+k'); await clean.getByTestId('palette-input').fill('format square'); await clean.getByTestId('palette-input').press('Enter'); await poll(() => clean.evaluate(() => window.__studio.getState().currentPost().format === 'square'));
    await clean.keyboard.press('Control+k'); await clean.getByTestId('palette-input').fill('format feed'); await clean.getByTestId('palette-input').press('Enter');
  });
  await test('Focus mode frees desktop canvas space and restores the panels', async () => {
    await clean.setViewportSize({ width: 1440, height: 900 }); const before = await clean.getByTestId('canvas-workspace').boundingBox(); await (await inMenu(clean, 'topbar-more', 'focus-mode')).click(); const after = await clean.getByTestId('canvas-workspace').boundingBox(); assert.ok(after.width > before.width); await (await inMenu(clean, 'topbar-more', 'focus-mode')).click();
  });
  await test('Export endpoint rejects invalid images and never overwrites a matching filename', async () => {
    assert.equal((await api('/api/exports', { fileName: 'bad.png', dataUrl: 'hello' })).status, 400);
    const png = await clean.locator('.studio-canvas').screenshot(); const body = { fileName: 'upgrade-collision.png', dataUrl: `data:image/png;base64,${png.toString('base64')}` };
    const a = await (await api('/api/exports', body)).json(), b = await (await api('/api/exports', body)).json(); assert.ok(a.ok && b.ok); assert.notEqual(a.fileName, b.fileName); assert.ok(fs.existsSync(path.join(DATA, 'exports', a.fileName))); assert.ok(fs.existsSync(path.join(DATA, 'exports', b.fileName)));
  });
  await test('Export write failures show an error and do not trigger a download', async () => {
    await clean.evaluate(() => { const s = window.__studio.getState(); s.applyStyle('hairline-classic'); s.setPostLook('style'); s.selectElement(null); }); await clean.waitForTimeout(1200);
    let downloads = 0; clean.on('download', () => downloads++);
    await clean.route('**/api/exports', (route) => route.request().method() === 'POST' ? route.fulfill({ status: 500, json: { ok: false, error: 'Test disk full' } }) : route.continue());
    await clean.getByTestId('topbar-export').click(); await clean.getByText('Test disk full', { exact: true }).waitFor({ timeout: 60000 }); assert.equal(downloads, 0); await clean.unroute('**/api/exports');
  });
  await test('No uncaught JavaScript errors on the failure/recovery test page', async () => assert.deepEqual(errors, []));
  await clean.close();
} finally {
  await browser.close();
  for (const id of made) if (read(id)) await api(`/api/posts/${id}`, undefined, 'DELETE');
  fs.writeFileSync(path.join(evidence, 'upgrade-results.json'), JSON.stringify(results, null, 2));
  console.log(`${results.filter((r) => r.ok).length}/${results.length} upgrade checks passed`);
  process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
}
