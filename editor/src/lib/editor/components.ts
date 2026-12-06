'use client';

import { create } from 'zustand';
import { useEditorStore, commitElements, selectedIds, history, MAX_HISTORY } from './store';
import { scaledContent } from './canvas/scale';
import { uid } from './elements';
import { stripMarkers } from './text/markers';
import type { AnyElement, Post } from './types';

// Components: an element, or a few elements together (logo, footer, handle, signature, ornament), saved once for the
// whole studio (data/components.json, or IndexedDB in the web edition) and placed in any post as an INSTANCE.
// An instance keeps its own place (x, y, width, height, rotation, layer, lock, stack); everything else (text, font,
// colours, effects, photo) is the component's. Editing that "look" on any instance changes the component, and every
// other instance in every post follows at once. Detach turns an instance back into a plain element.

export interface Component {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  variant?: { family: string; name: string; scale: number };
  parts: AnyElement[]; // full elements; a part's id is its key (instances point at it with component.part)
}

/** Fields each instance keeps for itself. Every other field is the component's look and is shared. */
const INSTANCE_KEYS = new Set(['id', 'x', 'y', 'width', 'height', 'rotation', 'zIndex', 'locked', 'hidden', 'name', 'slot', 'stack', 'stackGap', 'component']);

/** Page counters and dots are numbered per carousel slide: one shared look would fight the numbering. */
export const canBeComponent = (el: AnyElement): boolean => el.type !== 'counter' && el.type !== 'dots' && el.role !== 'slide-counter';

const same = (a: unknown, b: unknown) => a === b || (typeof a === 'object' && a !== null && JSON.stringify(a) === JSON.stringify(b));

/** True when both have the same look (instance fields are not compared; a missing field equals undefined). */
export function sameLook(a: AnyElement, b: AnyElement): boolean {
  const ra = a as unknown as Record<string, unknown>, rb = b as unknown as Record<string, unknown>;
  for (const k of new Set([...Object.keys(ra), ...Object.keys(rb)])) if (!INSTANCE_KEYS.has(k) && !same(ra[k], rb[k])) return false;
  return true;
}

/** `target`'s own fields with `from`'s look. Used both ways: instance <- component, and component part <- edited instance. */
export function applyLook<T extends AnyElement>(target: T, from: AnyElement): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(from)) if (!INSTANCE_KEYS.has(k)) out[k] = v;
  const own = target as unknown as Record<string, unknown>;
  for (const k of INSTANCE_KEYS) if (own[k] !== undefined) out[k] = own[k];
  return out as unknown as T;
}

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v));

// ── the list (loaded once, saved after each change) ─────────────────────
interface ComponentsState {
  list: Component[];
  loaded: boolean;
  error: string;
}
export const useComponents = create<ComponentsState>()(() => ({ list: [], loaded: false, error: '' }));

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving: Promise<void> | null = null;
let dirty = false;

function save(): Promise<void> {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  if (saving) return saving;
  saving = (async () => {
    while (dirty) {
      dirty = false;
      const snapshot = useComponents.getState().list;
      try {
        const res = await fetch('/api/components', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ components: snapshot }),
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error || `Saving components failed (${res.status}).`);
        }
        useComponents.setState({ error: '' });
      } catch (e) {
        console.error('Could not save the components', e);
        useComponents.setState({ error: e instanceof Error ? e.message : 'Could not save the components.' });
        dirty = true;
        break;
      }
    }
  })().finally(() => { saving = null; });
  return saving;
}

function scheduleSave() {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { void save(); }, 400);
}

/** Write any waiting change now (tests and page hide). */
export function flushComponents() {
  return save();
}

function setList(list: Component[]) { useComponents.setState({ list }); scheduleSave(); }
const byId = (id: string) => useComponents.getState().list.find((c) => c.id === id);
const partOf = (link: { id: string; part: string } | undefined) => (link ? byId(link.id)?.parts.find((p) => p.id === link.part) : undefined);

// ── keeping every instance like its component ───────────────────────────
// Store changes are watched here (after lib/editor/persistence/sync.ts, which saves the posts). An instance whose look was
// edited becomes the component's look; then every instance that differs gets it, in the same tick.
// Undo: the posts changed this way get their own undo step, made when the edit that caused it made one
// (a drag or slider makes its step on release, so the copies made during it wait in `waiting`).
let applying = false;
const waiting = new Map<string, Map<string, Post>>(); // source post id -> (changed post id -> that post before the gesture)

