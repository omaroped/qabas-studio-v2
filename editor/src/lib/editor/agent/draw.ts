// Turns a drawing request from the assistant (a ready shape, SVG path data, or several coloured parts) into ONE
// movable vector element. Everything runs in the browser: no files, no build step, no server.
// The AI draws in a 0–100 box; the box is placed on the canvas (centre + width in %), next to another element, or
// at a named spot. The finished element hugs the ink, so aligning and spacing it behaves like any other element.
import { uid } from '../elements';
import { FORMAT_DIMENSIONS, type AnyElement, type Palette, type PathElement, type PathPart, type Post } from '../types';

type Seg = { c: 'M' | 'L' | 'C' | 'Q' | 'Z'; v: number[] };
export const MAX_PARTS = 64, MAX_PATH_CHARS = 20000;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** An SVG arc as cubic curves (the standard endpoint-to-centre conversion). */
function arc(x1: number, y1: number, rx: number, ry: number, phiDeg: number, large: boolean, sweep: boolean, x2: number, y2: number): Seg[] {
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [{ c: 'L', v: [x2, y2] }];
  rx = Math.abs(rx); ry = Math.abs(ry);
  const phi = (phiDeg * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy;
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp, den = rx * rx * yp * yp + ry * ry * xp * xp;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (k * rx * yp) / ry, cyp = (-k * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number) => Math.atan2(uy, ux);
  const t1 = ang((xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((-xp - cxp) / rx, (-yp - cyp) / ry) - t1;
  if (sweep && dt < 0) dt += 2 * Math.PI; else if (!sweep && dt > 0) dt -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2))), step = dt / n, h = (4 / 3) * Math.tan(step / 4);
  const at = (t: number): [number, number, number, number] => {
    const ct = Math.cos(t), st = Math.sin(t);
    return [cx + rx * ct * cos - ry * st * sin, cy + rx * ct * sin + ry * st * cos, -rx * st * cos - ry * ct * sin, -rx * st * sin + ry * ct * cos];
  };
  const out: Seg[] = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay, adx, ady] = at(t1 + i * step), [bx, by, bdx, bdy] = at(t1 + (i + 1) * step);
    out.push({ c: 'C', v: [ax + h * adx, ay + h * ady, bx - h * bdx, by - h * bdy, bx, by] });
  }
  return out;
}

/** Any SVG path data (M L H V C S Q T A Z, absolute or relative) → absolute M L C Q Z segments. */
export function parsePath(d: string): Seg[] {
  const tokens = String(d).match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out: Seg[] = [];
  let x = 0, y = 0, sx = 0, sy = 0, cmd = '', i = 0, lastC: [number, number] | null = null, lastQ: [number, number] | null = null;
  const n = () => { if (i >= tokens.length || /[A-Za-z]/.test(tokens[i])) throw new Error('The path has a missing number.'); return Number(tokens[i++]); };
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++];
    else if (!cmd) throw new Error('A path must start with M.');
    const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0, C = cmd.toUpperCase();
    let c: [number, number] | null = null, q: [number, number] | null = null;
    switch (C) {
      case 'M': x = ox + n(); y = oy + n(); sx = x; sy = y; out.push({ c: 'M', v: [x, y] }); cmd = rel ? 'l' : 'L'; break;
      case 'L': x = ox + n(); y = oy + n(); out.push({ c: 'L', v: [x, y] }); break;
      case 'H': x = ox + n(); out.push({ c: 'L', v: [x, y] }); break;
      case 'V': y = oy + n(); out.push({ c: 'L', v: [x, y] }); break;
      case 'C': case 'S': {
        const c1: [number, number] = C === 'C' ? [ox + n(), oy + n()] : lastC ? [2 * x - lastC[0], 2 * y - lastC[1]] : [x, y];
        c = [ox + n(), oy + n()]; const ex = ox + n(), ey = oy + n();
        out.push({ c: 'C', v: [...c1, ...c, ex, ey] }); x = ex; y = ey; break;
      }
      case 'Q': case 'T': {
        q = C === 'Q' ? [ox + n(), oy + n()] : lastQ ? [2 * x - lastQ[0], 2 * y - lastQ[1]] : [x, y];
        const ex = ox + n(), ey = oy + n();
        out.push({ c: 'Q', v: [...q, ex, ey] }); x = ex; y = ey; break;
      }
      case 'A': {
        const rx = n(), ry = n(), phi = n(), large = n() !== 0, sweep = n() !== 0, ex = ox + n(), ey = oy + n();
        out.push(...arc(x, y, rx, ry, phi, large, sweep, ex, ey)); x = ex; y = ey; break;
      }
      case 'Z': out.push({ c: 'Z', v: [] }); x = sx; y = sy; break;
      default: throw new Error(`Unsupported path command ${cmd}. Use M L H V C S Q T A Z.`);
    }
    lastC = c; lastQ = q;
  }
  if (out.some((s) => s.v.some((v) => !Number.isFinite(v)))) throw new Error('The path has a number that is not valid.');
  if (!out.some((s) => s.c !== 'M' && s.c !== 'Z')) throw new Error('Nothing to draw: the path has no lines.');
  return out;
}

