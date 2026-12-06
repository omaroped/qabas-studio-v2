// Components test (run against a TEST studio, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8822 QABAS_DATA_DIR=/tmp/qabas-components CHROME_PATH=/usr/bin/google-chrome npm run test:components
// A footer text and a rule become one component (Inspector button). It is inserted in a second post (Components panel).
// Editing the text in one post and the colour in the other changes both, on disk too; each post keeps its own positions.
// Undo / redo (also of a slider-like gesture), the exported PNG, the agent actions, Detach and the Arabic interface are checked.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8822';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test makes posts and components: run it on a test studio, not on 8765.'); process.exit(2); }
const SHOTS = path.join(DATA, 'test-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
async function waitFor(fn, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch (e) { console.warn('waiting:', e.message); } await p.waitForTimeout(200); } return false; }
function check(step, ok, detail = '') { results.push({ step, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); }
const ready = async () => { await waitFor(() => p.evaluate(() => !!window.__studio && window.__studio.getState().posts.length > 0), 60000); await p.waitForTimeout(1500); };

await p.goto(STUDIO_URL, { waitUntil: 'load' });
await ready();
const PAGE = await (async () => { await waitFor(() => p.evaluate(() => !!window.__agentPage)); return p.evaluate(() => window.__agentPage); })();
const agent = (action, args = {}) => fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, page: PAGE }) }).then((r) => r.json());

const RED = '#C0392B', GREEN = '#1E8C3A', BLUE = '#1F4FD8';
/** A fresh post with a headline and, when `withParts`, the footer + rule that become the component. Returns its id. */
async function freshPost(withParts) {
  return p.evaluate(({ withParts, RED }) => {
    const S = window.__studio;
    S.getState().newPost();
    const id = S.getState().currentPostId;
    const text = (o) => ({ rotation: 0, opacity: 1, fontSizeAuto: false, letterSpacing: 0, fontWeight: 400, textAlign: 'center', color: '#1a1a1a', fontFamily: '"Noto Naskh Arabic", serif', lineHeight: 1.48, ...o });
    const elements = [text({ id: 'cm-head', type: 'headline', x: 50, y: 30, width: 70, height: 12, zIndex: 10, text: 'العلم نور', fontSize: 80 })];
    if (withParts) elements.push(
      text({ id: 'cm-foot', type: 'footer', x: 50, y: 88, width: 60, height: 5, zIndex: 11, text: '@QABAS', fontSize: 40 }),
      { id: 'cm-rule', type: 'rule', x: 50, y: 75, width: 40, height: 2, rotation: 0, opacity: 1, zIndex: 12, color: RED, thickness: 24 },
    );
    S.setState((s) => ({ posts: s.posts.map((q) => (q.id === id ? { ...q, elements, stacks: [] } : q)) }));
    return id;
  }, { withParts, RED });
}
const postById = (id) => p.evaluate((id) => window.__studio.getState().posts.find((q) => q.id === id), id);
const instances = async (id) => (await postById(id)).elements.filter((e) => e.component);
const part = async (id, type) => (await instances(id)).find((e) => e.type === type);
const comps = () => p.evaluate(() => fetch('/api/components').then((r) => r.json()));
const onDisk = (id) => {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, 'posts', `${id}.json`), 'utf8')); }
  catch (e) { console.warn(`post ${id} not readable on disk yet:`, e.message); return null; }
};
const update = (id, patch, opts) => p.evaluate(({ id, patch, opts }) => window.__studio.getState().updateElement(id, patch, opts), { id, patch, opts });
const open = (id) => p.evaluate((id) => window.__studio.getState().selectPost(id), id);
const undoDepth = (id) => p.evaluate((id) => (window.__studio.getState().undoStack[id] || []).length, id);
const compsBefore = (await comps()).components?.length ?? 0;

// 1. make a component from two selected elements (Inspector button)
const A = await freshPost(true); await p.waitForTimeout(700);
await p.evaluate(() => window.__studio.getState().setSelection(['cm-foot', 'cm-rule'], 'cm-foot')); await p.waitForTimeout(500);
await p.getByTestId('component-make').click(); await p.waitForTimeout(300);
let instA = await instances(A);
check('Make component links both elements', instA.length === 2 && instA[0].component.id === instA[1].component.id, instA.map((e) => `${e.id}→${e.component?.part}`).join(', '));
const compId = instA[0]?.component.id;
await waitFor(async () => (await comps()).components?.some((c) => c.id === compId));
let list = (await comps()).components;
const comp = list.find((c) => c.id === compId);
check('the component is saved for the studio', comp && comp.parts.length === 2 && list.length === compsBefore + 1, comp ? `"${comp.name}", ${comp.parts.length} parts` : 'not in /api/components');
check('Inspector: "Used in 1 posts"', /1/.test(await p.getByTestId('component-usage').textContent().catch(() => '')), await p.getByTestId('component-usage').textContent().catch(() => ''));

