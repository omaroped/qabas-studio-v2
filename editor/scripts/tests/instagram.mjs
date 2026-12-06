// Instagram publish test (npm run test:instagram) — NEVER talks to the real Instagram.
// It runs a stand-in for Meta's Graph API on this computer and needs a test studio started with:
//   INSTAGRAM_ACCESS_TOKEN=<IG_TEST_TOKEN> INSTAGRAM_GRAPH_BASE=http://127.0.0.1:<IG_FAKE_PORT> INSTAGRAM_TUNNEL=off
// (the "instagram-test-studio" entry in .claude/launch.json). Then: STUDIO_URL=http://localhost:8797 npm run test:instagram
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8797';
const TOKEN = process.env.IG_TEST_TOKEN || 'qabas-fake-token-7f3e';
const FAKE_PORT = Number(process.env.IG_FAKE_PORT || 8799);
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
if (/:8765\b/.test(STUDIO_URL)) { console.error('Run this against a test studio, never the live one (8765).'); process.exit(1); }
fs.mkdirSync(path.join(DATA, 'exports'), { recursive: true });

const results = [];
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

// ── the stand-in for Meta: checks the Bearer token, fetches each image_url like Meta does, keeps what it got ──
const USER = '17841400000000001';
const fake = { calls: [], images: [], containers: new Map(), published: [], badAuth: 0, tokenInUrl: 0 };
const form = (req) => new Promise((ok) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => ok(Object.fromEntries(new URLSearchParams(b)))); });
const reply = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${FAKE_PORT}`);
  if (url.search.includes(TOKEN)) fake.tokenInUrl++;
  if (req.headers.authorization !== `Bearer ${TOKEN}`) { fake.badAuth++; return reply(res, 401, { error: { code: 190, message: 'Invalid OAuth access token' } }); }
  const parts = url.pathname.split('/').filter(Boolean); // [v25.0, ...]
  const body = req.method === 'POST' ? await form(req) : {};
  fake.calls.push({ method: req.method, path: url.pathname, query: url.search, body });
  if (parts[1] === 'me') return reply(res, 200, { user_id: USER, username: 'qabas_test' });
  if (req.method === 'POST' && parts[1] === USER && parts[2] === 'media') {
    const id = `c${fake.containers.size + 1}`;
    if (body.image_url) {
      try {
        const r = await fetch(body.image_url);
        const buf = Buffer.from(await r.arrayBuffer());
        const meta = await sharp(buf).metadata();
        fake.images.push({ id, ok: r.ok, type: r.headers.get('content-type'), format: meta.format, width: meta.width, height: meta.height, carouselItem: body.is_carousel_item === 'true', caption: body.caption });
      } catch (e) { return reply(res, 400, { error: { code: 9004, error_subcode: 2207052, message: `could not fetch: ${e.message}` } }); }
    }
    fake.containers.set(id, body);
    return reply(res, 200, { id });
  }
  if (req.method === 'POST' && parts[1] === USER && parts[2] === 'media_publish') {
    if (!fake.containers.has(body.creation_id)) return reply(res, 400, { error: { code: 100, message: 'unknown creation_id' } });
    const id = `m${fake.published.length + 1}`;
    fake.published.push({ id, container: fake.containers.get(body.creation_id) });
    return reply(res, 200, { id });
  }
  if (req.method === 'GET' && fake.containers.has(parts[1])) return reply(res, 200, { status_code: 'FINISHED' });
  if (req.method === 'GET' && /^m\d+$/.test(parts[1] ?? '')) return reply(res, 200, { permalink: `https://www.instagram.com/p/TEST${parts[1]}/` });
  return reply(res, 404, { error: { code: 100, message: `fake Meta does not know ${req.method} ${url.pathname}` } });
});
await new Promise((ok) => server.listen(FAKE_PORT, '127.0.0.1', ok));

