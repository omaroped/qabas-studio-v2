// Pan and zoom test (run with the studio open: `npm run test:pan-zoom`)
// Space + drag and middle-button drag pan the view without touching the elements; Shift + wheel scrolls sideways;
// + / − zoom in even steps up to 3200%, Shift+0 = 100%, Shift+1 = fit; the pixel grid shows from 800% and is
// editor-only; none of the keys fire while typing in a text.
// The post it makes is moved to data/_to_delete/ at the end. Nothing is exported (no downloads).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8765';
const SHOTS = path.join(DATA, 'test-shots', 'pan-zoom');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
function check(step, ok, detail = '') { results.push({ step, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: false });
await ctx.addInitScript(() => { try { localStorage.setItem('qabas-welcome-off', '1'); } catch (e) { console.warn('welcome flag not stored', e); } });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
const waitFor = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not ready yet */ } await p.waitForTimeout(150); } return false; };
await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 20000);
await p.waitForTimeout(800);
// a fresh post of its own, so Omar's posts are never touched
const made = [];
const newPost = async () => { const id = await p.evaluate(() => window.__studio.getState().newPost('hairline-classic', 'feed')); made.push(id); await p.waitForTimeout(1200); return id; };
await newPost();
const S = (fn, arg) => p.evaluate(fn, arg);
const ws = p.getByTestId('canvas-workspace');
const scaleNow = async () => Number(await ws.getAttribute('data-scale'));
const scroll = () => S(() => { const c = document.querySelector('.studio-canvas-scroll'); return { x: c.scrollLeft, y: c.scrollTop }; });
const panAttr = () => ws.getAttribute('data-pan');
const selection = () => S(() => { const s = window.__studio.getState(); return s.selectedElementIds.length ? s.selectedElementIds : (s.selectedElementId ? [s.selectedElementId] : []); });
const places = () => S(() => JSON.stringify(window.__studio.getState().currentPost().elements.map((e) => [e.id, e.x, e.y, e.width, e.height])));
const key = async (k) => { await p.keyboard.press(k); await p.waitForTimeout(120); };
const near = (a, b, tol = 0.002) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

await S(() => { const s = window.__studio.getState(); s.setZoomMode('fit'); s.selectElement(null); });
await p.waitForTimeout(300);
const box = await ws.boundingBox();
const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
await p.mouse.move(cx, cy);
const fitScale = await scaleNow();

// ── zoom keys ──
await key('=');
const s1 = await scaleNow();
await key('+');
const s2 = await scaleNow();
check('= and + each zoom in by one even step (×1.25)', near(s1, fitScale * 1.25) && near(s2, fitScale * 1.25 * 1.25), `${fitScale} → ${s1} → ${s2}`);
await key('-');
const s3 = await scaleNow();
check('− zooms out by the same step', near(s3, s1), `${s2} → ${s3}`);
await key('Shift+Digit0');
check('Shift+0 shows the post at 100%', (await scaleNow()) === 1, `scale ${await scaleNow()}`);
await key('Shift+Digit1');
check('Shift+1 fits the post in the window again', near(await scaleNow(), fitScale), `scale ${await scaleNow()} (fit ${fitScale})`);

// ── pixel grid: from 800%, an overlay only ──
await key('Shift+Digit0');
for (let i = 0; i < 9; i++) await key('='); // 1.25^9 = 7.45
const below = await scaleNow(), gridBelow = await p.getByTestId('pixel-grid').count();
await key('='); // 9.31
const above = await scaleNow(), gridAbove = await p.getByTestId('pixel-grid').count();
check('The pixel grid is hidden under 800% and shown from 800%', below < 8 && gridBelow === 0 && above >= 8 && gridAbove === 1, `${Math.round(below * 100)}%: ${gridBelow}, ${Math.round(above * 100)}%: ${gridAbove}`);
const grid = await S(() => {
  const g = document.querySelector('[data-testid="pixel-grid"]'), cs = getComputedStyle(g), cv = document.querySelector('.studio-canvas');
  return { pe: cs.pointerEvents, size: cs.backgroundSize, kids: g.childElementCount, editorOnly: !!g.closest('[data-editor-only]'), w: g.offsetWidth, h: g.offsetHeight, cw: cv.offsetWidth, ch: cv.offsetHeight };
});
check('The grid is one element with a 1px repeating background, covers the post, and takes no clicks',
  grid.pe === 'none' && grid.size === '1px 1px, 1px 1px' && grid.kids === 0 && grid.w === grid.cw && grid.h === grid.ch, JSON.stringify(grid));
