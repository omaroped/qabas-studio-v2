// Track C test (run with the studio open: `npm run test:track-c`)
// Tashkeel colour, outline, multi-select + align, copy/paste style, Layers reorder — each checked on the canvas or in the
// exported PNG, and undone again. Exports are captured in the page (the /api/exports call is answered here and the
// browser download is blocked), so nothing is written to data/exports and nothing is downloaded.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8765';
const SHOTS = path.join(DATA, 'test-shots', 'track-c');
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

// exports: answer /api/exports here and keep the PNG; block the <a download> click
let lastExport = null;
await p.route('**/api/exports', async (route) => {
  lastExport = JSON.parse(route.request().postData()).dataUrl;
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, fileName: 'track-c-test.png', url: '' }) });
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
/** Count pixels close to `rgb` inside a box of the PNG (box in % of the image), and save a zoomed crop when `save` is given. */
const countColour = (dataUrl, rgb, box, save) => S(async ({ dataUrl, rgb, box, save }) => {
  const img = new Image(); img.src = dataUrl; await img.decode();
  const x = Math.round(box.x0 * img.width / 100), y = Math.round(box.y0 * img.height / 100);
  const w = Math.round((box.x1 - box.x0) * img.width / 100), h = Math.round((box.y1 - box.y0) * img.height / 100);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(img, x, y, w, h, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - rgb[0]) + Math.abs(d[i + 1] - rgb[1]) + Math.abs(d[i + 2] - rgb[2]) < 60) n++;
  let zoom = null;
  if (save) { const z = document.createElement('canvas'); z.width = w * 3; z.height = h * 3; const zg = z.getContext('2d'); zg.imageSmoothingEnabled = false; zg.drawImage(c, 0, 0, w * 3, h * 3); zoom = z.toDataURL('image/png'); }
  return { n, zoom };
}, { dataUrl, rgb, box, save });
const savePng = (name, dataUrl) => fs.writeFileSync(path.join(SHOTS, name), Buffer.from(dataUrl.split(',')[1], 'base64'));
const boxOf = (e) => ({ x0: Math.max(0, e.x - e.width / 2), x1: Math.min(100, e.x + e.width / 2), y0: Math.max(0, e.y - e.height / 2), y1: Math.min(100, e.y + e.height / 2) });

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

// ── 1. Tashkeel colour ─────────────────────────────────────────────────
const GOLD = [0xd4, 0xa0, 0x17];
await S((id) => window.__studio.getState().updateElement(id, { text: 'وَقُلْ رَبِّ زِدْنِي عِلْمًا\nسَيُدْرِكُ ==العِلْمَ== مَنْ جَدَّ' }), verse.id); await settle(1500);
const plainPng = await exportPng();
const plain = await countColour(plainPng, GOLD, boxOf(verse));
await S((id) => window.__studio.getState().updateElement(id, { tashkeelColor: '#D4A017' }), verse.id);
await waitFor(() => S(() => !!document.querySelector('style[data-tashkeel-color]')), 10000); await settle(1500);
await p.locator(`[data-el-id="${verse.id}"]`).screenshot({ path: path.join(SHOTS, '01-tashkeel-gold-canvas.png') });
const goldPng = await exportPng();
const gold = await countColour(goldPng, GOLD, boxOf(verse), true);
savePng('02-tashkeel-gold-export.png', goldPng); savePng('03-tashkeel-gold-export-zoom3x.png', gold.zoom);
check('Tashkeel colour: the export has gold harakat (none without it)', plain.n < 50 && gold.n > 400, `gold px without ${plain.n}, with ${gold.n}`);
// letters keep their colour: the ink count barely moves
const ink = (await post()).palette.ink, inkRgb = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16));
const inkPlain = (await countColour(plainPng, inkRgb, boxOf(verse))).n, inkGold = (await countColour(goldPng, inkRgb, boxOf(verse))).n;
check('Tashkeel colour: the letters keep the text colour', inkGold > inkPlain * 0.75, `ink px without ${inkPlain}, with ${inkGold}`);
await S((id) => window.__studio.getState().updateElement(id, { baytLayout: 'side-by-side' }), verse.id); await settle(1500);
const sideBySide = await countColour(await exportPng(), GOLD, boxOf(await el(verse.id)));
await S((id) => window.__studio.getState().updateElement(id, { hideTashkeel: true }), verse.id); await settle(1500);
const hidden = await countColour(await exportPng(), GOLD, boxOf(await el(verse.id)));
check('Tashkeel colour works in the side-by-side bayt; hiding tashkeel removes the gold', sideBySide.n > 400 && hidden.n < 50, `side-by-side ${sideBySide.n}, hidden ${hidden.n}`);
await S(() => { const s = window.__studio.getState(); s.undo(); s.undo(); s.undo(); }); await settle(800);
check('Undo removes the tashkeel colour', !(await el(verse.id)).tashkeelColor);

