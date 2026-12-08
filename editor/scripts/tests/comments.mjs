// Comments test (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8823 QABAS_DATA_DIR=/tmp/qabas-agentC CHROME_PATH=/usr/bin/google-chrome npm run test:comments
// With real clicks: the C key / Comment tool, a click on the post, an Arabic note, its numbered pin, a reply,
// resolve / reopen, a soft delete (kept in the file), one undo step per change, saved to disk and back after a reload,
// the pin following its element when the element is dragged, the same place after a format switch, no pins in the
// PNG export (pixels compared with and without comments) nor in QA, hide pins, the panel, and the Arabic interface.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// some top-bar and rail controls live in a menu now: open it (if it is not open yet), then hand back the control
const inMenu = async (pg, menu, id) => { const b = pg.getByTestId(menu); if ((await b.getAttribute('aria-expanded')) !== 'true') { await b.click(); await pg.waitForTimeout(150); } return id.startsWith('nav ') ? pg.locator(id) : pg.getByTestId(id); };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8823';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test makes posts: run it on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch (e) { console.warn('waiting:', e.message); } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const boot = async () => { await waitFor(() => p.evaluate(() => !!window.__studio), 60000); await p.waitForTimeout(1500); };
const setLang = (lang) => p.evaluate((lang) => { const v = JSON.parse(localStorage.getItem('qabas-lang') || '{"state":{"lang":"en"},"version":0}'); v.state.lang = lang; localStorage.setItem('qabas-lang', JSON.stringify(v)); }, lang);

await p.goto(STUDIO_URL, { waitUntil: 'load' });
await setLang('en'); await p.reload({ waitUntil: 'load' }); await boot();

const NOTE = 'كبّر عنوان البيت قليلًا، فهو صغير على الشاشة';
const REPLY = 'تم، جرّبتُ 96px';
const NOTE2 = 'Too close to the edge';

/** A fresh post with a headline at 50% / 30% and a paragraph at 50% / 60%. Returns its id. */
async function freshPost() {
  return p.evaluate(() => {
    const S = window.__studio;
    S.getState().newPost();
    const id = S.getState().currentPostId;
    const text = (o) => ({ rotation: 0, opacity: 1, fontSizeAuto: false, letterSpacing: 0, fontWeight: 400, textAlign: 'center', color: '#1a1a1a', fontFamily: '"Noto Naskh Arabic", serif', lineHeight: 1.48, ...o });
    const elements = [
      text({ id: 'cm-title', type: 'headline', x: 50, y: 30, width: 60, height: 10, zIndex: 10, text: 'العلم نور', fontSize: 80 }),
      text({ id: 'cm-body', type: 'paragraph', x: 50, y: 60, width: 60, height: 8, zIndex: 11, text: 'قال الإمام مالك رحمه الله', fontSize: 40 }),
    ];
    S.setState((s) => ({ posts: s.posts.map((q) => (q.id === id ? { ...q, title: 'Comments test', elements, stacks: [] } : q)) }));
    return id;
  });
}
const post = () => p.evaluate(() => window.__studio.getState().currentPost());
const undoLen = () => p.evaluate(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });
const canvasBox = () => p.locator('.studio-canvas').boundingBox();
/** The point of each pin (its bottom-left corner), in % of the canvas. */
const pins = () => p.evaluate(() => {
  const c = document.querySelector('.studio-canvas').getBoundingClientRect();
  return [...document.querySelectorAll('[data-testid="comment-pin"]')].map((n) => {
    const r = n.getBoundingClientRect();
    return { id: n.dataset.commentId, n: n.textContent, resolved: n.dataset.resolved === 'true', x: ((r.left - c.left) / c.width) * 100, y: ((r.bottom - c.top) / c.height) * 100 };
  });
});
const settleQA = () => waitFor(() => p.evaluate(() => window.__qaChecking === false), 10000);
const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;
const newestExport = () => {
  const dir = path.join(DATA, 'exports');
  return fs.readdirSync(dir).map((f) => path.join(dir, f)).sort((a, c) => fs.statSync(c).mtimeMs - fs.statSync(a).mtimeMs)[0];
};
async function exportPng() {
  await p.waitForTimeout(800); await settleQA();
  const dl = p.waitForEvent('download', { timeout: 30000 });
  await p.getByTestId('topbar-export').first().click();
  await dl; await p.waitForTimeout(800);
  return fs.readFileSync(newestExport()).toString('base64');
}
/** Pixels that differ between two PNGs (decoded in the page). */
const pixelDiff = (a, c) => p.evaluate(async ({ a, c }) => {
  const load = (b64) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `data:image/png;base64,${b64}`; });
  const [ia, ic] = await Promise.all([load(a), load(c)]);
  if (ia.width !== ic.width || ia.height !== ic.height) return { size: false, diff: -1 };
  const px = (img) => { const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height).data; };
  const da = px(ia), dc = px(ic);
  let diff = 0;
  for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - dc[i]) + Math.abs(da[i + 1] - dc[i + 1]) + Math.abs(da[i + 2] - dc[i + 2]) > 24) diff++;
  return { size: true, diff, w: ia.width, h: ia.height };
}, { a, c });

