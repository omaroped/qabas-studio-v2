'use client';

import { AnyElement, FORMAT_DIMENSIONS, Post, StackAnchor, TextElement } from './types';
import { SAFE } from './qa';
import { stripMarkers } from './markers';
import { uid } from './elements';

// ── Auto-stack ────────────────────────────────────────────────────────────
// Elements of one stack (verse, ornament, poet, source…) sit in a column with fixed gaps between them.
// After every change the REAL drawn height of each text is measured and the column is laid out again,
// so a longer verse pushes the lines under it down instead of running into them.
//  - the gap above each member is kept (px at the 1080-wide canvas, `stackGap`);
//  - the stack keeps its top, middle or bottom where it was (`anchor`);
//  - the whole stack is kept inside Instagram's safe area (qa.ts SAFE), so Story / Reel copies stay clear of the buttons.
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

/** Lay one column out. `items` top to bottom with their CURRENT y / height (% of canvas), their NEW height and the gap above them (native px).
 *  Returns the new centre y of each item (% of canvas). Pure: no DOM. */
export function layoutColumn(
  items: { id: string; y: number; oldHeight: number; height: number; gap: number }[],
  anchor: StackAnchor, canvasH: number, safe: { top: number; bottom: number },
): Record<string, number> {
  if (!items.length) return {};
  const first = items[0], last = items[items.length - 1];
  const top0 = first.y - first.oldHeight / 2, bottom0 = last.y + last.oldHeight / 2; // where the stack is now
  const gapPct = (g: number) => g / canvasH * 100; // gaps arrive in native px
  const total = items.reduce((s, it, i) => s + it.height + (i ? gapPct(it.gap) : 0), 0);
  let top = anchor === 'top' ? top0 : anchor === 'bottom' ? bottom0 - total : (top0 + bottom0) / 2 - total / 2;
  const minT = safe.top / canvasH * 100, maxB = 100 - safe.bottom / canvasH * 100;
  if (total > maxB - minT) top = (minT + maxB - total) / 2; // taller than the safe area: centred in it (QA says what is too close)
  else if (top < minT) top = minT;
  else if (top + total > maxB) top = maxB - total;
  const out: Record<string, number> = {};
  let cur = top;
  items.forEach((it, i) => {
    if (i) cur += gapPct(it.gap);
    out[it.id] = r2(cur + it.height / 2);
    cur += it.height;
  });
  return out;
}

/** Measure every stack of the post on the live canvas. Returns the elements that must move / resize, or null when all sit right. */
export function relayoutStacks(post: Post, canvasEl: HTMLElement): Record<string, { y: number; height: number }> | null {
  if (!post.stacks?.length) return null;
  const { w: W, h: H } = FORMAT_DIMENSIONS[post.format];
  const safe = SAFE[post.format];
  const out: Record<string, { y: number; height: number }> = {};
  for (const s of post.stacks) {
    const members = stackMembers(post, s.id);
    if (members.length < 2) continue;
    const items = members.map((e, i) => {
      const px = measuredPx(e, canvasEl);
      return { id: e.id, y: e.y, oldHeight: e.height, height: px == null ? e.height : r2(px / H * 100), gap: i ? (e.stackGap ?? DEFAULT_GAP) * (W / 1080) : 0 };
    });
    const ys = layoutColumn(items, s.anchor, H, safe);
    for (const it of items) {
      const el = members.find((m) => m.id === it.id)!;
      if (Math.abs(el.y - ys[it.id]) > 0.05 || Math.abs(el.height - it.height) > 0.05) out[it.id] = { y: ys[it.id], height: it.height };
    }
  }
  return Object.keys(out).length ? out : null;
}

/** Background panels, frames, full-page photos and empty text boxes: never part of a column. */
function isBackdrop(e: AnyElement): boolean {
  if (e.role === 'background' || e.role === 'frame' || e.role === 'band') return true;
  if (isText(e)) return !stripMarkers(e.text).trim();
  return e.type === 'image' && e.width >= 95 && e.height >= 95;
}
const PINNED_TYPES = new Set(['logo', 'footer', 'counter', 'dots']);
const PINNED_ROLES = new Set(['brand', 'slide-counter', 'counter-label', 'location-label', 'background', 'frame', 'band']);

/** The elements that make the post's centred column (for "Auto-stack"): centred, visible, not rotated, not pinned to an edge or corner. */
export function autoStackIds(post: Post): string[] {
  return post.elements
    .filter((e) => !e.hidden && !e.locked && !e.rotation && !isBackdrop(e) && !PINNED_TYPES.has(e.type) && !(e.role && PINNED_ROLES.has(e.role)))
    .filter((e) => Math.abs(e.x - 50) <= 6)
    .map((e) => e.id);
}

/** Put these elements in one new stack. The gaps they have now are kept (as drawn on `canvasEl`); members that
 *  overlap get DEFAULT_GAP. Elements leave any stack they were in. Returns the post unchanged if fewer than 2 qualify. */
export function makeStack(post: Post, ids: string[], canvasEl: HTMLElement | null, anchor: StackAnchor = 'center'): Post {
  const { w: W, h: H } = FORMAT_DIMENSIONS[post.format];
  const chosen = post.elements.filter((e) => ids.includes(e.id) && !e.hidden).sort((a, b) => a.y - b.y);
  if (chosen.length < 2) return post;
  const id = uid();
  const patch = new Map<string, Partial<AnyElement>>();
  let prevBottom = 0;
  chosen.forEach((e, i) => {
    const px = canvasEl ? measuredPx(e, canvasEl) : null;
    const height = px == null ? e.height : r2(px / H * 100);
    const top = e.y - height / 2;
    const gapPx = i ? ((top - prevBottom) / 100) * H * (1080 / W) : 0;
    patch.set(e.id, { stack: id, stackGap: i ? Math.round(gapPx < 0 ? DEFAULT_GAP : gapPx) : 0, height });
    prevBottom = Math.max(prevBottom, e.y + height / 2);
  });
  const elements = post.elements.map((e) => (patch.has(e.id) ? ({ ...e, ...patch.get(e.id) } as AnyElement) : e));
  return dropEmptyStacks({ ...post, elements, stacks: [...(post.stacks ?? []), { id, anchor }] });
}

/** Take the stack apart: its members stay where they are. */
export function unstack(post: Post, stackId: string): Post {
  const elements = post.elements.map((e) => (e.stack === stackId ? ({ ...e, stack: undefined, stackGap: undefined } as AnyElement) : e));
  return { ...post, elements, stacks: (post.stacks ?? []).filter((s) => s.id !== stackId) };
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
