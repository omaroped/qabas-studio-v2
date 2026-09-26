// Click-test (run with the studio open: `npm run test:click`)
// Operates the running editor like a user and prove each step changed the canvas AND the saved file.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SHOTS = path.join(ROOT, 'data', 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const DATA = path.join(ROOT, 'data');
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto('http://localhost:8765', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);

const canvas = () => p.locator('.studio-canvas');
const snap = async (name) => { const buf = await canvas().screenshot({ path: `${SHOTS}/${name}.png` }); return buf.toString('base64'); };
const post = () => p.evaluate(() => window.__studio.getState().currentPost());
const disk = (id) => JSON.parse(fs.readFileSync(`${DATA}/posts/${id}.json`, 'utf8'));
const settle = (ms = 900) => p.waitForTimeout(ms);
const qa = () => p.evaluate(() => (window.__qa || []).filter((i) => i.severity === 'error').map((i) => i.message));
const exportsCount = () => fs.existsSync(`${DATA}/exports`) ? fs.readdirSync(`${DATA}/exports`).length : 0;
// poll a condition (the first run after starting the studio compiles pages/API routes on demand)
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

// 1. New post
await p.locator('aside button').first(); // rail
await p.evaluate(() => window.__studio.getState().setLeftDock('posts'));
await settle(300);
const before = (await post())?.id;
await p.getByRole('button', { name: 'New' }).click(); await settle();
const created = await post();
check('New post creates a post and saves it to disk', created.id !== before && await waitFor(() => fs.existsSync(`${DATA}/posts/${created.id}.json`)));

// 2. Pick a style
await p.evaluate(() => window.__studio.getState().setLeftDock('styles')); await settle(300);
const s0 = await snap('01-before-style');
await p.locator('aside').getByText('Coral Glossary', { exact: true }).click(); await settle();
const s1 = await snap('02-style-coral');
check('Picking a style changes the canvas and the saved file', s0 !== s1 && disk(created.id).styleId === 'coral-glossary');

// 3. Click the bayt on the canvas -> inspector shows only that element
const verse = p.locator('[data-el-type="verse"]').first();
await verse.click(); await settle(300);
const sel = await p.evaluate(() => window.__studio.getState().selectedElement());
check('Clicking the bayt selects it and opens its settings', sel?.type === 'verse' && await p.getByTestId('font-picker').isVisible());
const vid = sel.id;

// 4. Change its font from my local fonts
await p.getByTestId('font-picker').click(); await settle(600);
// 4a. The open font list must not push the inspector off the screen, and favorites come first
const wide = await p.evaluate(() => {
  const vp = [...document.querySelectorAll('[data-slot="scroll-area-viewport"]')].find((v) => v.querySelector('[data-testid="font-picker"]'));
  return vp ? { sw: vp.scrollWidth, cw: vp.clientWidth } : null;
});
const firstGroup = await p.locator('[data-testid="font-group"]').first().textContent().catch(() => '');
const famList = await p.evaluate(() => fetch('/api/fonts').then((r) => r.json()).then((d) => d.families));
const nan = famList.find((f) => f.family === 'NaN SuperX Serif Display AR-TRIAL');
await p.screenshot({ path: `${SHOTS}/03a-font-list-open.png` });
check('Font list opens inside the inspector without cutting it off; favorites listed first; Arabic fonts without tatweel are not "Latin"',
  wide && wide.sw <= wide.cw + 1 && (!famList.some((f) => f.favorite) || /favorites/i.test(firstGroup)) && (!nan || nan.script !== 'latin'),
  `${wide?.sw}/${wide?.cw}px, first group: ${firstGroup}${nan ? ', NaN SuperX: ' + nan.script : ''}`);
await p.locator('[data-font="Scheherazade New"]').click(); await settle();
const fam = await p.evaluate((id) => getComputedStyle(document.querySelector(`[data-el-id="${id}"] [data-text-inner]`)).fontFamily, vid);
const s2 = await snap('03-font-scheherazade');
check('Changing the font changes the bayt on canvas and on disk', fam.includes('Scheherazade New') && s2 !== s1 && disk(created.id).elements.find((e) => e.id === vid).fontFamily === 'Scheherazade New', fam);

// 5. Change the size
await p.getByTestId('size-input').fill('70'); await settle();
const d5 = disk(created.id).elements.find((e) => e.id === vid);
const s3 = await snap('04-size-70');
check('Typing a size sets it (auto-fit off) and changes the canvas', d5.fontSize === 70 && d5.fontSizeAuto === false && s3 !== s2);

// 6. Make it too big -> QA blocks export
await p.getByTestId('size-input').fill('160'); await settle(1200);
const errs6 = await qa();
await snap('05-too-big');
const exBefore = exportsCount();
await p.getByTestId('topbar-export').click(); await settle(1500);
check('Oversized text is flagged and export is BLOCKED', errs6.length > 0 && exportsCount() === exBefore, errs6[0]);

