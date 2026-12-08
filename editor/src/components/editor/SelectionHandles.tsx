'use client';

import { scaledContent } from '@/lib/editor/canvas/scale';
import { tr } from '@/lib/i18n';
import React, { useEffect, useRef } from 'react';
import { AnyElement, Post } from '@/lib/editor/types';
import { useEditorStore, selectedIds } from '@/lib/editor/store';
import { snapTargets, snapValue, Guides } from '@/lib/editor/canvas/snap';
import { elementCorners } from '@/lib/editor/canvas/marquee';
import { gesture, beginGesture, endGesture, useCoarsePointer, useAngleReadout, showAngle, hideAngle } from '@/lib/editor/ui/touchUi';

// Resize (8 handles) and rotate (1 handle) for the selected element.
// Everything is computed in native canvas px so rotated elements resize along their own axes,
// then stored back as % of the canvas like the rest of the layout model.
const HANDLES: { id: string; sx: -1 | 0 | 1; sy: -1 | 0 | 1; cursor: string }[] = [
  { id: 'nw', sx: -1, sy: -1, cursor: 'nwse-resize' }, { id: 'n', sx: 0, sy: -1, cursor: 'ns-resize' },
  { id: 'ne', sx: 1, sy: -1, cursor: 'nesw-resize' }, { id: 'e', sx: 1, sy: 0, cursor: 'ew-resize' },
  { id: 'se', sx: 1, sy: 1, cursor: 'nwse-resize' }, { id: 's', sx: 0, sy: 1, cursor: 'ns-resize' },
  { id: 'sw', sx: -1, sy: 1, cursor: 'nesw-resize' }, { id: 'w', sx: -1, sy: 0, cursor: 'ew-resize' },
];

const MIN_PX = 16;

/** How handles look: ~10px on screen at any zoom (14px for fingers), inside an invisible finger-sized grab area. */
const handleLook = (scale: number, coarse: boolean) => {
  const size = (coarse ? 14 : 10) / scale;
  const hit = Math.max(size, (coarse ? TOUCH_HIT : 10) / scale);
  const stroke = 1.5 / scale;
  return {
    stem: (coarse ? 40 : 26) / scale, // rotate knob sits further out on touch, clear of the corner handles
    stroke,
    hitBox: {
      position: 'absolute', width: hit, height: hit, transform: 'translate(-50%, -50%)', touchAction: 'none', zIndex: 2,
      display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'auto',
    } as React.CSSProperties,
    dot: {
      width: size, height: size, background: '#fff', border: `${stroke}px solid #4a90e2`, borderRadius: 2 / scale, pointerEvents: 'none', flexShrink: 0,
    } as React.CSSProperties,
  };
};


const TOUCH_HIT = 44; // finger-sized grab area (on-screen px); the visible square stays small

interface Props {
  element: AnyElement;
  canvasW: number; canvasH: number;   // native px
  displayW: number; displayH: number; // on-screen px
  others: AnyElement[];
  safeSidePct: number;
  onGuides: (g: Guides | null) => void;
}

