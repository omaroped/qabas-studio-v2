'use client';

import { tr } from '@/lib/i18n';
import React from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { useEditorStore } from '@/lib/editor/store';
import { AnyElement } from '@/lib/editor/types';
import {
  Lock, Unlock, Eye, EyeOff, Copy, Trash2, ArrowUp, ArrowDown,
  Type, Image as ImageIcon, Minus, MoreHorizontal, Circle,
} from 'lucide-react';

const TYPE_ICON: Record<string, React.ReactNode> = {
  verse: <Type className="h-3.5 w-3.5" />,
  headline: <Type className="h-3.5 w-3.5" />,
  paragraph: <Type className="h-3.5 w-3.5" />,
  label: <Type className="h-3 w-3.5" />,
  logo: <Circle className="h-3.5 w-3.5" />,
  footer: <Type className="h-3 w-3.5" />,
  counter: <Type className="h-3 w-3.5" />,
  rule: <Minus className="h-3.5 w-3.5" />,
  dots: <MoreHorizontal className="h-3.5 w-3.5" />,
  seal: <Circle className="h-3.5 w-3.5" />,
  image: <ImageIcon className="h-3.5 w-3.5" />,
};

function elementLabel(el: AnyElement): string {
  const t = (el as any).text || '';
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

  if (!post) return <div className="p-4 text-xs text-[var(--studio-muted)]">{tr('No post selected.')}</div>;

  // Top of list = front (highest zIndex). Render in reverse order.
  const layers = [...post.elements].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <div className="h-full flex flex-col">
      <div className="px-3 py-2.5 border-b border-[var(--studio-border)] flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold">{tr('Layers')}</div>
          <div className="text-[10px] text-[var(--studio-muted)]">{post.elements.length} element(s) · top = front</div>
        </div>
      </div>
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-2 space-y-1">
          {layers.map((el) => {
            const sel = selectedElementId === el.id;
            return (
              <div
                key={el.id}
                className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-md cursor-pointer ${sel ? 'bg-black text-white' : 'hover:bg-black/[0.04]'} ${el.hidden ? 'opacity-50' : ''}`}
                onClick={() => selectElement(el.id)}
              >
                <span className={sel ? 'text-white' : 'text-[var(--studio-muted)]'}>{TYPE_ICON[el.type] || <Type className="h-3.5 w-3.5" />}</span>
                <span className={`flex-1 truncate text-xs ${sel ? 'text-white' : 'text-neutral-800'}`} dir="rtl">{elementLabel(el)}</span>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => { e.stopPropagation(); moveElementForward(el.id); }}
                    className={`p-1 rounded hover:bg-white/10 ${sel ? 'text-white' : 'text-[var(--studio-muted)]'}`}
                    title={tr('Forward')}
                  ><ArrowUp className="h-3 w-3" /></button>
                  <button
                    onClick={(e) => { e.stopPropagation(); moveElementBackward(el.id); }}
                    className={`p-1 rounded hover:bg-white/10 ${sel ? 'text-white' : 'text-[var(--studio-muted)]'}`}
                    title={tr('Backward')}
                  ><ArrowDown className="h-3 w-3" /></button>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); duplicateElement(el.id); }}
                  className={`p-1 rounded hover:bg-white/10 opacity-0 group-hover:opacity-100 ${sel ? 'text-white' : 'text-[var(--studio-muted)]'}`}
                  title={tr('Duplicate')}
                ><Copy className="h-3 w-3" /></button>
                <button
                  onClick={(e) => { e.stopPropagation(); toggleHidden(el.id); }}
                  className={`p-1 rounded hover:bg-white/10 ${el.hidden ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} ${sel ? 'text-white' : 'text-[var(--studio-muted)]'}`}
                  title={el.hidden ? 'Show' : 'Hide'}
                >{el.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}</button>
                <button
                  onClick={(e) => { e.stopPropagation(); toggleLock(el.id); }}
                  className={`p-1 rounded hover:bg-white/10 ${el.locked ? 'opacity-100 text-amber-500' : 'opacity-0 group-hover:opacity-100'} ${sel && !el.locked ? 'text-white' : ''}`}
                  title={el.locked ? 'Unlock' : 'Lock'}
                >{el.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}</button>
                <button
                  onClick={(e) => { e.stopPropagation(); removeElement(el.id); }}
                  className={`p-1 rounded hover:bg-white/10 opacity-0 group-hover:opacity-100 ${sel ? 'text-white' : 'text-[var(--studio-muted)]'}`}
                  title={tr('Delete')}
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
