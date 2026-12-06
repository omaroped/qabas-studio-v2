import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import * as fontkit from 'fontkit';
import { fontType } from '../editor/text/fontUpload';
import { loadConfig, ensureDir } from './config';

// ── What we check ────────────────────────────────────────────────────────
// Arabic letters that any usable Arabic font must have.
const ARABIC_LETTERS = Array.from({ length: 0x064a - 0x0621 + 1 }, (_, i) => 0x0621 + i)
  .filter((c) => (c < 0x063b || c > 0x063f) && c !== 0x0640); // skip rare extended letters and tatweel (ـ is not a letter)
// Tashkeel: fathatan..sukun (U+064B–U+0652)
const TASHKEEL = Array.from({ length: 0x0652 - 0x064b + 1 }, (_, i) => 0x064b + i);

export type FontScript = 'arabic' | 'arabic-no-tashkeel' | 'latin';

export interface FontFile {
  id: string;            // stable id (hash of path)
  file: string;          // absolute path
  fileName: string;
  family: string;        // CSS family name used in the editor
  subfamily: string;
  weight: number | [number, number]; // fixed weight or variable range
  italic: boolean;
  script: FontScript;
  format: string;        // opentype | truetype | woff | woff2
  favorite: boolean;
}

export interface FontFamily {
  family: string;
  script: FontScript;
  favorite: boolean;
  weights: number[];     // available weights (variable fonts expose 100..900 steps inside the range)
  files: string[];       // font file ids
}

interface IndexCache { [key: string]: Omit<FontFile, 'favorite'> | null }

const EXT_FORMAT: Record<string, string> = { '.ttf': 'truetype', '.otf': 'opentype', '.woff': 'woff', '.woff2': 'woff2' };

function walk(dir: string, out: string[] = []): string[] {
  let entries: fs.Dirent[] = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (EXT_FORMAT[path.extname(e.name).toLowerCase()]) out.push(p);
  }
  return out;
}

/** A family name exactly as the editor writes it back: familyName() trims and drops quotes and everything after a comma,
 *  and CSS matches names exactly, so a font named " Thuluth Alsmt7017" or "hf," would never match its own @font-face. */
function cleanFamily(raw: string, file: string): string {
  const name = raw.replace(/[\u0000-\u001f",]/g, ' ').trim().replace(/^'+|'+$/g, '').trim();
  return name || path.basename(file, path.extname(file));
}

function inspect(file: string): Omit<FontFile, 'favorite'> | null {
  try {
    let f = fontkit.openSync(file);
    if (f.fonts) f = f.fonts[0]; // font collection: take the first face
    const has = (cps: number[]) => cps.every((c) => f.hasGlyphForCodePoint(c));
    const arabic = has(ARABIC_LETTERS);
    const script: FontScript = arabic ? (has(TASHKEEL) ? 'arabic' : 'arabic-no-tashkeel') : 'latin';
    const os2 = f['OS/2'] || {};
    const axes = f.variationAxes || {};
    let weight: number | [number, number] = os2.usWeightClass || 400;
    if (axes.wght) weight = [Math.round(axes.wght.min), Math.round(axes.wght.max)];
    const sub = String(f.subfamilyName || 'Regular');
    const family = String(f.getName?.('preferredFamily') || f.familyName || path.basename(file, path.extname(file)));
    return {
      id: crypto.createHash('sha1').update(file).digest('hex').slice(0, 12),
      file,
      fileName: path.basename(file),
      family: cleanFamily(family, file),
      subfamily: sub,
      weight,
      italic: /italic|oblique/i.test(sub) || (os2.fsSelection & 1) === 1,
      script,
      format: EXT_FORMAT[path.extname(file).toLowerCase()],
    };
  } catch (e) {
    console.warn(`Skipped font file that cannot be read: ${file}`, e); // logged once: the result is cached by mtime
    return null;
  }
}

function loadFavorites(file?: string): Set<string> {
  const out = new Set<string>();
  if (!file) return out;
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const collect = (v: unknown) => {
      if (typeof v === 'string') out.add(v.toLowerCase());
      else if (Array.isArray(v)) v.forEach(collect);
      else if (v && typeof v === 'object') Object.values(v as Record<string, unknown>).forEach(collect);
    };
    collect(raw);
  } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`Could not read the favorites file ${file}`, e); }
  return out;
}

const fontDirStamp = (dir: string) => fs.statSync(dir, { throwIfNoEntry: false })?.mtimeMs ?? 0;
let memo: { at: number; files: FontFile[]; dir: string; stamp: number } | null = null;

