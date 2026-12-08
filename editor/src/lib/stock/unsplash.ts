// Stock photo search (Unsplash). Shared by the laptop studio (src/app/api/stock) and the web edition
// (functions/stock, Cloudflare Pages Functions), so it uses only fetch: no Node APIs here.
// The key never reaches the browser: both callers read it on the server and pass it in.

export type StockPhoto = { id: string; thumb: string; full: string; width: number; height: number; by: string; byUrl: string; page: string; alt: string };
export type StockResult = { photos: StockPhoto[]; total: number; more: boolean };
export type StockEnv = { UNSPLASH_ACCESS_KEY?: string; UNSPLASH_API_BASE?: string };

const API = 'https://api.unsplash.com';
const IMAGE_HOSTS = ['images.unsplash.com'];
const PER_PAGE = 30; // the most Unsplash gives per request
const CREDIT = 'utm_source=qabas_studio&utm_medium=referral'; // Unsplash asks for these on every link back to it
export const NO_KEY = 'no-key';

type UnsplashPhoto = { id: string; width: number; height: number; alt_description?: string | null; urls: { raw: string; small: string }; links: { html: string }; user: { name: string; links: { html: string } } };

const json = (data: unknown, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } });
const sized = (raw: string, width: number) => { const u = new URL(raw); u.searchParams.set('w', String(width)); u.searchParams.set('q', '85'); u.searchParams.set('fm', 'jpg'); u.searchParams.set('fit', 'max'); return u.href; };
const credit = (link: string) => `${link}${link.includes('?') ? '&' : '?'}${CREDIT}`;

/** GET …/search?q=&page= → { photos, total, more }. An empty q gives Unsplash's newest editorial photos. */
export async function stockSearch(url: URL, env: StockEnv): Promise<Response> {
  const key = (env.UNSPLASH_ACCESS_KEY ?? '').trim();
  if (!key) return json({ error: 'The photo search has no Unsplash key yet.', code: NO_KEY }, 503);
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 120);
  const page = Math.min(Math.max(Number(url.searchParams.get('page')) || 1, 1), 100);
  const base = env.UNSPLASH_API_BASE || API;
  const target = q ? `${base}/search/photos?${new URLSearchParams({ query: q, per_page: String(PER_PAGE), page: String(page) })}`
    : `${base}/photos?${new URLSearchParams({ per_page: String(PER_PAGE), page: String(page) })}`;
  // Cloudflare Workers accept only follow/manual redirects; a redirect is refused below.
  let res: Response;
  try { res = await fetch(target, { headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' } }); }
  catch (e) { console.error('stock search: Unsplash did not answer', e); return json({ error: 'Unsplash did not answer. Check the internet connection.' }, 502); }
  // Unsplash answers 403 both for a used-up hour and for a key it does not accept; the remaining-requests header tells them apart
  if (res.status === 429 || (res.status === 403 && res.headers.get('X-Ratelimit-Remaining') === '0')) return json({ error: 'The free Unsplash limit for this hour is used up. Try again later.' }, 429);
  if (res.status === 401 || res.status === 403) return json({ error: 'Unsplash refused the key. Check that it was copied whole.' }, 502);
  if (!res.ok) return json({ error: `Unsplash answered ${res.status}.` }, 502);
  const data = (await res.json()) as UnsplashPhoto[] | { results?: UnsplashPhoto[]; total?: number; total_pages?: number };
  const list = Array.isArray(data) ? data : data.results ?? [];
  const photos: StockPhoto[] = list.map((p) => ({
    id: p.id, thumb: p.urls.small, full: sized(p.urls.raw, 2400), width: p.width, height: p.height,
    by: p.user.name, byUrl: credit(p.user.links.html), page: credit(p.links.html), alt: p.alt_description ?? '',
  }));
  const out: StockResult = Array.isArray(data) ? { photos, total: photos.length, more: photos.length === PER_PAGE }
    : { photos, total: data.total ?? photos.length, more: page < (data.total_pages ?? 1) };
  return json(out, 200, 'public, max-age=3600'); // the same search again within the hour costs no Unsplash request
}

/** GET …/file?u=<an Unsplash image address>&id=<photo id> → the image bytes from our own origin, so the editor can read and export them.
 *  With id, Unsplash is told the photo was used (its rules ask for this; it is how photographers see their numbers). */
export async function stockFile(url: URL, env: StockEnv): Promise<Response> {
  let u: URL;
  try { u = new URL(url.searchParams.get('u') ?? ''); }
  catch { return json({ error: 'Give u: the address of an Unsplash image.' }, 400); }
  const hosts = env.UNSPLASH_API_BASE ? [...IMAGE_HOSTS, new URL(env.UNSPLASH_API_BASE).host] : IMAGE_HOSTS;
  if (!/^https?:$/.test(u.protocol) || !hosts.includes(u.host)) return json({ error: 'Only Unsplash images can be fetched here.' }, 400);
  const id = url.searchParams.get('id') ?? '';
  const key = (env.UNSPLASH_ACCESS_KEY ?? '').trim();
  const told = key && /^[\w-]{1,40}$/.test(id)
    ? fetch(`${env.UNSPLASH_API_BASE || API}/photos/${id}/download`, { headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' } })
        .then((r) => { if (!r.ok) console.error('stock file: Unsplash did not count the download', id, r.status); }, (e) => console.error('stock file: Unsplash did not count the download', id, e))
    : Promise.resolve();
  let res: Response;
  try { [res] = await Promise.all([fetch(u, { redirect: 'manual' }), told]); }
  catch (e) { console.error('stock file: could not fetch', u.href, e); return json({ error: 'The photo could not be downloaded.' }, 502); }
  if (res.status >= 300 && res.status < 400) return json({ error: 'The photo could not be downloaded (redirect).' }, 502);
  const type = res.headers.get('Content-Type') ?? '';
  if (!res.ok || !type.startsWith('image/')) return json({ error: `The photo could not be downloaded (${res.status}).` }, 502);
  return new Response(res.body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
}
