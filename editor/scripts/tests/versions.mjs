// Versions test (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8801 QABAS_DATA_DIR=/tmp/qabas-agent-1 CHROME_PATH=/usr/bin/google-chrome npm run test:versions
// Saves named versions of a post and of a 3-slide carousel set, edits, restores, checks the files on disk,
// the 20-version cap, the disk validation, Ctrl+Z after a restore, and that versions survive a reload.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8801';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test makes posts: run it on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const settle = (ms = 700) => p.waitForTimeout(ms);
const open = () => p.evaluate(() => { const s = window.__studio.getState(); return s.posts.find((x) => x.id === s.currentPostId); });
const verFile = (key) => path.join(DATA, 'versions', `${key}.json`);
const onDisk = (key) => fs.existsSync(verFile(key)) ? JSON.parse(fs.readFileSync(verFile(key), 'utf8')).versions : [];
const firstText = (post) => post.elements.find((e) => typeof e.text === 'string' && e.text.length > 0);
const setText = (id, el, text) => p.evaluate(([pid, eid, t]) => { const s = window.__studio.getState(); s.selectPost(pid); s.updateElement(eid, { text: t }); }, [id, el, text]);

await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length >= 0), 60000); await settle(1200);
const made = []; // posts this test made: moved to _to_delete at the end

// ── 1. A single post ─────────────────────────────────────────────────────────
await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await settle(300);
await p.getByTestId('new-post').click(); await settle(1200);
const post1 = await open(); made.push(post1.id);
const el1 = firstText(post1);
await setText(post1.id, el1.id, 'النص الأول');
await p.evaluate(() => window.__studio.getState().setLeftDock('versions')); await settle(500);
check('The Versions panel opens from the left rail', await p.getByTestId('versions-panel').isVisible());
check('A post with no versions says so', await p.getByTestId('versions-empty').isVisible());
await p.getByTestId('version-name').fill('قبل التجربة');
await p.getByTestId('version-save').click();
check('Save version adds a row with its name', await waitFor(async () => (await p.getByTestId('version-row-name').allTextContents()).includes('قبل التجربة')));
await settle(600);
check('The version is a file on disk under data/versions', onDisk(post1.id).length === 1 && onDisk(post1.id)[0].name === 'قبل التجربة');
check('The post file itself did not grow a versions field', !('versions' in JSON.parse(fs.readFileSync(`${DATA}/posts/${post1.id}.json`, 'utf8'))));
await p.getByTestId('version-save').click(); // unnamed: gets a default name
check('A version saved without a name gets a default one', await waitFor(async () => (await p.getByTestId('version-row').count()) === 2));
await p.screenshot({ path: path.join(SHOTS, 'versions-panel.png') });

await setText(post1.id, el1.id, 'نص آخر');
check('The edit changed the text', firstText(await open()).text === 'نص آخر');
await p.getByTestId('version-row').filter({ hasText: 'قبل التجربة' }).getByTestId('version-restore').click();
check('Restore puts the saved text back', await waitFor(async () => firstText(await open()).text === 'النص الأول'));
await p.evaluate(() => window.__studio.getState().undo()); await settle(200);
check('One Ctrl+Z (undo) after a restore returns to the edit', firstText(await open()).text === 'نص آخر');

// ── 2. Versions survive a reload ─────────────────────────────────────────────
await p.reload({ waitUntil: 'load' }); await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 60000); await settle(1200);
await p.evaluate((id) => { const s = window.__studio.getState(); s.selectPost(id); s.setLeftDock('versions'); }, post1.id); await settle(800);
check('After a reload both versions are still listed', (await p.getByTestId('version-row').count()) === 2);

// ── 3. Removing a version needs a second click and keeps a copy ──────────────
const rm = p.getByTestId('version-row').first().getByTestId('version-remove');
await rm.click();
check('Remove asks "Sure?" first (nothing removed yet)', (await p.getByTestId('version-row').count()) === 2);
await rm.click(); await waitFor(async () => (await p.getByTestId('version-row').count()) === 1);
check('The second click removes it from the list and the file', onDisk(post1.id).length === 1);
check('The removed version is kept in _to_delete', fs.readdirSync(path.join(DATA, '_to_delete')).some((f) => f.startsWith(`version_${post1.id}_`)));

