// "Make all formats" test (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8807 CHROME_PATH=/usr/bin/google-chrome npm run test:all-formats
// A single post and a 3-slide carousel each get copies in the other formats; every copy is QA-checked, nothing is exported.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8807';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test makes posts: run it on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const settle = (ms = 900) => p.waitForTimeout(ms);
const posts = () => p.evaluate(() => window.__studio.getState().posts);
const exportsNow = () => (fs.existsSync(path.join(DATA, 'exports')) ? fs.readdirSync(path.join(DATA, 'exports')) : []);
const onDisk = (id) => fs.existsSync(`${DATA}/posts/${id}.json`);
await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length >= 0), 60000); await settle(1500);
const postsBefore = new Set((await posts()).map((x) => x.id));
const exportsBefore = exportsNow().length;

async function runAll() {
  await p.evaluate(() => window.__studio.getState().setLeftDock('render')); await settle(400);
  await p.getByTestId('make-all-formats').click();
  await settle(500);
  return waitFor(async () => !(await p.getByTestId('make-all-formats').isDisabled()) && await p.getByTestId('all-formats-results').isVisible(), 90000);
}
async function shoot(id, name) {
  await p.evaluate((id) => window.__studio.getState().selectPost(id), id); await settle(1200);
  await p.locator('.studio-canvas').first().screenshot({ path: `${SHOTS}/${name}.png` });
}

// ── 1. A single post ──────────────────────────────────────────────────────────
await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await settle(300);
await p.getByTestId('new-post').click(); await settle();
await p.evaluate(() => { const s = window.__studio.getState(); s.applyStyle('bold-hook'); s.setFormat('feed'); }); await settle(1500);
const orig = await p.evaluate(() => window.__studio.getState().currentPost());
const n0 = (await posts()).length;
await p.evaluate(() => window.__studio.getState().setLeftDock('render')); await settle(400);
check('Before: no results are shown yet', !(await p.getByTestId('all-formats-results').isVisible().catch(() => false)));
await runAll();
let all = await posts();
const copies = all.filter((x) => !postsBefore.has(x.id) && x.id !== orig.id);
check('A feed post gets 2 copies (square, story)', copies.length === 2 && copies.map((c) => c.format).sort().join() === 'square,story', copies.map((c) => c.format).join());
check('Copies are titled "<title> · square" / "· story"', copies.every((c) => c.title === `${orig.title} · ${c.format}`), copies.map((c) => c.title).join(' | '));
check('Copies are separate posts: no carousel, fresh post and element ids', copies.every((c) => !c.carousel && c.id !== orig.id && c.elements.every((e) => !orig.elements.some((o) => o.id === e.id))));
const nowOrig = all.find((x) => x.id === orig.id);
check('The original is untouched (format, title) and only 2 posts were added', nowOrig.format === 'feed' && nowOrig.title === orig.title && all.length === n0 + 2);
const rows = await p.locator('[data-testid^="all-formats-"][data-ready]').evaluateAll((els) => els.map((e) => ({ ready: e.dataset.ready, text: e.textContent })));
check('The result list has one row per format', rows.length === 2, String(rows.length));
check('Each row says "ready" or lists problems', rows.every((r) => (r.ready === 'true' ? /ready/.test(r.text) : /problem/.test(r.text))), JSON.stringify(rows.map((r) => r.text.slice(0, 80))));
check('The open post is still the original', await p.evaluate((id) => window.__studio.getState().currentPostId === id, orig.id));
await waitFor(() => copies.every((c) => onDisk(c.id)));
check('Copies are saved to disk', copies.every((c) => onDisk(c.id)));
check('Nothing was exported', exportsNow().length === exportsBefore);
await shoot(orig.id, 'allformats-single-original-feed');
for (const c of copies) await shoot(c.id, `allformats-single-${c.format}`);

// ── 2. A carousel ─────────────────────────────────────────────────────────────
await p.evaluate((id) => window.__studio.getState().selectPost(id), orig.id); await settle(400);
await p.evaluate(() => { const s = window.__studio.getState(); s.addSlide('الصَّبْرُ مِفْتاحُ الفَرَجِ'); s.addSlide('وَمَنْ يَتَّقِ اللهَ يَجْعَلْ لَهُ مَخْرَجًا'); }); await settle(1500);
const setId = (await posts()).find((x) => x.id === orig.id)?.carousel?.id;
const set0 = (await posts()).filter((x) => x.carousel?.id === setId);
check('Carousel of 3 slides ready', set0.length === 3 && set0.every((x) => x.carousel.id === setId));
const ids0 = new Set((await posts()).map((x) => x.id));
await p.evaluate((id) => window.__studio.getState().selectPost(id), set0.find((x) => x.carousel.index === 1).id); await settle(500);
await runAll();
all = await posts();
const added = all.filter((x) => !ids0.has(x.id));
const sets = new Map(); for (const x of added) { if (x.carousel) sets.set(x.carousel.id, [...(sets.get(x.carousel.id) || []), x]); }
check('2 new sets (square, story), 3 slides each', sets.size === 2 && [...sets.values()].every((s) => s.length === 3) && added.length === 6, `${sets.size} sets, ${added.length} new posts`);
check('New sets have fresh set ids (not the original\'s)', ![...sets.keys()].includes(setId));
check('Each new set is one format, numbered 0,1,2', [...sets.values()].every((s) => new Set(s.map((x) => x.format)).size === 1 && s.map((x) => x.carousel.index).sort().join() === '0,1,2'));
check('The original set still has exactly its 3 slides', all.filter((x) => x.carousel?.id === setId).length === 3);
check('Slide counters of each copy read "i / 3"', [...sets.values()].every((s) => [...s].sort((a, c) => a.carousel.index - c.carousel.index).every((x, i) => x.elements.filter((e) => e.type === 'counter' || e.role === 'slide-counter' || e.role === 'counter-label').every((e) => { const m = /(\d+)\s*\/\s*(\d+)/.exec(e.text); return !m || (Number(m[1]) === i + 1 && Number(m[2]) === 3); }))));
check('The result list has 2 rows', (await p.locator('[data-testid^="all-formats-"][data-ready]').count()) === 2);
check('Still nothing exported', exportsNow().length === exportsBefore);
for (const s of sets.values()) { const sorted = [...s].sort((a, c) => a.carousel.index - c.carousel.index); await shoot(sorted[1].id, `allformats-carousel-${sorted[1].format}-slide2`); }
await shoot(set0.find((x) => x.carousel.index === 1).id, 'allformats-carousel-original-slide2');

check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
// tidy up: test posts go through the studio's own delete (it moves them to its deleted-posts folder)
const ours = (await posts()).map((x) => x.id).filter((id) => !postsBefore.has(id));
for (const id of ours) await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
await settle(1500);
console.log(`   removed ${ours.length} test posts through the studio's own delete`);
fs.writeFileSync(`${SHOTS}/all-formats-results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