const write = (segs: Seg[], fx: (x: number) => number, fy: (y: number) => number) =>
  segs.map((s) => s.c + s.v.map((v, k) => r2(k % 2 ? fy(v) : fx(v))).join(' ')).join('');

/** Scale stored path data (absolute M L C Q Z in a 0–100 box) to real pixels, so line width stays even. */
export function scalePath(d: string, sx: number, sy: number): string {
  let k = 0;
  return d.replace(/[MLCQZ]|-?\d*\.?\d+/g, (t) => (/[MLCQZ]/.test(t) ? ((k = 0), t) : String(r2(Number(t) * (k++ % 2 ? sy : sx)))));
}

const poly = (n: number, turn = -90) => `M${Array.from({ length: n }, (_, i) => {
  const a = ((turn + (i * 360) / n) * Math.PI) / 180; return `${r2(50 + 50 * Math.cos(a))} ${r2(50 + 50 * Math.sin(a))}`;
}).join('L')}Z`;
const starPath = (points: number, inner: number) => `M${Array.from({ length: points * 2 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / points, r = i % 2 ? 50 * inner : 50; return `${r2(50 + r * Math.cos(a))} ${r2(50 + r * Math.sin(a))}`;
}).join('L')}Z`;
const ring = (cx: number, cy: number, r: number) => `M${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}Z`;

type RawPart = { d: string; fill?: string; stroke?: string; thickness?: number };
/** Ready shapes in the 0–100 box. `ink` marks parts that are filled with the line colour (eyes, dots). */
export const SHAPES: Record<string, (RawPart & { ink?: boolean })[]> = {
  circle: [{ d: ring(50, 50, 50) }],
  square: [{ d: 'M0 0H100V100H0Z' }],
  rounded: [{ d: 'M16 0H84A16 16 0 0 1 100 16V84A16 16 0 0 1 84 100H16A16 16 0 0 1 0 84V16A16 16 0 0 1 16 0Z' }],
  frame: [{ d: 'M6 0H94A6 6 0 0 1 100 6V94A6 6 0 0 1 94 100H6A6 6 0 0 1 0 94V6A6 6 0 0 1 6 0Z' }],
  triangle: [{ d: 'M50 0L100 100H0Z' }],
  diamond: [{ d: 'M50 0L100 50L50 100L0 50Z' }],
  pentagon: [{ d: poly(5) }], hexagon: [{ d: poly(6) }], octagon: [{ d: poly(8, -67.5) }],
  star: [{ d: starPath(5, 0.42) }],
  star8: [{ d: starPath(8, 0.72) }],
  heart: [{ d: 'M50 95C20 70 0 50 0 28C0 10 14 0 28 0C40 0 47 8 50 16C53 8 60 0 72 0C86 0 100 10 100 28C100 50 80 70 50 95Z' }],
  crescent: [{ d: 'M70 4A48 48 0 1 0 70 96A38 38 0 1 1 70 4Z' }],
  drop: [{ d: 'M50 0C70 30 88 48 88 66A38 34 0 0 1 12 66C12 48 30 30 50 0Z' }],
  flame: [{ d: 'M52 0C58 22 84 36 84 64A34 36 0 0 1 16 64C16 48 26 40 32 28C36 40 42 44 46 44C40 28 44 12 52 0Z' }],
  line: [{ d: 'M0 50H100' }],
  arrow: [{ d: 'M0 50H100M72 26L100 50L72 74' }],
  check: [{ d: 'M4 54L36 86L96 14' }],
  cross: [{ d: 'M8 8L92 92M92 8L8 92' }],
  face: [{ d: ring(50, 50, 50) }, { d: ring(33, 38, 6), ink: true }, { d: ring(67, 38, 6), ink: true }, { d: 'M28 62Q50 84 72 62' }],
};

/** A colour the AI gave: a palette name (ink, accent, muted, paper, panel, highlight), "none", or any CSS colour. */
function colour(v: unknown, palette: Palette, fallback?: string): string | undefined {
  if (v == null || v === '') return fallback;
  const s = String(v).trim();
  if (s === 'none' || s === 'transparent') return 'none';
  const named = (palette as unknown as Record<string, string | undefined>)[s];
  if (named) return named;
  if (!/^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\)|hsla?\([\d\s.,%/deg]+\)|[a-z]{3,20})$/i.test(s)) throw new Error(`Colour "${s}" is not valid. Use a palette name (ink, accent, muted, paper) or a hex colour like #04EFAF.`);
  return s;
}

