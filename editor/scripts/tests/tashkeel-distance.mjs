// Tashkeel distance test (run with a test studio open: `STUDIO_URL=http://127.0.0.1:<port> npm run test:tashkeel-distance`)
// The slider moves the harakat further from the letters (above up, below down) in a changed copy of the font. Checked
// with gold tashkeel so the marks can be told from the letters: on the canvas and in the exported PNG the gold moves out
// by the same share of the line, the letters stay where they were. Also: the slider is one undo step, the AI's
// set_tashkeel distance, copy/paste style, a reload. Exports are captured in the page (nothing written or downloaded).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8765';
const SHOTS = path.join(DATA, 'test-shots', 'tashkeel-distance');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not ready yet */ } await p.waitForTimeout(200); } return false; }
const settle = (ms = 900) => p.waitForTimeout(ms);
function check(step, ok, detail = '') { results.push({ step, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const S = (fn, arg) => p.evaluate(fn, arg);
const post = () => S(() => window.__studio.getState().currentPost());
const el = async (id) => (await post()).elements.find((e) => e.id === id);
const update = (id, patch) => S(({ id, patch }) => window.__studio.getState().updateElement(id, patch), { id, patch });
const agent = (action, args) => S(async ({ action, args }) => (await fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, page: window.__agentPage }) })).json(), { action, args });

let lastExport = null;
await p.route('**/api/exports', async (route) => {
  lastExport = JSON.parse(route.request().postData()).dataUrl;
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, fileName: 'tashkeel-distance-test.png', url: '' }) });
});
await p.addInitScript(() => {
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) return; return click.call(this); };
});
async function exportPng() {
  lastExport = null;
  await S(() => window.__studio.getState().setLeftDock('render')); await settle(400);
  await p.getByTestId('export-btn').click();
  if (!(await waitFor(() => lastExport, 6000)) && await p.getByTestId('export-anyway').isVisible()) await p.getByTestId('export-anyway').click();
  await waitFor(() => lastExport, 20000);
  return lastExport;
}
const savePng = (name, dataUrl) => fs.writeFileSync(path.join(SHOTS, name), Buffer.from(dataUrl.split(',')[1], 'base64'));
const boxOf = (e) => ({ x0: Math.max(0, e.x - e.width / 2), x1: Math.min(100, e.x + e.width / 2), y0: Math.max(0, e.y - e.height / 2), y1: Math.min(100, e.y + e.height / 2) });
const FULL = { x0: 0, x1: 100, y0: 0, y1: 100 };
/** Where the pixels close to `rgb` sit inside a box of the image (box in %): count, and the top / bottom row of the
 *  middle 98 % of them (a few stray anti-aliased pixels do not count), as a share of the box height. */
const spread = (dataUrl, rgb, box) => S(async ({ dataUrl, rgb, box }) => {
  const img = new Image(); img.src = dataUrl; await img.decode();
  const x = Math.round(box.x0 * img.width / 100), y = Math.round(box.y0 * img.height / 100);
  const w = Math.round((box.x1 - box.x0) * img.width / 100), h = Math.round((box.y1 - box.y0) * img.height / 100);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(img, x, y, w, h, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const rows = new Array(h).fill(0); let n = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - rgb[0]) + Math.abs(d[i + 1] - rgb[1]) + Math.abs(d[i + 2] - rgb[2]) < 60) { rows[Math.floor(i / 4 / w)]++; n++; }
  let acc = 0, top = 0, bottom = h - 1;
  for (let r = 0; r < h; r++) { acc += rows[r]; if (acc > n * 0.01) { top = r; break; } }
  acc = 0;
  for (let r = h - 1; r >= 0; r--) { acc += rows[r]; if (acc > n * 0.01) { bottom = r; break; } }
  return { n, top: top / h, bottom: bottom / h };
}, { dataUrl, rgb, box });
const shot = async (id, name) => { const buf = await p.locator(`[data-el-id="${id}"]`).screenshot({ path: path.join(SHOTS, name) }); return `data:image/png;base64,${buf.toString('base64')}`; };
const lookReady = (id) => waitFor(() => S((id) => {
  const fam = getComputedStyle(document.querySelector(`[data-el-id="${id}"] [style*="font-family"]`) || document.querySelector(`[data-el-id="${id}"]`)).fontFamily;
  return document.fonts.check(`40px ${fam.split(',')[0]}`) && !!document.querySelector('style[data-tashkeel-color]');
}, id), 15000);

await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => S(() => window.__studio?.getState().posts.length > 0), 20000); await settle(1500);
const postsBefore = await S(() => window.__studio.getState().posts.map((x) => x.id));
const pid = await S(() => window.__studio.getState().newPost('hairline-classic', 'feed')); await settle(1500);
const verse = (await post()).elements.find((e) => e.type === 'verse');
const tidy = async () => { // posts made by this run go to data/_to_delete/ (moved, never deleted)
  const made = await S((before) => window.__studio.getState().posts.map((x) => x.id).filter((id) => !before.includes(id)), postsBefore);
  for (const id of made) await S((id) => window.__studio.getState().deletePost(id), id);
  await settle(1200);
};
const GOLD = [0xd4, 0xa0, 0x17];
const ink = (await post()).palette.ink, INK = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16));

