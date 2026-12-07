#!/usr/bin/env node
// Release gate, web edition on a phone: a new client on an iPhone-sized and an Android-sized touch screen.
// Each one connects an AI provider, asks for ten slides, saves a backup, reopens the studio, exports the set,
// then restores the backup in a clean browser and exports a slide there. The model is a local stand-in that
// answers with one compose call (a real model's quality is not checked here). Chromium emulates both phones:
// screen size, touch, pixel ratio and user agent, not Safari's engine.
//   npm run build:web && npm run test:web-phone
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';
import sharp from 'sharp';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'out');
if (!fs.existsSync(path.join(OUT, 'index.html'))) { console.error('No out/ folder. Run: npm run build:web'); process.exit(1); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  let file = path.join(OUT, path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
  if (file !== OUT && !file.startsWith(OUT + path.sep)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
  if (!fs.existsSync(file)) { file = path.join(OUT, '404.html'); res.statusCode = 404; }
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).on('error', (e) => { console.error(`Could not read ${file}:`, e); if (!res.headersSent) res.writeHead(500); res.end(); }).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'qabas-web-phone-'));
const SHOT = process.env.SHOT || TMP;

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const ready = (page) => page.waitForFunction(() => window.__studio?.getState().currentPost(), null, { timeout: 60_000 });
const storedTitles = (page) => page.evaluate(() => fetch('/api/posts').then((r) => r.json()).then((d) => d.posts.map((p) => p.title)));
const pngSize = async (file) => { const m = await sharp(file).metadata(); return `${m.format} ${m.width}×${m.height}`; };

const TITLES = ['أثر المكان', 'الجدار شاهد', 'ما الذي بقي؟', 'نافذة على الرمل', 'ذاكرة الطريق', 'يعود بعض الأمس', 'على العتبة', 'باب من حجر', 'عين القارئ', 'مكان لا يغيب'];
const LAYOUTS = ['cover', 'editorial', 'quote', 'editorial', 'editorial', 'quote', 'editorial', 'editorial', 'editorial', 'closing'];
const SLIDES = LAYOUTS.map((layout, i) => ({ layout, title: TITLES[i], body: 'كلّما عاد المرء إلى مكانٍ قديم، استعاد شيئًا من ذاكرته.' }));
const SET_TITLE = 'ذاكرة الديار';

