'use client';

import { tr } from '../i18n';
import { IMAGE_COMPOSITION_SCHEMA } from '../editor/carousel/imageComposition';
import { HOSTED } from '../hosted/mode';
import { activeProvider } from './settings';
import protocol from './postProtocol.json';

// The studio's AI chat, straight from the browser to the chosen model (no extra program in between):
// the model gets the same five tools the MCP server offers and drives the live editor through them.
type Json = Record<string, unknown>;
const POST_PROTOCOL = protocol.lines.join('\n'); // the shared step-by-step way to make a post
interface ChatTurn { role: 'user' | 'assistant'; text: string }

const TOOLS: { name: string; description: string; schema: Json }[] = [
  { name: 'studio_compose_images', description: 'Build one fully editable image or carousel and finish the response. For requests that also need another action (like export), call compose_images through studio_do. For an explicit slide count send exactly that many slides. Choose distinct layouts for the cover, key quotes and closing. Use a photo only with a real library ID. Preserves supplied wording, verifies font coverage and measures text before saving. For a long text that needs automatic splitting use make_series.', schema: IMAGE_COMPOSITION_SCHEMA },
  { name: 'studio_state', description: 'Read the open post: format, style, look, palette, texture, every element (id, type, text, font, size, colour, position, effects), QA issues and the newest posts. The studio brief in the message already has the essentials: call this only when you need full details (sizes, positions).', schema: { type: 'object', properties: {} } },
  { name: 'studio_catalog', description: 'List what can be chosen: styles, profile presets, textures, available fonts, formats, element types, text markers and every action with its arguments.', schema: { type: 'object', properties: {} } },
  { name: 'studio_do', description: 'Run ONE action on the live editor (it updates instantly and can be undone). FASTEST: make_post {text, style?, title?} makes a whole designed post from a short text (bayt, abyat, hadith, ayah, quote, paragraph) in one call, with QA. brief = the base knowledge (styles, fonts, taste, open post). Common: new_post {style,format}, apply_style {style}, set_profile_preset {preset}, set_texture {texture,intensity,scale,tint,blend}, set_palette {paper,ink,accent,muted}, update_element {id or type+index, text/fontFamily/fontSize/color/x/y/width/height/rotation/baytLayout/hideTashkeel…}, set_text, mark_text {type,find,mark}, add_element {type,…}, draw {shape | svg | parts, fill?, color?, near?, place?, anchor?, width?} (draws a vector picture as one element: shape, logo, icon, frame, face), edit_drawing {scale?, dx?, dy?, color?, fill?, near?, place?, shape | svg | parts?} (changes the last drawing: bigger, move, recolour, redraw), remove_element, set_tashkeel {hide}, apply_type_scale {mode?} (every text size on one scale), undo, redo, qa, rate_post {rating,note}, add_rule {rule}, hide_font {family}. SERIES from a long text (a topic, story or lesson; "a series of posts", "several photos"): make_series {text, title?, style?} ONCE, it designs every slide. Carousel (swipe post, several slides, one style and format): make_carousel {text (split into slides) or parts [...], title?, style?, format?, slides?}, add_slide {text?,title?}, move_slide {id?,slide}, remove_slide {id?}, export_carousel {id?} (01.png, 02.png… + zip). studio_catalog lists all actions.', schema: { type: 'object', properties: { action: { type: 'string' }, args: { type: 'object', description: 'Arguments for the action' } }, required: ['action'] } },
  { name: 'studio_batch', description: 'Run several actions in order as one unit (faster, one undo step). commands = [{ action, args }, …]. If any command fails, every post edit of the batch is rolled back, so fix the cause and send the whole batch again. preview: true runs it, returns the changes, then puts everything back.', schema: { type: 'object', properties: { commands: { type: 'array', items: { type: 'object', properties: { action: { type: 'string' }, args: { type: 'object' } }, required: ['action'] } }, preview: { type: 'boolean' } }, required: ['commands'] } },
  { name: 'studio_layout_report', description: 'MEASURE the open post instead of guessing: real ink boxes, px gaps to edges and neighbours, font sizes, line counts, contrast, empty space, balance, safe-zone problems. Call it before and after a layout change.', schema: { type: 'object', properties: {} } },
  { name: 'studio_export', description: 'Export the open post as a PNG download (scale 1 = 1080px wide, 2 = 2160px). Refused while the quality check has errors (they are returned).', schema: { type: 'object', properties: { scale: { type: 'number', enum: [1, 2] } } } },
];

