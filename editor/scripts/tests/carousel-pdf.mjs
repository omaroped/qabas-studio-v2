// Carousel-as-one-PDF test (run against a TEST studio, never Omar's live one on 8765):
//   QABAS_DATA_DIR=/tmp/qabas-agent-9 STUDIO_URL=http://127.0.0.1:8809 CHROME_PATH=/usr/bin/google-chrome npm run test:carousel-pdf
// Makes a 3-slide set, checks a slide with a QA error blocks the PDF, then downloads the PDF and checks
// one page per slide, page size = the exported PNG's pixel size, and that the pictures inside are the PNGs' pixels.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8809';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test makes and exports posts: run it on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(path.join(DATA, 'exports'), { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const settle = (ms = 900) => p.waitForTimeout(ms);
const exportsBefore = new Set(fs.readdirSync(path.join(DATA, 'exports')));
const postsDir = path.join(DATA, 'posts');
const postsBefore = new Set(fs.existsSync(postsDir) ? fs.readdirSync(postsDir).map((f) => f.replace(/\.json$/, '')) : []);
await p.goto(STUDIO_URL, { waitUntil: 'load' }); await waitFor(() => p.evaluate(() => !!window.__studio && !!window.__agentPage), 60000); await p.waitForTimeout(1500);
const PAGE = await p.evaluate(() => window.__agentPage);
await p.evaluate(() => fetch('/api/agent/focus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page: window.__agentPage }) }));
const agent = (action, args) => fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, page: PAGE }) }).then((r) => r.json());
const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
const exportsNow = () => fs.readdirSync(`${DATA}/exports`).filter((f) => !exportsBefore.has(f));

const TEXT = ['خَرَجَ الخَليلُ بنُ أحمدَ يَوْمًا إلى السّوق، فَسَمِعَ طَرْقَ الصَّفّارينَ على النُّحاس.', 'فَأَصْغى إلى الإيقاع، وأَخَذَ يُعيدُهُ في نَفْسِهِ، حتّى عَرَفَ أنَّ لِلشِّعْرِ أَوْزانًا تُحْصى.', 'فَوَضَعَ عِلْمَ العَروض، وجَمَعَ البُحورَ في دَوائِرَ، وما زالَ النّاسُ يَتَعَلَّمونَها إلى اليَوْم.'].join('\n\n');
const made = await agent('make_carousel', { text: TEXT, title: 'كَيْفَ وُلِدَ العَروض؟', style: 'carousel-cover', slides: 3 });
const ids = made.result?.slides || [];
check('A 3-slide set is made', made.ok && ids.length === 3, made.error || '');
await p.evaluate(() => window.__studio.getState().setLeftDock('render')); await settle(600);
await p.evaluate((id) => window.__studio.getState().selectPost(id), ids[0]); await settle(1500);
check('The PDF button sits in the carousel export box', await p.getByTestId('carousel-export').getByTestId('export-set-pdf').isVisible());
await p.screenshot({ path: `${SHOTS}/carousel-pdf-01-button.png` });

// a slide with a QA error blocks the PDF: nothing downloaded, nothing saved
const s2 = await p.evaluate((id) => window.__studio.getState().posts.find((x) => x.id === id), ids[1]);
const el = s2.elements.find((e) => e.type === 'headline' || e.role === 'heading') || s2.elements.find((e) => e.type === 'paragraph');
await p.evaluate(({ id, elId }) => { const s = window.__studio.getState(); s.selectPost(id); window.__studio.getState().updateElement(elId, { x: 99 }); }, { id: ids[1], elId: el.id });
await p.evaluate((id) => window.__studio.getState().selectPost(id), ids[0]); await settle(1200);
let downloaded = false; const onDl = () => { downloaded = true; }; p.on('download', onDl);
await p.getByTestId('export-set-pdf').click();
const blockedShown = await waitFor(() => p.getByTestId('carousel-export-blocked').isVisible(), 60000);
await settle(1500);
check('A slide with a QA error blocks the PDF (no download, nothing saved)', blockedShown && !downloaded && exportsNow().length === 0);
p.off('download', onDl);
await p.screenshot({ path: `${SHOTS}/carousel-pdf-02-blocked.png` });
await p.evaluate(({ id, elId, x }) => { const s = window.__studio.getState(); s.selectPost(id); window.__studio.getState().updateElement(elId, { x }); }, { id: ids[1], elId: el.id, x: el.x }); await settle(1200);

