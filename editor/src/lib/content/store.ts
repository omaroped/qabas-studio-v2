'use client';

import { create } from 'zustand';
import { useEditorStore } from '../editor/store';
import { ContentPost, ContentIssue, parseContent, validatePost, styleFor, nextStyle } from './content';
import { fillPostFromContent } from './fill';

export type ReviewStatus = 'needs_checking' | 'checked' | 'wrong';
export interface ReviewEntry { status: ReviewStatus; postIds: string[] }

interface ContentState {
  posts: ContentPost[];
  review: Record<string, ReviewEntry>;
  loaded: boolean;
  lastImport: { added: number; updated: number; total: number; errors: string[] } | null;
  day: string;      // filter: 'all' or a day number
  type: string;     // filter: 'all' or a content type
  search: string;
  fetch: () => Promise<void>;
  importText: (raw: string) => Promise<{ ok: boolean; added: number; updated: number; errors: string[] }>;
  setStatus: (id: string, status: ReviewStatus) => Promise<void>;
  makePost: (id: string, opts?: { style?: string }) => Promise<{ postId: string; hidden: string[] } | null>;
  restyle: (id: string, style?: string) => Promise<{ postId: string; style: string } | null>;
  makeDay: (day: number) => Promise<{ made: string[]; skipped: string[] }>;
  issues: (p: ContentPost) => ContentIssue[];
  setFilter: (patch: Partial<Pick<ContentState, 'day' | 'type' | 'search'>>) => void;
}

const api = (method: string, body?: unknown) =>
  fetch('/api/content', { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

export const useContent = create<ContentState>((set, get) => ({
  posts: [],
  review: {},
  loaded: false,
  lastImport: null,
  day: 'all',
  type: 'all',
  search: '',

  fetch: async () => {
    const { posts, review } = await api('GET');
    set({ posts: posts ?? [], review: review ?? {}, loaded: true });
  },

  importText: async (raw) => {
    const { posts, errors } = parseContent(raw);
    if (!posts.length) { set({ lastImport: { added: 0, updated: 0, total: get().posts.length, errors } }); return { ok: false, added: 0, updated: 0, errors }; }
    const res = await api('POST', { posts });
    await get().fetch();
    set({ lastImport: { added: res.added ?? 0, updated: res.updated ?? 0, total: res.total ?? 0, errors } });
    return { ok: true, added: res.added ?? 0, updated: res.updated ?? 0, errors };
  },

  setStatus: async (id, status) => {
    set((s) => ({ review: { ...s.review, [id]: { status, postIds: s.review[id]?.postIds ?? [] } } }));
    await api('PATCH', { id, status });
  },

  /** Create a studio post from a content post: its style, its format, every slot filled. */
  makePost: async (id, opts) => {
    const c = get().posts.find((p) => p.id === id);
    if (!c) return null;
    const S = useEditorStore.getState();
    const format = c.format === 'story' || String(c.type).startsWith('story') ? 'story' : 'feed';
    const postId = S.newPost(opts?.style ?? styleFor(c), format);
    const post = useEditorStore.getState().posts.find((p) => p.id === postId)!;
    const { post: filled, hidden } = fillPostFromContent(post, c);
    useEditorStore.setState((s) => ({ posts: s.posts.map((p) => (p.id === postId ? filled : p)) }));
    const entry = await api('PATCH', { id, postId });
    set((s) => ({ review: { ...s.review, [id]: entry } }));
    return { postId, hidden };
  },

  /** "Another style": the last post made from this content gets the next style, in place (Ctrl+Z brings the old one back). */
  restyle: async (id, styleWanted) => {
    const c = get().posts.find((p) => p.id === id);
    const postId = get().review[id]?.postIds.at(-1);
    const S = useEditorStore.getState();
    const post = postId ? S.posts.find((p) => p.id === postId) : undefined;
    if (!c || !post) return null;
    const style = styleWanted ?? nextStyle(c, post.styleId); // a given style (the same one = re-fill after the content changed)
    S.selectPost(post.id);
    S.applyStyle(style);
    const styled = useEditorStore.getState().posts.find((p) => p.id === post.id)!;
    const { post: filled } = fillPostFromContent(styled, c);
    useEditorStore.setState((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? filled : p)) }));
    return { postId: post.id, style };
  },

  /** Make every post of one day that has no blocking problem. */
  makeDay: async (day) => {
    const made: string[] = [], skipped: string[] = [], used = new Set<string>();
    for (const p of get().posts.filter((x) => x.day === day)) {
      if (validatePost(p, get().posts).some((i) => i.severity === 'error')) { skipped.push(p.id); continue; }
      const style = styleFor(p, used); used.add(style); // a different design for each post of the day
      const r = await get().makePost(p.id, { style });
      if (r) made.push(r.postId);
    }
    return { made, skipped };
  },

  issues: (p) => validatePost(p, get().posts),
  setFilter: (patch) => set(patch),
}));
