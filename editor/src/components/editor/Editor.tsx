'use client';

import React, { useEffect } from 'react';
import { useEditorStore, ensureBootstrap } from '@/lib/editor/store';
import { startAgentBridge } from '@/lib/editor/agent';
import { DirectionProvider } from '@radix-ui/react-direction';
import { useLang } from '@/lib/i18n';
import { LeftRail } from './LeftRail';
import { PostsPanel, StylesPanel, QuotesPanel, PresetsPanel, RenderPanel, ProfileGrid } from './LeftDock';
import { LayersPanel } from './LayersPanel';
import { ContentPanel } from './ContentPanel';
import { CommandPalette } from './CommandPalette';
import { TopBar } from './TopBar';
import { Canvas } from './Canvas';
import { Inspector } from './Inspector';
import { ContextMenu } from './ContextMenu';
import { ShortcutsOverlay } from './ShortcutsOverlay';
import { AssistantPanel } from './AssistantPanel';

export const Editor: React.FC = () => {
  useEffect(() => { ensureBootstrap().then(startAgentBridge); }, []);
  const leftDock = useEditorStore((s) => s.leftDock);
  const leftDockOpen = useEditorStore((s) => s.leftDockOpen);
  const lang = useLang((s) => s.lang);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  return (
    <DirectionProvider dir={dir}>
    {/* the interface mirrors in Arabic; the canvas itself is always dir="ltr" so the post never changes */}
    <div data-testid="studio-shell" dir={dir} lang={lang} className="h-screen w-screen flex flex-col bg-[var(--studio-panel-bg)] text-[var(--foreground)]">
      <TopBar />
      <div className="flex-1 flex min-h-0">
        <LeftRail />
        {leftDockOpen && (
          <aside className="w-[260px] shrink-0 border-e border-[var(--studio-border)] bg-[var(--studio-panel-bg)] flex flex-col min-h-0 overflow-hidden">
            {leftDock === 'posts' && <PostsPanel />}
            {leftDock === 'styles' && <StylesPanel />}
            {leftDock === 'content' && <ContentPanel />}
            {leftDock === 'quotes' && <QuotesPanel />}
            {leftDock === 'presets' && <PresetsPanel />}
            {leftDock === 'layers' && <LayersPanel />}
            {leftDock === 'render' && <RenderPanel />}
          </aside>
        )}
        <Canvas />
        <Inspector />
      </div>
      <ContextMenu />
      <ShortcutsOverlay />
      <ProfileGrid />
      <AssistantPanel />
      <CommandPalette />
    </div>
    </DirectionProvider>
  );
};