// ── 2. Outline, shadow, arc ────────────────────────────────────────────
const RUBY = [0xe0, 0x11, 0x5f];
await S((id) => window.__studio.getState().updateElement(id, { tashkeelColor: '#D4A017', strokeWidth: 4, strokeColor: '#E0115F' }), verse.id); await settle(1500);
const outlinePng = await exportPng();
const outlined = await countColour(outlinePng, RUBY, boxOf(await el(verse.id)), true);
const outlinedGold = await countColour(outlinePng, GOLD, boxOf(await el(verse.id)));
savePng('04-outline-export.png', outlinePng); savePng('05-outline-and-gold-tashkeel-zoom3x.png', outlined.zoom);
check('Outline shows in the export (and the gold tashkeel stays)', plain.n < 50 && outlined.n > 1500 && outlinedGold.n > 200, `outline px ${outlined.n}, gold px ${outlinedGold.n}`);
await S((id) => window.__studio.getState().updateElement(id, { shadowBlur: 0, shadowX: 12, shadowY: 12, shadowColor: '#1E5BD8' }), verse.id); await settle(1200);
const shadowed = await countColour(await exportPng(), [0x1e, 0x5b, 0xd8], boxOf(await el(verse.id)));
check('Custom shadow (blur 0, offset 12/12, blue) shows in the export', shadowed.n > 1500, `blue px ${shadowed.n}`);
await S(() => { const s = window.__studio.getState(); s.undo(); s.undo(); }); await settle(800);
const v2 = await el(verse.id);
check('Undo removes the shadow and the outline', !v2.strokeWidth && v2.shadowX == null && !v2.tashkeelColor);
// arc: a headline bent with SVG <textPath>; joining kept = the text on the arc is exactly as long as the same text straight
const arcText = 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ';
await S(({ v, text }) => window.__studio.getState().addElement({ ...v, id: 'trackc-arc', type: 'headline', text, x: 50, y: 22, width: 80, height: 22, fontSize: 80, fontSizeAuto: false, baytLayout: undefined, zIndex: 90, arc: 140, tashkeelColor: '#D4A017' }), { v: verse, text: arcText }); await settle(2000);
const arcInfo = await S(() => {
  const t = document.querySelector('[data-el-id="trackc-arc"] svg text');
  if (!t) return null;
  const flat = t.cloneNode(true); flat.textContent = t.textContent; t.parentNode.appendChild(flat);
  const r = { onArc: t.getComputedTextLength(), straight: flat.getComputedTextLength() }; flat.remove(); return r;
});
await p.locator('[data-el-id="trackc-arc"]').screenshot({ path: path.join(SHOTS, '06-arc-text-canvas.png') });
savePng('07-arc-text-export.png', await exportPng());
check('Arc text is drawn on an SVG textPath and keeps its joining', !!arcInfo && Math.abs(arcInfo.onArc - arcInfo.straight) < 1, JSON.stringify(arcInfo));
await S(() => window.__studio.getState().undo()); await settle(600);
check('Undo removes the arc headline', !(await el('trackc-arc')));

