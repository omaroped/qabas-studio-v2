'use client';

import React from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useEditorStore, LeftDock } from '@/lib/editor/store';
import { useT } from '@/lib/i18n';
import { useAssistant } from '@/lib/editor/agent/assistant';
import { AssistantButton } from './AssistantButton';
import { HOSTED } from '@/lib/hosted/mode';
import { FileText, Palette, LayoutTemplate, Download, Layers, Keyboard, Quote, BookOpen, Library, History, Table2, MessageSquare, Component } from 'lucide-react';

type RailItem = { id: LeftDock; icon: React.ComponentType<{ className?: string }>; label: string; short?: string };

// Tools people reach for on every post: big, named, in the order of the work (pick a post, its layout and colours,
// its words, then arrange and export). `short` is the name under the icon; `label` the full name (tooltip, screen readers).
const MAIN_GROUPS: RailItem[][] = [
  [
    { id: 'posts', icon: FileText, label: 'Posts' },
    { id: 'styles', icon: LayoutTemplate, label: 'Layouts' },
    { id: 'presets', icon: Palette, label: 'Colours, fonts & logo', short: 'Colours' },
  ],
  [
    { id: 'content', icon: BookOpen, label: 'Content', short: 'Texts' },
    { id: 'quotes', icon: Quote, label: 'Quotes' },
    { id: 'turath', icon: Library, label: 'Find a verse', short: 'Verses' },
  ],
  [
    { id: 'layers', icon: Layers, label: 'Layers' },
    { id: 'render', icon: Download, label: 'Check & export', short: 'Export' },
  ],
];
// Tools most posts never need: small, at the bottom, still one click away.
const MORE: RailItem[] = [
  { id: 'components', icon: Component, label: 'Components' },
  { id: 'template', icon: Table2, label: 'Template fields' },
  { id: 'versions', icon: History, label: 'Versions' },
  { id: 'comments', icon: MessageSquare, label: 'Comments' },
];
// the scholar quote collection and the Turath search (a server route with its cache) live on Omar's computer only
const LOCAL_ONLY: LeftDock[] = ['quotes', 'turath'];
const keep = (it: RailItem) => !HOSTED || !LOCAL_ONLY.includes(it.id);

export const LeftRail: React.FC = () => {
  const leftDockOpen = useEditorStore((s) => s.leftDockOpen);
  const leftDock = useEditorStore((s) => s.leftDock);
  const setLeftDock = useEditorStore((s) => s.setLeftDock);
  const toggleLeftDock = useEditorStore((s) => s.toggleLeftDock);
  const setShowShortcuts = useEditorStore((s) => s.setShowShortcuts);
  const t = useT();
  const assistantOpen = useAssistant((s) => s.open);
  const setAssistantOpen = useAssistant((s) => s.setOpen);

  const open = (id: LeftDock) => {
    if (assistantOpen) { setAssistantOpen(false); setLeftDock(id); }
    else if (leftDock === id) toggleLeftDock();
    else setLeftDock(id);
  };
  const button = (it: RailItem, small: boolean) => {
    const Icon = it.icon;
    return (
      <Tooltip key={it.id}>
        <TooltipTrigger asChild>
          <button
            aria-label={t(it.label)}
            aria-pressed={!assistantOpen && leftDock === it.id && leftDockOpen}
            onClick={() => open(it.id)}
            className={small ? 'studio-rail-mini' : 'studio-rail-item'}
          >
            <Icon aria-hidden="true" className={small ? 'h-4 w-4' : 'h-5 w-5'} />
            {!small && <span aria-hidden="true">{t(it.short ?? it.label)}</span>}
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">{t(it.label)}</TooltipContent>
      </Tooltip>
    );
  };

  return (
    <TooltipProvider delayDuration={200}>
      <nav aria-label={t('Studio tools')} className="studio-rail shrink-0 bg-[var(--studio-rail-bg)] flex flex-col items-center">
        <AssistantButton rail />
        {MAIN_GROUPS.map((group, i) => (
          <div key={i} role="group" className="studio-rail-group">{group.filter(keep).map((it) => button(it, false))}</div>
        ))}
        <div className="flex-1" />
        <div role="group" aria-label={t('More tools')} className="studio-rail-more">
          {MORE.map((it) => button(it, true))}
          <Tooltip>
            <TooltipTrigger asChild>
              <button aria-label={t('Keyboard shortcuts (?)')} onClick={() => setShowShortcuts(true)} className="studio-rail-mini">
                <Keyboard aria-hidden="true" className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">{t('Keyboard shortcuts (?)')}</TooltipContent>
          </Tooltip>
        </div>
      </nav>
    </TooltipProvider>
  );
};