const SelectionHandles: React.FC<Props> = ({ element, canvasW, canvasH, displayW, others, safeSidePct, onGuides }) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  const commitDrag = useEditorStore((s) => s.commitDrag);
  const scale = displayW / canvasW;
  const coarse = useCoarsePointer();
  type P = { clientX: number; clientY: number; shiftKey: boolean; altKey: boolean };
  // the store is written at most once per animation frame (last pointer position wins), snap targets are read once
  const drag = useRef<null | { kind: 'resize' | 'rotate'; sx: number; sy: number; startX: number; startY: number; start: AnyElement; pre: Post; cx: number; cy: number; t: { x: number[]; y: number[] }; last: P | null; raf: number; offKey?: () => void }>(null);
  useEffect(() => () => { const d = drag.current; if (d) { cancelAnimationFrame(d.raf); d.offKey?.(); drag.current = null; endGesture(); } }, []);

  const begin = (e: React.PointerEvent, kind: 'resize' | 'rotate', sx = 0, sy = 0) => {
    e.stopPropagation(); e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    // element centre on screen (for rotation): the selection frame sits exactly over the element
    const node = (e.target as HTMLElement).closest('[data-sel-frame]') as HTMLElement;
    const r = node.getBoundingClientRect();
    drag.current = {
      kind, sx, sy, startX: e.clientX, startY: e.clientY, start: { ...element },
      pre: useEditorStore.getState().currentPost()!,
      cx: r.left + r.width / 2, cy: r.top + r.height / 2,
      t: snapTargets(others, safeSidePct, useEditorStore.getState().currentPost()?.guides), last: null, raf: 0,
    };
    // Esc while resizing / rotating puts the box back as it was (the pointer can stay down)
    const d0 = drag.current;
    const onKey = (k: KeyboardEvent) => {
      if (k.key !== 'Escape' || drag.current !== d0) return;
      k.preventDefault(); k.stopImmediatePropagation();
      cancelAnimationFrame(d0.raf); d0.offKey?.();
      const s = d0.start;
      updateElement(s.id, { x: s.x, y: s.y, width: s.width, height: s.height, rotation: s.rotation, ...scaledContent(s, 1) }, { skipHistory: true });
      drag.current = null; onGuides(null); hideAngle(); endGesture();
    };
    window.addEventListener('keydown', onKey, true);
    d0.offKey = () => window.removeEventListener('keydown', onKey, true);
    beginGesture();
  };

  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    const s = d.start;
    if (gesture.pinching) { // a second finger came down: zoom instead, and undo this resize / rotate
      cancelAnimationFrame(d.raf);
      updateElement(s.id, { x: s.x, y: s.y, width: s.width, height: s.height, rotation: s.rotation, ...scaledContent(s, 1) }, { skipHistory: true });
      d.offKey?.(); drag.current = null; onGuides(null); hideAngle(); endGesture();
      return;
    }
    d.last = { clientX: e.clientX, clientY: e.clientY, shiftKey: e.shiftKey, altKey: e.altKey };
    if (!d.raf) d.raf = requestAnimationFrame(() => { d.raf = 0; if (drag.current === d) apply(d); });
  };

  const apply = (d: NonNullable<typeof drag.current>) => {
    const e = d.last;
    if (!e) return;
    d.last = null;
    const s = d.start;
    if (d.kind === 'rotate') {
      let deg = (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) * 180) / Math.PI + 90;
      deg = ((deg % 360) + 540) % 360 - 180; // -180..180
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      else for (const t of [-180, -90, 0, 90, 180]) if (Math.abs(deg - t) < 3) deg = t;
      updateElement(s.id, { rotation: Math.round(deg * 10) / 10 }, { skipHistory: true });
      showAngle(Math.round(deg * 10) / 10, s.x, s.y);
      return;
    }
    // pointer delta in native px, then into the element's own (rotated) axes
    const dx = (e.clientX - d.startX) / scale, dy = (e.clientY - d.startY) / scale;
    const th = (s.rotation * Math.PI) / 180;
    const lx = dx * Math.cos(th) + dy * Math.sin(th);
    const ly = -dx * Math.sin(th) + dy * Math.cos(th);
    const w0 = (s.width / 100) * canvasW, h0 = (s.height / 100) * canvasH;
    let w = d.sx ? Math.max(MIN_PX, w0 + d.sx * lx) : w0;
    let h = d.sy ? Math.max(MIN_PX, h0 + d.sy * ly) : h0;
    // a corner keeps the proportions: on a photo by default (Shift frees it), on text only with Shift (and the text scales too)
    const image = s.type === 'image', corner = !!d.sx && !!d.sy;
    const proportional = corner && (image ? !e.shiftKey : e.shiftKey);
    if (proportional) {
      const k = Math.max(w / w0, h / h0, MIN_PX / Math.min(w0, h0)); w = w0 * k; h = h0 * k;
    }
    // the opposite edge stays put: centre moves half the growth toward the dragged side, rotated back to canvas axes
    const hx = (d.sx * (w - w0)) / 2, hy = (d.sy * (h - h0)) / 2;
    let cx = (s.x / 100) * canvasW + hx * Math.cos(th) - hy * Math.sin(th);
    let cy = (s.y / 100) * canvasH + hx * Math.sin(th) + hy * Math.cos(th);
    let wPct = (w / canvasW) * 100, hPct = (h / canvasH) * 100, xPct = (cx / canvasW) * 100, yPct = (cy / canvasH) * 100;
    const guides: Guides = { h: [], v: [] };
    if (s.rotation === 0 && !e.altKey && !proportional) { // snapping one edge would break the proportions
      const t = d.t;
      if (d.sx) { // snap the moving vertical edge
        const edge = xPct + (d.sx * wPct) / 2, fixed = xPct - (d.sx * wPct) / 2;
        const sn = snapValue(edge, t.x);
        if (sn != null) { wPct = Math.abs(sn - fixed); xPct = (sn + fixed) / 2; guides.v.push(sn); }
      }
      if (d.sy) {
        const edge = yPct + (d.sy * hPct) / 2, fixed = yPct - (d.sy * hPct) / 2;
        const sn = snapValue(edge, t.y);
        if (sn != null) { hPct = Math.abs(sn - fixed); yPct = (sn + fixed) / 2; guides.h.push(sn); }
      }
    }
    const r2 = (v: number) => Math.round(v * 100) / 100;
    // content follows the box only while Shift is held; letting go of Shift mid-drag puts it back
    updateElement(s.id, { x: r2(xPct), y: r2(yPct), width: r2(wPct), height: r2(hPct), ...scaledContent(s, proportional && !image ? w / w0 : 1) }, { skipHistory: true });
    onGuides(guides.h.length || guides.v.length ? guides : null);
  };

  const end = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    cancelAnimationFrame(d.raf);
    d.offKey?.();
    if (e.type === 'pointercancel') { // the browser took the pointer (scroll, system gesture): put the element back
      const s = d.start;
      updateElement(s.id, { x: s.x, y: s.y, width: s.width, height: s.height, rotation: s.rotation, ...scaledContent(s, 1) }, { skipHistory: true });
    } else apply(d); // the last pointer position may still be waiting for its frame (lost capture keeps it too)
    drag.current = null;
    onGuides(null);
    hideAngle();
    endGesture();
    const target = e.target as HTMLElement;
    if (target.hasPointerCapture?.(e.pointerId)) target.releasePointerCapture(e.pointerId);
    const now = useEditorStore.getState().currentPost()?.elements.find((x) => x.id === d.start.id);
    if (now && JSON.stringify(now) !== JSON.stringify(d.start)) commitDrag(d.pre);
  };

  const { stem, stroke, hitBox, dot } = handleLook(scale, coarse);
  // on touch, side handles on a small box would cover the corners: keep only the corners there
  const wPx = (element.width / 100) * displayW, hPx = (element.height / 100) * (canvasH * scale);
  const shown = HANDLES.filter((h) => !coarse || ((h.sx !== 0 || hPx >= 3 * TOUCH_HIT) && (h.sy !== 0 || wPx >= 3 * TOUCH_HIT)));
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {/* rotate stem + knob above the top edge */}
      <div style={{ position: 'absolute', left: '50%', top: -stem, width: stroke, height: stem, background: '#4a90e2', transform: 'translateX(-50%)' }} />
      <div
        data-handle="rotate"
        title={tr('Drag to rotate (Shift = 15° steps)')}
        onPointerDown={(e) => begin(e, 'rotate')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
        style={{ ...hitBox, left: '50%', top: -stem, cursor: 'grab' }}
      ><span style={{ ...dot, borderRadius: '50%' }} /></div>
      {shown.map((h) => (
        <div
          key={h.id}
          data-handle={h.id}
          title={h.sx && h.sy ? (element.type === 'image' ? tr('Drag to resize (keeps the proportions; Shift = free)') : tr('Drag to resize the box (Shift = scale the text with it)')) : undefined}
          onPointerDown={(e) => begin(e, 'resize', h.sx, h.sy)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
          style={{ ...hitBox, left: `${50 + h.sx * 50}%`, top: `${50 + h.sy * 50}%`, cursor: h.cursor }}
        ><span style={dot} /></div>
      ))}
    </div>
  );
};

