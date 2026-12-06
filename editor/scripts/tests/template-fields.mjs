// Template fields test (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8808 CHROME_PATH=/usr/bin/google-chrome npm run test:template-fields
// Names slots on a finished post (one through the Inspector box), pastes a list (table, lines, JSON) and checks:
// one new post per row, the template's look copied, Arabic with tashkeel kept, a too-long row reported by number,
// slots/columns that matched nothing reported, the template untouched, and nothing exported.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8808';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test makes posts: run it on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const settle = (ms = 900) => p.waitForTimeout(ms);
const exportsNow = () => (fs.existsSync(path.join(DATA, 'exports')) ? fs.readdirSync(path.join(DATA, 'exports')) : []);

await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => !!window.__studio), 60000);
await settle(1500);
const postsBefore = await p.evaluate(() => window.__studio.getState().posts.map((x) => x.id));
const exportsBefore = exportsNow();

// ── the template: a finished post with a verse, a poet and a source ──────────
await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await settle(300);
await p.getByTestId('new-post').click(); await settle();
await p.evaluate(() => window.__studio.getState().applyStyle('bold-hook')); await settle(1500);
const tmpl = await p.evaluate(() => {
  const s = window.__studio.getState(); const post = s.currentPost();
  const texts = post.elements.filter((e) => ['verse', 'headline', 'paragraph', 'label', 'footer'].includes(e.type) && !e.hidden).sort((a, c) => c.fontSize * c.width - a.fontSize * a.width);
  return { id: post.id, texts: texts.map((e) => ({ id: e.id, type: e.type, text: e.text })), total: post.elements.length };
});
console.log('   template texts:', tmpl.texts.map((t) => t.type).join(', '));
check('The template post has at least two text elements', tmpl.texts.length >= 2);
const [A, B, C] = tmpl.texts;

// the slot box in the Inspector (the first one by hand, the others through the store)
await p.evaluate((id) => window.__studio.getState().selectElement(id), A.id); await settle(500);
const box = p.getByTestId('slot-input');
check('A text element shows the "Template slot" box in the Inspector', await box.isVisible());
await box.fill('verse'); await box.press('Enter'); await settle(400);
const slotOf = (id) => p.evaluate((i) => window.__studio.getState().currentPost().elements.find((e) => e.id === i)?.slot, id);
check('Typing a name and Enter saves it on the element', (await slotOf(A.id)) === 'verse');
await p.evaluate(({ B, C }) => { const s = window.__studio.getState(); s.updateElement(B.id, { slot: 'poet' }); if (C) s.updateElement(C.id, { slot: 'source' }); }, { B, C });
// a fixed-size verse so a long row really overflows (auto-fit would shrink it). A post from a style now comes
// auto-stacked, and in a stack plain text hugs its lines (its box grows with the text), so the verse is taken out of
// the column first: then its box keeps its size and a long row overflows it.
await p.evaluate((id) => window.__studio.getState().unstackElement(id), A.id);
await waitFor(() => p.evaluate((id) => !window.__studio.getState().currentPost().elements.find((e) => e.id === id)?.stack, A.id));
await p.evaluate((id) => window.__studio.getState().updateElement(id, { fontSizeAuto: false, fontSize: 110 }), A.id);
await settle(500);
check('The slots poet' + (C ? ' and source' : '') + ' are saved', (await slotOf(B.id)) === 'poet' && (!C || (await slotOf(C.id)) === 'source'));

