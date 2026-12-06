'use client';

import { AnyElement, FORMAT_DIMENSIONS, Post, PostStack, StackAnchor, TextElement } from '../types';
import { SAFE } from '../quality/qa';
import { stripMarkers } from '../text/markers';
import { uid } from '../elements';

// ── Auto-stack ────────────────────────────────────────────────────────────
// Elements of one stack (verse, ornament, poet, source…) sit in a column with fixed gaps between them.
// After every change the REAL drawn height of each text is measured and the column is laid out again,
// so a longer verse pushes the lines under it down instead of running into them.
//  - the gap above each member is kept (px at the 1080-wide canvas, `stackGap`);
//  - the stack keeps its top, middle or bottom where it was (`anchor`);
//  - the whole stack is kept inside Instagram's safe area (qa.ts SAFE), so Story / Reel copies stay clear of the buttons.
// A post made from a style is stacked before it is drawn (`pending`): its gaps are measured on the first drawing, so
// the style's own spacing is kept and nothing moves.
// Plain text hugs its lines (its box height becomes the text height); auto-fit text, boxed tags, arcs,
// pictures, rules and seals keep their own box.

export const DEFAULT_GAP = 24;           // px at 1080: the gap given to members that overlapped when the stack was made
const TEXT_TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
const isText = (e: AnyElement): e is TextElement => TEXT_TYPES.has(e.type);
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Plain text that hugs its lines (its height follows the text). */
export function hugsText(e: AnyElement): boolean {
  return isText(e) && !e.fontSizeAuto && !e.boxed && !e.arc && !e.rotation;
}

/** Members of a stack, top to bottom (hidden ones step out of the column). */
export function stackMembers(post: Post, stackId: string): AnyElement[] {
  return post.elements.filter((e) => e.stack === stackId && !e.hidden).sort((a, b) => a.y - b.y);
}

/** The drawn height of a hugging text in native px, or null (not drawn yet, being edited, or keeps its box). */
function measuredPx(e: AnyElement, canvasEl: HTMLElement): number | null {
  if (!hugsText(e)) return null;
  const inner = canvasEl.querySelector(`[data-el-id="${CSS.escape(e.id)}"] [data-text-inner]`) as HTMLElement | null;
  if (!inner || !inner.isConnected) return null;
  const h = inner.scrollHeight; // layout px: the canvas is drawn at native size and scaled by a transform
  return h > 0 ? h + 1 : null;  // 1 px slack, so the overflow check (scrollHeight <= box + 1) passes
}

/** The gap above each of `chosen` (top to bottom), px at 1080, from their edges when `hs[i]` (% of canvas) tall, measured
 *  from the lowest bottom above. Overlaps get DEFAULT_GAP, unless `keepOverlap` (a style's own overlap, e.g. a caption on a seal). */
function gapsOf(chosen: AnyElement[], hs: number[], W: number, H: number, keepOverlap = false): number[] {
  let prevBottom = 0;
  return chosen.map((e, i) => {
    const gapPx = i ? ((e.y - hs[i] / 2 - prevBottom) / 100) * H * (1080 / W) : 0;
    prevBottom = Math.max(prevBottom, e.y + hs[i] / 2);
    return i ? Math.round(gapPx < 0 && !keepOverlap ? DEFAULT_GAP : gapPx) : 0;
  });
}

/** Lay one column out. `items` top to bottom with their CURRENT y / height (% of canvas), their NEW height and the gap above them (native px).
 *  Returns the new centre y of each item (% of canvas). Pure: no DOM. */
