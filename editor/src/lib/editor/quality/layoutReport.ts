'use client';

import { AnyElement, FORMAT_DIMENSIONS, Post, TextElement } from '../types';
import { SAFE, elementName } from './qa';
import { stripMarkers } from '../text/markers';
import { backgroundPixels, averageUnder, RGB, toHex as hex } from '../canvas/bgPixels';

// ── Layout report: MEASURE the design, don't guess it ──────────────────────
// Idea and report shape adapted from GLM's design-brain build (layoutReport.ts), with its bugs fixed:
//  - text is measured by its ink (the rendered lines), not by the element box;
//  - font size is read from the live text node (auto-fit included);
//  - contrast is taken against the pixels really behind the text (photo, panel, paper), found by
//    rendering the post once with every text hidden and sampling under each line;
//  - background photos, frames and bands are "decorative": they don't count as content, can't be the hero,
//    and don't fill the "empty space";
//  - empty space is the true union of content boxes (a grid), not a sum of areas;
//  - safe zones are the studio's own (qa.ts SAFE), which match Instagram's real crop.
// Every number is in native pixels of the post (1080 wide) and in % of the canvas.

interface MeasuredElement {
  id: string;
  name: string;
  type: AnyElement['type'];
  role: string;
  decorative: boolean;
  box: { x: number; y: number; w: number; h: number };            // native px (ink box for text)
  boxPct: { x: number; y: number; w: number; h: number };         // % of canvas
  edges: { top: number; right: number; bottom: number; left: number }; // px to each canvas edge
  neighbours: Partial<Record<'top' | 'right' | 'bottom' | 'left', { id: string; gap: number }>>; // px gap to nearest content element
  fontSizePx?: number;
  lines?: number;
  textColor?: string;       // effective colour after opacity (hex)
  backgroundColor?: string; // average of the pixels behind the text (hex)
  contrast?: number;        // WCAG ratio text vs what is really behind it
  visualWeight: number;     // ink area % × contrast/21  (area × contrast, not darkness)
}

interface LayoutReport {
  post: { id: string; format: string; styleId: string; width: number; height: number };
  elements: MeasuredElement[];
  emptySpacePct: number;
  balance: { x: number; y: number };   // visual-weight centre, % of canvas
  hero: { id: string; name: string; share: number } | null; // share = hero weight / total weight
  alignment: { kind: 'center-x' | 'left' | 'right' | 'center-y'; at: number; ids: string[] }[];
  typeScale: { larger: string; smaller: string; ratio: number }[];
  safeZone: { id: string; name: string; where: string }[];
}

const TEXT_TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
const DECORATIVE_ROLES = new Set(['background', 'frame', 'band']);
const r2 = (n: number) => Math.round(n * 100) / 100;

function lum([r, g, b]: RGB) {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const wcag = (a: RGB, b: RGB) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
function parseCss(c: string): { rgb: RGB; a: number } | null {
  const m = /rgba?\(([^)]+)\)/.exec(c);
  if (!m) return null;
  const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return { rgb: [p[0], p[1], p[2]], a: p.length > 3 ? p[3] : 1 };
}

function isDecorative(el: AnyElement): boolean {
  if (el.role && DECORATIVE_ROLES.has(el.role)) return true;
  if (TEXT_TYPES.has(el.type)) return !stripMarkers((el as TextElement).text).trim(); // empty boxed panels
  return el.type === 'image' && el.width >= 95 && el.height >= 95;                    // full-bleed photo
}