// ── the panel ────────────────────────────────────────────────────────────────
await p.evaluate(() => window.__studio.getState().setLeftDock('template')); await settle(500);
check('The Template fields panel lists the slots', (await p.getByTestId('template-slot').count()) === (C ? 3 : 2));
const ARABIC = 'قُلْ هُوَ اللَّهُ أَحَدٌ';
const LONG = Array.from({ length: 70 }, (_, i) => `كلمة${i}`).join(' ');
// header names slots + one column that is not a slot; the source column is missing -> "source" matches nothing
const table = ['verse,poet,bogus', `${ARABIC},الشاعر الأول,x`, `${LONG},الشاعر الثاني,y`, 'بيت قصير,الشاعر الثالث,z'].join('\n');
await p.getByTestId('template-input').fill(table);
await p.getByTestId('template-run').click();
check('The run finishes and reports 3 posts made', await waitFor(() => p.getByTestId('template-report-count').isVisible(), 90000) && /3/.test(await p.getByTestId('template-report-count').innerText()));
const report = await p.getByTestId('template-report').innerText();
console.log('   report:', report.replace(/\n/g, ' / ').slice(0, 400));
await p.screenshot({ path: `${SHOTS}/template-fields-01-report.png` });
const st = await p.evaluate(() => window.__studio.getState().posts.map((x) => ({ id: x.id, title: x.title, elements: x.elements, styleId: x.styleId, format: x.format, palette: x.palette })));
const made = st.filter((x) => !postsBefore.includes(x.id) && x.id !== tmpl.id);
check('3 new posts exist next to the template', made.length === 3, String(made.length));
const textIn = (post, slot) => post.elements.find((e) => e.slot === slot)?.text;
check('Row 1: Arabic with tashkeel kept exactly in the verse slot', textIn(made[0], 'verse') === ARABIC, textIn(made[0], 'verse'));
check('Row 1: the poet slot got its text', textIn(made[0], 'poet') === 'الشاعر الأول');
check('Row 3 got its own verse and poet', textIn(made[2], 'verse') === 'بيت قصير' && textIn(made[2], 'poet') === 'الشاعر الثالث');
const t0 = st.find((x) => x.id === tmpl.id);
check('The new posts copy the template look (style, format, palette, element count)', made.every((m) => m.styleId === t0.styleId && m.format === t0.format && JSON.stringify(m.palette) === JSON.stringify(t0.palette) && m.elements.length === t0.elements.length));
check('New posts have fresh element ids', made.every((m) => m.elements.every((e) => !t0.elements.some((o) => o.id === e.id))));
check('The template itself was not changed', t0.elements.find((e) => e.slot === 'verse').text === A.text);
const problems = await p.getByTestId('template-problems').innerText();
check('The too-long row 2 is reported as "row 2: …doesn\'t fit"', /row 2: .*fit/i.test(problems), problems.slice(0, 200));
check('Rows 1 and 3 are not in the problem list', !/row [13]:/.test(problems));
check('The report names the column that matched no slot (bogus)', /bogus/.test(await p.getByTestId('template-unknown').innerText()));
if (C) check('The report names the slot that matched nothing (source)', /source/.test(await p.getByTestId('template-unfilled').innerText()));
check('Nothing was exported', JSON.stringify(exportsNow()) === JSON.stringify(exportsBefore));
check('The new posts are saved to disk', await waitFor(() => made.every((m) => fs.existsSync(`${DATA}/posts/${m.id}.json`)), 10000));

// ── lines with | in slot order, and JSON ─────────────────────────────────────
await p.evaluate((id) => window.__studio.getState().selectPost(id), tmpl.id); await settle(600);
await p.getByTestId('template-input').fill(`${ARABIC} | شاعر\nبيت آخر | شاعر آخر`);
await p.getByTestId('template-run').click();
check('Lines with | fill the slots in order (2 posts)', await waitFor(async () => /2/.test(await p.getByTestId('template-report-count').innerText()), 60000));
const afterLines = await p.evaluate(() => window.__studio.getState().posts.length);
check('…and no unknown column', (await p.getByTestId('template-unknown').count()) === 0);
await p.evaluate((id) => window.__studio.getState().selectPost(id), tmpl.id); await settle(600);
await p.getByTestId('template-input').fill('[{"verse":"من جدَّ وجدَ","poet":"مثل","nope":"1"},{"verse":"x"}]');
await p.getByTestId('template-run').click();
check('JSON: one post per object (2 posts), unknown key "nope" reported', await waitFor(async () => /2/.test(await p.getByTestId('template-report-count').innerText()) && /nope/.test(await p.getByTestId('template-unknown').innerText()), 60000));
await p.evaluate((id) => window.__studio.getState().selectPost(id), tmpl.id); await settle(600);
const countBefore = await p.evaluate(() => window.__studio.getState().posts.length);
await p.getByTestId('template-input').fill('[{"verse": ');
await p.getByTestId('template-run').click(); await settle(400);
check('Broken JSON gives a clear message and makes no post', (await p.getByTestId('template-error').isVisible()) && (await p.evaluate(() => window.__studio.getState().posts.length)) === countBefore, `${afterLines}`);

// a post without slots
await p.evaluate(() => window.__studio.getState().setLeftDock('posts')); await settle(300);
await p.getByTestId('new-post').click(); await settle(800);
await p.evaluate(() => window.__studio.getState().setLeftDock('template')); await settle(400);
check('A post with no slots says so and the button is off', (await p.getByTestId('template-no-slots').isVisible()) && await p.getByTestId('template-run').isDisabled());

check('Nothing exported at the end either', JSON.stringify(exportsNow()) === JSON.stringify(exportsBefore));
check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));

// tidy up: test posts go to data/_to_delete/ (deletePost moves them, never deletes)
const ours = await p.evaluate((before) => window.__studio.getState().posts.map((x) => x.id).filter((id) => !before.includes(id)), postsBefore);
for (const id of ours) await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
await settle(1500);
console.log(`   moved ${ours.length} test posts to data/_to_delete/`);
fs.writeFileSync(`${SHOTS}/template-fields-results.json`, JSON.stringify(results, null, 2));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
await b.close();
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
