// Carousel test (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8796 CHROME_PATH=/usr/bin/google-chrome npm run test:carousel
// Makes a 3-slide set by hand (Add slide, the strip's +, move, delete, format) and one by the AI (make_carousel),
// exports both and checks the files: data/exports/<name>_set/01.png… and the zip download.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// some top-bar and rail controls live in a menu now: open it (if it is not open yet), then hand back the control
const inMenu = async (pg, menu, id) => { const b = pg.getByTestId(menu); if ((await b.getAttribute('aria-expanded')) !== 'true') { await b.click(); await pg.waitForTimeout(150); } return id.startsWith('nav ') ? pg.locator(id) : pg.getByTestId(id); };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8796';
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

const postsBefore = new Set(fs.existsSync(path.join(DATA, 'posts')) ? fs.readdirSync(path.join(DATA, 'posts')).map((f) => f.replace(/\.json$/, '')) : []);
const exportsBefore = new Set(fs.existsSync(path.join(DATA, 'exports')) ? fs.readdirSync(path.join(DATA, 'exports')) : []);
await p.goto(STUDIO_URL, { waitUntil: 'load' }); await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length >= 0 && !!window.__agentPage), 60000); await p.waitForTimeout(1500);
const TEST_PAGE = await p.evaluate(() => window.__agentPage);
await p.evaluate(() => fetch('/api/agent/focus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page: window.__agentPage }) }));
const agent = (action, args) => fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, page: TEST_PAGE }) }).then((r) => r.json());

const settle = (ms = 900) => p.waitForTimeout(ms);
const state = () => p.evaluate(() => { const s = window.__studio.getState(); return { open: s.currentPostId, posts: s.posts } ; });
const disk = (id) => JSON.parse(fs.readFileSync(`${DATA}/posts/${id}.json`, 'utf8'));
const onDisk = (id) => fs.existsSync(`${DATA}/posts/${id}.json`);
// the slides of a set, in order, as saved on disk
const diskSet = (setId) => fs.readdirSync(`${DATA}/posts`).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(`${DATA}/posts/${f}`, 'utf8'))).filter((x) => x.carousel?.id === setId).sort((a, c) => a.carousel.index - c.carousel.index);
const COUNT = /(\d{1,3})\s*\/\s*(\d{1,3})/;
// every slide's counter says "i / n" and its dots show n with dot i lit
function numbered(slides) {
  return slides.every((s, i) => s.elements.filter((e) => e.type === 'counter' || e.role === 'slide-counter' || e.role === 'counter-label').every((e) => { const m = COUNT.exec(e.text); return m && Number(m[1]) === i + 1 && Number(m[2]) === slides.length; })
    && s.elements.filter((e) => e.type === 'dots').every((e) => e.count === slides.length && e.activeIndex === i));
}
const counters = (slides) => slides.map((s) => s.elements.filter((e) => e.type === 'counter' || e.role === 'slide-counter' || e.role === 'counter-label').map((e) => COUNT.exec(e.text)?.[0]).join(',')).join(' | ');
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
// names inside a zip, read from its central directory
function zipNames(buf) {
  const names = []; let i = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(i + 10); let o = buf.readUInt32LE(i + 16);
  for (let k = 0; k < n; k++) { const len = buf.readUInt16LE(o + 28), extra = buf.readUInt16LE(o + 30), com = buf.readUInt16LE(o + 32); names.push(buf.subarray(o + 46, o + 46 + len).toString('utf8')); o += 46 + len + extra + com; }
  return names;
}
// the QA errors of the open post, once its check has finished
const clearQA = async () => { await waitFor(() => p.evaluate(() => !window.__qaChecking), 10000); return p.evaluate(() => (window.__qa || []).filter((i) => i.severity === 'error').map((i) => i.message)); };

// ── 1. A set by hand ──────────────────────────────────────────────────────────
await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await settle(300);
await p.getByTestId('new-post').click(); await settle();
await p.evaluate(() => window.__studio.getState().applyStyle('bold-hook')); await settle(1500);
const first = (await state()).open;
check('Hand set: a new post (Bold Hook, with a counter) is open and saved', await waitFor(() => onDisk(first)));
check('A post that is not in a carousel shows no slide strip', !(await p.getByTestId('carousel-strip').isVisible()));

