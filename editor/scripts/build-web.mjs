#!/usr/bin/env node
// Build the public web edition: a static site in ./out for Cloudflare Pages or Vercel.
//   npm run build:web      → out/   (then: npm run preview:web to try it on http://127.0.0.1:8790)
// Only what hosted.config.json allows goes online: open-licence fonts and photos that are not people.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'hosted.config.json'), 'utf8'));
const fontkit = createRequire(import.meta.url)('fontkit');

// 1. the static Next.js export (server routes are left out by next.config.ts)
const r = spawnSync(process.execPath, [path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'build'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, NEXT_PUBLIC_QABAS_HOSTED: '1' } });
if (r.status !== 0) process.exit(r.status ?? 1);
if (fs.existsSync(path.join(OUT, 'api'))) { console.error('out/api exists: a server route leaked into the static build.'); process.exit(1); }

// 2. fonts: files, @font-face rules, the family list and per-family glyph coverage (for the export check)
const ARABIC_LETTERS = Array.from({ length: 0x064a - 0x0621 + 1 }, (_, i) => 0x0621 + i).filter((c) => (c < 0x063b || c > 0x063f) && c !== 0x0640);
const TASHKEEL = Array.from({ length: 0x0652 - 0x064b + 1 }, (_, i) => 0x064b + i);
const FORMAT = { '.ttf': 'truetype', '.otf': 'opentype', '.woff': 'woff', '.woff2': 'woff2' };
fs.mkdirSync(path.join(OUT, "fonts"), { recursive: true });
const families = new Map();
const faces = [];
for (const fileName of cfg.fonts) {
  const src = path.join(ROOT, 'fonts', fileName);
  if (!fs.existsSync(src)) { console.error(`hosted.config.json lists a font that is not in ./fonts: ${fileName}`); process.exit(1); }
  let f = fontkit.openSync(src);
  if (f.fonts) f = f.fonts[0];
  const has = (cps) => cps.every((c) => f.hasGlyphForCodePoint(c));
  const script = has(ARABIC_LETTERS) ? (has(TASHKEEL) ? 'arabic' : 'arabic-no-tashkeel') : 'latin';
  // same rule as cleanFamily() in src/lib/server/fonts.ts: no stray spaces, quotes or commas, so the editor's familyName() matches it
  const family = String(f.getName?.('preferredFamily') || f.familyName).replace(/[\u0000-\u001f",]/g, ' ').trim().replace(/^'+|'+$/g, '').trim()
    || path.basename(fileName, path.extname(fileName));
  const sub = String(f.subfamilyName || 'Regular');
  const axes = f.variationAxes || {};
  const weight = axes.wght ? [Math.round(axes.wght.min), Math.round(axes.wght.max)] : (f['OS/2']?.usWeightClass || 400);
  const italic = /italic|oblique/i.test(sub);
  const safe = fileName.replace(/[^\w.-]+/g, '_');
  fs.copyFileSync(src, path.join(OUT, 'fonts', safe));
  faces.push({ family, safe, weight, italic, format: FORMAT[path.extname(fileName).toLowerCase()] });
  const fam = families.get(family) ?? { family, script, favorite: false, weights: [], files: [], cps: new Set() };
  const rank = { arabic: 2, 'arabic-no-tashkeel': 1, latin: 0 };
  if (rank[script] > rank[fam.script]) fam.script = script;
  if (Array.isArray(weight)) { for (let w = 100; w <= 900; w += 100) if (w >= weight[0] && w <= weight[1]) fam.weights.push(w); } else fam.weights.push(weight);
  fam.files.push(safe);
  for (const cp of f.characterSet) fam.cps.add(cp);
  families.set(family, fam);
}
const face = (family, x) => `@font-face{font-family:"${family}";src:url("/fonts/${x.safe}") format("${x.format}");font-weight:${Array.isArray(x.weight) ? x.weight.join(' ') : x.weight};font-style:${x.italic ? 'italic' : 'normal'};font-display:block;}`;
const css = faces.map((x) => face(x.family, x));
for (const [alias, target] of Object.entries(cfg.fontAliases)) {
  if (!families.has(target)) { console.error(`fontAliases: "${alias}" points at "${target}", which is not in the published fonts.`); process.exit(1); }
  for (const x of faces.filter((y) => y.family === target)) css.push(face(alias, x));
}
fs.writeFileSync(path.join(OUT, 'fonts', 'fonts.css'), css.join('\n'));

const toRanges = (set) => {
  const cps = [...set].sort((a, b) => a - b), out = [];
  for (const c of cps) { const last = out[out.length - 1]; if (last && c === last[1] + 1) last[1] = c; else out.push([c, c]); }
  return out;
};
const order = { arabic: 0, 'arabic-no-tashkeel': 1, latin: 2 };
const famList = [...families.values()].sort((a, b) => order[a.script] - order[b.script] || a.family.localeCompare(b.family));
const coverage = Object.fromEntries(famList.map((f) => [f.family, toRanges(f.cps)]));
for (const [alias, target] of Object.entries(cfg.fontAliases)) coverage[alias] = coverage[target];
fs.mkdirSync(path.join(OUT, 'hosted', 'photos'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'hosted', 'fonts.json'), JSON.stringify(famList.map(({ cps, ...f }) => ({ ...f, weights: [...new Set(f.weights)].sort((a, b) => a - b) }))));
fs.writeFileSync(path.join(OUT, 'hosted', 'coverage.json'), JSON.stringify(coverage));

// 3. photos (same ids the built-in looks use, e.g. study-night)
const FMT = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.webp': 'webp' };
const photos = cfg.photos.map((p) => {
  const src = path.join(ROOT, p.file);
  if (!fs.existsSync(src)) { console.error(`hosted.config.json lists a photo that does not exist: ${p.file}`); process.exit(1); }
  const ext = path.extname(src).toLowerCase();
  fs.copyFileSync(src, path.join(OUT, 'hosted', 'photos', `${p.id}${ext}`));
  return { id: p.id, fileName: path.basename(src), label: p.label, category: p.category, format: FMT[ext], size: fs.statSync(src).size, url: `/hosted/photos/${p.id}${ext}` };
});
fs.writeFileSync(path.join(OUT, 'hosted', 'photos.json'), JSON.stringify(photos));

// 4. nothing secret goes online: Next inlines any NEXT_PUBLIC_* value from .env files into the pages, so a
// secret given that prefix by mistake would be published. Fail on secret-looking text (the file is named, the value never printed).
const SECRET = [/\d{6,}:[A-Za-z0-9_-]{30,}/, /TELEGRAM_[A-Z_]+/, /\bsk-[A-Za-z0-9_-]{20,}/, /AIza[0-9A-Za-z_-]{35}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];
const TEXT = new Set(['.html', '.js', '.css', '.json', '.txt', '.webmanifest', '.svg', '.map', '']);
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const leaks = walk(OUT).filter((f) => TEXT.has(path.extname(f).toLowerCase()) && SECRET.some((re) => re.test(fs.readFileSync(f, 'utf8'))));
if (leaks.length) { console.error(`Secret-looking text in the web build — not publishing:\n  ${leaks.map((f) => path.relative(ROOT, f)).join('\n  ')}`); process.exit(1); }
const envFiles = walk(OUT).filter((f) => path.basename(f).startsWith('.env'));
if (envFiles.length) { console.error(`A settings file leaked into the web build: ${envFiles.map((f) => path.relative(ROOT, f)).join(', ')}`); process.exit(1); }

const size = (dir) => fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
console.log(`\nWeb edition ready in out/ — ${famList.length} font families, ${photos.length} photos, ${(size(OUT) / 1e6).toFixed(1)} MB.`);
console.log('Try it: npm run preview:web   ·   Deploy: see DEPLOY.md');
