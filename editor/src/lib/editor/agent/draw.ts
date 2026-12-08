// Turns a spoken drawing request (a ready shape, an SVG path, or point lists) into movable `path` elements.
// Coordinates the AI sends are in a 0–100 drawing box; the box is placed on the canvas at x/y/width/height (%).
import { FORMAT_DIMENSIONS, type PathElement, type PathPoint, type Post } from '../types';
import { MAX_PATH_POINTS, pathElement } from '../canvas/freehand';

type Pt = [number, number];
const STEP = 1.5; // box units between sampled points on curves

const circle = (cx: number, cy: number, r: number, n = 64): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)]);

const star = (points: number, inner: number): Pt[] =>
  Array.from({ length: points * 2 + 1 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / points, r = i % 2 ? 50 * inner : 50;
    return [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  });

/** Ready shapes, each a list of strokes in the 0–100 box. */
export const SHAPES: Record<string, () => Pt[][]> = {
  circle: () => [circle(50, 50, 50)],
  square: () => [[[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]]],
  triangle: () => [[[50, 0], [100, 100], [0, 100], [50, 0]]],
  diamond: () => [[[50, 0], [100, 50], [50, 100], [0, 50], [50, 0]]],
  star: () => [star(5, 0.42)],
  'star8': () => [star(8, 0.7)],
  hexagon: () => [Array.from({ length: 7 }, (_, i) => [50 + 50 * Math.cos(-Math.PI / 2 + (i * Math.PI) / 3), 50 + 50 * Math.sin(-Math.PI / 2 + (i * Math.PI) / 3)] as Pt)],
  heart: () => [parsePath('M50 95 C20 70 0 50 0 28 C0 10 14 0 28 0 C40 0 47 8 50 16 C53 8 60 0 72 0 C86 0 100 10 100 28 C100 50 80 70 50 95 Z')[0]],
  line: () => [[[0, 50], [100, 50]]],
  arrow: () => [[[0, 50], [100, 50]], [[75, 25], [100, 50], [75, 75]]],
  face: () => [circle(50, 50, 50), circle(33, 38, 6, 24), circle(67, 38, 6, 24), parsePath('M28 62 Q50 82 72 62')[0]],
};

const num = /-?\d*\.?\d+(?:e-?\d+)?/gi;

/** SVG path data (M L H V Q C Z, upper and lower case) → strokes of points. One stroke per subpath. */
export function parsePath(d: string): Pt[][] {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out: Pt[][] = [];
  let cur: Pt[] = [], x = 0, y = 0, sx = 0, sy = 0, cmd = '', i = 0;
  const n = () => Number(tokens[i++]);
  const curve = (pts: Pt[]) => {
    const [p0] = pts, len = pts.slice(1).reduce((s, p, k) => s + Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]), 0);
    const steps = Math.max(4, Math.ceil(len / STEP));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const at = (k: 0 | 1) => pts.length === 3
        ? (1 - t) ** 2 * p0[k] + 2 * (1 - t) * t * pts[1][k] + t * t * pts[2][k]
        : (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * pts[1][k] + 3 * (1 - t) * t * t * pts[2][k] + t ** 3 * pts[3][k];
      cur.push([at(0), at(1)]);
    }
  };
  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i])) cmd = tokens[i++];
    else if (!cmd) throw new Error('A path must start with M.');
    const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case 'M': if (cur.length > 1) out.push(cur); x = ox + n(); y = oy + n(); sx = x; sy = y; cur = [[x, y]]; cmd = rel ? 'l' : 'L'; break;
      case 'L': x = ox + n(); y = oy + n(); cur.push([x, y]); break;
      case 'H': x = ox + n(); cur.push([x, y]); break;
      case 'V': y = oy + n(); cur.push([x, y]); break;
      case 'Q': { const c: Pt = [ox + n(), oy + n()]; const e: Pt = [ox + n(), oy + n()]; curve([[x, y], c, e]); [x, y] = e; break; }
      case 'C': { const c1: Pt = [ox + n(), oy + n()]; const c2: Pt = [ox + n(), oy + n()]; const e: Pt = [ox + n(), oy + n()]; curve([[x, y], c1, c2, e]); [x, y] = e; break; }
      case 'Z': cur.push([sx, sy]); x = sx; y = sy; out.push(cur); cur = [[x, y]]; break;
      default: throw new Error(`Unsupported path command ${cmd}. Use M L H V Q C Z.`);
    }
    if (Number.isNaN(x) || Number.isNaN(y)) throw new Error('The path has a missing number.');
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

/** Keep at most MAX_PATH_POINTS per stroke by skipping evenly. */
function thin(pts: Pt[]): Pt[] {
  if (pts.length <= MAX_PATH_POINTS) return pts;
  const every = pts.length / (MAX_PATH_POINTS - 1);
  return [...Array.from({ length: MAX_PATH_POINTS - 1 }, (_, k) => pts[Math.floor(k * every)]), pts[pts.length - 1]];
}

export interface DrawArgs {
  shape?: string; svg?: string; strokes?: Pt[][];
  x?: number; y?: number; width?: number; height?: number; color?: string; thickness?: number;
}

/** Build the path elements for a draw request; nothing is added to the post here. */
export function drawElements(post: Post, a: DrawArgs): PathElement[] {
  let strokes: Pt[][];
  if (a.shape) {
    const make = SHAPES[a.shape];
    if (!make) throw new Error(`Unknown shape ${a.shape}. Shapes: ${Object.keys(SHAPES).join(', ')}. Or send svg.`);
    strokes = make();
  } else if (a.svg) strokes = parsePath(String(a.svg));
  else if (Array.isArray(a.strokes)) strokes = a.strokes;
  else throw new Error('Give shape, svg (path data in a 0–100 box) or strokes ([[[x,y],…],…]).');
  strokes = strokes.filter((s) => Array.isArray(s) && s.length > 1);
  if (!strokes.length) throw new Error('Nothing to draw: every stroke needs 2 or more points.');
  const { w, h } = FORMAT_DIMENSIONS[post.format];
  const width = Number(a.width ?? 40);
  // a square box on the real canvas unless a height is given, so a circle stays round on a tall post
  const height = Number(a.height ?? (width * w) / h);
  const left = Number(a.x ?? 50) - width / 2, top = Number(a.y ?? 50) - height / 2;
  const color = a.color || post.palette.ink;
  const thickness = Math.max(1, Math.min(60, Number(a.thickness ?? 6)));
  const z = Math.max(0, ...post.elements.map((e) => e.zIndex));
  return strokes.map((s, k) => {
    const pts = thin(s).map(([px, py]) => [left + (Number(px) / 100) * width, top + (Number(py) / 100) * height] as PathPoint);
    if (pts.some(([px, py]) => !Number.isFinite(px) || !Number.isFinite(py))) throw new Error('A point is not a number.');
    const el = pathElement(post, pts);
    if (!el) throw new Error('A stroke needs 2 or more points.');
    return { ...el, color, thickness, zIndex: z + 1 + k, name: a.shape ? `${a.shape}${strokes.length > 1 ? ' ' + (k + 1) : ''}` : 'drawing' };
  });
}