// 1. a clean post, exported before any comment (the reference pixels)
const postId = await freshPost(); await p.waitForTimeout(900);
const cleanPng = await exportPng();
const qaBefore = await p.evaluate(() => (window.__qa || []).length);

// 2. the C key turns the comment tool on (the catcher covers the post), Esc leaves it
await p.locator('body').click({ position: { x: 5, y: 450 } });
await p.keyboard.press('c'); await p.waitForTimeout(200);
check('C turns the comment tool on', await p.getByTestId('comment-catcher').isVisible() && (await p.getByTestId('comment-tool').getAttribute('aria-pressed')) === 'true');
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
check('Esc leaves the comment tool', (await p.getByTestId('comment-catcher').count()) === 0);

// 3. the Comment button, a click on the title, an Arabic note: a numbered pin appears there, pinned on the title
await p.getByTestId('comment-tool').click();
let cb = await canvasBox();
const at = { x: cb.x + cb.width * 0.56, y: cb.y + cb.height * 0.31 };
await p.mouse.click(at.x, at.y);
check('a click with the tool opens the note box', await p.getByTestId('comment-draft').isVisible());
const undo0 = await undoLen();
await p.getByTestId('comment-input').fill(NOTE);
check('typing a note makes no undo step', (await undoLen()) === undo0);
await p.getByTestId('comment-input').press('Enter'); await p.waitForTimeout(300);
let P = await post();
const c1 = P.comments?.[0];
check('the note is added to the post', P.comments?.length === 1 && c1.text === NOTE, JSON.stringify(c1 ?? null).slice(0, 120));
check('adding a note is one undo step', (await undoLen()) === undo0 + 1, `${undo0} → ${await undoLen()}`);
check('the note is pinned on the element under the click', c1?.elementId === 'cm-title');
check('the note box keeps Arabic in its own direction (dir=auto)', (await p.getByTestId('comment-text').locator('p').first().getAttribute('dir')) === 'auto');
let PIN = await pins();
check('a pin numbered 1 shows where the click was', PIN.length === 1 && PIN[0].n === '1' && near(PIN[0].x, 56, 1) && near(PIN[0].y, 31, 1), JSON.stringify(PIN));
check('the thread is open after posting', await p.getByTestId('comment-thread').isVisible());
await p.screenshot({ path: path.join(SHOTS, 'comments-thread.png') });

// 4. reply, resolve, reopen (one undo step each)
await p.getByTestId('comment-reply-input').fill(REPLY);
await p.getByTestId('comment-reply-input-send').click(); await p.waitForTimeout(200);
P = await post();
check('a reply is added with its time', P.comments[0].replies.length === 1 && P.comments[0].replies[0].text === REPLY && P.comments[0].replies[0].at > 0 && (await p.getByTestId('comment-reply').count()) === 1);
const u1 = await undoLen();
await p.getByTestId('comment-resolve').click(); await p.waitForTimeout(200);
P = await post(); PIN = await pins();
check('Resolve marks it resolved (pin dimmed)', P.comments[0].resolved === true && PIN[0]?.resolved === true && (await undoLen()) === u1 + 1);
await p.getByTestId('comment-reopen').click(); await p.waitForTimeout(200);
P = await post();
check('Reopen opens it again', !P.comments[0].resolved && (await pins())[0]?.resolved === false);
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
check('Esc closes the thread', (await p.getByTestId('comment-thread').count()) === 0);