/** Scan all font folders. Results are cached on disk (keyed by path + mtime) so 274 fonts load fast. */
export function scanFonts(force = false): FontFile[] {
  if (memo && !force && Date.now() - memo.at < 10_000 && fontDirStamp(memo.dir) === memo.stamp) return memo.files;
  const cfg = loadConfig();
  const dir = path.join(cfg.dataDir, 'fonts');
  const stamp = fontDirStamp(dir);
  const cacheFile = path.join(ensureDir(cfg.dataDir), '.font-index-v2.json'); // v2: tatweel no longer required
  let cache: IndexCache = {};
  try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch { /* fresh */ }
  const next: IndexCache = {};
  const favs = loadFavorites(cfg.favoritesFile);
  const files: FontFile[] = [];
  for (const folder of [...cfg.fontsDirs, dir]) {
    for (const file of walk(folder)) {
      const st = fs.statSync(file);
      const key = `${file}|${st.mtimeMs}|${st.size}`;
      const cached = key in cache ? cache[key] : inspect(file);
      const info = cached && { ...cached, family: cleanFamily(cached.family, file) }; // index files written before cleanFamily hold raw names
      next[key] = info;
      if (!info) continue;
      const favorite = favs.has(info.fileName.toLowerCase()) || favs.has(info.family.toLowerCase())
        || favs.has(path.basename(info.fileName, path.extname(info.fileName)).toLowerCase());
      files.push({ ...info, favorite });
    }
  }
  try { fs.writeFileSync(cacheFile, JSON.stringify(next)); } catch { /* read-only is fine */ }
  memo = { at: Date.now(), files, dir, stamp };
  return files;
}

export function fontFamilies(): FontFamily[] {
  const byFam = new Map<string, FontFamily>();
  for (const f of scanFonts()) {
    let fam = byFam.get(f.family);
    if (!fam) { fam = { family: f.family, script: f.script, favorite: false, weights: [], files: [] }; byFam.set(f.family, fam); }
    fam.files.push(f.id);
    fam.favorite = fam.favorite || f.favorite;
    // the best script wins (a family with one full-Arabic file is Arabic)
    const rank = { arabic: 2, 'arabic-no-tashkeel': 1, latin: 0 } as const;
    if (rank[f.script] > rank[fam.script]) fam.script = f.script;
    if (Array.isArray(f.weight)) {
      for (let w = 100; w <= 900; w += 100) if (w >= f.weight[0] && w <= f.weight[1]) fam.weights.push(w);
    } else fam.weights.push(f.weight);
  }
  const order = { arabic: 0, 'arabic-no-tashkeel': 1, latin: 2 } as const;
  return [...byFam.values()]
    .map((f) => ({ ...f, weights: [...new Set(f.weights)].sort((a, b) => a - b) }))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || order[a.script] - order[b.script] || a.family.localeCompare(b.family));
}

export function fontFaceCss(): string {
  return scanFonts().map((f) => {
    const weight = Array.isArray(f.weight) ? `${f.weight[0]} ${f.weight[1]}` : String(f.weight);
    return `@font-face{font-family:"${f.family.replace(/["\\]/g, '\\$&')}";src:url("/api/fonts/file/${f.id}") format("${f.format}");font-weight:${weight};font-style:${f.italic ? 'italic' : 'normal'};font-display:block;}`;
  }).join('\n');
}

export function fontFileById(id: string): FontFile | undefined {
  return scanFonts().find((f) => f.id === id);
}

/** Return the characters in `text` that NO file of this family can draw. Empty array = fully covered. */
export function missingGlyphs(family: string, text: string): string[] {
  const files = scanFonts().filter((f) => f.family === family);
  if (files.length === 0) return ['__family_not_found__'];
  const opened = files.map((f) => { try { const x = fontkit.openSync(f.file); return x.fonts ? x.fonts[0] : x; } catch { return null; } }).filter(Boolean);
  const missing = new Set<string>();
  for (const ch of new Set(Array.from(text))) {
    const cp = ch.codePointAt(0)!;
    if (cp <= 0x20 || cp === 0x200c || cp === 0x200d) continue; // spaces and joiners
    if (!opened.some((o: { hasGlyphForCodePoint: (c: number) => boolean }) => o.hasGlyphForCodePoint(cp))) missing.add(ch);
  }
  return [...missing];
}

/** Validate before publishing. The hash identifies duplicates and the scanner serves the published file. */
export function installFont(name: string, bytes: Buffer): string | null {
  const ext = fontType(name, bytes);
  if (!ext) return null;
  let family: string;
  try {
    const face = fontkit.create(bytes);
    if (face.fonts || !face.characterSet.length || !face.familyName) return null;
    family = cleanFamily(String(face.getName?.('preferredFamily') || face.familyName), name);
    if (!family || family.length > 200) return null;
    if (!Array.isArray(face.getGlyph(face.glyphForCodePoint(face.characterSet[0]).id).path.commands)) return null;
  } catch {
    return null;
  }
  const dir = ensureDir(path.join(loadConfig().dataDir, 'fonts'));
  const hash = crypto.createHash('sha256').update(bytes).digest('hex');
  const target = path.join(dir, hash + '.' + ext);
  if (!fs.existsSync(target)) {
    const temp = path.join(dir, crypto.randomUUID() + '.tmp');
    try {
      fs.writeFileSync(temp, bytes, { flag: 'wx' });
      fs.renameSync(temp, target);
    } finally {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
  }
  scanFonts(true);
  return family;
}
