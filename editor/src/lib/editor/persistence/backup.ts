'use client';

import type { Post } from '../types';
import { validatePost } from './validate';

// A backup is one JSON file holding every post. On the web edition posts live only in
// this browser, so this is how people move work between devices or keep a safe copy.
const KIND = 'qabas-studio-backup';

function backupBlob(posts: Post[]): Blob {
  return new Blob([JSON.stringify({ kind: KIND, version: 1, savedAt: new Date().toISOString(), posts }, null, 1)], { type: 'application/json' });
}

function backupFileName(): string {
  return `qabas-backup-${new Date().toISOString().slice(0, 10)}.json`;
}

export function downloadBackup(posts: Post[]): void {
  const url = URL.createObjectURL(backupBlob(posts));
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName();
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** A recovery entry from the save queue: { id, post, revision }; post is null for an unsaved delete. */
const recoveryEntry = (v: unknown): v is { id: string; post: unknown } => record(v) && typeof v.id === 'string' && 'post' in v && !('elements' in v);

/**
 * Read a backup, a recovery copy ("Recovery copy" button: { documents: [{ id, post, revision }] }, or the bare
 * entry list), a list of posts, or a single exported post. Returns the valid posts and how many were skipped.
 * Recovery entries for an unsaved delete hold no post and are left out without counting as damaged.
 */
export async function readBackup(file: File): Promise<{ posts: Post[]; skipped: number }> {
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch (e) { throw new Error('This file is not a Qabas backup.', { cause: e }); }
  const list: unknown[] = Array.isArray(data) ? data
    : record(data) && Array.isArray(data.posts) ? data.posts
    : record(data) && Array.isArray(data.documents) ? data.documents
    : [data];
  const posts: Post[] = [];
  let skipped = 0;
  for (const raw of list) {
    const item = recoveryEntry(raw) ? raw.post : raw;
    if (item === null && recoveryEntry(raw)) continue;
    try { validatePost(item); posts.push(item); } catch (e) { skipped += 1; console.warn('Skipped a post from the backup:', e); }
  }
  if (!posts.length) throw new Error('This file is not a Qabas backup.');
  return { posts, skipped };
}
