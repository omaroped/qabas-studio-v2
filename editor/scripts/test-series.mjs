// Series test (run against a test studio, never the live one on 8765): `STUDIO_URL=http://127.0.0.1:8781 npm run test:series`
// Gives the studio AI's make_series one long text (scripts/fixtures/tasbeeh-series.txt) and checks that it becomes ONE
// carousel with a designed slide per part: a cover, the hadith / athar / ayat with their references, a closing slide;
// the text is all there, nothing overlaps or leaves the safe area, and the quality check has no errors.
// Screenshots of every slide go to data/test-shots/series/. The test slides are moved to data/_to_delete/ at the end.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8781';
if (new URL(STUDIO_URL).port === '8765') { console.error('Refusing to test on the live studio (8765). Start a test studio on another port.'); process.exit(1); }
const SHOTS = path.join(DATA, 'test-shots', 'series');
fs.mkdirSync(SHOTS, { recursive: true });
const TEXT = fs.readFileSync(path.join(ROOT, 'scripts', 'fixtures', 'tasbeeh-series.txt'), 'utf8');
const results = [];
function check(step, ok, detail = '') { results.push({ step, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }
const bare = (s) => s.replace(/[ً-ٰٟۖ-ۭـ​-‏﻿]/g, '').replace(/[=*]/g, '').replace(/\s+/g, ' ').trim();

const postsBefore = fs.existsSync(path.join(DATA, 'posts')) ? fs.readdirSync(path.join(DATA, 'posts')).map((f) => f.replace(/\.json$/, '')) : [];
await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length > 0), 30000);
const TEST_PAGE = await (async () => { await waitFor(() => p.evaluate(() => !!window.__agentPage)); return p.evaluate(() => window.__agentPage); })();
await p.evaluate(() => fetch('/api/agent/focus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page: window.__agentPage }) }));
const agent = (action, args) => fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, page: TEST_PAGE }) }).then((r) => r.json());

