// Flip + opacity-keys test (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8803 QABAS_DATA_DIR=/tmp/qabas-agent-3 CHROME_PATH=/usr/bin/google-chrome npm run test:flip
// An image that is red on the left and blue on the right is flipped with Shift+H / the Inspector button; the canvas AND the
// exported PNG must show it mirrored. Text is never flipped. Digit keys set opacity (one undo step each) but not while typing.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8803';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test makes and exports posts: run it on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch (e) { console.warn('waiting:', e.message); } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const exportsDir = path.join(DATA, 'exports');
fs.mkdirSync(exportsDir, { recursive: true });
const seen = new Set(fs.readdirSync(exportsDir));

await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => !!window.__studio), 60000); await p.waitForTimeout(1500);
// a fresh post with one image (red left half, blue right half) next to the text it came with
const ids = await p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 100; c.height = 100; const x = c.getContext('2d');
  x.fillStyle = '#e00000'; x.fillRect(0, 0, 50, 100); x.fillStyle = '#0000e0'; x.fillRect(50, 0, 50, 100);
  window.__studio.getState().newPost();
  const img = { id: 'flip-img', type: 'image', x: 50, y: 50, width: 60, height: 30, rotation: 0, opacity: 1, zIndex: 50, src: c.toDataURL('image/png'), fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 0 };
  window.__studio.getState().addElement(img);
  const text = window.__studio.getState().currentPost().elements.find((e) => e.type === 'headline' || e.type === 'paragraph' || e.type === 'verse');
  return { img: 'flip-img', text: text?.id };
});
await p.waitForTimeout(800);
const el = (id) => p.evaluate((i) => window.__studio.getState().currentPost().elements.find((e) => e.id === i), id);
const tf = (id) => p.evaluate((i) => document.querySelector(`[data-el-id="${i}"]`)?.style.transform ?? '', id);
const hist = () => p.evaluate(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });
const select = async (id) => { await p.evaluate((i) => { if (i) window.__studio.getState().setSelection([i], i); else window.__studio.getState().selectElement(null); document.activeElement?.blur?.(); }, id); await p.waitForTimeout(250); };

// export through the real Export button, then read two pixels of the saved PNG
async function sample() {
  await p.evaluate(() => window.__studio.getState().setLeftDock('render')); await p.waitForTimeout(500);
  await p.getByTestId('export-btn').click();
  await waitFor(async () => (await p.getByTestId('export-anyway').isVisible()) || fs.readdirSync(exportsDir).some((f) => !seen.has(f) && f.endsWith('.png')), 60000);
  if (await p.getByTestId('export-anyway').isVisible()) await p.getByTestId('export-anyway').click();
  await waitFor(() => fs.readdirSync(exportsDir).some((f) => !seen.has(f) && f.endsWith('.png')), 60000);
  const f = fs.readdirSync(exportsDir).filter((x) => !seen.has(x) && x.endsWith('.png')).sort().pop();
  seen.add(f);
  const b64 = fs.readFileSync(path.join(exportsDir, f)).toString('base64');
  return p.evaluate(async (data) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + data; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const px = (fx, fy) => Array.from(x.getImageData(Math.round(fx * im.width), Math.round(fy * im.height), 1, 1).data.slice(0, 3));
    return { left: px(0.3, 0.5), right: px(0.7, 0.5) };
  }, b64);
}