// what the small label above a selected element says (its role when it has one)
const ROLE_LABEL: Record<string, string> = { quote: 'Main text', ajuz: 'Second hemistich', poet: 'Poet', theme: 'Theme line', heading: 'Heading', body: 'Body', meta: 'Details line',
  frame: 'Frame', band: 'Band', background: 'Background', brand: 'Brand', 'counter-label': 'Counter label', 'location-label': 'Place & date', 'seal-caption': 'Seal caption', scholar: 'Scholar Name', portrait: 'Portrait' };

/** A box over an element, in canvas %, turned with it (the overlay's frames sit exactly over their elements). */
const boxStyle = (e: AnyElement): React.CSSProperties => ({
  position: 'absolute', left: `${e.x - e.width / 2}%`, top: `${e.y - e.height / 2}%`, width: `${e.width}%`, height: `${Math.max(e.height, 0.5)}%`,
  transform: `rotate(${e.rotation}deg)`,
});

const norm = (deg: number) => ((deg % 360) + 540) % 360 - 180; // -180..180

/** One transform box around a group (Photopea-style): a corner scales every member around the group's centre
 *  (positions, boxes and content together), the knob turns them all around it. Each gesture is one undo step;
 *  dragging a member moves the whole group (CanvasElement). Locked members stay put and are not in the box. */