await (await inMenu(p, 'add-menu', 'add-slide')).click(); await settle(1200);
let st = await state();
const setId = st.posts.find((x) => x.id === first).carousel?.id;
check('Top-bar "Add slide" makes the post slide 1 of a set and opens slide 2', setId && st.open !== first && st.posts.find((x) => x.id === st.open).carousel?.index === 1);
check('The slide strip shows both slides', await p.getByTestId('carousel-strip').isVisible() && (await p.getByTestId('carousel-slide').count()) === 2);

await p.getByTestId('strip-add-slide').click(); await settle(1500);
check('The strip\'s + adds slide 3', (await p.getByTestId('carousel-slide').count()) === 3);
await waitFor(() => diskSet(setId).length === 3);
let set = diskSet(setId);
check('All 3 slides saved with their place in the set', set.length === 3 && set.map((x) => x.carousel.index).join() === '0,1,2', set.map((x) => x.carousel.index).join());
check('Counters number themselves (01 / 03, 02 / 03, 03 / 03)', numbered(set), counters(set));
check('New slides copy the style and format of the first', set.every((x) => x.styleId === set[0].styleId && x.format === set[0].format && x.palette.paper === set[0].palette.paper));

// write each slide's own text (the body slot) so they differ
const STORY = ['كانَ في قَديمِ الزَّمانِ رَجُلٌ يَحْمِلُ الماءَ إلى النّاس.', 'وكانَ في جَرَّتِهِ شَقٌّ صَغيرٌ يَتَسَرَّبُ مِنْهُ الماء.', 'فَنَبَتَتِ الزُّهورُ على جانِبِ الطَّريقِ كُلِّه.'];
await p.evaluate((texts) => { const s = window.__studio.getState(); const sid = s.currentPost().carousel.id;
  const slides = s.posts.filter((x) => x.carousel?.id === sid).sort((a, c) => a.carousel.index - c.carousel.index);
  slides.forEach((sl, i) => { s.selectPost(sl.id); const body = sl.elements.find((e) => e.role === 'body') || sl.elements.filter((e) => e.type === 'paragraph' || e.type === 'headline').sort((a, c) => c.fontSize - a.fontSize)[0]; window.__studio.getState().updateElement(body.id, { text: texts[i] }); });
}, STORY); await settle(1200);

// move the first slide one place later with the strip's arrow
const firstId = set[0].id, secondId = set[1].id;
await p.getByTestId('carousel-slide').nth(0).getByTestId('slide-later').click(); await settle(1200);
await waitFor(() => diskSet(setId)[0]?.id === secondId);
set = diskSet(setId);
check('Moving slide 1 later swaps it with slide 2 (strip and disk)', set[0].id === secondId && set[1].id === firstId);
check('Counters follow the new order', numbered(set), counters(set));

// the format of one slide is the format of the whole set
await (await inMenu(p, 'format-menu', 'format-square')).click(); await settle(1500);
await waitFor(() => diskSet(setId).every((x) => x.format === 'square'));
set = diskSet(setId);
check('Changing the format changes every slide', set.every((x) => x.format === 'square'), set.map((x) => x.format).join());
await (await inMenu(p, 'format-menu', 'format-feed')).click(); await settle(1500);
await waitFor(() => diskSet(setId).every((x) => x.format === 'feed'));
check('…and back to feed for all', diskSet(setId).every((x) => x.format === 'feed'));

// a 4th slide, then delete it from the strip: moved to data/_to_delete, not deleted
await p.getByTestId('strip-add-slide').click(); await settle(1200);
const fourth = (await state()).open;
await waitFor(() => onDisk(fourth));
check('A 4th slide renumbers the set to "/ 04"', await waitFor(() => numbered(diskSet(setId)) && diskSet(setId).length === 4), counters(diskSet(setId)));
await p.getByTestId('carousel-slide').nth(3).hover();
await p.getByTestId('carousel-slide').nth(3).getByTestId('slide-delete').click(); await settle(1500);
await waitFor(() => !onDisk(fourth));
const trashed = fs.existsSync(`${DATA}/_to_delete`) && fs.readdirSync(`${DATA}/_to_delete`, { recursive: true }).some((f) => String(f).includes(fourth));
check('Deleting a slide moves its file to data/_to_delete', !onDisk(fourth) && trashed);
set = diskSet(setId);
check('…and the other 3 renumber back to "/ 03"', set.length === 3 && numbered(set), counters(set));
await p.screenshot({ path: `${SHOTS}/carousel-01-hand-set-strip.png` });

