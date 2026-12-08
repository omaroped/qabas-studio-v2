import fs from 'fs';
import path from 'path';
import { loadConfig } from './config';
import type { StockEnv } from '@/lib/stock/unsplash';

/** The Unsplash key on the laptop: the UNSPLASH_ACCESS_KEY variable, or the first line of data/keys/unsplash.txt (data/ is never committed). */
export function stockEnv(): StockEnv {
  let key = process.env.UNSPLASH_ACCESS_KEY ?? '';
  if (!key) {
    const file = path.join(loadConfig().dataDir, 'keys', 'unsplash.txt');
    if (fs.existsSync(file)) key = fs.readFileSync(file, 'utf8').split('\n')[0].trim();
  }
  return { UNSPLASH_ACCESS_KEY: key, UNSPLASH_API_BASE: process.env.UNSPLASH_API_BASE };
}
