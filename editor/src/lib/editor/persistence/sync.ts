'use client';

import { useEditorStore } from '../store';
import type { Post } from '../types';

// One ordered outbox per document. An edit arriving during a request replaces the
// queued value, never starts a competing write. Deletion uses that same queue.
interface Pending {
  post: Post | null;
  version: number;
  running: boolean;
  attempts: number;
  error: string;
  blocked: boolean;
  timer?: ReturnType<typeof setTimeout>;
}
const pending = new Map<string, Pending>();
const revisions = new Map<string, number>();
let hydration: Promise<void> | undefined;
let subscribed = false;
const RECOVERY_KEY = 'qabas-unsaved-v1';
export const saveState = { pending: 0, lastSavedAt: 0, error: '', conflict: false };
const listeners = new Set<() => void>();
export const onSaveState = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function emit() {
  saveState.pending = pending.size;
  saveState.error = [...pending.values()].find((p) => p.error)?.error ?? '';
  saveState.conflict = [...pending.values()].some((p) => p.blocked);
  listeners.forEach((f) => f());
}
function recoveryData() {
  return [...pending].map(([id, entry]) => ({ id, post: entry.post, revision: revisions.get(id) ?? 0 }));
}
// Emergency reload recovery only; disk remains the document store. Large images
// may exceed browser storage, so failed saves also offer a JSON download.
function rememberRecovery() {
  try {
    if (pending.size) sessionStorage.setItem(RECOVERY_KEY, JSON.stringify(recoveryData()));
    else sessionStorage.removeItem(RECOVERY_KEY);
  } catch (e) {
    // beforeunload warning + explicit download still protect the work
    console.warn('Could not keep the reload recovery copy (browser storage full?)', e);
  }
}

function arm(id: string, entry: Pending, delay: number) {
  clearTimeout(entry.timer);
  if (!entry.running && !entry.blocked) entry.timer = setTimeout(() => { void send(id, entry); }, delay);
}

async function send(id: string, entry: Pending) {
  if (entry.running || entry.blocked || pending.get(id) !== entry) return;
  clearTimeout(entry.timer);
  entry.running = true;
  const version = entry.version, post = entry.post;
  try {
    const res = await fetch(`/api/posts/${encodeURIComponent(id)}`, {
      method: post ? 'PUT' : 'DELETE',
      headers: { 'Content-Type': 'application/json', 'If-Match': String(revisions.get(id) ?? 0) },
      ...(post ? { body: JSON.stringify(post) } : {}),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const body = await res.json().catch((e) => { console.warn('Save reply was not JSON', e); return null; });
      entry.blocked = res.status === 409;
      // Invalid input needs an edit or explicit retry, not an endless request loop.
      if (res.status >= 400 && res.status < 500) entry.attempts = 5;
      throw new Error(body?.error || `Save failed (${res.status}).`);
    }
    const result = await res.json();
    if (post) revisions.set(id, result.revision);
    else revisions.delete(id);
    saveState.lastSavedAt = Date.now();
    entry.error = ''; entry.attempts = 0;
    if (entry.version === version) pending.delete(id);
  } catch (error) {
    entry.error = error instanceof Error ? error.message : 'Could not save.';
    entry.attempts++;
  } finally {
    entry.running = false;
    if (pending.get(id) === entry && !entry.blocked) {
      if (entry.version !== version) arm(id, entry, 0);
      else if (entry.error && entry.attempts <= 5) arm(id, entry, Math.min(30000, 1000 * 2 ** (entry.attempts - 1)));
    }
    rememberRecovery(); emit();
  }
}

function schedule(id: string, post: Post | null) {
  let entry = pending.get(id);
  if (!entry) {
    entry = { post, version: 0, running: false, attempts: 0, error: '', blocked: false };
    pending.set(id, entry);
  }
  entry.post = post; entry.version++; entry.attempts = 0;
  if (!held) arm(id, entry, post ? 400 : 0);
  emit();
}

/**
 * Hold new writes while an AI batch runs, so a half-done batch never reaches the disk. The returned release
 * starts them: a post that was made and removed inside the hold was never stored, so it is simply dropped.
 * waitForSaved still sends at once (it arms the entries itself).
 */
let held = 0;
export function holdSaves(): () => void {
  // a post that was saved (not queued) when the hold began and is the very same object again (a rolled-back batch) needs no write
  const clean = held ? new Map<string, Post>() : new Map(useEditorStore.getState().posts.filter((p) => !pending.has(p.id)).map((p) => [p.id, p]));
  held++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--held) return;
    for (const [id, entry] of pending) {
      const unchanged = entry.post ? clean.get(id) === entry.post : !revisions.has(id);
      if (unchanged && !entry.running) { clearTimeout(entry.timer); pending.delete(id); continue; }
      arm(id, entry, entry.post ? 400 : 0);
    }
    rememberRecovery(); emit();
  };
}

export function retrySaves() {
  for (const [id, entry] of pending) {
    entry.attempts = 0;
    // A revision conflict must never be retried as an unconditional overwrite.
    if (!entry.blocked) arm(id, entry, 0);
  }
}

/** Automatic retries are spent: the entry waits for the Retry button (or going back online). */
const givenUp = (entry: Pending) => entry.blocked || (!!entry.error && !entry.running && entry.attempts > 5);