const SYSTEM = `You are the design assistant inside Qabas Studio, an editor for Arabic poetry and quote posts (Instagram sizes).
You change the open post only through the studio tools. Each user message starts with the studio brief (already read for you): the user's taste (rules, hidden fonts, liked styles), the style ids, the fonts and the open post's element ids — obey the taste and act on it directly, without reading state, taste or catalog again.
Design rules: keep at least 50px between text and the canvas edges; never let elements touch or overlap (at least 24px apart); keep high contrast between text and what is behind it; image halos at most 85% size. Never use the Amiri font.
Keep Arabic tashkeel unless asked. Use only fonts listed by studio_catalog. Use studio_batch for several changes, and check big layout changes with studio_layout_report.
Drawing: when the user asks to draw something, use draw; when they then say bigger, smaller, move it, another colour or rounder, use edit_drawing on the same drawing, never a second draw. Use a ready shape when one fits. Otherwise compose it yourself in parts on the 0–100 box: big closed filled shapes first, details on top, smooth C/Q/A curves, symmetric about x=50 when the subject is symmetric, and few clean points. Colour it with palette names (ink, accent, muted, paper) unless a colour is asked for, so it matches the post. Place it by meaning: "under the title" is near + place, "in the corner" is anchor, "a frame around the verse" is place around. Keep it clear of text unless it is asked to sit behind or around it.
When the user says they like or dislike something, record it (rate_post, hide_font, favorite_font or add_rule).
Answer in one or two short sentences, in the language the user writes in.${HOSTED ? '' : '\nThe user is Omar, the studio owner.'}
${POST_PROTOCOL}`;

const MAX_STEPS = 16;
const clip = (v: unknown) => { const s = JSON.stringify(v); return s.length > 24000 ? `${s.slice(0, 24000)}… (cut: ask for less)` : s; };

async function callTool(name: string, input: Json): Promise<{ ok: boolean; result?: unknown; error?: string }> {
  const { runAgentAction } = await import('../editor/agent/agent');
  try {
    switch (name) {
      case 'studio_compose_images': return { ok: true, result: await runAgentAction('compose_images', input) };
      case 'studio_state': return { ok: true, result: await runAgentAction('state') };
      case 'studio_catalog': return { ok: true, result: await runAgentAction('catalog') };
      case 'studio_layout_report': return { ok: true, result: await runAgentAction('layout_report') };
      case 'studio_export': return { ok: true, result: await runAgentAction('export', { scale: input.scale ?? 1 }) };
      case 'studio_do': return { ok: true, result: await runAgentAction(String(input.action), (input.args as Json) ?? {}) };
      case 'studio_batch': {
        const r = (await runAgentAction('batch', { commands: input.commands ?? [], preview: input.preview === true })) as { ok: boolean };
        return { ok: r.ok, result: r, ...(r.ok ? {} : { error: 'The batch stopped at a failed command and was rolled back: no post edit of it was kept.' }) };
      }
      default: return { ok: false, error: `Unknown tool ${name}` };
    }
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

function compositionReceipt(name: string | undefined, reply: Awaited<ReturnType<typeof callTool>>): string | undefined {
  if (name !== 'studio_compose_images' || !reply.ok) return;
  const { slides, saved, saveError, ready, needFixing } = reply.result as { slides: unknown[]; saved?: boolean; saveError?: string; ready?: boolean; needFixing?: number[] };
  if (saved === false) return tr('Your {n} slides are built, but not all of them are saved yet. Press Retry save before you export.', { n: slides.length }) + (saveError ? ` (${saveError})` : '');
  // "ready" only once every slide is saved and passed the quality check
  if (!ready) return slides.length === 1 ? tr('Your image is saved, but the quality check found a problem to fix before export.')
    : tr('Your {n} slides are saved, but the quality check found problems on slide {list} to fix before export.', { n: slides.length, list: (needFixing ?? []).join(', ') });
  return slides.length === 1 ? tr('Your editable image is ready.') : tr('Your {n} editable slides are ready.', { n: slides.length });
}

async function post(url: string, headers: Record<string, string>, body: Json, signal: AbortSignal) {
  let res: Response;
  try { res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal }); }
  catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error(`Could not reach ${new URL(url).host}. Check the address, your internet, or (for Ollama) that it is running and allows this site. (${(e as Error).message})`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: { message?: string } | string }).error;
    const text = typeof msg === 'string' ? msg : msg?.message;
    throw new Error(res.status === 401 ? 'The API key was refused. Check it in AI settings.' : res.status === 429 ? `Rate limit reached — wait a minute or choose another model. ${text ?? ''}` : `${res.status}: ${text ?? 'request failed'}`);
  }
  return data as Json;
}

interface ChatEvents { onTool: (name: string) => void; signal: AbortSignal }

/** Send one user message (with the earlier turns) and let the model work the studio until it answers. */
export async function chat(history: ChatTurn[], message: string, ev: ChatEvents): Promise<{ text: string; tokens: number }> {
  const p = activeProvider();
  if (p.info.needsKey && !p.key) throw new Error(`Add your ${p.info.name} key in AI settings (the gear button).`);
  if (!p.model) throw new Error('Choose a model in AI settings (the gear button).');
  if (!p.baseUrl) throw new Error('Enter the server address in AI settings.');
  const full = await withBrief(message);
  return p.info.id === 'anthropic' ? anthropic(p, history, full, ev) : openAi(p, history, full, ev);
}

