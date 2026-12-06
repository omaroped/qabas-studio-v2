#!/usr/bin/env node
// Update legacy imports after moving files from a branch that predates the folder reorganization.
// Run `node scripts/tools/fix-imports.mjs --check` from editor/ for a read-only check.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EDITOR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPO = path.resolve(EDITOR, '..');
const CHECK = process.argv.includes('--check');
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length) ?? '';
const moves = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(path.join(EDITOR, 'scripts', 'tools', 'reorg-moves.json'), 'utf8')).moves).filter(([from]) => from.startsWith(ONLY)));

const CODE = /\.(ts|tsx|mjs|js|cjs)$/;
const TEXT = /\.(ts|tsx|mjs|js|cjs|json|md)$/;
const skipDirs = new Set(['from_downloads', 'showcase', 'upgrade-evidence']);
function walk(file) {
  if (!fs.statSync(file).isDirectory()) return [file];
  return fs.readdirSync(file, { withFileTypes: true })
    .filter((entry) => !entry.isSymbolicLink() && !skipDirs.has(entry.name))
    .flatMap((entry) => walk(path.join(file, entry.name)));
}
const roots = ['editor/src', 'editor/scripts', 'docs', 'design', 'editor/package.json',
  'editor/hosted.config.json', 'editor/README.md', 'editor/CLAUDE.md', 'README.md', '.claude/launch.json'];
const filesInRepo = roots.map((file) => path.join(REPO, file)).filter((file) => fs.existsSync(file)).flatMap(walk);
const rel = (abs) => path.relative(EDITOR, abs).split(path.sep).join('/');

const editorFiles = filesInRepo.map(rel).filter((file) => !file.startsWith('../'));
// Folder moves ("scripts/click/") become one move per file now inside the new folder.
const oldToNew = new Map();
for (const [from, to] of Object.entries(moves)) {
  if (!from.endsWith('/')) { oldToNew.set(from, to); continue; }
  for (const f of editorFiles) if (f.startsWith(to)) oldToNew.set(from + f.slice(to.length), f);
}
const newToOld = new Map([...oldToNew].map(([o, n]) => [n, o]));
const current = new Set(editorFiles);
const before = new Set(editorFiles.map((f) => newToOld.get(f) ?? f)); // the tree as it was before the moves

const EXTS = ['', '.ts', '.tsx', '.mjs', '.js', '.json', '/index.ts', '/index.tsx'];
function resolve(spec, fromDir, files) {
  const base = spec.startsWith('@/') ? `src/${spec.slice(2)}` : path.posix.normalize(path.posix.join(fromDir, spec));
  for (const ext of EXTS) if (files.has(base + ext)) return base + ext;
  return null;
}
function specFor(original, fromDir, target) {
  const keepExt = path.posix.extname(original) !== '' && target.endsWith(path.posix.extname(original));
  const t = keepExt ? target : target.replace(/\.(ts|tsx|mjs|js)$/, '');
  if (original.startsWith('@/')) return `@/${t.slice('src/'.length)}`;
  const r = path.posix.relative(fromDir, t);
  return r.startsWith('.') ? r : `./${r}`;
}

const IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)(['"])((?:\.{1,2}\/|@\/)[^'"\n]*)\2/g;
// Old path mentions in docs and comments: longest first, so "scripts/click/" never eats part of a longer name.
const mentions = [...Object.entries(moves)].sort((a, b) => b[0].length - a[0].length)
  .flatMap(([o, n]) => (o.startsWith('src/') ? [[o, n], [o.slice('src/'.length), n.slice('src/'.length)]] : [[o, n]]));
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const MENTION = mentions.length ? new RegExp(`(?<![\\w.-])(${mentions.map(([o]) => escape(o)).join('|')})`, 'g') : null;
const mentionTo = new Map(mentions);

let changed = 0, unresolved = 0;
const files = filesInRepo.filter((f) => TEXT.test(f) && !f.endsWith('next-env.d.ts') && !f.endsWith('package-lock.json') && f !== fileURLToPath(import.meta.url) && !f.endsWith('reorg-moves.json') && !f.endsWith('REORG-PLAN.md'));
for (const abs of files) {
  const src = fs.readFileSync(abs, 'utf8');
  let out = src;
  const inEditor = !path.relative(EDITOR, abs).startsWith('..');
  if (inEditor && CODE.test(abs)) {
    const f = rel(abs), dir = path.posix.dirname(f), oldDir = path.posix.dirname(newToOld.get(f) ?? f);
    out = out.replace(IMPORT, (all, kw, q, spec) => {
      if (resolve(spec, dir, current)) return all;
      const was = resolve(spec, oldDir, before);
      if (!was) { unresolved++; console.warn(`? ${f}: cannot resolve ${spec}`); return all; }
      return `${kw}${q}${specFor(spec, dir, oldToNew.get(was) ?? was)}${q}`;
    });
  }
  if (MENTION) out = out.replace(MENTION, (m) => mentionTo.get(m) ?? m);
  if (out === src) continue;
  changed++;
  console.log(`${CHECK ? 'would fix' : 'fixed'} ${path.relative(REPO, abs)}`);
  if (!CHECK) fs.writeFileSync(abs, out);
}
console.log(`${changed} file(s) ${CHECK ? 'need fixing' : 'fixed'}, ${unresolved} import(s) not resolved.`);
if (unresolved || (CHECK && changed)) process.exitCode = 1;
