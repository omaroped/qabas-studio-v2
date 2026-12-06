// Six medium bug fixes (run against a TEST studio started with QABAS_AGY_LIMIT_MS=4000: "medium-test-studio", port 8795):
//   STUDIO_URL=http://127.0.0.1:8795 CHROME_PATH=/usr/bin/google-chrome npm run test:medium
//  1 importing a carousel gives it a fresh set id (twice = two sets, never one doubled set)
//  2 undo on a slide keeps the set's current numbering (no duplicate "02 / 04")
//  3 a page that reconnects under the same id replaces the dead connection
//  4 a font check that could not run says so (a warning), instead of passing silently
//  5 the canvas keeps fitting after the empty state came and went (ResizeObserver watches the mounted element)
//  6 a hung AI is stopped by the run limit and the next message can start (no stuck 409)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = (process.env.STUDIO_URL || 'http://127.0.0.1:8795').replace(/\/+$/, '');
if (/:8765\b/.test(STUDIO_URL)) { console.error('Run this on a test studio, not on 8765.'); process.exit(2); }
const results = [];
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not yet */ } await p.waitForTimeout(200); } return false; }
const postsBefore = new Set(fs.existsSync(path.join(DATA, 'posts')) ? fs.readdirSync(path.join(DATA, 'posts')).map((f) => f.replace(/\.json$/, '')) : []);
await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => window.__studio?.getState().posts.length >= 0 && !!window.__agentPage), 60000); await p.waitForTimeout(1500);

// ── 1. import ──
const made = await p.evaluate(() => { const s = window.__studio.getState(); return s.makeCarousel([{ text: 'one' }, { text: 'two' }, { text: 'three' }]); });
const grp = () => p.evaluate((ids) => { const s = window.__studio.getState(); return s.posts.filter((x) => ids.includes(x.id)).map((x) => ({ id: x.id, set: x.carousel?.id })); }, made);
const orig = await grp(); const origSet = orig[0].set;
const copies = await p.evaluate((ids) => { const s = window.__studio.getState(); const src = s.posts.filter((x) => ids.includes(x.id)); s.importPosts(src); s.importPosts(src); const sets = {}; for (const x of window.__studio.getState().posts) if (x.carousel) sets[x.carousel.id] = (sets[x.carousel.id] || 0) + 1; return sets; }, made);
check('Importing a carousel twice makes two new sets of 3, and the original stays 3', copies[origSet] === 3 && Object.values(copies).filter((n) => n === 3).length >= 3, JSON.stringify(Object.entries(copies).filter(([, n]) => n >= 3)));

// ── 2. undo keeps numbering ──
await p.evaluate((ids) => window.__studio.setState({ currentPostId: ids[2], selectedElementId: null }), made);
const third = made[2];
await p.evaluate((id) => { const s = window.__studio.getState(); const t = s.posts.find((x) => x.id === id).elements.find((e) => e.type === 'headline' || e.type === 'verse' || e.type === 'paragraph'); s.selectElement(t.id); s.updateElement(t.id, { fontSize: t.fontSize + 2 }); }, third);
await p.evaluate((id) => { window.__studio.setState({ currentPostId: window.__studio.getState().posts.find((x) => x.id === id).id }); }, made[0]);
await p.evaluate(() => window.__studio.getState().addSlide('four'));
await p.waitForTimeout(500);
await p.evaluate((id) => window.__studio.setState({ currentPostId: id }), third);
const counterOf = (id) => p.evaluate((i) => { const x = window.__studio.getState().posts.find((q) => q.id === i); return { index: x.carousel.index, texts: x.elements.filter((e) => e.type === 'counter' || e.role === 'slide-counter' || e.role === 'counter-label').map((e) => e.text) }; }, id);
const before = await counterOf(third);
await p.evaluate(() => { const s = window.__studio.getState(); s.undo(); s.undo(); s.redo(); s.undo(); });
const after = await counterOf(third);
check('Undo / redo on a slide keeps its place and counters as the set is now', after.index === before.index && JSON.stringify(after.texts) === JSON.stringify(before.texts), `before ${JSON.stringify(before)} after ${JSON.stringify(after)}`);

