// Paste-replace + Alt-measure test (run against a TEST studio, never 8765):
//   STUDIO_URL=http://127.0.0.1:8804 CHROME_PATH=/usr/bin/google-chrome npm run test:paste-measure
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8804';
if (/:8765\b/.test(STUDIO_URL)) { console.error('Run this on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
function check(step, ok, detail = '') { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const S = (fn, arg) => p.evaluate(fn, arg);

await p.goto(STUDIO_URL, { waitUntil: 'load' });
await p.waitForFunction(() => window.__studio?.getState().posts.length >= 0, null, { timeout: 60000 });
await p.waitForTimeout(1500);
await S(() => window.__studio.getState().newPost());
await p.waitForTimeout(800);
const els = await S(() => window.__studio.getState().currentPost().elements.map((e) => ({ id: e.id, type: e.type, text: e.text, x: e.x, y: e.y, width: e.width, height: e.height, zIndex: e.zIndex })));
const texty = els.filter((e) => e.text && e.type !== 'counter');
const A = texty[0], B = texty[1];
check('test post has two text elements', !!A && !!B && A.id !== B.id && A.text !== B.text);
const idxB = els.findIndex((e) => e.id === B.id);

// ---- paste-replace
await S((id) => window.__studio.getState().copyElement(id), A.id);
await S((id) => window.__studio.getState().selectElement(id), B.id);
await p.mouse.move(5, 5);
await p.keyboard.press('Control+Shift+V');
await p.waitForTimeout(400);
let after = await S(() => window.__studio.getState().currentPost().elements.map((e) => ({ id: e.id, text: e.text, x: e.x, y: e.y, width: e.width, height: e.height, zIndex: e.zIndex })));
check('no element added', after.length === els.length, `${els.length} -> ${after.length}`);
const nb = after[idxB];
check('same slot: id, box, layer kept', nb.id === B.id && nb.x === B.x && nb.y === B.y && nb.width === B.width && nb.height === B.height && nb.zIndex === B.zIndex);
check('content is the copy', nb.text === A.text, nb.text?.slice(0, 20));
check('still selected', (await S(() => window.__studio.getState().selectedElementId)) === B.id);
await S(() => window.__studio.getState().undo());
after = await S(() => window.__studio.getState().currentPost().elements.map((e) => e.text));
check('one undo restores', after[idxB] === B.text && after.length === els.length);
// plain Ctrl+V still pastes a new element
await S((id) => window.__studio.getState().selectElement(id), B.id);
await p.keyboard.press('Control+v');
await p.waitForTimeout(300);
check('plain Ctrl+V still adds a copy', (await S(() => window.__studio.getState().currentPost().elements.length)) === els.length + 1);
await S(() => window.__studio.getState().undo());

// ---- alt-measure
await S((id) => window.__studio.getState().selectElement(id), A.id);
await p.waitForTimeout(300);
const bb = await p.locator(`.studio-canvas [data-el-id="${B.id}"]`).first().boundingBox();
await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
check('no labels without Alt', (await p.locator('[data-testid="measure-gap"]').count()) === 0);
await p.keyboard.down('Alt');
await p.mouse.move(bb.x + bb.width / 2 + 2, bb.y + bb.height / 2 + 2);
await p.waitForTimeout(300);
const n = await p.locator('[data-testid="measure-gap"]').count();
check('Alt over another element shows distances', n > 0, `${n} labels`);
const txt = await p.locator('[data-testid="measure-gap"] span').allTextContents();
check('labels are numbers (px)', txt.length > 0 && txt.every((t) => /^\d+$/.test(t)), txt.join(','));
check('labels live in the editor-only overlay', await p.locator('[data-testid="measure-gap"]').first().evaluate((el) => !!el.closest('[data-editor-only]')));
await p.screenshot({ path: path.join(SHOTS, 'alt-measure.png') });
// bare paper: distances to the post edge
const canvas = await p.locator('.studio-canvas').first().boundingBox();
let bare = null;
for (let y = 0.02; y < 0.98 && !bare; y += 0.04) for (let x = 0.02; x < 0.98 && !bare; x += 0.04) {
  const pt = { x: canvas.x + canvas.width * x, y: canvas.y + canvas.height * y };
  if (await p.evaluate((q) => !document.elementFromPoint(q.x, q.y)?.closest('[data-el-id]'), pt)) bare = pt;
}
await p.mouse.move(bare.x, bare.y);
await p.mouse.move(bare.x + 1, bare.y + 1);
await p.waitForTimeout(300);
check('Alt over bare paper shows distances to the edge', (await p.locator('[data-testid="measure-gap"]').count()) > 0);
await p.screenshot({ path: path.join(SHOTS, 'alt-measure-edge.png') });
await p.keyboard.up('Alt');
await p.waitForTimeout(300);
check('labels vanish when Alt is released', (await p.locator('[data-testid="measure-gap"]').count()) === 0);
check('no page errors', errors.length === 0, errors.join(' | '));
await b.close();
const fails = results.filter((r) => !r).length;
console.log(`${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
