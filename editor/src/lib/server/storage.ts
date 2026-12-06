import fs from 'fs';
import path from 'path';
import { loadConfig, ensureDir } from './config';
import { validatePost, validPostId } from '../editor/persistence/validate';
import type { Post } from '../editor/types';
import { randomUUID } from 'crypto';

// Posts are plain JSON files: data/posts/<id>.json. Nothing is ever hard-deleted:
// removed posts are moved to data/_to_delete/.
export const postsDir = () => ensureDir(path.join(loadConfig().dataDir, 'posts'));
export const exportsDir = () => ensureDir(path.join(loadConfig().dataDir, 'exports'));
const trashDir = () => ensureDir(path.join(loadConfig().dataDir, '_to_delete'));
const tombstone = (id: string) => path.join(ensureDir(path.join(loadConfig().dataDir, 'deleted-posts')), `${safeId(id)}.json`);

function safeId(id: string) {
  if (!validPostId(id)) throw new StorageError('Invalid post ID.', 400);
  return id;
}

export class StorageError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

function checkRevision(file: string, expected?: number) {
  const current = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) as Post : null;
  if (expected !== undefined && (current?.revision ?? 0) !== expected) throw new StorageError('This post changed in another tab. Download your recovery copy, then reload to see the latest saved version.', 409);
  return current?.revision ?? 0;
}

export function listPosts(): Post[] {
  const dir = postsDir();
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f): Post | null => {
    try {
      const post = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      // the file name is the post's id: a copied file with the same id inside (e.g. book.json made from
      // book_intro_03.json) would otherwise be two posts with one id — they would overwrite each other
      const id = f.replace(/\.json$/, '');
      if (post && post.id !== id) post.id = id;
      return post;
    } catch (e) { console.error(`Could not read post ${f}:`, e); return null; }
  }).filter((p): p is Post => p !== null).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

export function savePost(id: string, post: unknown, expected?: number) {
  try { validatePost(post, id); } catch (e) { throw new StorageError((e as Error).message, 400); }
  const file = path.join(postsDir(), `${safeId(id)}.json`);
  if (fs.existsSync(tombstone(id))) throw new StorageError('This post was deleted in another tab. Download your recovery copy before reloading.', 409);
  const revision = checkRevision(file, expected) + 1;
  const tmp = `${file}.${randomUUID()}.tmp`;
  const saved = { ...post, revision, updatedAt: Date.now() };
  fs.writeFileSync(tmp, JSON.stringify(saved, null, 2));
  fs.renameSync(tmp, file); // atomic: never leaves a half-written post
  return { revision, updatedAt: saved.updatedAt };
}

export function trashPost(id: string, expected?: number) {
  const file = path.join(postsDir(), `${safeId(id)}.json`);
  checkRevision(file, expected);
  fs.writeFileSync(tombstone(id), JSON.stringify({ id, deletedAt: Date.now() }));
  if (fs.existsSync(file)) fs.renameSync(file, path.join(trashDir(), `${safeId(id)}_${Date.now()}_${randomUUID()}.json`));
}
