'use client';

import { FreehandLayer } from './FreehandLayer';
import { CanvasRulers } from './CanvasRulers';
import { paperFill } from '@/lib/editor/canvas/paint';
import { resolveToken, tokenOwner } from '@/lib/editor/colorTokens';

import { create } from 'zustand';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useEditorStore } from '@/lib/editor/store';
import { FORMAT_DIMENSIONS, AnyElement, Post } from '@/lib/editor/types';
import { textureDataUrl, textureBackgroundSize } from '@/lib/styles/textures';
import { CanvasElement } from './CanvasElement';
import { useCanvasKeymap, typingIn } from '@/lib/editor/canvas/keymap';
import { runQA, useQA, SAFE } from '@/lib/editor/quality/qa';
import { relayoutStacks } from '@/lib/editor/canvas/stack';

import { Guides } from '@/lib/editor/canvas/snap';
import { tr, useLang } from '@/lib/i18n';
import { useCanvasZoom, gesture, useGestureEnd, beginGesture, endGesture, hideAngle, showAngle, MIN_ZOOM, MAX_ZOOM } from '@/lib/editor/ui/touchUi';
import { Gap } from '@/lib/editor/canvas/gaps';
import { elementsInMarquee, pointInElement, Marquee } from '@/lib/editor/canvas/marquee';
import { selectedIds } from '@/lib/editor/store';
import { MeasureLayer } from './MeasureLayer';
import { CommentLayer } from './CommentLayer';
import { CarouselStrip, STRIP_HEIGHT } from './CarouselStrip';
import { scaledContent } from '@/lib/editor/canvas/scale';
import { SelectionOverlay } from './SelectionHandles';
import { CheckCanvas } from './CheckCanvas';

/** Snap guides plus the distance labels shown while dragging. */
export type CanvasGuides = Guides & { gaps?: Gap[] };
/** Stacking order, in one place. Inside the canvas the elements use their own zIndex (the layer order; it can be
 *  negative). Everything the editor draws over them — selection frame, handles, group outlines, snap guides,
 *  distance labels, box-select, safe area — lives in ONE overlay above all of them, in that DOM order.
 *  The context menu floats over the whole page. */
export const Z = { overlay: 1_000_000, menu: 10_000 } as const;
const clampZoom = (s: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, s));
// a pointer-down on the paper or the grey workspace around it (not on an element)
// Empty = not on an element, and really inside the workspace: React also bubbles events from portals
// (the text style toolbar, menus) through here, and those are not empty space.
const isEmptyTarget = (t: EventTarget | null) => t instanceof Element && !t.closest('.canvas-el') && !t.closest('[data-carousel-strip]') && !t.closest('[data-comments]') && !t.closest('[data-rulers], [data-freehand]') && !!t.closest('.studio-canvas-workspace');
const NO_ELEMENTS: AnyElement[] = [];
/** From this zoom (800%) one export pixel is big enough on screen to draw a line around it. */
const PIXEL_GRID_FROM = 8;
// Space is free for panning when the pointer is over the canvas area, or when the focus is on no control of its own
// (a focused button keeps Space as its own key)
const spaceFreeForPan = () => {
  if (document.querySelector('.studio-canvas-workspace:hover')) return true;
  const a = document.activeElement;
  return !a || a === document.body || (!!a.closest('.studio-canvas-workspace') && !a.closest('button, a[href], [data-carousel-strip], [data-comments]'));
};

/** The guides shown during a drag live in their own little store: a drag frame re-renders only GuideLayer, not the canvas. */
const useGuides = create<{ g: CanvasGuides | null }>(() => ({ g: null }));
const setGuides = (g: CanvasGuides | null) => useGuides.setState({ g });

function GuideLayer() {
  const guides = useGuides((s) => s.g);
  return (
    <>
      {/* Alignment guides */}
      {guides?.h.map((y, i) => (
        <div key={`h${i}`} className="guide-line h" style={{ top: `${y}%` }} />
      ))}
      {guides?.v.map((x, i) => (
        <div key={`v${i}`} className="guide-line v" style={{ left: `${x}%` }} />
      ))}
      {/* Distance to the nearest neighbour / canvas edge, in canvas px */}
      {guides?.gaps?.map((g, i) => (
        <div key={`g${i}`} data-testid="guide-gap" className={`guide-gap ${g.axis}`}
          style={g.axis === 'x' ? { left: `${g.from}%`, width: `${g.to - g.from}%`, top: `${g.at}%` } : { top: `${g.from}%`, height: `${g.to - g.from}%`, left: `${g.at}%` }}>
          <span>{g.px}</span>
        </div>
      ))}
    </>
  );
}

