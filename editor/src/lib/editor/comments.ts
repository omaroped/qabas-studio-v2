// Comments on a design: notes pinned on a spot of the post, with replies, resolve / reopen and a soft delete.
// They are stored on the post (Post.comments) so they save with it, but they are drawn only in the editor-only
// overlay (components/editor/CommentLayer.tsx): exports and QA never see them.
import { create } from 'zustand';
import type { AnyElement, Post, PostComment } from './types';
import { uid } from './elements';
import { pointInElement } from './marquee';

const MAX_TEXT = 4000;
const clamp = (v: number) => Math.min(100, Math.max(0, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
const clean = (text: string) => text.trim().slice(0, MAX_TEXT);

/** The comments still shown (deleted ones stay in the file only), each with its number: its place in the full list. */
export function visibleComments(post: Post | null | undefined): { c: PostComment; n: number }[] {
  return (post?.comments ?? []).map((c, i) => ({ c, n: i + 1 })).filter(({ c }) => !c.deleted);
}

/** Where the pin is drawn, % of the canvas: on its element (it follows when that element moves), else where it was put. */
export function commentPoint(post: Post, c: PostComment): { x: number; y: number } {
  const el = c.elementId ? post.elements.find((e) => e.id === c.elementId) : undefined;
  if (!el) return { x: c.x, y: c.y };
  return { x: clamp(el.x + (c.dx ?? 0)), y: clamp(el.y + (c.dy ?? 0)) };
}

// Layers that fill the whole page (background photo, frame, band) are not what a note is about.
const isBackdrop = (e: AnyElement) => e.role === 'background' || e.role === 'frame' || e.role === 'band' || (e.width >= 95 && e.height >= 95);

/** The top visible element under the canvas point (percent), or null when the note is on the bare post. */
export function pickElement(post: Post, x: number, y: number, w: number, h: number): AnyElement | null {
  const hits = post.elements.filter((e) => !e.hidden && !isBackdrop(e) && pointInElement(e, x, y, w, h));
  return hits.sort((a, b) => b.zIndex - a.zIndex)[0] ?? null;
}

/** A new comment at the canvas point, pinned on the element under it when there is one. Null when the text is empty. */
export function makeComment(post: Post, text: string, x: number, y: number, w: number, h: number, now = Date.now()): PostComment | null {
  const body = clean(text);
  if (!body) return null;
  const px = round2(clamp(x)), py = round2(clamp(y));
  const el = pickElement(post, px, py, w, h);
  return {
    id: uid(), text: body, at: now, x: px, y: py, replies: [],
    ...(el ? { elementId: el.id, dx: round2(px - el.x), dy: round2(py - el.y) } : {}),
  };
}

const edit = (post: Post, id: string, fn: (c: PostComment) => PostComment | null): PostComment[] | null => {
  const list = post.comments ?? [];
  const i = list.findIndex((c) => c.id === id && !c.deleted);
  if (i < 0) return null;
  const next = fn(list[i]);
  if (!next || next === list[i]) return null;
  return list.map((c, j) => (j === i ? next : c));
};

/** The post's comment list with each change, or null when nothing changes (so no empty undo step is made). */
export const addComment = (post: Post, c: PostComment): PostComment[] => [...(post.comments ?? []), c];

export const replyTo = (post: Post, id: string, text: string, now = Date.now()) => edit(post, id, (c) => {
  const body = clean(text);
  return body ? { ...c, replies: [...c.replies, { id: uid(), text: body, at: now }] } : null;
});

export const setResolved = (post: Post, id: string, resolved: boolean) =>
  edit(post, id, (c) => (!!c.resolved === resolved ? c : { ...c, resolved }));

/** Soft delete: the comment is kept in the file, marked deleted, and never shown again. */
export const deleteComment = (post: Post, id: string) => edit(post, id, (c) => ({ ...c, deleted: true }));

/** Read-only list for the agent API (list_comments). */
export function listComments(post: Post, status: 'open' | 'resolved' | 'all' = 'all') {
  return visibleComments(post)
    .filter(({ c }) => status === 'all' || (status === 'resolved') === !!c.resolved)
    .map(({ c, n }) => {
      const p = commentPoint(post, c);
      return {
        n, id: c.id, text: c.text, at: new Date(c.at).toISOString(), resolved: !!c.resolved,
        x: round2(p.x), y: round2(p.y), elementId: c.elementId && post.elements.some((e) => e.id === c.elementId) ? c.elementId : null,
        replies: c.replies.map((r) => ({ text: r.text, at: new Date(r.at).toISOString() })),
      };
    });
}

/** Short time for a note: the clock today, the date before that, in the UI language. */
export function commentTime(at: number, lang: 'en' | 'ar', now = Date.now()): string {
  const d = new Date(at), today = new Date(now).toDateString() === d.toDateString();
  const loc = lang === 'ar' ? 'ar' : 'en-GB';
  return today ? d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Comment UI state (not saved): the comment tool, pins hidden, the open thread, a note being written at a point. */
interface CommentUi {
  tool: boolean;
  hidden: boolean;
  openId: string | null;
  draft: { x: number; y: number } | null;
  setTool: (on: boolean) => void;
  setHidden: (hidden: boolean) => void;
  open: (id: string | null) => void;
  startDraft: (x: number, y: number) => void;
  /** Esc: close the draft / thread first, then leave the tool. True when something was closed. */
  escape: () => boolean;
}

export const useComments = create<CommentUi>()((set, get) => ({
  tool: false, hidden: false, openId: null, draft: null,
  setTool: (tool) => set({ tool, draft: null, ...(tool ? { hidden: false } : {}) }),
  setHidden: (hidden) => set({ hidden, ...(hidden ? { openId: null, draft: null } : {}) }),
  open: (openId) => set({ openId, draft: null, ...(openId ? { hidden: false } : {}) }),
  startDraft: (x, y) => set({ draft: { x, y }, openId: null }),
  escape: () => {
    const s = get();
    if (s.draft || s.openId) { set({ draft: null, openId: null }); return true; }
    if (s.tool) { set({ tool: false }); return true; }
    return false;
  },
}));
