// Prototype PSD → Qabas post: every picture layer becomes an image element, every text layer real editable text.
//   node import.mjs <file.psd> <studio data dir> <studio url> [format]
// Drives the studio's own agent API (the studio tab must be open; PAGE=<window.__agentPage> picks one tab), so the result is a normal post you can edit.
import fs from 'node:fs';
import path from 'node:path';
import { readPsd, initializeCanvas } from 'ag-psd';
import { PNG } from 'pngjs';

initializeCanvas(() => { throw new Error('canvas not needed: reading with useImageData'); }, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));

const [file, dataDir, studio, format = 'feed'] = process.argv.slice(2);
const FORMATS = { feed: [1080, 1350], square: [1080, 1080], story: [1080, 1920] };
const [W, H] = FORMATS[format];
const FONT_SWAP = { poppins: '"Inter", sans-serif' }; // fonts the PSD names → the closest family in our font folder

async function agent(action, args = {}) {
  const r = await fetch(`${studio}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, ...(process.env.PAGE ? { page: process.env.PAGE } : {}) }) });
  const j = await r.json();
  if (!j.ok) throw new Error(`${action}: ${j.error}`);
  return j.result;
}

const psd = readPsd(fs.readFileSync(file), { useImageData: true });
// fit the whole PSD inside the post, centred, proportions kept
const s = Math.min(W / psd.width, H / psd.height), ox = (W - psd.width * s) / 2, oy = (H - psd.height * s) / 2;
const box = (left, top, w, h) => ({ x: ((ox + (left + w / 2) * s) / W) * 100, y: ((oy + (top + h / 2) * s) / H) * 100, width: (w * s / W) * 100, height: (h * s / H) * 100 });
const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

// the colour you actually see: the most common opaque pixel colour of the layer (PSD text colours can be overridden by effects)
function inkOf(img) {
  const count = new Map();
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] < 200) continue;
    const k = (img.data[i] >> 3) << 10 | (img.data[i + 1] >> 3) << 5 | (img.data[i + 2] >> 3);
    count.set(k, (count.get(k) || 0) + 1);
  }
  const [k] = [...count.entries()].sort((a, b) => b[1] - a[1])[0] || [0];
  return hex({ r: ((k >> 10) & 31) * 8 + 4, g: ((k >> 5) & 31) * 8 + 4, b: (k & 31) * 8 + 4 });
}

// the colour the text shows on the finished page: composite pixels under the layer's opaque pixels
// (a layer's own fill can be changed by effects or blending, the composite cannot lie)
function inkOnPage(l) {
  const img = l.imageData, page = psd.imageData;
  if (!page) return inkOf(img);
  const cut = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data.length) };
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const i = (y * img.width + x) * 4, px = l.left + x, py = l.top + y;
    if (img.data[i + 3] < 230 || px < 0 || py < 0 || px >= psd.width || py >= psd.height) continue;
    const j = (py * psd.width + px) * 4;
    cut.data.set(page.data.subarray(j, j + 3), i); cut.data[i + 3] = 255;
  }
  return inkOf(cut);
}

// what Photoshop draws for a layer, not just its raw pixels: fill opacity, colour overlay (its own or its group's)
// and an inside stroke (the oval and the photo frame in templates are often only a stroke)
function look(l, groupFx) {
  const src = l.imageData, { width: w, height: h } = src, out = new Uint8ClampedArray(src.data);
  const on = (list) => (list || []).find((e) => e.enabled);
  const fill = on(l.effects?.solidFill) ?? on(groupFx?.solidFill), stroke = on(l.effects?.stroke);
  for (let i = 0; i < out.length; i += 4) {
    if (fill) { out[i] = fill.color.r; out[i + 1] = fill.color.g; out[i + 2] = fill.color.b; }
    if (l.fillOpacity !== undefined) out[i + 3] = Math.round(src.data[i + 3] * l.fillOpacity);
  }
  if (stroke && stroke.position === 'inside' && stroke.size?.value) {
    // the shape shrunk by the stroke size (square erosion, rows then columns); stroke = shape minus shrunk shape
    const r = Math.round(stroke.size.value), solid = new Uint8Array(w * h), rows = new Uint8Array(w * h), core = new Uint8Array(w * h);
    for (let k = 0; k < w * h; k++) solid[k] = src.data[k * 4 + 3] >= 128 ? 1 : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let ok = 1;
      for (let d = -r; d <= r && ok; d++) { const xx = x + d; ok = xx >= 0 && xx < w && solid[y * w + xx]; }
      rows[y * w + x] = ok ? 1 : 0;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let ok = 1;
      for (let d = -r; d <= r && ok; d++) { const yy = y + d; ok = yy >= 0 && yy < h && rows[yy * w + x]; }
      core[y * w + x] = ok ? 1 : 0;
    }
    const a = Math.round(255 * (stroke.opacity ?? 1));
    for (let k = 0; k < w * h; k++) if (solid[k] && !core[k]) out.set([stroke.color.r, stroke.color.g, stroke.color.b, a], k * 4);
  }
  return { width: w, height: h, data: out };
}

const outDir = path.join(dataDir, 'generated', `psd-${path.basename(file, '.psd')}`);
fs.mkdirSync(outDir, { recursive: true });
const layers = [];
const walk = (list, group, groupFx) => (list || []).forEach((l) => {
  if (l.hidden) return;
  if (l.children) return walk(l.children, l.name, l.effects ?? groupFx);
  const w = (l.right ?? 0) - (l.left ?? 0), h = (l.bottom ?? 0) - (l.top ?? 0);
  if (!w || !h) return;
  layers.push({ l, w, h, group, groupFx });
});
walk(psd.children, '');

const post = await agent('new_post', { style: 'hairline-classic', format });
for (const e of (await agent('brief')).open.elements) await agent('remove_element', { id: e.id }); // start from an empty page
const bg = psd.children?.[0]?.children?.[0]?.imageData ?? psd.imageData;
if (bg) await agent('set_palette', { paper: inkOf(bg) });

const made = [];
for (const [i, { l, w, h, group, groupFx }] of layers.entries()) {
  const name = `${group ? group + ' / ' : ''}${l.name}`;
  if (l.text) {
    const t = l.text, [a, b] = t.transform ?? [1, 0];
    const scale = Math.hypot(a, b), rotation = Math.round(Math.atan2(b, a) * 180 / Math.PI);
    const turned = Math.abs(rotation) % 180 === 90; // the layer bounds are already turned: the text box is h × w
    // merge neighbouring runs of one colour (PSD splits runs for kerning and other changes too)
    const runs = [];
    for (const r of t.styleRuns || []) {
      const c = r.style?.fillColor ? hex(r.style.fillColor) : runs.at(-1)?.c;
      if (runs.length && runs.at(-1).c === c) runs.at(-1).len += r.length; else runs.push({ len: r.length, c });
    }
    const ink = inkOnPage(l);
    // runs with their own colour (e.g. light "Simple" on a dark box) become {text|#hex} markers
    let text = t.text.replace(/\r/g, '\n').replace(/\n\s+/g, '\n'), at = 0;
    if (runs.length) {
      text = runs.map((r) => { const part = t.text.slice(at, at + r.len).replace(/\r/g, '\n'); at += r.len; const c = r.c; return !c || c === ink || !part.trim() ? part : `{${c}|${part}}`; }).join('').replace(/\n\s+/g, '\n');
    }
    const family = t.style?.font?.name ?? '';
    const fontFamily = FONT_SWAP[family.split('-')[0].toLowerCase()] ?? '"Inter", sans-serif';
    const weight = /light/i.test(family) ? 300 : /bold/i.test(family) ? 700 : /medium/i.test(family) ? 500 : 400;
    const fontSize = Math.round((t.style?.fontSize ?? 40) * scale * s);
    const big = fontSize > 60;
    const geo = turned ? { ...box(l.left + w / 2 - h / 2, l.top + h / 2 - w / 2, h, w), rotation } : { ...box(l.left, l.top, w, h), rotation };
    // room so the studio never shrinks or wraps it; for left-aligned text it goes to the right, so the first letter stays put
    const pad = { width: geo.width * 1.2 + 1, height: geo.height * 1.25 };
    if (!turned && t.paragraphStyle?.justification !== 'center') geo.x += (pad.width - geo.width) / 2;
    const r = await agent('add_element', { type: big ? 'headline' : 'paragraph', text, ...geo, ...pad, fontFamily, fontWeight: weight, fontSize, fontSizeAuto: false, lineHeight: big ? 1.05 : 1.3, color: ink, textAlign: t.paragraphStyle?.justification === 'center' ? 'center' : 'left', name: `PSD text: ${name}` });
    made.push(`text  ${name} → ${r.id} (${fontSize}px ${fontFamily} ${weight}${rotation ? `, turned ${rotation}°` : ''})`);
    continue;
  }
  const img = look(l, groupFx), png = new PNG({ width: img.width, height: img.height });
  png.data = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength);
  const fileName = `${String(i + 1).padStart(2, '0')}-${l.name.replace(/[^\w-]+/g, '_').slice(0, 40)}.png`;
  fs.writeFileSync(path.join(outDir, fileName), PNG.sync.write(png));
  layers[i].fileName = fileName;
}
const photos = (await (await fetch(`${studio}/api/photos?rescan=1`)).json()).photos;
for (const [i, { l, w, h, group, fileName }] of layers.entries()) {
  if (!fileName) continue;
  const photo = photos.find((p) => p.file === path.join(outDir, fileName));
  if (!photo) throw new Error(`The studio did not list ${fileName}`);
  const name = `${group ? group + ' / ' : ''}${l.name}`;
  const r = await agent('add_element', { type: 'image', src: `/api/photos/file/${photo.id}`, ...box(l.left, l.top, w, h), opacity: l.opacity ?? 1, fit: 'cover', fadeMask: false, name: `PSD: ${name}` });
  made.push(`image ${name} → ${r.id}`);
}
// PSD order: first layer is the back. Put every PSD layer at its place: walk front to back, each one to the back in turn.
const ids = (await agent('brief')).open.elements.map((e) => e.id);
const order = made.map((m) => m.split(' → ')[1].split(' ')[0]);
const textIds = made.filter((m) => m.startsWith('text')).map((m) => m.split(' → ')[1].split(' ')[0]);
const imageIds = order.filter((id) => !textIds.includes(id));
for (const id of [...imageIds].reverse()) await agent('reorder_layer', { id, index: ids.length - 1 });
console.log(`post ${post.id ?? ''}: ${psd.width}×${psd.height} PSD → ${format} ${W}×${H} (scale ${s.toFixed(3)})`);
made.forEach((m) => console.log('  ' + m));
console.log('QA:', JSON.stringify((await agent('qa')).issues.map((i) => i.message)));
