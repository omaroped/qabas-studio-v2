'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Undo2, Redo2, Square, RectangleVertical, ChevronDown,
  Download, Plus, LayoutGrid, Eye,
  CircleUser, Smartphone, Film, Search, PanelLeftClose, MoreHorizontal,
  LayoutTemplate, Palette, Type, Layers, BookmarkCheck, ShieldCheck, GalleryHorizontalEnd, MessageSquarePlus,
} from 'lucide-react';
import { useComments } from '@/lib/editor/comments';
import { usePalette } from '@/lib/editor/ui/palette';
import { useEditorStore, ZoomMode } from '@/lib/editor/store';
import { FORMAT_DIMENSIONS, PostFormat, AnyElement } from '@/lib/editor/types';
import { verse, headline, paragraph, label, logo, footer, counter, rule, dots, seal, imageSlot } from '@/lib/editor/elements';
import { exportCurrentPost } from '@/lib/editor/export/renderPng';
import { isVideoFormat } from '@/lib/editor/export/videoSettings';
import { HOSTED } from '@/lib/hosted/mode';
import { QABadge } from './QAList';
import { SaveIndicator } from './SaveIndicator';
import { FeedbackButtons } from './FeedbackButtons';
import { AssistantButton } from './AssistantButton';
import { TopMenu } from './TopMenu';
import { StudioBrand } from './StudioBrand';
import { useT, tr, useLang, plural } from '@/lib/i18n';
import { toast } from '@/hooks/use-toast';
import { useIsPhone, useSheet, useCanvasZoom, SheetId } from '@/lib/editor/ui/touchUi';

const FORMAT_ICONS: Record<PostFormat, React.ReactNode> = {
  feed: <RectangleVertical className="h-3.5 w-3.5" />,
  grid: <LayoutGrid className="h-3.5 w-3.5" />,
  square: <Square className="h-3.5 w-3.5" />,
  story: <Smartphone className="h-3.5 w-3.5" />,
  reel: <Film className="h-3.5 w-3.5" />,
  avatar: <CircleUser className="h-3.5 w-3.5" />,
};

/** A new element of this kind, placed like the Add menu always did. */
export function newElement(kind: AnyElement['type']): AnyElement | null {
  switch (kind) {
    case 'verse': return verse({ text: 'بَيْتٌ جَدِيدٌ', x: 50, y: 50, width: 70, height: 14 });
    case 'headline': return headline({ text: 'عُنْوَانٌ', x: 50, y: 30, width: 80, height: 12 });
    case 'paragraph': return paragraph({ text: 'نَصٌّ جَدِيدٌ.', x: 50, y: 50, width: 70, height: 20 });
    case 'label': return label({ text: 'LABEL', x: 50, y: 10, width: 40, height: 4 });
    case 'logo': return logo({ text: 'قَبَس', x: 88, y: 6 });
    case 'footer': return footer({ text: '@QABAS', x: 50, y: 95 });
    case 'counter': return counter({ text: '01 / 11', x: 14, y: 95 });
    case 'rule': return rule({ x: 50, y: 50, width: 60 });
    case 'dots': return dots({ x: 50, y: 95 });
    case 'seal': return seal({ text: 'قَبَس', x: 12, y: 92 });
    case 'image': return imageSlot({ x: 50, y: 50, width: 60, height: 40 });
    default: return null;
  }
}

/** Export the current post with the usual toasts; onBlocked runs when the checker stops the export. */
async function exportWithToast(onBlocked: () => void) {
  try {
    const r = await exportCurrentPost();
    if (!r.ok) {
      onBlocked();
      toast({ title: tr('Export blocked'), description: plural('{n} problem(s) to fix first — see the list on the left.', r.issues.length), variant: 'destructive' });
    } else {
      toast({ title: tr('Exported'), description: tr(HOSTED ? 'Downloaded {file}' : 'Saved {file} to data/exports', { file: r.fileName }) });
    }
  } catch (e) {
    toast({ title: tr('Export failed'), description: (e as Error).message, variant: 'destructive' });
  }
}

export const TopBar: React.FC = () => {
  return useIsPhone() ? <PhoneTopBar /> : <DesktopTopBar />;
};

