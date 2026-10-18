import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { loadConfig, ensureDir } from './config';
import { versesOf, type TurathResult } from '../turath';

// Turath's public API (no key). Every answer is kept on disk so the same search never asks Turath twice.
const API = 'https://api.turath.io/search';
export const POETRY_CATEGORY = 32;          // Turath's "الأدب والبلاغة" shelf: diwans and adab books full of verses
const CACHE_DAYS = 30;

const cacheDir = () => ensureDir(path.join(loadConfig().dataDir, 'turath-cache'));

export interface TurathQuery { q: string; page?: number; all?: boolean }

export async function searchTurath({ q, page = 1, all = false }: TurathQuery): Promise<TurathResult & { cached: boolean }> {
  const query = q.trim();
  const params = new URLSearchParams({ q: query, ver: '3', pg: String(page) });
  if (!all) params.set('cat_id', String(POETRY_CATEGORY));
  const file = path.join(cacheDir(), crypto.createHash('sha1').update(params.toString()).digest('hex').slice(0, 16) + '.json');

  let raw: { count?: number; data?: { book_id: number; meta: string; text: string }[] } | null = null;
  let cached = false;
  try {
    const st = fs.statSync(file);
    if (Date.now() - st.mtimeMs < CACHE_DAYS * 86400_000) { raw = JSON.parse(fs.readFileSync(file, 'utf8')); cached = true; }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error(`Turath cache ${file} unreadable; asking Turath again.`, e);
  }
  if (!raw) {
    const res = await fetch(`${API}?${params}`, { headers: { 'User-Agent': 'QabasStudio/1.0 (personal design studio)' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`Turath answered ${res.status}`);
    raw = await res.json();
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(raw), 'utf8');
    fs.renameSync(tmp, file);
  }
  return { query, total: raw?.count || 0, page, verses: versesOf(raw || {}), cached };
}
