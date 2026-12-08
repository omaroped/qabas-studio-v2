#!/usr/bin/env node
// MCP server (stdio) so any MCP-capable AI can drive the studio live:
// Claude Code, Gemini CLI, Antigravity, Cursor, Claude Desktop…  See docs/guides/AGENT.md for the one-line setup.
// No dependencies: speaks JSON-RPC 2.0 over stdin/stdout, newline-delimited (MCP stdio transport).
import readline from 'node:readline';
import fs from 'node:fs';

// the shared step-by-step way to make a post (same text the in-studio chats use)
const POST_PROTOCOL = JSON.parse(fs.readFileSync(new URL('../../src/lib/ai/postProtocol.json', import.meta.url), 'utf8')).lines.join('\n');

const PORT = process.env.QABAS_PORT || process.env.PORT || 8765;
const API = `http://localhost:${PORT}/api/agent`;

async function studio(body) {
  try {
    // QABAS_PAGE: the studio tab this agent works for (set by the in-studio AI chat), so it never acts in another open tab
    let r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(process.env.QABAS_PAGE ? { ...body, page: process.env.QABAS_PAGE } : body) });
    let res = await r.json();
    if (!res.ok && res.error && res.error.includes('closed') && process.env.QABAS_PAGE) {
      r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      res = await r.json();
    }
    return res;
  } catch (e) {
    return { ok: false, error: `Qabas Studio is not running on port ${PORT}. Start it with "npm run studio" (in qabas-studio/editor) and keep the browser tab open. (${e.message})` };
  }
}
async function actionList() {
  try { const r = await (await fetch(API)).json(); return Object.entries(r.actions).map(([k, v]) => `- ${k}: ${v}`).join('\n'); }
  catch (e) { console.error(`Could not read the action list from ${API}:`, e.message); return '(start the studio to see the list)'; } // stderr: stdout is the MCP channel
}

const TOOLS = [
  { name: 'studio_state', description: "Read the post open in Qabas Studio (Arabic poetry post editor): format, style, look, palette, texture, every element with id/type/text/font/size/colour/position, QA issues, the newest posts, and Omar's taste (hidden fonts + rules). For a fast start use studio_do {action:\"brief\"} instead; call this only when you need full details.", inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_catalog', description: 'List what can be chosen: styles, profile presets, textures, fonts in the font folder, formats, element types, text markers, and all actions.', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_do', description: 'Run ONE action on the live studio (it updates instantly in the browser and can be undone). START: brief (the base knowledge in one small read: taste, style ids, fonts, the open post). For a visual brief or an exact slide count, compose_images accepts one ordered list of native, editable slides. FASTEST: make_post {text, style?, title?} makes a whole designed post from a short text (bayt, abyat, hadith, ayah, quote, paragraph) in one call, with QA. Taste memory: taste, hide_font {family}, add_rule {rule}, rate_post {rating, note}. Common: new_post {style,format}, apply_style {style}, set_profile_preset {preset}, set_texture {texture,intensity,scale,tint,blend}, set_palette {ink,accent,…}, update_element {id or type+index, text/fontFamily/fontSize/color/x/y/width/height/rotation/baytLayout/hideTashkeel/highlightColor/highlightHeight/highlightLift…}, set_text, mark_text {type,find,mark}, add_element {type,…}, generate_image {prompt, target?} (makes a new picture, about a minute: full-canvas background, or fills an image element; if it fails, list_photos {search?} then use_photo {id, target?} puts a library photo there instead), turath_search {query} then use_turath_verse {verse from it} (real verses with their book and page), draw {shape | svg | parts:[{d (SVG path) | shape, fill}], color?, fill?, near?, place?} (DRAWS a vector picture as one movable element: ready shapes, or any picture from SVG paths; a 3D look = several faces with lighter and darker fills), edit_drawing {scale?, dx?, dy?, color?, fill?}, remove_element, set_tashkeel {hide}, apply_type_scale {mode?} (every text size on one scale), undo, redo, qa, export {scale}. Content library: content_import {text}, content_list {day?,type?}, content_make_post {id}, content_restyle {id,style?}, content_make_day {day}, content_caption {id}. Measure: layout_report. SERIES from a long text (a topic, story or lesson; "a series of posts", "several photos"): make_series {text, title?, style?} ONCE, it designs every slide. Carousel (swipe post, several slides, one style and format): make_carousel {text (split into slides) or parts [...], title?, style?, format?, slides?}, add_slide {text?,title?}, move_slide {id?,slide}, remove_slide {id?}, export_carousel {id?} (01.png, 02.png… + zip). Call studio_catalog for the full list.', inputSchema: { type: 'object', properties: { action: { type: 'string' }, args: { type: 'object', description: 'Arguments for the action' } }, required: ['action'] } },
  { name: 'studio_batch', description: 'Run several studio actions in order as one unit (fast, one undo step). commands = [{ action, args }, ...]. If any command fails, every post edit of the batch is rolled back. preview: true runs it, returns the changes, then puts everything back.', inputSchema: { type: 'object', properties: { commands: { type: 'array', items: { type: 'object', properties: { action: { type: 'string' }, args: { type: 'object' } }, required: ['action'] } }, preview: { type: 'boolean' } }, required: ['commands'] } },
  { name: 'studio_layout_report', description: 'MEASURE the open post instead of guessing: real ink boxes, px gaps to edges and neighbours, font sizes, line counts, contrast against the pixels behind each text, visual weight (area × contrast), empty space %, balance point, hero element, alignment lines, type-scale ratios, safe-zone problems. Call it before and after a layout change.', inputSchema: { type: 'object', properties: {} } },
  { name: 'studio_export', description: 'Export the open post as PNG into data/exports (scale 1 = 1080px wide, 2 = 2160px). Refused while the quality check has errors (they are returned).', inputSchema: { type: 'object', properties: { scale: { type: 'number', enum: [1, 2] } } } },
];