// 5. a second note on the bare post (low left corner), not on any element
await p.mouse.click(cb.x + cb.width * 0.12, cb.y + cb.height * 0.85);
await p.getByTestId('comment-input').fill(NOTE2);
await p.getByTestId('comment-input-send').click(); await p.waitForTimeout(300);
P = await post();
check('a note on the bare post is not pinned on an element', P.comments.length === 2 && !P.comments[1].elementId);
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
check('Esc twice: thread closed, then the tool off', (await p.getByTestId('comment-catcher').count()) === 0 && (await p.getByTestId('comment-thread').count()) === 0);

// 6. pins are not elements: QA unchanged, no data-el-id in the comment layer
await p.waitForTimeout(500); await settleQA();
const qaAfter = await p.evaluate(() => (window.__qa || []).length);
check('QA does not see the pins', qaAfter === qaBefore && (await p.locator('[data-testid="comment-layer"] [data-el-id]').count()) === 0, `${qaBefore} → ${qaAfter} issue(s)`);

// 7. no pins in the PNG export: pixels the same as before the comments (a thread open too)
await p.getByTestId('comment-pin').first().click(); await p.waitForTimeout(200);
const withPng = await exportPng();
const d = await pixelDiff(cleanPng, withPng);
check('the PNG export has no pins (pixels as without comments)', d.size && d.diff === 0, `${d.diff} px differ of ${d.w}×${d.h}`);
check('the pins and the thread are still in the editor after the export', (await pins()).length === 2 && await p.getByTestId('comment-thread').isVisible());
await p.keyboard.press('Escape');

// 8. the pin follows its element when the element is dragged (real mouse drag)
const before = (await pins()).find((q) => q.n === '1');
cb = await canvasBox();
const body = await p.locator('[data-el-id="cm-title"]').boundingBox();
await p.mouse.move(body.x + body.width * 0.3, body.y + body.height / 2);
await p.mouse.down();
await p.mouse.move(body.x + body.width * 0.3 + 40, body.y + body.height / 2 + 60, { steps: 8 });
await p.mouse.up(); await p.waitForTimeout(400);
P = await post();
const title = P.elements.find((e) => e.id === 'cm-title');
const afterDrag = (await pins()).find((q) => q.n === '1');
const moved = { x: title.x - 50, y: title.y - 30 };
check('the title was dragged', Math.abs(moved.x) > 1 || Math.abs(moved.y) > 1, `moved ${moved.x.toFixed(1)}%, ${moved.y.toFixed(1)}%`);
check('its pin moved with it', near(afterDrag.x - before.x, moved.x, 0.8) && near(afterDrag.y - before.y, moved.y, 0.8), `pin Δ ${(afterDrag.x - before.x).toFixed(1)}%, ${(afterDrag.y - before.y).toFixed(1)}%`);
const lone = (await pins()).find((q) => q.n === '2');
check('the note on the bare post stayed', near(lone.x, 12, 1) && near(lone.y, 85, 1));

// 9. a format switch keeps the pins in place (% of the canvas)
const pre = await pins();
await p.evaluate(() => window.__studio.getState().setFormat('story')); await p.waitForTimeout(700);
const post9 = await pins();
check('a format switch keeps every pin in place', pre.length === 2 && pre.every((q) => { const o = post9.find((r) => r.id === q.id); return o && near(o.x, q.x) && near(o.y, q.y); }), JSON.stringify(post9.map((q) => [q.n, q.x.toFixed(1), q.y.toFixed(1)])));
await p.evaluate(() => window.__studio.getState().setFormat('feed')); await p.waitForTimeout(500);