// ── 1. The slider in the tashkeel card ────────────────────────────────
// one line with marks above (fatha, damma, shadda, sukun) and below (kasra): fixed size so nothing re-fits.
// A post from a style now comes auto-stacked, and in a stack plain text hugs its lines (the box shrinks to one line
// height), so the moved marks would leave the measured box. The verse is taken out of the column first so it keeps
// the style's roomy box, as this test was written for.
await S((id) => window.__studio.getState().unstackElement(id), verse.id);
await waitFor(async () => !(await el(verse.id)).stack);
await update(verse.id, { text: 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ', baytLayout: undefined, fontSizeAuto: false, fontSize: 64, tashkeelColor: '#D4A017' });
await lookReady(verse.id); await settle(1800);
await p.locator(`[data-el-id="${verse.id}"]`).click(); await settle(500);
const slider = p.getByTestId('tashkeel-distance');
await slider.scrollIntoViewIfNeeded();
check('The Distance slider sits in the tashkeel card under the Tashkeel switch', await p.getByTestId('tashkeel-settings').getByTestId('tashkeel-distance').isVisible());
await p.getByTestId('tashkeel-settings').screenshot({ path: path.join(SHOTS, '01-tashkeel-card-before.png') });
const canvasBefore = await shot(verse.id, '02-canvas-before.png');
const exportBefore = await exportPng(); savePng('03-export-before.png', exportBefore);

await p.locator(`[data-el-id="${verse.id}"]`).click(); await settle(400);
await slider.scrollIntoViewIfNeeded();
const keyHistory0 = await S(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });
await slider.locator('[role="slider"]').focus();
for (let i = 0; i < 25; i++) await p.keyboard.press('ArrowRight');
await settle(300);
const keyHistory = await S(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });
check('Slider: 25 key presses set the distance to 25 %, one undo step each', (await el(verse.id)).tashkeelDistance === 25 && keyHistory - keyHistory0 === 25, `tashkeelDistance ${(await el(verse.id)).tashkeelDistance}, undo steps ${keyHistory - keyHistory0}`);
await lookReady(verse.id); await settle(2000);
await p.getByTestId('tashkeel-settings').screenshot({ path: path.join(SHOTS, '04-tashkeel-card-after.png') });
const canvasAfter = await shot(verse.id, '05-canvas-after-25.png');
const exportAfter = await exportPng(); savePng('06-export-after-25.png', exportAfter);

// ── 2. The marks move out, the letters stay ───────────────────────────
const box = boxOf(await el(verse.id));
const [cg0, cg1, ci0, ci1] = await Promise.all([spread(canvasBefore, GOLD, FULL), spread(canvasAfter, GOLD, FULL), spread(canvasBefore, INK, FULL), spread(canvasAfter, INK, FULL)]);
const [eg0, eg1, ei0, ei1] = [await spread(exportBefore, GOLD, box), await spread(exportAfter, GOLD, box), await spread(exportBefore, INK, box), await spread(exportAfter, INK, box)];
const f = (s) => `top ${s.top.toFixed(3)} bottom ${s.bottom.toFixed(3)} n ${s.n}`;
check('Canvas: the marks above go up and the marks below go down', cg1.top < cg0.top - 0.03 && cg1.bottom > cg0.bottom + 0.03, `gold before ${f(cg0)} / after ${f(cg1)}`);
check('Canvas: the letters do not move', Math.abs(ci1.top - ci0.top) < 0.01 && Math.abs(ci1.bottom - ci0.bottom) < 0.01 && Math.abs(ci1.n - ci0.n) < ci0.n * 0.05, `ink before ${f(ci0)} / after ${f(ci1)}`);
check('Export: the marks above go up and the marks below go down', eg1.top < eg0.top - 0.03 && eg1.bottom > eg0.bottom + 0.03, `gold before ${f(eg0)} / after ${f(eg1)}`);
check('Export: the letters do not move', Math.abs(ei1.top - ei0.top) < 0.01 && Math.abs(ei1.bottom - ei0.bottom) < 0.01, `ink before ${f(ei0)} / after ${f(ei1)}`);
// the canvas screenshot and the export crop are the same element box, so the same share of it = the same picture
const move = (a, z) => [z.top - a.top, z.bottom - a.bottom];
const [cm, em] = [move(cg0, cg1), move(eg0, eg1)];
check('Canvas and export move the marks by the same amount', Math.abs(cm[0] - em[0]) < 0.02 && Math.abs(cm[1] - em[1]) < 0.02, `canvas ${cm.map((v) => v.toFixed(3))} export ${em.map((v) => v.toFixed(3))}`);
check('The gold tashkeel colour stays with the moved marks', eg1.n > eg0.n * 0.8, `gold px ${eg0.n} → ${eg1.n}`);

