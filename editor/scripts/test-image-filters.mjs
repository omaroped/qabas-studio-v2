// Image filters + real crop test (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8810 CHROME_PATH=/usr/bin/google-chrome npm run test:image-filters
// Puts a two-colour photo (left red, right blue, with a green stripe in the left edge) on a new post, then checks
// on the canvas AND in the exported PNG (pixels read with sharp) that brightness, contrast, saturation, tint,
// duotone and crop change what is drawn, that the original photo is untouched and a drag is one undo step.
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8810';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test makes and exports posts: run it on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const settle = (ms = 700) => p.waitForTimeout(ms);

// the test photo: 400x200, left half red (200,40,40), right half blue (40,40,200); a 80px-wide white column at the far left (the box crops 10% off each side, so ~10% of the box shows white)
const W = 400, H = 200;
const raw = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 3;
  const c = x < 80 ? [255, 255, 255] : x < W / 2 ? [200, 40, 40] : [40, 40, 200];
  raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2];
}
const photo = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
const photoUrl = `data:image/png;base64,${photo.toString('base64')}`;

await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => !!window.__studio), 60000); await settle(1500);
await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await settle(300);
await p.getByTestId('new-post').click(); await settle(1200);
await p.evaluate(() => window.__studio.getState().applyStyle('bold-hook')); await settle(1500);

// put the photo on the canvas: a big image element on top of everything (the element is the whole centre of the post)
const elId = await p.evaluate((src) => {
  const s = window.__studio.getState();
  const post = s.currentPost();
  const id = 'imgfilter1';
  s.addElement({ id, type: 'image', x: 50, y: 50, width: 80, height: 40, rotation: 0, opacity: 1, zIndex: 999, src, fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 0 });
  return post ? id : null;
}, photoUrl);
// only the photo stays, so the contrast check does not complain about text lying under a darkened photo
await p.evaluate((id) => { const st = window.__studio.getState(); for (const e of st.currentPost().elements) if (e.id !== id) st.removeElement(e.id); }, elId);
await settle(1200);
const el = () => p.evaluate((id) => window.__studio.getState().currentPost().elements.find((e) => e.id === id), elId);
const undoDepth = () => p.evaluate(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });

// where the photo is on the exported 1080-wide PNG
const box = await p.evaluate(() => {
  const c = document.querySelector('.studio-canvas').getBoundingClientRect();
  const i = [...document.querySelectorAll('.studio-canvas img')].find((m) => m.src.startsWith('data:image/png'));
  const r = i.getBoundingClientRect(); const k = 1080 / c.width;
  return { x: (r.left - c.left) * k, y: (r.top - c.top) * k, w: r.width * k, h: r.height * k };
});
check('Photo is on the canvas', box.w > 500 && box.h > 300, JSON.stringify(box));

async function exportPng(tag) {
  const before = new Set(fs.readdirSync(`${DATA}/exports`));
  await p.getByTestId('topbar-export').click();
  await waitFor(() => fs.readdirSync(`${DATA}/exports`).some((f) => !before.has(f)), 20000); await settle(400);
  const f = fs.readdirSync(`${DATA}/exports`).filter((n) => !before.has(n))[0];
  if (!f) { await p.screenshot({ path: `${SHOTS}/imgfilter-export-fail.png` }); console.error(await p.evaluate(() => JSON.stringify((window.__qa || []).slice(0, 5)))); }
  const buf = fs.readFileSync(`${DATA}/exports/${f}`);
  fs.copyFileSync(`${DATA}/exports/${f}`, `${SHOTS}/imgfilter-${tag}.png`);
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  return (fx, fy) => { // pixel at a fraction of the photo box
    const x = Math.round(box.x + fx * box.w), y = Math.round(box.y + fy * box.h);
    const o = (y * info.width + x) * info.channels; return [data[o], data[o + 1], data[o + 2]];
  };
}
const near = (a, c, tol = 14) => a.every((v, i) => Math.abs(v - c[i]) <= tol);
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const patch = async (u) => { await p.evaluate(([id, patch]) => window.__studio.getState().updateElement(id, patch), [elId, u]); await settle(700); };

// 0. baseline
let px = await exportPng('0-original');
const L0 = px(0.3, 0.5), R0 = px(0.8, 0.5);
const W0 = px(0.02, 0.5);
check('Baseline export: far left is white, then red, right is blue', near(W0, [255, 255, 255]) && near(L0, [200, 40, 40]) && near(R0, [40, 40, 200]), `${W0} ${L0} ${R0}`);

