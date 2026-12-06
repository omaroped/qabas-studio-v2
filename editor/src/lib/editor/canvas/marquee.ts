import type { AnyElement } from '../types';

/** A box-select rectangle in canvas percent (0–100 on both axes). */
export type Marquee = { x0: number; y0: number; x1: number; y1: number };

type Pt = { x: number; y: number };

/** The four corners of an element's box, rotation included, in native canvas px (w × h canvas). */
export function elementCorners(el: AnyElement, w: number, h: number): Pt[] {
  const cx = (el.x / 100) * w, cy = (el.y / 100) * h, hw = (el.width / 200) * w, hh = (Math.max(el.height, 1) / 200) * h;
  const th = ((el.rotation || 0) * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c }));
}

/** Is the canvas point (percent) inside the element's rotated box? */
export function pointInElement(el: AnyElement, px: number, py: number, w: number, h: number): boolean {
  const th = (-(el.rotation || 0) * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  const dx = ((px - el.x) / 100) * w, dy = ((py - el.y) / 100) * h;
  const lx = dx * c - dy * s, ly = dx * s + dy * c; // the point in the element's own axes
  return Math.abs(lx) <= (el.width / 200) * w && Math.abs(ly) <= (Math.max(el.height, 1) / 200) * h;
}

// two convex quads overlap unless one of their edge directions separates them (separating axis test)
const overlaps = (a: Pt[], b: Pt[]) => [a, b].every((poly) => poly.every((p, i) => {
  const q = poly[(i + 1) % poly.length], nx = q.y - p.y, ny = p.x - q.x;
  const pa = a.map((v) => v.x * nx + v.y * ny), pb = b.map((v) => v.x * nx + v.y * ny);
  return Math.max(...pa) > Math.min(...pb) && Math.max(...pb) > Math.min(...pa);
}));

/**
 * The elements a box-select rectangle picks: every visible, unlocked element whose (rotated) box it touches,
 * front-most last (that one becomes the primary). An element that covers the whole rectangle
 * (a backdrop or panel the drag started on) is left out, or every drag would grab the background.
 * w × h: the canvas size in native px, so rotated boxes keep their real shape on a non-square canvas.
 */
export function elementsInMarquee(elements: AnyElement[], m: Marquee, w = 100, h = 100): string[] {
  const l = Math.min(m.x0, m.x1), r = Math.max(m.x0, m.x1), t = Math.min(m.y0, m.y1), b = Math.max(m.y0, m.y1);
  const box: Pt[] = [[l, t], [r, t], [r, b], [l, b]].map(([x, y]) => ({ x: (x / 100) * w, y: (y / 100) * h }));
  return elements
    .filter((el) => !el.hidden && !el.locked)
    .filter((el) => {
      const touches = overlaps(elementCorners(el, w, h), box);
      const covers = [[l, t], [r, t], [r, b], [l, b]].every(([x, y]) => pointInElement(el, x, y, w, h));
      return touches && !covers;
    })
    .sort((a, b) => a.zIndex - b.zIndex)
    .map((el) => el.id);
}