// the real PDF (if the sample texts still carry other QA notes, "Export anyway" repeats the PDF kind)
await p.evaluate((id) => window.__studio.getState().selectPost(id), ids[0]); await settle(1200);
const dl = p.waitForEvent('download', { timeout: 150000 });
await p.getByTestId('export-set-pdf').click();
let got = null; dl.then((d) => { got = d; });
await settle(3000);
// the button shows while the export runs (disabled) and after a block (enabled): click it only when it is enabled and no PDF came
for (let t = 0; t < 120 && !got; t++) {
  if (await p.getByTestId('export-set-anyway').isEnabled().catch(() => false)) { await p.getByTestId('export-set-anyway').click(); break; }
  await p.waitForTimeout(500);
}
const download = await dl;
const pdfPath = path.join(SHOTS, 'carousel.pdf'); await download.saveAs(pdfPath);
check('The download is a .pdf named like the zip (…_set….pdf)', /_set.*\.pdf$/.test(download.suggestedFilename()), download.suggestedFilename());
await waitFor(() => exportsNow().some((f) => f.includes('_set') && fs.readdirSync(`${DATA}/exports/${f}`).length === 3), 20000);
const folder = exportsNow().find((f) => f.includes('_set'));
const pngs = folder ? fs.readdirSync(`${DATA}/exports/${folder}`).sort() : [];
check('The same slides are saved as 01–03.png in data/exports', pngs.join() === '01.png,02.png,03.png' && download.suggestedFilename() === `${folder}.pdf`, `${folder}`);

const pdf = fs.readFileSync(pdfPath);
const txt = pdf.toString('latin1');
check('The file is a PDF', txt.startsWith('%PDF-') && txt.trimEnd().endsWith('%%EOF'));
const boxes = [...txt.matchAll(/\/MediaBox \[0 0 (\d+) (\d+)\]/g)].map((m) => ({ w: +m[1], h: +m[2] }));
check('One page per slide (3)', (txt.match(/\/Type \/Page /g) || []).length === 3 && boxes.length === 3, `${boxes.length} pages`);
const sizes = pngs.map((f) => pngSize(fs.readFileSync(`${DATA}/exports/${folder}/${f}`)));
check('Each page is the slide\'s pixel size', boxes.length === 3 && boxes.every((bx, i) => bx.w === sizes[i].w && bx.h === sizes[i].h), boxes.map((x) => `${x.w}x${x.h}`).join(', '));
// lossless: inflate each image stream and compare its RGB with a PNG decode done in the browser
const streams = [...txt.matchAll(/\/Subtype \/Image \/Width (\d+) \/Height (\d+) \/ColorSpace \/DeviceRGB[^>]*?\/Length (\d+) >>\nstream\n/g)];
const rgbs = streams.map((m) => { const start = m.index + m[0].length; return zlib.inflateSync(pdf.subarray(start, start + Number(m[3]))); });
check('Each page holds a full RGB picture of the right size', rgbs.length === 3 && rgbs.every((r, i) => r.length === sizes[i].w * sizes[i].h * 3));
const ref = await p.evaluate(async (urls) => Promise.all(urls.map(async (u) => { const bmp = await createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0); const d = x.getImageData(0, 0, bmp.width, bmp.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) >>> 0; return h; })),
  pngs.map((f) => `data:image/png;base64,${fs.readFileSync(`${DATA}/exports/${folder}/${f}`).toString('base64')}`));
const hashOf = (r) => { let h = 0; for (let i = 0; i < r.length; i += 3) h = (h * 31 + r[i] + r[i + 1] * 3 + r[i + 2] * 7) >>> 0; return h; };
check('The pixels in the PDF are the exported PNGs\' pixels (lossless)', rgbs.length === 3 && rgbs.every((r, i) => hashOf(r) === ref[i]));
check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));

// tidy up: test posts and exports are moved to data/_to_delete/, never deleted
const ours = await p.evaluate((before) => window.__studio.getState().posts.map((x) => x.id).filter((id) => !before.includes(id)), [...postsBefore]);
for (const id of ours) await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
await settle(1500);
const outs = exportsNow();
if (outs.length) { const trash = path.join(DATA, '_to_delete', `test-carousel-pdf-${Date.now()}`); fs.mkdirSync(trash, { recursive: true }); for (const f of outs) fs.renameSync(path.join(DATA, 'exports', f), path.join(trash, f)); }
console.log(`   PDF kept at ${pdfPath}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
