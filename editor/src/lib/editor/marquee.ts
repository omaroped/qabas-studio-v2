import type { AnyElement } from './types';

/** A box-select rectangle in canvas percent (0–100 on both axes). */
export type Marquee = { x0: number; y0: number; x1: number; y1: number };

/**
 * The elements a box-select rectangle picks: every visible, unlocked element it touches,
 * front-most last (that one becomes the primary). An element that covers the whole rectangle
 * (a backdrop or panel the drag started on) is left out, or every drag would grab the background.
 */
export function elementsInMarquee(elements: AnyElement[], m: Marquee): string[] {
  const l = Math.min(m.x0, m.x1), r = Math.max(m.x0, m.x1), t = Math.min(m.y0, m.y1), b = Math.max(m.y0, m.y1);
  return elements
    .filter((el) => !el.hidden && !el.locked)
    .filter((el) => {
      const hw = el.width / 2, hh = Math.max(el.height, 1) / 2;
      const el_l = el.x - hw, el_r = el.x + hw, el_t = el.y - hh, el_b = el.y + hh;
      const touches = el_l < r && el_r > l && el_t < b && el_b > t;
      const covers = el_l <= l && el_r >= r && el_t <= t && el_b >= b;
      return touches && !covers;
    })
    .sort((a, b) => a.zIndex - b.zIndex)
    .map((el) => el.id);
}
