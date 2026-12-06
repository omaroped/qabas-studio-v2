// Track B test (run with the studio open: `npm run test:track-b`)
// Touch and phone: a 375×812 touch phone and a 1440×900 desktop, driven like a user.
// Fingers are sent through the Chrome DevTools protocol (real touch events: tap, drag, pinch, long-press).
// The post it makes is moved to data/_to_delete/ at the end. Nothing is exported (no downloads).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8765';
const SHOTS = path.join(DATA, 'test-shots', 'track-b');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
function check(step, ok, detail = '') { results.push({ step, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const made = [];

async function open(ctxOpts) {
  const ctx = await b.newContext({ ...ctxOpts, acceptDownloads: false });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  const waitFor = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not ready yet */ } await p.waitForTimeout(150); } return false; };
  await p.goto(STUDIO_URL, { waitUntil: 'load' });
  await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 20000);
  await p.waitForTimeout(800);
  // a fresh post of its own, so Omar's posts are never touched
  const id = await p.evaluate(() => window.__studio.getState().newPost('hairline-classic'));
  made.push(id);
  await p.waitForTimeout(800);
  return { ctx, p, errors, waitFor };
}

const state = (p) => p.evaluate(() => { const s = window.__studio.getState(); return { sel: s.selectedElement(), post: s.currentPost() }; });
const el = (p, id) => p.evaluate((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id), id);
const scaleOf = (p) => p.locator('.studio-canvas-workspace').getAttribute('data-scale').then(Number);
const centre = async (loc) => { const r = await loc.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r }; };