/** Keep the assistant and export visible alongside the title on phones. */
const PhoneTopBar: React.FC = () => {
  const post = useEditorStore((s) => s.currentPost());
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const canUndo = useEditorStore((s) => s.canUndo());
  const canRedo = useEditorStore((s) => s.canRedo());
  const openSheet = useSheet((s) => s.open);
  const [rendering, setRendering] = useState(false);
  const t = useT();
  const choosesFormat = !HOSTED && isVideoFormat(post?.format ?? '');
  const onExport = async () => {
    if (choosesFormat) { openSheet('render'); return; }
    setRendering(true);
    try { await exportWithToast(() => openSheet('render')); } finally { setRendering(false); }
  };
  return (
    <header className="studio-topbar studio-topbar-phone" data-testid="phone-topbar">
      <StudioBrand compact />
      <button className="studio-icon-btn" aria-label={t('Undo (Ctrl+Z)')} onClick={undo} disabled={!canUndo}><Undo2 className="h-5 w-5" /></button>
      <button className="studio-icon-btn" aria-label={t('Redo (Ctrl+Shift+Z)')} onClick={redo} disabled={!canRedo}><Redo2 className="h-5 w-5" /></button>
      <h1 className="studio-phone-title" dir="auto" title={post?.title}>{post?.title || t('Untitled')}</h1>
      <AssistantButton />
      <button className="studio-icon-btn" data-testid="phone-more" aria-label={t('More')} onClick={() => openSheet('menu')}><MoreHorizontal className="h-5 w-5" /></button>
      <Button data-testid="topbar-export" onClick={onExport} size="sm" className="h-11 shrink-0" disabled={rendering || !post} aria-haspopup={choosesFormat ? 'dialog' : undefined}>
        <Download aria-hidden="true" className="h-4 w-4 me-1.5" /> {rendering ? t('Rendering…') : t('Export')}
      </Button>
    </header>
  );
};

