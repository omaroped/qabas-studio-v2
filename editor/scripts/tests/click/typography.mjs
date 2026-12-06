// Typography layer checks: line breaks (Balanced / No lone word / Plain), kashida justification (display only),
// the type scale (QA warning + "Whole post"), and the Arabic words-per-line hints.
// Real clicks on the Inspector pills, checked in the DOM (which words sit on which line), in the saved post and in QA.
// Called from scripts/tests/click.mjs, or on its own: STUDIO_URL=http://127.0.0.1:<port> node scripts/tests/click/typography.mjs
// It works only on posts it makes itself; they are moved to data/_to_delete/ at the end.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PROSE = 'قال الإمام الشافعي رحمه الله: العلم ما نفع، ليس العلم ما حُفِظ، ومن تعلّم القرآن عظمت قيمته، ومن نظر في الفقه نبل قدره، ومن كتب الحديث قويت حجته، ومن نظر في اللغة رقّ طبعه، ومن لم يصن نفسه لم ينفعه علمه';

export async function typography({ p, check, STUDIO_URL, SHOTS }) {
  const shots = path.join(SHOTS, 'typography');
  fs.mkdirSync(shots, { recursive: true });
  const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
  const disk = (id) => JSON.parse(fs.readFileSync(`${DATA}/posts/${id}.json`, 'utf8'));
  const S = (fn, arg) => p.evaluate(fn, arg);
  const wait = (ms) => p.waitForTimeout(ms);
  const waitFor = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not ready yet */ } await wait(150); } return false; };
  const page = await S(() => window.__agentPage);
  const agent = (action, args) => fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, page }) }).then((r) => r.json());
  const made = [];
  const newPost = async (style) => { const id = await S((st) => window.__studio.getState().newPost(st, 'feed'), style); made.push(id); await wait(1200); return id; };
  const update = (id, patch) => S(([i, ch]) => window.__studio.getState().updateElement(i, ch), [id, patch]);
  const el = (id) => S((i) => window.__studio.getState().currentPost().elements.find((e) => e.id === i), id);
  const select = (id) => S((i) => window.__studio.getState().selectElement(i), id);
  // the QA of the open post, once it has finished checking
  const issues = async () => { await wait(400); await waitFor(() => S(() => !window.__qaChecking), 10000); return S(() => (window.__qa || []).map((i) => ({ id: i.elementId, sev: i.severity, msg: i.message }))); };
  // words per line of one element as drawn now, and its drawn text
  const drawn = (id) => S((i) => {
    const inner = document.querySelector(`.studio-canvas [data-el-id="${i}"] [data-text-inner]`);
    const r = document.createRange(), lines = [];
    const w = document.createTreeWalker(inner, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) for (const m of n.textContent.matchAll(/\S+/g)) {
      r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      const b = r.getBoundingClientRect(), l = lines.find((x) => Math.abs(x.top - b.top) < b.height / 2);
      if (l) l.n++; else lines.push({ top: b.top, n: 1 });
    }
    return { shape: lines.map((l) => l.n), text: inner.textContent, wrap: inner.style.textWrap };
  }, id);
  const click = async (testId) => { await p.getByTestId(testId).scrollIntoViewIfNeeded(); await p.getByTestId(testId).click(); await wait(700); };

  // ── a long prose quote set so that plain line breaking leaves one word alone on the last line ──
  const postId = await newPost('highlighter-quote');
  const pid = await S(() => window.__studio.getState().currentPost().elements.find((e) => e.type === 'paragraph' && e.role !== 'ornament')?.id);
  await update(pid, { text: PROSE, fontSizeAuto: false, fontSize: 52, fontFamily: 'NT Panorama Naskh', textAlign: 'justify', textWrap: 'wrap', kashida: false });
  await wait(800);
  let width = null;
  for (let w = 50; w <= 92 && width == null; w += 1) {
    await update(pid, { width: w }); await wait(120);
    const d = await drawn(pid);
    if (d.shape.length >= 3 && d.shape[d.shape.length - 1] === 1) width = w;
  }
  await select(pid); await wait(600);
  const plain = await drawn(pid);
  const orphanWarn = (await issues()).filter((i) => i.id === pid && /alone on the last line/.test(i.msg));
  await p.locator('.studio-canvas').screenshot({ path: `${shots}/01-plain-lone-word.png` });
  check('Line breaks Plain: a long Arabic quote leaves one word alone on the last line and QA says so', width != null && orphanWarn.length === 1, `width ${width}%, lines ${plain.shape.join(',')}`);

  await click('wrap-balance');
  const bal = await drawn(pid);
  const balWarn = (await issues()).filter((i) => i.id === pid && /alone on the last line/.test(i.msg));
  await waitFor(() => disk(postId).elements.find((e) => e.id === pid)?.textWrap === 'balance');
  await p.locator('.studio-canvas').screenshot({ path: `${shots}/02-balanced.png` });
  const spread = Math.max(...bal.shape.slice(0, -1)) - Math.min(...bal.shape);
  check('Line breaks → Balanced: even lines (no lone word), the warning is gone and the choice is saved',
    bal.wrap === 'balance' && bal.shape[bal.shape.length - 1] >= 2 && spread <= 2 && balWarn.length === 0 && disk(postId).elements.find((e) => e.id === pid).textWrap === 'balance',
    `lines ${plain.shape.join(',')} → ${bal.shape.join(',')}`);

  await click('wrap-pretty');
  const pretty = await drawn(pid);
  check('Line breaks → No lone word: the last line has at least two words', pretty.wrap === 'pretty' && pretty.shape[pretty.shape.length - 1] >= 2, `lines ${pretty.shape.join(',')}`);

  // ── kashida: the drawn text gets ـ inside the words, the saved text never does, tashkeel stays ──
  await click('wrap-balance');
  const before = await drawn(pid);
  await click('kashida-toggle');
  await waitFor(async () => /ـ/.test((await drawn(pid)).text), 6000);
  const k = await drawn(pid), kEl = await el(pid);
  await waitFor(() => disk(postId).elements.find((e) => e.id === pid)?.kashida === true);
  const saved = disk(postId).elements.find((e) => e.id === pid);
  const tatweels = (k.text.match(/ـ/g) || []).length;
  await p.locator('.studio-canvas').screenshot({ path: `${shots}/03-kashida.png` });
  check('Kashida on: justified lines are stretched with ـ in the drawing only (saved text unchanged, tashkeel kept, same lines, الله never stretched)',
    tatweels > 0 && !saved.text.includes('ـ') && !kEl.text.includes('ـ') && saved.textAlign === 'justify'
      && k.text.replace(/ـ/g, '') === before.text && /حُفِظ/.test(k.text.replace(/ـ/g, '')) && k.shape.join() === before.shape.join() && k.text.includes('الله'),
    `${tatweels} ـ, lines ${k.shape.join(',')}`);
  await click('kashida-toggle');
  const off = await drawn(pid);
  check('Kashida off: the drawing is the plain text again', !off.text.includes('ـ') && off.text === before.text);

  // ── type scale: a footer as big as the main text breaks it; "Whole post" puts it back, and undo works ──
  const fid = await S(() => window.__studio.getState().currentPost().elements.find((e) => e.type === 'footer' && /[A-Za-z؀-ۿ]/.test(e.text) && !e.hidden)?.id);
  await update(fid, { fontSize: 52 });
  const scaleWarn = (await issues()).filter((i) => i.id === fid && /breaks the type scale/.test(i.msg));
  await select(pid); await wait(500);
  await click('scale-post');
  const fSize = (await el(fid)).fontSize;
  const afterWarn = (await issues()).filter((i) => /breaks the type scale/.test(i.msg));
  await S(() => window.__studio.getState().undo()); await wait(500);
  const undone = (await el(fid)).fontSize;
  await S(() => window.__studio.getState().redo()); await wait(300);
  check('Type scale: a footer as big as the main text is flagged; "Whole post" moves it onto the scale (≤ one step under), undo brings it back',
    scaleWarn.length === 1 && fSize <= Math.round(52 / 1.2) && afterWarn.length === 0 && undone === 52, `${scaleWarn[0]?.msg ?? 'no warning'} → ${fSize}px, undo ${undone}px`);

  // ── words per line: very wide small text → "lines are long"; a narrow box → "lines are short" ──
  await update(pid, { text: `${PROSE}، ${PROSE}`, width: 92, fontSize: 22 }); // about 20 words a line, 4 lines
  const longW = (await issues()).filter((i) => i.id === pid && /lines are long/.test(i.msg));
  await update(pid, { text: PROSE, width: 30, fontSize: 52 });
  const shortW = (await issues()).filter((i) => i.id === pid && /lines are short/.test(i.msg));
  await update(pid, { width: 69, fontSize: 52 });
  const goodW = (await issues()).filter((i) => i.id === pid && /lines are (long|short)/.test(i.msg));
  check('Words per line (Arabic): long lines and short lines get a hint, a comfortable measure gets none', longW.length === 1 && shortW.length === 1 && goodW.length === 0,
    [longW[0]?.msg, shortW[0]?.msg].filter(Boolean).join(' | ') || 'no hints');

  // ── a bayt keeps its own line breaks: no Line breaks / Kashida rows for it ──
  const vid = await S(() => { const s = window.__studio.getState(); const id = s.newPost('hairline-classic', 'feed'); return id; });
  made.push(vid); await wait(1200);
  const verse = await S(() => window.__studio.getState().currentPost().elements.find((e) => e.type === 'verse')?.id);
  await select(verse); await wait(600);
  check('A bayt shows no Line breaks or Kashida setting', verse != null && (await p.getByTestId('wrap-balance').count()) === 0 && (await p.getByTestId('kashida-toggle').count()) === 0);

  // ── every style, as built, sits on the type scale (good styles trip no new QA rule) ──
  const styles = (await agent('catalog', {})).result.styles.map((s) => s.id);
  const broken = [];
  for (const st of styles) {
    const id = await S((style) => {
      window.__previousTypographyQA = window.__qa;
      return window.__studio.getState().newPost(style, 'feed');
    }, st);
    made.push(id);
    await p.waitForFunction((id) => (
      document.querySelector('.studio-canvas')?.dataset.postId === id &&
      window.__qa && window.__qa !== window.__previousTypographyQA && !window.__qaChecking
    ), id, { timeout: 10_000 });
    const bad = await S(() => window.__qa.find((i) => /breaks the type scale|lines are (long|short)|alone on the last line/.test(i.message)));
    if (bad) broken.push(`${st}: ${bad.message}`);
  }
  check(`Typography QA: none of the ${styles.length} styles, as built, breaks the type scale or gets a line-length or lone-word hint`, styles.length > 10 && broken.length === 0, broken.slice(0, 3).join(' | '));

  // tidy: the posts this test made go to data/_to_delete/ (moved, never deleted)
  await S((ids) => { const s = window.__studio.getState(); for (const id of ids) s.deletePost(id); }, made);
  console.log(`   typography: moved ${made.length} test posts to data/_to_delete/`);
}

// run on its own
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = await import('playwright');
  const STUDIO_URL = process.env.STUDIO_URL || 'http://localhost:8765';
  const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
  const SHOTS = path.join(DATA, 'test-shots');
  const results = [];
  const check = (step, ok, detail = '') => { results.push({ step, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); };
  const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(STUDIO_URL, { waitUntil: 'load' });
  const t0 = Date.now();
  while (Date.now() - t0 < 20000 && !(await p.evaluate(() => window.__studio?.getState().posts.length > 0).catch(() => false))) await p.waitForTimeout(200);
  await p.waitForTimeout(800);
  await typography({ p, check, STUDIO_URL, SHOTS });
  check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
  await b.close();
  process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
}