check('The grid sits in the editor-only overlay (the export leaves that out)', grid.editorOnly);
await p.screenshot({ path: `${SHOTS}/01-pixel-grid-931.png` });
for (let i = 0; i < 12; i++) await key('=');
check('Zoom stops at 3200%', (await scaleNow()) === 32, `scale ${await scaleNow()}`);
await p.waitForTimeout(400);
await p.screenshot({ path: `${SHOTS}/02-pixel-grid-3200.png` });
// one grid cell on screen = one export pixel = 32 screen px at 3200%
const cell = await S(() => document.querySelector('.studio-canvas').getBoundingClientRect().width / document.querySelector('.studio-canvas').offsetWidth);
check('At 3200% one export pixel is 32 screen pixels', near(cell, 32), `${cell}`);

// ── pan: Space + drag, starting on an element ──
await key('Shift+Digit0');
for (let i = 0; i < 4; i++) await key('='); // 244%: the post is larger than the view
await S(() => window.__studio.getState().selectElement(null));
await p.waitForTimeout(300);
const spot = await S(() => {
  const w = document.querySelector('.studio-canvas-scroll').getBoundingClientRect();
  for (const el of document.querySelectorAll('.canvas-el')) {
    const r = el.getBoundingClientRect();
    const x0 = Math.max(r.left, w.left + 150), x1 = Math.min(r.right, w.right - 150), y0 = Math.max(r.top, w.top + 150), y1 = Math.min(r.bottom, w.bottom - 150);
    if (x1 - x0 < 8 || y1 - y0 < 8) continue;
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    if (document.elementFromPoint(x, y)?.closest('.canvas-el') === el) return { x, y };
  }
  return null;
});
check('An element is under the pointer for the pan tests', !!spot, JSON.stringify(spot));
const at = spot ?? { x: cx, y: cy };
const before = await places(), sc0 = await scroll();
await p.mouse.move(at.x, at.y);
await p.keyboard.down('Space');
await p.waitForTimeout(120);
const ready = await panAttr();
const cursorReady = await S(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [at.x, at.y]);
await p.mouse.down();
for (let i = 1; i <= 10; i++) await p.mouse.move(at.x - i * 12, at.y - i * 8);
await p.waitForTimeout(120);
const dragging = await panAttr();
const cursorDrag = await S(() => getComputedStyle(document.querySelector('.studio-canvas-scroll')).cursor);
const sc1 = await scroll();
await p.mouse.up();
await p.keyboard.up('Space');
await p.waitForTimeout(150);
check('Holding Space shows the grab hand, dragging shows the grabbing hand, letting go clears both',
  ready === 'ready' && cursorReady === 'grab' && dragging === 'dragging' && cursorDrag === 'grabbing' && (await panAttr()) === null, `${ready}/${cursorReady} → ${dragging}/${cursorDrag} → ${await panAttr()}`);
check('Space + drag pans the view by the drag distance', Math.abs(sc1.x - sc0.x - 120) <= 1 && Math.abs(sc1.y - sc0.y - 80) <= 1, `scroll ${sc0.x},${sc0.y} → ${sc1.x},${sc1.y}`);
check('Space + drag on an element does not select or move it, and draws no box-select', (await selection()).length === 0 && (await places()) === before && (await p.getByTestId('marquee').count()) === 0, `${(await selection()).length} selected`);
check('Space did not scroll the page', (await S(() => window.scrollY + document.documentElement.scrollTop)) === 0);
// without Space the same drag still moves the element (the old behaviour is intact)
await p.mouse.move(at.x, at.y);
await p.waitForTimeout(100);
const hit = await S(([x, y]) => document.elementFromPoint(x, y)?.closest('.canvas-el')?.getAttribute('data-el-id') ?? null, [at.x, at.y]);
await p.mouse.down();
await p.mouse.up();
await p.waitForTimeout(150);
check('A plain click still selects the element', hit !== null && (await selection()).includes(hit), `${hit}`);