async function callTool(name, args = {}) {
  switch (name) {
    case 'studio_state': return studio({ action: 'state', args: {} });
    case 'studio_catalog': return studio({ action: 'catalog', args: {} });
    case 'studio_do': return studio({ action: args.action, args: args.args ?? {} });
    case 'studio_batch': return studio({ commands: args.commands ?? [], preview: args.preview === true });
    case 'studio_layout_report': return studio({ action: 'layout_report', args: {} });
    case 'studio_export': return studio({ action: 'export', args: { scale: args.scale ?? 1 } });
    default: return { ok: false, error: `Unknown tool ${name}` };
  }
}

const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let msg; try { msg = JSON.parse(line); } catch (e) { console.error('MCP: a line that is not JSON:', e.message); send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); return; }
  if (!msg || typeof msg !== 'object') { send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } }); return; }
  const { id, method, params } = msg;
  if (id === undefined) return; // notifications (e.g. notifications/initialized)
  try {
    if (method === 'initialize') {
      send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'qabas-studio', version: '1.0.0' },
        instructions: `Qabas Studio controls. Start with studio_do {action:"brief"}: one small read with Omar's taste (fonts he hid, his rules), every style id, the fonts and the open post — follow it. Then use the FAST PATH below.
Design Intelligence & Rules:
1. Negative Space & Safe Margins: Maintain ≥50px canvas edge clearance. Never let text boxes, headers, or decorative badges touch or collide. Ensure ≥24px vertical separation between elements.
2. Halo Clamping: For scholar/author photos with halos, keep haloSize ≤ 85% and haloY centered behind the head/neck (25%-45%) so it never floods the canvas.
3. Typography Precision: Amiri font is strictly banned. Default to Thmanyah Serif Display, NT Panorama Naskh, Asal Arabic ITF, or Milan Display. Ensure body text and verses have high contrast against card panels.
4. For design decisions also read studio_do {action:"taste"} (what his likes/dislikes say). When Omar says he likes or dislikes something, record it: rate_post, hide_font or add_rule.
5. Arabic text keeps its tashkeel unless explicitly asked.
${POST_PROTOCOL}
Actions:\n${await actionList()}` } });
    } else if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    } else if (method === 'tools/call') {
      const r = await callTool(params.name, params.arguments);
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(r, null, 2) }], isError: r.ok === false } });
    } else if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
    } else {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (e) {
    send({ jsonrpc: '2.0', id, error: { code: -32603, message: e.message } });
  }
});
