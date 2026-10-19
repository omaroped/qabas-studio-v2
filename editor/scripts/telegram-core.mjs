// Turn a Telegram message into a finished post image, using the running studio (same path as the Content panel).
// Used by scripts/telegram-bot.mjs and by the click test (no Telegram needed to test it).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8765;
// STUDIO_URL: the studio the tests run (npm run test:click on another port); without it the bot drove the studio on 8765
export const STUDIO = (process.env.STUDIO_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');

export const STYLES = ['night-archive', 'hairline-classic', 'highlighter-quote', 'coral-glossary', 'explainer-bayt', 'calligraphic-watermark', 'reflection-question', 'panel-card', 'carousel-cover', 'cinematic-midnight', 'luxury-parchment', 'maroon-blush'];
// short Arabic names you can type instead of the id
export const STYLE_ALIASES = {
  'ليلي': 'night-archive', 'الأرشيف': 'night-archive', 'كلاسيكي': 'hairline-classic', 'مظلل': 'highlighter-quote', 'معجم': 'coral-glossary',
  'شرح': 'explainer-bayt', 'خطي': 'calligraphic-watermark', 'سؤال': 'reflection-question', 'لوح': 'panel-card', 'غلاف': 'carousel-cover',
  'سينمائي': 'cinematic-midnight', 'رق': 'luxury-parchment', 'عنابي': 'maroon-blush',
};

// the bot's own hidden studio page (set by the bot when it opens it); without it: the newest bot page
export const botPage = { id: process.env.QABAS_BOT_PAGE || '' };

export async function agent(action, args = {}) {
  const r = await fetch(`${STUDIO}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, target: 'bot', page: botPage.id || undefined }) }); // runs in the bot's own hidden studio page
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || `Studio action ${action} failed.`);
  return j.result;
}

/**
 * Read a message:
 *   optional first line: a style (#night-archive, night-archive or an Arabic alias like «ليلي»)
 *   the text: 2 lines = a bayt (sadr / ajuz), 4 lines = two abyat, one line "sadr * ajuz" = a bayt, anything else = prose
 *   a line starting with — or - = the poet;  a line starting with «المصدر:» = the source
 *   mark the word to highlight with ==word== (or *word*)
 */
export function parseMessage(text) {
  let lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  let style = null, poet = '', source = '', highlight = '';
  const first = lines[0]?.replace(/^[#/]/, '').trim();
  if (first && (STYLES.includes(first) || STYLE_ALIASES[first])) { style = STYLES.includes(first) ? first : STYLE_ALIASES[first]; lines = lines.slice(1); }
  const body = [];
  for (const l of lines) {
    if (/^[—–\-ـ]+\s*/.test(l)) poet = l.replace(/^[—–\-ـ]+\s*/, '').trim();
    else if (/^المصدر\s*[:：]/.test(l)) source = l.replace(/^المصدر\s*[:：]\s*/, '').trim();
    else body.push(l);
  }
  // highlight: ==word== or *word* (no space right inside the stars; " * " alone separates sadr and ajuz)
  const mark = body.join('\n').match(/==([^=]+)==|\*([^\s*][^*\n]*?)\*/);
  if (mark) highlight = (mark[1] || mark[2]).trim();
  const clean = body.map((l) => l.replace(/==([^=]+)==/g, '$1').replace(/\*([^\s*][^*\n]*?)\*/g, '$1').trim());
  let verse = null;
  let split = false;
  if (clean.length === 1 && /\s\*{1,3}\s|\s{3,}|\s…\s/.test(clean[0])) { verse = clean[0].split(/\s\*{1,3}\s|\s{3,}|\s…\s/).map((s) => s.trim()).filter(Boolean); split = true; }
  else if (clean.length === 2 || clean.length === 4) verse = clean;
  return { style, poet, source, highlight, verse, split, prose: verse ? '' : clean.join('\n') };
}

// ── What kind of text is it? (no AI needed: shape of the text) ──
const TASHKEEL = /[ً-ٰٟـ]/g;
const plainLen = (l) => l.replace(TASHKEEL, '').replace(/\s+/g, '').length;
export const KINDS = { bayt: 'شعر', hikma: 'حكمة / اقتباس', ayah: 'آية', word: 'كلمة / عنوان' };
export const KIND_STYLE = { bayt: 'night-archive', hikma: 'highlighter-quote', ayah: 'calligraphic-watermark', word: 'maroon-blush' };

/** bayt | hikma | ayah | word — or 'unsure' (two lines that do not look like a sadr and an ajuz). */
export function detectKind(m) {
  if (m.verse) {
    if (m.verse.length === 2 && !m.split) {
      const [a, b] = m.verse.map(plainLen);
      if (Math.max(a, b) / Math.max(1, Math.min(a, b)) > 1.6 || m.verse.some((l) => /[.!؟?،]$/.test(l.trim()))) return 'unsure';
    }
    return 'bayt';
  }
  if (/[﴿﴾]/.test(m.prose)) return 'ayah';
  if (m.prose.split(/\s+/).filter(Boolean).length <= 3) return 'word';
  return 'hikma';
}

/** The content post for a message of a given kind (id kept when re-made). */
export function contentFor(m, kind, { id, style, highlight } = {}) {
  const verse = kind === 'bayt' ? (m.verse ?? m.prose.split('\n')) : null;
  const body = verse ? '' : (m.verse ? m.verse.join('\n') : m.prose);
  return {
    id: id ?? `TG-${Date.now()}`, day: 0, type: verse ? 'bayt' : 'hikma', format: 'feed',
    style_hint: style || m.style || KIND_STYLE[kind] || 'hairline-classic',
    text: verse ? { sadr: verse[0], ajuz: verse[1] ?? '', extra_lines: verse.slice(2) } : { body },
    highlight: (highlight ?? m.highlight) || undefined, poet: m.poet || undefined, source: m.source || undefined, confidence: 'عالية',
  };
}

async function exportNow(id, postId) {
  const qa = (await agent('qa')).issues.filter((i) => i.severity === 'error').map((i) => i.message);
  if (qa.length) return { ok: false, id, postId, issues: qa };
  const ex = await agent('export', { scale: 2 }); // 2160px: Telegram files keep full quality
  if (ex.blocked) return { ok: false, id, postId, issues: ex.issues.map((i) => i.message) };
  return { ok: true, id, postId, file: path.join(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'), 'exports', ex.fileName), fileName: ex.fileName };
}

/** Put a content post into the studio (first time: a new post; after that: the same post re-designed) and export it. */
export async function render(post, { again = false } = {}) {
  await agent('content_import', { text: JSON.stringify({ day: 0, theme: '', posts: [post] }) });
  let made;
  try { made = again ? await agent('content_restyle', { id: post.id, style: post.style_hint }) : await agent('content_make_post', { id: post.id }); }
  catch (e) { return { ok: false, id: post.id, issues: [String(e.message).replace(/^Content \S+ has problems: /, '')] }; }
  return { ...(await exportNow(post.id, made.postId)), style: again ? made.style : post.style_hint };
}

/** "Another style": the next style in place. */
export async function nextStyle(post) {
  const r = await agent('content_restyle', { id: post.id });
  post.style_hint = r.style;
  return { ...(await exportNow(post.id, r.postId)), style: r.style };
}

/** Make one post from a message; returns the exported PNG, or the problems that stopped the export. */
export async function makeFromText(text, { defaultStyle, kind } = {}) {
  const m = parseMessage(text);
  if (!m.verse && !m.prose) return { ok: false, issues: ['I could not find any text in the message.'] };
  const k = kind ?? detectKind(m);
  if (k === 'unsure') return { ok: false, unsure: true, m };
  const post = contentFor(m, k, { style: m.style || (kind ? KIND_STYLE[k] : defaultStyle) });
  return { ...(await render(post)), post, m, kind: k };
}

/** Is the bot's own hidden studio page connected (the agent bridge lives in an open editor page)? */
export async function studioConnected() {
  try { const j = await (await fetch(`${STUDIO}/api/agent`)).json(); return botPage.id ? (j.botPages ?? []).includes(botPage.id) : (j.botPages ?? []).length > 0; } catch { return false; }
}

export const exists = (f) => fs.existsSync(f);
