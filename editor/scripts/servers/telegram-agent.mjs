// AI mode of the Telegram bot: a message goes to the laptop AI agent (the same agy chat as the studio's
// ✦ panel, POST /api/assistant), which designs in the bot's own hidden studio page; then the open post is
// exported and its PNG (or every slide of a carousel) is handed back to the bot to send.
// Used by scripts/servers/telegram-bot.mjs and by the click test.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STUDIO, agent, botPage } from './telegram-core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const EXPORTS = path.join(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'), 'exports');

// told to the agent with every Telegram message, so it does not export or wait for a screen it cannot see
const NOTE = '[Sent from Telegram. Work on the open post (or make a new one when asked). When you finish, the bot exports the open post and sends the image itself: do not call studio_export or export_carousel. Answer in one short sentence.]';

// tools that only read: a turn that used nothing else changed nothing, so there is no new image to send
const READ_ONLY = /(?:^|\/)(studio_state|studio_catalog|studio_layout_report)$/;

/** A run longer than this is abandoned (the studio stops agy at 10 minutes; this is a little later). */
const RUN_LIMIT_MS = 11 * 60 * 1000;

/**
 * Send one message to the laptop agent and wait for its answer.
 * onTool(name) is called for each studio tool it starts (for the "working…" note).
 * Returns { conversationId, response, error?, changed }.
 */
export async function askAgent(message, { conversationId, onTool = () => {}, stub = false } = {}) {
  let res;
  try {
    res = await fetch(`${STUDIO}/api/assistant`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(RUN_LIMIT_MS), // a hung studio must not hold the chat for ever
      body: JSON.stringify({ message: `${NOTE}\n${message}`, conversationId: conversationId || undefined, page: botPage.id || undefined, ...(stub ? { stub: true } : {}) }),
    });
  } catch (e) {
    if (e.name === 'TimeoutError') return { conversationId, response: '', error: 'The AI took too long and was stopped. Try a smaller request.', changed: false };
    return { conversationId, response: '', error: `The studio is not running on the laptop (${e.message}).`, changed: false };
  }
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    const busy = res.status === 409; // one agy run at a time, shared with the studio's ✦ chat
    return { conversationId, response: '', error: busy ? 'The AI is still busy with another message (maybe from the studio chat). Try again in a minute.' : (j.error || `The studio answered ${res.status}.`), changed: false, busy };
  }
  let buf = '', conv = conversationId, result = null, changed = false;
  const onLine = (line) => {
    if (!line.trim()) return;
    let ev;
    try { ev = JSON.parse(line); } catch (e) { console.error('Agent stream: a line that is not JSON:', e.message); return; }
    if (ev.type === 'init' && ev.conversationId) conv = ev.conversationId;
    else if (ev.type === 'tool') { if (!READ_ONLY.test(ev.name)) changed = true; onTool(String(ev.name).replace(/^.*\//, '')); }
    else if (ev.type === 'result') { result = ev; if (ev.conversationId) conv = ev.conversationId; }
  };
  const dec = new TextDecoder();
  try {
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true });
      let i; while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i)); buf = buf.slice(i + 1); }
    }
  } catch (e) {
    if (e.name !== 'TimeoutError') console.error('Agent stream broke:', e);
    return { conversationId: conv, response: '', error: e.name === 'TimeoutError' ? 'The AI took too long and was stopped. Try a smaller request.' : 'The connection to the studio broke while the AI was answering.', changed };
  }
  onLine(buf);
  if (!result) return { conversationId: conv, response: '', error: 'The AI stopped without an answer.', changed };
  return { conversationId: conv, response: String(result.response ?? '').trim(), error: result.error || undefined, changed };
}

/** The id of the post open in the bot's page. */
export async function openPostId() {
  const st = await agent('state');
  return st.posts?.find((p) => p.open)?.id ?? null;
}

/**
 * Export what is open in the bot's page at 2160px (2K): a carousel → every slide (an album), else one PNG.
 * Returns { ok: true, files: [...] } or { ok: false, issues: [...] }.
 */
export async function exportOpen() {
  const st = await agent('state'), postId = st.posts?.find((p) => p.open)?.id;
  if (st.carousel) {
    const r = await agent('export_carousel', { scale: 2 });
    if (r.blocked) return { ok: false, postId, issues: [`slide ${r.slide}: ${r.issues.map((i) => i.message).join('; ')}`] };
    return { ok: true, files: r.files.map((f) => path.join(EXPORTS, r.folder, f)), postId };
  }
  const r = await agent('export', { scale: 2 });
  if (r.blocked) return { ok: false, postId, issues: r.issues.map((i) => i.message) };
  return { ok: true, files: [path.join(EXPORTS, r.fileName)], postId };
}