// 2. insert it in a second post from the Components panel
const B = await freshPost(false); await p.waitForTimeout(500);
await p.evaluate(() => window.__studio.setState({ leftDock: 'components', leftDockOpen: true })); await p.waitForTimeout(800);
await p.locator(`[data-component-id="${compId}"] [data-testid="component-insert"]`).click(); await p.waitForTimeout(500);
let instB = await instances(B);
const selB = await p.evaluate(() => window.__studio.getState().selectedElementIds);
check('Insert places both parts in post B, selected', instB.length === 2 && instB.every((e) => selB.includes(e.id)) && instB.every((e) => e.component.id === compId), `${instB.length} instances`);
check('the panel shows "Used in 2 posts"', /2/.test(await p.locator(`[data-component-id="${compId}"]`).textContent()), await p.locator(`[data-component-id="${compId}"]`).textContent());
await p.screenshot({ path: path.join(SHOTS, 'components-panel.png') });

// 3. positions are per post
const footB = await part(B, 'footer'), ruleB = await part(B, 'rule');
await update(footB.id, { x: 30, y: 20, width: 40 }); await p.waitForTimeout(300);
const footA0 = await part(A, 'footer');
check('moving an instance moves only that post', footA0.x === 50 && footA0.y === 88 && footA0.width === 60 && (await part(B, 'footer')).x === 30, `A ${footA0.x},${footA0.y}  B ${(await part(B, 'footer')).x},${(await part(B, 'footer')).y}`);

// 4. text edited in B -> A follows, on disk too
await update(footB.id, { text: '@QABAS_STUDIO' }); await p.waitForTimeout(300);
check('text edited in B changes A', (await part(A, 'footer')).text === '@QABAS_STUDIO');
check('B keeps its position after the edit', (await part(B, 'footer')).x === 30);
const savedA = await waitFor(() => onDisk(A)?.elements.find((e) => e.component && e.type === 'footer')?.text === '@QABAS_STUDIO', 6000);
const savedC = await waitFor(async () => (await comps()).components.find((c) => c.id === compId)?.parts.find((x) => x.type === 'footer')?.text === '@QABAS_STUDIO', 6000);
check('saved to disk: post A and the component', savedA && savedC);

// 5. colour edited in A -> B follows; undo / redo in A change both
await open(A); await p.waitForTimeout(400);
const depthB0 = await undoDepth(B);
await update('cm-rule', { color: GREEN }); await p.waitForTimeout(300);
check('colour edited in A changes B', (await part(B, 'rule')).color === GREEN);
check('B got its own undo step', (await undoDepth(B)) === depthB0 + 1, `${depthB0} → ${await undoDepth(B)}`);
await p.evaluate(() => window.__studio.getState().undo()); await p.waitForTimeout(300);
check('undo in A puts the colour back in both', (await part(A, 'rule')).color === RED && (await part(B, 'rule')).color === RED);
await p.evaluate(() => window.__studio.getState().redo()); await p.waitForTimeout(300);
check('redo brings it back in both', (await part(A, 'rule')).color === GREEN && (await part(B, 'rule')).color === GREEN);

// 6. a gesture (slider / drag): no step per frame, one step for B on release
const depthB1 = await undoDepth(B);
await p.evaluate(({ BLUE }) => {
  const S = window.__studio, pre = S.getState().currentPost();
  for (const c of ['#2a5fe0', '#2457dc', BLUE]) S.getState().updateElement('cm-rule', { color: c }, { skipHistory: true });
  S.getState().commitDrag(pre);
}, { BLUE }); await p.waitForTimeout(300);
check('gesture: B follows with one undo step', (await part(B, 'rule')).color === BLUE && (await undoDepth(B)) === depthB1 + 1, `${depthB1} → ${await undoDepth(B)}`);
await open(B); await p.waitForTimeout(300);
await p.evaluate(() => window.__studio.getState().undo()); await p.waitForTimeout(300);
check('undo in B takes the gesture back in both', (await part(B, 'rule')).color === GREEN && (await part(A, 'rule')).color === GREEN);
await p.evaluate(() => window.__studio.getState().redo()); await p.waitForTimeout(300);

