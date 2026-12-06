// Telegram bot, AI mode, end to end (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8797 QABAS_DATA_DIR=<the test studio's data folder> npm run test:telegram
// A stand-in Telegram server feeds the bot a conversation; the stand-in agy (scripts/tests/stubs/agy-stub.mjs) plays the AI.
// Checks: a message → the agent edits the bot's studio page → the post comes back as a 2160px (2K) photo plus the same image as a full-quality file with the
// agent's answer; a follow-up edits the SAME post in the same conversation; a carousel comes back as an album;
// progress is shown ("working…" edited to "Done"); a stranger is refused; /quick and /ai switch the mode;
// a photo with no text joins the photo library and becomes the post's photo; when generate_image has no quota
// left, the AI puts a library photo in instead of designing without one.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = (process.env.STUDIO_URL || 'http://127.0.0.1:8797').replace(/\/+$/, '');
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test makes and exports posts: run it on a test studio, not on 8765.'); process.exit(2); }
fs.mkdirSync(path.join(DATA, 'test-shots'), { recursive: true });
const results = [];
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch (e) { if (!/ENOENT|JSON/.test(e.message)) throw e; } await sleep(300); } return false; }

const UPLOADS = path.join(DATA, 'uploads'), uploadsBefore = new Set(fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS) : []);
const postsBefore = new Set(fs.existsSync(path.join(DATA, 'posts')) ? fs.readdirSync(path.join(DATA, 'posts')).map((f) => f.replace(/\.json$/, '')) : []);
const disk = (id) => JSON.parse(fs.readFileSync(path.join(DATA, 'posts', `${id}.json`), 'utf8'));
const PREFS_FILE = path.join(DATA, 'telegram.json'), prefsBefore = fs.existsSync(PREFS_FILE) ? fs.readFileSync(PREFS_FILE, 'utf8') : null; // put back at the end
const prefs = () => JSON.parse(fs.readFileSync(path.join(DATA, 'telegram.json'), 'utf8'))['42'] ?? {};

