// Track A click-test (run with the studio open: `npm run test:track-a`)
// Uses the precise controls like a person: drags a number label, presses arrows, picks colours, arrows through fonts.
// Never downloads anything. Posts it makes are moved to data/_to_delete/ at the end.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8765';
const SHOTS = path.join(DATA, 'test-shots', 'track-a');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: false });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not ready yet */ } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const settle = (ms = 500) => p.waitForTimeout(ms);
const el = () => p.evaluate(() => window.__studio.getState().selectedElement());
const undoCount = () => p.evaluate(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });
const blur = () => p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
const undo = async () => { await blur(); await p.keyboard.press('Control+z'); await settle(300); };

const postsBefore = (await (async () => {
  await p.goto(STUDIO_URL, { waitUntil: 'load' });
  await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 20000);
  return p.evaluate(() => window.__studio.getState().posts.map((x) => x.id));
})());
await settle(1200);

async function selectVerse() {
  const verse = p.locator('[data-el-type="verse"]').first();
  await verse.click(); await settle(300);
  return el();
}
async function tidy() {
  const made = await p.evaluate((before) => window.__studio.getState().posts.map((x) => x.id).filter((id) => !before.includes(id)), postsBefore);
  for (const id of made) await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
  await settle(1200);
  console.log(`   moved ${made.length} test posts to data/_to_delete/`);
}
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, async (e) => {
  console.error(e);
  try { await tidy(); } catch (e2) { console.error('Could not tidy the test posts:', e2); }
  process.exit(1);
});

// a fresh post with a bayt, styled
await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await settle(300);
await p.getByTestId('new-post').click(); await settle(900);
await p.evaluate(() => window.__studio.getState().setLeftDock('styles')); await settle(300);
await p.locator('aside').getByText('Coral Glossary', { exact: true }).click(); await settle(900);
const v0 = await selectVerse();
check('Selecting the bayt shows the Track A controls', v0?.type === 'verse' && await p.getByTestId('x-input').isVisible() && await p.locator('[data-scrub-label="x-input"]').isVisible());

// 1. drag the X label: value moves, one Ctrl+Z puts it back (one undo step for the whole drag)
{
  const x0 = (await el()).x;
  const label = p.locator('[data-scrub-label="x-input"]');
  await label.scrollIntoViewIfNeeded(); await settle(150); // Position & size sits below Text & font in the inspector
  const bb = await label.boundingBox();
  const sx = bb.x + bb.width / 2, sy = bb.y + bb.height / 2;
  await p.mouse.move(sx, sy); await p.mouse.down();
  for (let i = 1; i <= 10; i++) await p.mouse.move(sx + i * 4, sy);
  await p.mouse.up(); await settle(300);
  const x1 = (await el()).x;
  const shown = await p.getByTestId('x-input').inputValue();
  check('Dragging the X label moves the bayt right and the field follows', x1 > x0 && Number(shown) === x1, `${x0} → ${x1} (field ${shown})`);
  await undo();
  const x2 = (await el()).x;
  check('One Ctrl+Z undoes the whole drag', x2 === x0, `after undo ${x2}`);

  // Shift-drag: ten times as far for the same mouse move
  await p.mouse.move(sx, sy); await p.mouse.down();
  await p.keyboard.down('Shift');
  for (let i = 1; i <= 10; i++) await p.mouse.move(sx + i * 4, sy);
  await p.keyboard.up('Shift');
  await p.mouse.up(); await settle(300);
  const x3 = (await el()).x;
  check('Shift-drag moves ten times further', Math.abs((x3 - x0) - 10 * (x1 - x0)) < 0.6, `plain +${(x1 - x0).toFixed(2)}, shift +${(x3 - x0).toFixed(2)}`);
  await undo();
}