// 1. brightness / contrast / saturation
await patch({ brightness: 50 });
px = await exportPng('1-dark');
check('Brightness 50 darkens the exported photo', lum(px(0.3, 0.5)) < lum(L0) * 0.7, `${px(0.3, 0.5)} vs ${L0}`);
await patch({ brightness: undefined, saturation: 0 });
px = await exportPng('2-grey');
const g = px(0.3, 0.5);
check('Saturation 0 makes the exported photo grey', Math.max(...g) - Math.min(...g) < 6, `${g}`);
await patch({ saturation: undefined, contrast: 200 });
px = await exportPng('3-contrast');
const cl = px(0.3, 0.5);
check('Contrast 200 pushes the colours apart in the export', Math.abs(cl[0] - cl[1]) > Math.abs(L0[0] - L0[1]) + 40, `${cl} vs ${L0}`);
await patch({ contrast: undefined, tint: 100 });
px = await exportPng('4-tint');
const tw = px(0.02, 0.5), tb = px(0.8, 0.5);
check('Warm tint makes the white warm (red above blue) and the blue duller in the export', tw[0] - tw[2] > 30 && tb[2] < 150, `${tw} ${tb}`);

// 2. duotone
await patch({ tint: undefined, duotone: true, duoDark: '#102030', duoLight: '#F0E0A0' });
const onCanvas = await p.evaluate(() => [...document.querySelectorAll('.studio-canvas img')].find((m) => m.src.startsWith('data:image/png')).style.filter);
check('Duotone is a CSS filter pointing at an SVG filter inside the element', /url\(["']?#duo/.test(onCanvas), onCanvas);
px = await exportPng('5-duotone');
const dw = px(0.02, 0.5), dr = px(0.3, 0.5), db = px(0.8, 0.5);
const inRange = (c) => c[0] >= 0x10 - 6 && c[0] <= 0xF0 + 6 && c[1] >= 0x20 - 6 && c[1] <= 0xE0 + 6 && c[2] >= 0x30 - 6 && c[2] <= 0xA0 + 6;
check('Duotone: white maps to the light colour in the PNG', near(dw, [0xF0, 0xE0, 0xA0], 10), `${dw}`);
check('Duotone: red maps to the exact ramp colour for its brightness (81,88,80)', near(dr, [81, 88, 80], 8), `${dr}`);
check('Duotone: blue (darker) is on the ramp too, closer to the dark colour', inRange(db) && lum(db) < lum(dr), `${db}`);
await patch({ duotone: undefined });

// 3. crop: cut the left 20% (the white column + some red) and the right 10%
await patch({ cropL: 20 });
const dims = await p.evaluate(() => { const i = document.querySelector('[data-testid="image-cropped"]'); return i ? { w: i.getBoundingClientRect().width } : null; });
check('Crop renders the cropped placement', !!dims);
px = await exportPng('6-crop');
// the white column (x<10% of the photo) is cut away: the left edge of the box is now red, not white
const e0 = px(0.02, 0.5);
check('Crop 20% left: the white column is gone, the left edge is red', near(e0, [200, 40, 40]), `${e0}`);
check('Crop keeps the colour split (right side still blue)', near(px(0.9, 0.5), [40, 40, 200]));
// ratio: crop left 20 + right 50 shows red only after 20..50% of the photo: split at 50% of the photo -> all red
await patch({ cropL: 20, cropR: 50 });
px = await exportPng('7-crop-red');
check('Crop 20% left / 50% right shows only the red part (the blue half is cut)', near(px(0.1, 0.5), [200, 40, 40]) && near(px(0.9, 0.5), [200, 40, 40]), `${px(0.1, 0.5)} ${px(0.9, 0.5)}`);
check('The original photo is never modified (src unchanged)', (await el()).src === photoUrl);
await patch({ cropL: undefined, cropR: undefined });

// 4. UI: the inspector rows exist, a drag is one undo step, and every string is translated
await p.evaluate((id) => window.__studio.getState().selectElement(id), elId); await settle(500);
const sec = p.getByTestId('image-filters');
if (!(await sec.isVisible())) { // the Image section may be folded
  const head = p.getByText('Image', { exact: true }).first();
  await head.click().catch((e) => console.error('open Image section:', e.message)); await settle(400);
}
await sec.scrollIntoViewIfNeeded().catch((e) => console.error('scroll:', e.message));
check('Inspector shows the photo filter rows and the crop rows', (await sec.isVisible()) && (await p.getByTestId('image-brightness').count()) > 0 && (await p.getByTestId('image-crop-left').count()) > 0);
const input = p.getByTestId('image-brightness');
const d0 = await undoDepth();
const bb = await input.boundingBox();
await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down();
for (let i = 1; i <= 12; i++) await p.mouse.move(bb.x + bb.width / 2 + i * 6, bb.y + bb.height / 2);
await p.mouse.up(); await settle(500);
const v1 = (await el()).brightness;
check('Dragging the brightness number changes it', typeof v1 === 'number' && v1 !== 100, `brightness ${v1}`);
check('That whole drag is exactly one undo step', (await undoDepth()) === d0 + 1, `${d0} -> ${await undoDepth()}`);
await p.evaluate(() => window.__studio.getState().undo()); await settle(400);
check('One undo puts brightness back', ((await el()).brightness ?? 100) === 100);
await p.screenshot({ path: `${SHOTS}/imgfilter-inspector.png` });

check('No page errors', errors.length === 0, errors[0]);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