function syncInstances(s: ReturnType<typeof useEditorStore.getState>, prev: ReturnType<typeof useEditorStore.getState>) {
  if (applying || (s.posts === prev.posts && s.undoStack === prev.undoStack)) return;
  const restoring = history.restoring;
  const postsChanged = s.posts !== prev.posts;
  const before = new Map(prev.posts.map((p) => [p.id, p]));
  const changed = postsChanged ? s.posts.filter((p) => before.get(p.id) !== p) : [];

  // 1. edited instances become the component's look (the first edit of a part wins in one change)
  const sources = new Map<string, string>(); // `${component}:${part}` -> source post id
  let list = useComponents.getState().list;
  for (const post of changed) {
    const old = new Map(before.get(post.id)?.elements.map((e) => [e.id, e]) ?? []);
    for (const el of post.elements) {
      const master = partOf(el.component), was = old.get(el.id);
      // only an edit of an instance counts: a link that just appeared (insert, undo of Detach) takes the component's look
      if (!master || !was || was === el || was.component?.id !== el.component!.id || was.component.part !== el.component!.part) continue;
      if (sameLook(el, was) || sameLook(el, master)) continue;
      const key = `${el.component!.id}:${el.component!.part}`;
      if (sources.has(key)) continue;
      sources.set(key, post.id);
      // Only properties changed by this action belong to the edit. A delayed font or
      // layout correction must never publish an older value for a different property.
      const fields = el as unknown as Record<string, unknown>, previous = was as unknown as Record<string, unknown>;
      const patch: Record<string, unknown> = {};
      for (const key of new Set([...Object.keys(fields), ...Object.keys(previous)])) {
        if (!INSTANCE_KEYS.has(key) && !same(fields[key], previous[key])) patch[key] = fields[key];
      }
      list = list.map((c) => (c.id !== el.component!.id ? c : {
        ...c, updatedAt: Math.max(Date.now(), c.updatedAt + 1),
        parts: c.parts.map((p) => (p.id === master.id ? { ...p, ...patch } as AnyElement : p)),
      }));
    }
  }
  if (sources.size) setList(list);

  // 2. every instance that differs gets the look (all posts when a component changed, else only the changed posts)
  const scan = sources.size ? s.posts : changed;
  const next = new Map<string, Post>();
  for (const post of scan) {
    let touched = false;
    const elements = post.elements.map((el) => {
      const master = partOf(el.component);
      if (!master || sameLook(el, master)) return el;
      touched = true;
      return applyLook(el, master);
    });
    if (touched) next.set(post.id, { ...post, elements });
  }

  // 3. history for the other posts that changed
  const sourcePosts = new Set(sources.values());
  const steps = new Map<string, Post>(); // post id -> its copy before, to push as one undo step
  for (const src of sourcePosts) {
    const madeStep = s.undoStack[src] !== prev.undoStack[src];
    const wait = waiting.get(src) ?? new Map<string, Post>();
    for (const [id] of next) if (!sourcePosts.has(id) && !wait.has(id)) wait.set(id, s.posts.find((p) => p.id === id)!);
    if (restoring) waiting.delete(src);
    else if (madeStep) { for (const [id, old] of wait) steps.set(id, old); waiting.delete(src); }
    else waiting.set(src, wait);
  }
  // a drag / slider release only adds the source's undo step: the waiting copies get theirs now
  if (!restoring) for (const [src, wait] of waiting) {
    if (sourcePosts.has(src) || s.undoStack[src] === prev.undoStack[src]) continue;
    for (const [id, old] of wait) steps.set(id, old);
    waiting.delete(src);
  }
  // a post that got its own undo step in this change (an AI batch, finishHistoryGroup) needs no second one
  for (const id of [...steps.keys()]) if (s.undoStack[id] !== prev.undoStack[id]) steps.delete(id);
  if (!next.size && !steps.size) return;
  applying = true;
  try {
    useEditorStore.setState((st) => {
      const undoStack = { ...st.undoStack }, redoStack = { ...st.redoStack };
      for (const [id, old] of steps) { undoStack[id] = [...(undoStack[id] ?? []).slice(-MAX_HISTORY + 1), old]; redoStack[id] = []; }
      return { posts: next.size ? st.posts.map((p) => next.get(p.id) ?? p) : st.posts, undoStack, redoStack };
    });
  } finally { applying = false; }
}

