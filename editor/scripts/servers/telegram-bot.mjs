#!/usr/bin/env node
// Qabas Studio on Telegram: send a bayt, get the finished post image back.
//   npm run telegram        (with the studio running: npm run studio)
//
// Setup (once, done by Omar — the token is never shown to or handled by anyone else):
//   1. In Telegram, talk to @BotFather → /newbot → copy the token it gives you.
//   2. Create the file  qabas-studio/editor/.env.local  with the line
//        TELEGRAM_BOT_TOKEN=<the token>
//   3. npm run telegram, then send any message to your bot: it answers with your Telegram id.
//   4. Add that id to .env.local:   TELEGRAM_ALLOWED_USER_IDS=<your id>   and restart.
// Only the ids in TELEGRAM_ALLOWED_USER_IDS can use the bot. .env.local is ignored by git.
//
// Two ways to work (per chat, switch with /ai and /quick; TELEGRAM_MODE=quick in .env.local makes quick the default):
//   ai    — every message goes to the laptop AI agent (agy, the studio's ✦ chat). It designs in the bot's
//           hidden studio page; the bot exports the post and sends it back (a carousel as an album).
//           Follow-ups ("make the title bigger") edit the same post. /new starts a new conversation.
//   quick — no AI: the text is read by rule (bayt / quote / word) and comes back with style buttons.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFromText, parseMessage, studioConnected, STYLES, STYLE_ALIASES, STUDIO, botPage, KINDS, KIND_STYLE, contentFor, render, nextStyle, agent } from './telegram-core.mjs';
import { askAgent, exportOpen, openPostId, EXPORTS } from './telegram-agent.mjs';
import { publishTarget, openForPublish } from './telegram-publish.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PREFS = path.join(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'), 'telegram.json');

function loadEnv() {
  const file = path.join(ROOT, '.env.local');
  const env = {};
  if (fs.existsSync(file)) for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return { ...env, ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('TELEGRAM_'))) };
}

const env = loadEnv();
// take the token-shaped part of the line, so <brackets>, quotes, spaces or extra words around it don't matter
const RAW_TOKEN = String(env.TELEGRAM_BOT_TOKEN || '').trim();
const TOKEN = (RAW_TOKEN.match(/\d{6,}:[A-Za-z0-9_-]{30,}/) || [RAW_TOKEN.replace(/^bot/i, '')])[0];
if (!TOKEN) {
  console.error('No TELEGRAM_BOT_TOKEN. Create qabas-studio/editor/.env.local with the line TELEGRAM_BOT_TOKEN=<token from @BotFather> (see the top of this file).');
  process.exit(1);
}
// A token looks like 123456789:AAH… (digits, a colon, ~35 letters/digits/-/_). Say what is wrong without printing it.
if (!/^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(TOKEN)) {
  const why = /\s/.test(TOKEN) ? 'it contains a space or line break'
    : !TOKEN.includes(':') ? 'it has no ":" (maybe only part of it was copied)'
    : !/^\d+:/.test(TOKEN) ? 'it should start with digits then ":"'
    : /[<>]/.test(TOKEN) ? 'it still contains the <placeholder>'
    : `it is ${TOKEN.length} characters, a token is about 46`;
  console.error(`TELEGRAM_BOT_TOKEN in .env.local does not look like a bot token: ${why}.\nCopy it again from @BotFather (/mybots → your bot → API Token) and paste it right after TELEGRAM_BOT_TOKEN= with nothing else on the line.`);
  process.exit(1);
}
const ALLOWED = new Set(String(env.TELEGRAM_ALLOWED_USER_IDS || '').split(',').map((s) => s.trim()).filter(Boolean));
const BASE = env.TELEGRAM_API_BASE || 'https://api.telegram.org'; // overridden only by the click test's stand-in server
const DEFAULT_MODE = String(env.TELEGRAM_MODE || '').trim() === 'quick' ? 'quick' : 'ai';
const STUB = env.TELEGRAM_AGENT_STUB === '1'; // the click test's stand-in for agy (scripts/tests/stubs/agy-stub.mjs), never set by Omar
const API = (method) => `${BASE}/bot${TOKEN}/${method}`; // never logged

