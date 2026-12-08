// Click-test (run with the studio open: `npm run test:click`)
// Operates the running editor like a user and prove each step changed the canvas AND the saved file.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// some top-bar and rail controls live in a menu now: open it (if it is not open yet), then hand back the control
const inMenu = async (pg, menu, id) => { const b = pg.getByTestId(menu); if ((await b.getAttribute('aria-expanded')) !== 'true') { await b.click(); await pg.waitForTimeout(150); } return id.startsWith('nav ') ? pg.locator(id) : pg.getByTestId(id); };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8765';
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
// poll a condition (the first run after starting the studio compiles pages/API routes on demand)
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }

// posts that exist before the test: everything else was made by the test and is moved to data/_to_delete/ at the end
const postsBefore = new Set(fs.existsSync(path.join(DATA, 'posts')) ? fs.readdirSync(path.join(DATA, 'posts')).map((f) => f.replace(/\.json$/, '')) : []);
await p.goto(STUDIO_URL, { waitUntil: 'load' }); await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 20000); await p.waitForTimeout(1500);
// Omar's profile look (applies to all his posts): the preset steps change it, so it is put back at the end
const profileBefore = await p.evaluate(() => window.__studio.getState().activePresetId);
// put Omar's profile look back (the preset steps change it for every post that follows the profile) — also if the test crashes
async function restoreProfile() {
  if ((await p.evaluate(() => window.__studio.getState().activePresetId)) === profileBefore) return;
  await p.evaluate((id) => window.__studio.getState().setActivePreset(id), profileBefore); await p.waitForTimeout(4000);
  console.log(`   profile look restored to ${profileBefore ?? 'style colours'}`);
}
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, async (e) => {
  console.error(e);
  try { await restoreProfile(); } catch (e2) { console.error('Could not restore the profile look:', e2); }
  process.exit(1);
});
const TEST_PAGE = await (async () => { await waitFor(() => p.evaluate(() => !!window.__agentPage)); return p.evaluate(() => window.__agentPage); })();

// AI agent commands that name no page go to the studio tab, never to this script-driven test page — even after it
// clicks (a click sends a focus ping). Seen: new_post opened a post in the tab, then state/set_text hit the post this
// test had open. Checked with a stand-in studio tab; it runs only when no real studio tab is open on this server,
// so the test never sends a command to Omar's tab.
const agentInfo = () => fetch(`${STUDIO_URL}/api/agent`).then((r) => r.json());
await waitFor(async () => (await agentInfo()).botPages.includes(TEST_PAGE));
{
  const info = await agentInfo();
  let ok = info.botPages.includes(TEST_PAGE);
  let detail = ok ? 'a real studio tab is open: only the page check ran' : 'the test page is taken as a studio tab: agent commands can land in it';
  if (ok && !info.tabConnected) {
    const tabCtx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await tabCtx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })); // looks like a person's browser
    const tab = await tabCtx.newPage();
    await tab.goto(STUDIO_URL, { waitUntil: 'load' });
    await waitFor(async () => (await tab.evaluate(() => window.__studio?.getState().posts.length > 0)) && (await agentInfo()).tabConnected, 20000);
    const untargeted = (action, args) => fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args }) }).then((r) => r.json());
    await p.evaluate((page) => fetch('/api/agent/focus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page }) }), TEST_PAGE);
    const made = await untargeted('new_post', {});
    await p.evaluate(() => window.__studio.getState().newPost()); // the test page keeps working on its own post meanwhile
    const savedInStudio = made.ok && await waitFor(() => fs.existsSync(path.join(DATA, 'posts', `${made.result.id}.json`)));
    const st = await untargeted('state', {});
    const tabOpen = await tab.evaluate(() => window.__studio.getState().currentPostId);
    ok = savedInStudio && st.ok && st.result?.post?.id === made.result.id && tabOpen === made.result.id;
    detail = `made ${made.result?.id}; state says ${st.result?.post?.id}; tab shows ${tabOpen}; test page shows ${await p.evaluate(() => window.__studio.getState().currentPostId)}`;
    if (made.result?.id) {
      await tab.evaluate((id) => window.__studio.getState().deletePost(id), made.result.id);
      await waitFor(() => !fs.existsSync(path.join(DATA, 'posts', `${made.result.id}.json`)));
    }
    await tabCtx.close();
  }
  check('AI agent: a new post stays open in the studio tab after the save and a state call (commands never go to the test page)', ok, detail);
}

const canvas = () => p.locator('.studio-canvas');
const snap = async (name) => { const buf = await canvas().screenshot({ path: `${SHOTS}/${name}.png` }); return buf.toString('base64'); };
const post = () => p.evaluate(() => window.__studio.getState().currentPost());
const disk = (id) => JSON.parse(fs.readFileSync(`${DATA}/posts/${id}.json`, 'utf8'));
const settle = (ms = 900) => p.waitForTimeout(ms);
// wait until the check of the current post has finished (checks on photo posts read the pixels and take a moment)
const qa = async () => { await waitFor(() => p.evaluate(() => !window.__qaChecking), 10000); return p.evaluate(() => (window.__qa || []).filter((i) => i.severity === 'error').map((i) => i.message)); };
const exportsCount = () => fs.existsSync(`${DATA}/exports`) ? fs.readdirSync(`${DATA}/exports`).length : 0;
function check(step, ok, detail = '') { results.push({ step, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

// 1. New post
await p.locator('aside button').first(); // rail
await p.evaluate(() => window.__studio.getState().setLeftDock('posts'));
await settle(300);
const before = (await post())?.id;
await p.getByTestId('new-post').click(); await settle();
const created = await post();
check('New post creates a post and saves it to disk', created.id !== before && await waitFor(() => fs.existsSync(`${DATA}/posts/${created.id}.json`)));

// 2. Pick a style
await p.evaluate(() => window.__studio.getState().setLeftDock('styles')); await settle(300);
const s0 = await snap('01-before-style');
await p.locator('aside').getByText('Coral Glossary', { exact: true }).click();
const styleSaved = await waitFor(() => disk(created.id).styleId === 'coral-glossary');
const s1 = await snap('02-style-coral');
check('Picking a style changes the canvas and the saved file', s0 !== s1 && styleSaved);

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
await p.locator('[data-font="Scheherazade New"]').click();
const fontSaved = await waitFor(() => disk(created.id).elements.find((e) => e.id === vid)?.fontFamily === 'Scheherazade New');
const fam = await p.evaluate((id) => getComputedStyle(document.querySelector(`[data-el-id="${id}"] [data-text-inner]`)).fontFamily, vid);
const s2 = await snap('03-font-scheherazade');
check('Changing the font changes the bayt on canvas and on disk', fam.includes('Scheherazade New') && s2 !== s1 && fontSaved, fam);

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
await p.getByTestId('autofit-toggle').click(); await settle(1500);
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
await p.reload({ waitUntil: 'load' }); await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0)); await settle(1500);
const after = await p.evaluate((id) => window.__studio.getState().posts.find((x) => x.id === id), created.id);
check('After reload the post is loaded back from disk', !!after && after.elements.find((e) => e.id === vid)?.baytLayout === 'side-by-side');

// ── Stage 2: handles ────────────────────────────────────────────────────
const vEl = () => disk(created.id).elements.find((e) => e.id === vid);
const center = async (loc) => { const bb = await loc.boundingBox(); return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }; };
async function dragFrom(loc, dx, dy, { hold } = {}) {
  const c = await center(loc);
  await p.mouse.move(c.x, c.y); await p.mouse.down();
  await p.mouse.move(c.x + dx, c.y + dy, { steps: 10 });
  const during = hold ? await hold() : null;
  await p.mouse.up(); await settle(); return during;
}

// 15. Resize with the right-edge handle: the box gets wider, its left edge stays put
await verse.click(); await settle(300);
const r0 = vEl(), sR0 = await snap('11-before-resize');
await dragFrom(p.locator('[data-handle="e"]'), -70, 0);
await waitFor(() => vEl().width < r0.width - 3);
const r1 = vEl(), sR1 = await snap('12-resized');
const leftEdge0 = r0.x - r0.width / 2, leftEdge1 = r1.x - r1.width / 2;
check('Dragging a side handle resizes the box (opposite edge stays put) and saves it', r1.width < r0.width - 3 && Math.abs(leftEdge1 - leftEdge0) < 0.6 && sR1 !== sR0,
  `width ${r0.width.toFixed(1)} -> ${r1.width.toFixed(1)}, left edge ${leftEdge0.toFixed(1)} -> ${leftEdge1.toFixed(1)}`);

// 16. Rotate with the top knob, then undo
const vb = await verse.boundingBox();
const knob = await center(p.locator('[data-handle="rotate"]'));
await p.mouse.move(knob.x, knob.y); await p.mouse.down();
await p.mouse.move(vb.x + vb.width + 40, vb.y + vb.height / 2, { steps: 10 }); await p.mouse.up(); await settle();
await waitFor(() => Math.abs(vEl().rotation) > 10);
const rot = vEl().rotation, sR2 = await snap('13-rotated');
await p.keyboard.press('Control+z'); await settle();
await waitFor(() => vEl().rotation === 0);
check('Dragging the top knob rotates the element; Ctrl+Z puts it back', Math.abs(rot) > 10 && sR2 !== sR1 && vEl().rotation === 0, `rotation ${rot}° -> ${vEl().rotation}°`);

// 16b. Shift + corner handle scales the text with the box (fixed size, so Auto-fit off first); Ctrl+Z puts it back
// (select the bayt through the store: clicking it again could start text editing)
await p.evaluate((id) => window.__studio.getState().selectElement(id), vid); await settle(300);
await p.getByTestId('autofit-toggle').click(); await settle(800);
await waitFor(() => vEl().fontSizeAuto === false);
const sc0 = vEl();
await p.keyboard.down('Shift');
await dragFrom(p.locator('[data-handle="ne"]'), -60, 60); // top-right: the poet line can sit over the bottom corners
await p.keyboard.up('Shift');
await waitFor(() => vEl().width < sc0.width - 3);
const sc1 = vEl(), kW = sc1.width / sc0.width, kH = sc1.height / sc0.height, kF = sc1.fontSize / sc0.fontSize;
await snap('13b-shift-scaled');
check('Shift + corner handle scales the box AND the text size by the same amount', kW < 0.97 && Math.abs(kW - kH) < 0.01 && Math.abs(kF - kW) < 0.02,
  `box ×${kW.toFixed(3)} / ×${kH.toFixed(3)}, text ${sc0.fontSize} -> ${sc1.fontSize}px (×${kF.toFixed(3)})`);
await p.keyboard.press('Control+z'); await settle();
await waitFor(() => vEl().fontSize === sc0.fontSize && vEl().width === sc0.width);
check('Ctrl+Z after a Shift-scale puts back both the box and the text size', vEl().fontSize === sc0.fontSize && vEl().width === sc0.width);
await p.getByTestId('autofit-toggle').click(); await settle(800);
await waitFor(() => vEl().fontSizeAuto === true);

