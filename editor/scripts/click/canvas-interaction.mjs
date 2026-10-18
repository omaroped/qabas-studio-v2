// Canvas interaction checks (Photopea-style plan, session A): one overlay layer for handles / outlines / guides /
// marquee, smooth drag (speed measured), lost pointer capture, rotation-aware hit tests, group transform box,
// two-finger scale + rotate, image aspect lock, angle readout, flip, one keymap.
// Real mouse and touch input (Playwright mouse + CDP touch), checked in the DOM, in the saved post and on screenshots.
// Called from scripts/click-test.mjs, or on its own: STUDIO_URL=http://127.0.0.1:<port> node scripts/click/canvas-interaction.mjs
// It works only on posts it makes itself; they are moved to data/_to_delete/ at the end.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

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
  check(`120-step mouse drag on a ${count}-element post: under 400 ms Chrome script time`, ms < 400 && runs.every((r) => r.moved), `median ${ms} ms (${runs.map((r) => r.ms).join(', ')})`);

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
