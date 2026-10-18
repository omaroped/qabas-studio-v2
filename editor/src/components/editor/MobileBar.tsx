'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Type, TextCursorInput, Palette as PaletteIcon, AlignRight, AlignCenter, AlignLeft, AlignJustify, Layers, Lock, Unlock,
  MoreHorizontal, ImagePlus, Crop, Droplet, Plus, Download, Paintbrush, ArrowUpToLine, ArrowUp, ArrowDown, ArrowDownToLine, Minus,
} from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { AnyElement, ImageElement, Post, TextAlign, TextElement } from '@/lib/editor/types';
import { useSheet, SheetId } from '@/lib/editor/touchUi';
import { useRecents } from '@/lib/editor/recents';
import { fileToImageSrc } from '@/lib/editor/imageUpload';
import { assetUrl } from '@/lib/hosted/assets';
import { toast } from '@/hooks/use-toast';
import { useT, tr } from '@/lib/i18n';
import { Slider } from '@/components/ui/slider';
import { BottomSheet } from './BottomSheet';
import { FontPicker } from './FontPicker';
import { Inspector } from './Inspector';
import { ColorPicker } from './controls/ColorPicker';
import { PostsPanel, StylesPanel, PresetsPanel, RenderPanel } from './LeftDock';
import { LayersPanel } from './LayersPanel';
import { PhoneMenu, newElement, exportWithToast } from './TopBar';

const ContentPanel = dynamic(() => import('./ContentPanel').then((m) => m.ContentPanel));

const TEXT_TYPES = new Set<AnyElement['type']>(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
const isText = (el: AnyElement | null): el is TextElement => !!el && TEXT_TYPES.has(el.type);
const isImage = (el: AnyElement | null): el is ImageElement => !!el && el.type === 'image';

/** Slider edits: every move shows live, the whole slide is one undo step. */
function useLiveEdit() {
  const pre = useRef<Post | null>(null);
  const change = (id: string, patch: Partial<AnyElement>) => {
    const s = useEditorStore.getState();
    if (!pre.current) pre.current = s.currentPost();
    s.updateElement(id, patch, { skipHistory: true });
  };
  const commit = () => {
    if (pre.current) useEditorStore.getState().commitDrag(pre.current);
    pre.current = null;
  };
  return { change, commit };
}

/** Add a picked photo as a new image element (or into the selected image when replacing). */
async function pickedImage(file: File | undefined, replaceId?: string) {
  if (!file) return;
  try {
    const src = await fileToImageSrc(file);
    const s = useEditorStore.getState();
    if (replaceId) { s.updateElement(replaceId, { src }); return; }
    const el = newElement('image');
    if (el) s.addElement({ ...el, src } as AnyElement);
  } catch (e) {
    console.error('Image upload failed:', e);
    toast({ title: tr('Upload failed'), description: (e as Error).message, variant: 'destructive' });
  }
}

type BarItem = { id: string; label: string; icon: React.ReactNode; onClick?: () => void; pressed?: boolean; fileFor?: string };

/** Phone (<768px): a bar at the bottom whose buttons follow the selection. */
export const MobileBar: React.FC = () => {
  const el = useEditorStore((s) => s.selectedElement());
  const toggleLock = useEditorStore((s) => s.toggleLock);
  const addElement = useEditorStore((s) => s.addElement);
  const open = useSheet((s) => s.open);
  const t = useT();
  const fileId = useId();
  const icon = (I: React.ElementType) => <I className="h-5 w-5" aria-hidden="true" />;
  const sheet = (id: SheetId, label: string, I: React.ElementType): BarItem => ({ id, label, icon: icon(I), onClick: () => open(id) });
  const lock = (e: AnyElement): BarItem => ({ id: 'lock', label: e.locked ? 'Unlock' : 'Lock', icon: icon(e.locked ? Lock : Unlock), onClick: () => toggleLock(e.id), pressed: !!e.locked });

  let kind: 'text' | 'image' | 'element' | 'none';
  let items: BarItem[];
  if (isText(el)) {
    kind = 'text';
    items = [sheet('font', 'Font', Type), sheet('size', 'Size', TextCursorInput), sheet('colour', 'Colour', PaletteIcon), sheet('align', 'Align', AlignCenter), sheet('layer', 'Layer', Layers), lock(el), sheet('more', 'More', MoreHorizontal)];
  } else if (isImage(el)) {
    kind = 'image';
    items = [sheet('replace', 'Replace', ImagePlus), sheet('fit', 'Fit', Crop), sheet('opacity', 'Opacity', Droplet), sheet('layer', 'Layer', Layers), lock(el), sheet('more', 'More', MoreHorizontal)];
  } else if (el) {
    kind = 'element';
    items = [sheet('opacity', 'Opacity', Droplet), sheet('layer', 'Layer', Layers), lock(el), sheet('more', 'More', MoreHorizontal)];
  } else {
    kind = 'none';
    items = [
      { id: 'add-text', label: 'Add text', icon: icon(Plus), onClick: () => { const p = newElement('paragraph'); if (p) addElement(p); } },
      { id: 'add-image', label: 'Add image', icon: icon(ImagePlus), fileFor: fileId },
      sheet('style', 'Style', Paintbrush),
      { id: 'export', label: 'Export', icon: icon(Download), onClick: () => { void exportWithToast(() => open('render')); } },
    ];
  }

  return (
    <nav className="studio-mobilebar" data-testid="mobile-bar" data-kind={kind} aria-label={t('Quick tools')}>
      {items.map((b) => b.fileFor ? (
        <label key={b.id} data-testid={`mbar-${b.id}`} htmlFor={b.fileFor} role="button" tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}>
          {b.icon}<span>{t(b.label)}</span>
        </label>
      ) : (
        <button key={b.id} data-testid={`mbar-${b.id}`} aria-pressed={b.pressed} onClick={b.onClick}>
          {b.icon}<span>{t(b.label)}</span>
        </button>
      ))}
      <input id={fileId} type="file" accept="image/*" hidden data-testid="mbar-image-input"
        onChange={(e) => { void pickedImage(e.target.files?.[0]); e.target.value = ''; }} />
    </nav>
  );
};

