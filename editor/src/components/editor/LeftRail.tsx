'use client';

import React from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useEditorStore, LeftDock } from '@/lib/editor/store';
import { useT, useLang } from '@/lib/i18n';
import { HOSTED } from '@/lib/hosted/mode';
import { FileText, Palette, LayoutTemplate, Download, Layers, Keyboard, Quote, BookOpen, Library, History, Table2, MessageSquare, Component } from 'lucide-react';

const ALL_ITEMS: { id: LeftDock; icon: React.ReactNode; label: string }[] = [
  { id: 'posts', icon: <FileText className="h-4 w-4" />, label: 'Posts' },
  { id: 'styles', icon: <LayoutTemplate className="h-4 w-4" />, label: 'Styles' },
  { id: 'content', icon: <BookOpen className="h-4 w-4" />, label: 'Content' },
  { id: 'quotes', icon: <Quote className="h-4 w-4" />, label: 'Quotes' },
  { id: 'turath', icon: <Library className="h-4 w-4" />, label: 'Find a verse' },
  { id: 'template', icon: <Table2 className="h-4 w-4" />, label: 'Template fields' },
  { id: 'components', icon: <Component className="h-4 w-4" />, label: 'Components' },
  { id: 'presets', icon: <Palette className="h-4 w-4" />, label: 'Profile look (presets)' },
  { id: 'layers', icon: <Layers className="h-4 w-4" />, label: 'Layers' },
  { id: 'versions', icon: <History className="h-4 w-4" />, label: 'Versions' },
  { id: 'comments', icon: <MessageSquare className="h-4 w-4" />, label: 'Comments' },
  { id: 'render', icon: <Download className="h-4 w-4" />, label: 'Render' },
];
// the scholar quote collection and the Turath search (a server route with its cache) live on Omar's computer only
const ITEMS = HOSTED ? ALL_ITEMS.filter((i) => i.id !== 'quotes' && i.id !== 'turath' && i.id !== 'versions') : ALL_ITEMS;

export const LeftRail: React.FC = () => {
  const leftDockOpen = useEditorStore((s) => s.leftDockOpen);
  const leftDock = useEditorStore((s) => s.leftDock);
  const setLeftDock = useEditorStore((s) => s.setLeftDock);
  const toggleLeftDock = useEditorStore((s) => s.toggleLeftDock);
  const setShowShortcuts = useEditorStore((s) => s.setShowShortcuts);
  const t = useT();
  const side = useLang((st) => st.lang) === 'ar' ? 'left' : 'right';

  return (
    <TooltipProvider delayDuration={200}>
      <nav aria-label={t('Library')} className="studio-rail w-12 shrink-0 bg-[var(--studio-rail-bg)] flex flex-col items-center py-3 gap-1">
        {ITEMS.map((it) => (
          <Tooltip key={it.id}>
            <TooltipTrigger asChild>
              <button
                aria-label={t(it.label)}
                aria-pressed={leftDock === it.id && leftDockOpen}
                onClick={() => (leftDock === it.id ? toggleLeftDock() : setLeftDock(it.id))}
                className={`h-9 w-9 rounded-md flex items-center justify-center transition-colors ${leftDock === it.id && leftDockOpen ? 'bg-white/15 text-white' : 'text-[var(--studio-rail-fg)] hover:bg-white/10 hover:text-white'}`}
              >
                {it.icon}
              </button>
            </TooltipTrigger>
            <TooltipContent side={side}>{t(it.label)}</TooltipContent>
          </Tooltip>
        ))}
        <div className="flex-1" />
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              aria-label={t('Keyboard shortcuts (?)')}
              onClick={() => setShowShortcuts(true)}
              className="h-9 w-9 rounded-md flex items-center justify-center text-[var(--studio-rail-fg)] hover:bg-white/10 hover:text-white transition-colors"
            >
              <Keyboard className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side={side}>{t('Keyboard shortcuts (?)')}</TooltipContent>
        </Tooltip>
        <div className="pt-2">
          <div className="text-[8px] text-white/40 font-medium tracking-wider">QABAS</div>
        </div>
      </nav>
    </TooltipProvider>
  );
};