// iPhone in English, Android in Arabic (right to left)
const PHONES = [
  { name: 'iPhone 15', device: devices['iPhone 15'], lang: 'en', ready: 'Your 10 editable slides are ready.' },
  { name: 'Pixel 7', device: devices['Pixel 7'], lang: 'ar', ready: 'جهزت 10 شرائح قابلة للتعديل.' },
];

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
async function phone(spec) {
  const { defaultBrowserType: _engine, ...device } = spec.device;
  const ctx = await browser.newContext({ ...device, acceptDownloads: true });
  await ctx.addInitScript((lang) => { if (!localStorage.getItem('qabas-lang')) localStorage.setItem('qabas-lang', JSON.stringify({ state: { lang }, version: 0 })); }, spec.lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}
const openSheet = async (page, id) => { await page.getByTestId('phone-more').tap(); await page.getByTestId(`menu-${id}`).tap(); };
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

try {
  for (const spec of PHONES) {
    const tag = spec.name.toLowerCase().replace(/\s+/g, '-');
    const { ctx, page, errors } = await phone(spec);
    let modelCalls = 0;
    await ctx.route('**/mock-model/chat/completions', (route) => {
      modelCalls++;
      return route.fulfill({ json: {
        choices: [{ message: { role: 'assistant', tool_calls: [{ id: 'one', type: 'function', function: {
          name: 'studio_compose_images', arguments: JSON.stringify({ title: SET_TITLE, look: 'paper', format: 'feed', slides: SLIDES }),
        } }] } }],
        usage: { total_tokens: 120 },
      } });
    });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await ready(page);
    check(`${spec.name}: the phone layout opens (${spec.lang})`, await page.getByTestId('phone-topbar').isVisible() && await noSideScroll(page));

    // 1. connect: the chat's own setup, an OpenAI-compatible provider
    await page.getByTestId('assistant-open').tap();
    if (!(await page.getByTestId('ai-settings').isVisible().catch(() => false))) await page.getByTestId('assistant-settings').tap();
    // the web edition has no local agents, so the provider list is the API one directly
    if (await page.getByTestId('ai-mode-api').isVisible().catch(() => false)) await page.getByTestId('ai-mode-api').tap();
    await page.getByTestId('ai-provider').selectOption('custom');
    await page.getByTestId('ai-base-url').fill(BASE + '/mock-model');
    await page.getByTestId('ai-model').fill('test-composer');
    if (await page.getByTestId('ai-key').isVisible().catch(() => false)) await page.getByTestId('ai-key').fill('local-test-key');
    await page.getByTestId('ai-settings-done').tap();
    await page.screenshot({ path: path.join(SHOT, `${tag}-1-connected.png`) });

    // 2. ask for ten slides
    await page.getByTestId('assistant-input').fill('صمّم كاروسيل عربي من عشر شرائح عن ذاكرة الديار.');
    await page.getByTestId('assistant-send').tap();
    const reply = page.getByTestId('assistant-reply').filter({ hasText: spec.ready });
    const replied = await reply.waitFor({ timeout: 120_000 }).then(() => true, (e) => { console.error(e.message); return false; });
    const stored = await storedTitles(page);
    const setTitles = TITLES.map((_, i) => `${SET_TITLE} · ${i + 1}`);
    check(`${spec.name}: one model request makes ten slides, saved, and the chat says ready`, replied && modelCalls === 1 && setTitles.every((t) => stored.includes(t)), `${modelCalls} request(s), ${stored.filter((t) => t.startsWith(SET_TITLE)).length} stored`);
    await page.screenshot({ path: path.join(SHOT, `${tag}-2-ten-slides.png`) });
    await page.getByTestId('assistant-sheet').getByTestId('sheet-close').tap();

    // 3. save the project: the backup file
    await openSheet(page, 'posts');
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), page.getByTestId('posts-backup').tap()]);
    const backupFile = path.join(TMP, `${tag}-${download.suggestedFilename()}`);
    await download.saveAs(backupFile);
    const backup = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
    const localToday = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
    check(`${spec.name}: the backup holds the ten slides, named with today's local date`, setTitles.every((t) => backup.posts?.some((p) => p.title === t)) && download.suggestedFilename() === `qabas-backup-${localToday}.json`, download.suggestedFilename());

    // 4. reopen: everything is still there, and the whole set exports
    await page.reload({ waitUntil: 'load' });
    await ready(page);
    const after = await page.evaluate(() => window.__studio.getState().posts.map((p) => ({ id: p.id, title: p.title, index: p.carousel?.index })));
    const cover = after.find((p) => p.title === `${SET_TITLE} · 1`);
    check(`${spec.name}: after reopening, the ten slides are there in order`, setTitles.every((t, i) => after.find((p) => p.title === t)?.index === i));
    await page.evaluate((id) => window.__studio.getState().selectPost(id), cover.id);
    await openSheet(page, 'render');
    await page.getByTestId('qa-ok').waitFor({ timeout: 30_000 }).catch((e) => console.error('qa-ok:', e.message));
    const setDownload = page.waitForEvent('download', { timeout: 120_000 });
    await page.getByTestId('export-set-btn').tap();
    if (await page.getByTestId('export-set-anyway').isVisible({ timeout: 2_000 }).catch(() => false)) await page.getByTestId('export-set-anyway').tap();
    const zip = await setDownload;
    const zipFile = path.join(TMP, `${tag}-${zip.suggestedFilename()}`);
    await zip.saveAs(zipFile);
    // Python's zipfile honours the UTF-8 name flag (Ubuntu's unzip shows Arabic names as cp437)
    const listing = /\.zip$/i.test(zipFile) ? JSON.parse(execFileSync('python3', ['-I', '-c', [
      'import sys, json, zipfile, os',
      'z = zipfile.ZipFile(sys.argv[1]); infos = z.infolist()',
      'first = next((i for i in infos if i.filename.endswith("/01.png") or i.filename == "01.png"), None)',
      'out = os.path.join(sys.argv[2], "01.png")',
      'first and open(out, "wb").write(z.read(first))',
      'print(json.dumps({"names": [i.filename for i in infos], "utf8": all(i.flag_bits & 0x800 for i in infos), "first": out if first else ""}))',
    ].join('\n'), zipFile, TMP], { encoding: 'utf8' })) : { names: [], utf8: false, first: '' };
    const names = listing.names.map((n) => n.split('/').pop());
    const folder = new Set(listing.names.map((n) => n.split('/').slice(0, -1).join('/')));
    const first = listing.first ? await pngSize(listing.first) : '';
    check(`${spec.name}: after reopening, the set exports as 01–10.png`, names.length === 10 && names.every((n, i) => n === String(i + 1).padStart(2, '0') + '.png') && first === 'png 1080×1350' && listing.utf8 && folder.size === 1, `${[...folder][0]}/ ${names.join(' ')} (${first}, UTF-8 names: ${listing.utf8})`);
    await page.screenshot({ path: path.join(SHOT, `${tag}-3-export.png`) });
    check(`${spec.name}: no page errors, nothing wider than the screen`, !errors.length && await noSideScroll(page), errors.slice(0, 2).join(' | '));
    await ctx.close();

    // 5. a clean phone browser restores the backup and exports a slide
    const fresh = await phone(spec);
    await fresh.page.goto(BASE + '/', { waitUntil: 'load' });
    await ready(fresh.page);
    check(`${spec.name} (clean): starts without the slides`, !(await storedTitles(fresh.page)).some((t) => t.startsWith(SET_TITLE)));
    await openSheet(fresh.page, 'posts');
    await fresh.page.getByTestId('posts-restore-file').setInputFiles(backupFile);
    let restored = [];
    for (let i = 0; i < 80 && !setTitles.every((t) => restored.includes(t)); i++) { await fresh.page.waitForTimeout(250); restored = await storedTitles(fresh.page); }
    check(`${spec.name} (clean): Restore brings back and stores the ten slides`, setTitles.every((t) => restored.includes(t)));
    const slide = await fresh.page.evaluate((t) => window.__studio.getState().posts.find((p) => p.title === t)?.id, `${SET_TITLE} · 2`);
    await fresh.page.evaluate((id) => window.__studio.getState().selectPost(id), slide);
    await fresh.page.keyboard.press('Escape');
    const png = fresh.page.waitForEvent('download', { timeout: 60_000 });
    await fresh.page.getByTestId('topbar-export').tap();
    if (await fresh.page.getByTestId('export-anyway').isVisible({ timeout: 2_000 }).catch(() => false)) await fresh.page.getByTestId('export-anyway').tap();
    const one = await png;
    check(`${spec.name} (clean): a restored slide exports`, await pngSize(await one.path()) === 'png 1080×1350', one.suggestedFilename());
    // the name carries the phone's own date, and a web client is never told about a data/exports folder it does not have
    const today = await fresh.page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
    const said = await fresh.page.evaluate(() => document.body.innerText);
    check(`${spec.name} (clean): the file is named with today's local date; no "data/exports" on screen`, one.suggestedFilename().startsWith(today) && !said.includes('data/exports'), `${today} · ${said.match(/.{0,40}data\/exports.{0,20}/)?.[0] ?? 'no data/exports'}`);
    await fresh.page.screenshot({ path: path.join(SHOT, `${tag}-4-restored.png`) });
    check(`${spec.name} (clean): no page errors`, !fresh.errors.length, fresh.errors.slice(0, 2).join(' | '));
    await fresh.ctx.close();
  }
} finally {
  await browser.close();
  server.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} web-phone check(s) failed` : '\nAll web-phone checks passed');
process.exitCode = failures ? 1 : 0;