// a network error can carry the request URL (and so the token) in its message or cause: errors leave tg() without it
const hideToken = (text) => String(text ?? '').split(TOKEN).join('<token>');
async function tg(method, body) {
  const isForm = body instanceof FormData;
  let j;
  try {
    const r = await fetch(API(method), { method: 'POST', body: isForm ? body : JSON.stringify(body ?? {}), headers: isForm ? undefined : { 'Content-Type': 'application/json' } });
    j = await r.json();
  } catch (e) {
    throw new Error(`Telegram ${method}: ${hideToken(e.message)}${e.cause?.message ? ` (${hideToken(e.cause.message)})` : ''}`);
  }
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
  return j.result;
}
const say = (chat_id, text) => tg('sendMessage', { chat_id, text, disable_web_page_preview: true });

async function sendFile(chat_id, file, caption, reply_markup) {
  const form = new FormData();
  form.append('chat_id', String(chat_id));
  form.append('caption', caption);
  if (reply_markup) form.append('reply_markup', JSON.stringify(reply_markup));
  form.append('document', new Blob([fs.readFileSync(file)], { type: 'image/png' }), path.basename(file)); // as a file: full quality, no Telegram compression
  return tg('sendDocument', form);
}

// a photo (Telegram shows it inline); several files = an album of up to 10 per message
async function sendImages(chat_id, files, caption) {
  const cap = String(caption || '').slice(0, 1000); // Telegram's caption limit is 1024
  for (let i = 0; i < files.length; i += 10) {
    const group = files.slice(i, i + 10), form = new FormData();
    form.append('chat_id', String(chat_id));
    if (group.length === 1) {
      if (i === 0 && cap) form.append('caption', cap);
      form.append('photo', new Blob([fs.readFileSync(group[0])], { type: 'image/png' }), path.basename(group[0]));
      await tg('sendPhoto', form);
      continue;
    }
    form.append('media', JSON.stringify(group.map((_, k) => ({ type: 'photo', media: `attach://p${k}`, ...(i === 0 && k === 0 && cap ? { caption: cap } : {}) }))));
    group.forEach((f, k) => form.append(`p${k}`, new Blob([fs.readFileSync(f)], { type: 'image/png' }), `${String(i + k + 1).padStart(2, '0')}.png`));
    await tg('sendMediaGroup', form);
  }
}

// the same images as files: Telegram compresses photos, files arrive at full 2K quality (up to 10 per message)
async function sendOriginals(chat_id, files) {
  for (let i = 0; i < files.length; i += 10) {
    const group = files.slice(i, i + 10), form = new FormData();
    form.append('chat_id', String(chat_id));
    if (group.length === 1) {
      form.append('caption', '2K · full quality');
      form.append('document', new Blob([fs.readFileSync(group[0])], { type: 'image/png' }), path.basename(group[0]));
      await tg('sendDocument', form);
      continue;
    }
    form.append('media', JSON.stringify(group.map((_, k) => ({ type: 'document', media: `attach://d${k}`, ...(k === group.length - 1 ? { caption: '2K · full quality' } : {}) }))));
    group.forEach((f, k) => form.append(`d${k}`, new Blob([fs.readFileSync(f)], { type: 'image/png' }), `${String(i + k + 1).padStart(2, '0')}.png`));
    await tg('sendMediaGroup', form);
  }
}