// 7. the exported PNG shows the instance (B: the rule in BLUE where B has it)
await p.waitForTimeout(1200);
const ex = (await agent('export')).result;
let px = null;
const pngFile = ex?.fileName ? path.join(DATA, 'exports', ex.fileName) : '';
if (pngFile && fs.existsSync(pngFile)) {
  const r = await part(B, 'rule');
  const url = `data:image/png;base64,${fs.readFileSync(pngFile).toString('base64')}`;
  px = await p.evaluate(async ({ url, x, y }) => {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return Array.from(g.getImageData(Math.round(img.width * x / 100), Math.round(img.height * y / 100), 1, 1).data);
  }, { url, x: r.x, y: r.y });
}
const blue = [0x1F, 0x4F, 0xD8];
check('exported PNG shows the instance', px && px.slice(0, 3).every((v, i) => Math.abs(v - blue[i]) < 40), px ? `pixel ${px} in ${ex.fileName}` : JSON.stringify(ex).slice(0, 200));

// 8. agent actions
const la = (await agent('list_components')).result;
check('agent list_components', la?.components?.some((c) => c.id === compId && c.usedIn === 2), JSON.stringify(la?.components?.find((c) => c.id === compId)));
const ia = (await agent('insert_component', { id: compId })).result;
await p.waitForTimeout(400);
check('agent insert_component adds a second copy', ia?.ids?.length === 2 && (await instances(B)).length === 4, `${(await instances(B)).length} instances in B`);
const bad = await agent('insert_component', { id: 'nope' });
check('agent insert_component refuses an unknown id', !!bad.error || bad.ok === false, JSON.stringify(bad).slice(0, 100));

// 9. detach: B's first copy becomes plain and stops following
await p.evaluate(({ ids }) => window.__studio.getState().setSelection(ids, ids[0]), { ids: [footB.id, ruleB.id] }); await p.waitForTimeout(500);
await p.getByTestId('component-detach').click(); await p.waitForTimeout(300);
const plain = (await postById(B)).elements.find((e) => e.id === footB.id);
check('Detach makes a plain element that keeps its look', plain && !plain.component && plain.text === '@QABAS_STUDIO');
await p.evaluate(() => window.__studio.getState().undo()); await p.waitForTimeout(300);
const back = (await postById(B)).elements.find((e) => e.id === footB.id);
check('undo of Detach links it again', back?.component?.id === compId && (await part(A, 'footer')).text === '@QABAS_STUDIO');
await p.evaluate(() => window.__studio.getState().redo()); await p.waitForTimeout(300);
await open(A); await p.waitForTimeout(300);
await update('cm-foot', { text: '@QABAS.ASA' }); await p.waitForTimeout(300);
const footsB = (await postById(B)).elements.filter((e) => e.type === 'footer');
check('a detached element no longer follows', footsB.find((e) => e.id === footB.id)?.text === '@QABAS_STUDIO' && footsB.some((e) => e.component && e.text === '@QABAS.ASA'), footsB.map((e) => `${e.text}${e.component ? '*' : ''}`).join(', '));

// 10. QA still runs on a post with instances
await p.waitForTimeout(800);
const qa = (await agent('qa')).result;
check('QA runs on a post with instances', Array.isArray(qa?.issues) || typeof qa === 'object', JSON.stringify(qa).slice(0, 120));

// 11. a reload brings everything back in step
await p.waitForTimeout(1500);
await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('qabas-lang') || '{"state":{"lang":"en"},"version":0}'); v.state.lang = 'ar'; localStorage.setItem('qabas-lang', JSON.stringify(v)); });
await p.reload({ waitUntil: 'load' }); await ready();
await waitFor(async () => (await part(B, 'footer'))?.text === '@QABAS.ASA', 8000);
check('after a reload both posts still match', (await part(A, 'footer')).text === '@QABAS.ASA' && (await instances(B)).filter((e) => e.type === 'footer').every((e) => e.text === '@QABAS.ASA'));

// 12. Arabic interface
await open(B); await p.waitForTimeout(400);
const anyB = (await instances(B))[0].id;
await p.evaluate((id) => window.__studio.getState().setSelection([id], id), anyB); await p.waitForTimeout(700);
const arInspector = await p.getByTestId('component-controls').textContent().catch(() => '');
check('Arabic: Inspector section', /افصله/.test(arInspector) && /مستخدم في/.test(arInspector), arInspector.slice(0, 80));
await p.evaluate(() => window.__studio.setState({ leftDock: 'components', leftDockOpen: true })); await p.waitForTimeout(800);
const arPanel = await p.getByTestId('components-panel').textContent().catch(() => '');
check('Arabic: Components panel', /المكوّنات/.test(arPanel) && /أدرج/.test(arPanel), arPanel.slice(0, 80));
await p.screenshot({ path: path.join(SHOTS, 'components-arabic.png') });
await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('qabas-lang')); v.state.lang = 'en'; localStorage.setItem('qabas-lang', JSON.stringify(v)); });

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await b.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
