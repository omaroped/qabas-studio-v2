'use client';

import React, { useEffect } from 'react';
import { useEditorStore, ensureBootstrap } from '@/lib/editor/store';
import { startAgentBridge } from '@/lib/editor/agent';
import { LeftRail } from './LeftRail';
import { PostsPanel, StylesPanel, PresetsPanel, RenderPanel, ProfileGrid } from './LeftDock';
import { LayersPanel } from './LayersPanel';
import { TopBar } from './TopBar';
import { Canvas } from './Canvas';
import { Inspector } from './Inspector';
import { ContextMenu } from './ContextMenu';
import { ShortcutsOverlay } from './ShortcutsOverlay';

export const Editor: React.FC = () => {
  useEffect(() => { ensureBootstrap().then(startAgentBridge); }, []);
  const leftDock = useEditorStore((s) => s.leftDock);
  const leftDockOpen = useEditorStore((s) => s.leftDockOpen);

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--studio-panel-bg)] text-[var(--foreground)]">
      <TopBar />
      <div className="flex-1 flex min-h-0">
        <LeftRail />
        {leftDockOpen && (
          <aside className="w-[260px] shrink-0 border-r border-[var(--studio-border)] bg-[var(--studio-panel-bg)] flex flex-col min-h-0 overflow-hidden">
            {leftDock === 'posts' && <PostsPanel />}
            {leftDock === 'styles' && <StylesPanel />}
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
    </div>
  );
};