// 7. Undo twice -> back to 70, then original fit
await p.locator('body').click({ position: { x: 700, y: 880 } }); // focus away from inputs
await p.keyboard.press('Control+z'); await settle();
const d7 = disk(created.id).elements.find((e) => e.id === vid);
check('Ctrl+Z undoes the last change (size back to 70)', d7.fontSize === 70, `size=${d7.fontSize}`);

// 8. Accent one word with *...*
await verse.click(); await settle(300);
const txt = (await post()).elements.find((e) => e.id === vid).text;
const words = txt.split(' ');
words[1] = `*${words[1]}*`;
await p.getByTestId('content-input').fill(words.join(' ')); await settle();
const accents = await p.locator(`[data-el-id="${vid}"] .marker-accent`).count();
const s4 = await snap('06-accent-word');
check('Marking a word *accent* colors it on canvas', accents === 1 && s4 !== s3);

// 9. Bayt layout: side-by-side
await p.getByTestId('bayt-select').click(); await p.getByRole('option', { name: /Side-by-side/ }).click(); await settle();
const cols = await p.evaluate((id) => { const g = document.querySelector(`[data-el-id="${id}"] [data-text-inner] > div`); return g ? getComputedStyle(g).gridTemplateColumns : ''; }, vid);
const s5 = await snap('07-side-by-side');
check('Side-by-side (diwan) really lays sadr and ajuz on one row', cols.split(' ').length === 2 && s5 !== s4 && disk(created.id).elements.find((e) => e.id === vid).baytLayout === 'side-by-side', cols);

// 10. Drag the bayt with the mouse
const box = await verse.boundingBox();
const x0 = disk(created.id).elements.find((e) => e.id === vid).y;
await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await p.mouse.down(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 60, { steps: 8 }); await p.mouse.up(); await settle();
const x1 = disk(created.id).elements.find((e) => e.id === vid).y;
const s6 = await snap('08-dragged');
check('Dragging moves the bayt and saves the new position', x1 > x0 + 3 && s6 !== s5, `y ${x0.toFixed(1)} -> ${x1.toFixed(1)}`);

// 11. Texture
await p.keyboard.press('Escape'); await settle(300);
await p.getByTestId('texture-select').click(); await p.getByRole('option', { name: /Stone/i }).click(); await settle();
const s7 = await snap('09-texture-stone');
check('Choosing a texture changes the canvas and the file', s7 !== s6 && /stone/.test(disk(created.id).textureId), disk(created.id).textureId);

// 12. Wrong font for Arabic -> QA blocks
await verse.click(); await settle(300);
await p.getByTestId('font-picker').click(); await settle(300);
await p.locator('[data-font="Inter"]').click(); await settle(1500);
const errs12 = await qa();
check('A font that cannot draw Arabic is caught by QA', errs12.some((m) => m.includes('cannot draw')), errs12.find((m) => m.includes('cannot draw')));
await p.locator('body').click({ position: { x: 700, y: 880 } });
await p.keyboard.press('Control+z'); await settle(1500);

// 13. Turn Auto-fit back on (fixes the too-wide diwan row), then export
const pre = await qa();
console.log('   QA before export:', pre);
await verse.click(); await settle(300);
await p.locator('div:has(> label:text-is("Auto-fit")) button').click(); await settle(1500);
const post13 = await qa();
check('Turning Auto-fit on clears the problems', post13.length === 0, post13[0]);
const exB = exportsCount();
const dl = p.waitForEvent('download');
await p.getByTestId('topbar-export').click();
const download = await dl; await settle(800);
const files = fs.readdirSync(`${DATA}/exports`).sort((a, c) => fs.statSync(`${DATA}/exports/${c}`).mtimeMs - fs.statSync(`${DATA}/exports/${a}`).mtimeMs);
const png = fs.readFileSync(`${DATA}/exports/${files[0]}`);
const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
fs.copyFileSync(`${DATA}/exports/${files[0]}`, `${SHOTS}/10-exported.png`);
check('Export saves a 1080×1350 PNG to data/exports and downloads it', exportsCount() === exB + 1 && w === 1080 && h === 1350, `${files[0]} ${w}x${h}`);

// 14. Reload -> work is still there (from disk, not the browser)
await p.reload({ waitUntil: 'networkidle' }); await settle(1500);
const after = await p.evaluate((id) => window.__studio.getState().posts.find((x) => x.id === id), created.id);
check('After reload the post is loaded back from disk', !!after && after.elements.find((e) => e.id === vid)?.baytLayout === 'side-by-side');

check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
