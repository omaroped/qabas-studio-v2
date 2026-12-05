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
const warnedMissing = new Set<string>();

/** The "Daily activities" workspace that holds qabas-studio. QABAS_WORKSPACE wins; otherwise the folder above the repo
 *  (a git worktree under <repo>/.claude/worktrees/<name> counts as its main checkout, so tests there find the same fonts). */
export function workspaceDir(): string {
  if (process.env.QABAS_WORKSPACE) return path.resolve(process.env.QABAS_WORKSPACE);
  const repo = path.resolve(ROOT, '..');
  const wt = repo.match(/^(.*)[\\/]\.claude[\\/]worktrees[\\/][^\\/]+$/);
  return path.dirname(wt ? wt[1] : repo);
}

/** Config paths may use ${QABAS_WORKSPACE} (or any other environment variable); the rest are relative to editor/. */
function resolvePath(p: string): string {
  const expanded = p.replace(/\$\{(\w+)\}/g, (_m, name: string) =>
    name === 'QABAS_WORKSPACE' ? workspaceDir() : (process.env[name] ?? ''));
  return path.resolve(ROOT, expanded);
}

/** Keep only folders that exist; say once per folder which ones are missing, so a moved folder is never silent. */
function existingDirs(dirs: string[], kind: string): string[] {
  return dirs.filter((d) => {
    if (fs.existsSync(d)) return true;
    if (!warnedMissing.has(d)) { warnedMissing.add(d); console.warn(`studio.config.json: ${kind} folder not found, skipped: ${d}`); }
    return false;
  });
}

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
  const dataDir = process.env.QABAS_DATA_DIR ? path.resolve(ROOT, process.env.QABAS_DATA_DIR) : resolvePath(raw.dataDir || './data');
  return {
    fontsDirs: existingDirs(dirs.map(resolvePath), 'fonts'),
    photosDirs: [...existingDirs(pDirs.map(resolvePath), 'photos'), path.join(dataDir, 'generated'), path.join(dataDir, 'uploads')], // + pictures made by generate_image, photos Omar sent (Telegram)
    favoritesFile: raw.favoritesFile ? resolvePath(raw.favoritesFile) : undefined,
    dataDir,
    agyCommand: raw.agy?.command || 'agy',
    agyArgs: Array.isArray(raw.agy?.args) ? raw.agy!.args.map(String) : [],
  };
}

export function ensureDir(p: string) {
  fs.mkdirSync(p, { recursive: true });
  return p;
}