const GroupBox: React.FC<{ members: AnyElement[]; canvasW: number; canvasH: number; displayW: number }> = ({ members, canvasW, canvasH, displayW }) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  const commitDrag = useEditorStore((s) => s.commitDrag);
  const coarse = useCoarsePointer();
  const scale = displayW / canvasW;
  type P = { x: number; y: number; shift: boolean };
  const drag = useRef<null | { kind: 'scale' | 'rotate'; start: AnyElement[]; pre: Post; sx: number; sy: number; cx: number; cy: number; c: { x: number; y: number }; last: P | null; raf: number }>(null);
  useEffect(() => () => { const d = drag.current; if (d) { cancelAnimationFrame(d.raf); drag.current = null; endGesture(); } }, []);
  // the box: around every member's turned corners, native px
  const pts = members.flatMap((m) => elementCorners(m, canvasW, canvasH));
  const x0 = Math.min(...pts.map((q) => q.x)), x1 = Math.max(...pts.map((q) => q.x)), y0 = Math.min(...pts.map((q) => q.y)), y1 = Math.max(...pts.map((q) => q.y));

  const put = (list: AnyElement[], f: (m: AnyElement) => Partial<AnyElement>) => { for (const m of list) updateElement(m.id, f(m), { skipHistory: true }); };
  const restore = (d: NonNullable<typeof drag.current>) => put(d.start, (m) => ({ x: m.x, y: m.y, width: m.width, height: m.height, rotation: m.rotation, ...scaledContent(m, 1) }));

  const begin = (e: React.PointerEvent, kind: 'scale' | 'rotate') => {
    e.stopPropagation(); e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const r = ((e.target as HTMLElement).closest('[data-group-box]') as HTMLElement).getBoundingClientRect();
    drag.current = {
      kind, start: members, pre: useEditorStore.getState().currentPost()!, sx: e.clientX, sy: e.clientY,
      cx: r.left + r.width / 2, cy: r.top + r.height / 2, c: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, last: null, raf: 0,
    };
    beginGesture();
  };
  const apply = (d: NonNullable<typeof drag.current>) => {
    const p = d.last;
    if (!p) return;
    d.last = null;
    const r2 = (v: number) => Math.round(v * 100) / 100;
    if (d.kind === 'scale') {
      const smallest = Math.min(...d.start.map((m) => Math.min((m.width / 100) * canvasW, (Math.max(m.height, 1) / 100) * canvasH)));
      const k = Math.max(MIN_PX / smallest, Math.hypot(p.x - d.cx, p.y - d.cy) / (Math.hypot(d.sx - d.cx, d.sy - d.cy) || 1));
      put(d.start, (m) => {
        const mx = (m.x / 100) * canvasW, my = (m.y / 100) * canvasH;
        return { x: r2(((d.c.x + (mx - d.c.x) * k) / canvasW) * 100), y: r2(((d.c.y + (my - d.c.y) * k) / canvasH) * 100), width: r2(m.width * k), height: r2(m.height * k), ...scaledContent(m, k) };
      });
    } else {
      let a = ((Math.atan2(p.y - d.cy, p.x - d.cx) - Math.atan2(d.sy - d.cy, d.sx - d.cx)) * 180) / Math.PI;
      a = norm(a);
      if (p.shift) a = Math.round(a / 15) * 15;
      const th = (a * Math.PI) / 180, c = Math.cos(th), sn = Math.sin(th);
      put(d.start, (m) => {
        const dx = (m.x / 100) * canvasW - d.c.x, dy = (m.y / 100) * canvasH - d.c.y;
        return { x: r2(((d.c.x + dx * c - dy * sn) / canvasW) * 100), y: r2(((d.c.y + dx * sn + dy * c) / canvasH) * 100), rotation: Math.round(norm(m.rotation + a) * 10) / 10 };
      });
      showAngle(Math.round(a * 10) / 10, (d.c.x / canvasW) * 100, (d.c.y / canvasH) * 100);
    }
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    if (gesture.pinching) { cancelAnimationFrame(d.raf); restore(d); drag.current = null; hideAngle(); endGesture(); return; }
    d.last = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
    if (!d.raf) d.raf = requestAnimationFrame(() => { d.raf = 0; if (drag.current === d) apply(d); });
  };
  const end = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    cancelAnimationFrame(d.raf);
    if (e.type === 'pointercancel') restore(d); else apply(d);
    drag.current = null;
    hideAngle();
    endGesture();
    const target = e.target as HTMLElement;
    if (target.hasPointerCapture?.(e.pointerId)) target.releasePointerCapture(e.pointerId);
    const now = useEditorStore.getState().currentPost()?.elements;
    if (now && d.start.some((m) => JSON.stringify(now.find((x) => x.id === m.id)) !== JSON.stringify(m))) commitDrag(d.pre);
  };

  const { stem, stroke, hitBox, dot } = handleLook(scale, coarse);
  const on = { onPointerMove: move, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end };
  return (
    <div data-group-box data-testid="group-box" className="pointer-events-none" style={{
      position: 'absolute', left: `${(x0 / canvasW) * 100}%`, top: `${(y0 / canvasH) * 100}%`, width: `${((x1 - x0) / canvasW) * 100}%`, height: `${((y1 - y0) / canvasH) * 100}%`,
      outline: `${stroke}px solid #4a90e2`,
    }}>
      <div style={{ position: 'absolute', left: '50%', top: -stem, width: stroke, height: stem, background: '#4a90e2', transform: 'translateX(-50%)' }} />
      <div data-handle="group-rotate" title={tr('Drag to rotate the group (Shift = 15° steps)')} {...on} onPointerDown={(e) => begin(e, 'rotate')}
        style={{ ...hitBox, left: '50%', top: -stem, cursor: 'grab' }}><span style={{ ...dot, borderRadius: '50%' }} /></div>
      {HANDLES.filter((h) => h.sx && h.sy).map((h) => (
        <div key={h.id} data-handle={`group-${h.id}`} title={tr('Drag to scale the group')} {...on} onPointerDown={(e) => begin(e, 'scale')}
          style={{ ...hitBox, left: `${50 + h.sx * 50}%`, top: `${50 + h.sy * 50}%`, cursor: h.cursor }}><span style={dot} /></div>
      ))}
    </div>
  );
};