const exportsBefore = new Set(fs.existsSync(`${DATA}/exports`) ? fs.readdirSync(`${DATA}/exports`) : []);
const recordFile = path.join(DATA, 'instagram', 'published.json');
const recordBefore = fs.existsSync(recordFile) ? fs.readFileSync(recordFile, 'utf8') : null;
const postsBefore = new Set(fs.existsSync(`${DATA}/posts`) ? fs.readdirSync(`${DATA}/posts`).map((f) => f.replace(/\.json$/, '')) : []);
const api = (body, headers = {}) => fetch(`${STUDIO_URL}/api/instagram`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  .then(async (r) => ({ status: r.status, text: await r.text() })).then((r) => ({ ...r, json: JSON.parse(r.text) }));

// ── 1. the route itself ──
const status = await fetch(`${STUDIO_URL}/api/instagram`).then((r) => r.text());
check('GET says connected, with the account name from Meta', /"configured":true/.test(status) && /qabas_test/.test(status), status);
check('The token is never in what the studio answers', !status.includes(TOKEN));
check('The token goes to Meta only in the Authorization header', fake.badAuth === 0 && fake.tokenInUrl === 0, `bad auth ${fake.badAuth}, in URL ${fake.tokenInUrl}`);

// a story-shaped picture (9:16) and a square one, written as test exports
const story = `_ig-test-story-${Date.now()}.png`, square = `_ig-test-square-${Date.now()}.png`;
await sharp({ create: { width: 1080, height: 1920, channels: 3, background: '#203040' } }).png().toFile(path.join(DATA, 'exports', story));
await sharp({ create: { width: 2160, height: 2160, channels: 3, background: '#f4ead5' } }).png().toFile(path.join(DATA, 'exports', square));
const before = fake.calls.length;
const noConfirm = await api({ files: [square], caption: 'x' });
check('Without confirm: true nothing is published (400)', noConfirm.status === 400 && fake.calls.length === before, noConfirm.text);
const foreign = await api({ files: [square], caption: 'x', confirm: true }, { Origin: 'https://evil.example' });
check('A page from another site cannot publish (403)', foreign.status === 403 && fake.calls.length === before, foreign.text);
// DNS rebinding: a website points its own name at 127.0.0.1, so Host and Origin match each other but are not local.
// fetch() cannot set Host, so these go out through http.request.
const raw = (pathName, method, headers, body = '') => new Promise((ok, fail) => {
  const u = new URL(STUDIO_URL);
  const req = http.request({ host: u.hostname, port: u.port, path: pathName, method, headers }, (res) => { let t = ''; res.on('data', (c) => (t += c)); res.on('end', () => ok({ status: res.statusCode, text: t })); });
  req.on('error', fail); req.end(body);
});
const evilHost = `evil.example:${new URL(STUDIO_URL).port}`;
const rebound = await raw('/api/instagram', 'POST', { Host: evilHost, Origin: `http://${evilHost}`, 'Content-Type': 'application/json' }, JSON.stringify({ files: [square], caption: 'x', confirm: true }));
check('DNS rebinding: a foreign Host name cannot publish (403)', rebound.status === 403 && fake.calls.length === before, `${rebound.status} ${rebound.text.slice(0, 80)}`);
const reboundRead = await raw('/api/posts', 'GET', { Host: evilHost });
check('DNS rebinding: a foreign Host name cannot read other API routes either (403)', reboundRead.status === 403, String(reboundRead.status));
const localRaw = await raw('/api/instagram', 'GET', { Host: new URL(STUDIO_URL).host });
const localNamed = await raw('/api/instagram', 'GET', { Host: `127.0.0.1:${new URL(STUDIO_URL).port}`, Origin: `http://127.0.0.1:${new URL(STUDIO_URL).port}` });
check('The studio itself (localhost / 127.0.0.1) still reaches its API', localRaw.status === 200 && localNamed.status === 200, `${localRaw.status} ${localNamed.status}`);
const plain = await fetch(`${STUDIO_URL}/api/instagram`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ files: [square], confirm: true }) });
check('A form-style post (not JSON) is refused (403)', plain.status === 403 && fake.calls.length === before, String(plain.status));
const escape = await api({ files: ['../posts/anything.png'], confirm: true });
check('Only files inside data/exports can be sent', !escape.json.ok && /Not an export/.test(escape.json.error), escape.json.error);
const tall = await api({ files: [story], caption: 'x', confirm: true });
check('A 9:16 story picture is refused as a feed post, in plain words', !tall.json.ok && /4:5/.test(tall.json.error) && fake.published.length === 0, tall.json.error);
const tooManyTags = await api({ files: [square], caption: Array.from({ length: 31 }, (_, i) => `#t${i}`).join(' '), confirm: true });
check('More than 30 hashtags is refused before anything is sent', !tooManyTags.json.ok && /30 hashtags/.test(tooManyTags.json.error) && fake.published.length === 0, tooManyTags.json.error);

