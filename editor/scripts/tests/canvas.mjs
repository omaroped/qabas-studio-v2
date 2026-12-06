// Canvas test (run with the studio open: `npm run test:canvas`)
// Edge cases of the canvas itself: box-select whose mouse release never arrives, a touch-and-hold on an
// element that goes away, snap guide lines at Fit zoom, and a drag that still snaps and undoes in one step.
// The posts it makes are moved to data/_to_delete/ at the end. Nothing is exported (no downloads).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8765';
const SHOTS = path.join(DATA, 'test-shots', 'canvas');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
function check(step, ok, detail = '') { results.push({ step, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true, acceptDownloads: false });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
const waitFor = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not ready yet */ } await p.waitForTimeout(150); } return false; };
await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 20000);
await p.waitForTimeout(800);
// fresh posts of its own, so Omar's posts are never touched
const made = [];
const newPost = async () => { const id = await p.evaluate(() => window.__studio.getState().newPost('hairline-classic', 'feed')); made.push(id); await p.waitForTimeout(1200); return id; };
const other = await newPost();
const main = await newPost();
const S = (fn, arg) => p.evaluate(fn, arg);
const selection = () => S(() => { const s = window.__studio.getState(); return s.selectedElementIds.length ? s.selectedElementIds : (s.selectedElementId ? [s.selectedElementId] : []); });
const cv = await p.locator('.studio-canvas').boundingBox();

// ── box-select: the release is lost (window lost focus mid-drag) → the next move with no button ends the box ──
await S(() => window.__studio.getState().selectElement(null));
const sx = cv.x - 14, sy = cv.y + 6; // the grey workspace just left of the paper, near its top
await p.mouse.move(sx, sy); await p.mouse.down();
for (let i = 1; i <= 10; i++) await p.mouse.move(sx + (cv.width * 0.6 * i) / 10, sy + (cv.height * 0.5 * i) / 10);
const boxed = await selection();
const shownWhileDragging = await p.getByTestId('marquee').count();
// no pointerup: a move with buttons = 0, as when the button was let go while another window had the focus
await S(([x, y]) => window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, buttons: 0, pointerType: 'mouse', bubbles: true })), [sx + cv.width * 0.6, sy + cv.height * 0.5]);
await p.waitForTimeout(150);
const goneAfter = await p.getByTestId('marquee').count();
// a later move over the rest of the paper, still with no button, must not change the selection
await S(([x, y]) => window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, buttons: 0, pointerType: 'mouse', bubbles: true })), [cv.x + cv.width - 4, cv.y + cv.height - 4]);
await p.waitForTimeout(150);
const after = await selection();
check('Box-select picks the elements it touches while the button is down', shownWhileDragging === 1 && boxed.length > 0, `${boxed.length} selected`);
check('Box-select ends at the first move with no button down (a lost release does not keep selecting)',
  goneAfter === 0 && JSON.stringify(after) === JSON.stringify(boxed), `marquee ${goneAfter}, selection ${boxed.length} → ${after.length}`);
await p.mouse.up();

// ── touch-and-hold on an element, then the post changes before 500 ms: no context menu for the gone element ──
await S(() => { const s = window.__studio.getState(); s.selectElement(null); s.setContextMenu(null); });
const cdp = await ctx.newCDPSession(p);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
const verseBox = await p.locator('.canvas-el[data-el-type="verse"]').first().boundingBox();
const vx = verseBox.x + verseBox.width / 2, vy = verseBox.y + verseBox.height / 2;
await touch('touchStart', [[vx, vy]]);
await p.waitForTimeout(120);
await S((id) => window.__studio.getState().selectPost(id), other);
await p.waitForTimeout(800);
await touch('touchEnd', []);
const menuAfterSwitch = await S(() => window.__studio.getState().contextMenu);
check('Touch-and-hold, then another post opens before the menu: no menu for the element that went away', menuAfterSwitch === null, JSON.stringify(menuAfterSwitch));
// the same hold, left alone, still opens the menu
await S((id) => window.__studio.getState().selectPost(id), main);
await p.waitForTimeout(1200);
const vb2 = await p.locator('.canvas-el[data-el-type="verse"]').first().boundingBox();
await touch('touchStart', [[vb2.x + vb2.width / 2, vb2.y + vb2.height / 2]]);
await p.waitForTimeout(800);
await touch('touchEnd', []);
const menu = await S(() => window.__studio.getState().contextMenu);
check('Touch-and-hold still opens the context menu', !!menu, JSON.stringify(menu));
await S(() => window.__studio.getState().setContextMenu(null));
await p.waitForTimeout(200);

// ── mouse drag: snaps, shows guides 1px on screen at Fit zoom, and is one undo step ──
await S(() => window.__studio.getState().setZoomMode('fit'));
await p.waitForTimeout(300);
const scale = Number(await p.getByTestId('canvas-workspace').getAttribute('data-scale'));
const verse = p.locator('.canvas-el[data-el-type="verse"]').first();
const vid = await verse.getAttribute('data-el-id');
const x0 = await S((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id).x, vid);
const undoBefore = await S(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });
const vb3 = await verse.boundingBox();
const mx = vb3.x + vb3.width / 2, my = vb3.y + vb3.height / 2;
await p.mouse.move(mx, my); await p.mouse.down();
for (let i = 1; i <= 12; i++) await p.mouse.move(mx + i * 0.5, my + i * 3);
await p.waitForTimeout(200);
const line = await S(() => { const g = document.querySelector('.guide-line'); if (!g) return null; const r = g.getBoundingClientRect(); return g.classList.contains('h') ? r.height : r.width; });
await p.screenshot({ path: `${SHOTS}/01-drag-guides.png`, clip: { x: cv.x - 10, y: cv.y - 10, width: cv.width + 20, height: cv.height + 20 } });
await p.mouse.up();
await p.waitForTimeout(300);
const x1 = await S((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id).x, vid);
const undoAfter = await S(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });
check('Dragging the bayt a little sideways keeps it snapped to the centre', Math.abs(x1 - x0) < 0.01, `x ${x0.toFixed(2)} → ${x1.toFixed(2)}`);
check('Snap guide lines are 1px on screen at Fit zoom', line != null && Math.abs(line - 1) < 0.05, `scale ${scale}, line ${line?.toFixed(3)} px`);
check('The drag is one undo step', undoAfter === undoBefore + 1, `${undoBefore} → ${undoAfter}`);
const y1 = await S((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id).y, vid);
await S(() => window.__studio.getState().undo());
await p.waitForTimeout(200);
const yUndo = await S((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id).y, vid);
check('Undo puts the bayt back where the drag started', Math.abs(yUndo - y1) > 0.5, `y ${y1.toFixed(2)} → ${yUndo.toFixed(2)}`);

check('No JavaScript errors', errors.length === 0, errors.slice(0, 2).join(' | '));

// tidy: the posts this test made go to data/_to_delete/ (moved, never deleted)
for (const id of made) await fetch(`${STUDIO_URL}/api/posts/${id}`, { method: 'DELETE' });
await p.evaluate((ids) => { const s = window.__studio.getState(); for (const id of ids) s.deletePost(id); }, made);
console.log(`   moved ${made.length} test posts to data/_to_delete/`);

fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