// ── 3. Multi-select + align, arrow keys move the group ───────────────
// two loose headlines made from the verse's look (a post from a style comes auto-stacked: the copies leave its stack,
// like a duplicate does, or the column would move them when their size changes)
const box = (id, x, y, w, text) => S(({ v, id, x, y, w, text }) => window.__studio.getState().addElement({ ...v, id, type: 'headline', text, x, y, width: w, height: 10, fontSize: 48, fontSizeAuto: false, baytLayout: undefined, zIndex: 80, tashkeelColor: undefined, arc: undefined, stack: undefined, stackGap: undefined }), { v: verse, id, x, y, w, text });
await box('trackc-a', 30, 40, 30, 'أَلِف'); await box('trackc-b', 66, 62, 20, 'بَاء'); await settle(1200);
await p.locator('[data-el-id="trackc-a"]').click();
await p.locator('[data-el-id="trackc-b"]').click({ modifiers: ['Shift'] }); await settle(400);
const group = await S(() => { const s = window.__studio.getState(); return { primary: s.selectedElementId, ids: s.selectedElementIds }; });
check('Shift+click selects two elements', group.ids.length === 2 && group.ids.includes('trackc-a') && group.ids.includes('trackc-b'), JSON.stringify(group));
await p.locator('[data-el-id="trackc-b"]').click({ button: 'right' }); await settle(300);
await p.getByTestId('ctx-align-center').click(); await settle(600);
let [a, bb] = [await el('trackc-a'), await el('trackc-b')];
await p.locator('.studio-canvas').screenshot({ path: path.join(SHOTS, '08-multi-select-aligned-centre.png') });
check('Align centre (context menu) gives equal centres', Math.abs(a.x - bb.x) < 0.01 && Math.abs(a.x - 45.5) < 0.01, `x ${a.x} / ${bb.x}`);
const stillGroup = await S(() => window.__studio.getState().selectedElementIds.length);
await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await settle(400);
const [a2, b2] = [await el('trackc-a'), await el('trackc-b')];
check('Arrow keys move the whole group', stillGroup === 2 && a2.x > a.x && Math.abs((a2.x - a.x) - (b2.x - bb.x)) < 0.01 && a2.y === a.y, `moved ${(a2.x - a.x).toFixed(2)} / ${(b2.x - bb.x).toFixed(2)}`);
await S(() => { const s = window.__studio.getState(); s.undo(); s.undo(); }); await settle(400);
[a, bb] = [await el('trackc-a'), await el('trackc-b')];
const alignedBack = Math.abs(a.x - bb.x) < 0.01;
await S(() => window.__studio.getState().undo()); await settle(400);
[a, bb] = [await el('trackc-a'), await el('trackc-b')];
check('Undo: each arrow press, then the align, one step each', alignedBack && a.x === 30 && bb.x === 66, `x ${a.x} / ${bb.x}`);

// ── 4. Copy / paste style (Ctrl+Alt+C / Ctrl+Alt+V) ───────────────────
await S(() => window.__studio.getState().updateElement('trackc-a', { color: '#E0115F', strokeWidth: 3, strokeColor: '#FFFFFF', tashkeelColor: '#D4A017', fontSize: 60, shadowX: 4, shadowY: 4, shadowColor: '#1E5BD8' })); await settle(800);
await p.locator('[data-el-id="trackc-a"]').click(); await settle(200);
await p.keyboard.press('Control+Alt+KeyC'); await settle(200);
await p.locator('[data-el-id="trackc-b"]').click(); await settle(200);
await p.keyboard.press('Control+Alt+KeyV'); await settle(800);
const pasted = await el('trackc-b');
check('Paste style copies font size, colours, tashkeel colour and effects — not text or position',
  pasted.color === '#E0115F' && pasted.strokeWidth === 3 && pasted.tashkeelColor === '#D4A017' && pasted.fontSize === 60 && pasted.shadowColor === '#1E5BD8' && pasted.text === 'بَاء' && pasted.x === 66 && pasted.y === 62,
  JSON.stringify({ color: pasted.color, strokeWidth: pasted.strokeWidth, tashkeelColor: pasted.tashkeelColor, fontSize: pasted.fontSize, text: pasted.text, x: pasted.x }));
await p.locator('.studio-canvas').screenshot({ path: path.join(SHOTS, '09-paste-style.png') });
await S(() => window.__studio.getState().undo()); await settle(500);
const unpasted = await el('trackc-b');
check('Undo removes the pasted style', unpasted.color !== '#E0115F' && !unpasted.strokeWidth && unpasted.fontSize === 48);
// the context-menu route too
await p.locator('[data-el-id="trackc-b"]').click({ button: 'right' }); await settle(300);
await p.getByTestId('ctx-paste-style').click(); await settle(500);
check('Paste style from the context menu', (await el('trackc-b')).color === '#E0115F');
await S(() => window.__studio.getState().undo()); await settle(400);

