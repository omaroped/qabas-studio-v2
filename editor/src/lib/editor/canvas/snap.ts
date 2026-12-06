import { AnyElement, CanvasGuide } from '../types';

// Snapping for move and resize. All values are % of the canvas.
export interface Guides { h: number[]; v: number[] }

const SNAP_PCT = 1.2; // snap when within 1.2% of a target

/** Canvas edges, centre, safe margins, and every other element's edges and centre. */
export function snapTargets(others: AnyElement[], safeSidePct: number, guides: CanvasGuide[] = []) {
  const x = new Set<number>([0, 50, 100, safeSidePct, 100 - safeSidePct]);
  const y = new Set<number>([0, 50, 100]);
  for (const o of others) {
    if (o.hidden) continue;
    x.add(o.x); x.add(o.x - o.width / 2); x.add(o.x + o.width / 2);
    y.add(o.y); y.add(o.y - o.height / 2); y.add(o.y + o.height / 2);
  }
  for (const guide of guides) (guide.axis === 'x' ? x : y).add(guide.at);
  return { x: [...x], y: [...y] };
}

/** Closest target within SNAP_PCT, or null. */
export function snapValue(v: number, targets: number[]): number | null {
  let best: number | null = null, dist = SNAP_PCT;
  for (const t of targets) { const d = Math.abs(v - t); if (d < dist) { dist = d; best = t; } }
  return best;
}

/** Snap a moving box: try its centre, start edge and end edge; returns the new centre and the guide line. */
export function snapBox(center: number, size: number, targets: number[]): { center: number; guide: number | null } {
  let best: { center: number; guide: number; d: number } | null = null;
  for (const [off, pos] of [[0, center], [-size / 2, center - size / 2], [size / 2, center + size / 2]] as const) {
    const t = snapValue(pos, targets);
    if (t != null) { const d = Math.abs(t - pos); if (!best || d < best.d) best = { center: t - off, guide: t, d }; }
  }
  return best ? { center: best.center, guide: best.guide } : { center, guide: null };
}
