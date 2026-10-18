'use client';


// What is really behind the text: render the canvas once WITHOUT any text (photos, panels, paper,
// texture stay) and read the pixels. Used by the layout report and the QA contrast check.
// The text nodes are left out of the rendered copy only, so nothing flickers on screen.

export type RGB = [number, number, number];
export interface BgPixels { data: ImageData; k: number }

// Speed: the browser parses and draws the whole SVG of the render in one go on the main thread, so it must stay small.
// - Only the fonts of letters still drawn (e.g. a seal's letter) are embedded; the text nodes are left out, so most posts need none.
// - Big embedded photos are swapped for a copy no bigger than twice the render size, in this SVG only:
//   html-to-image keeps its own full-size copy for the PNG export. The small copies are made off the main thread.
const BIG_PHOTO = 100_000; // chars of URL-encoded base64: below this, a photo is cheap enough as it is
const EMBED_START = 'data%3Aimage%2F'; // "data:image/" after encodeURIComponent
const smallCopies = new Map<string, Promise<string>>(); // key: limit + the encoded photo

async function smallCopy(encoded: string, limit: number): Promise<string> {
  const blob = await (await fetch(decodeURIComponent(encoded))).blob();
  const full = await createImageBitmap(blob);
  const f = Math.min(1, limit / Math.max(full.width, full.height));
  if (f === 1) { full.close(); return encoded; }
  const w = Math.max(1, Math.round(full.width * f)), h = Math.max(1, Math.round(full.height * f));
  full.close();
  const bmp = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d')!.drawImage(bmp, 0, 0);
  bmp.close();
  const png = await c.convertToBlob({ type: 'image/png' }); // PNG keeps the cut-out photos' transparency
  const url = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result as string); r.onerror = () => reject(r.error); r.readAsDataURL(png); });
  return encodeURIComponent(url);
}

/** The embedded images of the SVG URL as [start, end) ranges. indexOf, not a regex over the whole string: it is megabytes long. */
function embeddedRanges(svgUrl: string): [number, number][] {
  const out: [number, number][] = [];
  for (let at = svgUrl.indexOf(EMBED_START); at >= 0; at = svgUrl.indexOf(EMBED_START, at)) {
    const data = svgUrl.indexOf('base64%2C', at);
    if (data < 0) break;
    // "data:image/png;base64," — anything longer between the two is a different (not base64) URL, e.g. an inline SVG
    if (data - at > 40) { at += EMBED_START.length; continue; }
    // the base64 starts after "base64%2C" and ends at the first "%xx" that is not %2B %2F %3D, or at ' or ) (url('…'))
    let end = data + 9;
    const quote = svgUrl.indexOf("'", end), bracket = svgUrl.indexOf(')', end);
    const hardStop = Math.min(quote < 0 ? svgUrl.length : quote, bracket < 0 ? svgUrl.length : bracket);
    for (;;) {
      const pct = svgUrl.indexOf('%', end);
      if (pct < 0 || pct >= hardStop) { end = hardStop; break; }
      const code = svgUrl.slice(pct + 1, pct + 3);
      if (code !== '2B' && code !== '2F' && code !== '3D') { end = pct; break; }
      end = pct + 3;
    }
    out.push([at, end]);
    at = end;
  }
  return out;
}

async function shrinkPhotos(svgUrl: string, limit: number): Promise<string> {
  const ranges = embeddedRanges(svgUrl).filter(([a, b]) => b - a > BIG_PHOTO);
  if (!ranges.length) return svgUrl;
  const parts: string[] = [];
  let last = 0;
  for (const [a, b] of ranges) {
    const s = svgUrl.slice(a, b), key = `${limit}\u0000${s}`;
    if (!smallCopies.has(key)) {
      if (smallCopies.size > 8) smallCopies.clear(); // a handful of photos per post: keep the memory small
      smallCopies.set(key, smallCopy(s, limit).catch((e) => { console.warn('QA could not make a small copy of a photo, using the full one', e); return s; }));
    }
    parts.push(svgUrl.slice(last, a), await smallCopies.get(key)!);
    last = b;
  }
  parts.push(svgUrl.slice(last));
  return parts.join('');
}

// give the browser a turn between the steps, so each runs as its own short task
const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const leftOut = (n: Node) => n instanceof HTMLElement && (n.dataset?.editorOnly !== undefined || n.dataset?.placeholder === 'true' || n.dataset?.textInner !== undefined);

/** Elements that still draw letters in the render: text outside the text nodes, like the letter in a seal. */
function glyphHolders(canvasEl: HTMLElement): HTMLElement[] {
  const out = new Set<HTMLElement>();
  const walk = document.createTreeWalker(canvasEl, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    if (!t.nodeValue?.trim()) continue;
    let holder: HTMLElement | null = null, skip = false;
    for (let p = t.parentNode; p && p !== canvasEl.parentNode; p = p.parentNode) {
      if (leftOut(p)) { skip = true; break; }
      if (!holder && p instanceof HTMLElement) holder = p;
    }
    if (!skip && holder) out.add(holder);
  }
  return [...out];
}

export async function backgroundPixels(canvasEl: HTMLElement, W: number, H: number, k = 0.5): Promise<BgPixels> {
  const { toSvg, getFontEmbedCSS } = await import('html-to-image');
  await document.fonts?.ready;
  // embed only the fonts of the letters that are really drawn (most posts: none)
  const holders = glyphHolders(canvasEl);
  const fontEmbedCSS = holders.length ? [...new Set(await Promise.all(holders.map((h) => getFontEmbedCSS(h, { cacheBust: false }))))].join('\n') : undefined;
  const svgUrl = await toSvg(canvasEl, {
    width: W, height: H, cacheBust: false, skipFonts: !fontEmbedCSS, fontEmbedCSS,
    style: { transform: 'none', margin: '0', boxShadow: 'none', border: 'none' },
    filter: (n) => !leftOut(n),
  });
  await yieldToBrowser();
  const small = await shrinkPhotos(svgUrl, Math.ceil(2 * k * Math.max(W, H)));
  await yieldToBrowser();
  const img = new Image(); img.decoding = 'async'; img.src = small; await img.decode();
  await yieldToBrowser();
  const c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0, c.width, c.height);
  return { data: g.getImageData(0, 0, c.width, c.height), k };
}

/** Average colour of the pixels inside a box given in native px. */
export function averageUnder(px: BgPixels, b: { x: number; y: number; w: number; h: number }): RGB {
  const { data, k } = px, W = data.width, H = data.height;
  const x0 = Math.max(0, Math.floor(b.x * k)), y0 = Math.max(0, Math.floor(b.y * k));
  const x1 = Math.min(W, Math.ceil((b.x + b.w) * k)), y1 = Math.min(H, Math.ceil((b.y + b.h) * k));
  let r = 0, g = 0, bl = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * W + x) * 4; r += data.data[i]; g += data.data[i + 1]; bl += data.data[i + 2]; n++;
  }
  return n ? [r / n, g / n, bl / n] : [255, 255, 255];
}

export const toHex = (c: RGB) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
