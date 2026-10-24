// Auto-stack test (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8810 QABAS_DATA_DIR=/tmp/qabas-stack CHROME_PATH=/usr/bin/google-chrome npm run test:stack
// Three centred elements (title, rule, body) are stacked. A much longer title must push the rule and the body down
// (no overlap in QA, the gaps kept), while the same post without a stack overlaps. Undo, anchors, the Story safe zone,
// dragging the column as one, the Inspector buttons (English and Arabic) and taking the stack apart are checked too.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8810';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test makes posts: run it on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch (e) { console.warn('waiting:', e.message); } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }

await p.goto(STUDIO_URL, { waitUntil: 'load' });
await waitFor(() => p.evaluate(() => !!window.__studio), 60000); await p.waitForTimeout(1500);

const SHORT = 'العلم نور';
const LONG = 'العِلْمُ نُورٌ يَقْذِفُهُ اللهُ فِي قَلْبِ مَنْ يَشَاءُ مِنْ عِبَادِهِ، وَلَيْسَ العِلْمُ بِكَثْرَةِ الرِّوَايَةِ وَلَكِنَّهُ نُورٌ يَهْدِي بِهِ اللهُ مَنْ يَشَاءُ';
const BODY = 'قال الإمام مالك رحمه الله';

/** A fresh post with only: title (headline) at 30%, a rule at 42%, a body paragraph at 52%. Returns its id. */
async function freshPost() {
  return p.evaluate(({ SHORT, BODY }) => {
    const S = window.__studio;
    S.getState().newPost();
    const id = S.getState().currentPostId;
    const text = (o) => ({ rotation: 0, opacity: 1, fontSizeAuto: false, letterSpacing: 0, fontWeight: 400, textAlign: 'center', color: '#1a1a1a', fontFamily: '"Noto Naskh Arabic", serif', ...o });
    const elements = [
      text({ id: 'st-title', type: 'headline', x: 50, y: 30, width: 70, height: 12, zIndex: 10, text: SHORT, fontSize: 80, lineHeight: 1.48 }),
      { id: 'st-rule', type: 'rule', x: 50, y: 42, width: 30, height: 1, rotation: 0, opacity: 1, zIndex: 11, color: '#888888', thickness: 2 },
      text({ id: 'st-body', type: 'paragraph', x: 50, y: 52, width: 70, height: 8, zIndex: 12, text: BODY, fontSize: 40, lineHeight: 1.48 }),
    ];
    S.setState((s) => ({ posts: s.posts.map((q) => (q.id === id ? { ...q, elements, stacks: [] } : q)) }));
    return id;
  }, { SHORT, BODY });
}
const post = () => p.evaluate(() => window.__studio.getState().currentPost());
const el = async (id) => (await post()).elements.find((e) => e.id === id);
/** Drawn boxes in native px: the title's text, the rule, the body's text. */
const boxes = () => p.evaluate(() => {
  const c = document.querySelector('.studio-canvas'), cr = c.getBoundingClientRect(), k = cr.width / c.offsetWidth;
  const box = (sel) => { const n = c.querySelector(sel); if (!n) return null; const r = n.getBoundingClientRect(); return { t: (r.top - cr.top) / k, b: (r.bottom - cr.top) / k }; };
  return { title: box('[data-el-id="st-title"] [data-text-inner]'), rule: box('[data-el-id="st-rule"]'), body: box('[data-el-id="st-body"] [data-text-inner]'), H: c.offsetHeight };
});
const overlaps = () => p.evaluate(() => (window.__qa || []).filter((i) => /overlaps/.test(i.message)).length);
const settleQA = () => waitFor(() => p.evaluate(() => window.__qaChecking === false), 10000);
const setText = (id, text) => p.evaluate(({ id, text }) => window.__studio.getState().updateElement(id, { text }), { id, text });

// 1. without a stack, the long title runs into the rule / body (shows what the feature fixes)
await freshPost(); await p.waitForTimeout(600);
await setText('st-title', LONG); await p.waitForTimeout(900); await settleQA();
check('without a stack the long title overlaps', (await overlaps()) > 0, `${await overlaps()} overlap issue(s)`);