// 10. the panel lists the comments; hide pins; a row opens its thread
await (await inMenu(p, 'rail-more', 'nav button[aria-label="Comments"]')).click(); await p.waitForTimeout(300);
check('the Comments panel lists the open notes', (await p.getByTestId('comment-row').count()) === 2);
await p.getByTestId('comments-hide').click(); await p.waitForTimeout(200);
check('Hide pins hides every pin', (await p.getByTestId('comment-pin').count()) === 0);
await p.getByTestId('comments-hide').click(); await p.waitForTimeout(200);
check('Show pins brings them back', (await p.getByTestId('comment-pin').count()) === 2);
await p.getByTestId('comment-row').nth(1).click(); await p.waitForTimeout(200);
check('a row in the panel opens its thread', (await p.getByTestId('comment-text').textContent()).includes(NOTE2));

// 11. soft delete: gone from the editor, kept in the post, the other pin keeps its number
const u2 = await undoLen();
await p.getByTestId('comment-delete').click(); await p.waitForTimeout(300);
P = await post(); PIN = await pins();
check('Delete hides the note but keeps it in the post', P.comments.length === 2 && P.comments[1].deleted === true && PIN.length === 1 && PIN[0].n === '1', JSON.stringify(PIN.map((q) => q.n)));
check('deleting is one undo step', (await undoLen()) === u2 + 1);
await p.evaluate(() => window.__studio.getState().undo()); await p.waitForTimeout(200);
check('Undo brings the deleted note back', (await pins()).length === 2);
await p.evaluate(() => window.__studio.getState().redo()); await p.waitForTimeout(200);
check('Redo deletes it again', (await pins()).length === 1);
await p.getByTestId('comments-tab-resolved').click(); await p.waitForTimeout(150);
check('Resolved tab: none resolved', (await p.getByTestId('comments-empty').count()) === 1);
await p.getByTestId('comments-tab-open').click();

// 12. agent API: list_comments (read-only)
const agentList = await p.evaluate(async () => {
  const r = await fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'list_comments', args: { status: 'open' }, page: window.__agentPage }) });
  return r.ok ? r.json() : { status: r.status, text: await r.text() };
});
const got = agentList?.result?.comments;
check('agent list_comments returns the open note', Array.isArray(got) && got.length === 1 && got[0].text === NOTE && got[0].replies.length === 1 && got[0].elementId === 'cm-title', JSON.stringify(agentList).slice(0, 160));

// 13. saved to disk, and back after a reload
const file = path.join(DATA, 'posts', `${postId}.json`);
const onDisk = await waitFor(async () => { const j = JSON.parse(fs.readFileSync(file, 'utf8')); return j.comments?.length === 2 && j.comments[1].deleted === true && j.comments[0].replies.length === 1; }, 10000);
check('the comments are saved in the post file', onDisk, file);
await p.reload({ waitUntil: 'load' }); await boot();
await p.evaluate((id) => window.__studio.getState().selectPost(id), postId); await p.waitForTimeout(800);
PIN = await pins();
P = await post();
const t13 = P.elements.find((e) => e.id === 'cm-title'), c13 = P.comments[0];
check('after a reload the pin is back on its element', PIN.length === 1 && PIN[0].n === '1' && near(PIN[0].x, t13.x + c13.dx) && near(PIN[0].y, t13.y + c13.dy), JSON.stringify(PIN));

// 14. the Arabic interface
await setLang('ar'); await p.reload({ waitUntil: 'load' }); await boot();
await p.evaluate((id) => { const S = window.__studio.getState(); S.selectPost(id); S.setLeftDock('comments'); }, postId); await p.waitForTimeout(800);
const arPanel = await p.getByTestId('comments-panel').textContent();
await p.getByTestId('comment-pin').first().click(); await p.waitForTimeout(200);
const arThread = await p.getByTestId('comment-thread').textContent();
check('Arabic interface: the panel and thread speak Arabic', /التعليقات/.test(arPanel) && /إخفاء الدبابيس/.test(arPanel) && /تم الحل|أعد فتحه/.test(arThread) && /حذف/.test(arThread), `${arPanel.slice(0, 40)} | ${arThread.slice(0, 50)}`);
check('Arabic interface: the thread card is right-to-left', (await p.getByTestId('comment-thread').getAttribute('dir')) === 'rtl');
await p.screenshot({ path: path.join(SHOTS, 'comments-arabic.png') });
await setLang('en');

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await b.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