export function layoutColumn(
  items: { id: string; y: number; oldHeight: number; height: number; gap: number }[],
  anchor: StackAnchor, canvasH: number, safe: { top: number; bottom: number },
): Record<string, number> {
  if (!items.length) return {};
  const top0 = Math.min(...items.map((it) => it.y - it.oldHeight / 2)), bottom0 = Math.max(...items.map((it) => it.y + it.oldHeight / 2)); // where the stack is now
  const gapPct = (g: number) => g / canvasH * 100; // gaps arrive in native px
  // each member's top from the stack's top: its gap is below the lowest bottom above it (members may overlap)
  const rel: number[] = [];
  let low = 0;
  items.forEach((it, i) => { rel.push(i ? low + gapPct(it.gap) : 0); low = Math.max(low, rel[i] + it.height); });
  const lead = Math.min(0, ...rel), total = low - lead;
  let top = anchor === 'top' ? top0 : anchor === 'bottom' ? bottom0 - total : (top0 + bottom0) / 2 - total / 2;
  const minT = safe.top / canvasH * 100, maxB = 100 - safe.bottom / canvasH * 100;
  if (total > maxB - minT) top = (minT + maxB - total) / 2; // taller than the safe area: centred in it (QA says what is too close)
  else if (top < minT) top = minT;
  else if (top + total > maxB) top = maxB - total;
  const out: Record<string, number> = {};
  items.forEach((it, i) => { out[it.id] = r2(top - lead + rel[i] + it.height / 2); });
  return out;
}

export type StackMoves = Record<string, { y: number; height: number; stackGap?: number }>;

/** Measure every stack of the post on the live canvas. Returns the elements that must move / resize (and the pending
 *  stacks whose gaps were measured now), or null when all sit right. */
export function relayoutStacks(post: Post, canvasEl: HTMLElement): { moves: StackMoves; measured: string[] } | null {
  if (!post.stacks?.length) return null;
  const { w: W, h: H } = FORMAT_DIMENSIONS[post.format];
  const safe = SAFE[post.format];
  const fontsReady = document.fonts?.status !== 'loading';
  const out: StackMoves = {};
  const measured: string[] = [];
  for (const s of post.stacks) {
    const members = stackMembers(post, s.id);
    if (members.length < 2) continue;
    const pxs = members.map((e) => measuredPx(e, canvasEl));
    const heights = members.map((e, i) => (pxs[i] == null ? e.height : r2(pxs[i]! / H * 100)));
    let olds = members.map((e) => e.height), gaps = members.map((e, i) => (i ? e.stackGap ?? DEFAULT_GAP : 0));
    if (s.pending) {
      // first drawing of a stack made from a style: the gaps are the drawn ones (a text running out of its box counts
      // its box, so the style's spacing is kept and the longer text pushes). Wait until every text is drawn in its font.
      if (!fontsReady || members.some((e, i) => hugsText(e) && pxs[i] == null)) continue;
      olds = members.map((e, i) => Math.min(e.height, heights[i]));
      gaps = gapsOf(members, olds, W, H, true);
      measured.push(s.id);
    }
    const items = members.map((e, i) => ({ id: e.id, y: e.y, oldHeight: olds[i], height: heights[i], gap: gaps[i] * (W / 1080) }));
    const ys = layoutColumn(items, s.anchor, H, safe);
    members.forEach((el, i) => {
      const y = ys[el.id], height = heights[i];
      if (s.pending) out[el.id] = { y, height, stackGap: gaps[i] };
      else if (Math.abs(el.y - y) > 0.05 || Math.abs(el.height - height) > 0.05) out[el.id] = { y, height };
    });
  }
  return Object.keys(out).length || measured.length ? { moves: out, measured } : null;
}

/** Background panels, frames, full-page photos and empty text boxes: never part of a column, and clicks
 *  (and comment pins) pass through them to what you can see. */
export function isBackdrop(e: AnyElement): boolean {
  if (e.role === 'background' || e.role === 'frame' || e.role === 'band') return true;
  if (isText(e)) return !stripMarkers(e.text).trim();
  return e.type === 'image' && e.width >= 95 && e.height >= 95;
}
const PINNED_TYPES = new Set(['logo', 'footer', 'counter', 'dots']);
const PINNED_ROLES = new Set(['brand', 'slide-counter', 'counter-label', 'location-label', 'background', 'frame', 'band']);
const EDGE_BAND = 15; // % of the height: what sits wholly in the top or bottom band is a header / footer / frame line, not the column
const inEdgeBand = (e: AnyElement) => e.y + e.height / 2 <= EDGE_BAND || e.y - e.height / 2 >= 100 - EDGE_BAND;