// ── 4. A carousel set ────────────────────────────────────────────────────────
const slides = await p.evaluate(() => window.__studio.getState().makeCarousel([{ text: 'أ' }, { text: 'ب' }, { text: 'ج' }]));
slides.forEach((id) => made.push(id)); await settle(1200);
const set = (await p.evaluate(() => { const s = window.__studio.getState(); return s.posts.find((x) => x.id === s.currentPostId).carousel; }));
await p.getByTestId('version-name').fill('المجموعة الأولى'); await p.getByTestId('version-save').click();
check('A slide of a set saves a set version', await waitFor(() => onDisk(`set-${set.id}`).length === 1 && onDisk(`set-${set.id}`)[0].slides?.length === 3));
const textOf = (id) => p.evaluate((x) => { const post = window.__studio.getState().posts.find((q) => q.id === x); return post.elements.filter((e) => e.type !== 'counter' && typeof e.text === 'string').map((e) => e.text).join('|'); }, id);
const before = [await textOf(slides[0]), await textOf(slides[1]), await textOf(slides[2])];
for (const id of slides) { const post = await p.evaluate((x) => window.__studio.getState().posts.find((q) => q.id === x), id); await setText(id, firstText(post).id, 'غيّرت'); }
await p.evaluate((id) => window.__studio.getState().selectPost(id), slides[0]); await settle(400);
await p.getByTestId('version-row').first().getByTestId('version-restore').click();
check('Restoring a set puts every slide back', await waitFor(async () => (await textOf(slides[0])) === before[0] && (await textOf(slides[1])) === before[1] && (await textOf(slides[2])) === before[2]));
const nums = await p.evaluate((s) => s.map((id) => window.__studio.getState().posts.find((x) => x.id === id).carousel.index), slides);
check('The slides keep their order', JSON.stringify(nums) === '[0,1,2]');
await p.screenshot({ path: path.join(SHOTS, 'versions-set.png') });

// ── 5. The disk refuses bad and too many versions ────────────────────────────
const post = await open();
const put = (key, body) => p.evaluate(async ([k, b2]) => { const r = await fetch(`/api/versions/${k}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b2) }); return r.status; }, [key, body]);
check('A version without a name is refused (400)', (await put(post1.id, { id: 'x1', name: '  ', at: 1, post: { ...post1 } })) === 400);
check('A version whose post is broken is refused (400)', (await put(post1.id, { id: 'x2', name: 'n', at: 1, post: { id: 'a' } })) === 400);
check('A key with a slash-like name is refused (400)', (await put('bad.key', { id: 'x3', name: 'n', at: 1, post: post1 })) === 400);
for (let i = 0; i < 24; i++) await put(post1.id, { id: `cap${i}`, name: `v${i}`, at: 1000 + i, post: JSON.parse(JSON.stringify(await open().then((o) => o.id === post1.id ? o : post1))) });
const capped = onDisk(post1.id);
check('Only the newest 20 versions are kept', capped.length === 20 && capped.at(-1).id === 'cap23', `${capped.length} kept`);
check('Versions pushed out by the cap are kept in _to_delete', fs.readdirSync(path.join(DATA, '_to_delete')).filter((f) => f.startsWith(`version_${post1.id}_`)).length >= 5);
check('No page errors', errors.length === 0, errors.join(' | '));

// ── cleanup: move what the test made to _to_delete (never delete) ────────────
const trash = path.join(DATA, '_to_delete'); fs.mkdirSync(trash, { recursive: true });
for (const id of made) {
  for (const f of [`posts/${id}.json`, `versions/${id}.json`]) if (fs.existsSync(path.join(DATA, f))) fs.renameSync(path.join(DATA, f), path.join(trash, `test_${Date.now()}_${path.basename(f)}`));
}
if (fs.existsSync(verFile(`set-${set.id}`))) fs.renameSync(verFile(`set-${set.id}`), path.join(trash, `test_${Date.now()}_set-${set.id}.json`));
await b.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