export interface DrawArgs {
  shape?: string; svg?: string; strokes?: [number, number][][]; parts?: (RawPart & { shape?: string; svg?: string })[];
  fill?: string; color?: string; thickness?: number; name?: string; rotation?: number; opacity?: number;
  x?: number; y?: number; width?: number; height?: number;
  place?: 'above' | 'below' | 'left' | 'right' | 'around' | 'behind' | 'on'; gap?: number; anchor?: string;
}

const ANCHORS: Record<string, [number, number]> = {
  'top-left': [0, 0], top: [0.5, 0], 'top-right': [1, 0], left: [0, 0.5], center: [0.5, 0.5], right: [1, 0.5],
  'bottom-left': [0, 1], bottom: [0.5, 1], 'bottom-right': [1, 1],
};
const PLACES = ['above', 'below', 'left', 'right', 'around', 'behind', 'on'];
const EDGE_PX = 50; // the studio's safe margin from the canvas edge

/** The box (centre + size, canvas %) the 0–100 drawing box lands in, and where it sits in the layer order. */
function placeBox(post: Post, a: DrawArgs, near: AnyElement | null) {
  const { w, h } = FORMAT_DIMENSIONS[post.format];
  const top = Math.max(0, ...post.elements.map((e) => e.zIndex)) + 1;
  const num = (v: unknown, name: string) => { const n = Number(v); if (!Number.isFinite(n)) throw new Error(`${name} must be a number.`); return n; };
  const square = (width: number) => (width * w) / h; // same pixels tall as wide, so a circle stays round on a tall post
  if (near) {
    const place = a.place ?? 'below';
    if (!PLACES.includes(place)) throw new Error(`place: ${PLACES.join(' | ')}.`);
    const gx = (num(a.gap ?? 24, 'gap') / w) * 100, gy = (num(a.gap ?? 24, 'gap') / h) * 100;
    if (place === 'around') return { x: near.x, y: near.y, width: near.width + 2 * gx, height: near.height + 2 * gy, z: near.zIndex - 1, stretch: true };
    const width = a.width != null ? num(a.width, 'width') : place === 'behind' ? near.width * 1.2 : 12;
    const height = a.height != null ? num(a.height, 'height') : square(width);
    if (place === 'behind' || place === 'on') return { x: near.x, y: near.y, width, height, z: place === 'on' ? top : near.zIndex - 1, stretch: false };
    const x = place === 'left' ? near.x - near.width / 2 - gx - width / 2 : place === 'right' ? near.x + near.width / 2 + gx + width / 2 : near.x;
    const y = place === 'above' ? near.y - near.height / 2 - gy - height / 2 : place === 'below' ? near.y + near.height / 2 + gy + height / 2 : near.y;
    return { x, y, width, height, z: top, stretch: false };
  }
  const width = num(a.width ?? 40, 'width'), height = a.height != null ? num(a.height, 'height') : square(width);
  if (a.anchor) {
    const at = ANCHORS[a.anchor];
    if (!at) throw new Error(`anchor: ${Object.keys(ANCHORS).join(' | ')}.`);
    const mx = (EDGE_PX / w) * 100, my = (EDGE_PX / h) * 100;
    return { x: mx + width / 2 + at[0] * (100 - 2 * mx - width), y: my + height / 2 + at[1] * (100 - 2 * my - height), width, height, z: top, stretch: false };
  }
  return { x: num(a.x ?? 50, 'x'), y: num(a.y ?? 50, 'y'), width, height, z: top, stretch: a.height != null };
}