// ── 2. the Publish button in the Export panel: one post ──
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(250); } return false; }
await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 30000);
await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await p.waitForTimeout(400);
await p.getByTestId('new-post').click(); await p.waitForTimeout(1500);
await p.evaluate(() => window.__studio.getState().setLeftDock('render'));
check('The Export panel shows the Instagram section with the account', await waitFor(() => p.getByTestId('instagram-publish').isVisible(), 15000) && /qabas_test/i.test(await p.getByTestId('instagram-publish').innerText())); // the title is in CSS capitals
const CAPTION = 'قالَ الإمامُ الشافعيُّ رحمه الله 🌿\n#قبس #شعر';
await p.getByTestId('instagram-caption').fill(CAPTION);
const publishedBefore = fake.published.length;
await p.getByTestId('instagram-publish-btn').click();
await p.waitForTimeout(800);
check('The first click only asks "are you sure" (nothing sent yet)', await p.getByTestId('instagram-confirm').isVisible() && fake.published.length === publishedBefore);
await p.screenshot({ path: `${SHOTS}/instagram-01-confirm.png` });
await p.getByTestId('instagram-cancel').click(); await p.waitForTimeout(500);
check('Cancel closes the question and publishes nothing', !(await p.getByTestId('instagram-confirm').isVisible()) && fake.published.length === publishedBefore);
await p.getByTestId('instagram-publish-btn').click();
await p.getByTestId('instagram-confirm').click();
const singleDone = await waitFor(() => p.getByTestId('instagram-link').isVisible(), 90000);
const msg = await p.getByTestId('instagram-message').innerText().catch(() => '');
const one = fake.published.at(-1), oneImg = fake.images.at(-1);
check('Yes, publish now: the post goes out and its Instagram link is shown', singleDone && fake.published.length === publishedBefore + 1, msg);
check('Meta fetched a real JPEG, 1080–1440 px wide (never upscaled), served as image/jpeg', oneImg?.format === 'jpeg' && oneImg.width >= 1080 && oneImg.width <= 1440 && oneImg.type === 'image/jpeg', JSON.stringify(oneImg));
check('The Arabic caption (with tashkeel, emoji, hashtags) arrives exactly', one?.container?.caption === CAPTION, one?.container?.caption);
await p.screenshot({ path: `${SHOTS}/instagram-02-published.png` });

// ── 3. a carousel: every slide, in order, as one post ──
await p.evaluate(() => window.__studio.getState().makeCarousel([{ text: 'العلمُ صيدٌ والكتابةُ قيدُهُ' }, { text: 'قيّدْ صُيودَكَ بالحبالِ الواثقةْ' }, { text: 'فمِنَ الحماقةِ أنْ تصيدَ غزالةً' }], { styleId: 'calligraphic-watermark' }));
await p.waitForTimeout(2500);
await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await p.waitForTimeout(300);
await p.evaluate(() => window.__studio.getState().setLeftDock('render'));
await waitFor(() => p.getByTestId('instagram-publish-btn').isVisible(), 10000);
const imagesBefore = fake.images.length;
await p.getByTestId('instagram-caption').fill('');
await p.getByTestId('instagram-publish-btn').click();
await p.getByTestId('instagram-confirm').click();
const setDone = await waitFor(async () => fake.published.length === publishedBefore + 2 && await p.getByTestId('instagram-link').isVisible(), 120000);
const setMsg = await p.getByTestId('instagram-message').innerText().catch(() => '');
const parent = fake.published.at(-1)?.container ?? {};
const kids = fake.images.slice(imagesBefore);
check('The carousel publishes as ONE post with all 3 slides in order', setDone && parent.media_type === 'CAROUSEL' && parent.children === kids.map((k) => k.id).join(',') && kids.length === 3, `${setMsg} · children ${parent.children}`);
check('Each slide went up as a carousel item JPEG', kids.every((k) => k.carouselItem && k.format === 'jpeg'), JSON.stringify(kids.map((k) => `${k.width}x${k.height}`)));
await p.screenshot({ path: `${SHOTS}/instagram-03-carousel.png` });
check('The page never shows the token', !(await p.content()).includes(TOKEN));
const rec = fs.existsSync(recordFile) ? JSON.parse(fs.readFileSync(recordFile, 'utf8')) : [];
check('data/instagram/published.json keeps what went out (no token in it)', rec.length >= 2 && !JSON.stringify(rec).includes(TOKEN), `${rec.length} entries`);
check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));

// tidy up: test posts, test exports and the test publish record go to data/_to_delete/ (moved, never deleted)
const ours = await p.evaluate((before) => window.__studio.getState().posts.map((x) => x.id).filter((id) => !before.includes(id)), [...postsBefore]);
for (const id of ours) await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
await p.waitForTimeout(1500);
const trash = path.join(DATA, '_to_delete', `test-instagram-${Date.now()}`);
fs.mkdirSync(trash, { recursive: true });
const outs = fs.readdirSync(`${DATA}/exports`).filter((f) => !exportsBefore.has(f));
for (const f of outs) fs.renameSync(path.join(DATA, 'exports', f), path.join(trash, f));
if (fs.existsSync(recordFile)) { fs.renameSync(recordFile, path.join(trash, 'published.json')); if (recordBefore != null) fs.writeFileSync(recordFile, recordBefore); }
console.log(`   moved ${ours.length} test posts, ${outs.length} test exports and the test publish record to data/_to_delete/`);
fs.writeFileSync(`${SHOTS}/instagram-results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
server.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