// 2. stack the three: nothing jumps, the gaps are recorded
await freshPost(); await p.waitForTimeout(800);
const before = await boxes();
const made = await p.evaluate(() => window.__studio.getState().stackElements(['st-title', 'st-rule', 'st-body']));
await p.waitForTimeout(600);
const after = await boxes();
let P = await post();
check('stackElements makes one stack', made && P.stacks?.length === 1 && P.elements.filter((e) => e.stack === P.stacks[0].id).length === 3);
check('making the stack moves nothing', Math.abs(after.title.t - before.title.t) < 3 && Math.abs(after.body.t - before.body.t) < 3, `title Δ${(after.title.t - before.title.t).toFixed(1)} body Δ${(after.body.t - before.body.t).toFixed(1)} px`);
const gapRule = (await el('st-rule')).stackGap, gapBody = (await el('st-body')).stackGap;
check('gaps are stored (px at 1080)', gapRule > 0 && gapBody > 0, `rule ${gapRule}px, body ${gapBody}px`);
const undoBefore = await p.evaluate(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });

// 3. the long title pushes the rest down, the gaps stay, QA finds no overlap
await setText('st-title', LONG); await p.waitForTimeout(900); await settleQA();
const grown = await boxes();
check('the long title is taller', grown.title.b - grown.title.t > (after.title.b - after.title.t) * 1.8, `${(after.title.b - after.title.t).toFixed(0)} → ${(grown.title.b - grown.title.t).toFixed(0)} px`);
check('the body moved down', grown.body.t > after.body.t + 40, `${after.body.t.toFixed(0)} → ${grown.body.t.toFixed(0)} px`);
check('nothing overlaps (QA)', (await overlaps()) === 0, `${await overlaps()} overlap issue(s)`);
const ruleTop = (await el('st-rule')).y / 100 * grown.H - (await el('st-rule')).height / 200 * grown.H;
const titleBottom = (await el('st-title')).y / 100 * grown.H + (await el('st-title')).height / 200 * grown.H;
check('the gap under the title is kept', Math.abs((ruleTop - titleBottom) - gapRule * grown.H / grown.H) < 3, `${(ruleTop - titleBottom).toFixed(1)}px (wanted ${gapRule})`);
check('the title box hugs its text (no overflow flag)', await p.evaluate(() => document.querySelector('[data-el-id="st-title"]').dataset.overflow === 'false'));
const undoAfter = await p.evaluate(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });
check('the re-layout adds no undo step of its own', undoAfter === undoBefore + 1, `${undoBefore} → ${undoAfter}`);
await p.screenshot({ path: path.join(SHOTS, 'stack-grown.png') });

// 4. undo brings the short title and the old places back
await p.evaluate(() => window.__studio.getState().undo()); await p.waitForTimeout(800);
const undone = await boxes();
check('undo: short title, body back up', (await el('st-title')).text === SHORT && Math.abs(undone.body.t - after.body.t) < 3, `body ${undone.body.t.toFixed(0)} (was ${after.body.t.toFixed(0)})`);

// 5. anchor top: the title's top stays where it is when it grows
await p.evaluate(() => { const S = window.__studio.getState(); S.setStackAnchor(S.currentPost().stacks[0].id, 'top'); }); await p.waitForTimeout(500);
const topBefore = (await boxes()).title.t;
await setText('st-title', LONG); await p.waitForTimeout(900);
const topAfter = (await boxes()).title.t;
check('anchor Top: the top stays put', Math.abs(topAfter - topBefore) < 3, `${topBefore.toFixed(0)} → ${topAfter.toFixed(0)} px`);

// 6. anchor bottom: the body's bottom stays put
await p.evaluate(() => window.__studio.getState().undo()); await p.waitForTimeout(600);
// (the column is moved down first: kept at a bottom of 732 px the grown column would leave the top of the post, and the safe area wins)
await p.evaluate(() => { const S = window.__studio.getState(); S.setStackAnchor(S.currentPost().stacks[0].id, 'bottom'); S.nudgeElement('st-body', 0, 28); }); await p.waitForTimeout(500);
const botBefore = (await boxes()).body.b;
await setText('st-title', LONG); await p.waitForTimeout(900);
const botAfter = (await boxes()).body.b;
check('anchor Bottom: the bottom stays put', Math.abs(botAfter - botBefore) < 3, `${botBefore.toFixed(0)} → ${botAfter.toFixed(0)} px`);

