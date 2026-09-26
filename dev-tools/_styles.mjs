import { chromium } from 'playwright';
const names = ['Hairline Classic','Highlighter Quote','Coral Glossary','Maroon Blush','Bold Hook','Proverb Cover','Explainer + Bayt','Calligraphy Showcase','Calligraphic Watermark','Title Over Faded Scene','Panel Card','Reflection Question','Illustrated Insight','Cinematic Scene','Dialogue'];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://localhost:8765', { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
for (const [i, n] of names.entries()) {
  const card = p.locator('aside').getByText(n, { exact: true }).first();
  if (!(await card.count())) { console.log('MISSING card', n); continue; }
  await card.scrollIntoViewIfNeeded(); await card.click();
  await p.waitForTimeout(1200);
  const qa = await p.evaluate(() => (window.__qa||[]).map(i=>i.severity[0]+': '+i.message).concat(document.querySelector('[data-testid=qa-badge]')?.textContent));
  await p.locator('.studio-canvas').screenshot({ path: `/home/claude/qabas-studio/shots/style-${String(i+1).padStart(2,'0')}.png` });
  console.log('## '+n, '=>', qa.at(-1)); qa.slice(0,-1).forEach(x=>console.log('   -', x));
}
await b.close();
