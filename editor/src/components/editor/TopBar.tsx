'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Undo2, Redo2, ZoomIn, ZoomOut, Square, Maximize, RectangleHorizontal, RectangleVertical,
  Download, Plus, LayoutGrid, Eye, AlertTriangle, Keyboard,
} from 'lucide-react';
import { useEditorStore, ZoomMode } from '@/lib/editor/store';
import { FORMAT_DIMENSIONS, PostFormat, AnyElement } from '@/lib/editor/types';
import { verse, headline, paragraph, label, logo, footer, counter, rule, dots, seal, imageSlot } from '@/lib/editor/elements';
import { exportCurrentPost } from '@/lib/editor/renderPng';
import { QABadge } from './QAList';
import { SaveIndicator } from './SaveIndicator';
import { FeedbackButtons } from './FeedbackButtons';
import { toast } from '@/hooks/use-toast';

const FORMAT_ICONS: Record<PostFormat, React.ReactNode> = {
  feed: <RectangleVertical className="h-3.5 w-3.5" />,
  grid: <LayoutGrid className="h-3.5 w-3.5" />,
  square: <Square className="h-3.5 w-3.5" />,
  story: <RectangleHorizontal className="h-3.5 w-3.5" />,
  reel: <RectangleHorizontal className="h-3.5 w-3.5" />,
};

