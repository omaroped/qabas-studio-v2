#!/usr/bin/env node
// Stand-in for the Antigravity CLI, used ONLY by the click test (`npm run test:click`) so the chat can be
// tested without an account. It behaves like `agy -p … --output-format stream-json`: it reads the MCP config
// from ./.agents/mcp_config.json exactly as agy does, starts the studio MCP server from it, and calls its tools.
// Understands these requests: a #hex colour in the message → background (paper) colour; the word
// "carousel" → a 3-slide carousel from the lines after it; a photo the Telegram bot names (use_photo { id: "…" })
// → that photo as the background; "quota-test" → generate_image fails (no quota), so a library photo is used;
// "hang-test" → never answers (tests the run limit); and the generate_image job itself (see below).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import readline from 'node:readline';

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const prompt = opt('-p') ?? '';
const conv = opt('--conversation') ?? `stub-${Math.random().toString(36).slice(2, 10)}`;
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const t0 = Date.now();

// generate_image (src/lib/server/agyImage.ts): agy saves the picture in brain/<conversation id>/. The stand-in
// writes a small solid PNG there instead — into the folder the studio names in QABAS_AGY_BRAIN, never agy's own.
if (prompt.startsWith('Generate exactly ONE image')) {
  const brain = process.env.QABAS_AGY_BRAIN;
  if (!brain) { process.stderr.write('AGY_ERROR: QABAS_AGY_BRAIN is not set\n'); process.exit(3); }
  const { deflateSync, crc32 } = await import('node:zlib');
  const chunk = (type, data) => { const len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data]))); return Buffer.concat([len, Buffer.from(type), data, crc]); };
  const W = 80, H = 100, row = Buffer.concat([Buffer.from([0]), Buffer.alloc(W * 3, Buffer.from([0x2e, 0x5e, 0x8c]))]);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(Array(H).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
  if (/quota-test/.test(prompt)) { // what real agy says when the free image quota is used up: no picture, only words
    out({ event: 'init', conversation_id: conv, init: { cwd: process.cwd(), tools: [], permission_mode: 'default', model: 'stub' } });
    out({ event: 'result', result: { conversation_id: conv, status: 'SUCCESS', response: 'Image generation failed: 429 RESOURCE_EXHAUSTED. You have exhausted your capacity on this model. Your quota will reset after 1h20m44s.', duration_seconds: 1, num_turns: 1, usage: { total_tokens: 0 } } });
    process.exit(0);
  }
  fs.mkdirSync(path.join(brain, conv), { recursive: true });
  fs.writeFileSync(path.join(brain, conv, `stub_image_${Date.now()}.png`), png);
  out({ event: 'init', conversation_id: conv, init: { cwd: process.cwd(), tools: [], permission_mode: 'default', model: 'stub' } });
  out({ event: 'result', result: { conversation_id: conv, status: 'SUCCESS', response: 'done', duration_seconds: (Date.now() - t0) / 1000, num_turns: 1, usage: { total_tokens: 0 } } });
  process.exit(0);
}

// "hang-test": answers nothing and never exits, like a stuck agy (the studio's run limit must stop it)
if (/hang-test/.test(prompt)) { out({ event: 'init', conversation_id: conv, init: { cwd: process.cwd(), tools: [], permission_mode: 'default', model: 'stub' } }); setInterval(() => {}, 1 << 30); await new Promise(() => {}); }

const cfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), '.agents', 'mcp_config.json'), 'utf8'));
const [name, server] = Object.entries(cfg.mcpServers)[0];
const mcp = spawn(server.command, server.args, { env: { ...process.env, ...(server.env || {}) }, stdio: ['pipe', 'pipe', 'inherit'] });
const waiting = new Map();
let nextId = 1;
readline.createInterface({ input: mcp.stdout }).on('line', (l) => { try { const m = JSON.parse(l); waiting.get(m.id)?.(m); } catch { /* ignore */ } });
const rpc = (method, params) => new Promise((res) => { const id = nextId++; waiting.set(id, res); mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });

out({ event: 'init', conversation_id: conv, init: { cwd: process.cwd(), tools: [], permission_mode: 'default', model: 'stub' } });
await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'agy-stub', version: '0' } });
const tools = (await rpc('tools/list', {})).result.tools.map((t) => t.name);
let step = 0;
const call = async (tool, args) => {
  out({ event: 'step_update', step_update: { conversation_id: conv, step_index: step, state: 'ACTIVE', step_type: 'TOOL_CALL', tool_name: `${name}/${tool}` } });
  const r = await rpc('tools/call', { name: tool, arguments: args });
  out({ event: 'step_update', step_update: { conversation_id: conv, step_index: step++, state: 'DONE', step_type: 'TOOL_CALL', tool_name: `${name}/${tool}` } });
  return JSON.parse(r.result.content[0].text);
};

const state = await call('studio_state', {});
const asked = prompt.slice(prompt.lastIndexOf('\nOmar: ') + 1); // only Omar's words: the first message also carries the protocol, which names carousels
const hex = asked.match(/#[0-9a-fA-F]{6}\b/)?.[0];
let answer;
if (!state.ok) answer = `Studio not reachable: ${state.error}`;
else if (/use_photo \{ id: "([\w-]+)"/.test(asked)) { // a photo Omar sent from Telegram (the bot names its library id)
  const r = await call('studio_do', { action: 'use_photo', args: { id: asked.match(/use_photo \{ id: "([\w-]+)"/)[1] } });
  answer = r.ok ? 'Done — your photo is now the background.' : `Could not use the photo: ${r.error}`;
} else if (/quota-test/.test(asked)) { // generate_image fails (no free quota): pick a photo from the library instead
  const gi = await call('studio_do', { action: 'generate_image', args: { prompt: 'quota-test calm night sky' } });
  if (gi.ok) answer = 'Made a new picture.';
  else {
    const list = await call('studio_do', { action: 'list_photos', args: { limit: 5 } });
    const pick = list.ok ? list.result.photos[0] : null;
    const r = pick ? await call('studio_do', { action: 'use_photo', args: { id: pick.id } }) : { ok: false, error: list.error || 'the library is empty' };
    answer = r.ok ? `No new picture: ${gi.error.split('.')[0]}. I used the library photo “${pick.label}” instead.` : `Could not use a library photo: ${r.error}`;
  }
} else if (/\bcarousel\b/i.test(asked)) { // a word: not export_carousel in the Telegram bot's note
  const parts = asked.split('\n').slice(-3).map((t) => t.trim()).filter(Boolean);
  const r = await call('studio_do', { action: 'make_carousel', args: { parts } });
  answer = r.ok ? `Done — a carousel of ${r.result.slides.length} slides.` : `Could not make it: ${r.error}`;
} else if (hex) {
  const r = await call('studio_do', { action: 'set_palette', args: { paper: hex } });
  answer = r.ok ? `Done — the background is now ${hex}.` : `Could not change it: ${r.error}`;
} else answer = `The open post uses the “${state.result.style}” style.`;
answer += ` [conversation ${conv}; first message: ${prompt.includes('You are the design assistant')}; tools: ${tools.length}]`;
for (const part of answer.match(/.{1,24}/gs)) out({ event: 'step_update', step_update: { conversation_id: conv, step_index: step, state: 'ACTIVE', step_type: 'RESPONSE', text_delta: part } });
out({ event: 'result', result: { conversation_id: conv, status: 'SUCCESS', response: answer, duration_seconds: (Date.now() - t0) / 1000, num_turns: 1, usage: { total_tokens: 0 } } });
mcp.kill();
process.exit(0);
