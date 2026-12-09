'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { AnyElement, Post } from '@/lib/editor/types';
import { ElementContent } from './ElementContent';
import { useEditorStore, selectedIds } from '@/lib/editor/store';
import { useQA, elementName } from '@/lib/editor/quality/qa';
import { snapTargets, snapBox } from '@/lib/editor/canvas/snap';
import { gesture, beginGesture, endGesture, openKeyboardNow } from '@/lib/editor/ui/touchUi';
import { nearestGaps } from '@/lib/editor/canvas/gaps';
import type { CanvasGuides } from './Canvas';
import { isTextType } from '@/lib/editor/canvas/keymap';
import { stackMates, isBackdrop } from '@/lib/editor/canvas/stack';

import { elementTransform } from '@/lib/editor/canvas/flip';
const DRAG_START_PX = 4;     // a tap (mouse) never moves the element
const DRAG_START_TOUCH = 6;  // fingers wobble a little more
const LONG_PRESS_MS = 500;   // touch and hold = the context menu
const DOUBLE_TAP_MS = 350;

interface Props {
  element: AnyElement;
  canvasW: number; // native px (e.g. 1080)
  canvasH: number;
  displayW: number; // displayed px in viewport
  displayH: number;
  selected: boolean;
  onSelect: (id: string) => void;
  onGuides: (g: CanvasGuides | null) => void;
  editing: boolean;
  editPoint: { x: number; y: number } | null; // where the edit began (the word under it gets selected); null = from the keyboard
  setEditingId: (id: string | null, at?: { x: number; y: number } | null) => void;
  palette: ReturnType<typeof useEditorStore.getState>['posts'][number]['palette'];
  safeSidePct: number;         // Instagram side margin, as % of canvas width
}

/** One drag of an element (or of the group it belongs to). While it lasts nothing is written to the store:
 *  the moving nodes (elements + their overlay frames) are shifted with the CSS translate property once per
 *  animation frame, and the move is written once, as one undo step, when the pointer is let go. */
type Drag = {
  startX: number; startY: number; moved: boolean; touch: boolean; pointerId: number;
  pre: Post; ids: string[]; nodes: HTMLElement[];
  start: AnyElement;                                          // the dragged element as it was at pointer-down
  targets: { x: number[]; y: number[] }; neighbours: AnyElement[];
  lim: { dx0: number; dx1: number; dy0: number; dy1: number }; // how far the whole group may go (centres stay on the canvas)
  dx: number; dy: number;                                     // the current move, % of the canvas
  last: { x: number; y: number; alt: boolean; shift: boolean } | null; raf: number; offKey?: () => void;
};

/** The DOM nodes that show these elements: the element itself and its frame / outline in the overlay (and the group box). */
const nodesOf = (ids: string[]): HTMLElement[] => [
  ...ids.flatMap((id) => [...document.querySelectorAll<HTMLElement>(`.studio-canvas [data-el-id="${CSS.escape(id)}"], [data-sel-frame="${CSS.escape(id)}"], [data-multi-frame="${CSS.escape(id)}"]`)]),
  ...(ids.length > 1 ? document.querySelectorAll<HTMLElement>('[data-group-box]') : []), // the group's transform box moves with it
];

/** Shift the nodes by a CSS translate (native px), or put them back with ''. */
const shiftNodes = (nodes: HTMLElement[], translate: string) => { for (const n of nodes) n.style.translate = translate; };

