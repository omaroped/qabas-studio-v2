// Assistant draw tool test (run against a TEST studio with a tab open, never Omar's live one on 8765):
//   STUDIO_URL=http://127.0.0.1:8796 npm run test:draw
// Draws ready shapes and an SVG path through /api/agent and checks they become path elements; bad input must fail clearly.
const STUDIO_URL = process.env.STUDIO_URL || 'http://127.0.0.1:8796';
if (/:8765\b/.test(STUDIO_URL)) { console.error('This test edits posts: run it on a test studio, not on 8765.'); process.exit(2); }
const send = (body) => fetch(`${STUDIO_URL}/api/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
let failed = 0;
const check = (step, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? '  — ' + detail : ''}`); };

const face = await send({ action: 'draw', args: { shape: 'face', x: 50, y: 40, width: 30 } });
check('face is 4 strokes', face.ok && face.result.ids.length === 4, JSON.stringify(face).slice(0, 200));
const svg = await send({ action: 'draw', args: { svg: 'M10 10 L90 10 Q90 90 10 90 Z M40 40 h20 v20 h-20 z', color: '#04EFAF' } });
check('svg with two subpaths gives 2 elements', svg.ok && svg.result.ids.length === 2, JSON.stringify(svg).slice(0, 200));
const state = await send({ action: 'state' });
const els = state.ok ? state.result.elements ?? state.result.post?.elements ?? [] : [];
const drawn = els.filter((e) => svg.result?.ids.includes(e.id));
check('drawn elements are paths in the given colour', drawn.length === 2 && drawn.every((e) => e.type === 'path' && e.color === '#04EFAF'), JSON.stringify(drawn).slice(0, 300));
const badShape = await send({ action: 'draw', args: { shape: 'dragon' } });
check('unknown shape is refused with the list', !badShape.ok && /Shapes:/.test(badShape.error));
const arc = await send({ action: 'draw', args: { svg: 'M0 0 A5 5 0 0 0 9 9' } });
check('arc command is refused clearly', !arc.ok && /Unsupported path command A/.test(arc.error));
const empty = await send({ action: 'draw', args: {} });
check('nothing to draw is refused', !empty.ok);
await send({ action: 'undo' });
process.exit(failed ? 1 : 0);
