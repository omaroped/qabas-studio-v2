import { AnyElement } from '../types';

// Arranging several elements at once (align, distribute), copy/paste style, and layer order.
// Pure functions: they take the post's elements and return the changed list; the store records one undo step.
// Positions are percent of the canvas and x/y are the element CENTRE, so an edge is x ± width / 2.

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type DistributeAxis = 'horizontal' | 'vertical';

/** Line the elements up on the edge/centre of their common box. One element alone lines up with the canvas. Locked elements stay. */
export function alignElements(elements: AnyElement[], ids: string[], mode: AlignMode): AnyElement[] {
  const chosen = elements.filter((e) => ids.includes(e.id));
  if (!chosen.length) return elements;
  const horizontal = mode === 'left' || mode === 'center' || mode === 'right';
  const lo = (e: AnyElement) => (horizontal ? e.x - e.width / 2 : e.y - e.height / 2);
  const hi = (e: AnyElement) => (horizontal ? e.x + e.width / 2 : e.y + e.height / 2);
  const [min, max] = chosen.length === 1 ? [0, 100] : [Math.min(...chosen.map(lo)), Math.max(...chosen.map(hi))];
  return elements.map((e) => {
    if (!ids.includes(e.id) || e.locked) return e;
    const half = (horizontal ? e.width : e.height) / 2;
    const c = mode === 'left' || mode === 'top' ? min + half : mode === 'right' || mode === 'bottom' ? max - half : (min + max) / 2;
    return horizontal ? { ...e, x: c } : { ...e, y: c };
  });
}

/** Equal gaps between neighbouring elements (needs 3 or more); the first and last stay where they are. */
export function distributeElements(elements: AnyElement[], ids: string[], axis: DistributeAxis): AnyElement[] {
  const h = axis === 'horizontal';
  const chosen = elements.filter((e) => ids.includes(e.id)).sort((a, b) => (h ? a.x - b.x : a.y - b.y));
  if (chosen.length < 3) return elements;
  const size = (e: AnyElement) => (h ? e.width : e.height);
  const start = h ? chosen[0].x - chosen[0].width / 2 : chosen[0].y - chosen[0].height / 2;
  const last = chosen[chosen.length - 1], end = h ? last.x + last.width / 2 : last.y + last.height / 2;
  const gap = (end - start - chosen.reduce((sum, e) => sum + size(e), 0)) / (chosen.length - 1);
  const centre = new Map<string, number>();
  let at = start;
  for (const e of chosen) { centre.set(e.id, at + size(e) / 2); at += size(e) + gap; }
  return elements.map((e) => (centre.has(e.id) && !e.locked ? (h ? { ...e, x: centre.get(e.id)! } : { ...e, y: centre.get(e.id)! }) : e));
}

/** What "copy style" takes from a text element: font, size, colours, tashkeel colour and effects — never the text or the position. */
const TEXT_STYLE_KEYS = [
  'fontFamily', 'fontSize', 'fontSizeAuto', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'textAlign', 'color', 'colorToken',
  'tashkeelColor', 'tashkeelDistance', 'hideTashkeel', 'strokeWidth', 'strokeColor', 'shadow', 'shadowBlur', 'shadowX', 'shadowY', 'shadowColor', 'arc',
  'highlightColor', 'highlightHeight', 'highlightLift', 'boxed', 'boxBg', 'boxColor', 'boxBorder', 'boxRadius',
] as const;
const COMMON_STYLE_KEYS = ['opacity'] as const;
const isText = (e: AnyElement) => 'text' in e && 'fontFamily' in e;

export type CopiedStyle = { text: boolean; values: Record<string, unknown> };

export function copyStyleOf(e: AnyElement): CopiedStyle {
  const keys: readonly string[] = isText(e) ? [...TEXT_STYLE_KEYS, ...COMMON_STYLE_KEYS] : COMMON_STYLE_KEYS;
  const src = e as unknown as Record<string, unknown>;
  // a key the source does not have is copied as "unset", so the target really ends up looking the same
  return { text: isText(e), values: Object.fromEntries(keys.map((k) => [k, src[k] === undefined ? undefined : JSON.parse(JSON.stringify(src[k]))])) };
}

/** Apply a copied style to the chosen elements (text styles only go onto text elements). */
export function pasteStyleOnto(elements: AnyElement[], ids: string[], style: CopiedStyle): AnyElement[] {
  return elements.map((e) => {
    if (!ids.includes(e.id)) return e;
    const patch = isText(e) === style.text ? style.values : Object.fromEntries(COMMON_STYLE_KEYS.map((k) => [k, style.values[k]]));
    const next = { ...e, ...patch } as Record<string, unknown>;
    for (const k of Object.keys(patch)) if (next[k] === undefined) delete next[k];
    return next as unknown as AnyElement;
  });
}

/** Move a layer to `toIndex` in the top-first order the Layers panel shows; every element gets a clean zIndex 1…n. */
export function reorderLayers(elements: AnyElement[], id: string, toIndex: number): AnyElement[] {
  const topFirst = [...elements].sort((a, b) => b.zIndex - a.zIndex);
  const from = topFirst.findIndex((e) => e.id === id);
  if (from < 0) return elements;
  const [moved] = topFirst.splice(from, 1);
  topFirst.splice(Math.max(0, Math.min(topFirst.length, toIndex)), 0, moved);
  const z = new Map(topFirst.map((e, i) => [e.id, topFirst.length - i]));
  return elements.map((e) => (e.zIndex === z.get(e.id) ? e : { ...e, zIndex: z.get(e.id)! }));
}
