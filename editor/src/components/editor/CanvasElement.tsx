'use client';

import { tr } from '@/lib/i18n';
import React, { useCallback, useRef } from 'react';
import { AnyElement } from '@/lib/editor/types';
import { ElementContent } from './ElementContent';
import { useEditorStore } from '@/lib/editor/store';
import { useQA } from '@/lib/editor/qa';
import { snapTargets, snapBox, Guides } from '@/lib/editor/snap';
import { SelectionHandles } from './SelectionHandles';
import { stripMarkers } from '@/lib/editor/markers';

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
  onSelect: () => void;
  onGuides: (g: Guides | null) => void;
  editing: boolean;
  setEditing: (b: boolean) => void;
  palette: ReturnType<typeof useEditorStore.getState>['posts'][number]['palette'];
  otherElements: AnyElement[]; // for snap targets
  safeSidePct: number;         // Instagram side margin, as % of canvas width
}

export const CanvasElement: React.FC<Props> = ({
  element, canvasW, canvasH, displayW, displayH,
  selected, onSelect, onGuides, editing, setEditing, palette, otherElements, safeSidePct,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const dragState = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean; preDrag: any } | null>(null);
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

  // Snap targets: canvas edges/centre/safe margins + edges and centres of other elements
  const targets = React.useMemo(() => snapTargets(otherElements, safeSidePct), [otherElements, safeSidePct]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (editing) return; // let text editing handle its own pointer events
    if (element.locked) return;
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const preDrag = JSON.parse(JSON.stringify(useEditorStore.getState().currentPost()!));
    dragState.current = { startX: e.clientX, startY: e.clientY, origX: element.x, origY: element.y, moved: false, preDrag };
  }, [editing, element.locked, element.x, element.y, onSelect]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const ds = dragState.current;
    if (!ds) return;
    const dxScreen = e.clientX - ds.startX;
    const dyScreen = e.clientY - ds.startY;
    if (Math.abs(dxScreen) < 2 && Math.abs(dyScreen) < 2) return;
    ds.moved = true;
    let dxPct = (dxScreen / displayW) * 100;
    let dyPct = (dyScreen / displayH) * 100;
    let newX = ds.origX + dxPct;
    let newY = ds.origY + dyPct;
    // x/y are the element CENTER (percent of canvas); snap its centre or edges to targets (Alt = no snapping)
    const guides: Guides = { h: [], v: [] };
    if (!e.altKey) {
      const sx = snapBox(newX, element.width, targets.x), sy = snapBox(newY, element.height, targets.y);
      newX = sx.center; newY = sy.center;
      if (sx.guide != null) guides.v.push(sx.guide);
      if (sy.guide != null) guides.h.push(sy.guide);
    }
    newX = Math.max(0, Math.min(100, newX));
    newY = Math.max(0, Math.min(100, newY));
    moveElement(element.id, newX - element.x, newY - element.y);
    onGuides(guides);
  }, [displayW, displayH, element.id, element.x, element.y, element.width, element.height, moveElement, onGuides, targets]);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    const ds = dragState.current;
    if (ds && ds.moved && ds.preDrag) {
      commitDrag(ds.preDrag);
    }
    dragState.current = null;
    onGuides(null);
    try { (e.target as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
  }, [commitDrag, onGuides]);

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
    else if (e.key === 'Enter' && element.type !== 'image' && element.type !== 'rule' && element.type !== 'dots' && element.type !== 'seal') { e.preventDefault(); setEditPoint(null); setEditing(true); }
  }, [editing, selected, element.id, element.type, canvasW, canvasH, nudgeElement, removeElement, selectElement, setEditing, duplicateElement, copyElement, pasteElement, toggleLock, toggleHidden, resetElementPosition]);

  const [editPoint, setEditPoint] = React.useState<{ x: number; y: number } | null>(null);
  const onDoubleClick = useCallback((e: React.MouseEvent) => {
    if (element.type === 'image' || element.type === 'rule' || element.type === 'dots' || element.type === 'seal') return;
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
      className={`canvas-el ${selected ? 'el-selected' : ''} ${qaLevel === 'error' ? 'qa-error' : ''}`}
      style={style}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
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
    </div>
  );
};
