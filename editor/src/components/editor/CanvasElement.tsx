'use client';

import { tr } from '@/lib/i18n';
import React, { useCallback, useEffect, useRef } from 'react';
import { AnyElement, Post } from '@/lib/editor/types';
import { ElementContent } from './ElementContent';
import { useEditorStore } from '@/lib/editor/store';
import { useQA } from '@/lib/editor/qa';
import { snapTargets, snapBox } from '@/lib/editor/snap';
import { SelectionHandles } from './SelectionHandles';
import { stripMarkers } from '@/lib/editor/markers';
import { gesture, openKeyboardNow } from '@/lib/editor/touchUi';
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
// what the small label above a selected element says (its role when it has one)
const ROLE_LABEL: Record<string, string> = { quote: 'Main text', ajuz: 'Second hemistich', poet: 'Poet', theme: 'Theme line', heading: 'Heading', body: 'Body', meta: 'Details line',
  frame: 'Frame', band: 'Band', background: 'Background', brand: 'Brand', 'counter-label': 'Counter label', 'location-label': 'Place & date', 'seal-caption': 'Seal caption', scholar: 'Scholar Name', portrait: 'Portrait' };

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
  otherElements: AnyElement[]; // the resize handles' snap targets (only needed while selected)
  safeSidePct: number;         // Instagram side margin, as % of canvas width
}

type SnapTargets = { x: number[]; y: number[] };

/** Snap targets: canvas edges/centre/safe margins + edges and centres of other elements, plus the 50px margins. */
function dragTargets(others: AnyElement[], safeSidePct: number, canvasW: number, canvasH: number): SnapTargets {
  const t = snapTargets(others, safeSidePct), mx = (50 / canvasW) * 100, my = (50 / canvasH) * 100;
  return { x: [...t.x, mx, 100 - mx], y: [...t.y, my, 100 - my] };
}