export async function measureLayout(post: Post, canvasEl: HTMLElement): Promise<LayoutReport> {
  const { w: W, h: H } = FORMAT_DIMENSIONS[post.format];
  const cRect = canvasEl.getBoundingClientRect();
  const scale = cRect.width / W || 1;
  const toNative = (r: DOMRect) => ({ x: (r.left - cRect.left) / scale, y: (r.top - cRect.top) / scale, w: r.width / scale, h: r.height / scale });
  const px = await backgroundPixels(canvasEl, W, H, 0.5);

  const out: MeasuredElement[] = [];
  for (const el of post.elements) {
    if (el.hidden) continue;
    const node = canvasEl.querySelector(`[data-el-id="${el.id}"]`) as HTMLElement | null;
    if (!node) continue;
    const decorative = isDecorative(el);
    let box = toNative(node.getBoundingClientRect());
    const m: Partial<MeasuredElement> = {};
    const inner = node.querySelector('[data-text-inner]') as HTMLElement | null;
    if (TEXT_TYPES.has(el.type) && inner && !decorative) {
      const range = document.createRange(); range.selectNodeContents(inner);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      const all = range.getBoundingClientRect();
      if (all.width > 0) box = toNative(all);
      const cs = getComputedStyle(inner);
      m.fontSizePx = r2(parseFloat(cs.fontSize)); // canvas is scaled by a transform, so computed px are already native
      // lines: cluster the rendered line boxes by their middle (tashkeel makes boxes of one line differ a little)
      const mids = rects.map((r) => (r.top + r.bottom) / 2 / scale).sort((a, b) => a - b);
      m.lines = mids.reduce((n, v, i) => n + (i === 0 || v - mids[i - 1] > 0.5 * m.fontSizePx! ? 1 : 0), 0);
      const col = parseCss(cs.color), bg = averageUnder(px, box);
      if (col) {
        const a = col.a * el.opacity; // what the eye sees: text blended over what is behind it
        const eff: RGB = [0, 1, 2].map((i) => col.rgb[i] * a + bg[i] * (1 - a)) as RGB;
        m.textColor = hex(eff); m.backgroundColor = hex(bg); m.contrast = r2(wcag(eff, bg));
      }
    } else if (el.type === 'image' && !decorative) {
      const bg: RGB = parseCss(getComputedStyle(canvasEl).backgroundColor)?.rgb ?? [255, 255, 255];
      m.contrast = r2(wcag(averageUnder(px, box), bg)); // photo against the paper around it
    }
    const area = (box.w * box.h) / (W * H) * 100;
    out.push({
      id: el.id, name: elementName(el), type: el.type, role: el.role ?? el.type, decorative,
      box: { x: r2(box.x), y: r2(box.y), w: r2(box.w), h: r2(box.h) },
      boxPct: { x: r2(box.x / W * 100), y: r2(box.y / H * 100), w: r2(box.w / W * 100), h: r2(box.h / H * 100) },
      edges: { top: r2(box.y), right: r2(W - box.x - box.w), bottom: r2(H - box.y - box.h), left: r2(box.x) },
      neighbours: {},
      visualWeight: decorative ? 0 : r2(area * ((m.contrast ?? (el.type === 'rule' || el.type === 'dots' ? 1 : 3)) / 21)),
      ...m,
    });
  }
  const content = out.filter((e) => !e.decorative);

  // nearest content neighbour on each side (gap in px; only elements that overlap on the other axis)
  for (const a of content) for (const b of content) {
    if (a === b) continue;
    const ox = Math.min(a.box.x + a.box.w, b.box.x + b.box.w) - Math.max(a.box.x, b.box.x);
    const oy = Math.min(a.box.y + a.box.h, b.box.y + b.box.h) - Math.max(a.box.y, b.box.y);
    const cand: [keyof MeasuredElement['neighbours'], number][] = [];
    if (ox > 0) { cand.push(['top', a.box.y - (b.box.y + b.box.h)]); cand.push(['bottom', b.box.y - (a.box.y + a.box.h)]); }
    if (oy > 0) { cand.push(['left', a.box.x - (b.box.x + b.box.w)]); cand.push(['right', b.box.x - (a.box.x + a.box.w)]); }
    for (const [side, gap] of cand) if (gap >= 0 && (!a.neighbours[side] || gap < a.neighbours[side]!.gap)) a.neighbours[side] = { id: b.id, gap: r2(gap) };
  }

  // empty space: union of content boxes on a 4px grid
  const G = 4, cols = Math.ceil(W / G), rows = Math.ceil(H / G), filled = new Uint8Array(cols * rows);
  for (const e of content) {
    for (let y = Math.max(0, Math.floor(e.box.y / G)); y < Math.min(rows, Math.ceil((e.box.y + e.box.h) / G)); y++)
      for (let x = Math.max(0, Math.floor(e.box.x / G)); x < Math.min(cols, Math.ceil((e.box.x + e.box.w) / G)); x++) filled[y * cols + x] = 1;
  }
  const emptySpacePct = r2(100 - (filled.reduce((s, v) => s + v, 0) / filled.length) * 100);

  const total = content.reduce((s, e) => s + e.visualWeight, 0) || 1;
  const balance = {
    x: r2(content.reduce((s, e) => s + (e.boxPct.x + e.boxPct.w / 2) * e.visualWeight, 0) / total),
    y: r2(content.reduce((s, e) => s + (e.boxPct.y + e.boxPct.h / 2) * e.visualWeight, 0) / total),
  };
  const heroEl = [...content].sort((a, b) => b.visualWeight - a.visualWeight)[0];
  const hero = heroEl ? { id: heroEl.id, name: heroEl.name, share: r2(heroEl.visualWeight / total) } : null;

  // alignment lines shared by 2+ content elements (within 0.5% of the canvas)
  const alignment: LayoutReport['alignment'] = [];
  const cluster = (kind: LayoutReport['alignment'][number]['kind'], vals: { id: string; v: number }[]) => {
    const s = [...vals].sort((a, b) => a.v - b.v);
    let g: typeof s = [];
    const flush = () => { if (g.length >= 2) alignment.push({ kind, at: r2(g.reduce((t, x) => t + x.v, 0) / g.length), ids: g.map((x) => x.id) }); };
    for (const x of s) { if (g.length && x.v - g[g.length - 1].v > 0.5) { flush(); g = []; } g.push(x); }
    flush();
  };
  cluster('center-x', content.map((e) => ({ id: e.id, v: e.boxPct.x + e.boxPct.w / 2 })));
  cluster('left', content.map((e) => ({ id: e.id, v: e.boxPct.x })));
  cluster('right', content.map((e) => ({ id: e.id, v: e.boxPct.x + e.boxPct.w })));
  cluster('center-y', content.map((e) => ({ id: e.id, v: e.boxPct.y + e.boxPct.h / 2 })));

  // type scale: largest font per role, ratio between consecutive sizes
  const byRole = new Map<string, number>();
  for (const e of content) if (e.fontSizePx) byRole.set(e.role, Math.max(byRole.get(e.role) ?? 0, e.fontSizePx));
  const sizes = [...byRole.entries()].sort((a, b) => b[1] - a[1]);
  const typeScale = sizes.slice(1).map(([role, size], i) => ({ larger: sizes[i][0], smaller: role, ratio: r2(sizes[i][1] / size) }));

  const safe = SAFE[post.format];
  const safeZone = content.filter((e) => TEXT_TYPES.has(e.type)).flatMap((e) => {
    const where = e.box.y < safe.top ? 'top' : e.box.y + e.box.h > H - safe.bottom ? 'bottom' : e.box.x < safe.side || e.box.x + e.box.w > W - safe.side ? 'side' : '';
    return where ? [{ id: e.id, name: e.name, where }] : [];
  });

  return { post: { id: post.id, format: post.format, styleId: post.styleId, width: W, height: H }, elements: out, emptySpacePct, balance, hero, alignment, typeScale, safeZone };
}