export const Canvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const qaInFlight = useRef<Promise<unknown> | null>(null);
  const setIssues = useQA((s) => s.set);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });
  // the element being edited in place, and the point the edit began at (double-click / double-tap; null from Enter)
  const [editing, setEditing] = useState<{ id: string; at: { x: number; y: number } | null } | null>(null);
  const editingId = editing?.id ?? null;
  const setEditingId = useCallback((id: string | null, at: { x: number; y: number } | null = null) => setEditing(id ? { id, at } : null), []);
  const gestureEnd = useGestureEnd((s) => s.n);
  const [marquee, setMarquee] = useState<Marquee | null>(null);

  const post = useEditorStore((s) => s.currentPost());
  const tokens = useEditorStore((s) => post && tokenOwner(post, s.posts).colorTokens);
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const selectElement = useEditorStore((s) => s.selectElement);
  const zoomMode = useEditorStore((s) => s.zoomMode);
  const setZoomMode = useEditorStore((s) => s.setZoomMode);
  const manualScale = useCanvasZoom((s) => s.scale);
  const setManualScale = useCanvasZoom((s) => s.setScale);
  const [drawingPost, setDrawingPost] = useState<string | null>(null);
  const drawing = !!post && drawingPost === post.id;
  const [rulers, setRulers] = useState(false);
  const showSafeArea = useEditorStore((s) => s.showSafeArea);
  const lang = useLang((s) => s.lang);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const { width, height } = e.contentRect;
        setContainerSize({ w: width, h: height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!post]); // the empty-state and the working canvas are different elements: watch the one that is mounted

  const dims = post ? FORMAT_DIMENSIONS[post.format] : FORMAT_DIMENSIONS.square;
  const nativeW = dims.w, nativeH = dims.h;

  // a zoom button (Fit / 50% / 100%), another post or another format drops the pinch / Ctrl+wheel zoom
  useEffect(() => { setManualScale(null); }, [zoomMode, post?.id, post?.format, setManualScale]);

  // compute scale
  const scale = useMemo(() => {
    if (manualScale != null) return manualScale;
    if (!containerSize.w || !containerSize.h) return 0.1;
    if (zoomMode === '100') return 1;
    if (zoomMode === '50') return 0.5;
    // fit (a phone-width canvas area keeps a thin margin, so the post fills the screen)
    const pad = containerSize.w < 500 ? 16 : 48;
    const sx = (containerSize.w - pad) / nativeW;
    const sy = (containerSize.h - pad) / nativeH;
    return Math.max(0.05, Math.min(sx, sy, 1.2));
  }, [containerSize, nativeW, nativeH, zoomMode, manualScale]);

  // The texture image only depends on these values — build it once, not on every mouse move / keystroke
  // (Fine Dark Grain alone is ~12,000 SVG circles, encoded to a ~1 MB string).
  const tcx = post?.textureConfig;
  const svgDataUrl = useMemo(() => {
    if (!post || !tcx) return '';
    return textureDataUrl(post.textureId, nativeW, nativeH, tcx);
     
  }, [post?.textureId, tcx?.tint, tcx?.intensity, tcx?.scale, tcx?.blend, nativeW, nativeH]);
  const displayW = nativeW * scale;
  const displayH = nativeH * scale;
  const scaleRef = useRef(scale);
  useLayoutEffect(() => { scaleRef.current = scale; }, [scale]);

  // Zoom around a point: the canvas point under the fingers / cursor stays under them.
  // ax/ay = that point in native canvas px, x/y = where it must be on screen.
  const anchor = useRef<{ ax: number; ay: number; x: number; y: number } | null>(null);
  const keepAnchor = useCallback(() => {
    const a = anchor.current, c = containerRef.current, cv = canvasRef.current;
    if (!a || !c || !cv) return;
    const r = cv.getBoundingClientRect(), s = r.width / nativeW;
    c.scrollLeft += r.left + a.ax * s - a.x;
    c.scrollTop += r.top + a.ay * s - a.y;
  }, [nativeW]);
  useLayoutEffect(() => { keepAnchor(); anchor.current = null; }, [scale, keepAnchor]);
  const zoomTo = useCallback((next: number, a: { ax: number; ay: number; x: number; y: number }) => {
    next = clampZoom(next);
    anchor.current = a;
    keepAnchor(); // the pan part (same zoom): move now
    if (Math.abs(next - scaleRef.current) > 1e-4) setManualScale(next); // the zoom part: after the re-render (layout effect above)
    else anchor.current = null;
  }, [keepAnchor, setManualScale]);
  const canvasPoint = useCallback((x: number, y: number) => {
    const r = canvasRef.current!.getBoundingClientRect(), s = r.width / nativeW;
    return { ax: (x - r.left) / s, ay: (y - r.top) / s, x, y };
  }, [nativeW]);
  const fit = useCallback(() => { anchor.current = null; setManualScale(null); setZoomMode('fit'); }, [setManualScale, setZoomMode]);

  // Ctrl/⌘ + wheel (and a trackpad pinch, which the browser sends as Ctrl+wheel) zooms at the cursor
  const hasPost = !!post;
  useEffect(() => {
    const c = containerRef.current;
    if (!c || !hasPost) return;
    const onWheel = (e: WheelEvent) => {
      if (e.shiftKey && !(e.ctrlKey || e.metaKey)) { // Shift + wheel scrolls sideways (some browsers already turn it into deltaX: those scroll by themselves)
        if (e.deltaX !== 0 || e.deltaY === 0) return;
        e.preventDefault();
        c.scrollLeft += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || !canvasRef.current) return;
      e.preventDefault();
      const d = Math.max(-50, Math.min(50, e.deltaY));
      zoomTo(scaleRef.current * Math.exp(-d * 0.006), canvasPoint(e.clientX, e.clientY));
    };
    c.addEventListener('wheel', onWheel, { passive: false });
    return () => c.removeEventListener('wheel', onWheel);
  }, [hasPost, zoomTo, canvasPoint]);

  // Touch: two fingers pinch-zoom and pan; one finger on an empty spot pans; double-tap an empty spot = fit.
  // Capture phase, so the second finger never reaches an element (no accidental select / drag).
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<null | { d0: number; s0: number; ax: number; ay: number }>(null);
  // two fingers that both land on the selected element scale and turn it (around the fingers' midpoint), one undo step
  const elPinch = useRef<null | { start: AnyElement; pre: Post; d0: number; a0: number; m0: { x: number; y: number }; raf: number }>(null);
  // the element that was selected when the first finger came down: the first finger's own tap selects what it lands on,
  // and two fingers landing together on an element that was not selected yet should zoom the view, not scale it
  const selAtFirstTouch = useRef<string | null>(null);
  const pan = useRef<null | { x: number; y: number; sl: number; st: number; moved: boolean }>(null);
  const lastEmptyTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const two = () => { const [a, b] = [...touches.current.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  // one frame of a two-finger transform: scale by the finger spread, turn by their angle, follow their midpoint
  const applyElPinch = useCallback((ep: NonNullable<typeof elPinch.current>) => {
    const [p, q] = [...touches.current.values()];
    if (!p || !q || !canvasRef.current) return;
    const s = ep.start, r = canvasRef.current.getBoundingClientRect();
    const k = Math.max(16 / Math.min((s.width / 100) * nativeW, (Math.max(s.height, 1) / 100) * nativeH), Math.hypot(q.x - p.x, q.y - p.y) / ep.d0);
    let deg = s.rotation + ((Math.atan2(q.y - p.y, q.x - p.x) - ep.a0) * 180) / Math.PI;
    deg = ((deg % 360) + 540) % 360 - 180;
    for (const t of [-180, -90, 0, 90, 180]) if (Math.abs(deg - t) < 3) deg = t; // settle on the square angles
    deg = Math.round(deg * 10) / 10;
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const x = r2(s.x + (((p.x + q.x) / 2 - ep.m0.x) / r.width) * 100), y = r2(s.y + (((p.y + q.y) / 2 - ep.m0.y) / r.height) * 100);
    useEditorStore.getState().updateElement(s.id, { x, y, width: r2(s.width * k), height: r2(s.height * k), rotation: deg, ...scaledContent(s, k) }, { skipHistory: true });
    showAngle(deg, x, y);
  }, [nativeW, nativeH]);
  const onTouchDown = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' || !canvasRef.current || (e.target instanceof Element && e.target.closest('[data-rulers], [data-freehand]'))) return;
    // the first finger down: no other finger is on the screen, so drop any that lifted outside the workspace
    // (their pointerup never reached it) — or the next single touch would count as a pinch
    if (e.isPrimary) { touches.current.clear(); pinch.current = null; pan.current = null; gesture.pinching = false; }
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const c = containerRef.current!;
    if (touches.current.size === 1) selAtFirstTouch.current = useEditorStore.getState().selectedElementId; // capture phase: before the element selects itself
    if (touches.current.size === 2) {
      gesture.pinching = true; pan.current = null;
      const m = two(), a = canvasPoint(m.x, m.y);
      const S = useEditorStore.getState(), sel = S.selectedElement(), r = canvasRef.current.getBoundingClientRect();
      const onSel = (q: { x: number; y: number }) => !!sel && pointInElement(sel, ((q.x - r.left) / r.width) * 100, ((q.y - r.top) / r.height) * 100, nativeW, nativeH);
      if (sel && sel.id === selAtFirstTouch.current && !sel.locked && selectedIds(S).length === 1 && [...touches.current.values()].every(onSel)) {
        const [p, q] = [...touches.current.values()];
        elPinch.current = { start: sel, pre: S.currentPost()!, d0: m.d, a0: Math.atan2(q.y - p.y, q.x - p.x), m0: { x: m.x, y: m.y }, raf: 0 };
        beginGesture();
      } else pinch.current = { d0: m.d, s0: scaleRef.current, ax: a.ax, ay: a.ay };
      c.setPointerCapture(e.pointerId);
      e.preventDefault(); e.stopPropagation();
    } else if (touches.current.size === 1 && isEmptyTarget(e.target)) {
      pan.current = { x: e.clientX, y: e.clientY, sl: c.scrollLeft, st: c.scrollTop, moved: false };
    }
  }, [canvasPoint, nativeW, nativeH]);
  const onTouchMove = useCallback((e: React.PointerEvent) => {
    if (!touches.current.has(e.pointerId)) return;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const c = containerRef.current!;
    const ep = elPinch.current;
    if (ep && touches.current.size >= 2) {
      e.stopPropagation();
      if (!ep.raf) ep.raf = requestAnimationFrame(() => { ep.raf = 0; if (elPinch.current === ep) applyElPinch(ep); });
    } else if (pinch.current && touches.current.size >= 2) {
      e.stopPropagation();
      const m = two(), p = pinch.current;
      zoomTo(p.s0 * (m.d / p.d0), { ax: p.ax, ay: p.ay, x: m.x, y: m.y });
    } else if (pan.current) {
      const dx = e.clientX - pan.current.x, dy = e.clientY - pan.current.y;
      if (!pan.current.moved && Math.hypot(dx, dy) < 6) return;
      pan.current.moved = true;
      c.scrollLeft = pan.current.sl - dx; c.scrollTop = pan.current.st - dy;
    }
  }, [zoomTo, applyElPinch]);
  const onTouchUp = useCallback((e: React.PointerEvent) => {
    if (!touches.current.has(e.pointerId)) return;
    if (touches.current.size === 2 && elPinch.current) { // the first finger off ends the element pinch
      const ep = elPinch.current;
      elPinch.current = null;
      cancelAnimationFrame(ep.raf);
      const S = useEditorStore.getState(), s = ep.start;
      if (e.type === 'pointerup') applyElPinch(ep);
      else S.updateElement(s.id, { x: s.x, y: s.y, width: s.width, height: s.height, rotation: s.rotation, ...scaledContent(s, 1) }, { skipHistory: true }); // cancelled: put it back
      hideAngle(); endGesture();
      if (S.currentPost()?.elements.find((x) => x.id === s.id) !== s) S.commitDrag(ep.pre);
    }
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) pinch.current = null;
    if (touches.current.size > 0) return;
    const wasPinch = gesture.pinching, p = pan.current;
    gesture.pinching = false; pan.current = null;
    if (wasPinch || !p || p.moved || e.type !== 'pointerup') return;
    const t = performance.now(), last = lastEmptyTap.current;
    if (last && t - last.t < 350 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30) { lastEmptyTap.current = null; fit(); }
    else lastEmptyTap.current = { t, x: e.clientX, y: e.clientY };
  }, [fit, applyElPinch]);
  // only the scrolling container's own capture ending is a lost finger: an element giving its capture back
  // (its drag stopping when the second finger lands) bubbles up here too and must not end the pinch
  const onLostTouch = useCallback((e: React.PointerEvent) => { if (e.target === containerRef.current) onTouchUp(e); }, [onTouchUp]);
  const onEmptyDoubleClick = useCallback((e: React.MouseEvent) => { if (isEmptyTarget(e.target)) fit(); }, [fit]);

  // Pan with the mouse: hold Space and drag, or drag with the middle button. Capture phase, so the press never
  // reaches an element, a handle or the box-select. Never while typing: Space stays a space there.
  const [panMode, setPanMode] = useState<null | 'ready' | 'dragging'>(null);
  const spaceHeld = useRef(false);
  const stopPan = useRef<(() => void) | null>(null);
  useEffect(() => {
    const release = () => { spaceHeld.current = false; setPanMode((m) => (m === 'ready' ? null : m)); };
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (spaceHeld.current) { e.preventDefault(); return; } // the key repeating while held: still no page scroll
      if (e.defaultPrevented || typingIn(e.target) || !spaceFreeForPan()) return;
      e.preventDefault(); // Space must not scroll the page or press the focused button
      spaceHeld.current = true;
      setPanMode((m) => m ?? 'ready');
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space' && spaceHeld.current) { e.preventDefault(); release(); } };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release); // the window lost the focus with Space down: its keyup never comes
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', release); };
  }, []);
  const onPanDown = useCallback((e: React.PointerEvent) => {
    const c = containerRef.current;
    if (e.pointerType !== 'mouse' || !c || !(e.button === 1 || (e.button === 0 && spaceHeld.current))) return;
    e.preventDefault(); e.stopPropagation();
    const x = e.clientX, y = e.clientY, sl = c.scrollLeft, st = c.scrollTop, id = e.pointerId;
    const move = (ev: PointerEvent) => {
      if (!(ev.buttons & 5)) { stop(); return; } // released outside the window: no pointerup came
      c.scrollLeft = sl - (ev.clientX - x); c.scrollTop = st - (ev.clientY - y);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop);
      c.removeEventListener('lostpointercapture', stop);
      if (c.hasPointerCapture(id)) c.releasePointerCapture(id);
      stopPan.current = null;
      setPanMode(spaceHeld.current ? 'ready' : null);
    };
    stopPan.current?.();
    stopPan.current = stop;
    c.setPointerCapture(id);
    c.addEventListener('lostpointercapture', stop);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    setPanMode('dragging');
  }, []);
  useEffect(() => () => stopPan.current?.(), []); // unmounted mid-pan: drop the window listeners
  const onDownCapture = useCallback((e: React.PointerEvent) => { onPanDown(e); onTouchDown(e); }, [onPanDown, onTouchDown]);
  // the mouse's own defaults for a pan press: no middle-button autoscroll, no text selection, no focus change, no middle-click paste
  const onPanMouseDown = useCallback((e: React.MouseEvent) => { if (e.button === 1 || (e.button === 0 && spaceHeld.current)) e.preventDefault(); }, []);
  const onPanAuxClick = useCallback((e: React.MouseEvent) => { if (e.button === 1) e.preventDefault(); }, []);

  // Keyboard zoom: + / − step around the middle of the visible area, Shift+0 = 100%, Shift+1 = fit
  const viewCentre = useCallback(() => {
    const r = containerRef.current!.getBoundingClientRect();
    return canvasPoint(r.left + r.width / 2, r.top + r.height / 2);
  }, [canvasPoint]);
  const zoomBy = useCallback((factor: number) => {
    if (containerRef.current && canvasRef.current) zoomTo(scaleRef.current * factor, viewCentre());
  }, [zoomTo, viewCentre]);
  const zoomActual = useCallback(() => {
    // keep the middle of the view where it is (only when the zoom really changes: an unused anchor would move a later zoom)
    anchor.current = containerRef.current && canvasRef.current && Math.abs(scaleRef.current - 1) > 1e-4 ? viewCentre() : null;
    setManualScale(null); setZoomMode('100');
  }, [viewCentre, setManualScale, setZoomMode]);

  // every canvas key (undo/redo, Escape, ?, PageUp/Down, the zoom keys, and the selected element's keys): one window listener
  useCanvasKeymap({ setEditingId, toggleShortcuts: () => { const S = useEditorStore.getState(); S.setShowShortcuts(!S.showShortcuts); }, zoomBy, zoomActual, zoomFit: fit });

  // Auto-stack: after the elements laid themselves out (their layout effects ran first), measure the drawn text and move
  // the stacks' members before the frame is painted, so a longer text never shows on top of the line under it.
  const [fontsTick, setFontsTick] = useState(0);
  useEffect(() => {
    const on = () => setFontsTick((t) => t + 1);
    document.fonts?.addEventListener?.('loadingdone', on);
    return () => document.fonts?.removeEventListener?.('loadingdone', on);
  }, []);
  const stackRuns = useRef({ key: '', n: 0 });
  useLayoutEffect(() => {
    const el = canvasRef.current;
    if (!post?.stacks?.length || !el || gesture.active) return;
    const run = relayoutStacks(post, el);
    if (!run) { stackRuns.current.n = 0; return; }
    // a layout that keeps changing (a text whose height flips between two values) is left after a few rounds
    const key = Object.keys(run.moves).sort().join(',');
    stackRuns.current = { key, n: stackRuns.current.key === key ? stackRuns.current.n + 1 : 1 };
    if (stackRuns.current.n > 4) { console.warn('Auto-stack: layout did not settle, left as it is', run.moves); return; }
    useEditorStore.getState().applyStackLayout(post.id, run.moves, run.measured);
  }, [post, fontsTick, gestureEnd]);

  // QA: re-check the real rendered canvas shortly after every change (and after fonts load)
  useEffect(() => {
    if (!post || gesture.active) return; // mid-drag: check once, when the gesture ends
    let cancelled = false;
    useQA.getState().setChecking(true); // the post changed: the shown issues are from before until this check finishes
    const run = async () => {
      if (qaInFlight.current) await qaInFlight.current;
      const el = canvasRef.current;
      if (!el || cancelled) return;
      qaInFlight.current = runQA(post, el).then((issues) => { if (!cancelled) setIssues(issues); }).catch((error) => { if (!cancelled) setIssues([{ elementId: null, severity: 'error', message: String(error) }]); });
    };
    let t = setTimeout(run, 350);
    const onFonts = () => { clearTimeout(t); t = setTimeout(run, 100); };
    document.fonts?.addEventListener?.('loadingdone', onFonts);
    return () => { cancelled = true; clearTimeout(t); document.fonts?.removeEventListener?.('loadingdone', onFonts); };

  }, [post, tokens, scale, setIssues, lang, gestureEnd]);

  // Ctrl/⌘ + click: select the next element underneath (walks through every layer at that spot, backdrops too)
  const onDeepSelect = useCallback((e: React.PointerEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.button !== 0 || !post || !canvasRef.current) return;
    const r = canvasRef.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * 100, py = ((e.clientY - r.top) / r.height) * 100;
    const stack = post.elements
      .filter((el) => !el.hidden && pointInElement(el, px, py, nativeW, nativeH)) // rotated boxes: their real shape
      .sort((a, b) => b.zIndex - a.zIndex);
    if (!stack.length) return;
    e.preventDefault(); e.stopPropagation();
    const i = stack.findIndex((el) => el.id === selectedElementId);
    selectElement(stack[(i + 1) % stack.length].id);
  }, [post, selectedElementId, selectElement, nativeW, nativeH]);

  // click on empty canvas -> deselect (Shift keeps the selection: it starts an adding box-select)
  const onCanvasPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.target === e.currentTarget) {
      if (!e.shiftKey) selectElement(null);
      setEditingId(null);
    }
  }, [selectElement]);

  // Box-select (mouse): drag from an empty spot on the paper or the workspace around it to select every
  // element the box touches; Shift adds to the current selection. A plain click there (no drag) clears the
  // selection, like a click on the empty paper. On touch a drag there pans instead.
  const stopMarquee = useRef<(() => void) | null>(null);
  const onMarqueeDown = useCallback((e: React.PointerEvent) => {
    const c = containerRef.current, cv = canvasRef.current;
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.ctrlKey || e.metaKey || !c || !cv || !isEmptyTarget(e.target)) return;
    const cr = c.getBoundingClientRect();
    if (e.clientX - cr.left >= c.clientWidth || e.clientY - cr.top >= c.clientHeight) return; // on a scrollbar
    const base = e.shiftKey ? selectedIds(useEditorStore.getState()) : [];
    const pct = (x: number, y: number) => { const r = cv.getBoundingClientRect(); return { x: ((x - r.left) / r.width) * 100, y: ((y - r.top) / r.height) * 100 }; };
    const start = pct(e.clientX, e.clientY), sx = e.clientX, sy = e.clientY;
    let box: Marquee | null = null, lastHit: string | null = null;
    const move = (ev: PointerEvent) => {
      if (!(ev.buttons & 1)) { end(ev); return; } // released outside the window: no pointerup came
      if (!box && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      const p = pct(ev.clientX, ev.clientY);
      box = { x0: start.x, y0: start.y, x1: p.x, y1: p.y };
      setMarquee(box);
      const post = useEditorStore.getState().currentPost();
      if (!post) return;
      const hit = elementsInMarquee(post.elements, box, cv.offsetWidth, cv.offsetHeight), key = hit.join(' ');
      if (key === lastHit) return; // same elements as the last move: the selection is already right
      lastHit = key;
      const ids = [...base.filter((id) => !hit.includes(id)), ...hit];
      useEditorStore.getState().setSelection(ids, hit[hit.length - 1] ?? base[base.length - 1]);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      c.removeEventListener('lostpointercapture', end);
      if (c.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId);
      stopMarquee.current = null;
    };
    const end = (ev: PointerEvent) => {
      stop();
      setMarquee(null);
      if (!box && ev.type === 'pointerup' && !e.shiftKey) { useEditorStore.getState().selectElement(null); setEditingId(null); }
    };
    stopMarquee.current?.();
    stopMarquee.current = stop;
    // capture: a release outside the browser window still ends the box; a lost capture ends it too
    c.setPointerCapture(e.pointerId);
    c.addEventListener('lostpointercapture', end);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }, []);
  useEffect(() => () => stopMarquee.current?.(), []); // unmounted mid-drag: drop the window listeners

  // Stable props for the memoised elements: a drag re-renders only the element that moves.
  const elements = post?.elements ?? NO_ELEMENTS;
  const sorted = useMemo(() => [...elements].sort((a, b) => a.zIndex - b.zIndex), [elements]);
  // the resize handles snap to the other elements: only the selected element needs that list

  if (!post) {
    return <div ref={containerRef} className="studio-canvas-workspace min-w-0 flex-1 flex items-center justify-center text-sm text-[var(--studio-muted)]">No post selected.</div>;
  }

  const tc = post.textureConfig;
  const safeSidePct = (SAFE[post.format].side / nativeW) * 100;

  return (
    <div dir="ltr" data-testid="canvas-workspace" data-scale={Math.round(scale * 1000) / 1000}
      className="studio-canvas-workspace min-w-0 flex-1 relative overflow-hidden bg-[var(--studio-canvas-bg)] flex"
      data-pan={panMode ?? undefined} onMouseDownCapture={onPanMouseDown} onAuxClickCapture={onPanAuxClick}
      onPointerDownCapture={onDownCapture} onPointerMoveCapture={onTouchMove} onPointerUpCapture={onTouchUp} onPointerCancelCapture={onTouchUp} onLostPointerCapture={onLostTouch}
      onPointerDown={onMarqueeDown}
      onDoubleClick={onEmptyDoubleClick}>
    {/* the scrolling area sits inside a fixed frame, so the carousel strip stays pinned to the bottom at any zoom or scroll */}
    <div ref={containerRef} className="studio-canvas-scroll min-w-0 flex-1 overflow-auto studio-scroll flex p-6"
      style={post.carousel ? { paddingBottom: STRIP_HEIGHT + 24 } : undefined}>
      {/* m-auto centres the canvas but, unlike justify-center, keeps all of it reachable by scrolling when zoomed in */}
      <div style={{ width: displayW, height: displayH }} className="relative shrink-0 m-auto">
        <div
          ref={canvasRef}
          data-format={post.format}
          data-post-id={post.id}
          className="studio-canvas absolute top-0 left-0 shadow-[0_8px_40px_rgba(0,0,0,0.18)] ring-1 ring-black/5"
          style={{
            width: nativeW, height: nativeH,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            isolation: 'isolate', // own stacking context: elements sent to the back (negative layer) stay above the paper, also in the export (which drops the scale transform)
            background: paperFill(post),
            ['--ui' as string]: 1 / scale, // outlines and labels keep their on-screen size at any zoom
          }}
          onPointerDownCapture={onDeepSelect}
          onPointerDown={onCanvasPointerDown}
        >
          {/* Texture overlay layer */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `url("${svgDataUrl}")`,
              backgroundSize: textureBackgroundSize(post.textureId),
              mixBlendMode: tc.blend as React.CSSProperties['mixBlendMode'],
              opacity: Math.min(1, tc.intensity * 2.2),
            }}
          />

          {/* Elements */}
          {sorted.map((el) => (
            <CanvasElement
              key={el.id}
              element={resolveToken(el, tokens ?? undefined)}
              canvasW={nativeW}
              canvasH={nativeH}
              displayW={displayW}
              displayH={displayH}
              selected={selectedElementId === el.id}
              onSelect={selectElement}
              onGuides={setGuides}
              editing={editingId === el.id}
              editPoint={editingId === el.id ? editing!.at : null}
              setEditingId={setEditingId}
              palette={post.palette}
              safeSidePct={safeSidePct}
            />
          ))}

          {/* Editor-only overlay above every element (see Z): never exported, only the handles take the pointer */}
          <div data-editor-only data-testid="canvas-overlay" className="canvas-overlay absolute inset-0 pointer-events-none" style={{ zIndex: Z.overlay }}>
            {/* Pixel grid: a line between every export pixel, once they are big enough to see */}
            {scale >= PIXEL_GRID_FROM && <div data-testid="pixel-grid" className="pixel-grid" />}
            {/* Profile picture: Instagram shows it as a circle (guide only) */}
            {post.format === 'avatar' && (
              <div data-testid="avatar-circle-guide" className="absolute inset-0 rounded-full border-2 border-dashed border-sky-500/80" />
            )}
            {showSafeArea && (
              <>
                <div className="absolute border border-dashed border-rose-500/70" style={{ top: SAFE[post.format].top, bottom: SAFE[post.format].bottom, left: SAFE[post.format].side, right: SAFE[post.format].side }} />
                <div className="absolute top-2 left-2 text-[18px] text-rose-500/80 font-medium tracking-wide">SAFE AREA</div>
              </>
            )}
            <SelectionOverlay canvasW={nativeW} canvasH={nativeH} displayW={displayW} displayH={displayH} editingId={editingId}
              safeSidePct={safeSidePct} onGuides={setGuides} />
            <GuideLayer />
            <MeasureLayer canvasW={nativeW} canvasH={nativeH} />
            {/* Box-select rectangle */}
            {marquee && (
              <div data-testid="marquee" className="absolute border border-sky-500 bg-sky-500/10"
                style={{ left: `${Math.min(marquee.x0, marquee.x1)}%`, top: `${Math.min(marquee.y0, marquee.y1)}%`, width: `${Math.abs(marquee.x1 - marquee.x0)}%`, height: `${Math.abs(marquee.y1 - marquee.y0)}%`, borderWidth: 'calc(1px * var(--ui))' }} />
            )}
            <CommentLayer canvasW={nativeW} canvasH={nativeH} />
          </div>
        </div>

        {drawing ? <FreehandLayer key={post.id} post={post} width={nativeW} height={nativeH} finish={() => setDrawingPost(null)} /> :
          <CanvasRulers key={post.id} post={post} canvas={canvasRef} width={nativeW} height={nativeH} shown={rulers} />}
        <div data-rulers className="text-[11px] text-[var(--studio-muted)]" style={{ position: 'absolute', top: '100%', left: 0, right: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div data-testid="zoom-badge" className="tracking-wide">
            {Math.round(scale * 100)}% · {nativeW}×{nativeH}
          </div>
          <button type="button" data-testid="toggle-freehand" aria-pressed={drawing}
            className="min-h-6 shrink-0 underline" disabled={post.elements.length >= 500}
            onClick={() => setDrawingPost(drawing ? null : post.id)}>{tr(drawing ? 'Cancel drawing' : 'Draw')}</button>
          <button type="button" data-testid="toggle-rulers" aria-pressed={rulers}
            className="min-h-6 shrink-0 underline" onClick={() => setRulers(!rulers)}>{tr('Rulers')}</button>
        </div>
      </div>
    </div>
      {/* The slides of a carousel, under the canvas (the padding above keeps them clear of it) */}
      {post.carousel && <CarouselStrip />}
      <CheckCanvas />
    </div>
  );
};
