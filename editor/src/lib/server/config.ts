import fs from 'fs';
import path from 'path';

// Studio configuration lives in studio.config.json at the project root.
// Omar edits this file to point the editor at his own font folder.
export interface StudioConfig {
  fontsDirs: string[];        // folders scanned (recursively) for .ttf/.otf/.woff/.woff2
  photosDirs: string[];       // folders scanned (recursively) for .png/.jpg/.jpeg/.webp photos
  favoritesFile?: string;     // optional JSON list of favorite font file names or family names
  dataDir: string;            // where posts and exports are saved
  agyCommand: string;         // Antigravity CLI used by the in-studio AI chat (default "agy")
  agyArgs: string[];          // extra flags, e.g. ["--model", "gemini-3.5-flash-medium"]
}

const ROOT = process.cwd();
let warned = false;

export function loadConfig(): StudioConfig {
  const file = path.join(ROOT, 'studio.config.json');
  let raw: Partial<StudioConfig> & { fontsDir?: string; photosDir?: string; agy?: { command?: string; args?: string[] } } = {};
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) {
    // no file = defaults; a broken file also falls back, but say so once (posts would be saved under ./data)
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT' && !warned) { warned = true; console.warn('studio.config.json cannot be read; using the default folders', e); }
  }
  const dirs = raw.fontsDirs ?? (raw.fontsDir ? [raw.fontsDir] : ['./fonts']);
  const pDirs = raw.photosDirs ?? (raw.photosDir ? [raw.photosDir] : ['./templates']);
  const dataDir = path.resolve(ROOT, process.env.QABAS_DATA_DIR || raw.dataDir || './data');
  return {
    fontsDirs: dirs.map((d) => path.resolve(ROOT, d)),
    photosDirs: [...pDirs.map((d) => path.resolve(ROOT, d)), path.join(dataDir, 'generated'), path.join(dataDir, 'uploads')], // + pictures made by generate_image, photos Omar sent (Telegram)
    favoritesFile: raw.favoritesFile ? path.resolve(ROOT, raw.favoritesFile) : undefined,
    dataDir,
    agyCommand: raw.agy?.command || 'agy',
    agyArgs: Array.isArray(raw.agy?.args) ? raw.agy!.args.map(String) : [],
  };
}

export function ensureDir(p: string) {
  fs.mkdirSync(p, { recursive: true });
  return p;
}