// ── stand-in Telegram server: it hands out the queued messages and records everything the bot sends ──
const sent = [], queue = []; let upd = 0, msgId = 100;
const push = (from, text) => queue.push({ update_id: ++upd, message: { message_id: ++msgId, chat: { id: from }, from: { id: from }, text } });
const pushPhoto = (from, caption) => queue.push({ update_id: ++upd, message: { message_id: ++msgId, chat: { id: from }, from: { id: from }, photo: [{ file_id: 'small-1' }, { file_id: 'big-1' }], ...(caption ? { caption } : {}) } });
// the photo Telegram hands out for getFile → /file/bot<token>/photos/…: a small solid PNG
const PHOTO_PNG = (() => {
  const { deflateSync, crc32 } = zlib;
  const chunk = (type, data) => { const len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data]))); return Buffer.concat([len, Buffer.from(type), data, crc]); };
  const W = 120, H = 150, row = Buffer.concat([Buffer.from([0]), Buffer.alloc(W * 3, Buffer.from([0x8c, 0x5e, 0x2e]))]);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(Array(H).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
})();
const fileGets = [];
const fake = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks);
  const method = req.url.split('/').pop();
  const reply = (result) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ok: true, result })); };
  if (method === 'getUpdates') { if (queue.length) return reply(queue.splice(0)); return setTimeout(() => reply(queue.splice(0)), 500); }
  if (method === 'getMe') return reply({ username: 'stand_in_bot' });
  if (req.url.startsWith('/file/bot')) { fileGets.push(req.url); res.setHeader('Content-Type', 'application/octet-stream'); return res.end(PHOTO_PNG); }
  if (method === 'getFile') { const { file_id } = JSON.parse(body.toString('utf8')); sent.push({ method, body }); return reply({ file_id, file_path: `photos/${file_id}.png` }); }
  sent.push({ method, body });
  reply({ message_id: ++msgId });
});
await new Promise((r) => fake.listen(0, '127.0.0.1', r));
const bot = spawn(process.execPath, [path.join(ROOT, 'scripts/servers/telegram-bot.mjs')], {
  env: { ...process.env, PORT: new URL(STUDIO_URL).port || '80', STUDIO_URL, TELEGRAM_BOT_TOKEN: '123456789:TESTfakeTokenForTheStandInServer000', TELEGRAM_ALLOWED_USER_IDS: '42', TELEGRAM_API_BASE: `http://127.0.0.1:${fake.address().port}`, TELEGRAM_MODE: 'ai', TELEGRAM_AGENT_STUB: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let botLog = ''; bot.stdout.on('data', (d) => (botLog += d)); bot.stderr.on('data', (d) => (botLog += d));
const of = (m) => sent.filter((x) => x.method === m);
const json = (m) => of(m).map((x) => JSON.parse(x.body));
const field = (body, name) => { // a text field of a multipart form
  const m = new RegExp(`name="${name}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`).exec(body.toString('utf8')); return m ? m[1] : '';
};
const pngs = (body) => { const out = []; let i = -1; const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47]); while ((i = body.indexOf(sig, i + 1)) >= 0) out.push({ w: body.readUInt32BE(i + 16), h: body.readUInt32BE(i + 20), at: i }); return out; };

try {
  // 0. start clean, and a stranger is refused
  push(42, '/new'); push(7, 'hello');
  check('A stranger is refused', await waitFor(() => json('sendMessage').some((t) => t.chat_id === 7 && /private/.test(t.text)), 120000), botLog.slice(-300));

  // 1. /quick: the rule-based way (a bayt comes back as a file with style buttons); /ai back — the AI then works on that post
  push(42, '/quick'); push(42, 'السَّيْفُ أَصْدَقُ أَنْبَاءً مِنَ الكُتُبِ\nفِي حَدِّهِ الحَدُّ بَيْنَ الجِدِّ وَاللَّعِبِ');
  const got4 = await waitFor(() => of('sendDocument').length >= 1, 120000);
  push(42, '/ai');
  await waitFor(() => prefs().mode === 'ai', 20000);
  check('/quick gives the rule-based post with style buttons; /ai switches back', got4 && of('sendDocument')[0].body.includes('نمط آخر') && prefs().mode === 'ai', `mode ${prefs().mode}`);
  // 2. a request in words → the agent designs → a photo back with its answer
  push(42, 'give this post a dark background #1a2b3c');
  const got1 = await waitFor(() => of('sendPhoto').length >= 1, 180000);
  const ph1 = of('sendPhoto')[0], img1 = ph1 ? pngs(ph1.body)[0] : null;
  if (img1) fs.writeFileSync(path.join(DATA, 'test-shots', '50-telegram-ai-photo.png'), ph1.body.subarray(img1.at));
  const cap1 = ph1 ? field(ph1.body, 'caption') : '';
  const post1 = prefs().postId, paper1 = post1 ? disk(post1).palette?.paper : null;
  check('AI mode: a request in words → the agent changes the post → a 2K (2160px) photo comes back with the agent\'s answer',
    got1 && img1?.w === 2160 && /#1a2b3c/i.test(cap1) && /first message: true/.test(cap1) && paper1?.toLowerCase() === '#1a2b3c',
    `photo ${img1?.w}x${img1?.h}; caption "${cap1.slice(0, 80)}"; post ${post1} paper ${paper1}${got1 ? '' : ` | sent ${sent.map((x) => x.method).join(',')} | texts ${json('sendMessage').map((t) => t.text.slice(0, 160)).join(' / ')} | bot log: ${botLog.slice(-400)}`}`);
  const edits = json('editMessageText').map((e) => e.text);
  check('Progress: a "working…" note is sent, then edited to "Done"', json('sendMessage').some((t) => t.chat_id === 42 && /working/.test(t.text)) && edits.some((t) => /Done/.test(t)), edits.join(' | ').slice(0, 200));

  // 3. a follow-up edits the SAME post in the same AI conversation
  const conv1 = prefs().conv;
  push(42, 'now make the background #445566');
  const got2 = await waitFor(() => of('sendPhoto').length >= 2, 120000);
  const cap2 = got2 ? field(of('sendPhoto')[1].body, 'caption') : '';
  const post2 = prefs().postId, paper2 = post2 ? disk(post2).palette?.paper : null;
  check('Follow-up: the same post is changed, in the same conversation, and the new image is sent',
    got2 && post2 === post1 && paper2?.toLowerCase() === '#445566' && /first message: false/.test(cap2) && prefs().conv === conv1,
    `post ${post1} → ${post2}; paper ${paper2}; conversation ${conv1} → ${prefs().conv}`);

  // 3b. a photo with no text → it joins the studio photo library and the AI makes it the post's photo
  const photosSent = of('sendPhoto').length;
  pushPhoto(42);
  const gotP = await waitFor(() => of('sendPhoto').length > photosSent, 120000);
  const newUploads = fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).filter((f) => !uploadsBefore.has(f)) : [];
  const lib = (await (await fetch(`${STUDIO_URL}/api/photos?rescan=1`)).json()).photos ?? [];
  const mine = lib.find((x) => newUploads.includes(x.fileName));
  const usedP = await waitFor(() => disk(prefs().postId).elements.some((e) => e.type === 'image' && e.src === mine?.url), 10000);
  const capP = gotP ? field(of('sendPhoto').at(-1).body, 'caption') : '';
  check('A photo with no text: the bot fetches the biggest size, it joins the studio photo library, and the AI puts it in the post (no "send text")',
    gotP && json('getFile').some((g) => g.file_id === 'big-1') && fileGets.length === 1 && newUploads.length === 1 && !!mine && usedP && /your photo/.test(capP)
      && !json('sendMessage').some((t) => /كرسالة نصية/.test(t.text)) && prefs().postId === post1,
    `uploads ${newUploads.join(',')}; library item ${mine?.url}; in post ${prefs().postId}: ${usedP}; caption "${capP.slice(0, 80)}"${gotP ? '' : ` | texts ${json('sendMessage').map((t) => t.text.slice(0, 160)).join(' / ')} | bot log: ${botLog.slice(-400)}`}`);
  const shot = (name) => { const b = of('sendPhoto').at(-1).body, img = pngs(b)[0]; if (img) fs.writeFileSync(path.join(DATA, 'test-shots', name), b.subarray(img.at)); }; // the post the bot sent back
  if (gotP) shot('51-telegram-photo-post.png');

  // 3c. a new picture when Google's free picture quota is used up → the AI uses a library photo instead
  const imagesBefore = new Set(disk(post1).elements.filter((e) => e.type === 'image').map((e) => e.id));
  push(42, 'make a background picture for this post quota-test');
  const gotQ = await waitFor(() => of('sendPhoto').length > photosSent + 1, 120000);
  const capQ = gotQ ? field(of('sendPhoto').at(-1).body, 'caption') : '';
  if (gotQ) shot('52-telegram-no-quota-library-photo.png');
  const libUrls = new Set(lib.map((x) => x.url));
  const added = () => disk(post1).elements.filter((e) => e.type === 'image' && !imagesBefore.has(e.id));
  const usedQ = await waitFor(() => added().length === 1 && libUrls.has(added()[0].src), 10000);
  check('No picture quota left: the AI says so and puts a fitting library photo in the post instead of designing without one',
    gotQ && /quota is used up/.test(capQ) && /library photo/.test(capQ) && usedQ,
    `caption "${capQ.slice(0, 160)}"; new image ${added().map((e) => e.src).join(',') || 'none'}${gotQ ? '' : ` | bot log: ${botLog.slice(-400)}`}`);

  // 4. a carousel comes back as an album
  push(42, 'make it a carousel with these slides\nالصَّبْرُ مِفْتَاحُ الفَرَجِ\nمَنْ جَدَّ وَجَدَ\nالعِلْمُ نُورٌ');
  const got3 = await waitFor(() => of('sendMediaGroup').length >= 1, 180000);
  const album = got3 ? of('sendMediaGroup')[0] : null, media = album ? JSON.parse(field(album.body, 'media') || '[]') : [];
  const slides = album ? pngs(album.body) : [];
  check('A carousel comes back as one album of its slides (2160px each)', got3 && media.length === 3 && slides.length === 3 && slides.every((s) => s.w === 2160),
    `${media.length} items, ${slides.map((s) => `${s.w}x${s.h}`).join(' ')}${got3 ? '' : ` | bot log: ${botLog.slice(-400)}`}`);

  // 5. every result also comes as full-quality 2K files (Telegram compresses photos, not files)
  const origAlbum = await waitFor(() => of('sendMediaGroup').length >= 2, 60000) ? of('sendMediaGroup')[1] : null;
  const origMedia = origAlbum ? JSON.parse(field(origAlbum.body, 'media') || '[]') : [], origFiles = origAlbum ? pngs(origAlbum.body) : [];
  const single = of('sendDocument').map((d) => pngs(d.body)[0]).filter(Boolean).filter((p) => p.w === 2160);
  check('2K originals: each AI post also comes as a 2160px file, a carousel as one album of files',
    single.length >= 2 && origMedia.length === 3 && origMedia.every((m) => m.type === 'document') && origFiles.every((f) => f.w === 2160),
    `single files ${single.length}; album ${origMedia.map((m) => m.type).join(',')} ${origFiles.map((f) => `${f.w}x${f.h}`).join(' ')}`);

} finally {
  push(42, '/new'); await sleep(1500);
  bot.kill(); fake.close();
  // the chat's saved mode and conversation go back as they were (the click test's quick-mode bot uses the same chat)
  fs.writeFileSync(PREFS_FILE, prefsBefore ?? '{}');
  // tidy: the posts this run made go to data/_to_delete/ (moved, never deleted)
  const made = fs.readdirSync(path.join(DATA, 'posts')).map((f) => f.replace(/\.json$/, '')).filter((id) => !postsBefore.has(id));
  for (const id of made) await fetch(`${STUDIO_URL}/api/posts/${id}`, { method: 'DELETE' }).catch((e) => console.error(`Could not move test post ${id}:`, e.message));
  console.log(`   moved ${made.length} test posts to data/_to_delete/`);
  const madeUploads = fs.existsSync(UPLOADS) ? fs.readdirSync(UPLOADS).filter((f) => !uploadsBefore.has(f)) : []; // the test photo: moved, never deleted
  if (madeUploads.length) { const to = path.join(DATA, '_to_delete', 'uploads-test'); fs.mkdirSync(to, { recursive: true }); for (const f of madeUploads) fs.renameSync(path.join(UPLOADS, f), path.join(to, f)); }
  const reviewFile = path.join(DATA, 'content', 'review.json'); // the /quick step's content entry
  const tgIds = fs.existsSync(reviewFile) ? Object.keys(JSON.parse(fs.readFileSync(reviewFile, 'utf8'))).filter((k) => k.startsWith('TG-') && Number(k.slice(3)) > Date.now() - 20 * 60000) : [];
  if (tgIds.length) await fetch(`${STUDIO_URL}/api/content`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: tgIds }) }).catch((e) => console.error('Could not tidy the content entries:', e.message));
}
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
