// Colour harmony test (run with the studio open: `npm run test:harmony`)
// Checks the "Matching colours" row in the colour picker like a user, plus the colour maths on their own.
// The post it makes is moved to data/_to_delete/ at the end. Nothing is exported.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8765';
const SHOTS = path.join(DATA, 'test-shots', 'harmony');
fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0, passes = 0;
function check(step, ok, detail = '') { if (ok) passes++; else fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto(STUDIO_URL, { waitUntil: 'load' });
await p.waitForFunction(() => window.__studio?.getState().posts.length > 0, null, { timeout: 30000 });
await p.waitForTimeout(800);
const id = await p.evaluate(() => window.__studio.getState().newPost('hairline-classic'));
await p.waitForTimeout(900);

// the colour maths on their own (Node strips the types of the real module)
const { harmonies, hexToHsl, hslToHex } = await import('../../src/lib/editor/prefs/colorHarmony.ts');
const rt = ['#2b3a67', '#fdf6e3', '#c0392b', '#808080', '#000000'].every((h) => { const c = hexToHsl(h); const back = hslToHex(c.h, c.s, c.l); return back === h; });
check('hex -> HSL -> hex round trip', rt);
check('red complement is cyan', harmonies('#ff0000')[0].hex === '#00ffff', harmonies('#ff0000')[0].hex);
check('analogous of red are 30 degrees either side', harmonies('#ff0000')[1].hex === '#ff0080' && harmonies('#ff0000')[2].hex === '#ff8000', harmonies('#ff0000').slice(1, 3).map((h) => h.hex).join(' '));
check('unreadable colour gives no suggestions', harmonies('linear-gradient(red,blue)').length === 0);

// open the Ink picker (second colour control of the palette block)
await p.evaluate(() => window.__studio.getState().updatePalette({ ink: '#2b3a67', paper: '#fdf6e3' }));
await p.waitForTimeout(400);
const openers = p.locator('[data-testid="color-open"]');
const n = await openers.count();
let inkIdx = -1;
for (let i = 0; i < n; i++) {
  if (await openers.nth(i).evaluate((el) => getComputedStyle(el.querySelector('span')).backgroundColor === 'rgb(43, 58, 103)')) { inkIdx = i; break; }
}
check('ink colour picker found', inkIdx >= 0, `${n} pickers`);
await openers.nth(inkIdx).click();
await p.waitForTimeout(300);

const sw = p.getByTestId('harmony-swatch');
check('Matching colours row shows 7 swatches', (await sw.count()) === 7, String(await sw.count()));
const colors = await sw.evaluateAll((els) => els.map((e) => e.getAttribute('data-color')));
check('swatches are distinct and different from the current colour', new Set(colors).size === 7 && !colors.includes('#2b3a67'), colors.join(' '));
// complement of #2b3a67 (hue ~224) sits near hue 44: a warm colour, red > blue
const comp = colors[0];
const rgb = [1, 3, 5].map((i) => parseInt(comp.slice(i, i + 2), 16));
check('complement is warm (red above blue)', rgb[0] > rgb[2], comp);
// ramp: darker ones darker than the colour, lighter ones lighter (by red+green+blue sum)
const sum = (c) => [1, 3, 5].reduce((a, i) => a + parseInt(c.slice(i, i + 2), 16), 0);
check('ramp goes dark to light', sum(colors[3]) < sum(colors[4]) && sum(colors[4]) < sum('#2b3a67') && sum('#2b3a67') < sum(colors[5]) && sum(colors[5]) < sum(colors[6]));
// contrast marks agree with real contrast
const marks = await p.getByTestId('harmony-pass').evaluateAll((els) => els.map((e) => e.getAttribute('data-pass')));
check('each swatch has a pass/fail mark', marks.length === 7 && marks.every((m) => m === 'yes' || m === 'no'), marks.join(','));
const lum = (c) => { const v = [1, 3, 5].map((i) => { const x = parseInt(c.slice(i, i + 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratio = (a, c) => (Math.max(lum(a), lum(c)) + 0.05) / (Math.min(lum(a), lum(c)) + 0.05);
check('marks match real WCAG 4.5 contrast against the paper', colors.every((c, i) => (ratio(c, '#fdf6e3') >= 4.5) === (marks[i] === 'yes')), marks.join(','));
// a pale ink must show at least one failing mark
await p.keyboard.press('Escape');
await p.evaluate(() => window.__studio.getState().updatePalette({ ink: '#e8c9a0' }));
await p.waitForTimeout(300);
await p.locator('[data-testid="color-open"]').nth(inkIdx).click();
await p.waitForTimeout(300);
const marks2 = await p.getByTestId('harmony-pass').evaluateAll((els) => els.map((e) => e.getAttribute('data-pass')));
check('a pale ink shows failing marks', marks2.includes('no'), marks2.join(','));
await p.keyboard.press('Escape');
await p.evaluate(() => window.__studio.getState().updatePalette({ ink: '#2b3a67' }));
await p.waitForTimeout(300);
await p.locator('[data-testid="color-open"]').nth(inkIdx).click();
await p.waitForTimeout(300);
await p.screenshot({ path: path.join(SHOTS, 'harmony.png') });

// clicking applies as one undo step
const before = await p.evaluate(() => window.__studio.getState().undoStack[window.__studio.getState().currentPost().id]?.length ?? 0);
await sw.nth(0).click();
await p.waitForTimeout(300);
const after = await p.evaluate(() => { const s = window.__studio.getState(); return { ink: s.currentPost().palette.ink, len: s.undoStack[s.currentPost().id]?.length ?? 0 }; });
check('clicking the complement sets the ink', after.ink.toLowerCase() === comp.toLowerCase(), after.ink);
check('that is exactly one undo step', after.len - before === 1, `${before} -> ${after.len}`);
await p.evaluate(() => window.__studio.getState().undo());
await p.waitForTimeout(200);
check('one undo restores the ink', (await p.evaluate(() => window.__studio.getState().currentPost().palette.ink)) === '#2b3a67');
check('no page errors', errors.length === 0, errors.join('|'));

await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
await p.waitForTimeout(1000);
await b.close();
console.log(`\n${passes}/${passes + fails} passed`);
process.exit(fails ? 1 : 0);
