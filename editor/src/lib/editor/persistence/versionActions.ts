'use client';

import { useEditorStore } from '../store';
import { slidesOf, numberSet } from '../carousel/carousel';
import { uid } from '../elements';
import { setKey, type Version, type VersionMeta } from './versions';
import type { Post } from '../types';

// Client side of Versions: talk to /api/versions/<key> and put a saved version back into the open post / set.
// Restoring is ONE undo step per changed post, so a wrong restore is undone with Ctrl+Z.
const HISTORY = 60;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const api = (key: string, query = '') => `/api/versions/${encodeURIComponent(key)}${query}`;

/** What a version list is filed under for the open post: its carousel set when it is a slide, else the post itself. */
export function versionTarget(post: Post | null | undefined): { key: string; isSet: boolean } | null {
  if (!post) return null;
  return post.carousel ? { key: setKey(post.carousel.id), isSet: true } : { key: post.id, isSet: false };
}

async function check(res: Response): Promise<Record<string, unknown>> {
  const body = await res.json().catch((e) => { console.error('Versions: unreadable reply', e); return {}; });
  if (!res.ok || body.ok === false) throw new Error(typeof body.error === 'string' ? body.error : 'Versions failed.');
  return body;
}

export async function listVersions(key: string): Promise<VersionMeta[]> {
  return (await check(await fetch(api(key), { cache: 'no-store' }))).versions as VersionMeta[];
}

/** Save the open post (or its whole set) as a named version. */
export async function saveVersion(name: string): Promise<VersionMeta> {
  const s = useEditorStore.getState(), post = s.currentPost();
  const target = versionTarget(post);
  if (!post || !target) throw new Error('Open a post first.');
  const base = { id: uid(), name, at: Date.now() };
  const body: Version = target.isSet ? { ...base, slides: clone(slidesOf(s.posts, post.carousel!.id)) } : { ...base, post: clone(post) };
  return (await check(await fetch(api(target.key), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))).version as VersionMeta;
}

export async function deleteVersion(key: string, id: string): Promise<void> {
  await check(await fetch(api(key, `?id=${encodeURIComponent(id)}`), { method: 'DELETE' }));
}

/** Put a saved version back. Returns how many posts changed. */
export async function restoreVersion(key: string, id: string): Promise<number> {
  const v = (await check(await fetch(api(key, `?id=${encodeURIComponent(id)}`), { cache: 'no-store' }))).version as Version;
  const open = useEditorStore.getState().currentPost();
  if (!open) throw new Error('Open a post first.');
  if (v.post) {
    const next: Post = { ...clone(v.post), id: open.id, revision: open.revision, createdAt: open.createdAt, ...(open.carousel ? { carousel: open.carousel } : {}) };
    push([[open, next]]);
    return 1;
  }
  const saved = clone(v.slides ?? []);
  const state = useEditorStore.getState();
  const setId = open.carousel?.id;
  const current = new Map(state.posts.map((p) => [p.id, p]));
  const pairs: [Post | null, Post][] = [];
  const ordered: Post[] = saved.map((snap) => {
    const now = current.get(snap.id);
    if (now) { const next: Post = { ...snap, revision: now.revision, createdAt: now.createdAt }; pairs.push([now, next]); return next; }
    const fresh: Post = { ...snap, id: uid(), revision: 0 }; // a slide deleted since: a new post (the old id is closed on disk)
    pairs.push([null, fresh]);
    return fresh;
  });
  // slides added after the version was saved stay, after the restored ones
  const extra = setId ? slidesOf(state.posts, setId).filter((p) => !saved.some((x) => x.id === p.id)) : [];
  const finalSet = setId ? [...ordered, ...extra] : ordered;
  const renumbered = setId ? numberSet(finalSet, setId) : new Map<string, Post>();
  push(pairs.map(([a, b]) => [a, renumbered.get(b.id) ?? b] as [Post | null, Post]), setId ? numberExtra(extra, renumbered) : []);
  return pairs.length;
}

function numberExtra(extra: Post[], renumbered: Map<string, Post>): [Post, Post][] {
  return extra.filter((p) => renumbered.has(p.id)).map((p) => [p, renumbered.get(p.id)!]);
}

/** Apply (old -> new) pairs as one undo step each; a null old = a new post. */
function push(pairs: [Post | null, Post][], more: [Post, Post][] = []) {
  useEditorStore.setState((s) => {
    const undoStack = { ...s.undoStack }, redoStack = { ...s.redoStack };
    const swap = new Map<string, Post>();
    const fresh: Post[] = [];
    for (const [old, next] of [...pairs, ...more]) {
      if (old) { undoStack[old.id] = [...(undoStack[old.id] || []).slice(-HISTORY + 1), clone(old)]; redoStack[old.id] = []; swap.set(old.id, next); }
      else { undoStack[next.id] = []; redoStack[next.id] = []; fresh.push(next); }
    }
    return { posts: [...s.posts.map((p) => swap.get(p.id) ?? p), ...fresh], undoStack, redoStack, selectedElementId: null, selectedElementIds: [] };
  });
}
