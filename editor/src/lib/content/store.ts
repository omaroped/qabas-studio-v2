'use client';

import { create } from 'zustand';
import { useEditorStore } from '../editor/store';
import { ContentPost, ContentIssue, parseContent, validatePost, styleFor } from './content';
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
  makePost: (id: string) => Promise<{ postId: string; hidden: string[] } | null>;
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
  makePost: async (id) => {
    const c = get().posts.find((p) => p.id === id);
    if (!c) return null;
    const S = useEditorStore.getState();
    const format = c.format === 'story' || String(c.type).startsWith('story') ? 'story' : 'feed';
    const postId = S.newPost(styleFor(c), format);
    const post = useEditorStore.getState().posts.find((p) => p.id === postId)!;
    const { post: filled, hidden } = fillPostFromContent(post, c);
    useEditorStore.setState((s) => ({ posts: s.posts.map((p) => (p.id === postId ? filled : p)) }));
    const entry = await api('PATCH', { id, postId });
    set((s) => ({ review: { ...s.review, [id]: entry } }));
    return { postId, hidden };
  },

  issues: (p) => validatePost(p, get().posts),
  setFilter: (patch) => set(patch),
}));
