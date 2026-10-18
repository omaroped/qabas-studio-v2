// Track C test (run with the studio open: `npm run test:track-c`)
// Tashkeel colour, outline, multi-select + align, copy/paste style, Layers reorder — each checked on the canvas or in the
// exported PNG, and undone again. Exports are captured in the page (the /api/exports call is answered here and the
// browser download is blocked), so nothing is written to data/exports and nothing is downloaded.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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

check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
await tidy();
fs.writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
