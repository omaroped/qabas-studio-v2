'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useEditorStore, ensureBootstrap } from '@/lib/editor/store';
import { DirectionProvider } from '@radix-ui/react-direction';
import { useLang, useT } from '@/lib/i18n';
import { useAssistant } from '@/lib/editor/agent/assistant';
import { adoptPairedAgent } from '@/lib/ai/settings';
import { LeftRail } from './LeftRail';
import { PostsPanel, StylesPanel, PresetsPanel, RenderPanel, ProfileGrid } from './LeftDock';
import { LayersPanel } from './LayersPanel';
import { VersionsPanel } from './VersionsPanel';
import { CommentsPanel } from './CommentsPanel';
import { usePalette } from '@/lib/editor/ui/palette';
import { TopBar } from './TopBar';
import { Canvas } from './Canvas';
import { Inspector } from './Inspector';
import { ContextMenu } from './ContextMenu';
import { ShortcutsOverlay } from './ShortcutsOverlay';
import { SaveRecovery } from './SaveIndicator';
import { HOSTED } from '@/lib/hosted/mode';
import { BrowserNotice } from './BrowserNotice';
import { MobileBar, MobileSheets } from './MobileBar';
import { useIsPhone, useSheet } from '@/lib/editor/ui/touchUi';
import { installBrowserApi } from '@/lib/hosted/browserApi';
import { FindReplace } from './FindReplace';
import { BottomSheet } from './BottomSheet';
import { StudioBrand } from './StudioBrand';
import { Welcome } from './Welcome';
import { Tips } from './Tips';
import { StyleGallery } from './StyleGallery';
import { welcomeDue, markWelcomed, useGallery } from '@/lib/editor/ui/firstRun';
import { LayoutTemplate, SlidersHorizontal, Frame, Loader2, RotateCcw } from 'lucide-react';

// Web edition: answer the studio's /api calls from browser storage before anything loads.
if (HOSTED && typeof window !== 'undefined') installBrowserApi();

const CommandPalette = dynamic(() => import('./CommandPalette').then((m) => m.CommandPalette));
const ContentPanel = dynamic(() => import('./ContentPanel').then((m) => m.ContentPanel));
const QuotesPanel = dynamic(() => import('./LeftDock').then((m) => m.QuotesPanel));
const PhotosPanel = dynamic(() => import('./PhotosPanel').then((m) => m.PhotosPanel));
const TurathPanel = dynamic(() => import('./TurathPanel').then((m) => m.TurathPanel));
const TemplatePanel = dynamic(() => import('./TemplatePanel').then((m) => m.TemplatePanel));
const ComponentsPanel = dynamic(() => import('./ComponentsPanel').then((m) => m.ComponentsPanel));
const AssistantPanel = dynamic(() => import('./AssistantPanel').then((m) => m.AssistantPanel));

