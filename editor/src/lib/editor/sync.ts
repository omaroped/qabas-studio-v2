'use client';

import { useEditorStore } from './store';
import { Post } from './types';

// Posts live on disk as data/posts/<id>.json. This module loads them on startup
// and autosaves every change (debounced), so nothing depends on browser storage.

let started = false;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
export const saveState = { pending: 0, lastSavedAt: 0, error: '' as string };
const listeners = new Set<() => void>();
export const onSaveState = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((f) => f());

function scheduleSave(post: Post) {
  const prev = timers.get(post.id);
  if (prev) clearTimeout(prev); else { saveState.pending++; emit(); }
  timers.set(post.id, setTimeout(async () => {
    timers.delete(post.id);
    try {
      const res = await fetch(`/api/posts/${post.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...post, updatedAt: Date.now() }) });
      if (!res.ok) throw new Error(`save failed (${res.status})`);
      saveState.lastSavedAt = Date.now(); saveState.error = '';
    } catch (e) {
      saveState.error = (e as Error).message;
    } finally {
      saveState.pending = Math.max(0, saveState.pending - 1); emit();
    }
  }, 400));
}

export async function hydrateFromDisk() {
  if (started) return;
  started = true;
  const res = await fetch('/api/posts');
  const { posts } = (await res.json()) as { posts: Post[] };
  useEditorStore.setState((s) => ({
    posts,
    undoStack: Object.fromEntries(posts.map((p) => [p.id, []])),
    redoStack: Object.fromEntries(posts.map((p) => [p.id, []])),
    currentPostId: posts.find((p) => p.id === s.currentPostId) ? s.currentPostId : posts[0]?.id ?? null,
  }));
  // autosave: compare post objects by reference (the store replaces a post object whenever it changes)
  let prev = new Map(useEditorStore.getState().posts.map((p) => [p.id, p]));
  useEditorStore.subscribe((state) => {
    const next = new Map(state.posts.map((p) => [p.id, p]));
    for (const [id, p] of next) if (prev.get(id) !== p) scheduleSave(p);
    for (const id of prev.keys()) if (!next.has(id)) { fetch(`/api/posts/${id}`, { method: 'DELETE' }); }
    prev = next;
  });
}

/** Force all pending saves now (used before closing the tab). */
export function flushSaves() {
  for (const [id, t] of timers) {
    clearTimeout(t); timers.delete(id);
    const post = useEditorStore.getState().posts.find((p) => p.id === id);
    if (post) navigator.sendBeacon?.(`/api/posts/${id}/beacon`, JSON.stringify(post));
  }
}