// ── 3. Undo: a mouse drag of the slider is one step ─────────────────
await update(verse.id, { tashkeelDistance: undefined }); await settle(600);
const historyLen = () => S(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });
const historyBefore = await historyLen();
await p.locator(`[data-el-id="${verse.id}"]`).click(); await settle(400);
await slider.scrollIntoViewIfNeeded();
const thumb = await slider.locator('[role="slider"]').boundingBox(), track = await slider.boundingBox();
await p.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2); await p.mouse.down();
for (let i = 1; i <= 10; i++) await p.mouse.move(thumb.x + thumb.width / 2 + (track.width * 0.5 * i) / 10, thumb.y + thumb.height / 2);
await p.mouse.up(); await settle(500);
const dragged = (await el(verse.id)).tashkeelDistance, historyAfter = await historyLen();
await S(() => window.__studio.getState().undo()); await settle(800);
check('Undo: a mouse drag of the slider is one step and puts the marks back', dragged > 10 && historyAfter === historyBefore + 1 && !(await el(verse.id)).tashkeelDistance, `dragged to ${dragged}, history ${historyBefore} → ${historyAfter}, after undo ${(await el(verse.id)).tashkeelDistance}`);

// ── 4. Hide tashkeel hides the slider; closer (negative) works ────────
await update(verse.id, { hideTashkeel: true }); await settle(600);
check('Without tashkeel the tashkeel card (and its slider) is gone', !(await p.getByTestId('tashkeel-distance').isVisible().catch(() => false)));
await update(verse.id, { hideTashkeel: false, tashkeelDistance: -8 }); await lookReady(verse.id); await settle(2000);
const closer = await spread(await shot(verse.id, '07-canvas-closer-minus-8.png'), GOLD, FULL);
check('A negative distance brings the marks closer', closer.top > cg0.top + 0.005 && closer.bottom < cg0.bottom - 0.005, `gold ${f(closer)}`);

// ── 5. The AI sets it ─────────────────────────────────────────────────
const r = await agent('set_tashkeel', { id: verse.id, distance: 30 }); await settle(800);
check('AI: set_tashkeel { distance: 30 } sets the distance (tashkeel stays shown)', r.ok && (await el(verse.id)).tashkeelDistance === 30 && !(await el(verse.id)).hideTashkeel, JSON.stringify(r).slice(0, 160));
const big = await agent('set_tashkeel', { id: verse.id, distance: 500 }); await settle(500);
check('AI: a distance past the range is held at 40 %', big.ok && (await el(verse.id)).tashkeelDistance === 40, `distance ${(await el(verse.id)).tashkeelDistance}`);
const upd = await agent('update_element', { id: verse.id, tashkeelDistance: 12 }); await settle(500);
check('AI: update_element tashkeelDistance works too', upd.ok && (await el(verse.id)).tashkeelDistance === 12);
const zero = await agent('set_tashkeel', { id: verse.id, distance: 0 }); await settle(500);
check('AI: distance 0 goes back to the font\'s own places', zero.ok && (await el(verse.id)).tashkeelDistance == null);

// ── 6. Copy / paste style carries it; a reload keeps it ───────────────
await update(verse.id, { tashkeelDistance: 20 }); await settle(500);
await S(({ v }) => window.__studio.getState().addElement({ ...v, id: 'tdist-b', type: 'headline', text: 'سَيُدْرِكُ العِلْمَ مَنْ جَدَّ', x: 50, y: 85, width: 80, height: 12, fontSize: 48, fontSizeAuto: false, zIndex: 90, tashkeelColor: undefined, tashkeelDistance: undefined }), { v: await el(verse.id) }); await settle(1200);
const cp = await agent('copy_style', { id: verse.id }), ps = await agent('paste_style', { id: 'tdist-b' }); await settle(800);
check('Copy / paste style carries the tashkeel distance', cp.ok && ps.ok && (await el('tdist-b')).tashkeelDistance === 20, `pasted ${(await el('tdist-b')).tashkeelDistance}`);
await settle(3000);
await p.reload({ waitUntil: 'load' });
await waitFor(() => S((id) => window.__studio?.getState().posts.some((x) => x.id === id), pid), 20000); await settle(1200);
await S((id) => window.__studio.getState().selectPost(id), pid); await settle(1200);
check('After a reload the distance is kept', (await el(verse.id))?.tashkeelDistance === 20, `distance ${(await el(verse.id))?.tashkeelDistance}`);
await lookReady(verse.id); await settle(2000);
const reloaded = await spread(await shot(verse.id, '08-canvas-after-reload-20.png'), GOLD, FULL);
check('After a reload the canvas draws the moved marks again', reloaded.top < cg0.top - 0.02 && reloaded.bottom > cg0.bottom + 0.02, `gold ${f(reloaded)}`);

check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
await tidy();
fs.writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
