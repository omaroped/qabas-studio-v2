import fs from 'fs';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import { spawn, ChildProcess } from 'child_process';
import sharp from 'sharp';
import { exportsDir } from './storage';
import { loadConfig, ensureDir } from './config';

// Publish to Instagram through Meta's official Instagram API (Instagram Login, graph.instagram.com).
// Omar's own token lives in editor/.env.local (INSTAGRAM_ACCESS_TOKEN): it is only ever sent to Meta, in the
// Authorization header, and never logged, returned or written anywhere else. See docs/instagram-setup.md.
// Instagram does not take an uploaded file: Meta's servers FETCH each picture from a public https link. The studio
// runs on this computer, so for one publish it serves only those JPEGs from memory under a random path, opens a
// Cloudflare quick tunnel (cloudflared, free, no account) to that tiny server, and closes both when Meta is done.

const MAX_SLIDES = 10;
const CAPTION_MAX = 2200;
const WIDTH = 1440; // Instagram's largest feed width: sharper than 1080, smaller than our 2160 exports
const TUNNEL_WAIT_S = 45;
const CONTAINER_WAIT_S = 120;

export interface PublishResult { mediaId: string; permalink: string | null; slides: number; seconds: number }

const env = (k: string) => (process.env[k] ?? '').trim();
const graphBase = () => (env('INSTAGRAM_GRAPH_BASE') || 'https://graph.instagram.com').replace(/\/+$/, '');
const graphVersion = () => env('INSTAGRAM_GRAPH_VERSION') || 'v25.0';
export const instagramConfigured = () => !!env('INSTAGRAM_ACCESS_TOKEN');
const cloudflared = () => env('QABAS_CLOUDFLARED') || 'cloudflared';
// test only: the click test's stand-in for Meta fetches from this computer, so no tunnel is needed
const tunnelOff = () => env('INSTAGRAM_TUNNEL') === 'off';

/** Errors Meta returns, in plain words. The token never appears in them (Meta does not echo it). */
function graphError(status: number, body: Record<string, any>): Error {
  const e = body?.error ?? {};
  const code = Number(e.code), sub = Number(e.error_subcode);
  if (code === 190 || status === 401) return new Error('Instagram does not accept the token: it expired or is wrong. Make a new one (docs/instagram-setup.md, step 5) and put it in .env.local.');
  if (code === 4 || code === 9 || code === 17 || code === 32 || sub === 2207042) return new Error('Instagram says too many posts or requests for now (limit: 100 posts a day). Try again later.');
  if (code === 10 || code === 200) return new Error(`The token lacks a permission (instagram_business_content_publish is needed): ${e.message ?? ''}`.trim());
  if (sub === 2207052 || sub === 2207003) return new Error('Instagram could not fetch the picture through the public link. Try again; if it repeats, check that cloudflared works (docs/instagram-setup.md).');
  if (sub === 2207009 || sub === 2207004) return new Error('Instagram refused the picture size or shape: feed posts must be between 4:5 (portrait) and 1.91:1 (landscape).');
  return new Error(`Instagram error ${e.code ?? status}${e.error_subcode ? `/${e.error_subcode}` : ''}: ${e.error_user_msg || e.message || 'no details'}`);
}

