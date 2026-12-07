'use client';

import type { Post } from '../types';
import { validatePost } from './validate';
import { setKey, type Version } from './versions';
import { HOSTED } from '../../hosted/mode';
import { localDate } from '@/lib/utils';

// A backup is one JSON file holding every post and what belongs to them: version history, studio components,
// the brand identity, taste rules, the content library, and (web edition) uploaded fonts whose licence allows
// it. On the web edition all of this lives only in this browser, so this is how people move work between
// devices or keep a safe copy. Restoring adds; it never overwrites newer work already here.
const KIND = 'qabas-studio-backup';

export interface BackupExtras {
  versions?: Record<string, Version[]>;
  components?: unknown[];
  profile?: { brandKit?: unknown };
  taste?: { bannedFonts?: string[]; rules?: string[]; favoriteFonts?: string[]; unfavoriteFonts?: string[] };
  content?: { posts?: { id: string }[]; review?: Record<string, { status?: string; postIds?: string[] }> };
  fonts?: { name: string; family: string; data: string }[];
}

async function getJson<T>(url: string): Promise<T | undefined> {
  const res = await fetch(url, { cache: 'no-store' });
  if (res.status === 404) return undefined;   // not part of this edition
  if (!res.ok) throw new Error(`The backup could not read ${url} (${res.status}).`);
  return res.json() as Promise<T>;
}

/** Everything besides the posts, read through the studio API (same code for the web edition and the local studio). */
async function collectExtras(posts: Post[]): Promise<{ extras: BackupExtras; leftOut: string[] }> {
  const keys = [...new Set(posts.map((p) => (p.carousel ? setKey(p.carousel.id) : p.id)))];
  const versions: Record<string, Version[]> = {};
  for (const key of keys) {
    const list = await getJson<{ versions?: { id: string }[] }>(`/api/versions/${encodeURIComponent(key)}`);
    const full: Version[] = [];
    for (const meta of [...(list?.versions ?? [])].reverse()) {   // oldest first, so restoring keeps the order
      const one = await getJson<{ version?: Version }>(`/api/versions/${encodeURIComponent(key)}?id=${encodeURIComponent(meta.id)}`);
      if (one?.version) full.push(one.version);
    }
    if (full.length) versions[key] = full;
  }
  const [components, profile, taste, content] = await Promise.all([
    getJson<{ components?: unknown[] }>('/api/components'),
    getJson<{ brandKit?: unknown }>('/api/profile'),
    getJson<BackupExtras['taste'] & { feedback?: unknown }>('/api/taste'),
    getJson<BackupExtras['content']>('/api/content'),
  ]);
  let fonts: BackupExtras['fonts'] = [], leftOut: string[] = [];
  if (HOSTED) ({ fonts, leftOut } = await (await import('../../hosted/fonts')).portableFonts());
  const tasteLists = taste ? { bannedFonts: taste.bannedFonts, rules: taste.rules, favoriteFonts: taste.favoriteFonts, unfavoriteFonts: taste.unfavoriteFonts } : undefined;
  return {
    extras: {
      versions, components: components?.components ?? [], profile: profile?.brandKit ? { brandKit: profile.brandKit } : {},
      taste: tasteLists, content: content ? { posts: content.posts ?? [], review: content.review ?? {} } : undefined, fonts,
    },
    leftOut,
  };
}

function backupFileName(): string {
  return `qabas-backup-${localDate()}.json`;
}

