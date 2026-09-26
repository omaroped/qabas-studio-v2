import fs from 'fs';
import path from 'path';

// Studio configuration lives in studio.config.json at the project root.
// Omar edits this file to point the editor at his own font folder.
export interface StudioConfig {
  fontsDirs: string[];        // folders scanned (recursively) for .ttf/.otf/.woff/.woff2
  favoritesFile?: string;     // optional JSON list of favorite font file names or family names
  dataDir: string;            // where posts and exports are saved
}

const ROOT = process.cwd();

export function loadConfig(): StudioConfig {
  const file = path.join(ROOT, 'studio.config.json');
  let raw: Partial<StudioConfig> & { fontsDir?: string } = {};
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* defaults */ }
  const dirs = raw.fontsDirs ?? (raw.fontsDir ? [raw.fontsDir] : ['./fonts']);
  return {
    fontsDirs: dirs.map((d) => path.resolve(ROOT, d)),
    favoritesFile: raw.favoritesFile ? path.resolve(ROOT, raw.favoritesFile) : undefined,
    dataDir: path.resolve(ROOT, raw.dataDir ?? './data'),
  };
}

export function ensureDir(p: string) {
  fs.mkdirSync(p, { recursive: true });
  return p;
}
