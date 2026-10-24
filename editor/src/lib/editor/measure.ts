import { Gap } from './gaps';

/** A box in % of the canvas: left, top, right, bottom. */
export interface Edges { l: number; t: number; r: number; b: number }

// one axis: the gap between two spans when they are apart, else the inner offsets (one lies inside the other)
function spans(a0: number, a1: number, b0: number, b1: number): [number, number][] {
  if (a1 <= b0) return [[a1, b0]];
  if (b1 <= a0) return [[b1, a0]];
  const out: [number, number][] = [];
  if (a0 > b0) out.push([b0, a0]);
  if (a1 < b1) out.push([a1, b1]);
  return out;
}

/** Distances from the selected box A to a box B (another element or the whole post), as the drag-gap labels. */
export function measureBetween(a: Edges, b: Edges, canvasW: number, canvasH: number): Gap[] {
  const gaps: Gap[] = [];
  const midY = (Math.max(a.t, b.t) + Math.min(a.b, b.b)) / 2, aMidY = (a.t + a.b) / 2;
  const midX = (Math.max(a.l, b.l) + Math.min(a.r, b.r)) / 2, aMidX = (a.l + a.r) / 2;
  const overlapY = Math.min(a.b, b.b) > Math.max(a.t, b.t), overlapX = Math.min(a.r, b.r) > Math.max(a.l, b.l);
  for (const [from, to] of spans(a.l, a.r, b.l, b.r)) {
    const px = Math.round(((to - from) / 100) * canvasW);
    if (px > 0) gaps.push({ axis: 'x', from, to, at: overlapY ? midY : aMidY, px });
  }
  for (const [from, to] of spans(a.t, a.b, b.t, b.b)) {
    const px = Math.round(((to - from) / 100) * canvasH);
    if (px > 0) gaps.push({ axis: 'y', from, to, at: overlapX ? midX : aMidX, px });
  }
  return gaps;
}