// 16c. The handles sit above every element: with the poet line stacked over the bayt's bottom-right corner,
// the "se" handle still resizes the bayt and the poet line does not move
const poetEl = () => disk(created.id).elements.find((e) => e.role === 'poet');
const poet0 = poetEl(), bay0 = vEl();
// a new post comes auto-stacked: the poet line is taken out of the column first (in a stack it follows the bayt's growth)
await p.evaluate((pid) => window.__studio.getState().unstackElement(pid), poet0.id);
await waitFor(() => !poetEl().stack);
await p.evaluate(([pid, b]) => window.__studio.getState().updateElement(pid, { x: b.x + b.width / 2, y: b.y + b.height / 2, zIndex: b.zIndex + 5 }), [poet0.id, bay0]);
await p.evaluate((id) => window.__studio.getState().selectElement(id), vid); await settle(800);
await waitFor(() => { const q = poetEl(); return Math.abs(q.x - (bay0.x + bay0.width / 2)) < 0.1 && Math.abs(q.y - (bay0.y + bay0.height / 2)) < 0.1; });
const poetCover = poetEl(), seAt = await center(p.locator('[data-handle="se"]'));
const under = await p.evaluate(([x, y, pid]) => { const st = document.elementsFromPoint(x, y); return { top: st[0]?.closest('[data-handle]')?.getAttribute('data-handle') ?? null, poetBelow: st.some((n) => n.closest(`[data-el-id="${pid}"]`)) }; }, [seAt.x, seAt.y, poetCover.id]);
await dragFrom(p.locator('[data-handle="se"]'), 50, 40);
await waitFor(() => vEl().width > bay0.width + 3);
const bay1 = vEl(), poet1 = poetEl();
await snap('13c-se-over-poet');
check('The "se" handle stays on top of the poet line over the bayt corner: it resizes the bayt, the poet line stays put',
  under.top === 'se' && under.poetBelow && bay1.width > bay0.width + 3 && bay1.height > bay0.height + 2 && poet1.x === poetCover.x && poet1.y === poetCover.y,
  `on top: ${under.top}, poet underneath: ${under.poetBelow}; bayt ${bay0.width.toFixed(1)}×${bay0.height.toFixed(1)} -> ${bay1.width.toFixed(1)}×${bay1.height.toFixed(1)}; poet ${poetCover.x},${poetCover.y} -> ${poet1.x},${poet1.y}`);
await p.keyboard.press('Control+z'); await settle();
await waitFor(() => vEl().width === bay0.width && vEl().height === bay0.height);
await p.evaluate(([pid, q]) => window.__studio.getState().updateElement(pid, { x: q.x, y: q.y, zIndex: q.zIndex }), [poet0.id, poet0]); await settle(800);
await waitFor(() => { const q = poetEl(); return q.x === poet0.x && q.y === poet0.y && q.zIndex === poet0.zIndex; });

// 17. Arrow keys nudge 2px (Shift 20px)
const n0 = vEl().x;
await verse.focus();
for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowLeft');
await p.keyboard.press('Shift+ArrowLeft'); await settle();
await waitFor(() => vEl().x < n0 - 1);
const moved = (n0 - vEl().x) / 100 * 1080;
check('Arrow keys nudge the element (5×2px + Shift 20px = 30px)', Math.abs(moved - 30) < 1, `${moved.toFixed(1)}px`);

// 18. Snapping: drag the bayt near the centre -> it lands exactly on the centre line and a guide shows
const bb = await verse.boundingBox(), cvs = await canvas().boundingBox();
const toCentre = cvs.x + cvs.width / 2 - (bb.x + bb.width / 2);
const guideSeen = await dragFrom(verse, toCentre + 4, 0, { hold: () => p.locator('.guide-line.v').count() });
await waitFor(() => vEl().x === 50);
check('Dragging near the centre snaps to it and shows a guide line', vEl().x === 50 && guideSeen > 0, `x=${vEl().x}, guides=${guideSeen}`);
await snap('14-snapped');

// ── Stage 2: edit text on the canvas + selection toolbar ────────────────
const para = p.locator('[data-el-type="paragraph"]', { hasText: 'ضِيَاءٌ' }).first();
const pid = await para.getAttribute('data-el-id');
const pEl = () => disk(created.id).elements.find((e) => e.id === pid);
const text0 = pEl().text;
await para.click(); await settle(200);
const pb = await para.boundingBox();
await p.mouse.dblclick(pb.x + pb.width * 0.85, pb.y + pb.height / 2); await settle(600);
const word = (await p.evaluate(() => window.getSelection().toString())).trim();
const barShown = await p.getByTestId('text-toolbar').isVisible().catch(() => false);
await p.screenshot({ path: `${SHOTS}/15-text-toolbar.png` });
check('Double-clicking a word edits the text on the canvas and shows the style toolbar', barShown && word.length > 1, `selected “${word}”`);

// 20. Each toolbar button writes its marker to the saved text and changes the canvas
const sT0 = await snap('16-before-marks');
const tb = async (id) => { await p.getByTestId(`tb-${id}`).click(); await settle(); };
await tb('accent'); await waitFor(() => pEl().text.includes(`*${word}*`));
const accentOk = pEl().text.includes(`*${word}*`) && (await para.locator('.marker-accent').count()) === 1;
const sT1 = await snap('17-accent');
await tb('bold'); await waitFor(() => pEl().text.includes(`**${word}**`));
const boldOk = pEl().text.includes(`**${word}**`);
await tb('highlight'); await waitFor(() => pEl().text.includes(`==${word}==`));
const hlOk = pEl().text.includes(`==${word}==`) && (await para.locator('.marker-highlight').count()) === 1;
await tb('color-muted'); await waitFor(() => pEl().text.includes(`{muted|${word}}`));
const colOk = pEl().text.includes(`{muted|${word}}`);
const sT2 = await snap('18-colour');
await tb('clear'); await waitFor(() => pEl().text === text0);
check('Toolbar: accent, bold, highlight, palette colour and clear each change the canvas and the saved text',
  accentOk && boldOk && hlOk && colOk && pEl().text === text0 && sT1 !== sT0 && sT2 !== sT1,
  `accent ${accentOk}, bold ${boldOk}, highlight ${hlOk}, colour ${colOk}, cleared ${pEl().text === text0}`);

// 21. Typing on the canvas is saved when you leave with Esc
await p.keyboard.press('End'); await p.keyboard.type(' نُور'); await p.keyboard.press('Escape'); await settle();
await waitFor(() => pEl().text.endsWith(' نُور'));
check('Typing directly on the canvas is saved when you press Esc', pEl().text.endsWith(' نُور'), pEl().text.slice(-20));
await p.keyboard.press('Control+z'); await settle();

// ── Stage 2: profile presets ────────────────────────────────────────────
await p.keyboard.press('Escape'); await settle(300);
await p.evaluate(() => window.__studio.getState().setLeftDock('presets')); await settle(500);
const sL0 = await snap('19-before-preset');
await p.getByTestId('preset-midnight-brass').click(); await settle(1500);
await waitFor(() => disk(created.id).palette.paper === '#0B1322');
const sL1 = await snap('20-midnight-brass');
const dk = disk(created.id);
check('Choosing a profile preset recolours the post (paper, text) and saves it', dk.palette.paper === '#0B1322' && dk.presetId === 'midnight-brass' && sL1 !== sL0 && (await qa()).length === 0,
  `paper ${dk.palette.paper}, bayt ${dk.elements.find((e) => e.id === vid).color}`);
await p.getByTestId('open-profile-grid').click(); await settle(1000);
const cells = await p.getByTestId('grid-cell').count(), nPosts = await p.evaluate(() => window.__studio.getState().posts.length);
await p.screenshot({ path: `${SHOTS}/21-profile-grid.png` });
check('Profile grid preview shows every post', cells === nPosts && cells > 0, `${cells} tiles / ${nPosts} posts`);
await p.getByTestId('grid-close').click(); await settle(300);
await p.getByTestId('preset-style').click(); await settle(1200);
await waitFor(() => disk(created.id).palette.paper === '#FAF3E8');
check('“Style colours” brings back the style’s own palette', disk(created.id).palette.paper === '#FAF3E8', disk(created.id).palette.paper);

// ── AI agent bridge (what Claude Code / Gemini CLI use through the MCP server) ──
// every command names this test's own page: it can never act in a studio tab Omar has open
const agent = (action, args) => fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, page: TEST_PAGE }) }).then((r) => r.json());
const ag = await agent('mark_text', { id: pid, find: word, mark: 'highlight' });
const markedText = `==${word}==`;
const markedInEditor = (await post())?.elements.find((e) => e.id === pid)?.text.includes(markedText);
const st = await agent('state', {});
// The agent acknowledges the in-memory edit. The debounced save finishes separately.
const markedOnDisk = ag.ok && await waitFor(() => pEl()?.text.includes(markedText), 20000);
check('AI agent API: a command changes the live post, state can be read back, and the change is saved',
  ag.ok && markedInEditor && st.ok && st.result?.post?.id === created.id && markedOnDisk,
  `command: ${ag.ok ? 'ok' : ag.error}; live: ${!!markedInEditor}; state: ${st.result?.post?.id ?? st.error}; saved: ${!!markedOnDisk}`);

// Highlight bar: height, position and colour
await p.evaluate(() => window.__studio.getState().setLeftDock('styles'));
await para.click(); await settle(400);
const sH0 = await snap('22-highlight-default');
await p.getByTestId('hl-height').fill('85'); await settle();
await p.getByTestId('hl-lift').fill('0'); await settle();
await p.getByTestId('hl-color').fill('#e0b04a'); await settle();
await waitFor(() => pEl().highlightHeight === 85 && pEl().highlightLift === 0 && pEl().highlightColor === '#e0b04a');
const sH1 = await snap('23-highlight-tall-gold');
const bg = await para.locator('.marker-highlight').evaluate((n) => getComputedStyle(n).backgroundImage);
check('Highlight bar height, position and colour change the canvas and are saved', pEl().highlightHeight === 85 && pEl().highlightLift === 0 && pEl().highlightColor === '#e0b04a' && sH1 !== sH0 && /224, 176, 74/.test(bg), bg.slice(0, 70));

// With / without tashkeel (display only: the saved text keeps its diacritics)
const harakat = /[ً-ْ]/;
await p.getByTestId('tashkeel-hide').click(); await settle();
await waitFor(() => pEl().hideTashkeel === true);
const shownNo = await p.locator(`[data-el-id="${pid}"] [data-text-inner]`).textContent();
const sK = await snap('24-without-tashkeel');
await p.getByTestId('tashkeel-show').click(); await settle();
const shownYes = await p.locator(`[data-el-id="${pid}"] [data-text-inner]`).textContent();
check('Tashkeel can be hidden and shown again; the saved text keeps it', !harakat.test(shownNo) && harakat.test(shownYes) && harakat.test(pEl().text) && pEl().hideTashkeel === false && sK !== sH1, `hidden: “${shownNo.slice(0, 20)}”`);