const prefs = (() => {
  try { return JSON.parse(fs.readFileSync(PREFS, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') console.error(`Could not read ${PREFS}; starting with no saved styles.`, e.message); return {}; }
})();
const savePrefs = () => { // temp file then rename: stopping the bot mid-write never leaves a broken telegram.json
  fs.mkdirSync(path.dirname(PREFS), { recursive: true });
  const tmp = `${PREFS}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(prefs, null, 2));
  fs.renameSync(tmp, PREFS);
};

const HELP_AI = `اكتب ما تريد كما تكلّم المصمّم، مثل:
«اصنع منشورًا بهذا البيت، بمظهر داكن» ثم البيت في السطر التالي.
ثم اطلب التعديل في الرسالة التالية: «كبّر العنوان»، «نمط آخر»… فيُعدَّل المنشور نفسه وتصلك صورته.
طلب «كاروسيل» يصلك ألبومًا.
أرسل صورة (مع نص أو بدونه) فتُحفظ في مكتبة الصور ويضعها المصمّم في المنشور.

/new — محادثة جديدة ومنشور جديد
/quick — الطريقة السريعة بلا ذكاء اصطناعي (أرسل البيت فقط)
/ai — العودة إلى المصمّم الذكي
/publish — نشر المنشور المفتوح على إنستغرام (بعد تأكيدك)`;

const HELP = `الطريقة السريعة (/ai للعودة إلى المصمّم الذكي)
أرسل بيتًا وسأرسل لك التصميم جاهزًا.

• سطران = صدر وعجز (أو سطر واحد بينهما « * »)
• سطر يبدأ بـ «—» = اسم الشاعر
• سطر يبدأ بـ «المصدر:» = المصدر
• تحت كل صورة أزرار: نمط آخر، الأنماط، تظليل كلمة، النوع (أو ضع الكلمة بين ==…==)
• نص نثري (حكمة) يعمل أيضًا

النمط: اكتبه في السطر الأول (مثل: ليلي) أو اختر نمطًا دائمًا بـ /style
/styles — قائمة الأنماط
/style ليلي — النمط الافتراضي
/publish — نشر آخر تصميم على إنستغرام (بعد تأكيدك)`;

// The studio's hands live in an open editor page. The bot always opens its OWN hidden page (Chrome via
// Playwright): a tab you left in the background, or a sleeping laptop tab, can be frozen by the browser and
// would never answer. Commands go to the newest page, which is this one.
let hiddenBrowser = null;
async function openHiddenStudio() {
  try { await fetch(STUDIO); } catch { return false; } // studio server not running
  if (hiddenBrowser) await hiddenBrowser.close().catch((e) => console.error('Closing the old hidden page:', e.message));
  const { chromium } = await import('playwright');
  const exe = process.env.CHROME_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
  hiddenBrowser = await chromium.launch(exe ? { executablePath: exe } : {});
  const context = await hiddenBrowser.newContext({ viewport: { width: 1440, height: 900 } });
  if (STUB) await context.addInitScript(() => { window.__qabasAgyStub = true; }); // the click test: generate_image uses the stand-in agy too
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error('Studio page error:', e.message));
  botPage.id = `bot-${Math.random().toString(36).slice(2, 10)}`;
  await page.goto(`${STUDIO}/?agentTab=bot&page=${botPage.id}`); // a bot page with its own id: the bot talks only to it, and it never takes commands meant for your tab
  // wait until the page has loaded the posts and registered with the studio under its id
  for (let i = 0; i < 180; i++) { if (await studioConnected()) { console.log('Opened the bot\'s own hidden studio page.'); return true; } await new Promise((r) => setTimeout(r, 500)); }
  console.error('The hidden studio page did not connect within 90 s.');
  return false;
}
async function ensureStudioTab() {
  if (hiddenBrowser?.isConnected() && (await studioConnected())) return true;
  return openHiddenStudio();
}

const aliasOf = (id) => Object.entries(STYLE_ALIASES).find(([, v]) => v === id)?.[0];

// ── one conversation per chat: the last post, so the buttons under it can change it ──
const sessions = new Map(); // chat → { m, kind, post, pending?: text }
const kb = (rows) => ({ inline_keyboard: rows });
const POST_BUTTONS = kb([
  [{ text: '🎨 نمط آخر', callback_data: 'next' }, { text: '📋 الأنماط', callback_data: 'styles' }],
  [{ text: '🖍 تظليل كلمة', callback_data: 'hl' }, { text: '🔄 النوع', callback_data: 'type' }],
]);
const KIND_BUTTONS = kb([Object.entries(KINDS).map(([k, label]) => ({ text: label, callback_data: `ty:${k}` }))]);
const styleName = (id) => aliasOf(id) ?? id;
// the words of the text in order (to tap several; neighbours become one highlighted phrase)
const wordsOf = (m) => (m.verse ? m.verse.join(' ') : m.prose).split(/[\s\u060C,.\u061B:!\u061F?\u00AB\u00BB()\uFD3E\uFD3F"']+/).filter((w) => w.replace(/[\u064B-\u065F\u0670]/g, '').length > 1).slice(0, 40);
const phrasesOf = (words, sel) => [...sel].sort((a, b) => a - b).reduce((ph, i, k, all) => { if (k && i === all[k - 1] + 1) ph[ph.length - 1] += ' ' + words[i]; else ph.push(words[i]); return ph; }, []);
const wordKeyboard = (words, sel) => kb([
  ...words.reduce((rows, w, i) => { if (i % 4 === 0) rows.push([]); rows.at(-1).push({ text: sel.has(i) ? `✓ ${w}` : w, callback_data: `hw:${i}` }); return rows; }, []),
  [{ text: '✅ تم', callback_data: 'hd' }, { text: 'مسح التظليل', callback_data: 'hx' }],
]);

async function deliver(chat, r, sess) {
  if (r.postId) sess.studioId = r.postId; // the studio's own id for this design: what /publish sends
  if (!r.ok) return say(chat, `لم أصدّر الصورة — ${r.postId ? 'المنشور محفوظ في الاستوديو لتعدّله' : 'لم يُصنع منشور'}:\n• ${r.issues.join('\n• ')}`);
  return sendFile(chat, r.file, `${styleName(r.style)} · ${KINDS[sess.kind] ?? ''}${sess.m.poet ? ' · ' + sess.m.poet : ''}`, POST_BUTTONS);
}

async function make(chat, text, kind) {
  if (!(await ensureStudioTab())) return say(chat, 'الاستوديو لا يعمل على الحاسوب. شغّل npm run studio ثم أعد الإرسال.');
  await tg('sendChatAction', { chat_id: chat, action: 'upload_document' }).catch((e) => console.warn('typing indicator failed:', e.message));
  let r;
  try { r = await makeFromText(text, { defaultStyle: prefs[chat]?.style, kind }); }
  catch (e) {
    if (!/did not answer|not open in a browser|is closed/.test(e.message)) throw e;
    console.error('The studio page did not answer; reopening it and trying again.');
    if (!(await openHiddenStudio())) return say(chat, 'الاستوديو لا يعمل على الحاسوب. شغّل npm run studio ثم أعد الإرسال.');
    r = await makeFromText(text, { defaultStyle: prefs[chat]?.style, kind });
  }
  if (r.unsure) { sessions.set(chat, { pending: text }); return tg('sendMessage', { chat_id: chat, text: 'ما نوع هذا النص؟', reply_markup: KIND_BUTTONS }); }
  if (r.post) sessions.set(chat, { m: r.m, kind: r.kind, post: r.post });
  return deliver(chat, r, sessions.get(chat) ?? { m: parseMessage(text) });
}

const modeOf = (chat) => prefs[chat]?.mode ?? DEFAULT_MODE;

// a photo Omar sends: the biggest size Telegram has (or an image sent as a file, which keeps full quality)
const photoOf = (msg) => msg.photo?.length ? msg.photo.at(-1).file_id
  : /^image\/(png|jpe?g|webp)$/.test(msg.document?.mime_type ?? '') ? msg.document.file_id : null;

/** Download the photo from Telegram and add it to the studio's photo library (data/uploads). Returns the library item. */
async function savePhoto(fileId) {
  const f = await tg('getFile', { file_id: fileId });
  let buf;
  try {
    const r = await fetch(`${BASE}/file/bot${TOKEN}/${f.file_path}`); // never logged: the URL carries the token
    if (!r.ok) throw new Error(`status ${r.status}`);
    buf = Buffer.from(await r.arrayBuffer());
  } catch (e) { throw new Error(`Downloading the photo from Telegram: ${hideToken(e.message)}`); }
  const form = new FormData();
  form.append('name', `telegram-${path.basename(f.file_path ?? 'photo').replace(/\.\w+$/, '')}`);
  form.append('file', new Blob([buf]), path.basename(f.file_path ?? 'photo.jpg'));
  const r = await fetch(`${STUDIO}/api/photos`, { method: 'POST', body: form });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(`The studio did not keep the photo: ${j.error || r.status}`);
  return j.photo;
}

// what the AI is told about the photo, before Omar's caption (if any)
const photoNote = (photo, caption) => `[Omar sent a photo from Telegram. It is now in the photo library: id ${photo.id}, url ${photo.url}. Use it as the post's photo: studio_do use_photo { id: "${photo.id}", target? } (target = the post's image element if it has one, else the background). Keep the text readable on it.]\n${caption || 'Put this photo in the open post.'}`;

// one message to the laptop AI agent; it works in the bot's hidden studio page, then the open post goes back as a photo
async function aiTurn(chat, text) {
  if (!(await ensureStudioTab())) return say(chat, 'The studio is not running on the laptop. Start it with npm run studio, then send again.');
  const p = (prefs[chat] ??= {});
  // back to the post this chat works on (the hidden page may have been reopened since, with another post open)
  if (p.postId) {
    try { if ((await openPostId()) !== p.postId) await agent('select_post', { id: p.postId }); }
    catch (e) { console.error(`Could not reopen post ${p.postId} (the agent will start from the open post):`, e.message); }
  }
  const note = await say(chat, '⏳ working…');
  const steps = []; let shown = 0;
  const edit = (t) => tg('editMessageText', { chat_id: chat, message_id: note.message_id, text: t });
  const onTool = (name) => {
    steps.push(name);
    if (Date.now() - shown < 2500) return; // Telegram limits edits; one every few seconds is enough
    shown = Date.now();
    edit(`⏳ working… step ${steps.length}${/^call_mcp_tool$/.test(name) ? '' : `: ${name}`}`).catch((e) => console.warn('progress note:', e.message));
  };
  const typing = setInterval(() => tg('sendChatAction', { chat_id: chat, action: 'upload_photo' }).catch((e) => console.warn('typing indicator failed:', e.message)), 5000);
  let r;
  try { r = await askAgent(text, { conversationId: p.conv, onTool, stub: STUB }); }
  finally { clearInterval(typing); }
  if (r.conversationId && r.conversationId !== p.conv) { p.conv = r.conversationId; savePrefs(); }
  const finish = (t) => edit(t).catch((e) => { console.warn('final note edit failed, sending it instead:', e.message); return say(chat, t); });
  if (r.error) return finish(`❌ The AI could not finish: ${r.error}`);
  if (!r.changed) return finish(r.response || 'Nothing changed.');
  await finish(`✅ ${steps.length} steps. Exporting…`);
  const ex = await exportOpen();
  if (ex.postId) { p.postId = ex.postId; savePrefs(); }
  if (!ex.ok) return say(chat, `${r.response ? r.response + '\n\n' : ''}The post is in the studio, but the quality check stopped the export:\n• ${ex.issues.join('\n• ')}\nAsk me to fix it.`);
  // the preview may be refused (Telegram's 10 MB photo limit); the 2K files still go out
  try { await sendImages(chat, ex.files, r.response); }
  catch (e) { console.warn('preview photo failed, sending the files only:', e.message); if (r.response) await say(chat, r.response); }
  await finish(`✅ Done in ${steps.length} steps.`);
  return sendOriginals(chat, ex.files);
}

// ── /publish: the open post (or its carousel) to Instagram, only after Omar taps "Yes, publish" ──
const publishing = new Map(); // chat → { stage: 'caption' | 'confirm', caption }
const PUBLISH_BUTTONS = kb([[{ text: '✅ نعم، انشر', callback_data: 'ig:yes' }, { text: 'إلغاء', callback_data: 'ig:no' }]]);

async function instagramStatus() {
  try { return await (await fetch(`${STUDIO}/api/instagram`)).json(); }
  catch (e) { console.error('Instagram status check failed:', e.message); return { configured: false, error: 'The studio is not running on the laptop.' }; }
}

async function askPublish(chat, caption) {
  const st = await instagramStatus();
  if (!st.configured) { publishing.delete(chat); return say(chat, st.error || 'Instagram is not connected yet. Follow docs/instagram-setup.md on the laptop to add your own token, then restart the studio.'); }
  if (st.error) { publishing.delete(chat); return say(chat, `Instagram: ${st.error}`); }
  const postId = publishTarget(modeOf(chat), sessions.get(chat), prefs[chat]);
  if (!postId) { publishing.delete(chat); return say(chat, 'لا يوجد تصميم لنشره بعد. أرسل النص أولًا ثم /publish.'); }
  publishing.set(chat, { stage: 'confirm', caption, postId }); // fixed now: a design made before "Yes" does not change what is published
  return tg('sendMessage', { chat_id: chat, text: `سيُنشر آخر تصميم علنًا على @${st.username} الآن (لا يُحذف إلا من تطبيق إنستغرام).\n\nالنص المرافق:\n${caption || '— بلا نص —'}`, reply_markup: PUBLISH_BUTTONS });
}

async function doPublish(chat) {
  const job = publishing.get(chat);
  publishing.delete(chat);
  if (job?.stage !== 'confirm') return say(chat, 'أرسل /publish من جديد.');
  if (!(await ensureStudioTab())) return say(chat, 'الاستوديو لا يعمل على الحاسوب.');
  const select = (id) => agent('select_post', { id });
  const opened = await openForPublish(job.postId, { openPostId, select });
  if (!opened.ok) return say(chat, 'لم أجد هذا التصميم في الاستوديو، فلم يُنشر شيء. اصنعه من جديد ثم /publish.');
  const note = await say(chat, '⏳ يصدّر وينشر على إنستغرام… (نحو دقيقة)');
  const ex = await exportOpen();
  if (ex.postId !== job.postId) { console.error(`Publish stopped: post ${ex.postId} was open, not ${job.postId}`); return say(chat, 'تغيّر المنشور المفتوح أثناء التصدير، فلم يُنشر شيء. أرسل /publish من جديد.'); }
  if (!ex.ok) return say(chat, `لم يُنشر شيء: فحص الجودة أوقف التصدير:\n• ${ex.issues.join('\n• ')}`);
  const files = ex.files.map((f) => path.relative(EXPORTS, f).split(path.sep).join('/'));
  const r = await fetch(`${STUDIO}/api/instagram`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ files, caption: job.caption, confirm: true }) });
  const out = await r.json().catch((e) => { console.error('Instagram reply was not JSON:', e.message); return { ok: false, error: `HTTP ${r.status}` }; });
  await tg('deleteMessage', { chat_id: chat, message_id: note.message_id }).catch((e) => console.warn('removing the progress note:', e.message));
  if (!out.ok) return say(chat, `❌ لم يُنشر: ${out.error}`);
  console.log(`Published to Instagram from Telegram: ${out.permalink ?? out.mediaId}`);
  return say(chat, `✅ نُشر على إنستغرام${files.length > 1 ? ` (${files.length} شرائح)` : ''}:\n${out.permalink ?? out.mediaId}`);
}

async function onButton(q) {
  const chat = q.message?.chat?.id, user = String(q.from?.id ?? '');
  await tg('answerCallbackQuery', { callback_query_id: q.id }).catch((e) => console.warn('answerCallbackQuery failed:', e.message));
  if (!ALLOWED.has(user) || chat == null) return;
  const sess = sessions.get(chat), data = String(q.data || '');
  if (data === 'ig:yes') return doPublish(chat);
  if (data === 'ig:no') { publishing.delete(chat); return say(chat, 'أُلغي النشر.'); }
  if (data.startsWith('ty:') && sess?.pending) { sessions.delete(chat); return make(chat, sess.pending, data.slice(3)); }
  if (!sess?.post) return say(chat, 'أرسل النص من جديد (بدأ البوت من جديد).');
  if (!(await ensureStudioTab())) return say(chat, 'الاستوديو لا يعمل على الحاسوب.');
  const redo = async (post) => { sess.post = post; await tg('sendChatAction', { chat_id: chat, action: 'upload_document' }).catch((e) => console.warn('typing indicator failed:', e.message)); const r = await render(post, { again: true }); if (r.style) sess.post.style_hint = r.style; return deliver(chat, r, sess); };
  if (data === 'next') { await tg('sendChatAction', { chat_id: chat, action: 'upload_document' }).catch((e) => console.warn('typing indicator failed:', e.message)); return deliver(chat, await nextStyle(sess.post), sess); }
  if (data === 'styles') return tg('sendMessage', { chat_id: chat, text: 'اختر النمط:', reply_markup: kb(STYLES.reduce((rows, id, i) => { if (i % 2 === 0) rows.push([]); rows.at(-1).push({ text: styleName(id), callback_data: `st:${id}` }); return rows; }, [])) });
  if (data.startsWith('st:')) return redo({ ...sess.post, style_hint: data.slice(3) });
  if (data === 'hl') { sess.sel = new Set(); return tg('sendMessage', { chat_id: chat, text: 'اختر الكلمات التي تريد تظليلها (اضغط لتحديد أو إلغاء) ثم «تم»:', reply_markup: wordKeyboard(wordsOf(sess.m), sess.sel) }); }
  if (data.startsWith('hw:')) { // toggle a word; the keyboard shows ✓ on the chosen ones
    const i = Number(data.slice(3)); sess.sel ??= new Set(); if (sess.sel.has(i)) sess.sel.delete(i); else sess.sel.add(i);
    if (q.message?.message_id) await tg('editMessageReplyMarkup', { chat_id: chat, message_id: q.message.message_id, reply_markup: wordKeyboard(wordsOf(sess.m), sess.sel) }).catch((e) => console.error('Updating the word buttons:', e.message));
    return;
  }
  if (data === 'hd') { const ph = phrasesOf(wordsOf(sess.m), sess.sel ?? new Set()); return redo({ ...sess.post, highlight: ph.length ? ph : undefined }); }
  if (data === 'hx') { sess.sel = new Set(); return redo({ ...sess.post, highlight: undefined }); }
  if (data === 'type') return tg('sendMessage', { chat_id: chat, text: 'ما نوع هذا النص؟', reply_markup: KIND_BUTTONS });
  if (data.startsWith('ty:')) { const kind = data.slice(3); sess.kind = kind; return redo(contentFor(sess.m, kind, { id: sess.post.id, style: KIND_STYLE[kind], highlight: sess.post.highlight })); }
}

async function handle(msg) {
  const chat = msg.chat.id, user = String(msg.from?.id ?? '');
  const text = (msg.text || msg.caption || '').trim();
  if (!ALLOWED.size) return say(chat, `Your Telegram id is ${user}.\nAdd it to .env.local as TELEGRAM_ALLOWED_USER_IDS=${user} and restart the bot.`);
  if (!ALLOWED.has(user)) { console.log(`Ignored a message from Telegram id ${user} (not allowed).`); return say(chat, 'This is a private bot.'); }
  const pub = /^\/publish\b\s*([\s\S]*)$/.exec(text);
  if (pub) return pub[1].trim() ? askPublish(chat, pub[1].trim()) : (publishing.set(chat, { stage: 'caption' }), say(chat, 'أرسل النص المرافق للمنشور (أو /nocaption بلا نص، أو /cancel).'));
  if (publishing.get(chat)?.stage === 'caption' && text && !photoOf(msg)) {
    if (/^\/cancel\b/.test(text)) { publishing.delete(chat); return say(chat, 'أُلغي النشر.'); }
    return askPublish(chat, /^\/nocaption\b/.test(text) ? '' : text);
  }
  const photoId = photoOf(msg);
  if (photoId) {
    if (!(await ensureStudioTab())) return say(chat, 'The studio is not running on the laptop. Start it with npm run studio, then send the photo again.');
    const photo = await savePhoto(photoId);
    console.log(`Saved a Telegram photo in the library: ${photo.fileName}`);
    if (modeOf(chat) === 'ai') return aiTurn(chat, photoNote(photo, text));
    await say(chat, `📷 Saved in the studio photo library (${photo.fileName}). The quick way does not use photos: send /ai, then the photo, to design with it.`);
    return text ? make(chat, text) : undefined;
  }
  if (!text) return say(chat, 'أرسل النص كرسالة نصية، أو صورة.');
  if (/^\/(start|help)/.test(text)) return say(chat, modeOf(chat) === 'ai' ? HELP_AI : HELP);
  if (/^\/(ai|quick)\b/.test(text)) {
    const mode = text.startsWith('/ai') ? 'ai' : 'quick';
    prefs[chat] = { ...(prefs[chat] || {}), mode }; savePrefs();
    return say(chat, mode === 'ai' ? HELP_AI : HELP);
  }
  if (/^\/new\b/.test(text)) {
    const { conv, postId, ...rest } = prefs[chat] || {};
    prefs[chat] = rest; savePrefs();
    return say(chat, conv || postId ? 'New conversation. Your next message starts a new post.' : 'Ready. Send what you want.');
  }
  if (/^\/styles/.test(text)) return say(chat, STYLES.map((s) => `• ${aliasOf(s) ?? ''} — ${s}`).join('\n'));
  const st = /^\/style\s+(.+)$/.exec(text);
  if (st) {
    const want = st[1].trim(), id = STYLES.includes(want) ? want : STYLE_ALIASES[want];
    if (!id) return say(chat, `لا أعرف هذا النمط. /styles للقائمة.`);
    prefs[chat] = { ...(prefs[chat] || {}), style: id }; savePrefs();
    return say(chat, `النمط الافتراضي الآن: ${aliasOf(id) ?? id} (${id})`);
  }
  if (modeOf(chat) === 'ai' && !/^\/style/.test(text)) return aiTurn(chat, text);
  return make(chat, text);
}

// stop cleanly on Ctrl+C / kill: close the hidden studio page, then exit
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => {
  console.log('Stopping the bot…');
  await hiddenBrowser?.close().catch((e) => console.error('Closing the hidden page:', e.message));
  process.exit(0);
});

// one job at a time: there is one studio page
let queue = Promise.resolve();
let offset = 0;
try {
  const me = await tg('getMe');
  console.log(`Connected to Telegram as @${me.username}.`);
} catch (e) {
  console.error(/Not Found|Unauthorized/.test(e.message)
    ? 'Telegram does not recognise this token (it may be mistyped or revoked). Copy it again from @BotFather (/mybots → your bot → API Token) into .env.local.'
    : `Cannot reach Telegram: ${e.message}`);
  process.exit(1);
}
console.log(`Qabas Studio Telegram bot is running (studio: ${STUDIO}, default mode: ${DEFAULT_MODE}). ${ALLOWED.size ? `Allowed ids: ${[...ALLOWED].join(', ')}` : 'No allowed ids yet: message the bot to get yours.'}`);
if (!(await ensureStudioTab())) console.log('Note: the studio server is not running yet. Start it with npm run studio.');
for (;;) {
  try {
    const updates = await tg('getUpdates', { offset, timeout: 50, allowed_updates: ['message', 'callback_query'] });
    for (const u of updates) {
      offset = u.update_id + 1;
      if (u.callback_query) { const q = u.callback_query; queue = queue.then(() => onButton(q)).catch((e) => { console.error(e); return say(q.message?.chat?.id, `خطأ: ${e.message}`).catch((e2) => console.error(e2)); }); continue; }
      if (!u.message) continue;
      queue = queue.then(() => handle(u.message)).catch((e) => { console.error(e); return say(u.message.chat.id, `خطأ: ${e.message}`).catch((e2) => console.error(e2)); });
    }
  } catch (e) {
    console.error('Polling error (retrying in 5 s):', e.message);
    await new Promise((r) => setTimeout(r, 5000));
  }
}
