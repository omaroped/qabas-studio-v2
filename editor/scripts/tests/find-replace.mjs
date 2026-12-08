// Find & replace test (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8802 CHROME_PATH=/usr/bin/google-chrome npm run test:find-replace
// Makes a 3-slide set, puts Arabic text (with tashkeel and inline markers) on it, then checks Ctrl+H, the match counter,
// "ignore tashkeel", Replace, Replace all over the post and over the whole set, marker safety and one undo step per post.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// some top-bar and rail controls live in a menu now: open it (if it is not open yet), then hand back the control
const inMenu = async (pg, menu, id) => { const b = pg.getByTestId(menu); if ((await b.getAttribute('aria-expanded')) !== 'true') { await b.click(); await pg.waitForTimeout(150); } return id.startsWith('nav ') ? pg.locator(id) : pg.getByTestId(id); };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8802';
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

const postsBefore = new Set(fs.existsSync(path.join(DATA, 'posts')) ? fs.readdirSync(path.join(DATA, 'posts')).map((f) => f.replace(/\.json$/, '')) : []);
await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length >= 0 && !!window.__agentPage), 60000); await p.waitForTimeout(1500);

// ── a 3-slide set with marked-up Arabic text ──────────────────────────────────
await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await settle(300);
await p.getByTestId('new-post').click(); await settle();
await p.evaluate(() => window.__studio.getState().applyStyle('bold-hook')); await settle(1500);
await (await inMenu(p, 'add-menu', 'add-slide')).click(); await settle(1200);
await p.getByTestId('strip-add-slide').click(); await settle(1500);
const TEXTS = [
  'هذا خَيْرٌ وذاك {accent|خير} و ==خير== و *الخَيْرُ*\nسطر ثانٍ فيه خيرٌ',
  'خَيْرُ الكلامِ ما قَلَّ ودَلَّ',
  'لا شيء هنا',
];
const setup = await p.evaluate((texts) => {
  const s = window.__studio.getState();
  const cur = s.posts.find((x) => x.id === s.currentPostId);
  const slides = s.posts.filter((x) => x.carousel?.id === cur.carousel.id).sort((a, c) => a.carousel.index - c.carousel.index);
  return slides.map((sl, i) => {
    s.selectPost(sl.id);
    const el = window.__studio.getState().currentPost().elements.find((e) => ['verse', 'headline', 'paragraph'].includes(e.type));
    window.__studio.getState().updateElement(el.id, { text: texts[i] });
    return { post: sl.id, el: el.id };
  });
}, TEXTS);
await settle();
const textOf = (i) => p.evaluate(({ post, el }) => window.__studio.getState().posts.find((x) => x.id === post).elements.find((e) => e.id === el).text, setup[i]);
const undoLen = (i) => p.evaluate(({ post }) => (window.__studio.getState().undoStack[post] || []).length, setup[i]);
const open = (i) => p.evaluate(({ post }) => window.__studio.getState().selectPost(post), setup[i]);
const count = async () => (await p.getByTestId('find-count').innerText()).trim();

await open(0); await settle(400);
check('The panel is closed at first', !(await p.getByTestId('find-panel').count()));
await p.keyboard.press('Control+h'); await settle(300);
check('Ctrl+H opens the find & replace panel', await p.getByTestId('find-panel').isVisible());
await p.getByTestId('find-input').fill('خير'); await settle(300);
check('Ignoring tashkeel: خير finds خَيْرٌ, خير, ==خير==, *الخَيْرُ* and the second line (5 in this post)', (await count()) === '1 of 5', await count());
check('The scope switch appears for a carousel and defaults to this post', await p.getByTestId('find-scope-post').getAttribute('aria-checked') === 'true');
await p.getByTestId('find-scope-set').click(); await settle(300);
check('Whole carousel: 6 matches (the other slide adds خَيْرُ)', (await count()) === '1 of 6', await count());
await p.getByTestId('find-scope-post').click(); await settle(200);
await p.getByTestId('find-ignore-tashkeel').uncheck(); await settle(300);
check('Ignore tashkeel off: only the exact plain خير words count (3)', (await count()) === '1 of 3', await count());
await p.getByTestId('find-ignore-tashkeel').check(); await settle(300);