// ── 3. same page id registers once ──
const PAGE = `dup-${Date.now()}`;
const sse = async () => { const ac = new AbortController(); const r = await fetch(`${STUDIO_URL}/api/agent/stream?page=${PAGE}`, { signal: ac.signal }); const got = []; (async () => { try { const dec = new TextDecoder(); for await (const c of r.body) got.push(dec.decode(c)); } catch { /* aborted */ } })(); return { got, ac }; };
const first = await sse(), second = await sse();
await new Promise((r) => setTimeout(r, 400));
fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'state', args: {}, page: PAGE }) }).catch(() => {});
await new Promise((r) => setTimeout(r, 800));
const hit = (x) => x.got.join('').includes('"action":"state"');
check('A reconnecting page gets the command; the older dead connection does not', hit(second) && !hit(first), `old ${hit(first)} new ${hit(second)}`);
first.ac.abort(); second.ac.abort();

// ── 4. font check cannot run ──
await p.route('**/api/fonts/check', (r) => r.abort());
await p.evaluate((id) => { const s = window.__studio.getState(); window.__studio.setState({ currentPostId: id }); const t = s.posts.find((x) => x.id === id).elements.find((e) => e.type === 'headline' || e.type === 'verse' || e.type === 'paragraph'); s.updateElement(t.id, { text: 'نص جديد لا يوجد في الذاكرة ' + Date.now() }); }, third);
const warned = await waitFor(() => p.evaluate(() => (window.__qa || []).some((i) => i.severity === 'warning' && /font check could not run/.test(i.message))), 10000);
check('A font check that could not run shows a warning, not a clean pass', warned);
await p.unroute('**/api/fonts/check');

// ── 5. canvas keeps fitting ──
const canvasW = () => p.evaluate(() => document.querySelector('.studio-canvas')?.getBoundingClientRect().width ?? 0);
await p.evaluate(() => { const s = window.__studio; window.__prev = s.getState().currentPostId; s.setState({ currentPostId: null }); });
await p.waitForTimeout(400);
await p.evaluate(() => window.__studio.setState({ currentPostId: window.__prev }));
await p.waitForTimeout(800);
const wBig = await canvasW();
await p.setViewportSize({ width: 900, height: 900 }); await p.waitForTimeout(900);
const wSmall = await canvasW();
check('After the empty state came and went, the canvas still refits when the window shrinks', wBig > 0 && wSmall > 0 && wSmall < wBig - 20, `${Math.round(wBig)}px → ${Math.round(wSmall)}px`);
await p.setViewportSize({ width: 1440, height: 900 });

// ── 6. hung AI is stopped ──
const ask = (message) => fetch(`${STUDIO_URL}/api/assistant`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, stub: true }) });
const t0 = Date.now();
const hung = await ask('hang-test please');
const text = await hung.text();
check('A hung AI is stopped by the run limit with a plain message', /took too long and was stopped/.test(text) && Date.now() - t0 < 15000, `${Date.now() - t0} ms: ${text.slice(-120)}`);
let again = { status: 0 };
for (let i = 0; i < 20 && again.status !== 200; i++) { await new Promise((r) => setTimeout(r, 500)); again = await ask('#ffffff'); if (again.status === 200) await again.text(); }
check('Afterwards the next message can start (lock released once agy exited)', again.status === 200, `status ${again.status}`);

check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
// test posts: moved aside, never deleted
const del = path.join(DATA, '_to_delete'); fs.mkdirSync(del, { recursive: true });
for (const f of fs.readdirSync(path.join(DATA, 'posts'))) if (!postsBefore.has(f.replace(/\.json$/, ''))) fs.renameSync(path.join(DATA, 'posts', f), path.join(del, `medium-${f}`));
await b.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