/** The elements that make the post's centred column (for "Auto-stack"): centred, visible, not rotated, not pinned to an edge or corner. */
export function autoStackIds(post: Post): string[] {
  return post.elements
    .filter((e) => !e.hidden && !e.locked && !e.rotation && !isBackdrop(e) && !inEdgeBand(e) && !PINNED_TYPES.has(e.type) && !(e.role && PINNED_ROLES.has(e.role)))
    .filter((e) => Math.abs(e.x - 50) <= 6)
    .map((e) => e.id);
}

/** The anchor that fits where a column sits: high on the page it keeps its top, low its bottom, else its middle. */
export function anchorFor(post: Post, ids: string[]): StackAnchor {
  const els = post.elements.filter((e) => ids.includes(e.id));
  if (!els.length) return 'center';
  const mid = (Math.min(...els.map((e) => e.y - e.height / 2)) + Math.max(...els.map((e) => e.y + e.height / 2))) / 2;
  return mid < 40 ? 'top' : mid > 60 ? 'bottom' : 'center';
}

/** Stack the post's centred column (autoStackIds) with the anchor that fits it, before it is drawn (`pending`). */
export function stackColumn(post: Post): Post {
  const ids = autoStackIds(post);
  return makeStack(post, ids, null, anchorFor(post, ids));
}

/** Put these elements in one new stack. The gaps they have now are kept (as drawn on `canvasEl`); members that
 *  overlap get DEFAULT_GAP. Without a canvas the boxes give the gaps until the first drawing measures them (`pending`).
 *  Elements leave any stack they were in. Returns the post unchanged if fewer than 2 qualify. */
export function makeStack(post: Post, ids: string[], canvasEl: HTMLElement | null, anchor: StackAnchor = 'center'): Post {
  const { w: W, h: H } = FORMAT_DIMENSIONS[post.format];
  const chosen = post.elements.filter((e) => ids.includes(e.id) && !e.hidden).sort((a, b) => a.y - b.y);
  if (chosen.length < 2) return post;
  const id = uid();
  const heights = chosen.map((e) => {
    const px = canvasEl ? measuredPx(e, canvasEl) : null;
    return px == null ? e.height : r2(px / H * 100);
  });
  const gaps = gapsOf(chosen, heights, W, H);
  const patch = new Map<string, Partial<AnyElement>>(chosen.map((e, i) => [e.id, { stack: id, stackGap: gaps[i], height: heights[i] }]));
  const elements = post.elements.map((e) => (patch.has(e.id) ? ({ ...e, ...patch.get(e.id) } as AnyElement) : e));
  const stack: PostStack = canvasEl ? { id, anchor } : { id, anchor, pending: true };
  return dropEmptyStacks({ ...post, elements, stacks: [...(post.stacks ?? []), stack] });
}

/** Take the stack apart: its members stay where they are. */
export function unstack(post: Post, stackId: string): Post {
  const elements = post.elements.map((e) => (e.stack === stackId ? ({ ...e, stack: undefined, stackGap: undefined } as AnyElement) : e));
  return { ...post, elements, stacks: (post.stacks ?? []).filter((s) => s.id !== stackId) };
}

/** Every stack taken apart (a layout that places its texts itself, like a series slide). */
export function withoutStacks(post: Post): Post {
  return (post.stacks ?? []).reduce((p, s) => unstack(p, s.id), post);
}

/** Stacks left with fewer than 2 members are taken apart (their last member stays where it is). */
export function dropEmptyStacks(post: Post): Post {
  let next = post;
  for (const s of post.stacks ?? []) if (post.elements.filter((e) => e.stack === s.id).length < 2) next = unstack(next, s.id);
  return next;
}

/** Every element that moves with `id` because it shares its stack (itself included). */
export function stackMates(post: Post | null | undefined, id: string): string[] {
  const s = post?.elements.find((e) => e.id === id)?.stack;
  if (!post || !s) return [id];
  return post.elements.filter((e) => e.stack === s && !e.locked).map((e) => e.id);
}
