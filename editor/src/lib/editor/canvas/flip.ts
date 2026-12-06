// Flip (mirror) and the opacity number keys. Logic lives here; the store, canvas and keymap only call it.
import type { AnyElement } from '../types';

/** Only pictures and ornaments can be mirrored. Text (and the seal, which carries text) is never flipped: Arabic must not be mirrored. */
export const isFlippable = (el: Pick<AnyElement, 'type'>) => el.type === 'image' || el.type === 'rule' || el.type === 'dots' || el.type === 'path';

/** The CSS transform of an element: its rotation, then its mirror (flip happens in the element's own axes). */
export function elementTransform(el: AnyElement): string {
  const sx = isFlippable(el) && el.flipH ? -1 : 1, sy = isFlippable(el) && el.flipV ? -1 : 1;
  return sx === 1 && sy === 1 ? `rotate(${el.rotation}deg)` : `rotate(${el.rotation}deg) scale(${sx}, ${sy})`;
}

/** The elements after flipping the flippable ones among `ids` on one axis; text and locked elements are left alone. Same entries when nothing changes. */
export function flipElements(elements: AnyElement[], ids: string[], axis: 'h' | 'v'): AnyElement[] {
  const key = axis === 'h' ? 'flipH' : 'flipV';
  const hit = elements.filter((e) => ids.includes(e.id) && isFlippable(e) && !e.locked);
  // all flipped already -> flip them back; otherwise mirror them all (a mixed group ends up consistent)
  const to = !hit.every((e) => e[key]);
  return elements.map((e) => (hit.includes(e) ? ({ ...e, [key]: to || undefined } as AnyElement) : e));
}

/** Opacity key -> value: 1..9 = 10%..90%, 0 = 100%. */
export function opacityForKey(key: string): number | null {
  if (!/^[0-9]$/.test(key)) return null;
  return key === '0' ? 1 : Number(key) / 10;
}

/** The elements with `opacity` set on the selected ones (locked ones are left alone). */
export function setOpacity(elements: AnyElement[], ids: string[], opacity: number): AnyElement[] {
  return elements.map((e) => (ids.includes(e.id) && !e.locked && e.opacity !== opacity ? { ...e, opacity } : e));
}
