import fs from 'fs';
import path from 'path';
import { loadConfig } from './config';
import type { StockEnv } from '@/lib/stock/pexels';

/** The Pexels key on the laptop: the PEXELS_API_KEY variable, or the first line of data/keys/pexels.txt (data/ is never committed). */
export function stockEnv(): StockEnv {
  let key = process.env.PEXELS_API_KEY ?? '';
  if (!key) {
    const file = path.join(loadConfig().dataDir, 'keys', 'pexels.txt');
    if (fs.existsSync(file)) key = fs.readFileSync(file, 'utf8').split('\n')[0].trim();
  }
  return { PEXELS_API_KEY: key, PEXELS_API_BASE: process.env.PEXELS_API_BASE };
}