// Memoised: the store keeps unchanged elements as the same objects, so dragging one element
// re-renders only that one (the props below are all stable or per-element).
export const CanvasElement = React.memo(function CanvasElement({
  element, canvasW, canvasH, displayW, displayH,
  selected, onSelect, onGuides, editing, setEditingId, palette, otherElements, safeSidePct,
}: Props) {
  const setEditing = useCallback((b: boolean) => setEditingId(b ? element.id : null), [setEditingId, element.id]);
  const ref = useRef<HTMLDivElement>(null);
  const [editPoint, setEditPoint] = React.useState<{ x: number; y: number } | null>(null);
  const dragState = useRef<{
    startX: number; startY: number; origX: number; origY: number; moved: boolean; touch: boolean;
    preDrag: Post; targets: SnapTargets | null; neighbours: AnyElement[];
  } | null>(null);
  const longPress = useRef<{ timer: number; x: number; y: number } | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const cancelLongPress = () => { if (longPress.current) { clearTimeout(longPress.current.timer); longPress.current = null; } };
  // the element can go away mid-press (another post, undo): its menu timer must not fire for it afterwards
  useEffect(() => () => { if (longPress.current) clearTimeout(longPress.current.timer); }, []);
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
  const bringToFront = useEditorStore((s) => s.bringToFront);
  const sendToBack = useEditorStore((s) => s.sendToBack);
  const setContextMenu = useEditorStore((s) => s.setContextMenu);
  const qaLevel = useQA((s) => {
    const mine = s.issues.filter((i) => i.elementId === element.id);
    return mine.some((i) => i.severity === 'error') ? 'error' : mine.length ? 'warning' : null;
  });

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
    // the store never mutates a post, so the post as it is now is the undo snapshot (copied only if a drag starts)
    dragState.current = { startX: e.clientX, startY: e.clientY, origX: element.x, origY: element.y, moved: false, preDrag: post, targets: null, neighbours: [], touch: e.pointerType !== 'mouse' };
  }, [editing, element.locked, element.id, element.x, element.y, onSelect, selectElement, setContextMenu]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const lp = longPress.current;
    if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > DRAG_START_TOUCH) cancelLongPress();
    const ds = dragState.current;
    if (!ds) return;
    if (gesture.pinching) { // a second finger came down: this is a pinch, not a drag — put the element back
      if (ds.moved) moveElement(element.id, ds.origX - element.x, ds.origY - element.y);
      dragState.current = null; cancelLongPress(); onGuides(null);
      return;
    }
    const dxScreen = e.clientX - ds.startX;
    const dyScreen = e.clientY - ds.startY;
    if (!ds.moved && Math.hypot(dxScreen, dyScreen) < (ds.touch ? DRAG_START_TOUCH : DRAG_START_PX)) return;
    if (!ds.moved) { // the drag starts: snap targets and neighbours once, from the elements as they are now
      const others = ds.preDrag.elements.filter((o) => o.id !== element.id);
      ds.preDrag = JSON.parse(JSON.stringify(ds.preDrag)) as Post;
      ds.targets = dragTargets(others, safeSidePct, canvasW, canvasH);
      // neighbours for the distance labels (full-page backdrops would always be "nearest")
      ds.neighbours = others.filter((o) => !o.hidden && !isBackdrop(o));
    }
    ds.moved = true;
    let dxPct = (dxScreen / displayW) * 100;
    let dyPct = (dyScreen / displayH) * 100;
    let newX = ds.origX + dxPct;
    let newY = ds.origY + dyPct;
    // x/y are the element CENTER (percent of canvas); snap its centre or edges to targets (Alt = no snapping)
    const guides: CanvasGuides = { h: [], v: [] };
    if (!e.altKey && ds.targets) {
      const sx = snapBox(newX, element.width, ds.targets.x), sy = snapBox(newY, element.height, ds.targets.y);
      newX = sx.center; newY = sy.center;
      if (sx.guide != null) guides.v.push(sx.guide);
      if (sy.guide != null) guides.h.push(sy.guide);
    }
    newX = Math.max(0, Math.min(100, newX));
    newY = Math.max(0, Math.min(100, newY));
    moveElement(element.id, newX - element.x, newY - element.y);
    guides.gaps = nearestGaps({ x: newX, y: newY, width: element.width, height: element.height }, ds.neighbours, canvasW, canvasH);
    onGuides(guides);
  }, [displayW, displayH, canvasW, canvasH, element.id, element.x, element.y, element.width, element.height, moveElement, onGuides, safeSidePct]);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    cancelLongPress();
    const ds = dragState.current;
    if (ds && ds.moved && ds.preDrag) {
      commitDrag(ds.preDrag);
    }
    // touch: a second tap on the same spot = edit the text (the keyboard opens); a single tap only selects
    if (ds && !ds.moved && ds.touch && e.type === 'pointerup' && isTextType(element.type)) {
      const t = performance.now(), last = lastTap.current;
      if (last && t - last.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30) {
        lastTap.current = null; openKeyboardNow(e.clientX, e.clientY); setEditPoint({ x: e.clientX, y: e.clientY }); setEditing(true);
      } else lastTap.current = { t, x: e.clientX, y: e.clientY };
    }
    dragState.current = null;
    onGuides(null);
    const target = e.target as HTMLElement;
    if (target.hasPointerCapture?.(e.pointerId)) target.releasePointerCapture(e.pointerId);
  }, [commitDrag, onGuides, element.type, setEditing]);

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
      {selected && !editing && !element.locked && (
        <SelectionHandles element={element} canvasW={canvasW} canvasH={canvasH} displayW={displayW} displayH={displayH} others={otherElements} safeSidePct={safeSidePct} onGuides={onGuides} />
      )}
      {selected && !editing && (
        <div data-editor-only className="absolute left-0 font-medium uppercase tracking-wide text-blue-500 select-none flex items-center gap-1.5" style={{ fontSize: 10 * canvasW / displayW, top: -16 * canvasW / displayW }}>
          <span>{tr(element.role && ROLE_LABEL[element.role] ? ROLE_LABEL[element.role] : element.type)}</span>
          {element.locked && <span title={tr('Locked')} className="text-amber-600">🔒</span>}
        </div>
      )}
      {editing && (
        <div data-editor-only data-testid="editing-label" className="el-editing-label absolute left-0 select-none" style={{ fontSize: 10 * canvasW / displayW, bottom: -20 * canvasW / displayW }}>
          {tr('Editing text')}
        </div>
      )}
    </div>
  );
});