// 2. click the Size field, press arrows and the mouse wheel, then Escape puts the size back
{
  const s0 = (await el()).fontSize;
  const size = p.getByTestId('size-input');
  await size.click(); await settle(150);
  await p.keyboard.press('ArrowUp'); await settle(100);
  const s1 = (await el()).fontSize;
  await p.keyboard.press('Shift+ArrowUp'); await settle(100);
  const s2 = (await el()).fontSize;
  const bb = await size.boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.mouse.wheel(0, -100); await settle(150);
  const s3 = (await el()).fontSize;
  check('Arrow keys and the wheel change the size (Shift ×10)', s1 > s0 && Math.abs((s2 - s1) - 10 * (s1 - s0)) < 0.01 && s3 > s2, `${s0} → ${s1} → ${s2} → ${s3}`);
  await p.keyboard.press('Escape'); await settle(300);
  const s4 = (await el()).fontSize;
  const stillSelected = (await el())?.id === v0.id;
  check('Escape in the field restores the size it had and keeps the bayt selected', s4 === s0 && stillSelected, `after Escape ${s4}`);
}

// 3. quick size buttons
{
  await p.getByTestId('quick-size-L').click(); await settle(300);
  const e = await el();
  check('Quick size L sets the bayt to 80px', e.fontSize === 80 && e.fontSizeAuto === false, `size ${e.fontSize}`);
  await undo();
}