async function graph(method: 'GET' | 'POST', pathAndQuery: string, form?: Record<string, string>): Promise<Record<string, any>> {
  const token = env('INSTAGRAM_ACCESS_TOKEN');
  if (!token) throw new Error('Instagram is not connected: INSTAGRAM_ACCESS_TOKEN is missing in .env.local (docs/instagram-setup.md).');
  const res = await fetch(`${graphBase()}/${graphVersion()}/${pathAndQuery}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const body = await res.json().catch((e) => { console.error('instagram: reply was not JSON', e); return {}; });
  if (!res.ok || body?.error) throw graphError(res.status, body);
  return body;
}

let me: { at: number; id: string; username: string } | null = null;
/** The connected account (cached 10 minutes). INSTAGRAM_USER_ID can pin the id; the username always comes from Meta. */
export async function account(): Promise<{ id: string; username: string }> {
  if (me && Date.now() - me.at < 600_000) return me;
  const r = await graph('GET', 'me?fields=user_id,username');
  me = { at: Date.now(), id: env('INSTAGRAM_USER_ID') || String(r.user_id ?? r.id), username: String(r.username ?? '') };
  return me;
}

/** The exported PNGs the studio is asked to publish: names inside data/exports only (a carousel: "<folder>/01.png"). */
function exportFiles(names: string[]): string[] {
  const root = path.resolve(exportsDir());
  return names.map((n) => {
    const file = path.resolve(root, n);
    if (!file.startsWith(root + path.sep) || path.extname(file).toLowerCase() !== '.png') throw new Error(`Not an export: ${n}`);
    if (!fs.existsSync(file)) throw new Error(`The export ${n} is missing in data/exports.`);
    return file;
  });
}

/** PNG → JPEG (Instagram takes JPEG only), 1440 px wide, full colour detail so thin Arabic strokes and tashkeel stay crisp. */
async function toJpeg(file: string): Promise<{ jpg: Buffer; ratio: number }> {
  const meta = await sharp(file).metadata();
  const ratio = (meta.width ?? 1) / (meta.height ?? 1);
  if (ratio < 0.8 - 0.01 || ratio > 1.91 + 0.01) throw new Error(`${path.basename(file)} is ${meta.width}×${meta.height}: an Instagram feed post must be between 4:5 (portrait) and 1.91:1 (landscape). Stories and reels (9:16) cannot be published as a feed post.`);
  const jpg = await sharp(file).flatten({ background: '#ffffff' }).resize({ width: WIDTH, withoutEnlargement: true }).jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer();
  return { jpg, ratio };
}

/** Serve these JPEGs (only them, from memory, under a random path) and give back public https links to them. */
async function publicLinks(jpgs: Buffer[]): Promise<{ urls: string[]; close: () => void }> {
  const secret = crypto.randomBytes(24).toString('hex');
  const server = http.createServer((req, res) => {
    const m = new RegExp(`^/${secret}/(\\d+)\\.jpg$`).exec(req.url ?? '');
    const jpg = m ? jpgs[Number(m[1])] : undefined;
    if (!jpg || (req.method !== 'GET' && req.method !== 'HEAD')) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': jpg.length, 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : jpg);
  });
  await new Promise<void>((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', () => ok()); });
  const port = (server.address() as { port: number }).port;
  const local = `http://127.0.0.1:${port}`;
  const closeServer = () => server.close((e) => { if (e) console.error('instagram: closing the picture server', e); });
  if (tunnelOff()) return { urls: jpgs.map((_, i) => `${local}/${secret}/${i}.jpg`), close: closeServer };

  let child: ChildProcess;
  try { child = spawn(cloudflared(), ['tunnel', '--no-autoupdate', '--url', local], { stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { closeServer(); throw new Error(`Could not start cloudflared: ${(e as Error).message}`); }
  const close = () => { try { child.kill('SIGTERM'); } catch (e) { console.error('instagram: stopping cloudflared', e); } closeServer(); };
  try {
    const base = await new Promise<string>((ok, fail) => {
      let log = '';
      const timer = setTimeout(() => fail(new Error(`cloudflared gave no public link within ${TUNNEL_WAIT_S} s. Check the internet connection.`)), TUNNEL_WAIT_S * 1000);
      const read = (d: Buffer) => { log = (log + d.toString('utf8')).slice(-8000); const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(log); if (m) { clearTimeout(timer); ok(m[0]); } };
      child.stdout!.on('data', read); child.stderr!.on('data', read);
      child.once('error', (e: NodeJS.ErrnoException) => { clearTimeout(timer); fail(new Error(e.code === 'ENOENT' ? 'cloudflared is not installed. It makes the short-lived public link Instagram fetches the picture from (docs/instagram-setup.md, step 6).' : e.message)); });
      child.once('exit', (code) => { clearTimeout(timer); fail(new Error(`cloudflared stopped (exit ${code}) before giving a link.`)); });
    });
    const urls = jpgs.map((_, i) => `${base}/${secret}/${i}.jpg`);
    // a new quick-tunnel name takes a few seconds to resolve: wait until the first picture really loads through it
    const until = Date.now() + TUNNEL_WAIT_S * 1000;
    for (;;) {
      try { const r = await fetch(urls[0], { method: 'HEAD', signal: AbortSignal.timeout(8000) }); if (r.ok) break; }
      catch (e) { if (Date.now() > until) throw new Error(`The public link did not open: ${(e as Error).message}`); }
      if (Date.now() > until) throw new Error('The public link did not open in time.');
      await new Promise((r) => setTimeout(r, 1500));
    }
    return { urls, close };
  } catch (e) { close(); throw e; }
}

/** Wait until Meta has fetched and processed a container (FINISHED), or say why not. */
async function ready(container: string): Promise<void> {
  const until = Date.now() + CONTAINER_WAIT_S * 1000;
  for (;;) {
    const r = await graph('GET', `${container}?fields=status_code,status`);
    if (r.status_code === 'FINISHED') return;
    if (r.status_code === 'ERROR' || r.status_code === 'EXPIRED') throw new Error(`Instagram could not process the picture (${r.status_code}${r.status ? `: ${r.status}` : ''}).`);
    if (Date.now() > until) throw new Error(`Instagram was still processing the picture after ${CONTAINER_WAIT_S} s.`);
    await new Promise((res) => setTimeout(res, 2000));
  }
}

const g = globalThis as unknown as { __qabasIgBusy?: boolean };

/** Publish one export (a post) or several in order (a carousel, 2–10 slides) with a caption. */
export async function publish(fileNames: string[], caption: string, altText = ''): Promise<PublishResult> {
  if (g.__qabasIgBusy) throw new Error('A post is already being published. Wait for it first.');
  if (!fileNames.length || fileNames.length > MAX_SLIDES) throw new Error(`Publish 1 picture, or a carousel of 2 to ${MAX_SLIDES}.`);
  if ([...caption].length > CAPTION_MAX) throw new Error(`The caption is longer than Instagram's ${CAPTION_MAX} characters.`);
  if ((caption.match(/(^|\s)#[^\s#]+/g) ?? []).length > 30) throw new Error('Instagram allows at most 30 hashtags.');
  g.__qabasIgBusy = true;
  const t0 = Date.now();
  let links: { urls: string[]; close: () => void } | null = null;
  try {
    const files = exportFiles(fileNames);
    const { id: user } = await account();
    const jpgs = await Promise.all(files.map(toJpeg));
    if (jpgs.length > 1 && jpgs.some((j) => Math.abs(j.ratio - jpgs[0].ratio) > 0.02)) throw new Error('Every carousel slide must have the same shape (Instagram crops them all to the first).');
    links = await publicLinks(jpgs.map((j) => j.jpg));
    let creation: string;
    if (links.urls.length === 1) {
      creation = String((await graph('POST', `${user}/media`, { image_url: links.urls[0], caption, ...(altText ? { alt_text: altText } : {}) })).id);
    } else {
      const children: string[] = [];
      for (const url of links.urls) children.push(String((await graph('POST', `${user}/media`, { image_url: url, is_carousel_item: 'true' })).id));
      for (const c of children) await ready(c);
      creation = String((await graph('POST', `${user}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption })).id);
    }
    await ready(creation);
    const mediaId = String((await graph('POST', `${user}/media_publish`, { creation_id: creation })).id);
    let permalink: string | null = null;
    try { permalink = (await graph('GET', `${mediaId}?fields=permalink`)).permalink ?? null; }
    catch (e) { console.error('instagram: published, but the link could not be read', e); }
    const result = { mediaId, permalink, slides: files.length, seconds: Math.round((Date.now() - t0) / 1000) };
    record({ at: new Date().toISOString(), files: fileNames, caption, ...result });
    return result;
  } finally {
    links?.close();
    g.__qabasIgBusy = false;
  }
}

/** data/instagram/published.json: what went out, when, and its link (no token, nothing secret). */
function record(entry: Record<string, unknown>) {
  try {
    const file = path.join(ensureDir(path.join(loadConfig().dataDir, 'instagram')), 'published.json');
    const list = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
    list.push(entry);
    fs.writeFileSync(file, JSON.stringify(list, null, 2));
  } catch (e) { console.error('instagram: could not write data/instagram/published.json', e); }
}
