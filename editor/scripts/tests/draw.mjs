// Assistant draw tool test (run against a TEST studio with a tab open, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8796 npm run test:draw
// Draws ready shapes and an SVG path through /api/agent and checks they become path elements; bad input must fail clearly.
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8796';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test edits posts: run it on a test studio, not on 8765.'); process.exit(2); }
const send = (body) => fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
let failed = 0;
const check = (step, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); };

const state0 = await send({ action: 'state' });
const verse = state0.result.post.elements.find((e) => ['verse', 'headline', 'paragraph'].includes(e.type));
const get = async (id) => (await send({ action: 'state' })).result.post.elements.find((e) => e.id === id);

const face = await send({ action: 'draw', args: { shape: 'face', x: 50, y: 40, width: 30, fill: 'accent' } });
const faceEl = face.ok && await get(face.result.id);
check('a face is ONE drawing with 4 parts', faceEl && faceEl.type === 'path' && faceEl.drawing && faceEl.parts === 4, JSON.stringify(face).slice(0, 200));
check('palette name "accent" became the palette colour', faceEl && faceEl.fills.includes(state0.result.post.palette.accent), JSON.stringify(faceEl?.fills));

const arcs = await send({ action: 'draw', args: { svg: 'M10 50 A40 40 0 1 1 90 50 a40 20 0 0 1 -80 0 Z m30 0 h20 v10 h-20 z', fill: '#04EFAF' } });
check('arcs and relative commands are drawn', arcs.ok, JSON.stringify(arcs).slice(0, 200));

const frame = await send({ action: 'draw', args: { shape: 'frame', near: { id: verse.id }, place: 'around', gap: 30 } });
const f = frame.result ?? {};
check('a frame "around" hugs the element', frame.ok && Math.abs(f.x - verse.x) < 0.01 && Math.abs(f.y - verse.y) < 0.01 && f.width > verse.width && f.height > verse.height && (await get(f.id)).z < verse.z, JSON.stringify(f));

const star = await send({ action: 'draw', args: { shape: 'star', near: verse.id, place: 'below', width: 8 } });
const st = star.result ?? {};
check('"below" sits under the element, centred', star.ok && Math.abs(st.x - verse.x) < 0.01 && st.y - st.height / 2 > verse.y + verse.height / 2, JSON.stringify(st));

const bigger = await send({ action: 'edit_drawing', args: { scale: 1.5 } });
check('"bigger" changes the last drawing, not a new one', bigger.ok && bigger.result.id === st.id && Math.abs(bigger.result.width - st.width * 1.5) < 0.01, JSON.stringify(bigger).slice(0, 200));
const recol = await send({ action: 'edit_drawing', args: { fill: '#FF0000', dx: -5 } });
const starEl = await get(st.id);
check('recolour and move', recol.ok && starEl.fills.includes('#FF0000') && Math.abs(starEl.x - (st.x - 5)) < 0.01, JSON.stringify(starEl).slice(0, 300));
const round = await send({ action: 'edit_drawing', args: { shape: 'circle' } });
check('redraw keeps the same element and place', round.ok && round.result.id === st.id && Math.abs(round.result.x - starEl.x) < 0.01, JSON.stringify(round).slice(0, 200));
const corner = await send({ action: 'draw', args: { shape: 'crescent', anchor: 'top-right', width: 10 } });
check('anchor top-right lands in the top-right, inside the canvas', corner.ok && corner.result.x > 70 && corner.result.y < 30 && corner.result.x + corner.result.width / 2 < 100, JSON.stringify(corner).slice(0, 200));

const badShape = await send({ action: 'draw', args: { shape: 'dragon' } });
check('unknown shape is refused with the list', !badShape.ok && /Shapes:/.test(badShape.error));
const badPath = await send({ action: 'draw', args: { svg: 'M0 0 L5' } });
check('a broken path is refused clearly', !badPath.ok && /missing number/.test(badPath.error), badPath.error);
const badColour = await send({ action: 'draw', args: { shape: 'circle', fill: 'url(javascript:1)' } });
check('a bad colour is refused', !badColour.ok && /not valid/.test(badColour.error), badColour.error);
const empty = await send({ action: 'draw', args: {} });
check('nothing to draw is refused', !empty.ok);
for (let i = 0; i < 9; i++) await send({ action: 'undo' });
process.exit(failed ? 1 : 0);