// Export at 2× (2160px) for sharper text
await p.keyboard.press('Escape'); await settle(300);
await (await inMenu(p, 'topbar-more', 'export-scale-2')).click(); await settle(300);
const dl2 = p.waitForEvent('download'); await p.getByTestId('topbar-export').click(); await dl2; await settle(800);
const f2 = fs.readdirSync(`${DATA}/exports`).sort((a, c) => fs.statSync(`${DATA}/exports/${c}`).mtimeMs - fs.statSync(`${DATA}/exports/${a}`).mtimeMs)[0];
const png2 = fs.readFileSync(`${DATA}/exports/${f2}`);
check('Export at 2× saves a 2160×2700 PNG', png2.readUInt32BE(16) === 2160 && png2.readUInt32BE(20) === 2700, `${f2} ${png2.readUInt32BE(16)}x${png2.readUInt32BE(20)}`);
await (await inMenu(p, 'topbar-more', 'export-scale-1')).click(); await settle(300);

// ── Taste memory: hide a font, rate a post, rules for AI agents ──
const readTaste = () => { try { return { bannedFonts: [], rules: [], favoriteFonts: [], unfavoriteFonts: [], ...JSON.parse(fs.readFileSync(`${DATA}/taste.json`, 'utf8')) }; } catch { return { bannedFonts: [], rules: [], favoriteFonts: [], unfavoriteFonts: [] }; } };
const taste0 = readTaste();
const isFav = (f, t) => t.favoriteFonts.includes(f.family) || (f.favorite && !t.unfavoriteFonts.includes(f.family));
// fonts used by any post on disk: the test only hides a font nobody uses, so none of your posts change
const usedFonts = new Set(fs.readdirSync(`${DATA}/posts`).filter((f) => f.endsWith('.json')).flatMap((f) => { try { return JSON.parse(fs.readFileSync(`${DATA}/posts/${f}`, 'utf8')).elements.map((e) => (e.fontFamily || '').split(',')[0].replace(/["']/g, '').trim()); } catch { return []; } }));
const spare = famList.filter((f) => f.script === 'arabic' && !isFav(f, taste0) && !taste0.bannedFonts.includes(f.family) && !usedFonts.has(f.family));
const X = spare[0].family, Y = spare[1].family;

// Star a font: it jumps to the very top of the list (and AI agents see it first)
await verse.click(); await settle(300);
await p.getByTestId('font-picker').click(); await settle(500);
await p.locator(`[data-font="${X}"]`).scrollIntoViewIfNeeded(); await p.locator(`[data-font="${X}"]`).hover();
await p.getByTestId(`fav-${X}`).click(); await settle(500);
await p.locator('[data-font]').first().scrollIntoViewIfNeeded(); await settle(200);
const topAfterStar = await p.locator('[data-font]').first().getAttribute('data-font');
await p.screenshot({ path: `${SHOTS}/25-starred-font-on-top.png` });
const cat = await agent('catalog', {});
await p.getByTestId(`fav-${X}`).first().click(); await settle(500);
const topAfterUnstar = await p.locator('[data-font]').first().getAttribute('data-font');
const viaAgent = await agent('favorite_font', { family: X }); await agent('unfavorite_font', { family: X });
const t1 = readTaste();
check('⭐ Star a font: it goes to the very top of the list; un-star puts it back (nothing left behind)',
  topAfterStar === X && cat.result.fonts[0].family === X && topAfterUnstar !== X && viaAgent.result?.favorites?.[0] === X
  && JSON.stringify(t1.favoriteFonts) === JSON.stringify(taste0.favoriteFonts) && JSON.stringify(t1.unfavoriteFonts) === JSON.stringify(taste0.unfavoriteFonts),
  `starred “${X}” → first: “${topAfterStar}”, after un-star first: “${topAfterUnstar}”`);
await p.keyboard.press('Escape'); await p.mouse.click(700, 880); await settle(300);

// Hide a font: it leaves the picker, every post that used it gets your top favorite instead, AI agents may not use it
const vFont = () => post().then((q) => q.elements.find((e) => e.id === vid).fontFamily);
await verse.click(); await settle(300);
await p.getByTestId('font-picker').click(); await settle(500);
await p.locator(`[data-font="${Y}"]`).scrollIntoViewIfNeeded(); await p.locator(`[data-font="${Y}"]`).click(); await settle(600);
const usedY = (await vFont()) === Y;
await p.getByTestId('font-picker').click(); await settle(500);
await p.locator(`[data-font="${Y}"]`).scrollIntoViewIfNeeded(); await p.locator(`[data-font="${Y}"]`).hover(); await p.getByTestId(`ban-${Y}`).click();
await waitFor(async () => (await vFont()) !== Y); await settle(900);
const tAfter = readTaste();
const expected = [...famList.filter((f) => tAfter.favoriteFonts.includes(f.family)).sort((a, c) => tAfter.favoriteFonts.indexOf(a.family) - tAfter.favoriteFonts.indexOf(c.family)), ...famList.filter((f) => !tAfter.favoriteFonts.includes(f.family) && isFav(f, tAfter))]
  .find((f) => f.script === 'arabic' && !tAfter.bannedFonts.includes(f.family))?.family;
const replacedWith = await vFont();
const toastText = await p.locator('ol li[data-state="open"]').last().textContent({ timeout: 3000 }).catch(() => '');
const goneFromList = (await p.locator(`[data-font="${Y}"]`).count()) === 0;
const refused = await agent('update_element', { id: vid, fontFamily: Y });
await waitFor(() => !JSON.stringify(disk(created.id)).includes(`"${Y}"`));
const savedClean = !JSON.stringify(disk(created.id)).includes(`"${Y}"`);
await p.getByTestId('toggle-hidden-fonts').click(); await settle(300);
await p.screenshot({ path: `${SHOTS}/26-hidden-font-replaced.png` });
await p.getByTestId(`unban-${Y}`).click(); await settle(500);
check('🚫 Hiding a font removes it from the picker AND from the post (your top favorite takes its place); agents may not use it',
  usedY && replacedWith === expected && goneFromList && savedClean && refused.ok === false && /hid/.test(refused.error) && /replaced/.test(toastText) && !readTaste().bannedFonts.includes(Y),
  `“${Y}” → “${replacedWith}” (expected your top favorite “${expected}”), toast: “${toastText.trim().slice(0, 60)}”`);
await p.keyboard.press('Escape'); await p.mouse.click(700, 880); await settle(300);

// A hidden font never comes back from a style's defaults (new post / apply style / reset layout)
await p.evaluate(() => window.__studio.getState().resetLayout()); await settle(400);
const famOf = (v) => (v || '').split(',')[0].replace(/["']/g, '').trim();
const vFont2 = () => post().then((q) => famOf(q.elements.find((e) => e.type === 'verse').fontFamily)); // reset gives new element ids
const Z = await vFont2();
await p.evaluate((f) => window.__taste.getState().banFont(f), Z); await settle(300);
await p.evaluate(() => window.__studio.getState().resetLayout()); await settle(600);
const fontsNow = (await post()).elements.map((e) => famOf(e.fontFamily)).filter(Boolean);
const verseNow = await vFont2();
await p.evaluate((f) => window.__taste.getState().unbanFont(f), Z); await settle(400);
check('A hidden font is not used again when a style is re-applied', fontsNow.length > 0 && !fontsNow.includes(Z) && !readTaste().bannedFonts.includes(Z) && JSON.stringify(readTaste().bannedFonts) === JSON.stringify(taste0.bannedFonts),
  `style default “${Z}” hidden → bayt now “${verseNow}”`);

await (await inMenu(p, 'topbar-more', 'feedback-dislike')).click(); await settle(300);
await p.getByTestId('feedback-note').fill('[click-test] footer font too thin');
const feedbackSaved = p.waitForResponse((response) => new URL(response.url()).pathname === '/api/feedback' && response.request().method() === 'POST');
await p.getByTestId('feedback-save').click();
const feedbackResponse = await feedbackSaved;
if (!feedbackResponse.ok()) throw new Error(`Could not save test feedback (${feedbackResponse.status()}).`);
const fb = fs.readFileSync(`${DATA}/feedback.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).at(-1);
const rule = await agent('add_rule', { rule: '[click-test] never use Kufi for a bayt' });
const taste = await agent('taste', {});
await agent('remove_rule', { index: taste.result.rules.length - 1 });
check('👎 with a note is saved with the post’s style and fonts; rules saved for AI agents', fb.rating === 'dislike' && fb.note.includes('too thin') && fb.style && Object.keys(fb.fonts).length > 0 && rule.ok && taste.result.rules.some((r) => r.includes('Kufi')) && !readTaste().rules.some((r) => r.includes('[click-test]')),
  `feedback: ${fb.rating}/${fb.style}, rules seen by agent: ${taste.result.rules.length}`);

// ── AI chat inside the studio: messages go to the Antigravity CLI (agy), which changes the post through the MCP tools ──
// The test uses the bundled stand-in scripts/tests/stubs/agy-stub.mjs (same flags, same .agents/mcp_config.json, real MCP server),
// so it runs without an account. With real agy the same panel and route are used.
await p.keyboard.press('Escape'); await p.evaluate(() => { window.__studio.getState().selectElement(null); window.__qabasAgyStub = true; }); await settle(300);
await p.getByTestId('assistant-open').click(); await waitFor(() => p.getByTestId('assistant-panel').isVisible());
await p.getByTestId('assistant-new').click(); await settle(300);
const sA0 = await snap('29-before-ai-chat');
await p.getByTestId('assistant-input').fill('اجعل الخلفية #1F3A2E من فضلك');
await p.getByTestId('assistant-input').press('Enter');
const lastReply = () => p.getByTestId('assistant-reply').last().textContent().catch(() => '');
await waitFor(async () => (await post()).palette.paper.toUpperCase() === '#1F3A2E', 20000);
await waitFor(async () => /background is now/.test(await lastReply()), 20000); await settle(600);
const reply1 = await lastReply();
const sA1 = await snap('30-after-ai-chat');
await p.screenshot({ path: `${SHOTS}/31-ai-chat.png` });
await p.getByTestId('assistant-input').fill('and now #F7F4EC'); await p.getByTestId('assistant-send').click();
await waitFor(async () => (await post()).palette.paper.toUpperCase() === '#F7F4EC', 20000);
await waitFor(async () => /#F7F4EC/.test(await lastReply()), 20000);
const reply2 = await lastReply();
await waitFor(() => disk(created.id).palette.paper.toUpperCase() === '#F7F4EC');
const conv1 = reply1.match(/conversation (\S+);/)?.[1], conv2 = reply2.match(/conversation (\S+);/)?.[1];
check('AI chat: typing in the studio changes the post live (Antigravity CLI → MCP tools) and the next message continues the same conversation',
  sA1 !== sA0 && disk(created.id).palette.paper.toUpperCase() === '#F7F4EC' && /first message: true/.test(reply1) && /first message: false/.test(reply2) && !!conv1 && conv1 === conv2,
  `“${reply1.split(' [')[0]}” then “${reply2.split(' [')[0]}”, conversation ${conv1} → ${conv2}`);
// one-time setup button: lets agy use the studio tools (only those) without asking. Adds mcp(qabas-studio/*) to agy's settings.
const st0 = await p.evaluate(() => fetch('/api/assistant').then((r) => r.json()));
if (!st0.allowed) { await p.getByTestId('assistant-allow').click(); await settle(600); }
const st1 = await p.evaluate(() => fetch('/api/assistant').then((r) => r.json()));
const settingsTxt = fs.existsSync(st1.settingsFile) ? fs.readFileSync(st1.settingsFile, 'utf8') : '';
check('AI chat setup: “Allow” lets agy use only the studio tools (rule saved in its settings)', st1.allowed && JSON.parse(settingsTxt).permissions.allow.includes('mcp(qabas-studio/*)') && (await p.getByTestId('assistant-allow').count()) === 0,
  `${st1.settingsFile}: ${JSON.stringify(JSON.parse(settingsTxt).permissions)}`);
// generate_image: the studio runs agy (here the stand-in) for ONE picture, finds it by conversation id, copies it into
// data/generated (a photo folder) and puts it behind the post as one undo step; or fills a given image element.
{
  const elsBefore = (await post()).elements.length;
  const gi = await agent('generate_image', { prompt: 'calm desert dunes at dusk' }); await settle(800);
  const giPost = await post(), giEl = giPost.elements.find((e) => e.id === gi.result?.id);
  const giFile = gi.result?.url ? await fetch(`${STUDIO_URL}${gi.result.url}`) : null;
  const giType = giFile?.headers.get('content-type');
  const atBack = !!giEl && giEl.zIndex === Math.min(...giPost.elements.map((e) => e.zIndex));
  const full = !!giEl && giEl.width === 100 && giEl.height === 100 && giEl.fit === 'cover';
  await p.screenshot({ path: `${SHOTS}/31b-ai-generated-background.png` });
  await agent('undo'); await settle(500);
  const undone = (await post()).elements.length === elsBefore;
  const slotId = (await agent('add_element', { type: 'image', x: 50, y: 30, width: 40, height: 30 })).result.id;
  const gi2 = await agent('generate_image', { prompt: 'olive branch on linen', target: slotId }); await settle(500);
  const filled = (await post()).elements.find((e) => e.id === slotId)?.src === gi2.result?.url;
  const wrong = await agent('generate_image', { prompt: 'x y z', target: (await post()).elements.find((e) => e.type !== 'image').id });
  const quota = await agent('generate_image', { prompt: 'quota-test night sky' }); // the stand-in answers like agy with no quota left
  // no new picture → a photo from the library: list_photos, then use_photo (background, or into an image element)
  const lp = await agent('list_photos', { limit: 3 }), pick = lp.result?.photos?.[0];
  const elsBeforeUse = (await post()).elements.length;
  const up = pick ? await agent('use_photo', { id: pick.id }) : { ok: false, error: 'the library is empty' }; await settle(500);
  const upPost = await post(), upEl = upPost.elements.find((e) => e.id === up.result?.id);
  const upBack = !!upEl && upEl.src === pick?.url && upEl.width === 100 && upEl.height === 100 && upEl.zIndex === Math.min(...upPost.elements.map((e) => e.zIndex));
  await p.screenshot({ path: `${SHOTS}/31c-library-photo-background.png` });
  await agent('undo'); await settle(500);
  const upUndone = (await post()).elements.length === elsBeforeUse;
  const upFill = pick ? await agent('use_photo', { url: pick.url, target: slotId }) : { ok: false }; await settle(300);
  const upFilled = (await post()).elements.find((e) => e.id === slotId)?.src === pick?.url;
  const upUnknown = await agent('use_photo', { id: 'no-such-photo' });
  await agent('remove_element', { id: slotId });
  // the test pictures go to data/_to_delete/generated-test/ (moved, never deleted)
  const moveDir = path.join(DATA, '_to_delete', 'generated-test'); fs.mkdirSync(moveDir, { recursive: true });
  for (const r of [gi, gi2]) { const f = r.result?.fileName && path.join(DATA, 'generated', r.result.fileName); if (f && fs.existsSync(f)) fs.renameSync(f, path.join(moveDir, path.basename(f))); }
  check('generate_image: a new picture (agy stand-in) becomes a full-canvas background behind everything, one undo step; it can also fill an image element; a text element is refused',
    gi.ok && giFile?.ok && giType === 'image/png' && atBack && full && undone && gi2.ok && filled && !wrong.ok,
    `url ${gi.result?.url} (${giFile?.status} ${giType}), at back: ${atBack}, full canvas: ${full}, undo removes it: ${undone}, fills slot: ${filled}, text target refused: “${wrong.error}”`);
  check('generate_image: when the free picture quota is used up, the error says so with the reset time (not "try a simpler description")',
    !quota.ok && /quota is used up/.test(quota.error ?? '') && /1 h 20 min/.test(quota.error ?? '') && !/simpler description/.test(quota.error ?? ''), `error: “${quota.error}”`);
  check('No new picture → a library photo: the generate_image error names list_photos and use_photo; list_photos lists the library; use_photo puts a photo behind everything (one undo step) or into an image element; an unknown id is refused',
    /list_photos/.test(quota.error ?? '') && /use_photo/.test(quota.error ?? '') && lp.ok && lp.result.total > 0 && lp.result.photos.length <= 3 && !!pick?.id
      && up.ok && upBack && upUndone && upFill.ok && upFilled && !upUnknown.ok,
    `listed ${lp.result?.photos?.length}/${lp.result?.total}; background ${upBack}; undo ${upUndone}; fills slot ${upFilled}; unknown id: “${upUnknown.error}”`);
}
// a photo sent to the studio (the Telegram bot does this) joins the library in data/uploads; a file that is not a photo is refused
{
  const png = fs.readFileSync(path.join(SHOTS, '31c-library-photo-background.png'));
  const form = new FormData(); form.append('name', 'click test'); form.append('file', new Blob([png]), 'x.png');
  const okR = await fetch(`${STUDIO_URL}/api/photos`, { method: 'POST', body: form }), okJ = await okR.json();
  const bad = new FormData(); bad.append('file', new Blob([Buffer.from('not a photo at all')]), 'evil.png');
  const badR = await fetch(`${STUDIO_URL}/api/photos`, { method: 'POST', body: bad });
  const listed = ((await (await fetch(`${STUDIO_URL}/api/photos`)).json()).photos ?? []).some((x) => x.id === okJ.photo?.id);
  const served = okJ.photo ? (await fetch(`${STUDIO_URL}${okJ.photo.url}`)).headers.get('content-type') : null;
  const saved = okJ.photo?.file && fs.existsSync(okJ.photo.file) && /[\\/]uploads[\\/]click-test-\d+\.png$/.test(okJ.photo.file);
  if (saved) { const to = path.join(DATA, '_to_delete', 'uploads-test'); fs.mkdirSync(to, { recursive: true }); fs.renameSync(okJ.photo.file, path.join(to, path.basename(okJ.photo.file))); } // moved, never deleted
  check('Photo upload: a PNG joins the photo library (data/uploads, listed, served as image/png); a file that is not a photo is refused (415)',
    okR.ok && okJ.ok && saved && listed && served === 'image/png' && badR.status === 415, `${okR.status} ${okJ.photo?.fileName ?? okJ.error}; listed ${listed}; served ${served}; not a photo → ${badR.status}`);
}
await p.getByTestId('assistant-close').click(); await p.evaluate(() => { window.__qabasAgyStub = false; }); await settle(300);

// ── Arabic interface: the studio mirrors, the post does not change ──
await p.keyboard.press('Escape'); await p.evaluate(() => window.__studio.getState().selectElement(null)); await settle(600);
// every element's position inside the post, measured in the page, plus the saved post itself
const layout = () => p.evaluate(() => { const c = document.querySelector('.studio-canvas').getBoundingClientRect();
  return [...document.querySelectorAll('.studio-canvas [data-el-id]')].map((n) => { const r = n.getBoundingClientRect(); return [n.dataset.elId, Math.round(r.left - c.left), Math.round(r.top - c.top), Math.round(r.width), Math.round(r.height)].join(':'); }).join('|'); });
const lEN = await layout(), jEN = JSON.stringify({ ...disk(created.id), updatedAt: 0 });
await snap('32-canvas-english-ui');
await (await inMenu(p, 'topbar-more', 'lang-ar')).click(); await settle(1200);
await snap('33-canvas-arabic-ui');
const lAR = await layout(), jAR = JSON.stringify({ ...disk(created.id), updatedAt: 0 });
const cEN = lEN + jEN, cAR = lAR + jAR;
await p.screenshot({ path: `${SHOTS}/34-arabic-interface.png` });
const shellDir = await p.getByTestId('studio-shell').getAttribute('dir');
const exportLabel = await p.getByTestId('topbar-export').textContent();
const inspX = (await p.locator('aside').last().boundingBox()).x, canvasX = (await canvas().boundingBox()).x;
await (await inMenu(p, 'topbar-more', 'lang-en')).click(); await settle(800);
const backLabel = await p.getByTestId('topbar-export').textContent();
check('Arabic interface: mirrored and translated; the post (every element position + saved file) is unchanged', shellDir === 'rtl' && exportLabel.includes('تصدير') && inspX < canvasX && cAR === cEN && backLabel.includes('Export'),
  `dir=${shellDir}, button “${exportLabel.trim()}”, settings panel on the ${inspX < canvasX ? 'left' : 'right'}, canvas identical: ${cAR === cEN}`);

// ── Scholar Presets, Photo Selection & Quotes Library ──
// 1. Apply Scholar Portrait preset
await p.evaluate(() => window.__studio.getState().applyStyle('scholar-portrait'));
await waitFor(() => disk(created.id).styleId === 'scholar-portrait');
await settle(1000);
const imgLoaded = await p.evaluate(() => {
  const img = document.querySelector('.studio-canvas img');
  return img && img.complete && img.naturalWidth > 0;
});
const postScholar = await post();
const qaScholar = await qa();
const sScholar0 = await snap('35-scholar-portrait');
check('Apply Scholar Portrait: photo loads (naturalWidth > 0), QA passes (0 errors), and post is saved',
  imgLoaded && qaScholar.length === 0 && disk(created.id).styleId === 'scholar-portrait',
  `img loaded: ${imgLoaded}, QA errors: ${qaScholar.length}`);

// 2. Pick another photo from the library in the Inspector
const imgEl = postScholar.elements.find((e) => e.type === 'image');
await p.evaluate((id) => window.__studio.getState().selectElement(id), imgEl.id);
const photoButtons = p.locator('[data-testid^="photo-thumb-"]');
await waitFor(async () => (await photoButtons.count()) > 1);
const photoCount = await photoButtons.count();
if (photoCount > 1) {
  await photoButtons.nth(1).click();
  await waitFor(async () => {
    const cur = await post();
    const s = cur?.elements.find((e) => e.id === imgEl.id)?.src;
    return s && s !== imgEl.src;
  });
  await settle(800);
}
const sScholar1 = await snap('36-photo-changed');
const postNewPhoto = await post();
const newPhotoSrc = postNewPhoto.elements.find((e) => e.id === imgEl.id)?.src;
check('Pick another photo in Image Inspector: canvas changes and new photo src is saved',
  photoCount > 1 && sScholar0 !== sScholar1 && newPhotoSrc !== imgEl.src && disk(created.id).elements.find((e) => e.id === imgEl.id)?.src === newPhotoSrc,
  `photos available: ${photoCount}, new src: ${newPhotoSrc?.slice(0, 40)}`);

// 3. Open Quotes Dock & Use Quote #5
await p.evaluate(() => window.__studio.getState().setLeftDock('quotes'));
await waitFor(() => p.getByTestId('use-quote-5').isVisible());
await p.getByTestId('use-quote-5').click();
await waitFor(() => disk(created.id).elements.find((e) => e.role === 'quote')?.text.includes('الأَكْثَرِيَّةِ'));
await settle(800);
const sQuote5 = await snap('37-quote-5-applied');
const postQ5 = await post();
const quoteTextEl = postQ5.elements.find((e) => e.role === 'quote');
check('Use Quote #5: text is updated with auto-highlight and saved to disk',
  quoteTextEl && quoteTextEl.text.includes('الأَكْثَرِيَّةِ') && quoteTextEl.text.includes('==') && disk(created.id).elements.find((e) => e.role === 'quote')?.text.includes('الأَكْثَرِيَّةِ'),
  `quote text: “${quoteTextEl?.text?.slice(0, 50)}…”`);

// 4. Update Quote Review Status by clicking toggle button
const initialReviews = fs.existsSync(`${DATA}/quotes_review.json`) ? JSON.parse(fs.readFileSync(`${DATA}/quotes_review.json`, 'utf8')) : {};
const curStatus = initialReviews['al-tarefe_5'] || 'needs_checking';
const targetStatus = curStatus === 'needs_checking' ? 'checked' : curStatus === 'checked' ? 'wrong' : 'needs_checking';

await p.getByTestId('quote-status-5').click();
await waitFor(() => {
  try {
    const r = JSON.parse(fs.readFileSync(`${DATA}/quotes_review.json`, 'utf8'));
    return r['al-tarefe_5'] === targetStatus;
  } catch { return false; }
});
await settle(400);
const reviewsDisk = fs.existsSync(`${DATA}/quotes_review.json`) ? JSON.parse(fs.readFileSync(`${DATA}/quotes_review.json`, 'utf8')) : {};
check('Quote review status: clicking status button toggles to checked (✅) and persists to data/quotes_review.json',
  reviewsDisk['al-tarefe_5'] === targetStatus,
  `status in disk: ${reviewsDisk['al-tarefe_5']}`);

// Night Archive (launch-pack look): photo background loads, QA passes, saved on disk
await p.evaluate(() => window.__studio.getState().setLeftDock('styles')); await settle(300);
await p.locator('aside').getByText('Night Archive', { exact: true }).click();
await waitFor(() => disk(created.id).styleId === 'night-archive');
const bgLoaded = await waitFor(() => p.evaluate(() => {
  const img = document.querySelector('.studio-canvas [data-el-type="image"] img');
  return !!img && img.complete && img.naturalWidth > 0 && getComputedStyle(img).filter.includes('blur');
}), 10000);
await settle(1200);
const qaNight = await qa();
await snap('40-night-archive');
check('Apply Night Archive: blurred background photo loads, QA passes (0 errors), post saved with styleId night-archive',
  bgLoaded && qaNight.length === 0 && disk(created.id).styleId === 'night-archive',
  `photo loaded+blurred: ${bgLoaded}, QA errors: ${qaNight.length} ${qaNight[0] || ''}`);

// Night Archive · Paper (the light launch-pack version): cream paper, «bayt», no photo, QA passes, saved on disk
await p.getByTestId('style-card-night-archive-paper').click();
await waitFor(() => disk(created.id).styleId === 'night-archive-paper');
await settle(1200);
const qaPaper = await qa();
const paperPost = disk(created.id);
const paperBg = await p.evaluate(() => getComputedStyle(document.querySelector('.studio-canvas')).backgroundColor);
const paperQuote = paperPost.elements.find((e) => e.role === 'quote' && !e.hidden)?.text ?? '';
await snap('40b-night-archive-paper');
check('Apply Night Archive · Paper: cream paper, no photo, your words carried over, QA passes (0 errors), saved with styleId night-archive-paper',
  paperPost.styleId === 'night-archive-paper' && paperPost.palette.paper === '#F4EEE2' && !paperPost.elements.some((e) => e.type === 'image' && !e.hidden) && qaPaper.length === 0,
  `paper ${paperPost.palette.paper}, canvas bg ${paperBg}, quote “${paperQuote.slice(0, 12)}…”, QA errors: ${qaPaper.length} ${qaPaper[0] || ''}`);

// Profile picture: format avatar → avatar style → 1080×1080 export without the circle guide
await (await inMenu(p, 'format-menu', 'format-avatar')).click(); await settle(500);
await p.evaluate(() => window.__studio.getState().setLeftDock('styles')); await settle(300);
await p.locator('aside').getByText('Avatar ق · Obsidian', { exact: true }).click();
await waitFor(() => disk(created.id).styleId === 'avatar-qaf-obsidian' && disk(created.id).format === 'avatar');
await settle(1200);
const guideShown = await p.getByTestId('avatar-circle-guide').isVisible();
const qaAvatar = await qa();
const exA = exportsCount();
const dlA = p.waitForEvent('download');
await p.getByTestId('topbar-export').click(); await dlA; await settle(800);
const avFile = fs.readdirSync(`${DATA}/exports`).sort((a, c) => fs.statSync(`${DATA}/exports/${c}`).mtimeMs - fs.statSync(`${DATA}/exports/${a}`).mtimeMs)[0];
const avPng = fs.readFileSync(`${DATA}/exports/${avFile}`);
const aw = avPng.readUInt32BE(16), ah = avPng.readUInt32BE(20);
// read the pixel under the guide's corner-most point (the circle touches the edge at the middle of each side)
const guidePx = await p.evaluate(async (b64) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  return [...g.getImageData(1, img.height / 2, 1, 1).data.slice(0, 3)];
}, avPng.toString('base64'));
const bgHex = '#' + guidePx.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
fs.copyFileSync(`${DATA}/exports/${avFile}`, `${SHOTS}/41-avatar-exported.png`);
check('Profile picture: 1080×1080 export, dashed circle guide shown in the editor but NOT in the PNG',
  exportsCount() === exA + 1 && aw === 1080 && ah === 1080 && guideShown && qaAvatar.length === 0 && bgHex === '#111215',
  `${aw}x${ah}, guide in editor: ${guideShown}, pixel under guide: ${bgHex} (background #111215)`);

// Layout report (measure, don't guess) + QA reads the real pixels behind text on a photo
await agent('new_post', { style: 'night-archive', format: 'feed' }); await settle(1500);
await agent('set_post_look', { mode: 'warm-paper-ink' }); await settle(1500); // light-paper look: dark ink on the dark photo
const qaDark = (await agent('qa')).result.issues.filter((i) => i.severity === 'error').map((i) => i.message);
const repDark = (await agent('layout_report')).result;
const bayDark = repDark.elements.find((e) => e.type === 'verse');
await agent('set_post_look', { mode: 'style' }); await settle(1500);
const qaOwn = (await agent('qa')).result.issues.filter((i) => i.severity === 'error');
const rep = (await agent('layout_report')).result;
const bay = rep.elements.find((e) => e.type === 'verse'), bgImg = rep.elements.find((e) => e.type === 'image');
check('Layout report measures what is really behind the text: dark ink on the dark photo is caught (QA error), the style colours pass, the bayt is the hero and the photo is decorative',
  qaDark.some((m) => m.includes('can hardly be seen')) && bayDark.contrast < 1.5 && qaOwn.length === 0 && bay.contrast > 7 && rep.hero.id === bay.id && bgImg.decorative && bay.fontSizePx > 40 && bay.lines === 2 && rep.emptySpacePct > 50,
  `dark look: bayt ${bayDark.contrast}:1 (${bayDark.textColor} on ${bayDark.backgroundColor}), errors ${qaDark.length}; own colours: bayt ${bay.contrast}:1, ${bay.fontSizePx}px, ${bay.lines} lines, hero ${rep.hero.name}, empty ${rep.emptySpacePct}%`);

// ── The checker never traps you: "Export anyway" (a person only) + the "Decoration mark" role ──
{
  await agent('new_post', { style: 'night-archive-paper', format: 'feed' }); await settle(1500);
  // Omar's own case: a mint ق monogram added as a bayt on cream paper, with the ◆ dropped on top of it
  const qaId = (await agent('add_element', { type: 'verse', text: 'ق', x: 47, y: 73, width: 20, height: 13, color: '#04efaf', fontSize: 154 })).result.id;
  const diaId = (await post()).elements.find((e) => e.text === '◆').id;
  await agent('update_element', { id: diaId, role: undefined, x: 47, y: 73 });
  await p.evaluate((id) => window.__studio.getState().updateElement(id, { role: undefined }), diaId); await settle(1500);
  const errsA = await qa();
  const agentTry = (await agent('export')).result;
  const nA = exportsCount();
  await p.evaluate(() => window.__studio.getState().setLeftDock('render')); await settle(600);
  const visibleEarly = await p.getByTestId('export-anyway').isVisible(); // already there while the check shows an error: nothing to click first
  await p.getByTestId('export-btn').click();
  const sawBlocked = await waitFor(() => p.getByTestId('export-blocked').isVisible(), 15000);
  const sawAnyway = await p.getByTestId('export-anyway').isVisible();
  const stillN = exportsCount() === nA;
  await p.getByTestId('export-anyway').click();
  const savedAnyway = await waitFor(() => exportsCount() === nA + 1, 30000);
  const newest = fs.readdirSync(`${DATA}/exports`).map((f) => ({ f, t: fs.statSync(`${DATA}/exports/${f}`).mtimeMs })).sort((x, y) => y.t - x.t)[0].f;
  const hdr = fs.readFileSync(`${DATA}/exports/${newest}`).subarray(0, 24);
  const pngOk = hdr.subarray(1, 4).toString() === 'PNG' && hdr.readUInt32BE(16) === 1080 && hdr.readUInt32BE(20) === 1350;
  check('Export anyway: a checker error blocks the AI/bot export, but a person sees "Export anyway" and gets the 1080×1350 PNG',
    errsA.some((m) => m.includes('can hardly be seen')) && agentTry.blocked === true && visibleEarly && sawBlocked && sawAnyway && stillN && savedAnyway && pngOk,
    `errors: ${errsA.length} (${errsA[0]?.slice(0, 50)}), agent blocked: ${agentTry.blocked}, button shown before any click: ${visibleEarly}, saved: ${savedAnyway} ${newest.slice(-22)}`);

  // the proper fix for a decorative mark: give the ق and the ◆ the "Decoration mark" role (it is in the Role list)
  await p.evaluate((id) => window.__studio.getState().selectElement(id), qaId); await settle(500);
  await p.getByRole('combobox').filter({ hasText: /^None$/ }).first().click();
  const optionListed = await p.getByRole('option', { name: /Decoration mark/ }).isVisible();
  await p.getByRole('option', { name: /Decoration mark/ }).click(); await settle(300);
  await p.evaluate((id) => window.__studio.getState().updateElement(id, { role: 'ornament' }), diaId); await settle(1500);
  const errsB = await qa();
  const nB = exportsCount();
  const okExport = (await agent('export')).result;
  check('"Decoration mark" role: set from the Role list, the ق and ◆ stop raising errors and the normal export works (no override)',
    optionListed && (await post()).elements.find((e) => e.id === qaId).role === 'ornament' && errsB.length === 0 && !okExport.blocked && exportsCount() === nB + 1,
    `option listed: ${optionListed}, errors left: ${errsB.length}${errsB[0] ? ' (' + errsB[0].slice(0, 60) + ')' : ''}, exported: ${exportsCount() === nB + 1}`);
}

// ── "Send to back" must not make an element vanish from the exported PNG (negative layers used to fall behind the paper) ──
{
  await agent('new_post', { style: 'night-archive-paper', format: 'feed' }); await settle(1500);
  const lgId = (await agent('add_element', { type: 'logo', text: 'قبس', x: 50, y: 25, width: 50, height: 25, color: '#04efaf', fontSize: 200, role: 'ornament' })).result.id;
  const imId = (await agent('add_element', { type: 'image', x: 33, y: 27, width: 13, height: 11, src: 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#ff00aa"/></svg>').toString('base64') })).result.id;
  await p.evaluate(([a, c]) => { const s = window.__studio.getState(); s.sendToBack(a); s.sendToBack(c); }, [lgId, imId]); await settle(1500); // the same action as the "send to back" button
  const zs = await p.evaluate(([a, c]) => { const els = window.__studio.getState().currentPost().elements; return [els.find((e) => e.id === a).zIndex, els.find((e) => e.id === c).zIndex]; }, [lgId, imId]);
  const nZ = exportsCount();
  const zr = (await agent('export', { scale: 1 })).result;
  const zFile = zr.fileName || fs.readdirSync(`${DATA}/exports`).map((f) => ({ f, t: fs.statSync(`${DATA}/exports/${f}`).mtimeMs })).sort((x, y) => y.t - x.t)[0].f;
  const zCount = await p.evaluate(async (d) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + d; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const px = g.getImageData(0, 0, c.width, c.height).data; let mint = 0, pink = 0;
    for (let i = 0; i < px.length; i += 4) { const [R, G, B] = [px[i], px[i + 1], px[i + 2]]; if (Math.abs(R - 4) < 25 && Math.abs(G - 239) < 25 && Math.abs(B - 175) < 25) mint++; if (Math.abs(R - 255) < 25 && G < 30 && Math.abs(B - 170) < 25) pink++; }
    return { mint, pink };
  }, fs.readFileSync(`${DATA}/exports/${zFile}`).toString('base64'));
  check('Send to back: a logo and a photo sent behind the text (negative layers) are still in the exported PNG',
    zs[0] < 0 && zs[1] < 0 && exportsCount() === nZ + 1 && zCount.mint > 3000 && zCount.pink > 2000,
    `layers ${zs.join(', ')}; mint logo pixels in the PNG: ${zCount.mint}, photo pixels: ${zCount.pink}`);
}

// ── Switching style keeps your words (bayt + poet), leaves no sample text, and a fresh post still shows the sample ──
{
  const SAMPLE = /عَلى قَدْرِ|المُتَنَبِّي|ابْنُ الرُّومِيّ|طَوَاهُ|IBN AL-RUMI|BAGHDAD|TAREFE|Whoever recognizes|إِذَا أَقْبَلَ الصَّبَاحُ|الوَحْدَةُ مَدْرَسَةُ|رِثَاءُ ابْنِهِ/;
  await agent('new_post', { style: 'hairline-classic', format: 'feed' }); await settle(800);
  await agent('set_text', { type: 'verse', text: 'نَصِّي ==الخَاصُّ== هُنَا\nوَالسَّطْرُ الثَّانِي لِي' });
  await agent('update_element', { type: 'paragraph', text: '·  أَبُو تَمَّام  ·' }); await settle(500);
  const fails = [];
  for (const st of ['night-archive', 'coral-glossary', 'maroon-blush', 'calligraphic-watermark', 'luxury-parchment', 'scholar-portrait', 'panel-card', 'hairline-classic']) {
    await agent('apply_style', { style: st }); await settle(1300);
    const po = (await agent('state')).result.post;
    const shownT = po.elements.filter((e) => e.text && !e.hidden).map((e) => e.text).join(' | ');
    const errs = (await agent('qa')).result.issues.filter((i) => i.severity === 'error');
    const photo = po.elements.some((e) => e.type === 'image' && !e.hidden && /-default$/.test(e.src || ''));
    if (!shownT.includes('الخَاصُّ') || !shownT.includes('الثَّانِي') || !shownT.includes('أَبُو تَمَّام') || SAMPLE.test(shownT) || errs.length || photo)
      fails.push(`${st}: ${errs[0]?.message || (photo ? 'sample photo' : SAMPLE.test(shownT) ? 'sample: ' + shownT.match(SAMPLE)[0] : 'text lost')}`);
  }
  await agent('new_post', { style: 'hairline-classic', format: 'feed' }); await settle(800);
  await agent('apply_style', { style: 'night-archive' }); await settle(1200);
  const freshShown = (await agent('state')).result.post.elements.filter((e) => e.text && !e.hidden).map((e) => e.text).join(' | ');
  check('Switching style keeps your bayt and poet through 8 styles (no sample text or sample photo left, QA 0 errors); an untouched post still shows the new style’s sample',
    fails.length === 0 && freshShown.includes('طَوَاهُ'), fails.join(' ; ') || '8/8');
}

// ── Style picker: search, categories, and every preview shows YOUR words; picking one keeps them ──
{
  await agent('new_post', { style: 'hairline-classic', format: 'feed' }); await settle(800);
  await agent('set_text', { type: 'verse', text: 'السَّيْفُ أَصْدَقُ أَنْبَاءً مِنَ الكُتُبِ\nفِي حَدِّهِ الحَدُّ بَيْنَ الجِدِّ وَاللَّعِبِ' }); await settle(500);
  await p.evaluate(() => window.__studio.getState().setLeftDock('styles')); await settle(800);
  await p.getByTestId('styles-search').fill('الأرشيف'); await settle(600); // Arabic name of Night Archive
  const found = await p.locator('[data-testid^="style-card-"]').count();
  await p.getByTestId('styles-search').fill(''); await p.getByTestId('styles-chip-avatar').click(); await settle(600);
  const avatars = await p.locator('[data-testid^="style-card-"]').count();
  await p.getByTestId('styles-chip-all').click(); await settle(400);
  const card = p.getByTestId('style-card-cinematic-midnight');
  await card.scrollIntoViewIfNeeded(); await waitFor(async () => (await card.textContent()).includes('السَّيْفُ'), 8000);
  const previewMine = (await card.textContent()).includes('السَّيْفُ');
  await card.click(); await settle(1200);
  const picked = await post();
  await p.screenshot({ path: `${SHOTS}/46-style-picker.png` });
  check('Style picker: Arabic search «الأرشيف» finds Night Archive (1 style), the Profile picture chip shows the 5 avatars, previews show your bayt, and picking one keeps it',
    found === 2 && /* Night Archive + Night Archive · Paper */  avatars === 5 && previewMine && picked.styleId === 'cinematic-midnight' && picked.elements.some((e) => !e.hidden && e.text?.includes('السَّيْفُ')),
    `search ${found}, avatars ${avatars}, preview has my text ${previewMine}, picked ${picked.styleId}`);
}

// ── Posts panel: newest first, search, PageUp/PageDown between posts; the top bar never overflows ──
{
  await agent('new_post', { style: 'hairline-classic', format: 'feed' }); await settle(600);
  const tag = `زُمُرُّدِيَّةٌ${Date.now() % 100000}`; // a word no real post has
  await agent('set_text', { type: 'verse', text: `قَصِيدَةُ ${tag}\nسَطْرٌ ثَانٍ` }); await settle(300);
  const firstId = (await post()).id;
  await agent('new_post', { style: 'hairline-classic', format: 'feed' }); await settle(600);
  const secondId = (await post()).id;
  await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await settle(800);
  const topCard = await p.locator('[data-post-card]').first().getAttribute('data-post-card');
  await p.getByTestId('posts-search').fill(tag.replace(/[\u064B-\u065F]/g, '')); await settle(600); // typed without tashkeel
  const hits = await p.locator('[data-post-card]').evaluateAll((els) => els.map((e) => e.getAttribute('data-post-card')));
  await p.getByTestId('posts-search').fill(''); await settle(300);
  await p.locator('.studio-canvas').click({ position: { x: 5, y: 5 } }); // focus the canvas area, nothing selected
  await p.keyboard.press('PageDown'); await settle(500);
  const afterDown = (await post()).id;
  await p.keyboard.press('PageUp'); await settle(500);
  const afterUp = (await post()).id;
  const overflow = await p.evaluate(() => { const h = document.querySelector('header'); return h.scrollWidth - h.clientWidth; });
  check('Posts panel lists newest first and searches post text (tashkeel ignored); PageDown/PageUp move to the next/previous post; the top bar fits',
    topCard === secondId && hits.length === 1 && hits[0] === firstId && afterDown === firstId && afterUp === secondId && overflow <= 0,
    `top ${topCard === secondId}, search hits ${hits.length} (${hits.join(',')}; first ${firstId}, second ${secondId}), down→${afterDown === firstId}, up→${afterUp === secondId}, header overflow ${overflow}px`);
}

// ── Clicking picks what you see: backdrops let clicks through; Ctrl+click walks down through the layers ──
{
  await agent('new_post', { style: 'night-archive', format: 'feed' }); await settle(1500);
  const po = await post();
  const verseEl = po.elements.find((e) => e.type === 'verse');
  const box = await canvas().boundingBox();
  const at = { x: box.x + box.width * verseEl.x / 100, y: box.y + box.height * verseEl.y / 100 };
  await p.mouse.click(at.x, at.y); await settle(300);
  const plain = await p.evaluate(() => window.__studio.getState().selectedElement()?.type);
  const walk = [];
  for (let i = 0; i < 3; i++) {
    await p.keyboard.down('Control'); await p.mouse.click(at.x, at.y); await p.keyboard.up('Control'); await settle(250);
    walk.push(await p.evaluate(() => { const e = window.__studio.getState().selectedElement(); return e?.role || e?.type; }));
  }
  check('A plain click on the bayt selects the bayt (not the frame or the photo behind it); Ctrl+click walks down: frame → background photo → back to the bayt',
    plain === 'verse' && walk[0] === 'frame' && walk[1] === 'background' && walk[2] === 'quote', `click → ${plain}; ctrl+click → ${walk.join(' → ')}`);
  await p.keyboard.press('Escape');
}

// ── Ctrl+K quick switcher: jump to a style (keeps your words), a post, a panel, an action ──
{
  await agent('new_post', { style: 'hairline-classic', format: 'feed' }); await settle(600);
  await agent('set_text', { type: 'verse', text: 'بَيْتُ المُفْتَاحِ الأَوَّلُ\nوَالسَّطْرُ الثَّانِي' }); await settle(300);
  const target = (await post()).id;
  await p.keyboard.press('Escape');
  await p.keyboard.press('Control+k'); await waitFor(() => p.evaluate(() => document.activeElement?.dataset?.testid === 'palette-input'));
  await p.keyboard.type('ليلي'); await settle(300); // Arabic name: الأرشيف الليلي
  const first = await p.locator('[data-testid^="palette-item-"]').first().getAttribute('data-testid');
  await p.keyboard.press('Enter'); await settle(1200);
  const styled = await post();
  await p.keyboard.press('Control+k'); await waitFor(() => p.evaluate(() => document.activeElement?.dataset?.testid === 'palette-input')); await p.keyboard.type('panel content'); await settle(300); await p.keyboard.press('Enter'); await settle(500);
  const dock = await p.evaluate(() => window.__studio.getState().leftDock);
  await agent('new_post', { style: 'hairline-classic', format: 'feed' }); await settle(600);
  await p.keyboard.press('Control+k'); await waitFor(() => p.evaluate(() => document.activeElement?.dataset?.testid === 'palette-input')); await p.keyboard.type('المفتاح الاول'); await settle(400); await p.keyboard.press('Enter'); await settle(600); // no tashkeel, plain alef
  const back = (await post()).id;
  check('Ctrl+K: typing «ليلي» + Enter applies Night Archive keeping your bayt; "panel content" opens the Content panel; typing words of a post (no tashkeel) opens it',
    first === 'palette-item-s-night-archive' && styled.styleId === 'night-archive' && styled.elements.some((e) => !e.hidden && e.text?.includes('المُفْتَاحِ')) && dock === 'content' && back === target,
    `first ${first}, style ${styled.styleId}, dock ${dock}, post found ${back === target}`);
}

// ── Content library: paste the content AI's reply → check → make designed posts ──
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: STUDIO_URL });
const SAMPLE_WORDS = /عَلى قَدْرِ|المُتَنَبِّي|ابْنُ الرُّومِيّ|طَوَاهُ|IBN AL-RUMI|BAGHDAD|MELBOURNE|ON SOLITUDE|الوَحْدَةُ|الصَّبَاحُ|صَبَاحٍ|رِثَاءُ|رِثَـاءُ|حَاسُوبٌ|مَتَى آخِرَ|النُّورُ|ضِيَاءٌ|يَنْشَرُ الخَيْرُ|BIOCOMPUTING|فِي تَشْرِيحِ|إِنَّ ==الصَّمْتَ==/;
const visibleText = (po) => po.elements.filter((e) => !e.hidden && typeof e.text === 'string').map((e) => e.text).join(' | ');
await p.evaluate(() => window.__studio.getState().setLeftDock('content')); await settle(800);
if (!(await p.getByTestId('content-paste').isVisible().catch(() => false))) { await p.getByTestId('content-toggle-import').click(); await settle(300); }
await p.getByTestId('content-paste').fill(fs.readFileSync(path.join(ROOT, 'scripts/tests/fixtures/content-sample.md'), 'utf8'));
await p.getByTestId('content-import').click();
await waitFor(() => p.getByTestId('content-card-TEST-D001-P1').isVisible());
const libIds = JSON.parse(fs.readFileSync(`${DATA}/content/library.json`, 'utf8')).posts.map((x) => x.id).filter((id) => id.startsWith('TEST-D'));
const badIssues = (await p.getByTestId('content-issues-TEST-D002-P1').textContent()) || '';
const badDisabled = await p.getByTestId('content-make-TEST-D002-P1').isDisabled();
await p.screenshot({ path: `${SHOTS}/42-content-panel.png` });
check('Content import: the AI reply (text + ```json blocks) is read and saved to data/content/library.json; a broken post is flagged and cannot be made',
  libIds.length === 5 && badDisabled && badIssues.includes('not in the text') && badIssues.includes('ajuz'), `${libIds.length} posts saved; broken one: ${badIssues.slice(0, 110)}`);

await p.getByTestId('content-make-TEST-D001-P1').click();
await waitFor(async () => (await post())?.content?.id === 'TEST-D001-P1'); await settle(2000);
const madeB = await post();
const shownB = visibleText(madeB);
const qaMadeB = await qa();
const revB = JSON.parse(fs.readFileSync(`${DATA}/content/review.json`, 'utf8'))['TEST-D001-P1'];
const onDiskB = await waitFor(() => fs.existsSync(`${DATA}/posts/${madeB.id}.json`) && disk(madeB.id).content?.id === 'TEST-D001-P1');
await snap('43-content-bayt-night-archive');
check('Make post: the bayt goes into Night Archive (own colours) with the highlight marked, poet + theme + day filled, no sample text left, QA 0 errors, linked both ways',
  madeB.styleId === 'night-archive' && madeB.elements.find((e) => e.role === 'quote').text.includes('==السَّيْفُ==') && madeB.elements.find((e) => e.role === 'poet').text.includes('أَبُو تَمَّام')
  && shownB.includes('DAY 001') && shownB.includes('عَمُّورِيَّةَ') && !SAMPLE_WORDS.test(shownB) && qaMadeB.length === 0 && revB?.postIds.includes(madeB.id) && onDiskB,
  `QA errors ${qaMadeB.length} ${qaMadeB[0] || ''}; shown: ${shownB.slice(0, 90)}`);

await p.getByTestId('content-caption-TEST-D001-P1').click(); await settle(500);
const clip = await p.evaluate(() => navigator.clipboard.readText());
check('Caption button copies the ready Instagram caption (hook, caption, question, source, hashtags)',
  clip.startsWith('بيتٌ قيل يوم فتح عمّورية') && clip.includes('متى صدّقك') && clip.includes('المصدر: ديوان أبي تمام') && clip.includes('#أبو_تمام'), clip.slice(0, 60).replace(/\n/g, ' / '));

// the word post (coral glossary) and the story post (story format) through the agent API
const kal = (await agent('content_make_post', { id: 'TEST-D001-P2' })).result; await settle(1500);
const kalPost = await post();
const kalQA = (await agent('qa')).result.issues.filter((i) => i.severity === 'error');
const sto = (await agent('content_make_post', { id: 'TEST-D001-S1' })).result; await settle(1500);
const stoPost = await post();
const stoQA = (await agent('qa')).result.issues.filter((i) => i.severity === 'error');
check('Word post: heading *word*:, meaning, shahid with the word highlighted; story post: story format with the ayah and its reference — both QA 0 errors',
  kalPost.styleId === 'coral-glossary' && kalPost.elements.find((e) => e.role === 'heading').text === '*الجِدّ*:' && kalPost.elements.find((e) => e.role === 'body').text.startsWith('الاجتهاد')
  && kalPost.elements.find((e) => e.role === 'quote').text.includes('==الجِدِّ==') && !SAMPLE_WORDS.test(visibleText(kalPost)) && kalQA.length === 0
  && stoPost.format === 'story' && visibleText(stoPost).includes('زِدْنِي') && visibleText(stoPost).includes('طه') && !SAMPLE_WORDS.test(visibleText(stoPost)) && stoQA.length === 0,
  `word QA ${kalQA.length} ${kalQA[0]?.message || ''}; story QA ${stoQA.length} ${stoQA[0]?.message || ''}; hidden ${JSON.stringify(kal?.hidden)} / ${JSON.stringify(sto?.hidden)}`);

// every style the content prompt may suggest: the same bayt, no sample text left, QA 0 errors
const STYLES = ['night-archive', 'hairline-classic', 'highlighter-quote', 'coral-glossary', 'explainer-bayt', 'calligraphic-watermark', 'reflection-question', 'panel-card', 'carousel-cover', 'cinematic-midnight', 'luxury-parchment'];
const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/tests/fixtures/content-sample.md'), 'utf8').match(/```json\s*([\s\S]*?)```/)[1]).posts[0];
const perStyle = STYLES.map((st) => ({ ...base, id: `TEST-S-${st}`, day: 1, theme: 'العزيمة', style_hint: st }));
await agent('content_import', { text: JSON.stringify({ day: 1, theme: 'العزيمة', posts: perStyle }) });
const styleFails = [];
for (const st of STYLES) {
  const made = await agent('content_make_post', { id: `TEST-S-${st}` });
  if (!made.ok || !made.result?.postId) { styleFails.push(`${st}: ${made.error || 'no post created'}`); continue; }
  await canvas().and(p.locator(`[data-post-id="${made.result.postId}"]`)).waitFor();
  await p.evaluate(() => document.fonts.ready.then(() => undefined));
  const po = await post(); const shown = visibleText(po);
  const errs = (await agent('qa')).result.issues.filter((i) => i.severity === 'error').map((i) => i.message);
  if (po.elements.some((e) => e.type === 'image' && !e.hidden && /-default$/.test(e.src || ''))) styleFails.push(`${st}: a sample scholar photo is shown`);
  if (po.styleId !== st || !shown.includes('السَّيْفُ') || !shown.includes('أَبُو تَمَّام') || SAMPLE_WORDS.test(shown) || errs.length) styleFails.push(`${st}: ${errs[0] || (SAMPLE_WORDS.test(shown) ? 'sample text left: ' + shown.match(SAMPLE_WORDS)[0] : 'text missing')}`);
  await snap(`44-content-style-${st}`);
}
check('The same bayt made in all 11 content styles: bayt + poet in place, no sample text left anywhere, QA 0 errors', styleFails.length === 0, styleFails.join(' ; ') || '11/11');

// test content out of Omar's library again (kept in data/content/_removed.json, never deleted)
await fetch(`${STUDIO_URL}/api/content`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [...libIds, ...perStyle.map((x) => x.id)] }) });

// ── Content in GLM's layout (day objects) and its CSV; style variety; whole day; another style ──
{
  const glm = fs.readFileSync(path.join(ROOT, 'scripts/tests/fixtures/glm-day.json'), 'utf8');
  const csv = fs.readFileSync(path.join(ROOT, 'scripts/tests/fixtures/glm-days.csv'), 'utf8');
  await agent('content_import', { text: glm });
  await agent('content_import', { text: csv });
  const list901 = (await agent('content_list', { day: 901 })).result;
  const list902 = (await agent('content_list', { day: 902 })).result;
  const types = list901.map((x) => x.type).sort().join(',');
  const wordIssue = list901.find((x) => x.type === 'kalima')?.issues.map((i) => i.message).join(' ') || '';
  check('GLM content layout (JSON day objects + CSV) is read: 5 posts a day with the right types; the word post whose example lacks the word is flagged',
    list901.length === 5 && list902.length === 5 && types === 'bayt,hikma,kalima,story,sual' && wordIssue.includes('does not contain the word'),
    `${list901.length}+${list902.length} posts, types ${types}; word: ${wordIssue.slice(0, 80)}`);

  await p.evaluate(() => window.__studio.getState().setLeftDock('content')); await settle(600);
  await p.getByTestId('content-day').selectOption('901'); await settle(400);
  const before = (await p.evaluate(() => window.__studio.getState().posts.length)); const t0 = Date.now();
  await p.getByTestId('content-make-day').click();
  await waitFor(async () => (await p.evaluate(() => window.__studio.getState().posts.length)) >= before + 5, 30000); await settle(1500);
  const dayPosts = await p.evaluate((t0) => window.__studio.getState().posts.filter((x) => x.content?.id?.startsWith('D901-') && x.createdAt >= t0).map((x) => ({ id: x.content.id, style: x.styleId, format: x.format })), t0);
  const styles = new Set(dayPosts.map((x) => x.style));
  check('“Make every post of day” makes all 5 posts of the day, each in a different style (story in story format)',
    dayPosts.length === 5 && styles.size === 5 && dayPosts.find((x) => x.id === 'D901-STORY')?.format === 'story', dayPosts.map((x) => `${x.id.split('-')[1]}:${x.style}`).join(' '));

  const pBefore = dayPosts.find((x) => x.id === 'D901-POETRY');
  await p.getByTestId('content-restyle-D901-POETRY').click();
  await waitFor(async () => (await post())?.styleId !== pBefore.style); await settle(1500);
  const restyled = await post();
  const restyledQA = await qa();
  const keepsText = restyled.elements.some((e) => !e.hidden && typeof e.text === 'string' && e.text.includes('==المَخْرَجُ=='));
  await p.keyboard.press('Control+z'); await settle(800);
  const undone = await post();
  check('“Another style” re-designs the post in place with the same text (QA 0 errors); Ctrl+Z brings the old style back',
    restyled.content?.id === 'D901-POETRY' && restyled.styleId !== pBefore.style && keepsText && restyledQA.length === 0 && undone.styleId === pBefore.style,
    `${pBefore.style} → ${restyled.styleId} → undo → ${undone.styleId}; QA ${restyledQA.length} ${restyledQA[0] || ''}`);
  await fetch(`${STUDIO_URL}/api/content`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [...list901, ...list902].map((x) => x.id) }) });
}

// ── Design rules (GLM's grammar, measured on the rendered post): each bad post trips its rule, good styles trip none ──
{
  const RULES = { spacing: 'letter spacing pulls Arabic', fonts: 'Arabic fonts', lead: 'bigger than the main text', crowded: 'is crowded' };
  const ruleHits = async () => (await agent('qa')).result.issues.map((i) => i.message).filter((m) => Object.values(RULES).some((r) => m.includes(r)));
  const results = [];
  const fresh = () => agent('new_post', { style: 'hairline-classic', format: 'feed' });
  for (const good of ['hairline-classic', 'night-archive', 'highlighter-quote', 'calligraphic-watermark', 'luxury-parchment']) {
    await agent('new_post', { style: good, format: 'feed' });
    const hits = await ruleHits(); results.push({ post: `good:${good}`, ok: hits.length === 0, hits });
  }
  await fresh(); await agent('update_element', { type: 'verse', letterSpacing: 6 });
  let hits = await ruleHits(); results.push({ post: 'bad:tracked-arabic', ok: hits.some((m) => m.includes(RULES.spacing)), hits });
  await fresh(); await agent('update_element', { type: 'verse', fontFamily: '"Reem Kufi", sans-serif' }); await agent('update_element', { type: 'paragraph', fontFamily: '"Aref Ruqaa", serif' });
  await agent('add_element', { type: 'paragraph', text: 'سَطْرٌ ثَالِثٌ', fontFamily: '"Markazi Text", serif', x: 50, y: 70, width: 40, height: 5, fontSize: 24 });
  await agent('add_element', { type: 'paragraph', text: 'سَطْرٌ رَابِعٌ', fontFamily: '"Cairo", sans-serif', x: 50, y: 78, width: 40, height: 5, fontSize: 24 });
  hits = await ruleHits(); results.push({ post: 'bad:four-arabic-fonts', ok: hits.some((m) => m.includes(RULES.fonts)), hits });
  await fresh(); await agent('update_element', { type: 'footer', fontSize: 90, height: 8 });
  hits = await ruleHits(); results.push({ post: 'bad:footer-bigger-than-bayt', ok: hits.some((m) => m.includes(RULES.lead)), hits });
  await fresh(); await agent('add_element', { type: 'paragraph', text: 'نَصٌّ طَوِيلٌ جِدًّا يَمْلَأُ المَنْشُورَ '.repeat(40), x: 50, y: 50, width: 84, height: 84, fontSize: 44, fontSizeAuto: true });
  hits = await ruleHits(); results.push({ post: 'bad:crowded', ok: hits.some((m) => m.includes(RULES.crowded)), hits });
  fs.writeFileSync(`${SHOTS}/design-rules-truth-table.json`, JSON.stringify(results, null, 2));
  check('Design rules truth table: every bad post trips its own rule, and 5 good styles trip none', results.every((r) => r.ok),
    results.map((r) => `${r.post}:${r.ok ? '✓' : '✗ ' + (r.hits[0] || 'no hit')}`).join(' '));
}

// ── Telegram bot, end to end, against a stand-in Telegram server (no real token needed): a whole conversation ──
// (the quick, rule-based mode; the AI mode has its own test: npm run test:telegram)
{
  const http = await import('node:http');
  const { spawn } = await import('node:child_process');
  const sent = [], queue = []; let upd = 0;
  const push = (...items) => queue.push(...items.map((x) => ({ update_id: ++upd, ...x })));
  const msg = (from, text) => ({ message: { message_id: upd + 1, chat: { id: from }, from: { id: from }, text } });
  const tap = (data) => ({ callback_query: { id: `cb${upd}`, from: { id: 42 }, message: { chat: { id: 42 } }, data } });
  const fake = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks);
    const method = req.url.split('/').pop();
    const reply = (result) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ok: true, result })); };
    if (method === 'getUpdates') { if (queue.length) return reply(queue.splice(0)); return setTimeout(() => reply(queue.splice(0)), 500); }
    sent.push({ method, body }); reply({});
  });
  // port 0 = any free port, so several worktrees can run this test at the same time; the bot is pointed at the studio under test (PORT), never a fixed one
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const fakePort = fake.address().port;
  const bot = spawn(process.execPath, [path.join(ROOT, 'scripts/servers/telegram-bot.mjs')], { env: { ...process.env, PORT: new URL(STUDIO_URL).port || '80', TELEGRAM_BOT_TOKEN: '123456789:TESTfakeTokenForTheStandInServer000', TELEGRAM_ALLOWED_USER_IDS: '42', TELEGRAM_API_BASE: `http://127.0.0.1:${fakePort}`, TELEGRAM_MODE: 'quick' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let botLog = ''; bot.stdout.on('data', (d) => (botLog += d)); bot.stderr.on('data', (d) => (botLog += d));
  const docs = () => sent.filter((x) => x.method === 'sendDocument');
  const texts = () => sent.filter((x) => x.method === 'sendMessage').map((x) => JSON.parse(x.body));
  const tgPost = () => { // the post the bot made, read from disk (it works in its own studio page)
    const rev = JSON.parse(fs.readFileSync(`${DATA}/content/review.json`, 'utf8'));
    const id = Object.keys(rev).filter((k) => k.startsWith('TG-')).sort((a, b) => Number(b.slice(3)) - Number(a.slice(3)))[0];
    const pid = rev[id]?.postIds.at(-1); return { id, pid, post: pid && fs.existsSync(`${DATA}/posts/${pid}.json`) ? disk(pid) : { elements: [] } };
  };
  const quote = (po) => po.elements.find((e) => e.role === 'quote' && !e.hidden)?.text ?? '';
  const steps = [];
  push(msg(7, 'hello'), msg(42, 'كلاسيكي\nالسَّيْفُ أَصْدَقُ أَنْبَاءً مِنَ الكُتُبِ\nفِي حَدِّهِ الحَدُّ بَيْنَ الجِدِّ وَاللَّعِبِ\n— أَبُو تَمَّام'));
  await waitFor(() => docs().length >= 1, 150000); await settle(1200); // the bot opens its own studio page first
  const d1 = docs()[0], pngAt = d1 ? d1.body.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47])) : -1;
  const w = pngAt >= 0 ? d1.body.readUInt32BE(pngAt + 16) : 0, h = pngAt >= 0 ? d1.body.readUInt32BE(pngAt + 20) : 0;
  if (pngAt >= 0) fs.writeFileSync(`${SHOTS}/45-telegram-sent.png`, d1.body.subarray(pngAt));
  const first = tgPost(); steps.push(`bayt ${w}x${h} ${first.post.styleId} buttons ${d1?.body.includes('نمط آخر')}`);
  const refused = texts().some((t) => t.chat_id === 7 && t.text.includes('private'));
  push(tap('next')); await waitFor(() => docs().length >= 2, 30000); await settle(800);
  const afterNext = tgPost().post.styleId; steps.push(`next → ${afterNext}`);
  push(tap('hl')); await waitFor(() => texts().some((t) => t.text?.includes('اختر الكلمات')), 20000);
  push(tap('hw:0'), tap('hw:1'), tap('hw:4')); await settle(1500); push(tap('hd')); await waitFor(() => docs().length >= 3, 30000); await settle(800);
  const hl = quote(tgPost().post); steps.push(`highlight ${hl.slice(0, 20)}`);
  push(msg(42, 'الله')); await waitFor(() => docs().length >= 4, 30000); await settle(800);
  const word = tgPost(); steps.push(`word → ${word.post.styleId}`);
  push(msg(42, 'هذا سطر قصير.\nوهذا سطر طويل جدًا لا يشبه عجز بيت من الشعر أبدًا ولا يوازيه')); await waitFor(() => texts().some((t) => t.text === 'ما نوع هذا النص؟'), 30000);
  const asked = texts().some((t) => t.text === 'ما نوع هذا النص؟' && t.reply_markup);
  push(tap('ty:hikma')); await waitFor(() => docs().length >= 5, 30000); await settle(800);
  const prose = tgPost(); steps.push(`asked ${asked} → ${prose.post.styleId}`);
  bot.kill(); fake.close();
  check('Telegram bot conversation: stranger refused; bayt → 2K PNG with buttons; "Another style" re-designs; tap several words to highlight them (neighbours become one phrase); «الله» gets the big-title style; unclear text → the bot asks the type',
    refused && w === 2160 && h === 2700 && first.post.styleId === 'hairline-classic' && afterNext !== 'hairline-classic' && hl.startsWith('==السَّيْفُ أَصْدَقُ==') && hl.includes('==الكُتُبِ==')
      && word.post.styleId === 'maroon-blush' && quote(word.post).includes('الله') && asked && prose.post.styleId === 'highlighter-quote',
    steps.join(' | ') + (docs().length < 5 ? ` | bot log: ${botLog.slice(-300)}` : ''));
  // tidy: content entries and posts made by the bot
  const rev = JSON.parse(fs.readFileSync(`${DATA}/content/review.json`, 'utf8'));
  const tgIds = Object.keys(rev).filter((k) => k.startsWith('TG-') && Number(k.slice(3)) > Date.now() - 20 * 60000);
  await fetch(`${STUDIO_URL}/api/content`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: tgIds }) });
  for (const id of tgIds) for (const pid of rev[id].postIds) await fetch(`${STUDIO_URL}/api/posts/${pid}`, { method: 'DELETE' }); // moved to data/_to_delete/
}

await (await import('./click/canvas-interaction.mjs')).canvasInteraction({ p, ctx, check, STUDIO_URL, SHOTS }); // Photopea-style canvas checks (session A)
await (await import('./click/typography.mjs')).typography({ p, check, STUDIO_URL, SHOTS }); // type scale, words per line, line breaks, kashida
check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
await restoreProfile();
// tidy up: the posts this run made go to data/_to_delete/ (moved, never deleted), so Omar's post list stays his
const made = await p.evaluate((before) => window.__studio.getState().posts.map((x) => x.id).filter((id) => !before.includes(id)), [...postsBefore]);
for (const id of made) await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
await settle(1500);
console.log(`   moved ${made.length} test posts to data/_to_delete/`);
fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();

process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