try {
  // 1. one call, the whole text
  const t0 = Date.now();
  const r = await agent('make_series', { text: TEXT });
  const rep = r.result;
  check('make_series answers with the slides it made', !!rep?.slides?.length, r.error || `${rep?.slides?.length} slides in ${((Date.now() - t0) / 1000).toFixed(1)}s, body ${rep?.bodySize}px, fonts ${JSON.stringify(rep?.fonts)}`);
  if (!rep?.slides?.length) throw new Error(r.error || 'no slides');
  const kinds = rep.slides.map((s) => s.kind);
  console.log('   kinds:', kinds.join(' → '));

  // 2. one carousel, not separate posts
  const posts = await p.evaluate((ids) => ids.map((id) => window.__studio.getState().posts.find((x) => x.id === id)), rep.slides.map((s) => s.id));
  const sets = new Set(posts.map((x) => x?.carousel?.id));
  check('All slides are ONE carousel set, in order', sets.size === 1 && !sets.has(undefined) && posts.every((x, i) => x.carousel.index === i), `${sets.size} set(s)`);
  check('A cover first and a closing slide last', kinds[0] === 'cover' && kinds[kinds.length - 1] === 'closing');
  check('The hadith and athar get slides of their own', kinds.filter((k) => k === 'hero').length >= 4, `${kinds.filter((k) => k === 'hero').length} quote slides`);
  check('The ayat get an ayat slide', kinds.includes('ayat'));
  check('Between 6 and 14 slides', kinds.length >= 6 && kinds.length <= 14, `${kinds.length}`);

  // 3. the text is all there: every reference, every quote; nothing rewritten
  const all = bare(posts.flatMap((x) => x.elements.filter((e) => 'text' in e && !e.hidden).map((e) => e.text)).join(' '));
  const must = ['البخاري (١١٥٤)', 'أحمد (٢٠٠٥٠) والنسائي (١٠١٨٧)', 'الترمذي (٢٤٢)', 'النسائي (١٢٩٨) حسَّنه الألباني', 'رواه أبو الشيخ في العظمة (١٤٥) بإسناد صحيح', 'البقرة: 31', 'سبأ: 41', 'المائدة: 116',
    'سبحانك اللهم وبحمدك أشهد ألا إله إلا أنت أستغفرك وأتوب إليك', 'فالتسبيح ثناءٌ على الله، وأدب في المناجاة', 'التسبيح بين يدي الدعاء', 'سبِّحي اللَّهَ عشرًا'];
  const missing = must.filter((m) => !all.includes(bare(m)));
  check('Every quote and reference is in the slides, word for word', missing.length === 0, missing.join(' | '));
  const words = (s) => bare(s).replace(/[«»﴿﴾()[\].،:؟!❁★◆─←]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
  const src = words(TEXT), shown = new Set(words(all));
  const lost = src.filter((w) => !shown.has(w));
  check('No word of the text is left out', lost.length === 0, lost.slice(0, 8).join(' '));
  check('The tashkeel is kept (Uthmani ayat too)', all.length > 0 && posts.some((x) => x.elements.some((e) => e.text?.includes('سُبۡحَٰنَكَ'))));

  // 4. same look and body size on every slide
  const looks = new Set(posts.map((x) => `${x.styleId}|${x.textureId}|${x.palette.paper}|${x.palette.ink}`));
  check('Every slide has the same look (style, texture, palette)', looks.size === 1, [...looks][0]);
  const bodySizes = new Set(posts.flatMap((x) => x.elements.filter((e) => e.role === 'body' && e.type === 'paragraph').map((e) => e.fontSize)));
  check('The story has one body size across the series', bodySizes.size <= 1, [...bodySizes].join(', '));

  // 5. the quality check: no errors on any slide; screenshots
  const qaBad = rep.slides.filter((s) => s.errors.length);
  check('The quality check has no errors on any slide', qaBad.length === 0, qaBad.map((s) => `#${s.slide} ${s.kind}: ${s.errors.join('; ')}`).join(' | '));
  for (const s of rep.slides) {
    await p.evaluate((id) => window.__studio.getState().selectPost(id), s.id);
    await p.waitForTimeout(900);
    const overflow = await p.evaluate(() => [...document.querySelectorAll('.studio-canvas [data-overflow="true"]')].length);
    if (overflow) check(`Slide ${s.slide} (${s.kind}): no text overflows its box`, false, `${overflow} boxes`);
    await p.locator('.studio-canvas').screenshot({ path: `${SHOTS}/${String(s.slide).padStart(2, '0')}-${s.kind}.png` });
    if (s.warnings.length) console.log(`   slide ${s.slide} warnings: ${s.warnings.join(' | ')}`);
  }
  // text boxes never overlap each other and stay inside the safe area (60px sides, 40px top/bottom at 1080)
  const geo = posts.map((x) => {
    const H = x.format === 'feed' ? 1350 : 1080;
    const boxes = x.elements.filter((e) => 'text' in e && !e.hidden && e.role !== 'ornament').map((e) => ({ id: e.id, role: e.role, l: (e.x - e.width / 2) * 10.8, r: (e.x + e.width / 2) * 10.8, t: (e.y - e.height / 2) / 100 * H, b: (e.y + e.height / 2) / 100 * H }));
    const out = boxes.filter((q) => q.l < 60 || q.r > 1020 || q.t < 40 || q.b > H - 40);
    const over = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const A = boxes[i], B = boxes[j];
      if (Math.min(A.r, B.r) - Math.max(A.l, B.l) > 1 && Math.min(A.b, B.b) - Math.max(A.t, B.t) > 1) over.push(`${A.role}/${B.role}`);
    }
    return { out, over };
  });
  check('No text box overlaps another', geo.every((g) => !g.over.length), geo.map((g, i) => g.over.length ? `#${i + 1}: ${g.over.join(',')}` : '').filter(Boolean).join(' | '));
  check('Every text box is inside the safe area', geo.every((g) => !g.out.length), geo.map((g, i) => g.out.length ? `#${i + 1}: ${g.out.map((o) => o.role).join(',')}` : '').filter(Boolean).join(' | '));
  check('Each slide is numbered (01 / N)', posts.every((x, i) => x.elements.some((e) => (e.type === 'counter' || e.role === 'slide-counter') && e.text.includes(`${String(i + 1).padStart(2, '0')} / ${String(posts.length).padStart(2, '0')}`))));

  // 6. a second look: the same text with another style
  const r2 = await agent('make_series', { text: TEXT, style: 'hairline-classic' });
  check('make_series with another style works too', !!r2.result?.slides?.length && r2.result.slides.every((s) => !s.errors.length), r2.error || r2.result.slides.filter((s) => s.errors.length).map((s) => `#${s.slide}: ${s.errors.join('; ')}`).join(' | '));
  if (r2.result?.slides?.length) {
    for (const s of r2.result.slides.slice(0, 3)) {
      await p.evaluate((id) => window.__studio.getState().selectPost(id), s.id); await p.waitForTimeout(900);
      await p.locator('.studio-canvas').screenshot({ path: `${SHOTS}/hairline-${String(s.slide).padStart(2, '0')}-${s.kind}.png` });
    }
  }
  // 7. a short series with one hadith: the quote font must have « » too (it was picked without them), and the star is drawable
  const SHORT = 'التسبيح بين يدي الدعاء:\n\nمن أدب الدخول على الله والدعاء بين يديه التسبيح.\n\nوفي دعاء كفارة المجلس يقول ﷺ: «سبحانك اللهم وبحمدك أشهد ألا إله إلا أنت أستغفرك وأتوب إليك» أحمد (٢٠٠٥٠)\n\nفالتسبيح ثناءٌ على الله، وأدب في المناجاة.';
  const r3 = await agent('make_series', { text: SHORT });
  check('A short series with one hadith has no errors (« » drawable)', !!r3.result?.slides?.length && r3.result.slides.every((s) => !s.errors.length), r3.error || r3.result.slides.filter((s) => s.errors.length).map((s) => `#${s.slide}: ${s.errors.join('; ')}`).join(' | '));
  check('The title star is a mark the fonts can draw', !!r3.result?.marks?.star && !!rep.marks?.star, `${JSON.stringify(rep.marks)} / ${JSON.stringify(r3.result?.marks)}`);
  const bad = await agent('make_series', { text: 'قصير' });
  check('A text that is too short is refused', !!bad.error, bad.error);

  check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
} finally {
  // the test slides go to data/_to_delete/ (moved, never deleted)
  const madeIds = await p.evaluate((before) => window.__studio.getState().posts.map((x) => x.id).filter((id) => !before.includes(id)), postsBefore);
  for (const id of madeIds) await p.evaluate((id) => window.__studio.getState().deletePost(id), id);
  await p.waitForTimeout(1500);
  console.log(`   moved ${madeIds.length} test posts to data/_to_delete/`);
  fs.writeFileSync(`${SHOTS}/results.json`, JSON.stringify(results, null, 2));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
  await b.close();
}
process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