export const Editor: React.FC = () => {
  const [startup, setStartup] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [welcome, setWelcome] = useState(welcomeDue);
  const leftDock = useEditorStore((s) => s.leftDock);
  const leftDockOpen = useEditorStore((s) => s.leftDockOpen);
  const workspacePanel = useEditorStore((s) => s.workspacePanel);
  const setWorkspacePanel = useEditorStore((s) => s.setWorkspacePanel);
  const focusMode = useEditorStore((s) => s.focusMode);
  const paletteOpen = usePalette((s) => s.open);
  const assistantOpen = useAssistant((s) => s.open);
  const setAssistantOpen = useAssistant((s) => s.setOpen);
  const lang = useLang((s) => s.lang);
  const t = useT();
  const phone = useIsPhone();
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const dockedAssistant = assistantOpen && !phone;

  const boot = async () => {
    try {
      await ensureBootstrap();
      // the AI-agent bridge talks to the local studio server; the web edition has none
      if (!HOSTED) { const { startAgentBridge } = await import('@/lib/editor/agent/agent'); startAgentBridge(); }
      setStartup('ready');
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); setStartup('error'); }
  };
  useEffect(() => { adoptPairedAgent(); void Promise.resolve().then(boot); }, []);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = dir; }, [lang, dir]);
  useEffect(() => { if (!phone) useSheet.getState().close(); }, [phone]); // sheets are phone-only
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); usePalette.getState().setOpen(!usePalette.getState().open);
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);

  // The welcome page covers the first moments of each visit; the studio keeps loading behind it.
  if (welcome) return (
    <Welcome onEnter={(gallery) => {
      markWelcomed(); setWelcome(false);
      if (gallery) { useEditorStore.getState().setLeftDock('styles'); useGallery.getState().setOpen(true); }
    }} />
  );

  if (startup !== 'ready') return (
    <main className="studio-startup" dir={dir} lang={lang} aria-busy={startup === 'loading'}>
      <div className="max-w-md space-y-4 text-center p-6">
        <div className="studio-startup-brand"><StudioBrand /></div>
        <h1 className="text-xl font-medium">{t(startup === 'loading' ? 'Opening your studio…' : 'Could not open your library')}</h1>
        {startup === 'loading' ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : <>
          <p role="alert" className="text-sm text-[var(--studio-muted)]">{error}</p>
          <p className="text-sm">{t(HOSTED ? 'Your designs are saved in this browser. Reload the page and try again; if it keeps failing, allow site storage for this page.' : 'Your saved files are safe. Check the studio server and try again.')}</p>
          <button data-testid="startup-retry" className="inline-flex items-center gap-2 rounded-md bg-[var(--qabas-ink)] px-4 py-2 text-white" onClick={() => { setStartup('loading'); void boot(); }}><RotateCcw className="h-4 w-4" />{t('Try again')}</button>
        </>}
      </div>
    </main>
  );

  return (
    <DirectionProvider dir={dir}>
      <div data-testid="studio-shell" dir={dir} lang={lang} className="studio-shell flex flex-col bg-[var(--studio-panel-bg)] text-[var(--foreground)]" data-panel={workspacePanel} data-focus={focusMode}>
        <TopBar />
        <SaveRecovery />
        <BrowserNotice />
        <nav className="studio-workspace-tabs" aria-label={t('Workspace')}>
          {([{ id: 'library', label: 'Studio tools', icon: LayoutTemplate }, { id: 'canvas', label: 'Canvas', icon: Frame }, { id: 'inspector', label: 'Settings', icon: SlidersHorizontal }] as const).map(({ id, label, icon: Icon }) => (
            <button key={id} data-testid={`workspace-${id}`} aria-pressed={workspacePanel === id} onClick={() => { setWorkspacePanel(id); if (id === 'library' && !leftDockOpen && !dockedAssistant) useEditorStore.getState().toggleLeftDock(); }}>
              <Icon aria-hidden="true" className="h-4 w-4" />{t(label)}
            </button>
          ))}
        </nav>
        <main className="studio-workspace flex-1 flex min-h-0 min-w-0" data-assistant={dockedAssistant} aria-label={t('Post editor')}>
          {!phone && <LeftRail />}
          {dockedAssistant ? (
            <aside className="studio-library studio-assistant-dock shrink-0 bg-[var(--studio-panel-bg)] flex flex-col min-h-0 overflow-hidden" aria-label={t('AI assistant')}>
              <AssistantPanel />
            </aside>
          ) : leftDockOpen && (
            <aside className="studio-library w-[260px] shrink-0 bg-[var(--studio-panel-bg)] flex flex-col min-h-0 overflow-hidden" aria-label={t('Library')}>
              {leftDock === 'posts' && <PostsPanel />}
              {leftDock === 'styles' && <StylesPanel />}
              {leftDock === 'content' && <ContentPanel />}
              {leftDock === 'quotes' && <QuotesPanel />}
              {leftDock === 'turath' && <TurathPanel />}
              {leftDock === 'photos' && <PhotosPanel />}
              {leftDock === 'template' && <TemplatePanel />}
              {leftDock === 'components' && <ComponentsPanel />}
              {leftDock === 'presets' && <PresetsPanel />}
              {leftDock === 'layers' && <LayersPanel />}
              {leftDock === 'render' && <RenderPanel />}
              {leftDock === 'versions' && <VersionsPanel />}
              {leftDock === 'comments' && <CommentsPanel />}
            </aside>
          )}
          <Canvas />
          <div className="studio-inspector flex min-h-0"><Inspector /></div>
        </main>
        {phone && <MobileBar />}
        {phone && <MobileSheets />}
        <ContextMenu />
        <ShortcutsOverlay />
        <FindReplace />
        <ProfileGrid />
        <StyleGallery />
        <Tips />
        {phone && assistantOpen && <BottomSheet title={t('AI assistant')} tall testId="assistant-sheet" onClose={() => setAssistantOpen(false)}><AssistantPanel mobile /></BottomSheet>}
        {paletteOpen && <CommandPalette />}
      </div>
    </DirectionProvider>
  );
};