let started: Promise<void> | null = null;
/** Load the components, bring every instance up to date, then keep them in step. Called once, after the posts loaded. */
export function startComponentSync(): Promise<void> {
  if (started) return started;
  started = (async () => {
    const res = await fetch('/api/components', { signal: AbortSignal.timeout(20000) });
    const data = await res.json().catch((e) => { console.error('The components reply was not JSON', e); return null; });
    if (!res.ok || !data || !Array.isArray(data.components)) throw new Error(data?.error || `Could not load components (${res.status}).`);
    useComponents.setState({ list: data.components, loaded: true, error: '' });
    reconcile();
    useEditorStore.subscribe(syncInstances);
    if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { void flushComponents(); });
  })().catch((e) => { started = null; useComponents.setState({ error: e instanceof Error ? e.message : 'Could not load components.' }); throw e; });
  return started;
}

/** A post saved after the component (e.g. the component file failed to save) wins: its instance becomes the look. Then all follow. */
function reconcile() {
  const posts = useEditorStore.getState().posts;
  let list = useComponents.getState().list, changed = false;
  const families = new Set(list.flatMap((c) => c.variant ? [c.variant.family] : []));
  list = list.map((c) => {
    // Switching or undoing a variant also saves the post, so its timestamp cannot
    // distinguish a stale copy from a deliberate edit of the component's look.
    if (c.variant || families.has(c.id)) return c;
    let comp = c;
    for (const part of c.parts) {
      let best: { el: AnyElement; at: number } | null = null;
      for (const post of posts) for (const el of post.elements) {
        if (el.component?.id !== c.id || el.component.part !== part.id || sameLook(el, part)) continue;
        const at = post.updatedAt ?? 0;
        if (at > comp.updatedAt && (!best || at > best.at)) best = { el, at };
      }
      if (best) { comp = { ...comp, updatedAt: best.at, parts: comp.parts.map((p) => (p.id === part.id ? applyLook(p, best!.el) : p)) }; changed = true; }
    }
    return comp;
  });
  if (changed) setList(list);
  const fixed = new Map<string, Post>();
  for (const post of posts) {
    let touched = false;
    const elements = post.elements.map((el) => { const m = partOf(el.component); if (!m || sameLook(el, m)) return el; touched = true; return applyLook(el, m); });
    if (touched) fixed.set(post.id, { ...post, elements });
  }
  if (fixed.size) useEditorStore.setState((s) => ({ posts: s.posts.map((p) => fixed.get(p.id) ?? p) }));
}

// ── actions ────────────────────────────────────────────────────────────
/** A short name: the first line of the first text part, or the element type. */
function nameFor(parts: AnyElement[]): string {
  const text = parts.map((p) => ('text' in p && typeof p.text === 'string' ? stripMarkers(p.text).split('\n')[0].trim() : '')).find(Boolean);
  const base = text ? (text.length > 24 ? `${text.slice(0, 23)}…` : text) : parts[0].type;
  return parts.length > 1 ? `${base} +${parts.length - 1}` : base;
}

/** Turn elements of the open post into one new component; they become its first instance. Returns the component, or null. */
export function makeComponent(ids?: string[]): Component | null {
  const st = useEditorStore.getState(), post = st.currentPost();
  if (!post || !useComponents.getState().loaded) return null;
  const want = new Set(ids ?? selectedIds(st));
  const chosen = post.elements.filter((e) => want.has(e.id) && !e.component && canBeComponent(e));
  if (!chosen.length) return null;
  const now = Date.now();
  const parts = chosen.map((e) => { const p = copy(e) as AnyElement & Record<string, unknown>; delete p.stack; delete p.stackGap; delete p.component; return p as AnyElement; });
  const comp: Component = { id: `c${uid()}`, name: nameFor(parts), createdAt: now, updatedAt: now, parts };
  setList([...useComponents.getState().list, comp]); // first, so the new links already match their component
  const instance = uid();
  const link = new Set(chosen.map((e) => e.id));
  commitElements(post, post.elements.map((e) => (link.has(e.id) ? ({ ...e, component: { id: comp.id, part: e.id, instance } } as AnyElement) : e)));
  return comp;
}