await p.getByTestId('find-next').click(); await settle(200);
check('Next moves to the second match and selects its element', (await count()) === '2 of 5' && (await p.evaluate(() => window.__studio.getState().selectedElementId)) === setup[0].el, await count());

// Replace one (the active one, the 2nd: خير plain)
await p.getByTestId('replace-input').fill('بِرّ'); await settle(200);
const u0 = await undoLen(0);
await p.getByTestId('find-replace').click(); await settle(400);
let t0 = await textOf(0);
check('Replace changes only the active match', t0 === 'هذا خَيْرٌ وذاك {accent|بِرّ} و ==خير== و *الخَيْرُ*\nسطر ثانٍ فيه خيرٌ', t0);
check('Replace is one undo step', (await undoLen(0)) === u0 + 1);
check('The counter drops to 4', (await count()).endsWith('of 4'), await count());

// Replace all in the whole set
const u1 = await undoLen(1), u2 = await undoLen(2), uA = await undoLen(0);
await p.getByTestId('find-scope-set').click(); await settle(200);
await p.getByTestId('find-replace-all').click(); await settle(500);
t0 = await textOf(0);
const t1 = await textOf(1), t2 = await textOf(2);
check('Replace all keeps every inline marker', t0 === 'هذا بِرّ وذاك {accent|بِرّ} و ==بِرّ== و *البِرّ*\nسطر ثانٍ فيه بِرّ', t0);
check('The matched word takes its tashkeel with it; untouched text keeps its own', t1 === 'بِرّ الكلامِ ما قَلَّ ودَلَّ' && t2 === 'لا شيء هنا', t1);
check('One undo step per changed post (none for the untouched slide)', (await undoLen(0)) === uA + 1 && (await undoLen(1)) === u1 + 1 && (await undoLen(2)) === u2);
check('Nothing left to find', (await count()) === 'No matches', await count());
check('A note says how many were replaced', (await p.getByTestId('find-note').innerText()).includes('5'), await p.getByTestId('find-note').innerText());

await p.screenshot({ path: path.join(SHOTS, 'find-replace-after.png') });
// undo restores the slide that was open before the replace
await p.evaluate(({ post }) => window.__studio.getState().selectPost(post), setup[1]); await settle(300);
await p.evaluate(() => window.__studio.getState().undo()); await settle(300);
check('Undo brings back the original text of that slide with its tashkeel', (await textOf(1)) === TEXTS[1], await textOf(1));

// the panel shows the original again for the screenshot; Esc closes
await p.getByTestId('find-input').fill('خير'); await settle(300);
await p.getByTestId('find-scope-set').click(); await settle(300);
await p.getByTestId('find-input').press('Enter'); await settle(500);
await p.screenshot({ path: path.join(SHOTS, 'find-replace-open.png') });
await p.getByTestId('find-input').press('Escape'); await settle(200);
check('Escape closes the panel', !(await p.getByTestId('find-panel').count()));

// Ctrl+K lists the action
await p.keyboard.press('Control+k'); await settle(300);
await p.getByTestId('palette-input').fill('find and replace'); await settle(300);
check('Ctrl+K lists "Find and replace text"', (await p.getByTestId('palette-item-a-find').count()) === 1);
await p.getByTestId('palette-item-a-find').click(); await settle(300);
check('That action opens the panel', await p.getByTestId('find-panel').isVisible());
await p.getByTestId('find-close').click();

check('No page errors', errors.length === 0, errors.join(' | '));

// clean up: move the posts this test made to _to_delete (never delete)
const trash = path.join(ROOT, '_to_delete', 'find-replace-test'); fs.mkdirSync(trash, { recursive: true });
for (const { post } of setup) { const f = path.join(DATA, 'posts', `${post}.json`); if (!postsBefore.has(post) && fs.existsSync(f)) fs.renameSync(f, path.join(trash, `${post}.json`)); }
await b.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
