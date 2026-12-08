// Stock photo search (Pexels). Shared by the laptop studio (src/app/api/stock) and the web edition
// (functions/stock, Cloudflare Pages Functions), so it uses only fetch: no Node APIs here.
// The key never reaches the browser: both callers read it on the server and pass it in.

export type StockPhoto = { id: string; thumb: string; full: string; width: number; height: number; by: string; byUrl: string; page: string; alt: string };
export type StockResult = { photos: StockPhoto[]; total: number; more: boolean };
export type StockEnv = { PEXELS_API_KEY?: string; PEXELS_API_BASE?: string };

const API = 'https://api.pexels.com';
const IMAGE_HOSTS = ['images.pexels.com'];
const PER_PAGE = 30;
export const NO_KEY = 'no-key';

type PexelsPhoto = { id: number; width: number; height: number; url: string; photographer: string; photographer_url: string; alt?: string; src: { large2x: string; medium: string } };

const json = (data: unknown, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } });

/** GET …/search?q=&page= → { photos, total, more }. An empty q gives Pexels' curated photos. */
export async function stockSearch(url: URL, env: StockEnv): Promise<Response> {
  const key = (env.PEXELS_API_KEY ?? '').trim();
  if (!key) return json({ error: 'The photo search has no Pexels key yet.', code: NO_KEY }, 503);
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 120);
  const page = Math.min(Math.max(Number(url.searchParams.get('page')) || 1, 1), 100);
  const base = env.PEXELS_API_BASE || API;
  const target = q ? `${base}/v1/search?${new URLSearchParams({ query: q, per_page: String(PER_PAGE), page: String(page) })}`
    : `${base}/v1/curated?${new URLSearchParams({ per_page: String(PER_PAGE), page: String(page) })}`;
  let res: Response;
  try { res = await fetch(target, { headers: { Authorization: key } }); }
  catch (e) { console.error('stock search: Pexels did not answer', e); return json({ error: 'Pexels did not answer. Check the internet connection.' }, 502); }
  if (res.status === 401 || res.status === 403) return json({ error: 'Pexels refused the key. Check that it was copied whole.' }, 502);
  if (res.status === 429) return json({ error: 'The free Pexels limit for this hour is used up. Try again later.' }, 429);
  if (!res.ok) return json({ error: `Pexels answered ${res.status}.` }, 502);
  const data = (await res.json()) as { photos?: PexelsPhoto[]; total_results?: number; next_page?: string };
  const photos: StockPhoto[] = (data.photos ?? []).map((p) => ({
    id: String(p.id), thumb: p.src.medium, full: p.src.large2x, width: p.width, height: p.height,
    by: p.photographer, byUrl: p.photographer_url, page: p.url, alt: p.alt ?? '',
  }));
  const out: StockResult = { photos, total: data.total_results ?? photos.length, more: !!data.next_page };
  return json(out, 200, 'public, max-age=3600'); // the same search again within the hour costs no Pexels request
}

/** GET …/file?u=<a Pexels image address> → the image bytes from our own origin, so the editor can read and export them. */
export async function stockFile(url: URL, env: StockEnv): Promise<Response> {
  let u: URL;
  try { u = new URL(url.searchParams.get('u') ?? ''); }
  catch { return json({ error: 'Give u: the address of a Pexels image.' }, 400); }
  const hosts = env.PEXELS_API_BASE ? [...IMAGE_HOSTS, new URL(env.PEXELS_API_BASE).host] : IMAGE_HOSTS;
  if (!/^https?:$/.test(u.protocol) || !hosts.includes(u.host)) return json({ error: 'Only Pexels images can be fetched here.' }, 400);
  let res: Response;
  try { res = await fetch(u, { redirect: 'error' }); }
  catch (e) { console.error('stock file: could not fetch', u.href, e); return json({ error: 'The photo could not be downloaded.' }, 502); }
  const type = res.headers.get('Content-Type') ?? '';
  if (!res.ok || !type.startsWith('image/')) return json({ error: `The photo could not be downloaded (${res.status}).` }, 502);
  return new Response(res.body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
}
