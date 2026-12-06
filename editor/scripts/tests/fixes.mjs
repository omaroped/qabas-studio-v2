// Fixes click-test (run with the studio open: `npm run test:fixes`)
// Checks the Stage 13 fixes like a user: box-select with the mouse, layer-row buttons that stay out of the way,
// the phone Colour sheet's tashkeel colour, the phone keyboard opening on double-tap, and the phone Format row.
// The posts it makes are moved to data/_to_delete/ at the end. Nothing is exported (no downloads).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8765';
const SHOTS = path.join(DATA, 'test-shots', 'fixes');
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
  await p.waitForTimeout(900);
  return { ctx, p, errors, waitFor };
}
const selection = (p) => p.evaluate(() => { const s = window.__studio.getState(); return { ids: [...s.selectedElementIds ?? []], primary: s.selectedElementId }; });
const selIds = (p) => p.evaluate(() => { const s = window.__studio.getState(); const ids = s.selectedElementIds?.length ? s.selectedElementIds : (s.selectedElementId ? [s.selectedElementId] : []); return [...ids]; });
const elOf = (p, id) => p.evaluate((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id), id);
const centre = async (loc) => { const r = await loc.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r }; };
async function mouseDrag(p, from, to, opts = {}) {
  if (opts.shift) await p.keyboard.down('Shift');
  await p.mouse.move(from[0], from[1]); await p.mouse.down();
  for (let i = 1; i <= 12; i++) await p.mouse.move(from[0] + (to[0] - from[0]) * i / 12, from[1] + (to[1] - from[1]) * i / 12);
  const during = opts.during ? await opts.during() : undefined;
  await p.mouse.up();
  if (opts.shift) await p.keyboard.up('Shift');
  await p.waitForTimeout(300);
  return during;
}

