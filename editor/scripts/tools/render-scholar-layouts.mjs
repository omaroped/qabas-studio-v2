import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = path.join(ROOT, '..', 'docs', 'showcase', 'scholar_comparisons');
fs.mkdirSync(OUT_DIR, { recursive: true });

const styles = [
  { id: 'scholar-portrait', name: 'scholar_layout_a_portrait' },
  { id: 'scholar-side', name: 'scholar_layout_b_side' },
  { id: 'scholar-podcast', name: 'scholar_layout_c_podcast' },
  { id: 'scholar-card', name: 'scholar_layout_d_card' }
];

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 1200 } });
const p = await ctx.newPage();

await p.goto('http://localhost:8765', { waitUntil: 'load' });
await p.waitForFunction(() => window.__studio && window.__studio.getState().posts.length > 0);
await p.waitForTimeout(1500);

for (const s of styles) {
  console.log(`Rendering ${s.id}...`);
  await p.evaluate((styleId) => window.__studio.getState().applyStyle(styleId), s.id);
  await p.waitForTimeout(1200);
  const canvas = p.locator('.studio-canvas');
  const outPath = path.join(OUT_DIR, `${s.name}.png`);
  await canvas.screenshot({ path: outPath });
  console.log(`Saved -> ${outPath}`);
}

await b.close();
console.log('All 4 scholar layouts rendered successfully!');