// ── pan: middle mouse button ──
await S(() => window.__studio.getState().selectElement(null));
const sc2 = await scroll();
await p.mouse.move(at.x, at.y);
await p.mouse.down({ button: 'middle' });
for (let i = 1; i <= 10; i++) await p.mouse.move(at.x + i * 6, at.y + i * 5);
const sc3 = await scroll();
await p.mouse.up({ button: 'middle' });
await p.waitForTimeout(150);
check('Middle-button drag pans the view', Math.abs(sc3.x - sc2.x + 60) <= 1 && Math.abs(sc3.y - sc2.y + 50) <= 1, `scroll ${sc2.x},${sc2.y} → ${sc3.x},${sc3.y}`);
check('Middle-button drag does not select or move anything', (await selection()).length === 0 && (await places()) === before && (await panAttr()) === null);

// ── Shift + wheel scrolls sideways ──
const sc4 = await scroll();
await p.keyboard.down('Shift');
await p.mouse.wheel(0, 120);
await p.waitForTimeout(250);
await p.keyboard.up('Shift');
const sc5 = await scroll();
check('Shift + wheel scrolls sideways, not down', sc5.x - sc4.x >= 100 && sc5.y === sc4.y, `scroll ${sc4.x},${sc4.y} → ${sc5.x},${sc5.y}`);
await p.mouse.wheel(0, 120);
await p.waitForTimeout(250);
const sc6 = await scroll();
check('A plain wheel still scrolls down', sc6.y - sc5.y >= 100 && sc6.x === sc5.x, `scroll ${sc5.x},${sc5.y} → ${sc6.x},${sc6.y}`);

// ── none of it while typing ──
await key('Shift+Digit1');
await p.waitForTimeout(300);
const verse = p.locator('.canvas-el[data-el-type="verse"]').first();
const vid = await verse.getAttribute('data-el-id');
await S((id) => window.__studio.getState().selectElement(id), vid);
await p.waitForTimeout(200);
await key('5');
const opacity = await S((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id).opacity, vid);
check('Plain digits are still the opacity keys (5 = 50%)', opacity === 0.5, `opacity ${opacity}`);
await key('Shift+Digit0');
const opacityAfter = await S((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id).opacity, vid);
check('Shift+0 zooms and leaves the opacity alone', opacityAfter === 0.5 && (await scaleNow()) === 1, `opacity ${opacityAfter}, scale ${await scaleNow()}`);
await key('Shift+Digit1');
await key('Enter'); // edit the text in place
await p.waitForTimeout(300);
const typing = await S(() => !!document.activeElement?.isContentEditable);
const textBefore = await S(() => document.activeElement?.textContent ?? '');
const sBefore = await scaleNow();
await p.keyboard.type('+-= ');
await p.keyboard.down('Space');
await p.waitForTimeout(120);
const panWhileTyping = await panAttr();
await p.keyboard.up('Space');
await key('Shift+Digit0');
const textAfter = await S(() => document.activeElement?.textContent ?? '');
check('While typing in a text, + − = Space and Shift+0 are typed, not taken', typing && (await scaleNow()) === sBefore && panWhileTyping === null && textAfter.length >= textBefore.length + 5,
  `editing ${typing}, scale ${sBefore} → ${await scaleNow()}, pan ${panWhileTyping}, text +${textAfter.length - textBefore.length} chars`);
await key('Escape');

// ── the shortcut list names the new keys ──
await S(() => window.__studio.getState().setShowShortcuts(true));
await p.waitForTimeout(250);
const listed = await S(() => document.body.innerText);
check('The shortcuts overlay lists the pan and zoom keys', ['Space + drag', 'Shift + wheel', '+ / −', 'Shift + 0', 'Shift + 1'].every((k) => listed.includes(k)));
await S(() => window.__studio.getState().setShowShortcuts(false));

check('No JavaScript errors', errors.length === 0, errors.slice(0, 2).join(' | '));

// tidy: the post this test made goes to data/_to_delete/ (moved, never deleted)
for (const id of made) await fetch(`${STUDIO_URL}/api/posts/${id}`, { method: 'DELETE' });
await p.evaluate((ids) => { const s = window.__studio.getState(); for (const id of ids) s.deletePost(id); }, made);
console.log(`   moved ${made.length} test posts to data/_to_delete/`);

fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
