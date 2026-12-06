// Turath test (run against a test studio, never the live one on 8765): `STUDIO_URL=http://127.0.0.1:8781 npm run test:turath`
// Searches Turath from the panel, puts a verse in a NEW test post, checks the bayt, the source line, the saved file,
// undo, the disk cache and the studio AI's two actions. The test posts are moved to data/_to_delete/ at the end.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8781';
if (new URL(STUDIO_URL).port === '8765') { console.error('Refusing to test on the live studio (8765). Start a test studio on another port.'); process.exit(1); }
const SHOTS = path.join(DATA, 'test-shots', 'turath');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
function check(step, ok, detail = '') { results.push({ step, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }
const post = () => p.evaluate(() => window.__studio.getState().currentPost());
const disk = (id) => JSON.parse(fs.readFileSync(`${DATA}/posts/${id}.json`, 'utf8'));
const verseOf = (po) => po.elements.find((e) => e.type === 'verse' && !e.hidden);
const sourceOf = (po) => po.elements.find((e) => e.role === 'source' && !e.hidden);

const postsBefore = fs.existsSync(path.join(DATA, 'posts')) ? fs.readdirSync(path.join(DATA, 'posts')).map((f) => f.replace(/\.json$/, '')) : [];
await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 30000);
const TEST_PAGE = await (async () => { await waitFor(() => p.evaluate(() => !!window.__agentPage)); return p.evaluate(() => window.__agentPage); })();
await p.evaluate(() => fetch('/api/agent/focus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page: window.__agentPage }) }));
const agent = (action, args) => fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, page: TEST_PAGE }) }).then((r) => r.json());

try {
  // 1. a new test post (a bayt style)
  await p.evaluate(() => window.__studio.getState().setLeftDock('posts'));
  await p.getByTestId('new-post').click(); await p.waitForTimeout(1200);
  const made = await post();
  check('A new test post is open', !postsBefore.includes(made.id) && !!verseOf(made), `${made.id} (${made.styleId})`);
  const verseBefore = verseOf(made).text;

  // 2. the panel opens from the rail
  await p.getByRole('button', { name: /^(Find a verse|ابحث عن بيت)$/ }).click();
  check('The Find-a-verse panel opens from the left rail', await waitFor(() => p.getByTestId('turath-panel').isVisible()));

  // 3. search Turath
  await p.getByTestId('turath-query').fill('الصبر');
  await p.getByTestId('turath-search').click();
  const found = await waitFor(async () => (await p.getByTestId('turath-result').count()) > 0, 25000);
  const n = await p.getByTestId('turath-result').count();
  check('Searching "الصبر" lists verses from Turath', found, `${n} verses`);
  await p.locator('.studio-library').screenshot({ path: `${SHOTS}/1-panel-results.png` });

  // the same search through the route: what the first card shows, and that it now comes from the disk cache
  const api = await p.evaluate(() => fetch('/api/turath?q=' + encodeURIComponent('الصبر')).then((r) => r.json()));
  const cacheFiles = fs.existsSync(`${DATA}/turath-cache`) ? fs.readdirSync(`${DATA}/turath-cache`).filter((f) => f.endsWith('.json')).length : 0;
  check('A repeated search is answered from the local cache', api.cached === true && cacheFiles > 0, `${cacheFiles} cached searches in data/turath-cache`);
  const first = api.verses[0];
  check('Each verse has its book and page', !!first && !!first.bookName && first.page > 0 && /app\.turath\.io\/book\//.test(first.url), first ? `${first.bookName} ص${first.page}` : 'no verse');

  // 4. Use → the bayt, the poet and the source line
  await p.getByTestId('turath-use').first().click(); await p.waitForTimeout(1200);
  const after = await post();
  const v = verseOf(after), src = sourceOf(after);
  check('Use puts sadr and ajuz into the bayt', v?.text === `${first.sadr}\n${first.ajuz}`, JSON.stringify(v?.text));
  check('The source (book, page) is written under the verse', !!src && src.text.includes(first.bookName) && src.y > v.y, src ? `"${src.text}" at y ${src.y.toFixed(1)} (bayt at ${v.y.toFixed(1)})` : 'no source line');
  const poet = after.elements.find((e) => e.role === 'poet');
  check('The poet slot shows the poet, or is hidden when the book does not name one', !poet || (first.poet ? poet.text.includes(first.poet) && !poet.hidden : poet.hidden === true), poet ? `${poet.hidden ? 'hidden' : poet.text}` : 'no poet slot');
  check('The verse is saved to the post file', await waitFor(() => verseOf(disk(after.id))?.text === v.text && sourceOf(disk(after.id))?.text === src.text));
  await p.locator('.studio-canvas').screenshot({ path: `${SHOTS}/2-post-with-verse.png` });
  const qaErrors = await p.evaluate(() => (window.__qa || []).filter((i) => i.severity === 'error').map((i) => i.message));
  check('The quality check has no errors after the verse is placed', qaErrors.length === 0, qaErrors.join(' | '));

  // 5. one undo step brings the old bayt back
  await p.evaluate(() => window.__studio.getState().undo()); await p.waitForTimeout(600);
  const undone = await post();
  check('One undo puts the post back as it was', verseOf(undone).text === verseBefore && !!sourceOf(undone) === !!sourceOf(made));

  // 6. the studio AI: turath_search then use_turath_verse
  const s = await agent('turath_search', { query: 'الحلم' });
  const verses = s.result?.verses || [];
  check('AI action turath_search returns verses with sources', verses.length > 0 && !!verses[0].bookName, s.error || `${verses.length} verses, ${s.result?.pagesFound} pages found`);
  const u = verses[0] ? await agent('use_turath_verse', verses[0]) : { error: 'no verse' };
  await p.waitForTimeout(1000);
  const ai = await post();
  check('AI action use_turath_verse puts the verse and its source in the post', !!u.result?.verseId && verseOf(ai).text === `${verses[0].sadr}\n${verses[0].ajuz}` && sourceOf(ai)?.text.includes(verses[0].bookName), u.error || sourceOf(ai)?.text);
  const bad = await agent('use_turath_verse', { sadr: 'بيت', ajuz: 'بلا مصدر' });
  check('A verse without its source is refused', !!bad.error, bad.error);
  await p.locator('.studio-canvas').screenshot({ path: `${SHOTS}/3-post-by-ai.png` });

  check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
} finally {
  // the test posts go to data/_to_delete/ (moved, never deleted)
  const madeIds = await p.evaluate((before) => window.__studio.getState().posts.map((x) => x.id).filter((id) => !before.includes(id)), postsBefore);
  for (const id of madeIds) await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
  await p.waitForTimeout(1500);
  console.log(`   moved ${madeIds.length} test posts to data/_to_delete/`);
  fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
  await b.close();
}
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
