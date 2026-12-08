// Canvas interaction checks (Photopea-style plan, session A): one overlay layer for handles / outlines / guides /
// marquee, smooth drag (speed measured), lost pointer capture, rotation-aware hit tests, group transform box,
// two-finger scale + rotate, image aspect lock, angle readout, one keymap.
// Real mouse and touch input (Playwright mouse + CDP touch), checked in the DOM, in the saved post and on screenshots.
// Called from scripts/tests/click.mjs, or on its own: STUDIO_URL=http://127.0.0.1:<port> node scripts/tests/click/canvas-interaction.mjs
// It works only on posts it makes itself; they are moved to data/_to_delete/ at the end.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export async function canvasInteraction({ p, ctx, check, STUDIO_URL, SHOTS }) {
  const shots = path.join(SHOTS, 'canvas-interaction');
  fs.mkdirSync(shots, { recursive: true });
  const DATA = path.resolve(process.env.QABAS_DATA_DIR || path.join(ROOT, 'data'));
  const disk = (id) => JSON.parse(fs.readFileSync(`${DATA}/posts/${id}.json`, 'utf8'));
  const S = (fn, arg) => p.evaluate(fn, arg);
  const wait = (ms) => p.waitForTimeout(ms);
  const waitFor = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* not ready yet */ } await wait(120); } return false; };
  const made = [];
  const newPost = async (style = 'hairline-classic') => { const id = await S((st) => window.__studio.getState().newPost(st, 'feed'), style); made.push(id); await wait(1200); return id; };
  const el = (id) => S((i) => window.__studio.getState().currentPost().elements.find((e) => e.id === i), id);
  const undoLen = () => S(() => { const s = window.__studio.getState(); return (s.undoStack[s.currentPostId] || []).length; });
  const selection = () => S(() => { const s = window.__studio.getState(); const ids = s.selectedElementIds.includes(s.selectedElementId) ? s.selectedElementIds : (s.selectedElementId ? [s.selectedElementId] : []); return ids; });
  const centre = async (loc) => { const bb = await loc.boundingBox(); return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }; };
  const cdp = await ctx.newCDPSession(p);
  const shot = (name) => p.screenshot({ path: `${shots}/${name}.png` });
  const viewport = p.viewportSize();
  await p.setViewportSize({ width: 1440, height: 900 });

  // ── a busy post: 42 elements (the plan's speed budget is for a post this size) ──
  const busy = await newPost();
  await S(() => {
    const s = window.__studio.getState(), post = s.currentPost();
    const src = post.elements.find((e) => e.type === 'paragraph' || e.type === 'label' || e.type === 'footer') ?? post.elements[0];
    let n = post.elements.length, i = 0;
    while (n < 42) {
      s.duplicateElement(src.id);
      const copy = window.__studio.getState().selectedElement();
      s.updateElement(copy.id, { x: 12 + (i % 6) * 15, y: 8 + Math.floor(i / 6) * 13, width: 12, height: 4, role: undefined }, { skipHistory: true });
      i++; n++;
    }
    s.selectElement(null);
  });
  await wait(1500);
  const count = await S(() => window.__studio.getState().currentPost().elements.length);
  const verse = p.locator('.canvas-el[data-el-type="verse"]').first();
  const vid = await verse.getAttribute('data-el-id');

  const cv = async () => p.locator('.studio-canvas').boundingBox();
  const inOverlay = (sel) => S((q) => { const n = document.querySelector(q); return !!n && !!n.closest('[data-testid="canvas-overlay"]'); }, sel);

  // ── 1. one overlay above every element: handles, group outlines, guides, distance labels, box-select ──
  {
    // a label laid over the bayt's bottom-right corner, higher in the layer order
    const v = await el(vid);
    const cover = await S(([v]) => {
      const s = window.__studio.getState(), post = s.currentPost();
      const o = post.elements.find((e) => e.id !== v.id && e.type !== 'verse' && !e.role && e.width === 12);
      s.updateElement(o.id, { x: v.x + v.width / 2, y: v.y + v.height / 2, width: 14, height: 8, zIndex: 500 }, { skipHistory: true });
      s.selectElement(v.id);
      return o.id;
    }, [v]);
    await wait(400);
    const handleOnTop = await S(() => {
      const h = document.querySelector('[data-handle="se"]'); if (!h) return 'no handle';
      const r = h.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return t?.closest('[data-handle]') === h ? 'ok' : `covered by ${t?.closest('[data-el-id]')?.getAttribute('data-el-id') ?? t?.tagName}`;
    });
    const zOk = await S(() => { const o = document.querySelector('[data-testid="canvas-overlay"]'); const max = Math.max(...[...document.querySelectorAll('.canvas-el')].map((n) => Number(getComputedStyle(n).zIndex) || 0)); return Number(getComputedStyle(o).zIndex) > max; });
    await shot('01-handle-over-higher-element');
    check('Handles sit in the overlay above every element: a higher label over the corner does not cover the corner handle',
      handleOnTop === 'ok' && await inOverlay('[data-handle="se"]') && await inOverlay('[data-testid="selection-frame"]') && zOk, handleOnTop);
    // drag the corner handle that is under the label: the bayt resizes, the label does not move
    const c0 = await el(cover), w0 = (await el(vid)).width;
    const h = await centre(p.locator('[data-handle="se"]'));
    await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x - 40, h.y, { steps: 6 }); await p.mouse.up(); await wait(400);
    const c1 = await el(cover), w1 = (await el(vid)).width;
    check('The covered corner handle still takes the drag (bayt resized, the label over it stayed)', w1 < w0 - 1 && c1.x === c0.x && c1.y === c0.y, `width ${w0.toFixed(1)} → ${w1.toFixed(1)}`);
    await S(() => window.__studio.getState().undo()); await wait(200);
    // a group: dashed outlines in the overlay
    const other = p.locator(`.canvas-el[data-el-id="${cover}"]`);
    const ob = await other.boundingBox(); // its far corner: its centre is under the bayt's corner handle
    await p.keyboard.down('Shift'); await p.mouse.click(ob.x + ob.width * 0.85, ob.y + ob.height * 0.85); await p.keyboard.up('Shift'); await wait(300);
    const outlines = await p.getByTestId('multi-select-outline').count();
    const grp = (await selection()).length;
    check('Shift+click makes a group; its outline is drawn in the overlay', grp === 2 && outlines >= 1 && await inOverlay('[data-testid="multi-select-outline"]'), `${grp} selected, ${outlines} outline(s)`);
    await S(() => window.__studio.getState().selectElement(null)); await wait(200);
    // guides and distance labels while dragging, in the overlay
    const vc = await centre(verse);
    await p.mouse.move(vc.x, vc.y); await p.mouse.down();
    for (let i = 1; i <= 8; i++) await p.mouse.move(vc.x + i * 0.4, vc.y + i * 2);
    await wait(150);
    const guidesIn = await inOverlay('.guide-line'), gapIn = await inOverlay('[data-testid="guide-gap"]');
    await shot('02-guides-in-overlay');
    await p.mouse.up(); await wait(300);
    await S(() => window.__studio.getState().undo()); await wait(200);
    check('Snap guides and distance labels are drawn in the overlay while dragging', guidesIn && gapIn, `guides ${guidesIn}, gaps ${gapIn}`);
    // box-select from the grey workspace: the rectangle is in the overlay
    const b = await cv();
    await p.mouse.move(b.x - 12, b.y + 6); await p.mouse.down(); await p.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.3, { steps: 6 });
    const mq = await inOverlay('[data-testid="marquee"]');
    await p.mouse.up(); await wait(200);
    check('The box-select rectangle is drawn in the overlay', mq && (await selection()).length > 0, `${(await selection()).length} selected`);
    await S(() => window.__studio.getState().selectElement(null)); await wait(200);
  }

  // ── 2. smooth drag: nothing is written while the pointer moves, one write + one undo step at the end, QA after ──
  {
    await waitFor(() => S(() => window.__qaChecking === false));
    const v0 = await el(vid), u0 = await undoLen(), vc = await centre(verse);
    await p.mouse.move(vc.x, vc.y); await p.mouse.down();
    await p.mouse.move(vc.x + 60, vc.y + 50, { steps: 20 });
    await wait(500); // longer than the QA delay: QA must still wait for the drag to end
    const mid = await el(vid), qaMid = await S(() => window.__qaChecking);
    const shifted = await S((i) => document.querySelector(`.studio-canvas [data-el-id="${i}"]`).style.translate, vid);
    const frameShifted = await S((i) => document.querySelector(`[data-sel-frame="${i}"]`)?.style.translate, vid);
    await shot('03-drag-mid');
    await S(() => { window.__qaMark = window.__qa; });
    await p.mouse.up(); await wait(150);
    const v1 = await el(vid), u1 = await undoLen();
    const after = await S((i) => document.querySelector(`.studio-canvas [data-el-id="${i}"]`).style.translate, vid);
    const qaRan = await waitFor(() => S(() => window.__qa !== window.__qaMark)); // a fresh QA result after the drag
    check('During a drag the store is not written: the bayt and its frame move by a CSS translate only',
      mid.x === v0.x && mid.y === v0.y && !!shifted && shifted === frameShifted && qaMid === false, `mid x ${mid.x} (start ${v0.x}), translate "${shifted}", frame "${frameShifted}", QA running mid-drag ${qaMid}`);
    check('Letting go writes the move once: the bayt is at its new place, one undo step, the translate is cleared, QA runs',
      v1.x > v0.x + 1 && v1.y > v0.y + 1 && u1 === u0 + 1 && !after && qaRan, `x ${v0.x.toFixed(1)} → ${v1.x.toFixed(1)}, undo +${u1 - u0}, translate "${after}"`);
    await S(() => window.__studio.getState().undo()); await wait(300);
    // a resize writes at most once per frame and QA waits for its end too
    await S((i) => window.__studio.getState().selectElement(i), vid); await wait(300);
    await waitFor(() => S(() => window.__qaChecking === false));
    const u2 = await undoLen(), h = await centre(p.locator('[data-handle="e"]'));
    await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x - 50, h.y, { steps: 15 });
    await wait(500);
    const qaResize = await S(() => window.__qaChecking);
    await p.mouse.up(); await wait(300);
    check('A resize: QA holds off until it ends, and it is one undo step', qaResize === false && (await undoLen()) === u2 + 1, `QA running mid-resize ${qaResize}, undo +${(await undoLen()) - u2}`);
    await S(() => { const s = window.__studio.getState(); s.undo(); s.selectElement(null); }); await wait(300);
  }

  // ── 3. lost pointer capture / pointercancel: no gesture is left stuck ──
  {
    // the node holding the mouse's capture (Playwright's mouse is pointer 1)
    // (the browser sends lostpointercapture with the next pointer event, so one small move follows)
    const loseCapture = async () => {
      const ok = await S(() => { const n = [...document.querySelectorAll('*')].find((x) => x.hasPointerCapture?.(1)); if (!n) return false; n.releasePointerCapture(1); return true; });
      const at = await S(() => window.__lastMouse); await p.mouse.move(at.x + 1, at.y); return ok;
    };
    await S(() => { window.addEventListener('pointermove', (e) => { window.__lastMouse = { x: e.clientX, y: e.clientY }; }, true); });
    const cancelPointer = () => S(() => { const n = [...document.querySelectorAll('*')].find((x) => x.hasPointerCapture?.(1)); if (!n) return false; n.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', bubbles: true })); return true; });
    const translateOf = (i) => S((i) => document.querySelector(`.studio-canvas [data-el-id="${i}"]`).style.translate, i);
    // element drag, capture lost: it stays where it was dragged (one undo step), later moves do nothing
    let v0 = await el(vid), u0 = await undoLen(), vc = await centre(verse);
    await p.mouse.move(vc.x, vc.y); await p.mouse.down(); await p.mouse.move(vc.x + 50, vc.y + 40, { steps: 10 }); await wait(100);
    const lost = await loseCapture(); await wait(100);
    const vLost = await el(vid);
    await p.mouse.move(vc.x + 150, vc.y + 120, { steps: 5 }); await wait(100);
    const vAfter = await el(vid), tr1 = await translateOf(vid);
    await p.mouse.up(); await wait(200);
    check('Element drag, pointer capture lost: the move is kept as one undo step and the drag ends (later moves do nothing)',
      lost && vLost.x > v0.x + 1 && vAfter.x === vLost.x && !tr1 && (await undoLen()) === u0 + 1 && !(await p.locator('.guide-line').count()), `captured ${lost}, x ${v0.x.toFixed(1)} → ${vLost.x.toFixed(1)} → ${vAfter.x.toFixed(1)}, translate "${tr1}"`);
    await S(() => window.__studio.getState().undo()); await wait(300);
    // element drag, pointercancel: it goes back, no undo step
    v0 = await el(vid); u0 = await undoLen(); vc = await centre(verse);
    await p.mouse.move(vc.x, vc.y); await p.mouse.down(); await p.mouse.move(vc.x + 50, vc.y + 40, { steps: 10 }); await wait(100);
    const cancelled = await cancelPointer(); await wait(100);
    const vc1 = await el(vid), tr2 = await translateOf(vid);
    await p.mouse.up(); await wait(200);
    check('Element drag, pointercancel: the bayt goes back, no undo step, nothing left shifted',
      cancelled && vc1.x === v0.x && vc1.y === v0.y && !tr2 && (await undoLen()) === u0, `x ${v0.x} → ${vc1.x}, translate "${tr2}", undo +${(await undoLen()) - u0}`);
    // resize handle: capture lost keeps the resize; pointercancel puts it back
    await S((i) => window.__studio.getState().selectElement(i), vid); await wait(300);
    const w0 = (await el(vid)).width; u0 = await undoLen();
    let h = await centre(p.locator('[data-handle="e"]'));
    await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x - 50, h.y, { steps: 8 }); await wait(100);
    const lostH = await loseCapture(); await wait(100);
    const wLost = (await el(vid)).width;
    await p.mouse.move(h.x - 150, h.y, { steps: 4 }); await wait(100);
    const wAfter = (await el(vid)).width;
    await p.mouse.up(); await wait(200);
    check('Resize, pointer capture lost: the resize is kept as one undo step and later moves do nothing',
      lostH && wLost < w0 - 1 && wAfter === wLost && (await undoLen()) === u0 + 1, `width ${w0.toFixed(1)} → ${wLost.toFixed(1)} → ${wAfter.toFixed(1)}`);
    await S(() => window.__studio.getState().undo()); await wait(300);
    u0 = await undoLen(); h = await centre(p.locator('[data-handle="e"]'));
    await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x - 50, h.y, { steps: 8 }); await wait(100);
    const cancelH = await cancelPointer(); await wait(100);
    const wCancel = (await el(vid)).width;
    await p.mouse.up(); await wait(200);
    check('Resize, pointercancel: the bayt gets its width back, no undo step', cancelH && wCancel === w0 && (await undoLen()) === u0, `width ${w0} → ${wCancel}`);
    await S(() => window.__studio.getState().selectElement(null)); await wait(200);
    // box-select, capture lost: the rectangle goes away
    const b = await cv();
    await p.mouse.move(b.x - 12, b.y + 6); await p.mouse.down(); await p.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.2, { steps: 6 });
    const had = await p.getByTestId('marquee').count();
    const lostM = await loseCapture(); await wait(150);
    const left = await p.getByTestId('marquee').count();
    await p.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.6, { steps: 3 }); await wait(100);
    const back = await p.getByTestId('marquee').count();
    await p.mouse.up(); await wait(200);
    check('Box-select, pointer capture lost: the rectangle goes away and does not come back on later moves', lostM && had === 1 && left === 0 && back === 0, `captured ${lostM}, rectangles ${had} → ${left} → ${back}`);
    await S(() => window.__studio.getState().selectElement(null)); await wait(200);
  }

  // ── 4. rotation-aware hit tests (Ctrl+click select-below, box-select); a group keeps its shape at the edge ──
  {
    // a thin bar turned 45°, on top of everything
    const bar = await S(() => {
      const s = window.__studio.getState(), o = s.currentPost().elements.filter((e) => e.width === 12 && !e.role).at(-1);
      s.updateElement(o.id, { x: 50, y: 50, width: 50, height: 3, rotation: 45, zIndex: 600 }, { skipHistory: true });
      s.selectElement(null); return o.id;
    });
    await wait(400);
    const b = await cv(), W = await S(() => document.querySelector('.studio-canvas').offsetWidth), H = await S(() => document.querySelector('.studio-canvas').offsetHeight);
    const at = (xp, yp) => ({ x: b.x + (xp / 100) * b.width, y: b.y + (yp / 100) * b.height });
    const along = 150 / Math.SQRT2; // 150 native px along the bar from its centre
    const pIn = at(50 + (along / W) * 100, 50 + (along / H) * 100), pOut = at(50 + (216 / W) * 100, 50); // pOut: inside the unturned box only
    const ctrlClick = async (pt) => { await p.keyboard.down('Control'); await p.mouse.click(pt.x, pt.y); await p.keyboard.up('Control'); await wait(250); return S(() => window.__studio.getState().selectedElementId); };
    const onBar = await ctrlClick(pIn);
    await S(() => window.__studio.getState().selectElement(null)); await wait(150);
    const offBar = await ctrlClick(pOut);
    await shot('04-rotated-bar');
    check('Ctrl+click select-below follows the turned box: on the bar picks it, beside it (inside the unturned box) does not', onBar === bar && offBar !== bar, `on → ${onBar === bar ? 'bar' : onBar}, beside → ${offBar === bar ? 'bar' : offBar}`);
    await S(() => window.__studio.getState().selectElement(null)); await wait(150);
    // box-select from the workspace on the right: a box above the turned bar (it touches only the unturned box) and one across it
    const boxSel = async (y0, y1) => {
      const s = at(104, y0), e = at(66, y1);
      await p.mouse.move(s.x, s.y); await p.mouse.down(); await p.mouse.move(e.x, e.y, { steps: 6 }); await p.mouse.up(); await wait(200);
      const ids = await selection(); await S(() => window.__studio.getState().selectElement(null)); await wait(150); return ids;
    };
    const above = await boxSel(44, 49), across = await boxSel(60, 72);
    check('Box-select follows the turned box: a box beside the bar leaves it out, a box across it takes it', !above.includes(bar) && across.includes(bar), `beside: ${above.includes(bar)}, across: ${across.includes(bar)}`);
    // a group of two dragged far past the left edge: it stops as one, the gap between them stays
    const pair = await S(() => {
      const s = window.__studio.getState(), row = s.currentPost().elements.filter((e) => e.width === 12 && !e.role && e.rotation === 0 && Math.abs(e.y - 34) < 0.5).sort((a, b) => a.x - b.x);
      // big enough and on top, so the grab point is clear of the (touch-sized) handle hit areas
      for (const e of [row[0], row[2]]) s.updateElement(e.id, { width: 20, height: 14, zIndex: 700 }, { skipHistory: true });
      s.setSelection([row[0].id, row[2].id], row[2].id); return [row[0].id, row[2].id];
    });
    await wait(300);
    const [a0, c0] = [await el(pair[0]), await el(pair[1])];
    const pb = await p.locator(`.canvas-el[data-el-id="${pair[1]}"]`).boundingBox();
    const pc = { x: pb.x + pb.width * 0.25, y: pb.y + pb.height / 2 }; // clear of the edge-handle hit areas on a thin box
    const hitId = await S(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-el-id]')?.getAttribute('data-el-id'), [pc.x, pc.y]);
    await p.mouse.move(pc.x, pc.y); await p.mouse.down(); await p.mouse.move(pc.x - b.width, pc.y, { steps: 20 });
    const midSel = await selection();
    await p.mouse.up(); await wait(300);
    const [a1, c1] = [await el(pair[0]), await el(pair[1])];
    check('A group dragged past the edge stops as one: the leftmost centre is on the edge and the gap between them stays', Math.abs(a1.x) < 0.01 && Math.abs((c1.x - a1.x) - (c0.x - a0.x)) < 0.01 && a1.y === a0.y,
      `gap ${(c0.x - a0.x).toFixed(1)} → ${(c1.x - a1.x).toFixed(1)}, left x ${a1.x.toFixed(2)}, grabbed ${hitId === pair[1] ? 'it' : hitId}, ${midSel.length} selected mid-drag`);
    // put the bar and the pair back out of the bayt's way
    await S(([bar, pair]) => { const s = window.__studio.getState(); s.undo(); s.updateElement(bar, { hidden: true }, { skipHistory: true }); for (const id of pair) s.updateElement(id, { width: 12, height: 4, zIndex: 1 }, { skipHistory: true }); s.selectElement(null); }, [bar, pair]); await wait(300);
  }

  // ── 5. one transform box for a group: scale and turn it around its centre, one undo step each ──
  {
    // two labels on one row, made bigger and put on top; picked with click + Shift+click
    const pair = await S(() => {
      const s = window.__studio.getState(), row = s.currentPost().elements.filter((e) => e.width === 12 && !e.role && !e.hidden && e.rotation === 0 && Math.abs(e.y - 60) < 0.5).sort((a, b) => a.x - b.x);
      for (const [e, x] of [[row[1], 35], [row[3], 65]]) s.updateElement(e.id, { x, width: 20, height: 10, zIndex: 700, fontSizeAuto: false }, { skipHistory: true }); // a fixed size: it must scale with the group
      s.selectElement(null); return [row[1].id, row[3].id];
    });
    await wait(300);
    const grab = async (id) => { const bb = await p.locator(`.canvas-el[data-el-id="${id}"]`).boundingBox(); return { x: bb.x + bb.width * 0.3, y: bb.y + bb.height / 2 }; };
    let g = await grab(pair[0]); await p.mouse.click(g.x, g.y); await wait(200);
    g = await grab(pair[1]); await p.keyboard.down('Shift'); await p.mouse.click(g.x, g.y); await p.keyboard.up('Shift'); await wait(300);
    const boxes = await p.getByTestId('group-box').count(), own = await p.locator('[data-handle="se"]').count();
    await shot('05-group-box');
    check('A group gets one transform box (in the overlay) and the primary shows no handles of its own',
      boxes === 1 && own === 0 && await inOverlay('[data-testid="group-box"]') && (await p.locator('[data-handle^="group-"]').count()) === 5, `${boxes} box(es), ${own} single handle(s)`);
    const both = async () => [await el(pair[0]), await el(pair[1])];
    const mid = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    // scale: the se corner pulled out from the centre
    const [a0, b0] = await both(), u0 = await undoLen(), m0 = mid([a0, b0]);
    const gb = await p.getByTestId('group-box').boundingBox(), gc = { x: gb.x + gb.width / 2, y: gb.y + gb.height / 2 };
    const se = await centre(p.locator('[data-handle="group-se"]'));
    await p.mouse.move(se.x, se.y); await p.mouse.down(); await p.mouse.move(gc.x + (se.x - gc.x) * 1.5, gc.y + (se.y - gc.y) * 1.5, { steps: 12 }); await p.mouse.up(); await wait(300);
    const [a1, b1] = await both(), m1 = mid([a1, b1]), k = a1.width / a0.width;
    await shot('06-group-scaled');
    check('Group corner: every member scales around the group centre (boxes, gap and text by the same factor), one undo step',
      k > 1.3 && k < 1.7 && Math.abs(b1.width / b0.width - k) < 0.02 && Math.abs((b1.x - a1.x) / (b0.x - a0.x) - k) < 0.02 && Math.abs(a1.fontSize / a0.fontSize - k) < 0.05
        && Math.abs(m1.x - m0.x) < 0.2 && Math.abs(m1.y - m0.y) < 0.2 && (await undoLen()) === u0 + 1,
      `k ${k.toFixed(2)}, gap ×${((b1.x - a1.x) / (b0.x - a0.x)).toFixed(2)}, text ×${(a1.fontSize / a0.fontSize).toFixed(2)}, centre ${m0.x.toFixed(1)},${m0.y.toFixed(1)} → ${m1.x.toFixed(1)},${m1.y.toFixed(1)}`);
    await S(() => window.__studio.getState().undo()); await wait(300);
    // turn: the knob dragged a quarter turn (Shift = 15° steps)
    const gb2 = await p.getByTestId('group-box').boundingBox(), c2 = { x: gb2.x + gb2.width / 2, y: gb2.y + gb2.height / 2 };
    const knob = await centre(p.locator('[data-handle="group-rotate"]')), rr = c2.y - knob.y;
    await p.mouse.move(knob.x, knob.y); await p.keyboard.down('Shift'); await p.mouse.down();
    for (let i = 1; i <= 12; i++) { const t = (i / 12) * Math.PI / 2; await p.mouse.move(c2.x + rr * Math.sin(t), c2.y - rr * Math.cos(t)); }
    await p.mouse.up(); await p.keyboard.up('Shift'); await wait(300);
    const [a2, b2] = await both(), m2 = mid([a2, b2]);
    const H = await S(() => document.querySelector('.studio-canvas').offsetHeight), W = await S(() => document.querySelector('.studio-canvas').offsetWidth);
    const gapPx = (q, r) => ({ x: ((r.x - q.x) / 100) * W, y: ((r.y - q.y) / 100) * H });
    const g0 = gapPx(a0, b0), g2 = gapPx(a2, b2);
    await shot('07-group-turned');
    check('Group knob: every member turns 90° and the pair turns around the group centre, one undo step',
      a2.rotation === 90 && b2.rotation === 90 && Math.abs(g2.x) < 2 && Math.abs(g2.y - g0.x) < 2 && Math.abs(m2.x - m0.x) < 0.2 && Math.abs(m2.y - m0.y) < 0.2 && (await undoLen()) === u0 + 1,
      `rotations ${a2.rotation}/${b2.rotation}, gap px (${g0.x.toFixed(0)},${g0.y.toFixed(0)}) → (${g2.x.toFixed(0)},${g2.y.toFixed(0)})`);
    await S(() => window.__studio.getState().undo()); await wait(300);
    // dragging a member moves the box with the group
    const bx0 = await p.getByTestId('group-box').boundingBox(); g = await grab(pair[0]);
    await p.mouse.move(g.x, g.y); await p.mouse.down(); await p.mouse.move(g.x + 40, g.y + 30, { steps: 8 }); await wait(100);
    const bxMid = await p.getByTestId('group-box').boundingBox();
    await p.mouse.up(); await wait(300);
    const bx1 = await p.getByTestId('group-box').boundingBox();
    check('Dragging a member: the group box moves along during the drag and stays there after', Math.abs(bxMid.x - bx0.x - 40) < 3 && Math.abs(bx1.x - bx0.x - 40) < 3, `box moved ${(bxMid.x - bx0.x).toFixed(0)}px mid-drag, ${(bx1.x - bx0.x).toFixed(0)}px after`);
    await S((pair) => { const s = window.__studio.getState(); s.undo(); for (const id of pair) s.updateElement(id, { width: 12, height: 4, zIndex: 1 }, { skipHistory: true }); s.selectElement(null); }, pair); await wait(300);
  }

  // ── 6. touch: two fingers on the selection scale + turn it, elsewhere they zoom; photo corners keep the
  //       proportions (Shift frees them), text corners stay free; the angle shows while turning ──
  {
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q.x, y: q.y, id: i, radiusX: 4, radiusY: 4, force: 1 })) });
    // two fingers moved from a → b in n frames
    const twoFingers = async (a, b, n = 10, mid) => {
      await touch('touchStart', a); await wait(60);
      for (let i = 1; i <= n; i++) { await touch('touchMove', a.map((q, j) => ({ x: q.x + (b[j].x - q.x) * (i / n), y: q.y + (b[j].y - q.y) * (i / n) }))); await wait(20); if (i === n - 2 && mid) await mid(); }
      await touch('touchEnd', []); await wait(400);
    };
    const scaleNow = () => S(() => Number(document.querySelector('[data-testid="canvas-workspace"]').dataset.scale));
    // on the selected bayt: fingers 120px apart → 150px apart and turned 20°
    await S((i) => window.__studio.getState().selectElement(i), vid); await wait(300);
    const v0 = await el(vid), u0 = await undoLen(), z0 = await scaleNow(), c = await centre(verse);
    const th = (20 * Math.PI) / 180, from = [{ x: c.x - 60, y: c.y }, { x: c.x + 60, y: c.y }], to = [{ x: c.x - 75 * Math.cos(th), y: c.y - 75 * Math.sin(th) }, { x: c.x + 75 * Math.cos(th), y: c.y + 75 * Math.sin(th) }];
    let angleMid = null;
    await twoFingers(from, to, 10, async () => { angleMid = await p.getByTestId('angle-readout').textContent().catch(() => null); await shot('08-two-finger-turn'); });
    const v1 = await el(vid), z1 = await scaleNow();
    check('Two fingers on the selected bayt scale it (×1.25) and turn it (20°) around their midpoint, one undo step, the view stays',
      Math.abs(v1.width / v0.width - 1.25) < 0.04 && Math.abs(v1.rotation - (v0.rotation + 20)) < 1.5 && Math.abs(v1.x - v0.x) < 0.5 && (await undoLen()) === u0 + 1 && z1 === z0,
      `width ×${(v1.width / v0.width).toFixed(2)}, rotation ${v0.rotation} → ${v1.rotation}, zoom ${z0} → ${z1}`);
    check('The angle shows while turning and is gone after', !!angleMid && /°$/.test(angleMid) && (await p.getByTestId('angle-readout').count()) === 0, `mid-turn "${angleMid}"`);
    await S(() => window.__studio.getState().undo()); await wait(300);
    // two fingers on the empty workspace: the view zooms, the bayt does not change
    const b = await cv(), e0 = await el(vid);
    await twoFingers([{ x: b.x - 60, y: b.y + 200 }, { x: b.x - 20, y: b.y + 240 }], [{ x: b.x - 90, y: b.y + 170 }, { x: b.x + 10, y: b.y + 270 }]);
    const z2 = await scaleNow(), e1 = await el(vid);
    check('Two fingers elsewhere still zoom the view and leave the bayt alone', z2 > z0 * 1.2 && e1.width === e0.width && e1.rotation === e0.rotation, `zoom ${z0} → ${z2}`);
    await p.getByTestId('zoom-menu').click().then(() => p.getByTestId('zoom-menu-panel').getByRole('button', { name: 'Fit', exact: true }).click()).catch(() => S(() => window.__studio.getState().selectElement(null))); await wait(400);
    // two fingers landing together on the bayt while nothing is selected: the first finger selects it, but the view zooms
    await S(() => window.__studio.getState().selectElement(null)); await wait(300);
    const zf = await scaleNow(), cf = await centre(verse), f0 = await el(vid);
    await twoFingers([{ x: cf.x - 40, y: cf.y }, { x: cf.x + 40, y: cf.y }], [{ x: cf.x - 120, y: cf.y }, { x: cf.x + 120, y: cf.y }]);
    const zg = await scaleNow(), f1 = await el(vid);
    check('Two fingers landing on a bayt that was not selected zoom the view and leave the bayt alone', zg > zf * 1.5 && f1.width === f0.width && f1.rotation === f0.rotation && f1.x === f0.x, `zoom ${zf} → ${zg}, width ${f0.width} → ${f1.width}`);
    await p.getByTestId('zoom-menu').click().then(() => p.getByTestId('zoom-menu-panel').getByRole('button', { name: 'Fit', exact: true }).click()).catch(() => S(() => window.__studio.getState().selectElement(null))); await wait(400);
    // the knob with the mouse: the angle shows next to the bayt while turning
    await S((i) => window.__studio.getState().selectElement(i), vid); await wait(300);
    const knob = await centre(p.locator('[data-handle="rotate"]')), vc = await centre(verse);
    await p.mouse.move(knob.x, knob.y); await p.mouse.down(); await p.mouse.move(vc.x + 80, vc.y - 80, { steps: 6 }); await wait(100);
    const knobAngle = await p.getByTestId('angle-readout').textContent().catch(() => null), turning = (await el(vid)).rotation;
    await p.mouse.up(); await wait(200);
    check('Turning with the knob shows the angle it is at', knobAngle === `${turning}°` && (await p.getByTestId('angle-readout').count()) === 0, `readout "${knobAngle}", rotation ${turning}`);
    await S(() => window.__studio.getState().undo()); await wait(300);
    // a photo: corner drag keeps its proportions, Shift frees them; a text corner stays free
    const img = await S(() => {
      const s = window.__studio.getState();
      s.addElement({ id: 'ci-photo', type: 'image', src: '/icon-512.png', fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 0, x: 30, y: 78, width: 30, height: 20, rotation: 0, opacity: 1, zIndex: 800 });
      s.selectElement('ci-photo'); return 'ci-photo';
    });
    await wait(400);
    const W = await S(() => document.querySelector('.studio-canvas').offsetWidth), H = await S(() => document.querySelector('.studio-canvas').offsetHeight);
    const ratio = (e) => (e.width * W) / (e.height * H);
    const cornerDrag = async (dx, dy, shift) => {
      const h = await centre(p.locator('[data-handle="se"]'));
      if (shift) await p.keyboard.down('Shift');
      await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x + dx, h.y + dy, { steps: 8 }); await p.mouse.up();
      if (shift) await p.keyboard.up('Shift');
      await wait(300);
    };
    const i0 = await el(img);
    await cornerDrag(-60, -20); // pulled in more on x than on y: a free box would change shape
    const i1 = await el(img);
    await shot('09-photo-corner');
    await S(() => window.__studio.getState().undo()); await wait(300);
    await cornerDrag(-60, -20, true);
    const i2 = await el(img);
    await S(() => window.__studio.getState().undo()); await wait(300);
    check('Photo corner keeps its proportions; with Shift it resizes freely', i1.width < i0.width - 1 && Math.abs(ratio(i1) - ratio(i0)) < 0.02 && Math.abs(ratio(i2) - ratio(i0)) > 0.05,
      `ratio ${ratio(i0).toFixed(3)} → ${ratio(i1).toFixed(3)} (plain), ${ratio(i2).toFixed(3)} (Shift)`);
    await S((i) => window.__studio.getState().selectElement(i), vid); await wait(300);
    const t0 = await el(vid);
    await cornerDrag(-60, 30);
    const t1 = await el(vid);
    await S(() => { const s = window.__studio.getState(); s.undo(); s.removeElement('ci-photo'); s.selectElement(null); }); await wait(300);
    check('A text corner (no Shift) stays free: width and height change on their own', Math.abs(ratio(t1) - ratio(t0)) > 0.05 && t1.fontSize === t0.fontSize, `ratio ${ratio(t0).toFixed(2)} → ${ratio(t1).toFixed(2)}`);
  }

  // ── 7. keys: one table, one window listener — arrows move the selection once, wherever the focus is ──
  {
    const step = 2 / 1080 * 100, near = (a, b) => Math.abs(a - b) < 1e-6;
    // a single element, focused by a click: one arrow = one 2px step, one undo step (the element and the window both listened before)
    let c = await centre(verse); await p.mouse.click(c.x - 30, c.y); await wait(200);
    const v0 = await el(vid), u0 = await undoLen();
    await p.keyboard.press('ArrowRight'); await wait(150);
    const v1 = await el(vid);
    // focus nowhere (after a panel click): the arrows still move it, Shift = 20px
    await S(() => document.activeElement?.blur()); await p.keyboard.press('Shift+ArrowDown'); await wait(150);
    const v2 = await el(vid);
    check('Arrow on the selected element: one 2px step and one undo step; with the focus nowhere Shift+arrow moves 20px',
      near(v1.x - v0.x, step) && (await undoLen()) === u0 + 2 && near(v2.y - v1.y, 20 / 1350 * 100) && v2.x === v1.x, `dx ${((v1.x - v0.x) / step).toFixed(2)} steps, dy ${((v2.y - v1.y) / 100 * 1350).toFixed(1)}px`);
    // in a text field the arrows are the field's
    const field = p.locator('input[type="text"], input:not([type]), textarea').first();
    let typed = 'no text field';
    if (await field.count()) { await field.focus(); await p.keyboard.press('ArrowLeft'); await wait(150); typed = (await el(vid)).x === v2.x ? 'kept' : 'moved'; await field.blur(); }
    check('Arrows in a text field move the caret, not the element', typed === 'kept', typed);

    // a group (two labels), focus on the primary: the whole group moves once (the group layer and the element both moved it before)
    const pair = await S(() => {
      const s = window.__studio.getState(), row = s.currentPost().elements.filter((e) => e.width === 12 && !e.role && !e.hidden && e.rotation === 0 && Math.abs(e.y - 34) < 0.5).sort((a, b) => a.x - b.x);
      s.updateElement(row[1].id, { opacity: 0.5 }, { skipHistory: true });
      s.setSelection([row[1].id, row[3].id], row[1].id); return [row[1].id, row[3].id];
    });
    await wait(300);
    await p.locator(`.canvas-el[data-el-id="${pair[0]}"]`).focus();
    const a0 = await el(pair[0]), b0 = await el(pair[1]), u1 = await undoLen();
    await p.keyboard.press('ArrowLeft'); await wait(150);
    const a1 = await el(pair[0]), b1 = await el(pair[1]);
    check('Arrow on a group: every member moves one 2px step, one undo step', near(a0.x - a1.x, step) && near(b0.x - b1.x, step) && (await undoLen()) === u1 + 1,
      `${((a0.x - a1.x) / step).toFixed(2)} / ${((b0.x - b1.x) / step).toFixed(2)} steps, undo +${(await undoLen()) - u1}`);

    // Ctrl+Alt+C / Ctrl+Alt+V copy and paste the style, and do not copy the element
    const clip0 = await S(() => JSON.stringify(window.__studio.getState().clipboard));
    await p.keyboard.press('Control+Alt+KeyC'); await wait(100);
    await S((id) => window.__studio.getState().selectElement(id), vid); await wait(150);
    await p.locator(`.canvas-el[data-el-id="${vid}"]`).focus();
    const vo = (await el(vid)).opacity;
    await p.keyboard.press('Control+Alt+KeyV'); await wait(200);
    const vp = (await el(vid)).opacity, clip1 = await S(() => JSON.stringify(window.__studio.getState().clipboard));
    check('Ctrl+Alt+C / Ctrl+Alt+V copy the style onto the bayt (opacity 0.5) and leave the element clipboard alone', vp === 0.5 && clip1 === clip0, `opacity ${vo} → ${vp}, clipboard ${clip1 === clip0 ? 'unchanged' : 'changed'}`);
    await S(() => window.__studio.getState().undo()); await wait(200);

    // Enter edits the text in place (no caret point), Escape leaves it; Delete removes, Ctrl+Z brings it back
    await p.keyboard.press('Enter'); await wait(300);
    const editing = await p.locator(`.canvas-el[data-el-id="${vid}"][data-editing-el]`).count();
    await p.keyboard.press('Escape'); await wait(200);
    const left = await p.locator('[data-editing-el]').count();
    await shot('10-keys');
    await S((id) => window.__studio.getState().selectElement(id), pair[1]); await wait(150);
    await S(() => document.activeElement?.blur()); await p.keyboard.press('Delete'); await wait(200);
    const gone = !(await el(pair[1]));
    await p.keyboard.press('Control+z'); await wait(200);
    const back = !!(await el(pair[1]));
    check('Enter edits the bayt, Escape ends it; Delete removes the selected element and Ctrl+Z brings it back', editing === 1 && left === 0 && gone && back,
      `editing ${editing}, after Escape ${left}, deleted ${gone}, back ${back}`);
    await S(() => window.__studio.getState().selectElement(null)); await wait(200);
  }

  // ── speed: a 120-step mouse drag of the bayt, Chrome script time ──
  await cdp.send('Performance.enable');
  const scriptTime = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'ScriptDuration').value * 1000;
  const dragTime = async (dy) => {
    const c = await centre(verse), y0 = (await el(vid)).y;
    await p.mouse.move(c.x, c.y);
    const t0 = await scriptTime();
    await p.mouse.down();
    await p.mouse.move(c.x + 30, c.y + dy, { steps: 120 });
    await p.mouse.up();
    const t1 = await scriptTime();
    await wait(600);
    return { ms: Math.round(t1 - t0), moved: Math.abs((await el(vid)).y - y0) > 1 };
  };
  await dragTime(40); // warm-up (first drag compiles the paths)
  const runs = [await dragTime(-40), await dragTime(40), await dragTime(-40)];
  const ms = runs.map((r) => r.ms).sort((a, b) => a - b)[1];
  fs.writeFileSync(`${shots}/drag-speed.json`, JSON.stringify({ elements: count, runs }, null, 2));
  check(`120-step mouse drag on a ${count}-element post: under 400 ms Chrome script time`, ms < 400 && runs.every((r) => r.moved), `median ${ms} ms (${runs.map((r) => r.ms).join(', ')})${runs.every((r) => r.moved) ? '' : ', the bayt did not move'}`);

  // tidy: the posts this test made go to data/_to_delete/ (moved, never deleted)
  await S((ids) => { const s = window.__studio.getState(); for (const id of ids) s.deletePost(id); }, made);
  await wait(800);
  console.log(`   canvas-interaction: moved ${made.length} test posts to data/_to_delete/`);
  if (viewport) await p.setViewportSize(viewport);
  void disk; void busy;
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
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(STUDIO_URL, { waitUntil: 'load' });
  const t0 = Date.now();
  while (Date.now() - t0 < 20000 && !(await p.evaluate(() => window.__studio?.getState().posts.length > 0).catch(() => false))) await p.waitForTimeout(200);
  await p.waitForTimeout(800);
  await canvasInteraction({ p, ctx, check, STUDIO_URL, SHOTS });
  check('No JavaScript errors on the page', errors.length === 0, errors.slice(0, 2).join(' | '));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
  await b.close();
  process.exitCode = results.some((r) => !r.ok) ? 1 : 0;
}