/** The angle while turning, in a small pill beside the turning point (never turned itself). */
const AngleReadout: React.FC<{ ui: number }> = ({ ui }) => {
  const a = useAngleReadout((s) => s.angle);
  if (!a) return null;
  return (
    <div data-testid="angle-readout" className="absolute rounded bg-blue-500 text-white font-medium tabular-nums select-none whitespace-nowrap"
      style={{ left: `${a.x}%`, top: `${a.y}%`, transform: `translate(${14 * ui}px, ${14 * ui}px)`, fontSize: 11 * ui, padding: `${2 * ui}px ${5 * ui}px` }}>
      {a.deg}°
    </div>
  );
};

interface OverlayProps {
  canvasW: number; canvasH: number; displayW: number; displayH: number;
  editingId: string | null;
  safeSidePct: number;
  onGuides: (g: Guides | null) => void;
}

/** The selection, drawn in the canvas overlay above every element: the primary element's frame, label and handles,
 *  and a dashed outline on the other members of a group. Never covered by a higher element, never faded or
 *  hidden with the element's own opacity. */
export const SelectionOverlay: React.FC<OverlayProps> = ({ canvasW, canvasH, displayW, displayH, editingId, safeSidePct, onGuides }) => {
  const elements = useEditorStore((s) => s.currentPost()?.elements);
  const primaryId = useEditorStore((s) => s.selectedElementId);
  const ids = useEditorStore((s) => selectedIds(s).join(' '));
  const primary = elements?.find((e) => e.id === primaryId);
  const others = React.useMemo(() => (elements ?? []).filter((e) => e.id !== primaryId), [elements, primaryId]);
  if (!elements || !primary) return null;
  const list = ids ? ids.split(' ') : [];
  const editing = editingId === primary.id;
  const ui = canvasW / displayW; // one on-screen px in canvas px
  // a group of two or more movable members gets one transform box; the primary then shows no handles of its own
  const movable = list.length > 1 ? elements.filter((e) => list.includes(e.id) && !e.locked && !e.hidden) : [];
  const grouped = movable.length > 1 && !editing;
  return (
    <>
      <AngleReadout ui={ui} />
      {grouped && <GroupBox members={movable} canvasW={canvasW} canvasH={canvasH} displayW={displayW} />}
      {list.length > 1 && elements.filter((e) => list.includes(e.id) && e.id !== primary.id && !e.hidden).map((e) => (
        <div key={e.id} data-multi-frame={e.id} data-testid="multi-select-outline" className="pointer-events-none border-2 border-dashed border-blue-500/80" style={boxStyle(e)} />
      ))}
      {!primary.hidden && (
        <div data-sel-frame={primary.id} data-testid="selection-frame" className={editing ? undefined : 'sel-frame'} style={{ ...boxStyle(primary), pointerEvents: 'none' }}>
          {!editing && !primary.locked && !grouped && (
            <SelectionHandles element={primary} canvasW={canvasW} canvasH={canvasH} displayW={displayW} displayH={displayH} others={others} safeSidePct={safeSidePct} onGuides={onGuides} />
          )}
          {!editing && (
            <div className="absolute left-0 font-medium uppercase tracking-wide text-blue-500 select-none flex items-center gap-1.5 whitespace-nowrap" style={{ fontSize: 10 * ui, top: -16 * ui }}>
              <span>{tr(primary.role && ROLE_LABEL[primary.role] ? ROLE_LABEL[primary.role] : primary.type)}</span>
              {primary.locked && <span title={tr('Locked')} className="text-amber-600">🔒</span>}
            </div>
          )}
          {editing && (
            <div data-testid="editing-label" className="el-editing-label absolute left-0 select-none" style={{ fontSize: 10 * ui, bottom: -20 * ui }}>
              {tr('Editing text')}
            </div>
          )}
        </div>
      )}
    </>
  );
};