// ── 5. Layers panel: drag to reorder, rename, lock/hide visible ───────
await S(() => window.__studio.getState().setLeftDock('layers')); await settle(600);
const rows = p.getByTestId('layer-row');
const order = () => rows.evaluateAll((rs) => rs.map((r) => r.dataset.layerId));
const before = await order();
const grip0 = rows.nth(0).getByTestId('layer-grip'), row2 = await rows.nth(2).boundingBox();
const g = await grip0.boundingBox();
await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await p.mouse.down();
await p.mouse.move(g.x + g.width / 2, row2.y + row2.height * 0.8, { steps: 8 }); await p.mouse.up(); await settle(600);
const after = await order();
const zs = await S(() => window.__studio.getState().currentPost().elements.map((e) => [e.id, e.zIndex]));
const zOf = Object.fromEntries(zs);
check('Drag a layer down two rows: the order and zIndex change', after[2] === before[0] && after[0] === before[1] && zOf[before[0]] < zOf[before[2]], `${before.slice(0, 3).join(',')} → ${after.slice(0, 3).join(',')}`);
const lockVisible = await rows.nth(1).getByTestId('layer-lock').evaluate((b) => getComputedStyle(b).opacity);
check('Lock and hide buttons are visible without hovering', Number(lockVisible) >= 0.5, `opacity ${lockVisible}`);
await S(() => window.__studio.getState().undo()); await settle(500);
check('Undo puts the layer back', JSON.stringify(await order()) === JSON.stringify(before));
await rows.nth(0).getByTestId('layer-name').dblclick(); await settle(200);
await p.getByTestId('layer-name-input').fill('العنوان الكبير'); await p.keyboard.press('Enter'); await settle(500);
const renamedId = before[0];
check('Double-click renames a layer', (await el(renamedId)).name === 'العنوان الكبير' && (await rows.nth(0).getByTestId('layer-name').textContent()) === 'العنوان الكبير');
await p.locator('[data-el-id="trackc-a"]').click();
await p.locator('[data-layer-id="trackc-b"] [data-testid="layer-name"]').click({ modifiers: ['Shift'] }); await settle(400);
check('Shift+click in the Layers panel adds to the group; the arrange bar shows', (await S(() => window.__studio.getState().selectedElementIds.length)) === 2 && await p.getByTestId('arrange-bar').isVisible());
await p.screenshot({ path: path.join(SHOTS, '10-layers-panel-desktop.png') });

// ── 6. Persistence: the new fields survive a reload ───────────────────
await S(() => window.__studio.getState().updateElement('trackc-a', { arc: 60 })); await settle(3000);
await p.reload({ waitUntil: 'load' });
await waitFor(() => S((id) => window.__studio?.getState().posts.some((x) => x.id === id), pid), 20000); await settle(1200);
await S((id) => window.__studio.getState().selectPost(id), pid); await settle(1200);
const r1 = await el(renamedId), ra = await el('trackc-a');
check('After a reload: layer name, tashkeel colour, outline, shadow and arc are kept', r1?.name === 'العنوان الكبير' && ra?.tashkeelColor === '#D4A017' && ra?.strokeWidth === 3 && ra?.shadowColor === '#1E5BD8' && ra?.arc === 60,
  JSON.stringify({ name: r1?.name, tashkeelColor: ra?.tashkeelColor, strokeWidth: ra?.strokeWidth, arc: ra?.arc }));

// ── 7. Screenshots: effects panel (desktop) and phone ──────────────────
await p.locator('[data-el-id="trackc-a"]').click(); await settle(400);
if (await p.getByTestId('text-effects-toggle').isVisible()) { await p.getByTestId('text-effects-toggle').click(); await settle(400); }
await p.getByTestId('text-effects').scrollIntoViewIfNeeded().catch((e) => console.log('effects panel not scrollable:', e.message));
await p.screenshot({ path: path.join(SHOTS, '11-text-effects-desktop.png') });
await p.setViewportSize({ width: 375, height: 812 }); await settle(1500);
await p.screenshot({ path: path.join(SHOTS, '12-phone-375.png') });
await p.setViewportSize({ width: 1440, height: 900 }); await settle(800);

check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
await tidy();
fs.writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
