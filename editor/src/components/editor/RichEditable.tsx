'use client';

import { tr } from '@/lib/i18n';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bold, Highlighter, Eraser, Tag } from 'lucide-react';
import { Palette, TextElement } from '@/lib/editor/types';
import { applyMark, marksInRange } from '@/lib/editor/markers';
import { domToMarkers, selectionOffsets, selectOffsets, Mark } from '@/lib/editor/richEdit';

// Text edited directly on the canvas. The text keeps its real styling while you type.
// Selecting part of it shows a small toolbar that writes the inline markers
// (**bold**, *accent*, ==highlight==, [[tag]], {muted|colour}).

interface Props {
  el: TextElement;
  palette: Palette;
  style: React.CSSProperties;
  editPoint?: { x: number; y: number } | null;
  renderText: (text: string) => React.ReactNode;
  onApply: (text: string) => void;   // a toolbar change (stays in edit mode, one undo step)
  onCommit: (text: string) => void;  // leaving edit mode
}

export const RichEditable: React.FC<Props> = ({ el, palette, style, editPoint, renderText, onApply, onCommit }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [version, setVersion] = useState(0);
  const pendingSel = useRef<{ start: number; end: number } | null>(null);
  const [bar, setBar] = useState<{ x: number; y: number; active: Mark[] } | null>(null);

  // first entry: focus and select the word under the double-click (or put the caret at the end)
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.focus();
    const sel = window.getSelection();
    const doc = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null };
    const r = editPoint && doc.caretRangeFromPoint ? doc.caretRangeFromPoint(editPoint.x, editPoint.y) : null;
    if (sel && r && root.contains(r.startContainer)) {
      sel.removeAllRanges(); sel.addRange(r);
      const m = sel as Selection & { modify?: (a: string, d: string, g: string) => void };
      m.modify?.('move', 'backward', 'word'); m.modify?.('extend', 'forward', 'word');
    } else if (sel) {
      const end = document.createRange(); end.selectNodeContents(root); end.collapse(false);
      sel.removeAllRanges(); sel.addRange(end);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // after a toolbar change the editable is rebuilt from the new text: restore the selection
  useLayoutEffect(() => {
    const root = ref.current, s = pendingSel.current;
    if (!root || !s || version === 0) return;
    root.focus();
    selectOffsets(root, s.start, s.end);
    pendingSel.current = null;
    update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const update = () => {
    const root = ref.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0 || sel.isCollapsed) { setBar(null); return; }
    const off = selectionOffsets(root);
    if (!off || off.start === off.end) { setBar(null); return; }
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    if (!rect.width && !rect.height) { setBar(null); return; }
    setBar({ x: rect.left + rect.width / 2, y: rect.top, active: marksInRange(domToMarkers(root), off.start, off.end) });
  };
  useEffect(() => {
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apply = (mark: Mark) => {
    const root = ref.current;
    if (!root) return;
    const off = selectionOffsets(root);
    if (!off || off.start === off.end) return;
    const next = applyMark(domToMarkers(root), off.start, off.end, mark);
    pendingSel.current = off;
    onApply(next);
    setVersion((v) => v + 1);
  };

  const isOn = (m: Mark) => !!bar?.active.some((a) => a.kind === m.kind && (a.kind !== 'color' || a.color === m.color));
  const colours: { key: string; value?: string }[] = [
    { key: 'ink', value: palette.ink }, { key: 'muted', value: palette.muted }, { key: 'paper', value: palette.paper }, { key: 'panel', value: palette.panel },
  ].filter((c) => !!c.value);

  const btn = (id: string, title: string, mark: Mark, child: React.ReactNode) => (
    <button
      key={id} data-testid={`tb-${id}`} title={title}
      onMouseDown={(e) => e.preventDefault()} // keep the text selection
      onClick={() => apply(mark)}
      className={`h-7 min-w-7 px-1.5 rounded flex items-center justify-center text-[12px] ${isOn(mark) ? 'bg-white/20 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}
    >{child}</button>
  );

  return (
    <>
      <div
        key={version}
        ref={ref}
        data-text-inner
        data-editing="true"
        contentEditable
        suppressContentEditableWarning
        dir="rtl"
        onBlur={(e) => {
          // clicks on the toolbar keep focus (mousedown is prevented), so this is a real exit
          if (e.relatedTarget && (e.relatedTarget as HTMLElement).closest?.('[data-text-toolbar]')) return;
          onCommit(domToMarkers(e.currentTarget));
        }}
        onKeyDown={(e) => {
          e.stopPropagation(); // arrow keys / Delete edit text, not the element
          if (e.key === 'Escape') { e.preventDefault(); (e.currentTarget as HTMLElement).blur(); }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); apply({ kind: 'bold' }); }
        }}
        onPointerDown={(e) => e.stopPropagation()}
        style={{ ...style, outline: 'none', minHeight: '1em', whiteSpace: 'pre-wrap', cursor: 'text' }}
      >{renderText(el.text)}</div>
      {bar && typeof document !== 'undefined' && createPortal(
        <div
          data-text-toolbar
          data-testid="text-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          className="fixed z-[1000] flex items-center gap-0.5 rounded-lg bg-neutral-900/95 px-1 py-1 shadow-lg"
          style={{ left: bar.x, top: Math.max(8, bar.y - 44), transform: 'translateX(-50%)' }}
        >
          {btn('bold', tr('Bold (Ctrl+B)'), { kind: 'bold' }, <Bold className="h-3.5 w-3.5" />)}
          {btn('accent', tr('Accent colour'), { kind: 'accent' }, <span className="font-semibold" style={{ color: palette.accent }}>A</span>)}
          {btn('highlight', tr('Highlight'), { kind: 'highlight' }, <Highlighter className="h-3.5 w-3.5" />)}
          {btn('tag', tr('Inverted tag'), { kind: 'tag' }, <Tag className="h-3.5 w-3.5" />)}
          <span className="mx-1 h-4 w-px bg-white/20" />
          {colours.map((c) => btn(`color-${c.key}`, tr('Colour: {c}', { c: tr(c.key) }), { kind: 'color', color: c.key },
            <span className="h-3.5 w-3.5 rounded-full border border-white/40" style={{ background: c.value }} />))}
          <span className="mx-1 h-4 w-px bg-white/20" />
          {btn('clear', tr('Clear styling'), { kind: 'plain' }, <Eraser className="h-3.5 w-3.5" />)}
        </div>,
        document.body,
      )}
    </>
  );
};