// 7. Story: the column is kept out of the top 250 / bottom 250 px Instagram covers
await p.evaluate(() => window.__studio.getState().setFormat('story')); await p.waitForTimeout(500);
await p.evaluate(() => { const S = window.__studio.getState(); const id = S.currentPost().stacks?.[0]?.id; if (id) S.setStackAnchor(id, 'top'); });
await p.evaluate(() => window.__studio.getState().updateElement('st-title', { y: 5 })); await p.waitForTimeout(1000);
const story = await boxes();
P = await post();
check('Story: format kept the stack', P.format === 'story' && P.stacks?.length === 1);
check('Story: the column starts below the top 250 px', story.title.t >= 245, `title top ${story.title.t.toFixed(0)} px`);
check('Story: the column ends above the bottom 250 px', story.body.b <= story.H - 245, `body bottom ${story.body.b.toFixed(0)} of ${story.H}`);
await p.evaluate(() => window.__studio.getState().setFormat('feed')); await p.waitForTimeout(800);

// 8. moving one member moves the whole column
const ys0 = (await post()).elements.filter((e) => e.stack).map((e) => e.y);
await p.evaluate(() => window.__studio.getState().nudgeElement('st-rule', 0, 2)); await p.waitForTimeout(600);
const ys1 = (await post()).elements.filter((e) => e.stack).map((e) => e.y);
check('nudging one member moves all of them', ys1.every((y, i) => Math.abs(y - ys0[i] - 2) < 0.2), ys0.map((y, i) => (ys1[i] - y).toFixed(2)).join(' / '));

// 9. Inspector: the stack rows, the gap field, anchors (real clicks)
await p.evaluate(() => { window.__studio.getState().setSelection(['st-body'], 'st-body'); window.__studio.getState().setWorkspacePanel?.('inspector'); });
await p.waitForTimeout(600);
check('Inspector shows the stack', await p.getByTestId('stack-info').isVisible().catch(() => false), await p.getByTestId('stack-info').textContent().catch(() => ''));
const bodyT0 = (await boxes()).body.t;
const gapInput = p.locator('[data-testid="stack-gap"]');
await gapInput.fill(String(gapBody + 60)); await gapInput.press('Enter'); await p.waitForTimeout(900);
check('Space above (Inspector) moves the body', (await el('st-body')).stackGap === gapBody + 60 && Math.abs((await boxes()).body.t - bodyT0) > 20, `stackGap ${(await el('st-body')).stackGap}`);
await p.getByTestId('stack-anchor-center').click(); await p.waitForTimeout(300);
check('anchor buttons work', (await post()).stacks[0].anchor === 'center');
await p.screenshot({ path: path.join(SHOTS, 'stack-inspector.png') });

// 10. take it apart: members stay, fields gone
const ysBefore = (await post()).elements.map((e) => e.y);
await p.getByTestId('unstack-btn').click(); await p.waitForTimeout(500);
P = await post();
check('Take apart: no stack, nothing moved', !P.stacks?.length && P.elements.every((e) => !e.stack && e.stackGap == null) && P.elements.every((e, i) => Math.abs(e.y - ysBefore[i]) < 0.01));

// 11. the Auto-stack button finds the centred column; a lone stack member left is let go
await freshPost(); await p.waitForTimeout(600);
await p.evaluate(() => window.__studio.getState().setSelection(['st-title'], 'st-title')); await p.waitForTimeout(400);
await p.getByTestId('auto-stack-btn').click(); await p.waitForTimeout(500);
P = await post();
check('Auto-stack button stacks the centre column', P.stacks?.length === 1 && P.elements.filter((e) => e.stack).length === 3);
await p.evaluate(() => { window.__studio.getState().removeElement('st-rule'); window.__studio.getState().removeElement('st-body'); }); await p.waitForTimeout(300);
P = await post();
check('a stack left with one member is taken apart', !P.stacks?.length && !P.elements.some((e) => e.stack));

// 12. Arabic interface: the section speaks Arabic
await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('qabas-lang') || '{"state":{"lang":"en"},"version":0}'); v.state.lang = 'ar'; localStorage.setItem('qabas-lang', JSON.stringify(v)); });
await p.reload({ waitUntil: 'load' }); await waitFor(() => p.evaluate(() => !!window.__studio), 60000); await p.waitForTimeout(1500);
await p.evaluate(() => { const S = window.__studio.getState(); const id = S.currentPost().elements[0]?.id; if (id) S.setSelection([id], id); }); await p.waitForTimeout(600);
const arText = await p.getByTestId('stack-controls').textContent().catch(() => '');
check('Arabic interface: auto-stack in Arabic', /رتّب عمود الوسط|فكّ العمود/.test(arText), arText.slice(0, 60));
await p.screenshot({ path: path.join(SHOTS, 'stack-arabic.png') });
await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('qabas-lang')); v.state.lang = 'en'; localStorage.setItem('qabas-lang', JSON.stringify(v)); });

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await b.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
