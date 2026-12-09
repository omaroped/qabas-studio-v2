import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { loadConfig, ensureDir } from './config';
import type { ContentPost } from '../content/content';

// The content library on disk: data/content/library.json (the posts the content AI wrote)
// and data/content/review.json (Omar's review status + which studio posts were made from each one).
export type ReviewStatus = 'needs_checking' | 'checked' | 'wrong';
export interface ReviewEntry { status: ReviewStatus; postIds: string[] }

const dir = () => ensureDir(path.join(loadConfig().dataDir, 'content'));
const libFile = () => path.join(dir(), 'library.json');
const reviewFile = () => path.join(dir(), 'review.json');

/** No file yet = fallback. A broken file throws, so the next write cannot replace the library with an empty one. */
function readJson<T>(file: string, fallback: T): T {
  let text: string;
  try { text = fs.readFileSync(file, 'utf8'); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw e;
  }
  return JSON.parse(text) as T;
}
function writeJson(file: string, data: unknown) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file); // atomic
}

export const loadLibrary = () => readJson<{ posts: ContentPost[] }>(libFile(), { posts: [] }).posts;
export const loadReview = () => readJson<Record<string, ReviewEntry>>(reviewFile(), {});

/** Add or replace posts by id. When the posts really change, the previous library is kept as library.<time>.json
 *  (never lost). An import that changes nothing (the bot re-imports on every message) writes nothing, so the
 *  backups no longer pile up. */
export function mergeLibrary(incoming: ContentPost[]) {
  const current = loadLibrary();
  const byId = new Map(current.map((p) => [p.id, p]));
  let added = 0, updated = 0;
  for (const p of incoming) { if (byId.has(p.id)) updated++; else added++; byId.set(p.id, p); }
  const posts = [...byId.values()].sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
  if (JSON.stringify(posts) === JSON.stringify(current)) return { added: 0, updated: 0, total: posts.length };
  if (current.length && fs.existsSync(libFile())) fs.copyFileSync(libFile(), path.join(dir(), `library.${Date.now()}.json`));
  writeJson(libFile(), { posts, updatedAt: Date.now() });
  return { added, updated, total: posts.length };
}

/** Take posts out of the library. Never deleted: they are appended to data/content/_removed.json. */
export function removeFromLibrary(ids: string[]) {
  const current = loadLibrary();
  const gone = current.filter((p) => ids.includes(p.id));
  if (!gone.length) return { removed: 0 };
  const trash = path.join(dir(), '_removed.json');
  writeJson(trash, [...readJson<unknown[]>(trash, []), { at: Date.now(), posts: gone }]);
  writeJson(libFile(), { posts: current.filter((p) => !ids.includes(p.id)), updatedAt: Date.now() });
  return { removed: gone.length };
}

export function updateReview(id: string, patch: { status?: ReviewStatus; postId?: string }) {
  const all = loadReview();
  const cur = all[id] ?? { status: 'needs_checking', postIds: [] };
  if (patch.status) cur.status = patch.status;
  if (patch.postId && !cur.postIds.includes(patch.postId)) cur.postIds.push(patch.postId);
  all[id] = cur;
  writeJson(reviewFile(), all);
  return cur;
}