const TITLES: Record<SheetId, string> = {
  font: 'Font', size: 'Size', colour: 'Colour', align: 'Align', layer: 'Layer', more: 'Settings',
  replace: 'Replace image', fit: 'Fit', opacity: 'Opacity', style: 'Styles', menu: 'More',
  posts: 'Posts', layers: 'Layers', content: 'Content', presets: 'Looks', render: 'Check & export',
};
const TALL = new Set<SheetId>(['font', 'more', 'menu', 'posts', 'style', 'layers', 'content', 'presets', 'render', 'replace']);
const NEEDS_ELEMENT = new Set<SheetId>(['font', 'size', 'colour', 'align', 'layer', 'more', 'replace', 'fit', 'opacity']);

/** The open bottom sheet, if any. Element sheets close themselves when nothing is selected. */
export const MobileSheets: React.FC = () => {
  const sheet = useSheet((s) => s.sheet);
  const close = useSheet((s) => s.close);
  const el = useEditorStore((s) => s.selectedElement());
  const t = useT();
  const orphan = !!sheet && NEEDS_ELEMENT.has(sheet) && !el;
  useEffect(() => { if (orphan) close(); }, [orphan, close]);
  if (!sheet || orphan) return null;
  return (
    <BottomSheet title={t(TITLES[sheet])} onClose={close} tall={TALL.has(sheet)} testId={`sheet-${sheet}`}>
      <SheetBody id={sheet} el={el} />
    </BottomSheet>
  );
};

const SheetBody: React.FC<{ id: SheetId; el: AnyElement | null }> = ({ id, el }) => {
  switch (id) {
    case 'menu': return <PhoneMenu />;
    case 'posts': return <PostsPanel />;
    case 'style': return <StylesPanel />;
    case 'content': return <ContentPanel />;
    case 'presets': return <PresetsPanel />;
    case 'layers': return <LayersPanel />;
    case 'render': return <RenderPanel />;
    case 'more': return <div className="studio-sheet-inspector"><Inspector /></div>;
    case 'layer': return el ? <LayerSheet el={el} /> : null;
    case 'opacity': return el ? <OpacitySheet el={el} /> : null;
    case 'font': return isText(el) ? <FontSheet el={el} /> : null;
    case 'size': return isText(el) ? <SizeSheet el={el} /> : null;
    case 'colour': return isText(el) ? <ColourSheet el={el} /> : null;
    case 'align': return isText(el) ? <AlignSheet el={el} /> : null;
    case 'replace': return isImage(el) ? <ReplaceSheet el={el} /> : null;
    case 'fit': return isImage(el) ? <FitSheet el={el} /> : null;
    default: return null;
  }
};

