import fs from 'fs';
import path from 'path';
import { loadConfig, ensureDir } from './config';

// Posts are plain JSON files: data/posts/<id>.json. Nothing is ever hard-deleted:
// removed posts are moved to data/_to_delete/.
export const postsDir = () => ensureDir(path.join(loadConfig().dataDir, 'posts'));
export const exportsDir = () => ensureDir(path.join(loadConfig().dataDir, 'exports'));
const trashDir = () => ensureDir(path.join(loadConfig().dataDir, '_to_delete'));

const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '');

export function listPosts(): unknown[] {
  const dir = postsDir();
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
    try {
      const post = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      // the file name is the post's id: a copied file with the same id inside (e.g. book.json made from
      // book_intro_03.json) would otherwise be two posts with one id — they would overwrite each other
      const id = f.replace(/\.json$/, '');
      if (post && post.id !== id) post.id = id;
      return post;
    } catch (e) { console.error(`Could not read post ${f}:`, e); return null; }
  }).filter(Boolean).sort((a: any, b: any) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

export function savePost(id: string, post: unknown) {
  const file = path.join(postsDir(), `${safeId(id)}.json`);
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(post, null, 2));
  fs.renameSync(tmp, file); // atomic: never leaves a half-written post
}

export function trashPost(id: string) {
  const file = path.join(postsDir(), `${safeId(id)}.json`);
  if (fs.existsSync(file)) fs.renameSync(file, path.join(trashDir(), `${safeId(id)}_${Date.now()}.json`));
}