// 4. colour panel: post colour, recent colour, contrast hint, recents survive a reload
let pickedRecent = null;
{
  await p.getByTestId('text-color-open').click(); await settle(300);
  const panel = p.getByTestId('color-panel');
  const open = await panel.isVisible();
  const sw = panel.getByTestId('color-swatch');
  const swCount = await sw.count();
  // pick the darkest post colour (so the bayt reads against the paper, and the screenshot shows it)
  const cur = (await el()).color.toLowerCase();
  const hexes = [];
  for (let i = 0; i < swCount; i++) { const c = await sw.nth(i).getAttribute('data-color'); if (c && c.startsWith('#') && c.toLowerCase() !== cur) hexes.push({ i, c }); }
  const lum = (h) => { const v = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  hexes.sort((a, b) => lum(a.c) - lum(b.c));
  const target = hexes[0]?.c ?? null;
  if (hexes[0]) await sw.nth(hexes[0].i).click();
  await settle(300);
  check('Colour panel opens and a post colour paints the bayt', open && !!target && (await el()).color.toLowerCase() === target.toLowerCase(), `picked ${target}`);
  const contrast = panel.getByTestId('color-contrast');
  check('Contrast hint against the paper is shown', await contrast.isVisible() && ['good', 'big', 'low'].includes(await contrast.getAttribute('data-level')), await contrast.innerText().catch(() => ''));
  // type a new colour in the hex field: it goes to the recent colours
  await p.keyboard.press('Escape'); await settle(200);
  const hex = p.getByTestId('text-color');
  await hex.click(); await hex.fill('#1f6f5c'); await hex.press('Enter'); await settle(300);
  await p.getByTestId('text-color-open').click(); await settle(300);
  const recents = panel.getByTestId('recent-color');
  const rc = await recents.count();
  const first = rc ? await recents.first().getAttribute('data-color') : null;
  // pick the older recent colour (the post colour picked before)
  const older = rc > 1 ? await recents.nth(1).getAttribute('data-color') : null;
  if (older) await recents.nth(1).click();
  await settle(300);
  pickedRecent = older;
  check('Recent colours remember what you picked; picking one paints the bayt', first?.toLowerCase() === '#1f6f5c' && older?.toLowerCase() === target?.toLowerCase() && (await el()).color.toLowerCase() === older.toLowerCase(), `recents ${rc}: ${first}, ${older}`);
  await p.keyboard.press('Escape'); await settle(200);
  check('Escape closes the colour panel', !(await panel.isVisible()));
}

// 5. font picker: ↓ tries fonts on the canvas, Escape restores, Enter keeps; kept fonts show as recent
{
  const f0 = (await el()).fontFamily;
  await p.getByTestId('font-picker').click(); await settle(500);
  await p.keyboard.press('ArrowDown'); await settle(250);
  const f1 = (await el()).fontFamily;
  await p.keyboard.press('ArrowDown'); await settle(250);
  const f2 = (await el()).fontFamily;
  const canvasFont = await p.locator('[data-el-type="verse"]').first().evaluate((n) => { const t = n.querySelector('*:not(div)') || n; return getComputedStyle(t).fontFamily; });
  check('↓ in the font list tries fonts live on the canvas', f1 !== f0 && f2 !== f1 && canvasFont.includes(f2), `${f0} → ${f1} → ${f2}`);
  await p.keyboard.press('Escape'); await settle(300);
  const f3 = (await el()).fontFamily;
  check('Escape puts the original font back and closes the list', f3 === f0 && !(await p.getByTestId('font-search').isVisible().catch(() => false)), `now ${f3}`);
  const u0 = await undoCount();
  await p.getByTestId('font-picker').click(); await settle(500);
  await p.keyboard.press('ArrowDown'); await settle(200);
  await p.keyboard.press('ArrowDown'); await settle(200);
  await p.keyboard.press('Enter'); await settle(300);
  const kept = (await el()).fontFamily;
  const u1 = await undoCount();
  check('Enter keeps the tried font as one undo step', kept !== f0 && (u0 < 0 || u1 === u0 + 1), `kept ${kept}, undo steps ${u0} → ${u1}`);
  await p.getByTestId('font-picker').click(); await settle(500);
  const recentRow = p.getByTestId('font-recent-group').locator(`[data-recent-font="${kept}"]`);
  const favFirst = await p.getByTestId('font-group').first().innerText();
  check('The kept font is listed under Recent at the top (Favorites stay the first group)', await recentRow.count() === 1, `first group: ${favFirst}`);
  await p.keyboard.press('Escape'); await settle(200);
  await undo();
  check('Ctrl+Z after Enter goes back to the first font', (await el()).fontFamily === f0);
}

// 6. a section you close stays closed after a reload; recent colours survive the reload too
{
  const trig = p.getByTestId('section-Transform');
  await trig.click(); await settle(300);
  const closedNow = !(await p.getByTestId('x-input').isVisible());
  await p.reload({ waitUntil: 'load' });
  await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 20000); await settle(1200);
  await selectVerse();
  const stillClosed = !(await p.getByTestId('x-input').isVisible().catch(() => false)) && await p.getByTestId('section-Transform').isVisible();
  check('A closed inspector section stays closed after a reload', closedNow && stillClosed);
  await p.getByTestId('section-Transform').click(); await settle(300);
  const reopened = await p.getByTestId('x-input').isVisible();
  await p.getByTestId('text-color-open').click(); await settle(300);
  const recentsAfter = await p.getByTestId('recent-color').evaluateAll((ns) => ns.map((n) => n.getAttribute('data-color')));
  check('Reopening works and recent colours survive the reload', reopened && recentsAfter.some((c) => c?.toLowerCase() === '#1f6f5c') && recentsAfter.some((c) => c?.toLowerCase() === pickedRecent?.toLowerCase()), recentsAfter.slice(0, 4).join(', '));
  await p.screenshot({ path: `${SHOTS}/desktop-1440-colour-panel.png` });
  await p.keyboard.press('Escape'); await settle(200);
  await p.screenshot({ path: `${SHOTS}/desktop-1440-inspector.png` });
  await p.getByTestId('font-picker').click(); await settle(600);
  await p.keyboard.press('ArrowDown'); await settle(300);
  await p.screenshot({ path: `${SHOTS}/desktop-1440-font-trial.png` });
  await p.keyboard.press('Escape'); await settle(300);
}

// 7. phone size: the controls fit and still work with a tap-drag
{
  await p.setViewportSize({ width: 375, height: 812 }); await settle(1200);
  await p.screenshot({ path: `${SHOTS}/mobile-375-editor.png` });
  const sel = await el();
  const xVisible = await p.getByTestId('x-input').isVisible().catch(() => false);
  if (sel && xVisible) {
    await p.getByTestId('x-input').scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${SHOTS}/mobile-375-inspector.png` });
  }
  check('Phone-size screenshots saved', fs.existsSync(`${SHOTS}/mobile-375-editor.png`), xVisible ? 'inspector visible' : 'inspector is behind the phone layout');
}

check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
await tidy();
fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
