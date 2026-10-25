// The web edition has no server. This answers the studio's own `/api/*` calls inside the browser,
// with the same rules as the local server (src/lib/server/*): revisions and conflict checks,
// tombstones, nothing hard-deleted (removed posts go to the 'trash' store), validated writes.
// Fonts and photos come from static JSON made at build time by scripts/build-web.mjs.
import { idbAll, idbDel, idbGet, idbPut, askPersistent } from './idb';
import { validatePost, validPostId, validateComponentList } from '../editor/validate';
import { summarizeFeedback, type Feedback } from '../editor/feedbackSummary';
import type { Post } from '../editor/types';
import type { ContentPost } from '../content/content';

class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const kv = <T>(key: string, fallback: T) => idbGet<T>('kv', key).then((v) => v ?? fallback);

// ── posts (mirrors server/storage.ts) ─────────────────────────────────────
function revisionHeader(req: Request): number | undefined {
  const v = req.headers.get('if-match');
  if (v === null) return undefined;
  if (!/^\d+$/.test(v) || !Number.isSafeInteger(Number(v))) throw new ApiError('Invalid post revision.', 400);
  return Number(v);
}
async function checkRevision(id: string, expected?: number) {
  const current = await idbGet<Post>('posts', id);
  if (expected !== undefined && (current?.revision ?? 0) !== expected) throw new ApiError('This post changed in another tab. Download your recovery copy, then reload to see the latest saved version.', 409);
  return current?.revision ?? 0;
}
async function savePost(id: string, post: unknown, expected?: number) {
  if (!validPostId(id)) throw new ApiError('Invalid post ID.', 400);
  try { validatePost(post, id); } catch (e) { throw new ApiError((e as Error).message, 400); }
  if (await idbGet('tombstones', id)) throw new ApiError('This post was deleted in another tab. Download your recovery copy before reloading.', 409);
  const revision = (await checkRevision(id, expected)) + 1;
  const saved = { ...(post as Post), revision, updatedAt: Date.now() };
  await idbPut('posts', id, saved);
  return { revision, updatedAt: saved.updatedAt };
}
async function trashPost(id: string, expected?: number) {
  if (!validPostId(id)) throw new ApiError('Invalid post ID.', 400);
  await checkRevision(id, expected);
  const current = await idbGet<Post>('posts', id);
  await idbPut('tombstones', id, { id, deletedAt: Date.now() });
  if (current) { await idbPut('trash', `${id}_${Date.now()}`, current); await idbDel('posts', id); }
}

// ── content library (mirrors server/content.ts) ───────────────────────────
type ReviewStatus = 'needs_checking' | 'checked' | 'wrong';
interface ReviewEntry { status: ReviewStatus; postIds: string[] }
const library = () => kv<ContentPost[]>('content.library', []);
const review = () => kv<Record<string, ReviewEntry>>('content.review', {});

// ── static catalogues made at build time ──────────────────────────────────
const staticJson = <T>(file: string, fallback: T): Promise<T> => fetchOriginal(file).then((r) => (r.ok ? (r.json() as Promise<T>) : fallback)).catch((e) => { console.error(`Could not load ${file}:`, e); return fallback; });
let coverage: Promise<Record<string, [number, number][]>> | null = null;
function missingGlyphs(cov: Record<string, [number, number][]>, family: string, text: string): string[] {
  const ranges = cov[family];
  if (!ranges) return ['__family_not_found__'];
  const missing = new Set<string>();
  for (const ch of new Set(Array.from(text))) {
    const cp = ch.codePointAt(0)!;
    if (cp <= 0x20 || cp === 0x200c || cp === 0x200d) continue; // spaces and joiners
    if (!ranges.some(([a, b]) => cp >= a && cp <= b)) missing.add(ch);
  }
  return [...missing];
}

