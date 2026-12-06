'use client';

import React from 'react';
import { tr } from '@/lib/i18n';
import { useEditorStore, selectedIds } from '@/lib/editor/store';
import { AlignMode, DistributeAxis } from '@/lib/editor/canvas/arrange';
import {
  AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal,
  AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter, Rows3,
} from 'lucide-react';

// Align / distribute buttons (context menu + Layers panel). Their keys live in lib/editor/canvas/keymap.ts.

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
  const stackElements = useEditorStore((s) => s.stackElements);
  if (count < 2) return null;
  const btn = 'h-6 w-6 inline-flex items-center justify-center rounded hover:bg-black/[0.06] disabled:opacity-30';
  return (
    <div data-testid="arrange-bar" className="flex items-center gap-0.5 px-2 py-1.5 border-b border-[var(--studio-border)]">
      <span className="text-[10px] text-[var(--studio-muted)] me-1 tabular-nums">{count}</span>
      {ALIGN.map((a) => <button key={a.mode} data-testid={`align-${a.mode}`} className={btn} title={tr(a.label)} onClick={() => alignSelected(a.mode)}>{a.icon}</button>)}
      <span className="w-px h-4 bg-[var(--studio-border)] mx-0.5" />
      {DISTRIBUTE.map((d) => <button key={d.axis} data-testid={`distribute-${d.axis}`} disabled={count < 3} className={btn} title={tr(d.label)} onClick={() => distributeSelected(d.axis)}>{d.icon}</button>)}
      <span className="w-px h-4 bg-[var(--studio-border)] mx-0.5" />
      <button data-testid="stack-selected" className={btn} title={tr('Stack these (they push each other down when a text grows)')} onClick={() => stackElements()}><Rows3 className={I} /></button>
    </div>
  );
};