const CanvasElementImpl: React.FC<Props> = ({
  element, canvasW, canvasH, displayW, displayH,
  selected, onSelect, onGuides, editing, editPoint, setEditingId, palette, safeSidePct,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const dragState = useRef<Drag | null>(null);
  const longPress = useRef<{ timer: number; x: number; y: number } | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const cancelLongPress = () => { if (longPress.current) { clearTimeout(longPress.current.timer); longPress.current = null; } };
  const setEditing = useCallback((b: boolean, at: { x: number; y: number } | null = null) => setEditingId(b ? element.id : null, at), [setEditingId, element.id]);
  const moveElement = useEditorStore((s) => s.moveElement);
  const selectElement = useEditorStore((s) => s.selectElement);
  const updateElement = useEditorStore((s) => s.updateElement);
  const commitDrag = useEditorStore((s) => s.commitDrag);
  const setContextMenu = useEditorStore((s) => s.setContextMenu);
  const qaLevel = useQA((s) => {
    const mine = s.issues.filter((i) => i.elementId === element.id);
    return mine.some((i) => i.severity === 'error') ? 'error' : mine.length ? 'warning' : null;
  });
  // an element that goes away mid-press (another post opened) must not open a menu or keep a drag
  useEffect(() => () => { cancelLongPress(); const d = dragState.current; if (d) { cancelAnimationFrame(d.raf); dragState.current = null; } }, []);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (editing) return; // let text editing handle its own pointer events
    if (e.button !== 0) return;
    if (e.pointerType !== 'mouse') { // touch and hold: the context menu (also on locked elements, to unlock them)
      cancelLongPress();
      const x = e.clientX, y = e.clientY;
      longPress.current = { x, y, timer: window.setTimeout(() => {
        longPress.current = null; lastTap.current = null;
        if (dragState.current?.moved || gesture.pinching) return;
        dragState.current = null;
        selectElement(element.id);
        setContextMenu({ elementId: element.id, x, y });
      }, LONG_PRESS_MS) };
    }
    if (element.locked) return;
    const post = useEditorStore.getState().currentPost();
    if (!post) return;
    e.stopPropagation();
    onSelect(element.id);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    // everything the drag needs is read once here, never per move: the group, snap targets, neighbours, limits
    const S = useEditorStore.getState(), pre = S.currentPost()!, group = selectedIds(S);
    const own = group.includes(element.id) ? group.filter((id) => id === element.id || !pre.elements.find((x) => x.id === id)?.locked) : [element.id];
    const ids = [...new Set(own.flatMap((id) => stackMates(pre, id)))]; // a stack is dragged as one column
    const members = pre.elements.filter((x) => ids.includes(x.id)), rest = pre.elements.filter((x) => !ids.includes(x.id));
    const t = snapTargets(rest, safeSidePct, pre.guides), mx = (50 / canvasW) * 100, my = (50 / canvasH) * 100;
    dragState.current = {
      startX: e.clientX, startY: e.clientY, moved: false, touch: e.pointerType !== 'mouse', pointerId: e.pointerId,
      pre, ids, nodes: [], start: element,
      targets: { x: [...t.x, mx, 100 - mx], y: [...t.y, my, 100 - my] },
      neighbours: rest.filter((o) => !o.hidden && !isBackdrop(o)), // full-page backdrops would always be "nearest"
      lim: { dx0: -Math.min(...members.map((m) => m.x)), dx1: 100 - Math.max(...members.map((m) => m.x)), dy0: -Math.min(...members.map((m) => m.y)), dy1: 100 - Math.max(...members.map((m) => m.y)) },
      dx: 0, dy: 0, last: null, raf: 0,
    };
  }, [editing, element, onSelect, selectElement, setContextMenu, safeSidePct, canvasW, canvasH]);

  // one frame of the drag: snap the dragged element, clamp the group once (it keeps its shape at the edge), shift the nodes
  const applyDrag = useCallback((ds: Drag) => {
    const p = ds.last;
    if (!p) return;
    const s = ds.start;
    let mx = p.x - ds.startX, my = p.y - ds.startY;
    if (p.shift) { if (Math.abs(mx) >= Math.abs(my)) my = 0; else mx = 0; } // Shift = move along one axis only
    let newX = s.x + (mx / displayW) * 100;
    let newY = s.y + (my / displayH) * 100;
    // x/y are the element CENTER (percent of canvas); snap its centre or edges to targets (Alt = no snapping)
    const guides: CanvasGuides = { h: [], v: [] };
    if (!p.alt) {
      const sx = snapBox(newX, s.width, ds.targets.x), sy = snapBox(newY, s.height, ds.targets.y);
      newX = sx.center; newY = sy.center;
      if (p.shift && my === 0) newY = s.y; // the locked axis never snaps away
      if (p.shift && mx === 0) newX = s.x;
      if (sx.guide != null && newX === sx.center) guides.v.push(sx.guide);
      if (sy.guide != null && newY === sy.center) guides.h.push(sy.guide);
    }
    ds.dx = Math.max(ds.lim.dx0, Math.min(ds.lim.dx1, newX - s.x));
    ds.dy = Math.max(ds.lim.dy0, Math.min(ds.lim.dy1, newY - s.y));
    const tr = `${(ds.dx / 100) * canvasW}px ${(ds.dy / 100) * canvasH}px`;
    shiftNodes(ds.nodes, tr);
    guides.gaps = nearestGaps({ x: s.x + ds.dx, y: s.y + ds.dy, width: s.width, height: s.height }, ds.neighbours, canvasW, canvasH);
    onGuides(guides);
  }, [displayW, displayH, canvasW, canvasH, onGuides]);

  /** The drag ends: write the move once (one undo step), or put everything back when it was cancelled. */
  const finishDrag = useCallback((keep: boolean) => {
    const ds = dragState.current;
    dragState.current = null;
    if (!ds) return;
    cancelAnimationFrame(ds.raf);
    ds.offKey?.();
    if (ds.moved) {
      if (keep) applyDrag(ds); // the last pointer position may still be waiting for its frame
      const write = keep && (ds.dx || ds.dy);
      // the store write and the reset of the shift land in the same paint: no jump back and forth
      if (write) flushSync(() => moveElement(ds.start.id, ds.dx, ds.dy));
      shiftNodes(ds.nodes, '');
      if (write) commitDrag(ds.pre);
      onGuides(null);
      endGesture();
    }
  }, [applyDrag, moveElement, commitDrag, onGuides]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const lp = longPress.current;
    if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > DRAG_START_TOUCH) cancelLongPress();
    const ds = dragState.current;
    if (!ds || e.pointerId !== ds.pointerId) return;
    if (gesture.pinching) { // a second finger came down: this is a pinch, not a drag — put the element back
      cancelLongPress(); finishDrag(false);
      return;
    }
    if (!ds.moved && Math.hypot(e.clientX - ds.startX, e.clientY - ds.startY) < (ds.touch ? DRAG_START_TOUCH : DRAG_START_PX)) return;
    if (!ds.moved) {
      ds.moved = true; ds.nodes = nodesOf(ds.ids); beginGesture();
      // Esc during the drag puts everything back where it was (the pointer can stay down)
      const onKey = (k: KeyboardEvent) => {
        if (k.key !== 'Escape') return;
        k.preventDefault(); k.stopImmediatePropagation();
        if (dragState.current === ds) finishDrag(false);
      };
      window.addEventListener('keydown', onKey, true);
      ds.offKey = () => window.removeEventListener('keydown', onKey, true);
    }
    ds.last = { x: e.clientX, y: e.clientY, alt: e.altKey, shift: e.shiftKey };
    if (!ds.raf) ds.raf = requestAnimationFrame(() => { ds.raf = 0; if (dragState.current === ds) applyDrag(ds); });
  }, [applyDrag, finishDrag]);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    cancelLongPress();
    const ds = dragState.current;
    if (ds && e.pointerId !== ds.pointerId) return;
    finishDrag(e.type === 'pointerup' && !gesture.pinching); // a finger lifted from a two-finger gesture: that was no drag
    // touch: a second tap on the same spot = edit the text (the keyboard opens); a single tap only selects
    if (ds && !ds.moved && ds.touch && e.type === 'pointerup' && isTextType(element.type)) {
      const t = performance.now(), last = lastTap.current;
      if (last && t - last.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30) {
        lastTap.current = null; openKeyboardNow(e.clientX, e.clientY); setEditing(true, { x: e.clientX, y: e.clientY });
      } else lastTap.current = { t, x: e.clientX, y: e.clientY };
    }
    const target = e.target as HTMLElement;
    if (target.hasPointerCapture?.(e.pointerId)) target.releasePointerCapture(e.pointerId);
  }, [finishDrag, element.type, setEditing]);

  // the capture went away without a pointerup (window lost focus, node re-parented): end the drag where it is
  const onLostCapture = useCallback((e: React.PointerEvent) => {
    const ds = dragState.current;
    if (ds && e.pointerId === ds.pointerId) { cancelLongPress(); finishDrag(true); }
  }, [finishDrag]);

  const onDoubleClick = useCallback((e: React.MouseEvent) => {
    if (!isTextType(element.type)) return;
    setEditing(true, { x: e.clientX, y: e.clientY }); // the word under the pointer gets selected
  }, [element.type, setEditing]);

  const onContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    selectElement(element.id);
    setContextMenu({ elementId: element.id, x: e.clientX, y: e.clientY });
  }, [element.id, selectElement, setContextMenu]);

  const style: React.CSSProperties = {
    position: 'absolute',
    left: `${element.x - element.width / 2}%`,
    top: `${element.y - element.height / 2}%`,
    width: `${element.width}%`,
    height: `${element.height}%`,
    transform: elementTransform(element),
    opacity: element.opacity,
    zIndex: element.zIndex,
    cursor: editing ? 'text' : (element.locked ? 'default' : 'move'),
    visibility: element.hidden ? 'hidden' : 'visible',
    pointerEvents: isBackdrop(element) && !selected ? 'none' : undefined,
  };

  return (
    <div
      ref={ref}
      data-el-id={element.id}
      data-el-type={element.type}
      data-qa={qaLevel ?? undefined}
      data-editing-el={editing || undefined}
      className={`canvas-el ${selected ? 'el-selected' : ''} ${editing ? 'el-editing' : ''} ${qaLevel === 'error' ? 'qa-error' : ''}`}
      style={style}
      tabIndex={0}
      role="button"
      aria-label={elementName(element)}
      aria-pressed={selected}
      // Tab to an element = select it, so Delete and the arrow keys act on the one with the focus ring
      // (keyboard focus only: a click selects in onPointerDown, and Shift-click must keep a multi-selection)
      onFocus={(e) => { if (e.target === e.currentTarget && !selected && !editing && e.currentTarget.matches(':focus-visible')) selectElement(element.id); }}
      onPointerDown={onPointerDown}
      // the browser's own "drag this picture" would cancel our move (pointercancel), so images never start one
      onDragStart={(e) => e.preventDefault()}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onLostPointerCapture={onLostCapture}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      <ElementContent
        element={element}
        palette={palette}
        canvasW={canvasW}
        canvasH={canvasH}
        editing={editing}
        editPoint={editPoint}
        onTextApply={(id, text) => updateElement(id, { text } as Partial<AnyElement>)}
        onTextChange={(id, text) => { if (text !== (element as { text?: string }).text) updateElement(id, { text } as Partial<AnyElement>); setEditing(false); }}
      />
    </div>
  );
};

// memo: during a drag or a resize only the elements whose own props changed render again
export const CanvasElement = React.memo(CanvasElementImpl);
