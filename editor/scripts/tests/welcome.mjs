#!/usr/bin/env node
// Welcome page, layout gallery and first-visit tips.
//   STUDIO_URL=http://127.0.0.1:8796 npm run test:welcome      (a running test studio; never Omar's live one)
// Screenshots go to SHOT (default: docs/screenshots/welcome-2026-12-08).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const BASE = process.env.STUDIO_URL;
if (!BASE) { console.error('Set STUDIO_URL to a running test studio, e.g. http://127.0.0.1:8796'); process.exit(1); }
const SHOT = process.env.SHOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs', 'screenshots', 'welcome-2026-12-08');
fs.mkdirSync(SHOT, { recursive: true });

let failures = 0;
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
// a first-time visitor: the welcome page and the tips are forced on (automated browsers skip them otherwise)
const visitor = async (viewport) => {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(() => { try { localStorage.setItem('qabas-first-run-test', '1'); } catch (e) { console.error(e); } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { failures++; console.log('FAIL  page error — ' + e.message); });
  await page.goto(BASE);
  await page.waitForSelector('[data-testid="welcome"]', { timeout: 60_000 });
  if ((await page.getAttribute('[data-testid="welcome"]', 'dir')) !== 'rtl') await page.click('[data-testid="welcome-lang"]');
  await page.waitForSelector('[data-testid="welcome"][dir="rtl"]');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500); // the cards finish fanning out
  return { ctx, page };
};

try {
  // 1. an automated browser (tests, outside agents) goes straight to the studio
  const botCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const bot = await botCtx.newPage();
  await bot.goto(BASE);
  await bot.waitForSelector('[data-testid="studio-shell"]', { timeout: 60_000 });
  check('automated browser skips the welcome page', (await bot.locator('[data-testid="welcome"]').count()) === 0);
  await bot.waitForTimeout(6500);
  check('automated browser gets no tips', (await bot.locator('[data-testid="tip"]').count()) === 0);
  await botCtx.close();

  // 2. a visitor sees the welcome page first
  const a = await visitor({ width: 1440, height: 900 });
  check('welcome page shows the three sample layouts', (await a.page.locator('.qw-card').count()) === 3);
  check('welcome page has the wordmark', await a.page.locator('.qw-word').isVisible());
  check('the enter button says «ادخل الاستوديو»', (await a.page.textContent('[data-testid="welcome-enter"]')) === 'ادخل الاستوديو');
  const overflow = await a.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('welcome page does not scroll sideways', overflow <= 0, `overflow ${overflow}px`);
  await a.page.screenshot({ path: path.join(SHOT, 'welcome-desktop-ar.png') });

  // 3. one click enters; a reload in the same visit does not show the page again
  await a.page.click('[data-testid="welcome-enter"]');
  await a.page.waitForSelector('[data-testid="studio-shell"]', { timeout: 60_000 });
  check('enter opens the studio', (await a.page.locator('[data-testid="welcome"]').count()) === 0);

  // 4. the first tip comes by itself, once
  await a.page.waitForSelector('[data-testid="tip"][data-tip="start"]', { timeout: 15_000 });
  check('first tip appears', true);
  await a.page.screenshot({ path: path.join(SHOT, 'tip-first-ar.png') });
  await a.page.click('[data-testid="tip-ok"]');
  check('«فهمت» closes the tip', (await a.page.locator('[data-testid="tip"]').count()) === 0);
  const seen = await a.page.evaluate(() => JSON.parse(localStorage.getItem('qabas-tips-v1')).seen);
  check('the tip is remembered as seen', seen.includes('start'), JSON.stringify(seen));
  await a.page.reload();
  await a.page.waitForSelector('[data-testid="studio-shell"]', { timeout: 60_000 });
  check('reload goes straight back to the studio', (await a.page.locator('[data-testid="welcome"]').count()) === 0);
  await a.page.waitForTimeout(6500);
  check('a seen tip does not come back', (await a.page.locator('[data-testid="tip"][data-tip="start"]').count()) === 0);
  await a.ctx.close();

  // 5. «تصفّح التصاميم» opens the big gallery; a click uses that layout
  const b = await visitor({ width: 1440, height: 900 });
  await b.page.click('[data-testid="welcome-browse"]');
  await b.page.waitForSelector('[data-testid="style-gallery"]', { timeout: 60_000 });
  await b.page.waitForFunction(() => window.__studio?.getState().currentPost(), null, { timeout: 60_000 });
  const cards = await b.page.locator('[data-testid^="gallery-card-"]').count();
  check('gallery lists every layout', cards >= 30, `${cards} cards`);
  await b.page.waitForTimeout(1200);
  await b.page.screenshot({ path: path.join(SHOT, 'gallery-desktop-ar.png') });
  await b.page.click('[data-testid="gallery-chip-dark"]');
  const dark = await b.page.locator('[data-testid^="gallery-card-"]').count();
  check('a chip narrows the gallery', dark > 0 && dark < cards, `${dark} dark layouts`);
  await b.page.click('[data-testid="gallery-chip-all"]');
  const before = await b.page.evaluate(() => window.__studio.getState().currentPost().styleId);
  const pick = before === 'maroon-blush' ? 'coral-glossary' : 'maroon-blush';
  await b.page.click(`[data-testid="gallery-card-${pick}"]`);
  check('picking a layout closes the gallery', (await b.page.locator('[data-testid="style-gallery"]').count()) === 0);
  check('the open post now uses that layout', (await b.page.evaluate(() => window.__studio.getState().currentPost().styleId)) === pick);
  await b.page.evaluate((id) => window.__studio.getState().applyStyle(id), before); // leave the test studio as it was
  // the tips can be turned off for good
  await b.page.waitForSelector('[data-testid="tip"]', { timeout: 40_000 });
  await b.page.click('[data-testid="tip-off"]');
  check('«أوقف التلميحات» turns tips off', await b.page.evaluate(() => JSON.parse(localStorage.getItem('qabas-tips-v1')).off === true));
  // the Layouts panel has a door to the gallery too
  await b.page.evaluate(() => window.__studio.getState().setLeftDock('styles'));
  await b.page.click('[data-testid="styles-gallery"]');
  check('the Layouts panel opens the gallery', await b.page.locator('[data-testid="style-gallery"]').isVisible());
  await b.page.keyboard.press('Escape');
  check('Escape closes the gallery', (await b.page.locator('[data-testid="style-gallery"]').count()) === 0);
  await b.page.screenshot({ path: path.join(SHOT, 'layouts-panel-ar.png') });
  await b.ctx.close();

  // 6. phone
  const c = await visitor({ width: 390, height: 844 });
  const phoneOverflow = await c.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('phone: welcome page does not scroll sideways', phoneOverflow <= 0, `overflow ${phoneOverflow}px`);
  check('phone: the enter button is on the first screen', await c.page.evaluate(() => document.querySelector('[data-testid="welcome-enter"]').getBoundingClientRect().bottom <= window.innerHeight));
  await c.page.screenshot({ path: path.join(SHOT, 'welcome-phone-ar.png') });
  await c.ctx.close();
} catch (e) {
  failures++;
  console.error('FAIL  the test stopped early:', e);
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed` : '\nAll welcome checks passed');
process.exit(failures ? 1 : 0);