// ───────────── phone ─────────────
{
  const { ctx, p, errors, waitFor } = await open({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const drag = async (from, to, steps = 12, beforeEnd) => {
    await touch('touchStart', [from]);
    for (let i = 1; i <= steps; i++) { await touch('touchMove', [[from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps]]); await p.waitForTimeout(16); }
    if (beforeEnd) await beforeEnd();
    await touch('touchEnd', []);
  };

  check('Phone: trimmed top bar (Undo · Redo · title · Export) and the bottom bar show; desktop tools are hidden',
    await p.getByTestId('phone-topbar').isVisible() && await p.getByTestId('mobile-bar').isVisible() && !(await p.locator('.studio-inspector').isVisible()),
    `bar=${await p.getByTestId('mobile-bar').getAttribute('data-kind')}`);
  const noneIds = await p.getByTestId('mobile-bar').locator('button, label').evaluateAll((els) => els.map((e) => e.dataset.testid.replace('mbar-', '')));
  check('Phone: nothing selected → Add text · Add image · Style · Posts (Export stays in the top bar, offered once)',
    (await p.getByTestId('mobile-bar').getAttribute('data-kind')) === 'none' && noneIds.join(',') === 'add-text,add-image,style,posts'
      && await p.getByTestId('mbar-add-text').isVisible() && await p.getByTestId('mbar-posts').isVisible()
      && await p.getByTestId('topbar-export').isVisible() && (await p.getByTestId('mbar-export').count()) === 0,
    noneIds.join(','));
  await p.screenshot({ path: `${SHOTS}/phone-01-empty.png` });
  await p.getByTestId('mbar-posts').tap(); await p.waitForTimeout(350);
  const postsOk = await p.getByTestId('sheet-posts').isVisible();
  await p.getByTestId('sheet-close').tap(); await p.waitForTimeout(300);
  check('Posts button opens the Posts sheet and × closes it', postsOk && !(await p.getByTestId('sheet-posts').isVisible()));

  // tap selects without moving
  const verse = p.locator('[data-el-type="verse"]').first();
  const vid = await verse.getAttribute('data-el-id');
  const v0 = await el(p, vid);
  const c = await centre(verse);
  await p.touchscreen.tap(c.x, c.y); await p.waitForTimeout(450);
  const v1 = await el(p, vid);
  const s1 = await state(p);
  check('Tap selects the bayt and does not move it', s1.sel?.id === vid && v1.x === v0.x && v1.y === v0.y, `x ${v0.x}→${v1.x}, y ${v0.y}→${v1.y}`);

  // the bar follows the selection; every button sits inside the screen and is finger-sized
  const kind = await p.getByTestId('mobile-bar').getAttribute('data-kind');
  const btns = await p.getByTestId('mobile-bar').locator('button, label').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.testid, l: r.left, r: r.right, h: r.height, w: r.width }; }));
  const ids = btns.map((x) => x.id.replace('mbar-', ''));
  check('Text selected → bar shows Font · Size · Colour · Align · Layer · Lock · More, all on screen and ≥44px',
    kind === 'text' && ids.join(',') === 'font,size,colour,align,layer,lock,more' && btns.every((x) => x.l >= 0 && x.r <= 375 && x.h >= 44 && x.w >= 44),
    ids.join(','));
  // handles are finger-sized on touch
  const hit = await p.locator('[data-handle]').first().boundingBox();
  check('Selection handles have a ≥44px touch area', hit && hit.width >= 43.5 && hit.height >= 43.5, hit ? `${hit.width.toFixed(0)}×${hit.height.toFixed(0)}` : 'no handle');

  // a sheet opens, changes the element, and closes on a tap outside
  await p.getByTestId('mbar-size').tap(); await p.waitForTimeout(350);
  const sheetOpen = await p.getByTestId('sheet-size').isVisible();
  const fs0 = (await el(p, vid)).fontSize;
  await p.getByTestId('size-plus').tap(); await p.waitForTimeout(200);
  const fs1 = (await el(p, vid)).fontSize;
  await p.screenshot({ path: `${SHOTS}/phone-02-size-sheet.png` });
  await p.touchscreen.tap(187, 40); await p.waitForTimeout(350);
  check('Size sheet opens, + makes the text bigger, a tap outside closes it', sheetOpen && fs1 === Math.min(300, Math.round(fs0) + 2) && !(await p.getByTestId('sheet-size').isVisible()), `${fs0}→${fs1}`);
  check('Closing the sheet with a tap outside keeps the selection', (await state(p)).sel?.id === vid);

  // swipe down on the sheet's top strip closes it
  await p.getByTestId('mbar-align').tap(); await p.waitForTimeout(350);
  const a0 = await p.getByTestId('sheet-align').isVisible();
  await p.getByTestId('align-left').tap(); await p.waitForTimeout(150);
  const aligned = (await el(p, vid)).textAlign === 'left';
  const hd = await centre(p.getByTestId('sheet-handle'));
  await drag([hd.x - 60, hd.y], [hd.x - 60, hd.y + 200], 10);
  await p.waitForTimeout(350);
  check('Align sheet sets the alignment; a swipe down closes it', a0 && aligned && !(await p.getByTestId('sheet-align').isVisible()));

  // the font sheet holds the font picker; its list opens inside the sheet
  await p.getByTestId('mbar-font').tap(); await p.waitForTimeout(350);
  await p.getByTestId('sheet-font-picker').tap(); await p.waitForTimeout(600);
  await p.screenshot({ path: `${SHOTS}/phone-07-font-sheet.png` });
  const fontOk = await p.getByTestId('sheet-font').isVisible();
  await p.getByTestId('sheet-close').tap(); await p.waitForTimeout(300);
  check('Font sheet opens with the font picker and closes with ×', fontOk && !(await p.getByTestId('sheet-font').isVisible()));

  // the phone "More" in the top bar holds the rest of the desktop tools
  await p.getByTestId('phone-more').tap(); await p.waitForTimeout(350);
  const menuOk = await p.getByTestId('phone-menu').isVisible() && await p.getByTestId('menu-posts').isVisible();
  await p.screenshot({ path: `${SHOTS}/phone-06-more-menu.png` });
  await p.getByTestId('menu-layers').tap(); await p.waitForTimeout(350);
  const layersOk = await p.getByTestId('sheet-layers').isVisible();
  await p.getByTestId('sheet-close').tap(); await p.waitForTimeout(300);
  check('Top-bar More opens the menu sheet; its Layers button opens the layers panel as a sheet', menuOk && layersOk && !(await p.getByTestId('sheet-layers').isVisible()));

  // double-tap = edit text with the keyboard (focused editor), amber "editing" outline
  const c2 = await centre(verse);
  await p.touchscreen.tap(c2.x, c2.y); await p.waitForTimeout(90); await p.touchscreen.tap(c2.x, c2.y);
  const editing = await waitFor(() => p.evaluate((id) => { const w = document.querySelector(`[data-el-id="${id}"]`); return w?.hasAttribute('data-editing-el') && w.contains(document.activeElement) && document.activeElement.isContentEditable; }, vid), 3000);
  const outline = await p.evaluate((id) => getComputedStyle(document.querySelector(`[data-el-id="${id}"]`)).outlineColor, vid);
  await p.screenshot({ path: `${SHOTS}/phone-03-editing.png` });
  check('Double-tap opens the text for editing (editor focused, so the keyboard opens) with its own outline', editing && outline === 'rgb(245, 158, 11)' && await p.getByTestId('editing-label').isVisible(), outline);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  // pinch zoom — with nothing selected: two fingers on the selected element scale and turn it instead (canvas-interaction checks that)
  await p.evaluate(() => window.__studio.getState().selectElement(null)); await p.waitForTimeout(200);
  const z0 = await scaleOf(p);
  const ws = await p.locator('.studio-canvas-workspace').boundingBox();
  // fingers off the selected bayt: two fingers on the selected element scale it instead of zooming
  const vb = await verse.boundingBox();
  const my = Math.max(ws.y + ws.height / 2, vb.y + vb.height + 40), mx = ws.x + ws.width / 2;
  await touch('touchStart', [[mx - 40, my], [mx + 40, my]]);
  for (let i = 1; i <= 10; i++) { await touch('touchMove', [[mx - 40 - i * 8, my], [mx + 40 + i * 8, my]]); await p.waitForTimeout(16); }
  await touch('touchEnd', []); await p.waitForTimeout(300);
  const z1 = await scaleOf(p);
  const vAfterPinch = await el(p, vid);
  check('Two-finger pinch zooms in (and moves nothing)', z1 > z0 * 1.5 && vAfterPinch.x === v1.x && vAfterPinch.y === v1.y, `${z0.toFixed(3)} → ${z1.toFixed(3)}`);
  // double-tap on the empty canvas = fit again
  const wsr = await p.locator('.studio-canvas-workspace').boundingBox();
  // an empty spot ≥30px from every element and handle: on a touch phone Chrome moves a tap onto a nearby element
  const emptyPt = await p.evaluate(() => {
    const ws = document.querySelector('.studio-canvas-workspace').getBoundingClientRect();
    const rects = [...document.querySelectorAll('.canvas-el, [data-handle]')].map((e) => e.getBoundingClientRect());
    const clear = (x, y) => rects.every((r) => x < r.left - 30 || x > r.right + 30 || y < r.top - 30 || y > r.bottom + 30);
    for (let y = ws.top + 4; y < ws.bottom; y += 8) for (let x = ws.left + 4; x < ws.right; x += 8) { const t = document.elementFromPoint(x, y); if (t && !t.closest('.canvas-el') && !t.closest('[data-handle]') && clear(x, y)) return { x, y }; }
    return null;
  });
  await p.touchscreen.tap(emptyPt.x, emptyPt.y); await p.waitForTimeout(90); await p.touchscreen.tap(emptyPt.x, emptyPt.y); await p.waitForTimeout(400);
  const z2 = await scaleOf(p);
  check('Double-tap on empty canvas fits the post again', Math.abs(z2 - z0) < 0.002, `${z1.toFixed(3)} → ${z2.toFixed(3)} (fit ${z0.toFixed(3)}), workspace ${wsr.width.toFixed(0)}px`);

  // drag snaps to the canvas centre, with guide and distance label while dragging
  await p.evaluate((id) => window.__studio.getState().updateElement(id, { x: 40 }), vid); await p.waitForTimeout(300);
  const cw = (await p.locator('.studio-canvas').boundingBox()).width;
  const d0 = await centre(verse);
  let guidesSeen = 0, gapSeen = 0;
  await drag([d0.x, d0.y], [d0.x + cw * 0.10 + 2, d0.y], 14, async () => {
    guidesSeen = await p.locator('.guide-line').count(); gapSeen = await p.getByTestId('guide-gap').count();
  });
  await p.waitForTimeout(300);
  const snapped = await el(p, vid);
  check('Dragging the bayt near the middle snaps it to the canvas centre (guide + distance label shown)', Math.abs(snapped.x - 50) < 0.01 && guidesSeen > 0 && gapSeen > 0, `x=${snapped.x.toFixed(2)}, guides ${guidesSeen}, gaps ${gapSeen}`);

  // long-press opens the context menu
  const lp = await centre(verse);
  await touch('touchStart', [[lp.x, lp.y]]); await p.waitForTimeout(750); await touch('touchEnd', []); await p.waitForTimeout(250);
  const menu = p.locator('div.fixed.min-w-\\[180px\\]');
  check('Long-press on an element opens the context menu', await menu.isVisible());
  await p.screenshot({ path: `${SHOTS}/phone-04-long-press.png` });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);

  // image selected → image bar
  await p.evaluate(() => { const s = window.__studio.getState(); s.addElement({ ...s.currentPost().elements[0], id: 'trackb-img', type: 'image', src: '', fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 0, x: 50, y: 50, width: 40, height: 20, rotation: 0, opacity: 1, locked: false, hidden: false }); });
  await p.waitForTimeout(300);
  const ik = await p.getByTestId('mobile-bar').getAttribute('data-kind');
  const iids = await p.getByTestId('mobile-bar').locator('button, label').evaluateAll((els) => els.map((e) => e.dataset.testid.replace('mbar-', '')));
  await p.getByTestId('mbar-opacity').tap(); await p.waitForTimeout(300);
  const opSheet = await p.getByTestId('sheet-opacity').isVisible();
  await p.screenshot({ path: `${SHOTS}/phone-05-image-opacity.png` });
  await p.getByTestId('sheet-close').tap(); await p.waitForTimeout(200);
  await p.getByTestId('mbar-lock').tap(); await p.waitForTimeout(200);
  const locked = (await el(p, 'trackb-img'))?.locked === true;
  check('Image selected → Replace · Fit · Opacity · Layer · Lock (· More); Opacity opens its sheet; Lock locks', ik === 'image' && iids.slice(0, 5).join(',') === 'replace,fit,opacity,layer,lock' && opSheet && locked, iids.join(','));

  check('Phone: no JavaScript errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

// ───────────── desktop ─────────────
{
  const { ctx, p, errors } = await open({ viewport: { width: 1440, height: 900 } });
  check('Desktop: the normal top bar and inspector, no phone bar', !(await p.getByTestId('mobile-bar').count()) && !(await p.getByTestId('phone-topbar').count()) && await p.locator('.studio-inspector').isVisible());

  const ws = await p.locator('.studio-canvas-workspace').boundingBox();
  const z0 = await scaleOf(p);
  await p.mouse.move(ws.x + ws.width / 2, ws.y + ws.height / 2);
  await p.keyboard.down('Control');
  for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(60); }
  await p.keyboard.up('Control'); await p.waitForTimeout(300);
  const z1 = await scaleOf(p);
  check('Ctrl + wheel zooms in at the cursor', z1 > z0 * 1.3, `${z0.toFixed(3)} → ${z1.toFixed(3)}`);
  const emptyPt = await p.evaluate(() => { const ws = document.querySelector('.studio-canvas-workspace').getBoundingClientRect(); for (let y = ws.top + 4; y < ws.bottom; y += 8) for (let x = ws.left + 4; x < ws.right; x += 8) { const t = document.elementFromPoint(x, y); if (t && !t.closest('.canvas-el') && !t.closest('[data-handle]') && !t.closest('button')) return { x, y }; } return null; });
  await p.mouse.dblclick(emptyPt.x, emptyPt.y); await p.waitForTimeout(400);
  const z2 = await scaleOf(p);
  check('Double-click on empty canvas fits the post again', Math.abs(z2 - z0) < 0.002, `${z1.toFixed(3)} → ${z2.toFixed(3)}`);

  const verse = p.locator('[data-el-type="verse"]').first();
  const vid = await verse.getAttribute('data-el-id');
  const cw = (await p.locator('.studio-canvas').boundingBox()).width;
  const mouseDrag = async (dx, alt) => {
    await p.evaluate((id) => window.__studio.getState().updateElement(id, { x: 40 }), vid); await p.waitForTimeout(250);
    const c = await centre(verse);
    if (alt) await p.keyboard.down('Alt');
    await p.mouse.move(c.x, c.y); await p.mouse.down();
    for (let i = 1; i <= 12; i++) { await p.mouse.move(c.x + dx * i / 12, c.y); await p.waitForTimeout(16); }
    const shot = alt ? null : await p.screenshot({ path: `${SHOTS}/desktop-01-snap-guides.png` });
    await p.mouse.up();
    if (alt) await p.keyboard.up('Alt');
    await p.waitForTimeout(300);
    return { x: (await el(p, vid)).x, shot };
  };
  const snapped = await mouseDrag(cw * 0.10 + 3, false);
  check('Mouse drag near the middle snaps to the canvas centre', Math.abs(snapped.x - 50) < 0.01, `x=${snapped.x.toFixed(2)}`);
  const free = await mouseDrag(cw * 0.10 + 3, true);
  check('Holding Alt turns snapping off', Math.abs(free.x - 50) > 0.1, `x=${free.x.toFixed(2)}`);

  await p.locator('[data-el-type="verse"]').first().click(); await p.waitForTimeout(300);
  await p.screenshot({ path: `${SHOTS}/desktop-02-selected.png` });
  check('Desktop: no JavaScript errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  // tidy: the posts this test made go to data/_to_delete/ (moved, never deleted)
  for (const id of made) await fetch(`${STUDIO_URL}/api/posts/${id}`, { method: 'DELETE' });
  await p.evaluate((ids) => { const s = window.__studio.getState(); for (const id of ids) s.deletePost(id); }, made);
  console.log(`   moved ${made.length} test posts to data/_to_delete/`);
  await ctx.close();
}

fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