/** One post's save state, for "ready to export": stored, on its way, or waiting for Retry save. */
export function saveStatusOf(id: string | null | undefined): 'saved' | 'saving' | 'stuck' {
  const entry = id ? pending.get(id) : undefined;
  return !entry ? 'saved' : givenUp(entry) ? 'stuck' : 'saving';
}

/**
 * Resolve once every listed post is stored (none of them left in the outbox). Queued writes start at once
 * instead of after the edit pause. Once every unsaved one has hit a revision conflict or run out of automatic
 * retries (or `timeoutMs` passes), rejects with how many are unsaved; the outbox keeps them for Retry save.
 */
export function waitForSaved(ids: string[], timeoutMs = 30000): Promise<void> {
  // without the store subscription nothing is queued, so "nothing pending" would not mean "saved"
  if (!subscribed) return Promise.reject(new Error('Saving has not started yet (the post library is still loading).'));
  for (const id of ids) { const entry = pending.get(id); if (entry) arm(id, entry, 0); }
  return new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (error?: Error) => {
      clearTimeout(timer); stop();
      if (error) reject(error); else resolve();
    };
    const check = () => {
      const open = ids.filter((id) => pending.has(id));
      if (!open.length) return finish();
      const entries = open.map((id) => pending.get(id)!);
      if (entries.every(givenUp)) finish(new Error(`${open.length} of ${ids.length} not saved: ${entries[0].error || 'save failed'}`));
    };
    const stop = onSaveState(check);
    timer = setTimeout(() => {
      const open = ids.filter((id) => pending.has(id));
      finish(new Error(`${open.length} of ${ids.length} still saving after ${Math.round(timeoutMs / 1000)} s${saveState.error ? `: ${saveState.error}` : ''}`));
    }, timeoutMs);
    check();
  });
}

export function downloadRecovery() {
  const blob = new Blob([JSON.stringify({ savedAt: new Date().toISOString(), documents: recoveryData() }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = `qabas-recovery-${Date.now()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Same post apart from the fields the store adds on each write. */
function sameContent(a: Post, b: Post): boolean {
  const strip = ({ revision: _r, updatedAt: _u, ...rest }: Post & { revision?: number; updatedAt?: number }) => rest;
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
}

export function hydrateFromDisk(): Promise<void> {
  if (hydration) return hydration;
  hydration = (async () => {
    const res = await fetch('/api/posts', { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`Could not load posts (${res.status}). Your files have not been changed.`);
    const data = await res.json();
    if (!Array.isArray(data.posts)) throw new Error('The post library response is invalid.');
    let posts: Post[] = data.posts;
    for (const post of posts) revisions.set(post.id, post.revision ?? 0);
    let recovery: { id: string; post: Post | null; revision: number }[] = [];
    try { recovery = JSON.parse(sessionStorage.getItem(RECOVERY_KEY) || '[]'); } catch (e) { console.warn('The reload recovery copy could not be read', e); }
    if (!Array.isArray(recovery)) recovery = [];
    for (const entry of recovery) {
      if (!entry || typeof entry.id !== 'string' || !Number.isSafeInteger(entry.revision)) continue;
      // A save started just before the reload can still land after the copy was kept (on the website the save runs
      // inside the page). If what is stored already equals the copy, it was saved: drop the copy instead of
      // re-sending it with its old revision, which would report a false "changed elsewhere".
      const stored = posts.find((p) => p.id === entry.id);
      if (stored && entry.post && sameContent(stored, entry.post)) continue;
      revisions.set(entry.id, entry.revision);
      posts = posts.filter((p) => p.id !== entry.id);
      if (entry.post) posts.push(entry.post);
      schedule(entry.id, entry.post);
    }
    useEditorStore.setState((s) => ({
      posts,
      undoStack: Object.fromEntries(posts.map((p) => [p.id, []])),
      redoStack: Object.fromEntries(posts.map((p) => [p.id, []])),
      currentPostId: posts.some((p) => p.id === s.currentPostId) ? s.currentPostId : posts[0]?.id ?? null,
    }));
    if (subscribed) return;
    subscribed = true;
    let previous = useEditorStore.getState().posts;
    useEditorStore.subscribe((state) => {
      if (previous === state.posts) return; // selection/zoom/history are not document changes
      const before = new Map(previous.map((p) => [p.id, p]));
      const next = new Map(state.posts.map((p) => [p.id, p]));
      previous = state.posts;
      for (const [id, post] of next) if (before.get(id) !== post) schedule(id, post);
      for (const id of before.keys()) if (!next.has(id)) schedule(id, null);
    });
    window.addEventListener('online', retrySaves);
    window.addEventListener('beforeunload', (event) => {
      if (!pending.size) return;
      flushSaves(); event.preventDefault(); event.returnValue = '';
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSaves(); });
    window.addEventListener('pagehide', flushSaves);
  })().catch((error) => { hydration = undefined; throw error; });
  return hydration;
}

/** Start pending writes and keep a reload recovery copy; never race a running write with a beacon. */
function flushSaves() {
  rememberRecovery();
  for (const [id, entry] of pending) { clearTimeout(entry.timer); void send(id, entry); }
}
