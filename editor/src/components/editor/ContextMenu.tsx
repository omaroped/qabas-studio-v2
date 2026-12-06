'use client';

import { tr } from '@/lib/i18n';
import React, { useEffect } from 'react';
import { useEditorStore, selectedIds } from '@/lib/editor/store';
import { ALIGN, DISTRIBUTE } from './Arrange';
import { Z } from './Canvas';
import { pasteReplaceElement } from '@/lib/editor/text/pasteReplace';
import {
  Paintbrush, PaintbrushVertical, Copy, ClipboardPaste, Trash2, Copy as Duplicate, RotateCcw,
  ArrowUp, ArrowDown, Lock, Unlock, EyeOff, Eye, BringToFront, SendToBack,
} from 'lucide-react';

type MenuItem = { label?: string; icon?: React.ReactNode; action?: () => void; shortcut?: string; disabled?: boolean; danger?: boolean; divider?: boolean; testId?: string };

export const ContextMenu: React.FC = () => {
  const menu = useEditorStore((s) => s.contextMenu);
  const setContextMenu = useEditorStore((s) => s.setContextMenu);
  const duplicateElement = useEditorStore((s) => s.duplicateElement);
  const removeElement = useEditorStore((s) => s.removeElement);
  const copyElement = useEditorStore((s) => s.copyElement);
  const pasteElement = useEditorStore((s) => s.pasteElement);
  const resetElementPosition = useEditorStore((s) => s.resetElementPosition);
  const toggleLock = useEditorStore((s) => s.toggleLock);
  const toggleHidden = useEditorStore((s) => s.toggleHidden);
  const bringToFront = useEditorStore((s) => s.bringToFront);
  const sendToBack = useEditorStore((s) => s.sendToBack);
  const post = useEditorStore((s) => s.currentPost());
  const count = useEditorStore((s) => selectedIds(s).length);
  const alignSelected = useEditorStore((s) => s.alignSelected);
  const distributeSelected = useEditorStore((s) => s.distributeSelected);
  const copyStyle = useEditorStore((s) => s.copyStyle);
  const pasteStyle = useEditorStore((s) => s.pasteStyle);

  useEffect(() => {
    if (!menu) return;
    const onDown = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setContextMenu(null); };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); };
  }, [menu, setContextMenu]);

  if (!menu) return null;
  const el = post?.elements.find((e) => e.id === menu.elementId);
  if (!el) return null;

  const items: MenuItem[] = [
    { label: 'Duplicate', icon: <Duplicate className="h-3.5 w-3.5" />, action: () => duplicateElement(el.id), shortcut: 'Ctrl+D' },
    { label: 'Copy', icon: <Copy className="h-3.5 w-3.5" />, action: () => copyElement(el.id), shortcut: 'Ctrl+C' },
    { label: 'Paste', icon: <ClipboardPaste className="h-3.5 w-3.5" />, action: () => pasteElement(), shortcut: 'Ctrl+V', disabled: !useEditorStore.getState().clipboard },
    { label: 'Paste over selection', icon: <ClipboardPaste className="h-3.5 w-3.5" />, action: () => { pasteReplaceElement(); }, shortcut: 'Ctrl+Shift+V', disabled: !useEditorStore.getState().clipboard, testId: 'ctx-paste-replace' },
    { label: 'Copy style', icon: <Paintbrush className="h-3.5 w-3.5" />, action: () => copyStyle(el.id), shortcut: 'Ctrl+Alt+C', testId: 'ctx-copy-style' },
    { label: 'Paste style', icon: <PaintbrushVertical className="h-3.5 w-3.5" />, action: () => pasteStyle(), shortcut: 'Ctrl+Alt+V', disabled: !useEditorStore.getState().styleClipboard, testId: 'ctx-paste-style' },
    { divider: true },
    ...(count >= 2 ? [
      ...ALIGN.map((a) => ({ label: a.label, icon: a.icon, action: () => alignSelected(a.mode), testId: `ctx-align-${a.mode}` })),
      ...DISTRIBUTE.map((d) => ({ label: d.label, icon: d.icon, action: () => distributeSelected(d.axis), disabled: count < 3, testId: `ctx-distribute-${d.axis}` })),
      { divider: true },
    ] : []),
    { label: 'Bring to front', icon: <BringToFront className="h-3.5 w-3.5" />, action: () => bringToFront(el.id) },
    { label: 'Send to back', icon: <SendToBack className="h-3.5 w-3.5" />, action: () => sendToBack(el.id) },
    { divider: true },
    { label: el.locked ? 'Unlock' : 'Lock', icon: el.locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />, action: () => toggleLock(el.id), shortcut: 'L' },
    { label: el.hidden ? 'Show' : 'Hide', icon: el.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />, action: () => toggleHidden(el.id), shortcut: 'H' },
    { label: 'Reset position', icon: <RotateCcw className="h-3.5 w-3.5" />, action: () => resetElementPosition(el.id), shortcut: 'R' },
    { divider: true },
    { label: 'Delete', icon: <Trash2 className="h-3.5 w-3.5" />, action: () => removeElement(el.id), shortcut: 'Del', danger: true },
  ];

  const height = items.reduce((h, it) => h + (it.divider ? 9 : 28), 8); // keep the whole menu on screen
  return (
    <>
    <div
      className="fixed min-w-[180px] max-h-[calc(100vh-16px)] overflow-y-auto bg-white rounded-md shadow-lg border border-[var(--studio-border)] py-1 text-xs select-none"
      style={{ zIndex: Z.menu, left: Math.min(menu.x, window.innerWidth - 200), top: Math.max(8, Math.min(menu.y, window.innerHeight - Math.max(320, height))) }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {items.map((it, i) => it.divider ? (
        <div key={i} className="h-px bg-[var(--studio-border)] my-1" />
      ) : (
        <button
          key={i}
          data-testid={(it as any).testId}
          disabled={(it as any).disabled}
          onClick={() => { (it as any).action(); setContextMenu(null); }}
          className={`w-full flex items-center justify-between gap-3 px-3 py-1.5 text-start hover:bg-black/[0.04] disabled:opacity-40 disabled:hover:bg-transparent ${(it as any).danger ? 'text-rose-600' : 'text-neutral-800'}`}
        >
          <span className="flex items-center gap-2">{(it as any).icon}{tr((it as any).label)}</span>
          {(it as any).shortcut && <span className="text-[10px] text-[var(--studio-muted)]">{(it as any).shortcut}</span>}
        </button>
      ))}
    </div>
    </>
  );
};
