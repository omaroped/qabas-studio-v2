import { AnyElement } from '../types';

// Distance labels while dragging: how far the moving box is from its nearest neighbour
// (or the canvas edge) sideways and up/down. Positions are % of the canvas, px are canvas px.
export interface Gap { axis: 'x' | 'y'; from: number; to: number; at: number; px: number }

interface Box { x: number; y: number; width: number; height: number }

export function nearestGaps(box: Box, others: AnyElement[], canvasW: number, canvasH: number): Gap[] {
  const l = box.x - box.width / 2, r = box.x + box.width / 2, t = box.y - box.height / 2, b = box.y + box.height / 2;
  let left = 0, right = 100, top = 0, bottom = 100;
  for (const o of others) {
    const ol = o.x - o.width / 2, or = o.x + o.width / 2, ot = o.y - o.height / 2, ob = o.y + o.height / 2;
    if (ot < b && ob > t) { // beside it
      if (or <= l && or > left) left = or;
      if (ol >= r && ol < right) right = ol;
    }
    if (ol < r && or > l) { // above or below it
      if (ob <= t && ob > top) top = ob;
      if (ot >= b && ot < bottom) bottom = ot;
    }
  }
  const gaps: Gap[] = [];
  const [x0, x1] = l - left <= right - r ? [left, l] : [r, right];
  if (x1 > x0) gaps.push({ axis: 'x', from: x0, to: x1, at: box.y, px: Math.round(((x1 - x0) / 100) * canvasW) });
  const [y0, y1] = t - top <= bottom - b ? [top, t] : [b, bottom];
  if (y1 > y0) gaps.push({ axis: 'y', from: y0, to: y1, at: box.x, px: Math.round(((y1 - y0) / 100) * canvasH) });
  return gaps;
}