/** Format, add, library panels, view and language for the phone "More" sheet. */
export const PhoneMenu: React.FC = () => {
  const post = useEditorStore((s) => s.currentPost());
  const setFormat = useEditorStore((s) => s.setFormat);
  const addElement = useEditorStore((s) => s.addElement);
  const zoomMode = useEditorStore((s) => s.zoomMode);
  const setZoomMode = useEditorStore((s) => s.setZoomMode);
  const showSafeArea = useEditorStore((s) => s.showSafeArea);
  const setShowSafeArea = useEditorStore((s) => s.setShowSafeArea);
  const exportScale = useEditorStore((s) => s.exportScale);
  const setExportScale = useEditorStore((s) => s.setExportScale);
  const openSheet = useSheet((s) => s.open);
  const close = useSheet((s) => s.close);
  const t = useT();
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  const seg = (on: boolean) => `studio-seg ${on ? 'on' : ''}`;
  const panels: { id: SheetId; label: string; icon: React.ReactNode }[] = [
    { id: 'posts', label: 'Posts', icon: <LayoutTemplate className="h-4 w-4" /> },
    { id: 'style', label: 'Layouts', icon: <Palette className="h-4 w-4" /> },
    { id: 'content', label: 'Content', icon: <Type className="h-4 w-4" /> },
    { id: 'presets', label: 'Colours', icon: <BookmarkCheck className="h-4 w-4" /> },
    { id: 'layers', label: 'Layers', icon: <Layers className="h-4 w-4" /> },
    { id: 'render', label: 'Check & export', icon: <ShieldCheck className="h-4 w-4" /> },
  ];
  return (
    <div className="studio-phone-menu" data-testid="phone-menu">
      <div className="studio-menu-grid">
        {panels.map((p) => (
          <button key={p.id} data-testid={`menu-${p.id}`} onClick={() => openSheet(p.id)}>{p.icon}<span>{t(p.label)}</span></button>
        ))}
      </div>
      <div className="studio-menu-row stacked" data-testid="menu-format-row"><span>{t('Format')}</span>
        <div className="studio-segs studio-format-segs">
          {(Object.keys(FORMAT_DIMENSIONS) as PostFormat[]).map((f) => (
            <button key={f} aria-label={t(FORMAT_DIMENSIONS[f].label)} aria-pressed={post?.format === f} data-testid={`menu-format-${f}`} className={seg(post?.format === f)} onClick={() => setFormat(f)}>{FORMAT_ICONS[f]}</button>
          ))}
        </div>
      </div>
      <div className="studio-menu-row"><span>{t('Add')}</span>
        <Select onValueChange={(v) => { const el = newElement(v as AnyElement['type']); if (el) { addElement(el); close(); } }}>
          <SelectTrigger aria-label={t('Add element')} data-testid="menu-add-element" className="h-9 w-40 text-xs"><SelectValue placeholder={t('Add element')} /></SelectTrigger>
          <SelectContent>
            {ADD_KINDS.map((k) => (
              <SelectItem key={k} value={k}><span className="text-xs capitalize">{t(k)}</span></SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="studio-menu-row"><span>{t('Zoom')}</span>
        <div className="studio-segs">
          {(['fit', '50', '100'] as ZoomMode[]).map((z) => (
            <button key={z} aria-pressed={zoomMode === z} className={seg(zoomMode === z)} onClick={() => { setZoomMode(z); useCanvasZoom.getState().setScale(null); }}>{z === 'fit' ? t('Fit') : `${z}%`}</button>
          ))}
        </div>
      </div>
      <div className="studio-menu-row"><span>{t('Export size')}</span>
        <div className="studio-segs">
          {([1, 2] as const).map((k) => (
            <button key={k} aria-pressed={exportScale === k} title={t(k === 1 ? 'Export 1080 px wide' : 'Export 2160 px wide (sharper text)')} className={seg(exportScale === k)} onClick={() => setExportScale(k)}>{k === 1 ? '1080' : '2160'}</button>
          ))}
        </div>
      </div>
      <div className="studio-menu-row"><span>{t('Toggle safe-area overlay')}</span>
        <button aria-pressed={showSafeArea} className={seg(showSafeArea)} onClick={() => setShowSafeArea(!showSafeArea)}><Eye className="h-4 w-4" /></button>
      </div>
      <div className="studio-menu-row"><span>{t('Interface language')}</span>
        <div className="studio-segs">
          {(['en', 'ar'] as const).map((l) => (
            <button key={l} data-testid={`menu-lang-${l}`} aria-pressed={lang === l} className={seg(lang === l)} onClick={() => setLang(l)}>{l === 'en' ? 'EN' : 'ع'}</button>
          ))}
        </div>
      </div>
      <div className="studio-menu-row"><SaveIndicator /><QABadge onClick={() => openSheet('render')} /></div>
      <div className="studio-menu-row"><FeedbackButtons /></div>
    </div>
  );
};

const DesktopTopBar: React.FC = () => {
  const focusMode = useEditorStore((s) => s.focusMode);
  const toggleFocusMode = useEditorStore((s) => s.toggleFocusMode);
  const post = useEditorStore((s) => s.currentPost());
  const commentTool = useComments((s) => s.tool);
  const setFormat = useEditorStore((s) => s.setFormat);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const canUndo = useEditorStore((s) => s.canUndo());
  const canRedo = useEditorStore((s) => s.canRedo());
  const zoomMode = useEditorStore((s) => s.zoomMode);
  const setZoomMode = useEditorStore((s) => s.setZoomMode);
  const showSafeArea = useEditorStore((s) => s.showSafeArea);
  const setShowSafeArea = useEditorStore((s) => s.setShowSafeArea);
  const addElement = useEditorStore((s) => s.addElement);
  const setLeftDock = useEditorStore((s) => s.setLeftDock);
  const exportScale = useEditorStore((s) => s.exportScale);
  const setExportScale = useEditorStore((s) => s.setExportScale);

  const [rendering, setRendering] = useState(false);
  const t = useT();
  const tt = t;
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);

  const onAdd = (kind: AnyElement['type']) => {
    const el = newElement(kind);
    if (el) addElement(el);
  };

  const onRender = async () => {
    if (!post) return;
    setRendering(true);
    await exportWithToast(() => setLeftDock('render'));
    setRendering(false);
  };

  const fmt = post?.format ?? 'feed';
  const seg = (on: boolean) => `studio-pop-seg${on ? ' is-on' : ''}`;
  const iconBtn = (label: string, onClick: () => void, icon: React.ReactNode, disabled = false) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={label} onClick={onClick} disabled={disabled}>{icon}</Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );

  // One row of few, named controls: what the post is (format), what to put on it (add, comment), then history and
  // view, then where it stands and how to get it out. Everything rare sits in the "More" menu.
  return (
    <TooltipProvider delayDuration={300}>
      <header className="studio-topbar">
        <StudioBrand corner />
        <div className="studio-formats flex items-center gap-1">
          <TopMenu testId="format-menu" label={t('Format')} button={<>{FORMAT_ICONS[fmt]}<span>{t(FORMAT_DIMENSIONS[fmt].label)}</span><ChevronDown aria-hidden="true" className="h-3 w-3 opacity-60" /></>}>
            {(close) => (Object.keys(FORMAT_DIMENSIONS) as PostFormat[]).map((f) => (
              <button key={f} data-testid={`format-${f}`} aria-pressed={fmt === f} className="studio-pop-item" onClick={() => { setFormat(f); close(); }}>
                {FORMAT_ICONS[f]}<span>{t(FORMAT_DIMENSIONS[f].label)}</span><small dir="ltr">{FORMAT_DIMENSIONS[f].w}×{FORMAT_DIMENSIONS[f].h}</small>
              </button>
            ))}
          </TopMenu>
          <TopMenu testId="add-menu" label={t('Add element')} button={<><Plus aria-hidden="true" className="h-3.5 w-3.5" /><span>{t('Add')}</span><ChevronDown aria-hidden="true" className="h-3 w-3 opacity-60" /></>}>
            {(close) => (
              <>
                <button data-testid="add-slide" className="studio-pop-item" disabled={!post} title={t('Add a slide after this one (same style and format) — makes a carousel')}
                  onClick={() => { useEditorStore.getState().addSlide(); close(); }}>
                  <GalleryHorizontalEnd aria-hidden="true" className="h-3.5 w-3.5" /><span>{t('Add slide')}</span>
                </button>
                <div className="studio-pop-sep" />
                <div className="studio-pop-grid">
                  {ADD_KINDS.map((k) => (
                    <button key={k} data-testid={`add-${k}`} className="studio-pop-item" onClick={() => { onAdd(k); close(); }}><span className="capitalize">{tt(k)}</span></button>
                  ))}
                </div>
              </>
            )}
          </TopMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button data-testid="comment-tool" aria-label={t('Comment')} aria-pressed={commentTool} variant={commentTool ? 'default' : 'ghost'} size="icon" className="h-8 w-8"
                disabled={!post} onClick={() => useComments.getState().setTool(!commentTool)}><MessageSquarePlus className="h-4 w-4" /></Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t('Comment (C): click the post to pin a note')}</TooltipContent>
          </Tooltip>
        </div>

        <div className="studio-tools flex items-center gap-1">
          {iconBtn(t('Undo (Ctrl+Z)'), undo, <Undo2 className="h-4 w-4" />, !canUndo)}
          {iconBtn(t('Redo (Ctrl+Shift+Z)'), redo, <Redo2 className="h-4 w-4" />, !canRedo)}
          <TopMenu testId="zoom-menu" label={t('Zoom')} button={<><span>{zoomMode === 'fit' ? t('Fit') : `${zoomMode}%`}</span><ChevronDown aria-hidden="true" className="h-3 w-3 opacity-60" /></>}>
            {(close) => (['fit', '50', '100'] as ZoomMode[]).map((z) => (
              <button key={z} aria-pressed={zoomMode === z} className="studio-pop-item" onClick={() => { setZoomMode(z); useCanvasZoom.getState().setScale(null); close(); }}>
                <span>{z === 'fit' ? t('Fit') : `${z}%`}</span>
              </button>
            ))}
          </TopMenu>
          {iconBtn(t('Find anything (Ctrl+K)'), () => usePalette.getState().setOpen(true), <Search className="h-4 w-4" />)}
          <TopMenu testId="topbar-more" label={t('More')} place="below-end" buttonClassName="studio-menu-btn studio-menu-icon" button={<MoreHorizontal aria-hidden="true" className="h-4 w-4" />}>
            {(close) => (
              <>
                <button data-testid="focus-mode" aria-pressed={focusMode} className="studio-pop-item" onClick={() => { toggleFocusMode(); close(); }}>
                  <PanelLeftClose aria-hidden="true" className="h-3.5 w-3.5" /><span>{t('Focus on canvas')}</span>
                </button>
                <button aria-pressed={showSafeArea} className="studio-pop-item" onClick={() => setShowSafeArea(!showSafeArea)}>
                  <Eye aria-hidden="true" className="h-3.5 w-3.5" /><span>{t('Toggle safe-area overlay')}</span>
                </button>
                <div className="studio-pop-sep" />
                <div className="studio-pop-row"><span>{t('Interface language')}</span>
                  <div className="studio-pop-segs">
                    {(['ar', 'en'] as const).map((l) => (
                      <button key={l} data-testid={`lang-${l}`} aria-label={l === 'en' ? 'English' : 'العربية'} aria-pressed={lang === l} onClick={() => setLang(l)} className={seg(lang === l)}>
                        {l === 'en' ? 'English' : 'العربية'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="studio-pop-row"><span>{t('Export size')}</span>
                  <div className="studio-pop-segs">
                    {([1, 2] as const).map((k) => (
                      <button key={k} data-testid={`export-scale-${k}`} aria-pressed={exportScale === k} title={t(k === 1 ? 'Export 1080 px wide' : 'Export 2160 px wide (sharper text)')} onClick={() => setExportScale(k)} className={seg(exportScale === k)}>
                        {k === 1 ? '1080' : '2160'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="studio-pop-row"><span>{t('Rate this post')}</span><FeedbackButtons inline /></div>
              </>
            )}
          </TopMenu>
        </div>
        <div className="studio-status flex items-center gap-2">
          <SaveIndicator />
          <QABadge onClick={() => setLeftDock('render')} />
          <Button data-testid="topbar-export" onClick={onRender} size="sm" className="h-8" disabled={rendering || !post}>
            <Download className="h-3.5 w-3.5 me-1.5" /> {rendering ? t('Rendering…') : exportScale === 2 ? t('Export PNG 2160') : t('Export PNG')}
          </Button>
        </div>
      </header>
    </TooltipProvider>
  );
};
/** Element kinds the Add menu offers (phone menu and desktop top bar). */
const ADD_KINDS: AnyElement['type'][] = ['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter', 'rule', 'dots', 'seal', 'image'];

