import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = path.join(ROOT, '..', 'docs', 'showcase', 'showcase_previews');
fs.mkdirSync(OUT_DIR, { recursive: true });

const posts = [
  'book_intro_01_diwan_al_arab',
  'book_intro_02_dostoyevsky_solitude',
  'book_intro_03_quran_reflections',
  'book_intro_04_nayef_thought',
  'book_intro_05_darwish_vintage',
  'book_intro_06_biocomputing_discovery',
];

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 1200 } });
const p = await ctx.newPage();

await p.goto('http://localhost:8765', { waitUntil: 'load' });
await p.waitForFunction(() => window.__studio && window.__studio.getState().posts.length > 0);
await p.waitForTimeout(1500);

for (const postId of posts) {
  console.log(`Rendering ${postId}...`);
  await p.evaluate((id) => window.__studio.getState().selectPost(id), postId);
  await p.waitForTimeout(1000);
  const canvas = p.locator('.studio-canvas');
  const outPath = path.join(OUT_DIR, `${postId}.png`);
  await canvas.screenshot({ path: outPath });
  console.log(`Saved -> ${outPath}`);
}

await b.close();
console.log('All 6 book preview photos rendered successfully!');
