// Turn a Telegram message into a finished post image, using the running studio (same path as the Content panel).
// Used by scripts/telegram-bot.mjs and by the click test (no Telegram needed to test it).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 8765;
export const STUDIO = `http://localhost:${PORT}`;

export const STYLES = ['night-archive', 'hairline-classic', 'highlighter-quote', 'coral-glossary', 'explainer-bayt', 'calligraphic-watermark', 'reflection-question', 'panel-card', 'carousel-cover', 'cinematic-midnight', 'luxury-parchment'];
// short Arabic names you can type instead of the id
export const STYLE_ALIASES = {
  'ليلي': 'night-archive', 'الأرشيف': 'night-archive', 'كلاسيكي': 'hairline-classic', 'مظلل': 'highlighter-quote', 'معجم': 'coral-glossary',
  'شرح': 'explainer-bayt', 'خطي': 'calligraphic-watermark', 'سؤال': 'reflection-question', 'لوح': 'panel-card', 'غلاف': 'carousel-cover',
  'سينمائي': 'cinematic-midnight', 'رق': 'luxury-parchment',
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
  if (clean.length === 1 && /\s\*{1,3}\s|\s{3,}|\s…\s/.test(clean[0])) verse = clean[0].split(/\s\*{1,3}\s|\s{3,}|\s…\s/).map((s) => s.trim()).filter(Boolean);
  else if (clean.length === 2 || clean.length === 4) verse = clean;
  return { style, poet, source, highlight, verse, prose: verse ? '' : clean.join('\n') };
}

/** Make one post from a message; returns the exported PNG, or the problems that stopped the export. */
export async function makeFromText(text, { defaultStyle } = {}) {
  const m = parseMessage(text);
  if (!m.verse && !m.prose) return { ok: false, issues: ['I could not find any text in the message.'] };
  const id = `TG-${Date.now()}`;
  const type = m.verse ? 'bayt' : 'hikma';
  const post = {
    id, type, format: 'feed', style_hint: m.style || defaultStyle || (m.verse ? 'night-archive' : 'highlighter-quote'),
    text: m.verse ? { sadr: m.verse[0], ajuz: m.verse[1] ?? '', extra_lines: m.verse.slice(2) } : { body: m.prose },
    highlight: m.highlight || undefined, poet: m.poet || undefined, source: m.source || undefined, confidence: 'عالية',
  };
  await agent('content_import', { text: JSON.stringify({ day: 0, theme: '', posts: [post] }) });
  let made;
  try { made = await agent('content_make_post', { id }); }
  catch (e) { return { ok: false, id, issues: [String(e.message).replace(/^Content \S+ has problems: /, '')] }; }
  const qa = (await agent('qa')).issues.filter((i) => i.severity === 'error').map((i) => i.message);
  if (qa.length) return { ok: false, id, postId: made.postId, issues: qa };
  const ex = await agent('export', { scale: 1 });
  if (ex.blocked) return { ok: false, id, postId: made.postId, issues: ex.issues.map((i) => i.message) };
  return { ok: true, id, postId: made.postId, style: post.style_hint, file: path.join(ROOT, 'data', 'exports', ex.fileName), fileName: ex.fileName };
}

/** Is the bot's own hidden studio page connected (the agent bridge lives in an open editor page)? */
export async function studioConnected() {
  try { const j = await (await fetch(`${STUDIO}/api/agent`)).json(); return botPage.id ? (j.botPages ?? []).includes(botPage.id) : (j.botPages ?? []).length > 0; } catch { return false; }
}

export const exists = (f) => fs.existsSync(f);