export const TopBar: React.FC = () => {
  const post = useEditorStore((s) => s.currentPost());
  const setFormat = useEditorStore((s) => s.setFormat);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const canUndo = useEditorStore((s) => s.canUndo());
  const canRedo = useEditorStore((s) => s.canRedo());
  const zoomMode = useEditorStore((s) => s.zoomMode);
  const setZoomMode = useEditorStore((s) => s.setZoomMode);
  const showSafeArea = useEditorStore((s) => s.showSafeArea);
  const setShowSafeArea = useEditorStore((s) => s.setShowSafeArea);
  const setShowShortcuts = useEditorStore((s) => s.setShowShortcuts);
  const addElement = useEditorStore((s) => s.addElement);
  const setLeftDock = useEditorStore((s) => s.setLeftDock);
  const exportScale = useEditorStore((s) => s.exportScale);
  const setExportScale = useEditorStore((s) => s.setExportScale);

  const [rendering, setRendering] = useState(false);

  const onAdd = (kind: AnyElement['type']) => {
    let el: AnyElement;
    switch (kind) {
      case 'verse': el = verse({ text: 'بَيْتٌ جَدِيدٌ', x: 50, y: 50, width: 70, height: 14 }); break;
      case 'headline': el = headline({ text: 'عُنْوَانٌ', x: 50, y: 30, width: 80, height: 12 }); break;
      case 'paragraph': el = paragraph({ text: 'نَصٌّ جَدِيدٌ.', x: 50, y: 50, width: 70, height: 20 }); break;
      case 'label': el = label({ text: 'LABEL', x: 50, y: 10, width: 40, height: 4 }); break;
      case 'logo': el = logo({ text: 'قَبَس', x: 88, y: 6 }); break;
      case 'footer': el = footer({ text: '@QABAS', x: 50, y: 95 }); break;
      case 'counter': el = counter({ text: '01 / 11', x: 14, y: 95 }); break;
      case 'rule': el = rule({ x: 50, y: 50, width: 60 }); break;
      case 'dots': el = dots({ x: 50, y: 95 }); break;
      case 'seal': el = seal({ text: 'قَبَس', x: 12, y: 92 }); break;
      case 'image': el = imageSlot({ x: 50, y: 50, width: 60, height: 40 }); break;
      default: return;
    }
    addElement(el);
  };

  const onRender = async () => {
    if (!post) return;
    setRendering(true);
    try {
      const r = await exportCurrentPost();
      if (!r.ok) {
        setLeftDock('render');
        toast({ title: 'Export blocked', description: `${r.issues.length} problem${r.issues.length > 1 ? 's' : ''} to fix first — see the list on the left.`, variant: 'destructive' });
      } else {
        toast({ title: 'Exported', description: `Saved ${r.fileName} to data/exports` });
      }
    } catch (e) {
      toast({ title: 'Export failed', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setRendering(false);
    }
  };

  return (
    <TooltipProvider delayDuration={300}>
      <header className="h-12 shrink-0 border-b border-[var(--studio-border)] bg-[var(--studio-panel-bg)] flex items-center justify-between px-3 gap-3">
        {/* Left: format switcher */}
        <div className="flex items-center gap-1">
          <span className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)] mr-2 hidden md:inline">Format</span>
          <div className="flex items-center bg-black/[0.04] rounded-md p-0.5">
            {(Object.keys(FORMAT_DIMENSIONS) as PostFormat[]).map((f) => (
              <Tooltip key={f}>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => setFormat(f)}
                    className={`h-7 px-2 rounded text-[11px] flex items-center gap-1.5 transition-colors ${post?.format === f ? 'bg-white shadow-sm text-black' : 'text-[var(--studio-muted)] hover:text-black'}`}
                  >
                    {FORMAT_ICONS[f]}
                    <span className="hidden lg:inline capitalize">{f}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{FORMAT_DIMENSIONS[f].label}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>

        {/* Center: add element */}
        <div className="flex items-center gap-2">
          <Select onValueChange={(v) => onAdd(v as AnyElement['type'])}>
            <SelectTrigger className="h-7 w-[130px] text-xs">
              <Plus className="h-3.5 w-3.5 mr-1" />
              <SelectValue placeholder="Add element" />
            </SelectTrigger>
            <SelectContent>
              {(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter', 'rule', 'dots', 'seal', 'image'] as AnyElement['type'][]).map((t) => (
                <SelectItem key={t} value={t}><span className="text-xs capitalize">{t}</span></SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Right: undo/redo, zoom, safe-area, render */}
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={undo} disabled={!canUndo}><Undo2 className="h-4 w-4" /></Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Undo (Ctrl+Z)</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={redo} disabled={!canRedo}><Redo2 className="h-4 w-4" /></Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Redo (Ctrl+Shift+Z)</TooltipContent>
          </Tooltip>

          <div className="w-px h-5 bg-[var(--studio-border)] mx-1" />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className={`h-8 w-8 ${showSafeArea ? 'bg-rose-50 text-rose-600' : ''}`} onClick={() => setShowSafeArea(!showSafeArea)}><Eye className="h-4 w-4" /></Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Toggle safe-area overlay</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setShowShortcuts(true)}><Keyboard className="h-4 w-4" /></Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Keyboard shortcuts (?)</TooltipContent>
          </Tooltip>

          <div className="flex items-center bg-black/[0.04] rounded-md p-0.5 ml-1">
            {(['fit', '50', '100'] as ZoomMode[]).map((z) => (
              <button key={z} onClick={() => setZoomMode(z)} className={`h-7 px-2 rounded text-[11px] ${zoomMode === z ? 'bg-white shadow-sm text-black' : 'text-[var(--studio-muted)] hover:text-black'}`}>
                {z === 'fit' ? 'Fit' : `${z}%`}
              </button>
            ))}
          </div>

          <div className="w-px h-5 bg-[var(--studio-border)] mx-1" />

          <FeedbackButtons />
          <SaveIndicator />
          <QABadge onClick={() => setLeftDock('render')} />
          <div className="flex items-center bg-black/[0.04] rounded-md p-0.5" title="Export size">
            {([1, 2] as const).map((k) => (
              <button key={k} data-testid={`export-scale-${k}`} onClick={() => setExportScale(k)}
                className={`h-7 px-2 rounded text-[11px] ${exportScale === k ? 'bg-white shadow-sm text-black' : 'text-[var(--studio-muted)] hover:text-black'}`}>
                {k === 1 ? '1080' : '2×'}
              </button>
            ))}
          </div>
          <Button data-testid="topbar-export" onClick={onRender} size="sm" className="h-8" disabled={rendering}>
            <Download className="h-3.5 w-3.5 mr-1.5" /> {rendering ? 'Rendering…' : 'Export PNG'}
          </Button>
        </div>
      </header>
    </TooltipProvider>
  );
};