const FontSheet: React.FC<{ el: TextElement }> = ({ el }) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  return <FontPicker value={el.fontFamily} onChange={(f) => updateElement(el.id, { fontFamily: f })} sample={el.text.slice(0, 40)} testId="sheet-font-picker" />;
};

const SizeSheet: React.FC<{ el: TextElement }> = ({ el }) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  const live = useLiveEdit();
  const t = useT();
  const set = (n: number) => updateElement(el.id, { fontSize: Math.max(8, Math.min(300, Math.round(n))), fontSizeAuto: false });
  return (
    <div className="studio-sheet-row">
      <button className="studio-seg" aria-label={t('Smaller')} data-testid="size-minus" onClick={() => set(el.fontSize - 2)}><Minus className="h-4 w-4" /></button>
      <Slider className="flex-1" min={8} max={300} step={1} value={[el.fontSize]} aria-label={t('Size')}
        onValueChange={([v]) => live.change(el.id, { fontSize: v, fontSizeAuto: false })} onValueCommit={live.commit} />
      <button className="studio-seg" aria-label={t('Bigger')} data-testid="size-plus" onClick={() => set(el.fontSize + 2)}><Plus className="h-4 w-4" /></button>
      <output data-testid="size-value" className="studio-sheet-value">{Math.round(el.fontSize)}</output>
    </div>
  );
};

/** Text colour or tashkeel colour: post colours and recent colours in reach of the thumb, the full picker for anything else. */
const ColourSheet: React.FC<{ el: TextElement }> = ({ el }) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  const palette = useEditorStore((s) => s.currentPost()?.palette);
  const recents = useRecents((s) => s.colors);
  const addColor = useRecents((s) => s.addColor);
  const [target, setTarget] = useState<'text' | 'tashkeel'>('text');
  const t = useT();
  const swatches = palette ? Array.from(new Set(Object.values(palette).filter((c): c is string => typeof c === 'string' && c.startsWith('#')))) : [];
  const recent = recents.filter((c) => !swatches.some((w) => w.toLowerCase() === c.toLowerCase())).slice(0, 8);
  const current = target === 'text' ? el.color : el.tashkeelColor;
  const pick = (c: string | undefined) => {
    updateElement(el.id, target === 'text' ? { color: c ?? el.color } : { tashkeelColor: c });
    if (c) addColor(c);
  };
  const swatch = (c: string, testId: string) => (
    <button key={testId} data-testid={testId} className="studio-swatch" aria-label={c} aria-pressed={!!current && current.toLowerCase() === c.toLowerCase()} style={{ background: c }} onClick={() => pick(c)} />
  );
  return (
    <div className="space-y-3">
      <div className="studio-sheet-row">
        <button data-testid="colour-target-text" className="studio-seg wide" aria-pressed={target === 'text'} onClick={() => setTarget('text')}>{t('Text')}</button>
        <button data-testid="colour-target-tashkeel" className="studio-seg wide" aria-pressed={target === 'tashkeel'} onClick={() => setTarget('tashkeel')}>{t('Tashkeel colour')}</button>
      </div>
      <div className="studio-sheet-row flex-wrap">
        {target === 'tashkeel' && (
          <button data-testid="tashkeel-same" className="studio-seg" aria-pressed={!el.tashkeelColor} onClick={() => pick(undefined)}>{t('Same as text')}</button>
        )}
        {swatches.map((c, i) => swatch(c, `colour-swatch-${i}`))}
        <ColorPicker testId="colour-sheet-picker" value={current ?? el.color} swatches={swatches} against={palette?.paper} onChange={(c) => pick(c)} />
      </div>
      {recent.length > 0 && (
        <div className="studio-sheet-row flex-wrap" aria-label={t('Recent colours')}>
          {recent.map((c, i) => swatch(c, `colour-recent-${i}`))}
        </div>
      )}
    </div>
  );
};