async function route(req: Request, path: string): Promise<Response> {
  const m = req.method;
  const body = async <T>() => (await req.json()) as T;
  let mm: RegExpMatchArray | null;

  if (path === '/api/posts' && m === 'GET') return json({ posts: (await idbAll<Post>('posts')).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)) });
  if ((mm = path.match(/^\/api\/posts\/([^/]+)$/))) {
    const id = decodeURIComponent(mm[1]);
    if (m === 'PUT') return json({ ok: true, ...(await savePost(id, await body(), revisionHeader(req))) });
    if (m === 'DELETE') { await trashPost(id, revisionHeader(req)); return json({ ok: true }); }
  }

  if (path === '/api/taste') {
    const cur = await kv('taste', { bannedFonts: [] as string[], rules: [] as string[], favoriteFonts: [] as string[], unfavoriteFonts: [] as string[] });
    if (m === 'GET') return json({ ...cur, feedback: summarizeFeedback(await kv<Feedback[]>('feedback', [])) });
    if (m === 'PUT') {
      const b = await body<Record<string, unknown>>();
      const uniq = (a: unknown, d: string[]) => [...new Set((Array.isArray(a) ? a.map(String) : d).filter(Boolean))];
      const clean = { bannedFonts: uniq(b.bannedFonts, cur.bannedFonts), rules: (Array.isArray(b.rules) ? b.rules.map(String) : cur.rules).filter((r) => r.trim()), favoriteFonts: uniq(b.favoriteFonts, cur.favoriteFonts), unfavoriteFonts: uniq(b.unfavoriteFonts, cur.unfavoriteFonts) };
      await idbPut('kv', 'taste', clean);
      return json(clean);
    }
  }
  if (path === '/api/feedback') {
    const all = await kv<Feedback[]>('feedback', []);
    if (m === 'GET') return json({ feedback: all });
    if (m === 'POST') {
      const f = await body<Feedback>();
      if (f.rating !== 'like' && f.rating !== 'dislike') return json({ ok: false, error: 'rating must be like or dislike' }, 400);
      await idbPut('kv', 'feedback', [...all, { ...f, at: Date.now() }].slice(-2000));
      return json({ ok: true });
    }
  }
  if (path === '/api/components') {
    if (m === 'GET') return json(await kv('components', { components: [] as unknown[] }));
    if (m === 'PUT') {
      const b = await body<unknown>();
      try { validateComponentList(b); } catch (e) { throw new ApiError((e as Error).message, 400); }
      await idbPut('kv', 'components', { components: b.components });
      return json({ ok: true, count: b.components.length });
    }
  }
  if (path === '/api/profile') {
    if (m === 'GET') return json(await kv('profile', { activePresetId: null }));
    if (m === 'PUT') { const b = await body<{ activePresetId?: unknown }>(); const p = { activePresetId: typeof b.activePresetId === 'string' ? b.activePresetId : null }; await idbPut('kv', 'profile', p); return json(p); }
  }

  if (path === '/api/content') {
    if (m === 'GET') return json({ posts: await library(), review: await review() });
    if (m === 'POST') {
      const b = await body<{ posts?: ContentPost[] }>();
      if (!Array.isArray(b.posts) || !b.posts.length) return json({ error: 'No posts to import.' }, 400);
      const byId = new Map((await library()).map((p) => [p.id, p]));
      let added = 0, updated = 0;
      for (const p of b.posts) { if (byId.has(p.id)) updated++; else added++; byId.set(p.id, p); }
      const posts = [...byId.values()].sort((a, c) => a.day - c.day || a.id.localeCompare(c.id));
      await idbPut('kv', 'content.library', posts);
      return json({ added, updated, total: posts.length });
    }
    if (m === 'PATCH') {
      const b = await body<{ id?: string; status?: ReviewStatus; postId?: string }>();
      if (!b.id) return json({ error: 'Missing id.' }, 400);
      if (b.status && !['needs_checking', 'checked', 'wrong'].includes(b.status)) return json({ error: 'Unknown status.' }, 400);
      const all = await review();
      const cur = all[b.id] ?? { status: 'needs_checking', postIds: [] };
      if (b.status) cur.status = b.status;
      if (b.postId && !cur.postIds.includes(b.postId)) cur.postIds.push(b.postId);
      all[b.id] = cur;
      await idbPut('kv', 'content.review', all);
      return json(cur);
    }
    if (m === 'DELETE') {
      const b = await body<{ ids?: string[] }>();
      if (!Array.isArray(b.ids) || !b.ids.length) return json({ error: 'Missing ids.' }, 400);
      const ids = b.ids.map(String);
      const cur = await library();
      const gone = cur.filter((p) => ids.includes(p.id));
      if (!gone.length) return json({ removed: 0 });
      await idbPut('kv', 'content.removed', [...(await kv<unknown[]>('content.removed', [])), { at: Date.now(), posts: gone }]);
      await idbPut('kv', 'content.library', cur.filter((p) => !ids.includes(p.id)));
      return json({ removed: gone.length });
    }
  }

  if (path === '/api/fonts' && m === 'GET') return json({ families: await staticJson('/hosted/fonts.json', []), folders: [] });
  if (path === '/api/fonts/check' && m === 'POST') {
    const { items } = await body<{ items?: { id: string; family: string; text: string }[] }>();
    coverage ??= staticJson('/hosted/coverage.json', {});
    const cov = await coverage;
    return json({ results: Object.fromEntries((items ?? []).map((it) => [it.id, missingGlyphs(cov, it.family, it.text)])) });
  }
  if (path === '/api/photos' && m === 'GET') return json({ photos: await staticJson('/hosted/photos.json', []), folders: [] });
  // scholar quotes belong to the local studio only
  if (path === '/api/quotes') return m === 'GET' ? json({ scholars: [], quotes: [] }) : json({ error: 'Quotes are only in the local studio.' }, 404);
  // the PNG is downloaded by the browser itself; there is no exports folder on the web
  if (path === '/api/exports' && m === 'POST') {
    const { fileName, dataUrl } = await body<{ fileName?: string; dataUrl?: string }>();
    if (typeof fileName !== 'string' || !fileName.endsWith('.png') || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) return json({ ok: false, error: 'Provide a PNG filename and PNG image.' }, 400);
    return json({ ok: true, fileName, url: '' });
  }
  if (path === '/api/assistant' && m === 'GET') return json({ installed: false, hosted: true });
  return json({ ok: false, error: `${m} ${path} is not available in the web edition.` }, 404);
}

let fetchOriginal: typeof fetch = (input, init) => fetch(input, init);

/** Route same-origin `/api/*` requests to the in-browser handlers. Call once, before the editor boots. */
export function installBrowserApi() {
  const w = window as unknown as { __qabasApi?: boolean };
  if (w.__qabasApi) return;
  w.__qabasApi = true;
  const native = window.fetch.bind(window);
  fetchOriginal = native;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return native(input, init);
    const req = input instanceof Request ? new Request(input, init) : new Request(url, init);
    try { return await route(req, url.pathname); }
    catch (e) {
      console.error(`Web edition ${req.method} ${url.pathname} failed:`, e);
      const status = e instanceof ApiError ? e.status : e instanceof SyntaxError ? 400 : 500;
      return json({ ok: false, error: e instanceof Error ? e.message : 'Browser storage failed.' }, status);
    }
  };
  void askPersistent();
}
