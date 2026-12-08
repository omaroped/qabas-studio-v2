'use client';

import { tr, plural } from '@/lib/i18n';
import React, { useRef, useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { useEditorStore, selectedIds } from '@/lib/editor/store';
import { ArrangeBar } from './Arrange';
import { AnyElement } from '@/lib/editor/types';
import {
  Lock, Unlock, Eye, EyeOff, Copy, Trash2, ArrowUp, ArrowDown,
  Type, Image as ImageIcon, Minus, MoreHorizontal, Circle, GripVertical,
} from 'lucide-react';

const TYPE_ICON: Record<string, React.ReactNode> = {
  verse: <Type className="h-3.5 w-3.5" />,
  headline: <Type className="h-3.5 w-3.5" />,
  paragraph: <Type className="h-3.5 w-3.5" />,
  label: <Type className="h-3 w-3.5" />,
  logo: <Circle className="h-3.5 w-3.5" />,
  footer: <Type className="h-3 w-3.5" />,
  counter: <Type className="h-3 w-3.5" />,
  path: <Minus className="h-3.5 w-3.5 -rotate-45" />,
  rule: <Minus className="h-3.5 w-3.5" />,
  dots: <MoreHorizontal className="h-3.5 w-3.5" />,
  seal: <Circle className="h-3.5 w-3.5" />,
  image: <ImageIcon className="h-3.5 w-3.5" />,
};

function elementLabel(el: AnyElement): string {
  if (el.name?.trim()) return el.name.trim();
  const t = 'text' in el ? el.text : '';
  const preview = t.replace(/==|\*{1,2}|\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 28);
  return preview || tr(el.type);
}

export const LayersPanel: React.FC = () => {
  const post = useEditorStore((s) => s.currentPost());
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const selectElement = useEditorStore((s) => s.selectElement);
  const toggleLock = useEditorStore((s) => s.toggleLock);
  const toggleHidden = useEditorStore((s) => s.toggleHidden);
  const duplicateElement = useEditorStore((s) => s.duplicateElement);
  const removeElement = useEditorStore((s) => s.removeElement);
  const moveElementForward = useEditorStore((s) => s.moveElementForward);
  const moveElementBackward = useEditorStore((s) => s.moveElementBackward);
  const updateElement = useEditorStore((s) => s.updateElement);
  const setSelection = useEditorStore((s) => s.setSelection);
  const reorderLayer = useEditorStore((s) => s.reorderLayer);
  const group = useEditorStore((s) => selectedIds(s).join(' '));
  const [renaming, setRenaming] = useState<string | null>(null);
  // drag a row by its grip (pointer events, so it works with a finger too): `drop` = the gap it would land in
  const [drag, setDrag] = useState<{ id: string; drop: number } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dropIndexAt = (clientY: number) => {
    const rows = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-testid="layer-row"]') ?? [])];
    const i = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return clientY < b.top + b.height / 2; });
    return i < 0 ? rows.length : i;
  };

  if (!post) return <div className="p-4 text-xs text-[var(--studio-muted)]">{tr('No post selected.')}</div>;

  // Top of list = front (highest zIndex). Render in reverse order.
  const layers = [...post.elements].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <div className="h-full flex flex-col">
      <div className="px-3 py-2.5 border-b border-[var(--studio-border)] flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold">{tr('Layers')}</div>
          <div className="text-[10px] text-[var(--studio-muted)]">{plural('{n} element(s)', post.elements.length)} · {tr('top = front')} · {tr('Shift+click to select several')}</div>
        </div>
      </div>
      <ArrangeBar />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div ref={listRef} className="p-2 space-y-1">
          {layers.map((el, index) => {
            const sel = selectedElementId === el.id;
            const inGroup = !sel && group.split(' ').includes(el.id);
            const rowActions = sel ? 'flex' : 'hidden group-hover:flex group-focus-within:flex';
            return (
              <div
                key={el.id}
                data-testid="layer-row"
                data-layer-id={el.id}
                className={`group relative flex items-center gap-1.5 px-2 py-1.5 rounded-md cursor-pointer select-none ${sel ? 'bg-[var(--qabas-ink)] text-white' : inGroup ? 'bg-blue-500/15' : 'hover:bg-black/[0.04]'} ${el.hidden ? 'opacity-50' : ''} ${drag?.id === el.id ? 'opacity-40' : ''}`}
                tabIndex={0}
                aria-current={sel || undefined}
                onClick={(e) => (e.shiftKey ? selectElement(el.id) : setSelection([el.id], el.id))}
                // keyboard: Enter / Space selects the row (Shift adds it), F2 renames it
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (e.shiftKey) selectElement(el.id); else setSelection([el.id], el.id); }
                  else if (e.key === 'F2') { e.preventDefault(); setRenaming(el.id); }
                }}
              >
                {drag && drag.drop === index && drag.id !== el.id && <div className="absolute -top-[3px] inset-x-1 h-0.5 rounded bg-blue-500" />}
                {drag && index === layers.length - 1 && drag.drop === layers.length && <div className="absolute -bottom-[3px] inset-x-1 h-0.5 rounded bg-blue-500" />}
                <span
                  data-testid="layer-grip"
                  title={tr('Drag to change the order')}
                  className={`cursor-grab active:cursor-grabbing touch-none -ms-1 ${sel ? 'text-white/70' : 'text-[var(--studio-muted)]'}`}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); setDrag({ id: el.id, drop: index }); }}
                  onPointerMove={(e) => { if (drag?.id === el.id) setDrag({ id: el.id, drop: dropIndexAt(e.clientY) }); }}
                  onPointerUp={(e) => {
                    if (drag?.id !== el.id) return;
                    const drop = dropIndexAt(e.clientY);
                    setDrag(null);
                    // the gap index counts this row too: dropping below itself moves one less
                    const to = drop > index ? drop - 1 : drop;
                    if (to !== index) reorderLayer(el.id, to);
                  }}
                  onPointerCancel={() => setDrag(null)}
                ><GripVertical className="h-3.5 w-3.5" /></span>
                <span className={sel ? 'text-white' : 'text-[var(--studio-muted)]'}>{TYPE_ICON[el.type] || <Type className="h-3.5 w-3.5" />}</span>
                {renaming === el.id ? (
                  <input
                    data-testid="layer-name-input"
                    autoFocus
                    defaultValue={el.name ?? ''}
                    placeholder={elementLabel({ ...el, name: undefined })}
                    dir="auto"
                    className="flex-1 min-w-0 text-xs bg-white text-neutral-900 rounded px-1 py-0.5 outline-none ring-1 ring-blue-500"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') setRenaming(null); }}
                    onBlur={(e) => { if (renaming === el.id) updateElement(el.id, { name: e.currentTarget.value.trim() || undefined }); setRenaming(null); }}
                  />
                ) : (
                  <span data-testid="layer-name" title={tr('Double-click to rename')} onDoubleClick={(e) => { e.stopPropagation(); setRenaming(el.id); }}
                    className={`flex-1 truncate text-xs ${sel ? 'text-white' : 'text-neutral-800'}`} dir="rtl">{elementLabel(el)}</span>
                )}
                {/* row actions take no room (and cannot be clicked) until the row is hovered, focused or selected */}
                <div data-testid="layer-actions" className={`${rowActions} items-center gap-0.5`}>
                  <button
                    onClick={(e) => { e.stopPropagation(); moveElementForward(el.id); }}
                    className={`p-1 rounded hover:bg-white/10 ${sel ? 'text-white' : 'text-[var(--studio-muted)]'}`}
                    title={tr('Forward')} aria-label={tr('Forward')}
                  ><ArrowUp className="h-3 w-3" /></button>
                  <button
                    onClick={(e) => { e.stopPropagation(); moveElementBackward(el.id); }}
                    className={`p-1 rounded hover:bg-white/10 ${sel ? 'text-white' : 'text-[var(--studio-muted)]'}`}
                    title={tr('Backward')} aria-label={tr('Backward')}
                  ><ArrowDown className="h-3 w-3" /></button>
                  <button
                    onClick={(e) => { e.stopPropagation(); duplicateElement(el.id); }}
                    className={`p-1 rounded hover:bg-white/10 ${sel ? 'text-white' : 'text-[var(--studio-muted)]'}`}
                    title={tr('Duplicate')} aria-label={tr('Duplicate')}
                  ><Copy className="h-3 w-3" /></button>
                </div>
                <button
                  data-testid="layer-hide"
                  onClick={(e) => { e.stopPropagation(); toggleHidden(el.id); }}
                  className={`p-1 rounded hover:bg-white/10 ${el.hidden ? 'opacity-100' : 'opacity-50 hover:opacity-100'} ${sel ? 'text-white' : 'text-[var(--studio-muted)]'}`}
                  title={tr('Hide / show')} aria-label={tr('Hide / show')} aria-pressed={!!el.hidden}
                >{el.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}</button>
                <button
                  data-testid="layer-lock"
                  onClick={(e) => { e.stopPropagation(); toggleLock(el.id); }}
                  className={`p-1 rounded hover:bg-white/10 ${el.locked ? 'opacity-100 text-amber-500' : 'opacity-50 hover:opacity-100'} ${sel && !el.locked ? 'text-white' : !el.locked ? 'text-[var(--studio-muted)]' : ''}`}
                  title={tr('Lock / unlock')} aria-label={tr('Lock / unlock')} aria-pressed={!!el.locked}
                >{el.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}</button>
                <button
                  data-testid="layer-delete"
                  onClick={(e) => { e.stopPropagation(); removeElement(el.id); }}
                  className={`${rowActions} p-1 rounded hover:bg-white/10 ${sel ? 'text-white' : 'text-[var(--studio-muted)]'}`}
                  title={tr('Delete')} aria-label={tr('Delete')}
                ><Trash2 className="h-3 w-3" /></button>
              </div>
            );
          })}
          {layers.length === 0 && <div className="text-xs text-[var(--studio-muted)] text-center py-6">{tr('No elements. Add one from the top bar.')}</div>}
        </div>
      </ScrollArea>
    </div>
  );
};