// export is refused while a slide has QA errors: push slide 2's heading past the edge
await p.evaluate(() => window.__studio.getState().setLeftDock('render')); await settle(600);
const bad = set[1];
const badEl = bad.elements.find((e) => e.type === 'headline' || e.role === 'heading') || bad.elements.find((e) => e.type === 'paragraph');
await p.evaluate(({ id, el }) => { const s = window.__studio.getState(); s.selectPost(id); window.__studio.getState().updateElement(el, { x: 99 }); }, { id: bad.id, el: badEl.id });
await p.evaluate((id) => window.__studio.getState().selectPost(id), set[0].id); await settle(1200);
const exportsNow = () => fs.existsSync(`${DATA}/exports`) ? fs.readdirSync(`${DATA}/exports`).filter((f) => !exportsBefore.has(f)) : [];
// the styles' sample texts can have their own QA notes: export anyway once the deliberate error is found
await p.getByTestId('export-set-btn').click();
const blockedShown = await waitFor(() => p.getByTestId('carousel-export-blocked').isVisible(), 60000);
const blockedOn = (await state()).open;
check('Export is refused while a slide has QA errors (that slide stays open, nothing saved)', blockedShown && exportsNow().length === 0, `open: ${blockedOn === bad.id ? 'slide 2' : blockedOn}`);
await p.screenshot({ path: `${SHOTS}/carousel-02-export-blocked.png` });
// put it back and fix every slide's remaining errors the plain way: export anyway is the user's choice, the test uses a clean set
await p.evaluate(({ id, el, x }) => { const s = window.__studio.getState(); s.selectPost(id); window.__studio.getState().updateElement(el, { x }); }, { id: bad.id, el: badEl.id, x: badEl.x }); await settle(1200);
const leftErrors = [];
for (const sl of set) { await p.evaluate((id) => window.__studio.getState().selectPost(id), sl.id); await settle(1500); const e = await clearQA(); if (e.length) leftErrors.push(`${sl.carousel.index + 1}: ${e.join('; ')}`); }

const dl = p.waitForEvent('download', { timeout: 120000 });
await p.getByTestId(leftErrors.length ? 'export-set-anyway' : 'export-set-btn').click();
const download = await dl;
const zipPath = path.join(SHOTS, 'carousel-hand.zip'); await download.saveAs(zipPath);
await waitFor(() => p.getByTestId('carousel-export-saved').isVisible(), 30000);
const handFolder = exportsNow().find((f) => f.includes('_set'));
const handFiles = handFolder ? fs.readdirSync(`${DATA}/exports/${handFolder}`).sort() : [];
check('Export saves 01.png, 02.png, 03.png into one folder under data/exports', handFiles.join() === '01.png,02.png,03.png', `${handFolder}: ${handFiles.join(', ')}${leftErrors.length ? ` (sample-text QA notes: ${leftErrors.join(' / ')})` : ''}`);
const sizes = handFiles.map((f) => pngSize(fs.readFileSync(`${DATA}/exports/${handFolder}/${f}`)));
check('Every slide PNG is 1080×1350 (feed)', sizes.length === 3 && sizes.every((s) => s.w % 1080 === 0 && s.h / s.w === 1350 / 1080), sizes.map((s) => `${s.w}×${s.h}`).join(', '));
const zipList = zipNames(fs.readFileSync(zipPath));
check('The zip download holds the same 3 slides in order', zipList.length === 3 && zipList.every((n, i) => n.endsWith(`/0${i + 1}.png`)), `${download.suggestedFilename()}: ${zipList.join(', ')}`);
const pixels = handFiles.map((f) => fs.readFileSync(`${DATA}/exports/${handFolder}/${f}`).toString('base64'));
check('Each slide is its own picture (the 3 PNGs differ)', new Set(pixels).size === 3);
await p.screenshot({ path: `${SHOTS}/carousel-03-hand-exported.png` });