/** Build the vector element for a draw request; nothing is added to the post here. */
export function drawElement(post: Post, a: DrawArgs, near: AnyElement | null = null): PathElement {
  const pal = post.palette;
  const stroke = colour(a.color, pal, pal.ink)!, fill = colour(a.fill, pal);
  const thickness = Math.max(0, Math.min(120, Number(a.thickness ?? 6)));
  if (!Number.isFinite(thickness)) throw new Error('thickness must be a number.');
  const raw: (RawPart & { ink?: boolean })[] = [];
  const fromShape = (name: string, over: RawPart | null) => {
    const list = SHAPES[name];
    if (!list) throw new Error(`Unknown shape ${name}. Shapes: ${Object.keys(SHAPES).join(', ')}. For anything else send svg or parts.`);
    for (const p of list) raw.push({ ...p, ...(over ? { fill: over.fill, stroke: over.stroke, thickness: over.thickness } : {}) });
  };
  if (Array.isArray(a.parts) && a.parts.length) for (const p of a.parts) {
    if (!p || typeof p !== 'object') throw new Error('Each part is { d | shape, fill?, stroke?, thickness? }.');
    if (p.shape) fromShape(String(p.shape), p);
    else if (p.d || p.svg) raw.push({ d: String(p.d ?? p.svg), fill: p.fill, stroke: p.stroke, thickness: p.thickness });
    else throw new Error('Each part needs d (SVG path data) or shape.');
  }
  else if (a.shape) fromShape(String(a.shape), null);
  else if (a.svg) raw.push({ d: String(a.svg) });
  else if (Array.isArray(a.strokes)) for (const s of a.strokes) { if (Array.isArray(s) && s.length > 1) raw.push({ d: 'M' + s.map((p) => `${Number(p[0])} ${Number(p[1])}`).join('L') }); }
  if (!raw.length) throw new Error('Give shape, svg (path data in a 0–100 box) or parts ([{ d, fill?, stroke?, thickness? }, …]).');
  if (raw.length > MAX_PARTS) throw new Error(`A drawing has at most ${MAX_PARTS} parts.`);

  const parsed = raw.map((p) => ({ p, segs: parsePath(p.d) }));
  const xs = parsed.flatMap(({ segs }) => segs.flatMap((s) => s.v.filter((_, k) => k % 2 === 0)));
  const ys = parsed.flatMap(({ segs }) => segs.flatMap((s) => s.v.filter((_, k) => k % 2 === 1)));
  const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
  const bw = bx1 - bx0, bh = by1 - by0;
  const box = placeBox(post, a, near);
  const { w, h } = FORMAT_DIMENSIONS[post.format];
  // the element hugs the ink: a frame "around" something fills its whole box, anything else keeps its own proportions
  const width = Math.max(100 / w, box.stretch ? box.width : (bw / 100) * box.width);
  const height = Math.max(100 / h, box.stretch ? box.height : (bh / 100) * box.height);
  const x = box.stretch ? box.x : box.x - box.width / 2 + ((bx0 + bw / 2) / 100) * box.width;
  const y = box.stretch ? box.y : box.y - box.height / 2 + ((by0 + bh / 2) / 100) * box.height;
  const parts: PathPart[] = parsed.map(({ p, segs }) => {
    const d = write(segs, (v) => (bw ? ((v - bx0) / bw) * 100 : 50), (v) => (bh ? ((v - by0) / bh) * 100 : 50));
    if (d.length > MAX_PATH_CHARS) throw new Error('One part of the drawing is too detailed. Use fewer points or split it into parts.');
    const partFill = colour(p.fill, pal, p.ink ? stroke : d.endsWith('Z') ? fill : undefined), partStroke = colour(p.stroke, pal);
    const t = p.thickness == null ? undefined : Math.max(0, Math.min(120, Number(p.thickness)));
    if (t !== undefined && !Number.isFinite(t)) throw new Error('A part thickness must be a number.');
    return { d, ...(partFill && partFill !== 'none' ? { fill: partFill } : {}), ...(partStroke ? { stroke: partStroke } : {}), ...(t !== undefined ? { thickness: t } : {}) };
  });
  const rotation = Number(a.rotation ?? 0), opacity = Math.max(0, Math.min(1, Number(a.opacity ?? 1)));
  if (!Number.isFinite(rotation) || !Number.isFinite(opacity)) throw new Error('rotation and opacity must be numbers.');
  return {
    id: uid(), type: 'path', x: r2(x), y: r2(y), width: r2(width), height: r2(height), rotation, opacity, zIndex: box.z,
    color: stroke, thickness: Math.max(0.01, thickness), points: [[0, 0], [100, 100]], parts,
    name: String(a.name || a.shape || 'drawing').slice(0, 60),
  };
}

/** The same drawing in new colours: `fill` goes to every closed part, "none" clears it. */
export function recolour(el: PathElement, palette: Palette, a: { color?: string; fill?: string }): Partial<PathElement> {
  const patch: Partial<PathElement> = {};
  const stroke = colour(a.color, palette), fill = colour(a.fill, palette);
  const old = el.color;
  if (stroke && stroke !== 'none') patch.color = stroke;
  if ((stroke || fill) && el.parts) patch.parts = el.parts.map((p) => {
    const next = { ...p };
    // dots drawn in the line colour (eyes) follow the line colour
    if (stroke && stroke !== 'none' && p.fill === old && !p.stroke) next.fill = stroke;
    else if (fill && p.d.endsWith('Z') && p.fill !== old) { if (fill === 'none') delete next.fill; else next.fill = fill; }
    return next;
  });
  return patch;
}
