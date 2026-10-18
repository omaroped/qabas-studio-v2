'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { tr } from '@/lib/i18n';
import { useEditorStore, selectedIds } from '@/lib/editor/store';
import { AlignMode, DistributeAxis } from '@/lib/editor/arrange';
import { FORMAT_DIMENSIONS } from '@/lib/editor/types';
import {
  AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal,
  AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter,
} from 'lucide-react';

// Align / distribute buttons (context menu + Layers panel), the outline around the other selected elements,
// and the copy-style / paste-style keys (Ctrl+Alt+C / Ctrl+Alt+V).

const I = 'h-3.5 w-3.5';
export const ALIGN: { mode: AlignMode; label: string; icon: React.ReactNode }[] = [
  { mode: 'left', label: 'Align left', icon: <AlignStartVertical className={I} /> },
  { mode: 'center', label: 'Align centre', icon: <AlignCenterVertical className={I} /> },
  { mode: 'right', label: 'Align right', icon: <AlignEndVertical className={I} /> },
  { mode: 'top', label: 'Align top', icon: <AlignStartHorizontal className={I} /> },
  { mode: 'middle', label: 'Align middle', icon: <AlignCenterHorizontal className={I} /> },
  { mode: 'bottom', label: 'Align bottom', icon: <AlignEndHorizontal className={I} /> },
];
export const DISTRIBUTE: { axis: DistributeAxis; label: string; icon: React.ReactNode }[] = [
  { axis: 'horizontal', label: 'Distribute horizontally', icon: <AlignHorizontalDistributeCenter className={I} /> },
  { axis: 'vertical', label: 'Distribute vertically', icon: <AlignVerticalDistributeCenter className={I} /> },
];

/** A row of align + distribute icon buttons for the current selection (2+ elements). */
export const ArrangeBar: React.FC = () => {
  const count = useEditorStore((s) => selectedIds(s).length);
  const alignSelected = useEditorStore((s) => s.alignSelected);
  const distributeSelected = useEditorStore((s) => s.distributeSelected);
  if (count < 2) return null;
  const btn = 'h-6 w-6 inline-flex items-center justify-center rounded hover:bg-black/[0.06] disabled:opacity-30';
  return (
    <div data-testid="arrange-bar" className="flex items-center gap-0.5 px-2 py-1.5 border-b border-[var(--studio-border)]">
      <span className="text-[10px] text-[var(--studio-muted)] me-1 tabular-nums">{count}</span>
      {ALIGN.map((a) => <button key={a.mode} data-testid={`align-${a.mode}`} className={btn} title={tr(a.label)} onClick={() => alignSelected(a.mode)}>{a.icon}</button>)}
      <span className="w-px h-4 bg-[var(--studio-border)] mx-0.5" />
      {DISTRIBUTE.map((d) => <button key={d.axis} data-testid={`distribute-${d.axis}`} disabled={count < 3} className={btn} title={tr(d.label)} onClick={() => distributeSelected(d.axis)}>{d.icon}</button>)}
    </div>
  );
};

/** Dashed outlines on the selected elements that are not the primary one (editor only, never exported) + style keys. */
export const MultiSelectLayer: React.FC = () => {
  const post = useEditorStore((s) => s.currentPost());
  const ids = useEditorStore((s) => selectedIds(s).join(' '));
  const primary = useEditorStore((s) => s.selectedElementId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // arrows after a menu/panel click (focus left the element, so its own key handler is not reached): move the group
      const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (arrow && !e.ctrlKey && !e.metaKey && !e.altKey && (!document.activeElement || document.activeElement === document.body)) {
        const s = useEditorStore.getState(), post = s.currentPost();
        if (!post || !s.selectedElementId || selectedIds(s).length < 2 || document.querySelector('[data-testid="palette"]')) return;
        const { w: width, h: height } = FORMAT_DIMENSIONS[post.format], px = e.shiftKey ? 20 : 2; // same step as CanvasElement
        e.preventDefault();
        s.nudgeElement(s.selectedElementId, (arrow[0] * px / width) * 100, (arrow[1] * px / height) * 100);
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || !e.altKey) return;
      const k = e.code === 'KeyC' ? 'c' : e.code === 'KeyV' ? 'v' : null; // e.code: Alt changes e.key on some layouts
      if (!k) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const s = useEditorStore.getState();
      if (!s.selectedElementId) return;
      // capture phase + stop: the element's own Ctrl+C / Ctrl+V (copy the element) must not also run
      e.preventDefault(); e.stopPropagation();
      if (k === 'c') s.copyStyle(s.selectedElementId); else s.pasteStyle();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const list = ids ? ids.split(' ') : [];
  if (!post || list.length < 2) return null; // a group only exists after clicks, so the canvas is on the page by now
  const canvas = document.querySelector('.studio-canvas');
  if (!canvas) return null;
  return createPortal(
    <>
      {post.elements.filter((e) => list.includes(e.id) && e.id !== primary).map((e) => (
        <div key={e.id} data-editor-only data-testid="multi-select-outline" className="absolute pointer-events-none border-2 border-dashed border-blue-500/80"
          style={{ left: `${e.x - e.width / 2}%`, top: `${e.y - e.height / 2}%`, width: `${e.width}%`, height: `${Math.max(e.height, 0.5)}%`, transform: `rotate(${e.rotation}deg)`, zIndex: 9998 }} />
      ))}
    </>,
    canvas,
  );
};