// ── 2. A set by the AI ────────────────────────────────────────────────────────
const TEXT = [
  'خَرَجَ الخَليلُ بنُ أحمدَ يَوْمًا إلى السّوق، فَسَمِعَ طَرْقَ الصَّفّارينَ على النُّحاس.',
  'فَأَصْغى إلى الإيقاع، وأَخَذَ يُعيدُهُ في نَفْسِهِ، حتّى عَرَفَ أنَّ لِلشِّعْرِ أَوْزانًا تُحْصى.',
  'فَوَضَعَ عِلْمَ العَروض، وجَمَعَ البُحورَ في دَوائِرَ، وما زالَ النّاسُ يَتَعَلَّمونَها إلى اليَوْم.',
].join('\n\n');
const made = await agent('make_carousel', { text: TEXT, title: 'كَيْفَ وُلِدَ العَروض؟', style: 'carousel-cover', slides: 3 });
const aiIds = made.result?.slides || [];
check('AI make_carousel splits the story into 3 slides', made.ok && aiIds.length === 3, made.error || '');
const aiSet = made.result?.set;
await waitFor(() => aiSet && diskSet(aiSet).length === 3, 10000);
let ai = aiSet ? diskSet(aiSet) : [];
check('AI slides: same style and format, own text, numbered "[ 01 / 03 ]"…', ai.length === 3 && ai.every((x) => x.styleId === 'carousel-cover' && x.format === ai[0].format) && numbered(ai) && ai.every((x, i) => JSON.stringify(x.elements).includes(TEXT.split('\n\n')[i].slice(0, 20))), counters(ai));
await agent('select_post', { id: aiIds[2] }); // add_slide puts the new slide after the open one
const added = await agent('add_slide', { text: 'وهذه شريحةٌ رابعةٌ للتجربة.' });
check('AI add_slide (on slide 3) adds slide 4', added.ok && added.result?.slide === 4 && await waitFor(() => diskSet(aiSet).length === 4), added.error || '');
const removed = await agent('remove_slide', { id: added.result?.id });
check('AI remove_slide takes it out again (to _to_delete)', removed.ok && removed.result?.slides?.length === 3 && await waitFor(() => !onDisk(added.result.id)), removed.error || '');
const moved = await agent('move_slide', { id: aiIds[2], slide: 1 });
await waitFor(() => diskSet(aiSet)[0]?.id === aiIds[2]);
check('AI move_slide puts slide 3 first, counters follow', moved.ok && numbered(diskSet(aiSet)) && diskSet(aiSet)[0].id === aiIds[2], counters(diskSet(aiSet)));
await agent('move_slide', { id: aiIds[2], slide: 3 });
const stt = await agent('state', {});
check('AI state shows the open carousel', stt.result?.carousel?.set === aiSet && stt.result.carousel.slides.length === 3);
await p.evaluate((id) => window.__studio.getState().selectPost(id), aiIds[0]); await settle(1500);
await p.screenshot({ path: `${SHOTS}/carousel-04-ai-set.png` });
const before2 = new Set(exportsNow());
let ex = await agent('export_carousel', {});
if (ex.ok && ex.result?.blocked) console.log(`   AI set has QA errors on slide ${ex.result.slide}: ${ex.result.issues.map((i) => i.message).join('; ')}`);
check('AI export_carousel saves 01–03.png in one folder', ex.ok && !ex.result?.blocked && ex.result.files.join() === '01.png,02.png,03.png' && fs.readdirSync(`${DATA}/exports/${ex.result.folder}`).sort().join() === '01.png,02.png,03.png', ex.error || JSON.stringify(ex.result).slice(0, 300));
check('…in a new folder, next to the hand-made set', ex.result?.folder && !before2.has(ex.result.folder));

check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));

// tidy up: test posts and test export folders go to data/_to_delete/ (moved, never deleted)
const ours = await p.evaluate((before) => window.__studio.getState().posts.map((x) => x.id).filter((id) => !before.includes(id)), [...postsBefore]);
for (const id of ours) await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
await settle(1500);
const trash = path.join(DATA, '_to_delete', `test-carousel-exports-${Date.now()}`);
const outs = exportsNow();
if (outs.length) { fs.mkdirSync(trash, { recursive: true }); for (const f of outs) fs.renameSync(path.join(DATA, 'exports', f), path.join(trash, f)); }
console.log(`   moved ${ours.length} test posts and ${outs.length} test exports to data/_to_delete/`);
fs.writeFileSync(`${SHOTS}/carousel-results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