// ───────────── desktop ─────────────
{
  const { ctx, p, errors } = await open({ viewport: { width: 1440, height: 900 } });
  const paper = await p.locator('.studio-canvas').boundingBox();
  const verse = p.locator('[data-el-type="verse"]').first();
  const vid = await verse.getAttribute('data-el-id');

  // 1. a box drawn from the grey workspace over the whole paper selects every visible, unlocked element
  const want = await p.evaluate(() => window.__studio.getState().currentPost().elements.filter((e) => !e.hidden && !e.locked).map((e) => e.id).sort());
  const shown = await mouseDrag(p, [paper.x - 30, paper.y - 15], [paper.x + paper.width + 30, paper.y + paper.height + 15], {
    during: () => p.getByTestId('marquee').isVisible(),
  });
  const got = (await selIds(p)).sort();
  check('Box over the whole paper selects every visible, unlocked element', want.length > 1 && got.join(',') === want.join(','), `${got.length}/${want.length}`);
  check('The box shows while dragging and is gone after', shown === true && !(await p.getByTestId('marquee').isVisible()));
  await p.screenshot({ path: `${SHOTS}/desktop-01-box-select-all.png` });

  // a click on the empty workspace clears it
  await p.mouse.click(paper.x - 20, paper.y + paper.height / 2); await p.waitForTimeout(300);
  check('A click on the empty workspace clears the selection', (await selIds(p)).length === 0);

  // 2. a thin strip across the bayt only picks what it touches; the bayt becomes part of it
  const vb = await verse.boundingBox();
  const vy = vb.y + vb.height / 2;
  await mouseDrag(p, [paper.x - 25, vy - 2], [paper.x + paper.width + 25, vy + 2]);
  const strip = await selIds(p);
  check('A thin box across the bayt selects the bayt and not every element', strip.includes(vid) && strip.length < want.length, `${strip.length} picked`);

  // 3. Shift + box adds to what is already selected
  const footer = p.locator('[data-el-type="footer"]').first();
  const fid = await footer.getAttribute('data-el-id');
  await verse.click(); await p.waitForTimeout(300);
  const fb = await footer.boundingBox();
  const fy = fb.y + fb.height / 2;
  await mouseDrag(p, [paper.x - 25, fy - 2], [paper.x + paper.width + 25, fy + 2], { shift: true });
  const added = await selIds(p);
  check('Shift + box keeps the bayt and adds the footer', added.includes(vid) && added.includes(fid), `${added.length} selected`);
  const s = await selection(p);
  check('The front-most picked element becomes the primary one', !!s.primary && added.includes(s.primary));

  // 4. starting the drag on an element moves it instead of drawing a box
  await p.mouse.click(paper.x - 20, paper.y + paper.height / 2); await p.waitForTimeout(300);
  const v0 = await elOf(p, vid);
  const c = await centre(verse);
  const noBox = await mouseDrag(p, [c.x, c.y], [c.x + 40, c.y + 20], { during: () => p.getByTestId('marquee').isVisible() });
  const v1 = await elOf(p, vid);
  check('Dragging an element still moves it (no box)', noBox === false && (v1.x !== v0.x || v1.y !== v0.y), `x ${v0.x}→${v1.x}`);
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);

  // 5. layer rows: Forward/Backward/Duplicate/Delete only on the selected or hovered row
  await p.evaluate(() => window.__studio.getState().setLeftDock('layers')); await p.waitForTimeout(400);
  await verse.click(); await p.waitForTimeout(300);
  const selRow = p.locator(`[data-testid="layer-row"][data-layer-id="${vid}"]`);
  const otherRow = p.locator(`[data-testid="layer-row"]:not([data-layer-id="${vid}"])`).first();
  check('The selected layer row shows its buttons', await selRow.getByTestId('layer-actions').isVisible() && await selRow.getByTestId('layer-delete').isVisible());
  await p.mouse.move(5, 5); await p.waitForTimeout(200);
  const hiddenBefore = !(await otherRow.getByTestId('layer-actions').isVisible()) && !(await otherRow.getByTestId('layer-delete').isVisible());
  const nameW0 = (await otherRow.getByTestId('layer-name').boundingBox()).width;
  await otherRow.hover(); await p.waitForTimeout(200);
  const shownOnHover = await otherRow.getByTestId('layer-actions').isVisible() && await otherRow.getByTestId('layer-delete').isVisible();
  check('Other rows hide their buttons (the name gets the room) and show them on hover', hiddenBefore && shownOnHover, `name ${nameW0.toFixed(0)}px wide`);
  await p.screenshot({ path: `${SHOTS}/desktop-02-layers-hover.png` });

  check('Desktop: no JavaScript errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

// ───────────── phone ─────────────
{
  const { ctx, p, errors, waitFor } = await open({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const verse = p.locator('[data-el-type="verse"]').first();
  const vid = await verse.getAttribute('data-el-id');
  const c = await centre(verse);
  await p.touchscreen.tap(c.x, c.y); await p.waitForTimeout(450);

  // 6. Colour sheet: Text / Tashkeel colour; picking for tashkeel leaves the text colour alone
  await p.getByTestId('mbar-colour').tap(); await p.waitForTimeout(350);
  const e0 = await elOf(p, vid);
  check('Colour sheet offers Text and Tashkeel colour', await p.getByTestId('colour-target-text').isVisible() && await p.getByTestId('colour-target-tashkeel').isVisible());
  await p.getByTestId('colour-target-tashkeel').tap(); await p.waitForTimeout(200);
  const swatches = await p.locator('[data-testid^="colour-swatch-"]').evaluateAll((ns) => ns.map((n) => n.getAttribute('aria-label')));
  const pickIdx = swatches.findIndex((col) => col.toLowerCase() !== (e0.color || '').toLowerCase());
  await p.getByTestId(`colour-swatch-${pickIdx}`).tap(); await p.waitForTimeout(250);
  const e1 = await elOf(p, vid);
  await p.screenshot({ path: `${SHOTS}/phone-01-tashkeel-colour.png` });
  check('A swatch on the Tashkeel tab sets the tashkeel colour only', pickIdx >= 0 && e1.tashkeelColor?.toLowerCase() === swatches[pickIdx].toLowerCase() && e1.color === e0.color, `${e0.tashkeelColor ?? 'same'} → ${e1.tashkeelColor}`);
  await p.getByTestId('tashkeel-same').tap(); await p.waitForTimeout(250);
  check('"Same as text" clears the tashkeel colour', (await elOf(p, vid)).tashkeelColor === undefined);
  await p.getByTestId('colour-target-text').tap(); await p.waitForTimeout(200);
  await p.getByTestId(`colour-swatch-${pickIdx}`).tap(); await p.waitForTimeout(250);
  check('The Text tab still sets the text colour', (await elOf(p, vid)).color?.toLowerCase() === swatches[pickIdx].toLowerCase());
  await p.keyboard.press('Control+z'); await p.waitForTimeout(250);
  await p.getByTestId('sheet-close').tap(); await p.waitForTimeout(300);

  // 7. double-tap focuses a keyboard stand-in during the tap, then the text itself (iPhone needs the first)
  const c2 = await centre(verse);
  await p.touchscreen.tap(c2.x, c2.y); await p.waitForTimeout(90); await p.touchscreen.tap(c2.x, c2.y);
  const editing = await waitFor(() => p.evaluate((id) => { const w = document.querySelector(`[data-el-id="${id}"]`); return w?.hasAttribute('data-editing-el') && w.contains(document.activeElement) && document.activeElement.isContentEditable; }, vid), 3000);
  const proxy = await p.evaluate(() => { const t = document.getElementById('qabas-keyboard-proxy'); return t ? { font: getComputedStyle(t).fontSize, op: getComputedStyle(t).opacity } : null; });
  check('Double-tap: keyboard stand-in made (16px, invisible), then the text editor has the focus', editing && proxy?.font === '16px' && proxy?.op === '0', JSON.stringify(proxy));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  // 8. More menu: the six format buttons fit on one line inside the screen
  await p.getByTestId('phone-more').tap(); await p.waitForTimeout(400);
  const fmt = await p.getByTestId('menu-format-row').locator('button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { t: Math.round(r.top), l: r.left, r: r.right, h: r.height }; }));
  await p.screenshot({ path: `${SHOTS}/phone-02-more-menu.png` });
  check('Phone More menu: six format buttons on one line, inside the screen, ≥44px tall',
    fmt.length === 6 && new Set(fmt.map((x) => x.t)).size === 1 && fmt.every((x) => x.l >= 0 && x.r <= 375 && x.h >= 44), fmt.map((x) => `${x.t}`).join(','));
  await p.getByTestId('menu-format-square').tap(); await p.waitForTimeout(500);
  check('A format button still switches the format', (await p.evaluate(() => window.__studio.getState().currentPost().format)) === 'square');

  check('Phone: no JavaScript errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  // tidy: the posts this test made go to data/_to_delete/ (moved, never deleted)
  await p.evaluate((ids) => { const s = window.__studio.getState(); for (const id of ids) s.deletePost(id); }, made);
  await p.waitForTimeout(1200);
  console.log(`   moved ${made.length} test posts to data/_to_delete/`);
  await ctx.close();
}

fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
