'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { AnyElement, Post } from '@/lib/editor/types';
import { ElementContent } from './ElementContent';
import { useEditorStore, selectedIds } from '@/lib/editor/store';
import { useQA } from '@/lib/editor/qa';
import { snapTargets, snapBox } from '@/lib/editor/snap';
import { stripMarkers } from '@/lib/editor/markers';
import { gesture, beginGesture, endGesture, openKeyboardNow } from '@/lib/editor/touchUi';
import { nearestGaps } from '@/lib/editor/gaps';
import type { CanvasGuides } from './Canvas';

const DRAG_START_PX = 4;     // a tap (mouse) never moves the element
const DRAG_START_TOUCH = 6;  // fingers wobble a little more
const LONG_PRESS_MS = 500;   // touch and hold = the context menu
const DOUBLE_TAP_MS = 350;
const isTextType = (t: AnyElement['type']) => t !== 'image' && t !== 'rule' && t !== 'dots' && t !== 'seal';

/** Background panels, frames and full-page photos: clicks pass through them to what you can see (text, pictures).
 *  Select them from Layers or with Ctrl+click (which walks down through everything at that spot). */
export function isBackdrop(el: AnyElement): boolean {
  if (el.role === 'frame' || el.role === 'band' || el.role === 'background') return true;
  if ('text' in el && typeof (el as { text?: unknown }).text === 'string' && ['paragraph', 'headline', 'label', 'footer'].includes(el.type)) return !stripMarkers((el as { text: string }).text).trim();
  return el.type === 'image' && el.width >= 95 && el.height >= 95;
}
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
  setEditingId: (id: string | null) => void;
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
  last: { x: number; y: number; alt: boolean } | null; raf: number;
};

/** The DOM nodes that show these elements: the element itself and its frame / outline in the overlay (and the group box). */
export const nodesOf = (ids: string[]): HTMLElement[] => [
  ...ids.flatMap((id) => [...document.querySelectorAll<HTMLElement>(`.studio-canvas [data-el-id="${CSS.escape(id)}"], [data-sel-frame="${CSS.escape(id)}"], [data-multi-frame="${CSS.escape(id)}"]`)]),
  ...(ids.length > 1 ? document.querySelectorAll<HTMLElement>('[data-group-box]') : []), // the group's transform box moves with it
];

/** Shift the nodes by a CSS translate (native px), or put them back with ''. */
const shiftNodes = (nodes: HTMLElement[], translate: string) => { for (const n of nodes) n.style.translate = translate; };

const CanvasElementImpl: React.FC<Props> = ({
  element, canvasW, canvasH, displayW, displayH,
  selected, onSelect, onGuides, editing, setEditingId, palette, safeSidePct,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [editPoint, setEditPoint] = React.useState<{ x: number; y: number } | null>(null);
  const dragState = useRef<Drag | null>(null);
  const longPress = useRef<{ timer: number; x: number; y: number } | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const cancelLongPress = () => { if (longPress.current) { clearTimeout(longPress.current.timer); longPress.current = null; } };
  const setEditing = useCallback((b: boolean) => setEditingId(b ? element.id : null), [setEditingId, element.id]);
  const moveElement = useEditorStore((s) => s.moveElement);
  const nudgeElement = useEditorStore((s) => s.nudgeElement);
  const selectElement = useEditorStore((s) => s.selectElement);
  const removeElement = useEditorStore((s) => s.removeElement);
  const duplicateElement = useEditorStore((s) => s.duplicateElement);
  const updateElement = useEditorStore((s) => s.updateElement);
  const commitDrag = useEditorStore((s) => s.commitDrag);
  const copyElement = useEditorStore((s) => s.copyElement);
  const pasteElement = useEditorStore((s) => s.pasteElement);
  const resetElementPosition = useEditorStore((s) => s.resetElementPosition);
  const toggleLock = useEditorStore((s) => s.toggleLock);
  const toggleHidden = useEditorStore((s) => s.toggleHidden);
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
    e.stopPropagation();
    onSelect(element.id);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    // everything the drag needs is read once here, never per move: the group, snap targets, neighbours, limits
    const S = useEditorStore.getState(), pre = S.currentPost()!, group = selectedIds(S);
    const ids = group.includes(element.id) ? group.filter((id) => id === element.id || !pre.elements.find((x) => x.id === id)?.locked) : [element.id];
    const members = pre.elements.filter((x) => ids.includes(x.id)), rest = pre.elements.filter((x) => !ids.includes(x.id));
    const t = snapTargets(rest, safeSidePct), mx = (50 / canvasW) * 100, my = (50 / canvasH) * 100;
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
    let newX = s.x + ((p.x - ds.startX) / displayW) * 100;
    let newY = s.y + ((p.y - ds.startY) / displayH) * 100;
    // x/y are the element CENTER (percent of canvas); snap its centre or edges to targets (Alt = no snapping)
    const guides: CanvasGuides = { h: [], v: [] };
    if (!p.alt) {
      const sx = snapBox(newX, s.width, ds.targets.x), sy = snapBox(newY, s.height, ds.targets.y);
      newX = sx.center; newY = sy.center;
      if (sx.guide != null) guides.v.push(sx.guide);
      if (sy.guide != null) guides.h.push(sy.guide);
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
    if (!ds.moved) { ds.moved = true; ds.nodes = nodesOf(ds.ids); beginGesture(); }
    ds.last = { x: e.clientX, y: e.clientY, alt: e.altKey };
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
        lastTap.current = null; openKeyboardNow(e.clientX, e.clientY); setEditPoint({ x: e.clientX, y: e.clientY }); setEditing(true);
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

  const onKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (editing) return;
    if (document.querySelector('[data-testid="palette"]')) return; // the Ctrl+K switcher is open
    if (!selected) return;
    // nudge 2px (Shift: 20px) of the real 1080px canvas, stored as %
    const px = e.shiftKey ? 20 : 2, sx = (px / canvasW) * 100, sy = (px / canvasH) * 100;
    if (e.key === 'ArrowLeft') { e.preventDefault(); nudgeElement(element.id, -sx, 0); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); nudgeElement(element.id, sx, 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); nudgeElement(element.id, 0, -sy); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); nudgeElement(element.id, 0, sy); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeElement(element.id); }
    else if (e.key === 'Escape') { selectElement(null); setEditing(false); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateElement(element.id); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { e.preventDefault(); copyElement(element.id); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteElement(); }
    else if (e.key.toLowerCase() === 'l' && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); toggleLock(element.id); }
    else if (e.key.toLowerCase() === 'h' && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); toggleHidden(element.id); }
    else if (e.key.toLowerCase() === 'r' && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); resetElementPosition(element.id); }
    else if (e.key === 'Enter' && isTextType(element.type)) { e.preventDefault(); setEditPoint(null); setEditing(true); }
  }, [editing, selected, element.id, element.type, canvasW, canvasH, nudgeElement, removeElement, selectElement, setEditing, duplicateElement, copyElement, pasteElement, toggleLock, toggleHidden, resetElementPosition]);

  const onDoubleClick = useCallback((e: React.MouseEvent) => {
    if (!isTextType(element.type)) return;
    setEditPoint({ x: e.clientX, y: e.clientY }); // the word under the pointer gets selected
    setEditing(true);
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
    transform: `rotate(${element.rotation}deg)`,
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
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onLostPointerCapture={onLostCapture}
      onKeyDown={onKeyDown}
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