/** Download the full backup. Returns the uploaded fonts left out because their licence does not allow copying. */
export async function downloadBackup(posts: Post[]): Promise<{ leftOutFonts: string[] }> {
  const { extras, leftOut } = await collectExtras(posts);
  const blob = new Blob([JSON.stringify({ kind: KIND, version: 2, savedAt: new Date().toISOString(), posts, ...extras }, null, 1)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName();
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { leftOutFonts: leftOut };
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** A recovery entry from the save queue: { id, post, revision }; post is null for an unsaved delete. */
const recoveryEntry = (v: unknown): v is { id: string; post: unknown } => record(v) && typeof v.id === 'string' && 'post' in v && !('elements' in v);

/**
 * Read a backup, a recovery copy ("Recovery copy" button: { documents: [{ id, post, revision }] }, or the bare
 * entry list), a list of posts, or a single exported post. Returns the valid posts and how many were skipped.
 * Recovery entries for an unsaved delete hold no post and are left out without counting as damaged.
 */
export async function readBackup(file: File): Promise<{ posts: Post[]; skipped: number; extras: BackupExtras }> {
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
  const extras: BackupExtras = record(data) && data.kind === KIND ? data as BackupExtras : {};
  return { posts, skipped, extras };
}

export interface RestoreReport { versions: number; components: number; fonts: number; content: number; identity: 'restored' | 'kept' | 'none'; problems: string[] }

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) {
    const reply = await res.json().catch((e) => { console.warn('Restore: unreadable reply', e); return null; });
    throw new Error(reply?.error || `${method} ${url} failed (${res.status})`);
  }
  return res.json().catch((e) => { console.warn('Restore: unreadable reply', e); return null; });
}

/**
 * Put back what came with the posts, adding only: versions follow their posts to the new ids (`imported` is the
 * file's posts and `added` the copies the store made of them, in the same order); components, content and taste
 * items already here are kept; the brand identity is used only when this studio has none yet. One part failing
 * does not stop the others; its problem is reported.
 */
export async function restoreExtras(extras: BackupExtras, imported: Post[], added: Post[]): Promise<RestoreReport> {
  const report: RestoreReport = { versions: 0, components: 0, fonts: 0, content: 0, identity: 'none', problems: [] };
  const attempt = async (what: string, run: () => Promise<void>) => {
    try { await run(); } catch (e) { console.error(`Restore: ${what} failed`, e); report.problems.push(`${what}: ${(e as Error).message}`); }
  };
  const newKey = new Map<string, string>(), newId = new Map<string, string>(), newSet = new Map<string, string>();
  imported.forEach((p, i) => {
    const copy = added[i];
    if (!copy) return;
    newId.set(p.id, copy.id);
    if (p.carousel && copy.carousel) { newSet.set(p.carousel.id, copy.carousel.id); newKey.set(setKey(p.carousel.id), setKey(copy.carousel.id)); }
    else newKey.set(p.id, copy.id);
  });
  // A set version names its slides by id: point them at the restored copies, or restoring that version later
  // would add the slides again as new posts instead of putting the restored ones back.
  const moved = (s: Post): Post => ({
    ...s, id: newId.get(s.id) ?? s.id,
    ...(s.carousel ? { carousel: { ...s.carousel, id: newSet.get(s.carousel.id) ?? s.carousel.id } } : {}),
  });
  for (const [key, list] of Object.entries(extras.versions ?? {})) {
    const target = newKey.get(key);
    if (!target || !Array.isArray(list)) continue;
    await attempt('versions', async () => {
      for (const v of list) {
        await send(`/api/versions/${encodeURIComponent(target)}`, 'POST', Array.isArray(v.slides) ? { ...v, slides: v.slides.map(moved) } : v);
        report.versions++;
      }
    });
  }
  if (Array.isArray(extras.components) && extras.components.length) await attempt('components', async () => {
    const current = (await getJson<{ components?: { id?: string }[] }>('/api/components'))?.components ?? [];
    const have = new Set(current.map((c) => c.id));
    const fresh = extras.components!.filter((c) => record(c) && !have.has(c.id as string));
    if (fresh.length) { await send('/api/components', 'PUT', { components: [...current, ...fresh] }); report.components = fresh.length; }
  });
  if (extras.profile?.brandKit) await attempt('brand identity', async () => {
    const current = await getJson<{ activePresetId?: string | null; brandKit?: unknown }>('/api/profile');
    if (current?.brandKit) { report.identity = 'kept'; return; }
    await send('/api/profile', 'PUT', { activePresetId: current?.activePresetId ?? null, brandKit: extras.profile!.brandKit });
    report.identity = 'restored';
  });
  if (extras.taste) await attempt('taste', async () => {
    const current = (await getJson<Required<NonNullable<BackupExtras['taste']>>>('/api/taste'));
    if (!current) return;
    const join = (a: unknown, b: unknown) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].map(String))];
    await send('/api/taste', 'PUT', {
      bannedFonts: join(current.bannedFonts, extras.taste!.bannedFonts), rules: join(current.rules, extras.taste!.rules),
      favoriteFonts: join(current.favoriteFonts, extras.taste!.favoriteFonts), unfavoriteFonts: join(current.unfavoriteFonts, extras.taste!.unfavoriteFonts),
    });
  });
  if (Array.isArray(extras.content?.posts) && extras.content.posts.length) await attempt('content library', async () => {
    const current = await getJson<{ posts?: { id: string }[] }>('/api/content');
    if (!current) return;
    const have = new Set((current.posts ?? []).map((p) => p.id));
    const fresh = extras.content!.posts!.filter((p) => record(p) && !have.has(p.id));
    if (!fresh.length) return;
    await send('/api/content', 'POST', { posts: fresh });
    for (const p of fresh) {
      const seen = extras.content!.review?.[p.id];
      if (seen?.status) await send('/api/content', 'PATCH', { id: p.id, status: seen.status });
      // posts made from it point to the restored copies
      for (const old of Array.isArray(seen?.postIds) ? seen.postIds : []) if (newId.has(old)) await send('/api/content', 'PATCH', { id: p.id, postId: newId.get(old) });
    }
    report.content = fresh.length;
  });
  if (HOSTED && Array.isArray(extras.fonts)) for (const f of extras.fonts) await attempt(`font ${f.family}`, async () => {
    const bytes = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
    const form = new FormData();
    form.append('font', new File([bytes], f.name));
    const res = await fetch('/api/fonts', { method: 'POST', body: form });
    if (!res.ok) throw new Error(`upload failed (${res.status})`);
    report.fonts++;
  });
  return report;
}
