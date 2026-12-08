'use client';

import { tr } from '@/lib/i18n';
import React from 'react';
import { useEditorStore } from '@/lib/editor/store';
import { SHORTCUT_COMMANDS, shortcutCommands, shortcutLetter, shortcutLetters, useShortcutKeys } from '@/lib/editor/canvas/keymap';
import { X } from 'lucide-react';

const SHORTCUTS: { group: string; items: { keys: string; label: string }[] }[] = [
  {
    group: 'Selection & editing',
    items: [
      { keys: 'Click', label: 'Select element' },
      { keys: 'Double-click / Enter', label: 'Edit text inline' },
      { keys: 'Esc', label: 'Deselect / cancel edit' },
      { keys: 'Delete / Backspace', label: 'Remove element' },
    ],
  },
  {
    group: 'Move & nudge',
    items: [
      { keys: 'Drag', label: 'Move element (snaps to centre, edges, other elements)' },
      { keys: 'Alt + drag', label: 'Move / resize without snapping' },
      { keys: 'Shift + drag', label: 'Move straight along one axis' },
      { keys: 'Esc while dragging', label: 'Cancel the move, resize or rotate' },
      { keys: 'Hover + wheel', label: 'Change any slider or number (Shift ×10, Alt fine)' },
      { keys: 'Ctrl/Cmd + H', label: 'Find and replace text (this post or the whole carousel)' },
      { keys: 'Alt + point', label: 'Hold Alt on a selected element and point at another to see the distances' },
      { keys: 'Ctrl + K', label: 'Find anything: post, style, format, panel, action' },
      { keys: 'PageUp / PageDown', label: 'Previous / next post' },
      { keys: 'Ctrl + click', label: 'Select the element underneath (background panels, frames)' },
      { keys: 'Drag a handle', label: 'Resize the box (Shift on a corner scales the text with it)' },
      { keys: 'Drag the top knob', label: 'Rotate (Shift = 15° steps)' },
      { keys: '← ↑ → ↓', label: 'Nudge 2px' },
      { keys: 'Shift + ← ↑ → ↓', label: 'Nudge 20px' },
    ],
  },
  {
    group: 'Arrange',
    items: [
      { keys: 'Ctrl/Cmd + D', label: 'Duplicate element' },
      { keys: 'Ctrl/Cmd + C / V', label: 'Copy / paste element' },
      { keys: 'Ctrl/Cmd + Shift + V', label: 'Paste over the selected element (keeps its box and layer)' },
      { keys: '1 … 9, 0', label: 'Opacity 10% … 90%, 0 = 100%' },
    ],
  },
  {
    group: 'History',
    items: [
      { keys: 'Ctrl/Cmd + Z', label: 'Undo' },
      { keys: 'Ctrl/Cmd + Shift + Z', label: 'Redo' },
    ],
  },
  {
    group: 'View',
    items: [
      { keys: 'Space + drag', label: 'Pan the canvas (the middle mouse button works too)' },
      { keys: 'Shift + wheel', label: 'Scroll sideways' },
      { keys: 'Ctrl + wheel', label: 'Zoom at the pointer' },
      { keys: '+ / −', label: 'Zoom in / out' },
      { keys: 'Shift + 0', label: 'Zoom to 100%' },
      { keys: 'Shift + 1', label: 'Fit the post in the window' },
      { keys: '?', label: 'Toggle this overlay' },
      { keys: 'Esc', label: 'Close overlays' },
    ],
  },
];

export const ShortcutsOverlay: React.FC = () => {
  const show = useEditorStore((s) => s.showShortcuts);
  const setShow = useEditorStore((s) => s.setShowShortcuts);
  const { keys, assign, reset } = useShortcutKeys();
  if (!show) return null;
  return (
    <div
      className="fixed inset-0 z-[10001] bg-black/40 backdrop-blur-sm flex items-center justify-center p-6"
      onClick={() => setShow(false)}
    >
      <div
        className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[80vh] overflow-auto studio-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--studio-border)] sticky top-0 bg-white">
          <h2 className="text-sm font-semibold">{tr('Keyboard shortcuts')}</h2>
          <button onClick={() => setShow(false)} className="text-[var(--studio-muted)] hover:text-black"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
          <div className="space-y-2 sm:col-span-2" data-testid="custom-shortcuts">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-xs font-semibold">{tr('Custom shortcuts')}</h3>
              <button type="button" className="text-xs underline" onClick={reset}>{tr('Reset shortcuts')}</button>
            </div>
            {shortcutCommands.map((id) => {
              const { label, shift } = SHORTCUT_COMMANDS[id];
              return <label key={id} className="flex items-center justify-between gap-3 text-xs">
                {tr(label)}
                <span className="flex items-center gap-1" dir="ltr">
                  {shift && 'Shift +'}
                  <select data-testid={`shortcut-${id}`} className="rounded border px-1 py-0.5" value={shortcutLetter(id, keys)} onChange={(e) => assign(id, e.target.value)}>
                    {shortcutLetters.map((letter) => <option key={letter} disabled={shortcutCommands.some((other) => other !== id &&
                      SHORTCUT_COMMANDS[other].shift === shift && shortcutLetter(other, keys) === letter)}>{letter}</option>)}
                  </select>
                </span>
              </label>;
            })}
          </div>
          {SHORTCUTS.map((g) => (
            <div key={g.group}>
              <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)] mb-2">{tr(g.group)}</div>
              <div className="space-y-1.5">
                {g.items.map((it) => (
                  <div key={it.label} className="flex items-center justify-between gap-4 text-xs">
                    <span className="text-neutral-700">{tr(it.label)}</span>
                    <kbd className="text-[10px] font-mono bg-black/[0.04] border border-[var(--studio-border)] rounded px-1.5 py-0.5 text-neutral-600 whitespace-nowrap">{it.keys}</kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