await select(ids.img);
await p.keyboard.press('Shift+H');
await p.waitForTimeout(300);
const e1 = await el(ids.img);
check('Shift+H mirrors the image (flipH set)', e1.flipH === true, `flipH=${e1.flipH}`);
check('the canvas element is drawn with scale(-1, 1)', /scale\(-1, 1\)/.test(await tf(ids.img)), await tf(ids.img));
check('Shift+H did not hide the element (plain H still hides)', !e1.hidden);
await p.keyboard.press('Shift+V');
await p.waitForTimeout(200);
check('Shift+V mirrors top-bottom', (await el(ids.img)).flipV === true && /scale\(-1, -1\)/.test(await tf(ids.img)), await tf(ids.img));
await p.keyboard.press('Shift+V');
await p.waitForTimeout(200);
check('Shift+V again undoes the mirror (toggle)', (await el(ids.img)).flipV !== true, `flipV=${(await el(ids.img)).flipV}`);
const hBtn = p.getByTestId('flip-h');
check('Inspector shows the Flip buttons for an image', await hBtn.isVisible());
await hBtn.click(); await p.waitForTimeout(200);
check('Inspector Flip-horizontal button toggles it back', (await el(ids.img)).flipH !== true);
await hBtn.click(); await p.waitForTimeout(200);
check('Inspector button shows the pressed state', (await hBtn.getAttribute('aria-pressed')) === 'true');
await p.screenshot({ path: `${SHOTS}/flip-01-canvas.png` });

// the exported PNG shows the same mirror: the image spans 20%..80% of the width; red must now be on the RIGHT
await select(null);
const mirrored = await sample();
check('exported PNG: red on the RIGHT, blue on the LEFT (mirrored)', mirrored.right[0] > 150 && mirrored.right[2] < 80 && mirrored.left[2] > 150 && mirrored.left[0] < 80, `left=${mirrored.left} right=${mirrored.right}`);
await select(ids.img);
await p.keyboard.press('Shift+H'); await p.waitForTimeout(200);
await select(null);
const plain = await sample();
check('exported PNG after flipping back: red LEFT, blue RIGHT', plain.left[0] > 150 && plain.left[2] < 80 && plain.right[2] > 150, `left=${plain.left} right=${plain.right}`);

// text is never mirrored, and Shift+H does not hide it
if (ids.text) {
  await select(ids.text);
  const before = await el(ids.text);
  await p.keyboard.press('Shift+H'); await p.keyboard.press('Shift+V'); await p.waitForTimeout(200);
  const after = await el(ids.text);
  check('Shift+H / Shift+V never flip text', !after.flipH && !after.flipV && !/scale/.test(await tf(ids.text)), await tf(ids.text));
  check('Shift+H on text does not hide it either', after.hidden === before.hidden);
  check('Inspector has no Flip button for text', (await p.getByTestId('flip-h').count()) === 0);
}

// opacity keys
await select(ids.img);
const h0 = await hist();
await p.keyboard.press('5'); await p.waitForTimeout(200);
check('key 5 sets opacity 50%', Math.abs((await el(ids.img)).opacity - 0.5) < 1e-9, `${(await el(ids.img)).opacity}`);
check('one undo step for the digit', (await hist()) === h0 + 1, `${h0} -> ${await hist()}`);
await p.keyboard.press('0'); await p.waitForTimeout(200);
check('key 0 sets opacity 100%', (await el(ids.img)).opacity === 1);
await p.keyboard.press('1'); await p.waitForTimeout(150);
check('key 1 sets opacity 10%', Math.abs((await el(ids.img)).opacity - 0.1) < 1e-9);
await p.keyboard.press('9'); await p.waitForTimeout(150);
check('key 9 sets opacity 90%', Math.abs((await el(ids.img)).opacity - 0.9) < 1e-9);
await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
check('Ctrl+Z undoes the last digit in one step', Math.abs((await el(ids.img)).opacity - 0.1) < 1e-9, `${(await el(ids.img)).opacity}`);
// not while typing in a field
await p.getByTestId('x-input').click().catch((e) => console.warn('x-input click', e.message));
const typing = await p.evaluate(() => { const a = document.activeElement; return !!a && /INPUT|TEXTAREA/.test(a.tagName); });
const was = (await el(ids.img)).opacity;
await p.keyboard.press('7'); await p.waitForTimeout(200);
check('digits typed into a field do not change opacity', typing && (await el(ids.img)).opacity === was, `typing=${typing}`);
await p.keyboard.press('Escape');
await select(ids.img);
await p.keyboard.press('5'); await p.waitForTimeout(300);
await p.screenshot({ path: `${SHOTS}/flip-02-opacity.png` });
check('no page errors', errors.length === 0, errors.join(' | '));
await b.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
