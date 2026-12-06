'use client';

// Find & replace across the text of the open post or of a whole carousel set.
// Search runs on the VISIBLE text (the inline markers ==, *, **, [[ ]], {colour|…} are never searched or broken):
// each line is parsed with parseMarkers, matches are found in the plain text, and only the segments a match touches
// change. "Ignore tashkeel" matches خير with خَيْر; the marks of text that is not replaced are never touched.
import { create } from 'zustand';
import { useEditorStore } from '../store';
import { slidesOf } from '../carousel/carousel';
import { parseMarkers, stripTashkeel, Segment } from './markers';
import type { Post } from '../types';

export type FindScope = 'post' | 'set';

interface FindState { open: boolean; query: string; replacement: string; ignoreTashkeel: boolean; scope: FindScope; active: number }

export const useFindReplace = create<FindState & { set: (patch: Partial<FindState>) => void }>((set) => ({
  open: false, query: '', replacement: '', ignoreTashkeel: true, scope: 'post', active: 0, set: (patch) => set(patch),
}));

const MAX_HISTORY = 60;
const isTashkeel = (c: string) => stripTashkeel(c) === '';
const lower = (s: string) => s.replace(/[\s\S]/g, (c) => { const l = c.toLowerCase(); return l.length === c.length ? l : c; });

/** [start, end) ranges of `query` in the plain text `vis`. With ignoreTashkeel the marks are skipped on both sides and the matched word keeps its own trailing marks inside the range. */
export function findRanges(vis: string, query: string, ignoreTashkeel: boolean): [number, number][] {
  const out: [number, number][] = [];
  if (!query) return out;
  let hay = vis, needle = query;
  const map: number[] = [];
  if (ignoreTashkeel) {
    hay = ''; needle = stripTashkeel(query);
    for (let i = 0; i < vis.length; i++) if (!isTashkeel(vis[i])) { hay += vis[i]; map.push(i); }
  }
  if (!needle) return out;
  hay = lower(hay); needle = lower(needle);
  for (let from = 0; ;) {
    const at = hay.indexOf(needle, from);
    if (at < 0) break;
    const stop = at + needle.length;
    let start = at, end = stop;
    if (ignoreTashkeel) { start = map[at]; end = map[stop - 1] + 1; while (end < vis.length && isTashkeel(vis[end])) end++; }
    out.push([start, end]);
    from = stop;
  }
  return out;
}

const OPEN: Record<string, [string, string]> = { highlight: ['==', '=='], accent: ['*', '*'], bold: ['**', '**'], tag: ['[[', ']]'] };
function serialize(segs: Segment[]): string {
  return segs.map((s) => {
    if (!s.text) return '';
    if (s.kind === 'plain') return s.text;
    if (s.kind === 'color') return `{${s.color}|${s.text}}`;
    const [o, c] = OPEN[s.kind];
    return o + s.text + c;
  }).join('');
}

/** Number of matches in one element's text. */
export function countInText(text: string, query: string, ignoreTashkeel: boolean): number {
  return text.split('\n').reduce((n, line) => n + findRanges(parseMarkers(line).map((s) => s.text).join(''), query, ignoreTashkeel).length, 0);
}

/** Replace the matches of one text (all, or only the `only`-th counting from 0 across its lines). Marker syntax is kept. */
export function replaceInText(text: string, query: string, replacement: string, ignoreTashkeel: boolean, only?: number): { text: string; count: number } {
  let seen = 0, count = 0;
  const lines = text.split('\n').map((line) => {
    const segs = parseMarkers(line);
    const vis = segs.map((s) => s.text).join('');
    const all = findRanges(vis, query, ignoreTashkeel);
    const ranges = all.filter((_, k) => only === undefined || seen + k === only);
    seen += all.length;
    if (!ranges.length) return line;
    count += ranges.length;
    let pos = 0;
    const next = segs.map((s) => {
      const a = pos, b = pos + s.text.length; pos = b;
      let out = '', at = a;
      for (const [ms, me] of ranges) {
        if (me <= a || ms >= b) continue;
        out += s.text.slice(at - a, Math.max(at, ms) - a);
        if (ms >= a) out += replacement; // the segment that holds the start of a match receives the replacement
        at = Math.max(at, Math.min(me, b));
      }
      return { ...s, text: out + s.text.slice(at - a) };
    });
    return serialize(next);
  });
  return { text: lines.join('\n'), count };
}

const textOf = (e: unknown): string | null => { const t = (e as { text?: unknown }).text; return typeof t === 'string' ? t : null; };

/** The posts a search covers: the open post, or every slide of its carousel set. */
export function scopePosts(posts: Post[], currentPostId: string | null, scope: FindScope): Post[] {
  const cur = posts.find((p) => p.id === currentPostId);
  if (!cur) return [];
  return scope === 'set' && cur.carousel ? slidesOf(posts, cur.carousel.id) : [cur];
}

export interface FoundMatch { postId: string; elementId: string; n: number }

/** Every match, in reading order (post, then layer order of the elements, then position in the text). */
export function listMatches(posts: Post[], query: string, ignoreTashkeel: boolean): FoundMatch[] {
  const out: FoundMatch[] = [];
  for (const p of posts) for (const e of p.elements) {
    const t = textOf(e);
    if (t === null) continue;
    for (let n = 0, c = countInText(t, query, ignoreTashkeel); n < c; n++) out.push({ postId: p.id, elementId: e.id, n });
  }
  return out;
}

/** Replace in the scope: every match, or only `target`. One undo step per changed post. Returns how many matches and posts changed. */
export function applyReplace(scope: FindScope, query: string, replacement: string, ignoreTashkeel: boolean, target?: FoundMatch): { matches: number; posts: number } {
  let matches = 0, changedPosts = 0;
  useEditorStore.setState((s) => {
    const covered = new Set(scopePosts(s.posts, s.currentPostId, scope).map((p) => p.id));
    const undoStack = { ...s.undoStack }, redoStack = { ...s.redoStack };
    const posts = s.posts.map((p) => {
      if (!covered.has(p.id) || (target && target.postId !== p.id)) return p;
      let changed = false;
      const elements = p.elements.map((e) => {
        const t = textOf(e);
        if (t === null || (target && target.elementId !== e.id)) return e;
        const r = replaceInText(t, query, replacement, ignoreTashkeel, target?.n);
        if (!r.count || r.text === t) return e;
        changed = true; matches += r.count;
        return { ...e, text: r.text } as typeof e;
      });
      if (!changed) return p;
      changedPosts++;
      undoStack[p.id] = [...(undoStack[p.id] || []).slice(-MAX_HISTORY + 1), JSON.parse(JSON.stringify(p))];
      redoStack[p.id] = [];
      return { ...p, elements };
    });
    return changedPosts ? { posts, undoStack, redoStack } : {};
  });
  return { matches, posts: changedPosts };
}