/** Place a component in the open post (one undo step), on top, and select it. Returns the new element ids. */
export function insertComponent(id: string): string[] {
  const comp = byId(id), post = useEditorStore.getState().currentPost();
  if (!comp || !post) return [];
  const top = Math.max(0, ...post.elements.map((e) => e.zIndex));
  const parts = [...comp.parts].sort((a, b) => a.zIndex - b.zIndex);
  const instance = uid();
  const added = parts.map((p, i) => ({ ...copy(p), id: uid(), zIndex: top + 1 + i, stack: undefined, stackGap: undefined, component: { id: comp.id, part: p.id, instance } }) as AnyElement);
  commitElements(post, [...post.elements, ...added]);
  const newIds = added.map((e) => e.id);
  useEditorStore.getState().setSelection(newIds, newIds[0]);
  return newIds;
}

/** Make these instances in the open post plain elements again (one undo step). They keep how they look now. */
export function detachInstances(ids: string[]) {
  const post = useEditorStore.getState().currentPost();
  if (!post) return;
  const want = new Set(ids);
  commitElements(post, post.elements.map((e) => {
    if (!want.has(e.id) || !e.component) return e;
    const plain = { ...e } as AnyElement & Record<string, unknown>;
    delete plain.component;
    return plain as AnyElement;
  }));
}

/** How many posts hold at least one instance of the component. */
export function usageCount(id: string, posts: Post[]): number {
  return posts.filter((p) => p.elements.some((e) => e.component?.id === id)).length;
}

export function variantFamily(component: Component, list: Component[]): Component[] {
  const root = component.variant?.family ?? component.id;
  return list.filter((c) => c.id === root || c.variant?.family === root);
}

function centre(parts: AnyElement[]) {
  return {
    x: (Math.min(...parts.map((e) => e.x - e.width / 2)) + Math.max(...parts.map((e) => e.x + e.width / 2))) / 2,
    y: (Math.min(...parts.map((e) => e.y - e.height / 2)) + Math.max(...parts.map((e) => e.y + e.height / 2))) / 2,
  };
}

function scaledBox(el: AnyElement, anchor: { x: number; y: number }, scale: number) {
  return { x: anchor.x + (el.x - anchor.x) * scale, y: anchor.y + (el.y - anchor.y) * scale, width: el.width * scale, height: el.height * scale };
}

export function createVariant(source: Component, label: string, scale: number): Component | undefined {
  const list = useComponents.getState().list;
  const name = label.trim();
  if (!name || name.length > 48 || !Number.isFinite(scale) || scale < 0.25 || scale > 4 || list.length >= 500) return;
  if (variantFamily(source, list).some((c) => c.variant?.name.toLowerCase() === name.toLowerCase())) return;
  const factor = scale / (source.variant?.scale ?? 1);
  const anchor = centre(source.parts);
  const now = Date.now();
  const component: Component = {
    ...source, id: 'c' + uid(), createdAt: now, updatedAt: now,
    variant: { family: source.variant?.family ?? source.id, name, scale },
    parts: source.parts.map((el) => ({ ...copy(el), ...scaledBox(el, anchor, factor), ...scaledContent(el, factor) }) as AnyElement),
  };
  setList([...list, component]);
  return component;
}

export function switchVariant(elementId: string, targetId: string) {
  const s = useEditorStore.getState(), post = s.currentPost();
  const element = post?.elements.find((e) => e.id === elementId);
  const link = element?.component;
  if (!post || !link) return;
  const from = byId(link.id), to = byId(targetId);
  if (!from || !to || from.id === to.id || (from.variant?.family ?? from.id) !== (to.variant?.family ?? to.id)) return;
  let group = post.elements.filter((e) => e.component?.id === from.id && e.component.instance === link.instance);
  // Old documents have no placement ID. For ambiguous repeated parts, use the user's selection.
  if (new Set(group.map((e) => e.component!.part)).size < group.length) {
    const selected = new Set([elementId, ...selectedIds(s)]);
    group = group.filter((e) => selected.has(e.id));
  }
  const ids = new Set(group.map((e) => e.id));
  const parts = new Map(to.parts.map((p) => [p.id, p]));
  const anchor = centre(group), instance = link.instance ?? uid();
  const factor = (to.variant?.scale ?? 1) / (from.variant?.scale ?? 1);
  commitElements(post, post.elements.map((e) => {
    const part = e.component && parts.get(e.component.part);
    if (!ids.has(e.id) || !part) return e;
    return { ...applyLook(e, part), ...scaledBox(e, anchor, factor), component: { id: to.id, part: part.id, instance } };
  }));
}