const AlignSheet: React.FC<{ el: TextElement }> = ({ el }) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  const t = useT();
  const opts: { v: TextAlign; label: string; I: React.ElementType }[] = [
    { v: 'right', label: 'Right', I: AlignRight }, { v: 'center', label: 'Centre', I: AlignCenter },
    { v: 'left', label: 'Left', I: AlignLeft }, { v: 'justify', label: 'Justify', I: AlignJustify },
  ];
  return (
    <div className="studio-sheet-row">
      {opts.map(({ v, label, I }) => (
        <button key={v} data-testid={`align-${v}`} className={`studio-seg wide ${el.textAlign === v ? 'on' : ''}`} aria-pressed={el.textAlign === v} onClick={() => updateElement(el.id, { textAlign: v })}>
          <I className="h-4 w-4" /><span>{t(label)}</span>
        </button>
      ))}
    </div>
  );
};

const LayerSheet: React.FC<{ el: AnyElement }> = ({ el }) => {
  const s = useEditorStore.getState();
  const t = useT();
  const opts: { id: string; label: string; I: React.ElementType; run: (id: string) => void }[] = [
    { id: 'front', label: 'Bring to front', I: ArrowUpToLine, run: s.bringToFront },
    { id: 'forward', label: 'Forward', I: ArrowUp, run: s.moveElementForward },
    { id: 'backward', label: 'Backward', I: ArrowDown, run: s.moveElementBackward },
    { id: 'back', label: 'Send to back', I: ArrowDownToLine, run: s.sendToBack },
  ];
  return (
    <div className="studio-sheet-grid">
      {opts.map(({ id, label, I, run }) => (
        <button key={id} data-testid={`layer-${id}`} className="studio-seg wide" onClick={() => run(el.id)}><I className="h-4 w-4" /><span>{t(label)}</span></button>
      ))}
    </div>
  );
};

const OpacitySheet: React.FC<{ el: AnyElement }> = ({ el }) => {
  const live = useLiveEdit();
  const t = useT();
  const pct = Math.round((el.opacity ?? 1) * 100);
  return (
    <div className="studio-sheet-row">
      <Slider className="flex-1" min={0} max={100} step={1} value={[pct]} aria-label={t('Opacity')}
        onValueChange={([v]) => live.change(el.id, { opacity: v / 100 })} onValueCommit={live.commit} />
      <output data-testid="opacity-value" className="studio-sheet-value">{pct}%</output>
    </div>
  );
};

const FitSheet: React.FC<{ el: ImageElement }> = ({ el }) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  const t = useT();
  return (
    <div className="space-y-3">
      <div className="studio-sheet-row">
        {(['cover', 'contain'] as const).map((f) => (
          <button key={f} data-testid={`fit-${f}`} className={`studio-seg wide ${el.fit === f ? 'on' : ''}`} aria-pressed={el.fit === f} onClick={() => updateElement(el.id, { fit: f })}>{t(f === 'cover' ? 'Cover' : 'Contain')}</button>
        ))}
      </div>
      <div className="studio-sheet-row">
        {(['top', 'center', 'bottom'] as const).map((p) => (
          <button key={p} className={`studio-seg wide ${el.objectPosition === p ? 'on' : ''}`} aria-pressed={el.objectPosition === p} onClick={() => updateElement(el.id, { objectPosition: p })}>{t(p === 'center' ? 'Centre' : p === 'top' ? 'Top' : 'Bottom')}</button>
        ))}
      </div>
    </div>
  );
};

type Photo = { id: string; fileName: string; label: string; url: string; category: string };

const ReplaceSheet: React.FC<{ el: ImageElement }> = ({ el }) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const t = useT();
  useEffect(() => {
    fetch('/api/photos')
      .then((r) => r.json())
      .then((d: { photos?: Photo[] }) => setPhotos(d.photos ?? []))
      .catch((err) => { console.error('Failed to load photos:', err); setPhotos([]); });
  }, []);
  return (
    <div className="space-y-3">
      <label className="studio-seg wide" data-testid="replace-upload">
        <ImagePlus className="h-4 w-4" /><span>{t('Upload a photo')}</span>
        <input type="file" accept="image/*" hidden onChange={(e) => { void pickedImage(e.target.files?.[0], el.id); e.target.value = ''; }} />
      </label>
      {photos === null ? <p className="text-xs text-[var(--studio-muted)]">{t('Loading…')}</p> : (
        <div className="studio-photo-grid">
          {photos.map((p) => (
            <button key={p.id} aria-label={p.label || p.fileName} aria-pressed={el.src === p.url} onClick={() => updateElement(el.id, { src: p.url })}>
              <img src={assetUrl(p.url)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