/** The brief goes in with the message, so the model knows the studio before its first step (no read calls: each step re-sends everything). */
async function withBrief(message: string): Promise<string> {
  try {
    const { runAgentAction } = await import('../editor/agent/agent');
    return `[Studio brief, already read for you — do not read state, taste or catalog again]\n${JSON.stringify(await runAgentAction('brief'))}\n\n${message}`;
  } catch (e) {
    console.warn('Could not read the studio brief; the model will read it itself', e);
    return message;
  }
}

type P = ReturnType<typeof activeProvider>;

async function anthropic(p: P, history: ChatTurn[], message: string, ev: ChatEvents) {
  type Block = { type: string; text?: string; id?: string; name?: string; input?: Json };
  const messages: { role: string; content: unknown }[] = [...history.map((t) => ({ role: t.role, content: t.text })), { role: 'user', content: message }];
  const tools = TOOLS.map((t, i) => ({ name: t.name, description: t.description, input_schema: t.schema, ...(i === TOOLS.length - 1 ? { cache_control: { type: 'ephemeral' } } : {}) }));
  let tokens = 0;
  for (let step = 0; step < MAX_STEPS; step++) {
    const data = await post(`${p.baseUrl}/messages`, { 'x-api-key': p.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      { model: p.model, max_tokens: 2048, system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }], tools, messages }, ev.signal);
    const usage = data.usage as { input_tokens?: number; output_tokens?: number } | undefined;
    tokens += (usage?.input_tokens ?? 0) + (usage?.output_tokens ?? 0);
    const content = (data.content as Block[]) ?? [];
    messages.push({ role: 'assistant', content });
    const uses = content.filter((b) => b.type === 'tool_use');
    if (!uses.length) return { text: content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim(), tokens };
    const results: Json[] = [];
    for (const u of uses) {
      ev.onTool(u.name!);
      const r = await callTool(u.name!, u.input ?? {});
      const receipt = uses.length === 1 && compositionReceipt(u.name, r);
      if (receipt) return { text: receipt, tokens };
      results.push({ type: 'tool_result', tool_use_id: u.id, content: clip(r.ok ? r.result : { error: r.error }), ...(r.ok ? {} : { is_error: true }) });
    }
    messages.push({ role: 'user', content: results });
  }
  throw new Error(`Stopped after ${MAX_STEPS} steps. Ask for a smaller change.`);
}

async function openAi(p: P, history: ChatTurn[], message: string, ev: ChatEvents) {
  type Call = { id: string; function: { name: string; arguments: string } };
  const messages: Json[] = [{ role: 'system', content: SYSTEM }, ...history.map((t) => ({ role: t.role, content: t.text })), { role: 'user', content: message }];
  const tools = TOOLS.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema } }));
  const headers: Record<string, string> = p.key ? { Authorization: `Bearer ${p.key}` } : {};
  if (p.info.id === 'openrouter') { headers['HTTP-Referer'] = location.origin; headers['X-Title'] = 'Qabas Studio'; }
  let tokens = 0;
  for (let step = 0; step < MAX_STEPS; step++) {
    const data = await post(`${p.baseUrl}/chat/completions`, headers, { model: p.model, messages, tools, tool_choice: 'auto', max_tokens: 2048 }, ev.signal);
    tokens += (data.usage as { total_tokens?: number } | undefined)?.total_tokens ?? 0;
    const msg = ((data.choices as { message: Json }[] | undefined)?.[0]?.message) ?? {};
    const calls = (msg.tool_calls as Call[] | undefined) ?? [];
    messages.push({ role: 'assistant', content: msg.content ?? '', ...(calls.length ? { tool_calls: calls } : {}) });
    if (!calls.length) return { text: String(msg.content ?? '').trim(), tokens };
    for (const c of calls) {
      ev.onTool(c.function.name);
      let input: Json = {};
      try { input = c.function.arguments ? JSON.parse(c.function.arguments) : {}; }
      catch (e) { messages.push({ role: 'tool', tool_call_id: c.id, content: clip({ error: `Arguments were not valid JSON: ${(e as Error).message}` }) }); continue; }
      const r = await callTool(c.function.name, input);
      const receipt = calls.length === 1 && compositionReceipt(c.function.name, r);
      if (receipt) return { text: receipt, tokens };
      messages.push({ role: 'tool', tool_call_id: c.id, content: clip(r.ok ? r.result : { error: r.error }) });
    }
  }
  throw new Error(`Stopped after ${MAX_STEPS} steps. Ask for a smaller change.`);
}
