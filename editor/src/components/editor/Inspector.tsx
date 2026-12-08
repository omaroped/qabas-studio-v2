'use client';

import { resolveToken, tokenOwner } from '@/lib/editor/colorTokens';

import React, { useState } from 'react';
import {
  Collapsible, CollapsibleTrigger, CollapsibleContent,
} from '@/components/ui/collapsible';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { ChevronDown, Type, Move, SlidersHorizontal, Tag, Rows3, Puzzle, MousePointerClick, FileImage, Palette as PaletteIcon, Paintbrush, Grip, Droplet, LayoutTemplate, RotateCcw, Copy, Trash2, ArrowUp, ArrowDown, ChevronsUpDown, AlertTriangle, Lock, Unlock, Eye, EyeOff, FlipHorizontal, FlipVertical } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { isFlippable } from '@/lib/editor/canvas/flip';
import { FontPicker } from './FontPicker';
import { SlotField } from './SlotField';
import { QAList } from './QAList';
import { TextEffectsSection, TashkeelColourRows, SubCard, TASHKEEL_RE } from './TextEffectsSection';
import { styleById, STYLE_PRESETS } from '@/lib/styles/presets';
import { TEXTURES } from '@/lib/styles/textures';
import { PROFILE_PRESETS, presetById } from '@/lib/styles/profilePresets';
import { tr, useLang } from '@/lib/i18n';
import { STYLE_AR } from '@/lib/styles/presets';
import { FORMAT_DIMENSIONS, AnyElement, TextElement, ImageElement, RuleElement, DotsElement, SealElement, ElementRole, PostFormat, TextAlign, TextWrap, BaytLayout, Post } from '@/lib/editor/types';
import { heroOf, scaleRoleOf, stepSize, ROLE_STEPS, ROLE_NAME } from '@/lib/editor/text/typeScale';
import { effectiveWrap } from '@/lib/editor/text/textLines';
import { assetUrl } from '@/lib/hosted/assets';
import { fileToImageSrc } from '@/lib/editor/canvas/imageUpload';
import { toast } from '@/hooks/use-toast';
import { ScrubNumber } from './controls/ScrubNumber';
import { ColorPicker } from './controls/ColorPicker';
import { ImageFiltersSection } from './ImageFiltersSection';
import { StackControls } from './StackControls';
import { TokenControls } from './TokenControls';
import { ComponentControls } from './ComponentControls';
import { useElementGesture, Gesture } from './controls/useElementGesture';

// which inspector sections you opened or closed, remembered in this browser
const SECTIONS_KEY = 'qabas-inspector-sections';
function readSections(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(SECTIONS_KEY) || '{}');
  } catch (err) {
    console.warn('Inspector sections: saved state unreadable, using defaults', err);
    return {};
  }
}

/** Which kind of setting a section holds: 'main' is what you came to change (the selection's own look, shown first and
 *  marked), 'place' where it sits, 'more' rarely needed settings (quieter, lower down). */
export type SectionGroup = 'main' | 'place' | 'more';

/** A folding inspector section. `title` is its key (remembered open state, test ids); `label` is what people read. */
function Section({ title, label, icon: Icon, group = 'main', children, defaultOpen = true }: {
  title: string; label?: string; icon?: React.ComponentType<{ className?: string }>; group?: SectionGroup; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpenState] = useState(() => readSections()[title] ?? defaultOpen);
  const setOpen = (o: boolean) => {
    setOpenState(o);
    try {
      localStorage.setItem(SECTIONS_KEY, JSON.stringify({ ...readSections(), [title]: o }));
    } catch (err) {
      console.warn('Inspector sections: could not save', err);
    }
  };
  return (
    <Collapsible open={open} onOpenChange={setOpen} data-section={title} data-group={group} className="studio-section">
      <CollapsibleTrigger data-testid={`section-${title}`} className="studio-section-head group">
        {Icon && <span className="studio-section-icon" aria-hidden="true"><Icon className="h-3.5 w-3.5" /></span>}
        <span className="flex-1 text-start">{tr(label ?? title)}</span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? '' : '-rotate-90 rtl:rotate-90'}`} />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="px-4 pb-4 pt-1 space-y-3.5">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Settings most posts never change, folded under one link; open / closed is remembered like a section. */
function MoreRows({ title, testId, children }: { title: string; testId: string; children: React.ReactNode }) {
  const [open, setOpenState] = useState(() => readSections()[title] ?? false);
  const setOpen = (o: boolean) => {
    setOpenState(o);
    try {
      localStorage.setItem(SECTIONS_KEY, JSON.stringify({ ...readSections(), [title]: o }));
    } catch (err) {
      console.warn('Inspector sections: could not save', err);
    }
  };
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="space-y-2.5">
      <CollapsibleTrigger data-testid={testId} className="group flex items-center gap-1 text-[11px] text-[var(--studio-muted)] hover:text-neutral-700 transition-colors">
        <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${open ? '' : '-rotate-90 rtl:rotate-90'}`} />
        <span>{tr(title)}</span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SubCard>{children}</SubCard>
      </CollapsibleContent>
    </Collapsible>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={tr(label)} className="flex items-center justify-between gap-3">
      <Label className="text-[11px] text-[var(--studio-muted)] shrink-0">{tr(label)}</Label>
      <div className="flex-1 flex items-center justify-end gap-2">{children}</div>
    </div>
  );
}

/** A small on/off button (a toggle, or one choice of several); aria-pressed tells screen readers which one is on. */
function Pill({ on, className = '', ...rest }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-pressed={on} {...rest}
      className={`text-[10px] px-2 py-1 rounded border ${on ? 'bg-[var(--qabas-ink)] text-white border-[var(--qabas-ink)]' : 'bg-transparent border-[var(--studio-border)] hover:border-neutral-400'} ${className}`} />
  );
}

// quick font sizes (px at the 1080 canvas) for each kind of text
const QUICK_SIZES: Record<string, [number, number, number, number]> = {
  verse: [44, 60, 80, 110], headline: [36, 52, 72, 100], paragraph: [26, 34, 44, 56],
};
const QUICK_DEFAULT: [number, number, number, number] = [18, 24, 32, 44];
const QUICK_LABEL = { S: 'Small', M: 'Medium', L: 'Large', XL: 'Extra large' } as const;
const ALIGN_LABEL: Record<TextAlign, string> = { right: 'Right', center: 'Centre', left: 'Left', justify: 'Justify' };

/** Gesture props for a control: a drag / typing session / font trial becomes one undo step. */
const gp = (g: Gesture) => ({ onGestureStart: g.start, onGestureEnd: g.end });
/** Sliders: one undo step per drag. */
const sp = (g: Gesture) => ({ onPointerDown: g.start, onValueCommit: () => g.end(true) });

export const Inspector: React.FC = () => {
  useLang((st) => st.lang); // re-render on language change (children use tr())
  const post = useEditorStore((s) => s.currentPost());
  const tokens = useEditorStore((s) => post && tokenOwner(post, s.posts).colorTokens);
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const element = post?.elements.find((e) => e.id === selectedElementId) || null;

  if (!post) return <div className="w-72 border-s border-[var(--studio-border)] bg-[var(--studio-panel-bg)]" />;

  if (!element) return <PostInspector />;

  return <ElementInspector element={resolveToken(element, tokens ?? undefined)} post={post} />;
};

const PostInspector: React.FC = () => {
  const post = useEditorStore((s) => s.currentPost())!;
  const updatePost = useEditorStore((s) => s.updatePost);
  const setFormat = useEditorStore((s) => s.setFormat);
  const applyStyle = useEditorStore((s) => s.applyStyle);
  const applyTexture = useEditorStore((s) => s.applyTexture);
  const updateTextureConfig = useEditorStore((s) => s.updateTextureConfig);
  const updatePalette = useEditorStore((s) => s.updatePalette);
  const resetLayout = useEditorStore((s) => s.resetLayout);
  const setPostLook = useEditorStore((s) => s.setPostLook);
  const ar = useLang((st) => st.lang) === 'ar';
  const setAllTashkeel = useEditorStore((s) => s.setAllTashkeel);
  const activePresetId = useEditorStore((s) => s.activePresetId);

  const paletteSwatches = [post.palette.paper, post.palette.ink, post.palette.accent, post.palette.muted, post.palette.panel || 'transparent'].filter(Boolean);

  return (
    <aside className="w-72 shrink-0 border-s border-[var(--studio-border)] bg-[var(--studio-panel-bg)] flex flex-col min-h-0 overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--studio-border)]">
        <div className="studio-inspector-kicker">{tr('Whole post')}</div>
        <div className="studio-inspector-title">{ar ? STYLE_AR[post.styleId]?.name ?? post.styleId : STYLE_PRESETS.find((x) => x.id === post.styleId)?.name ?? post.styleId}</div>
      </div>
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <Section title="Document" icon={SlidersHorizontal}>
          <Row label="Title">
            <Input aria-label={tr('Title')} value={post.title} onChange={(e) => updatePost({ title: e.target.value })} className="h-7 text-xs w-40" />
          </Row>
          <Row label="Format">
            <Select value={post.format} onValueChange={(v) => setFormat(v as PostFormat)}>
              <SelectTrigger aria-label={tr('Format')} className="h-7 text-xs w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(FORMAT_DIMENSIONS) as PostFormat[]).map((f) => (
                  <SelectItem key={f} value={f}>{tr(FORMAT_DIMENSIONS[f].label)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>
          <Row label="Tashkeel">
            <div className="flex items-center gap-1">
              <button data-testid="all-tashkeel-show" onClick={() => setAllTashkeel(false)} className="text-[10px] px-2 py-1 rounded border border-[var(--studio-border)] hover:border-neutral-400">{tr('Show on all')}</button>
              <button data-testid="all-tashkeel-hide" onClick={() => setAllTashkeel(true)} className="text-[10px] px-2 py-1 rounded border border-[var(--studio-border)] hover:border-neutral-400">{tr('Hide on all')}</button>
            </div>
          </Row>
          <Button variant="outline" size="sm" className="w-full h-7 text-xs" onClick={resetLayout}>
            <RotateCcw className="h-3 w-3 me-1.5" /> {tr('Reset layout')}
          </Button>
        </Section>

        <Section title="Look" icon={Paintbrush}>
          {styleById(post.styleId).keepsOwnLook ? (
            <p data-testid="post-look-own" className="text-[11px] text-[var(--studio-muted)] leading-snug">{tr('This style is designed around its own colours (a photo or a profile picture): profile looks are not applied, so its text always stays readable.')}</p>
          ) : (
          <Select value={post.followProfile === false ? (post.presetId ?? 'style') : 'profile'} onValueChange={setPostLook}>
            <SelectTrigger data-testid="post-look" aria-label={tr('Look')} className="h-7 text-xs w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="profile"><span className="text-xs">{tr('Follow profile ({name})', { name: (ar ? presetById(activePresetId)?.nameAr : presetById(activePresetId)?.name) ?? tr('style colours') })}</span></SelectItem>
              {PROFILE_PRESETS.map((p) => <SelectItem key={p.id} value={p.id}><span className="text-xs">{tr('{name} — this post only', { name: ar ? p.nameAr : p.name })}</span></SelectItem>)}
              <SelectItem value="style"><span className="text-xs">{tr('Style colours — this post only')}</span></SelectItem>
            </SelectContent>
          </Select>
          )}
        </Section>

        <Section title="Style" label="Layout" icon={LayoutTemplate}>
          <Select value={post.styleId} onValueChange={applyStyle}>
            <SelectTrigger aria-label={tr('Style')} className="h-7 text-xs w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STYLE_PRESETS.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  <span className="text-xs">{ar ? STYLE_AR[s.id]?.name ?? s.name : s.name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[10px] text-[var(--studio-muted)] leading-relaxed">
            {ar ? STYLE_AR[post.styleId]?.description : STYLE_PRESETS.find((s) => s.id === post.styleId)?.description}
          </p>
        </Section>

        <Section title="Texture" icon={Grip}>
          <Select value={post.textureId} onValueChange={applyTexture}>
            <SelectTrigger data-testid="texture-select" aria-label={tr('Texture')} className="h-7 text-xs w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TEXTURES.map((t) => (
                <SelectItem key={t.id} value={t.id}><span className="text-xs">{tr(t.name)}</span></SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Row label="Intensity">
            <div className="flex items-center gap-2 w-40">
              <Slider value={[post.textureConfig.intensity * 100]} min={0} max={100} step={1} onValueChange={([v]) => updateTextureConfig({ intensity: v / 100 })} className="flex-1" />
              <span className="text-[10px] text-[var(--studio-muted)] w-8 text-end">{Math.round(post.textureConfig.intensity * 100)}%</span>
            </div>
          </Row>
          <Row label="Scale">
            <div className="flex items-center gap-2 w-40">
              <Slider value={[post.textureConfig.scale * 100]} min={25} max={400} step={5} onValueChange={([v]) => updateTextureConfig({ scale: v / 100 })} className="flex-1" />
              <span className="text-[10px] text-[var(--studio-muted)] w-8 text-end">{Math.round(post.textureConfig.scale * 100)}%</span>
            </div>
          </Row>
          <Row label="Tint">
            <ColorPicker value={post.textureConfig.tint} onChange={(c) => updateTextureConfig({ tint: c })} swatches={paletteSwatches} />
          </Row>
          <Row label="Blend">
            <Select value={post.textureConfig.blend} onValueChange={(v) => updateTextureConfig({ blend: v })}>
              <SelectTrigger aria-label={tr('Blend')} className="h-7 text-xs w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                {['multiply', 'screen', 'overlay', 'darken', 'lighten', 'normal'].map((b) => (
                  <SelectItem key={b} value={b}><span className="text-xs capitalize">{tr(b)}</span></SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>
        </Section>

        <Section title="Design tokens" group="more" icon={PaletteIcon} defaultOpen={false}><TokenControls key={post.id} post={post} /></Section>

        <Section title="Palette" label="Colours" icon={Droplet}>
          <Row label="Paper"><ColorPicker value={post.palette.paper} onChange={(c) => updatePalette({ paper: c })} swatches={paletteSwatches} /></Row>
          <Row label="Paper gradient"><Pill data-testid="paper-gradient" on={!!post.paperGradient} onClick={() => updatePost({ paperGradient: post.paperGradient ? undefined : {
            from: /^#[a-f0-9]{6}$/i.test(post.palette.paper) ? post.palette.paper : '#ffffff',
            to: /^#[a-f0-9]{6}$/i.test(post.palette.accent) ? post.palette.accent : '#222222', angle: 90,
          } })}>{tr(post.paperGradient ? 'ON' : 'OFF')}</Pill></Row>
          {post.paperGradient && <div className="space-y-2">
            {(['from', 'to'] as const).map((key) => <Row key={key} label={key === 'from' ? 'Start colour' : 'End colour'}><input
              type="color" aria-label={tr(key === 'from' ? 'Start colour' : 'End colour')} value={post.paperGradient![key]}
              onChange={(e) => updatePost({ paperGradient: { ...post.paperGradient!, [key]: e.target.value } })} /></Row>)}
            <Row label="Gradient angle"><ScrubNumber label="Gradient angle" value={post.paperGradient.angle} min={0} max={360} step={1} suffix="°"
              onChange={(angle) => updatePost({ paperGradient: { ...post.paperGradient!, angle } })} /></Row>
          </div>}
          <Row label="Ink"><ColorPicker against={post.palette.paper} value={post.palette.ink} onChange={(c) => updatePalette({ ink: c })} swatches={paletteSwatches} /></Row>
          <Row label="Accent"><ColorPicker against={post.palette.paper} value={post.palette.accent} onChange={(c) => updatePalette({ accent: c })} swatches={paletteSwatches} /></Row>
          <Row label="Muted"><ColorPicker against={post.palette.paper} value={post.palette.muted} onChange={(c) => updatePalette({ muted: c })} swatches={paletteSwatches} /></Row>
          <Row label="Panel"><ColorPicker alpha testId="palette-panel" value={post.palette.panel || 'transparent'} onChange={(c) => updatePalette({ panel: c })} swatches={paletteSwatches} /></Row>
          <Row label="Highlight"><ColorPicker value={post.palette.highlight || post.palette.accent} onChange={(c) => updatePalette({ highlight: c })} swatches={paletteSwatches} /></Row>
        </Section>
      </ScrollArea>
    </aside>
  );
};

const ElementInspector: React.FC<{ element: AnyElement; post: Post }> = ({ element, post }) => {
  const g = useElementGesture(element.id);
  const updateElement = g.update;
  const removeElement = useEditorStore((s) => s.removeElement);
  const duplicateElement = useEditorStore((s) => s.duplicateElement);
  const resetElementPosition = useEditorStore((s) => s.resetElementPosition);
  const flipSelected = useEditorStore((s) => s.flipSelected);
  const bringToFront = useEditorStore((s) => s.bringToFront);
  const sendToBack = useEditorStore((s) => s.sendToBack);
  const toggleLock = useEditorStore((s) => s.toggleLock);
  const toggleHidden = useEditorStore((s) => s.toggleHidden);

  const paletteSwatches = [post.palette.paper, post.palette.ink, post.palette.accent, post.palette.muted, post.palette.panel || 'transparent'].filter(Boolean) as string[];

  const isText = ['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter'].includes(element.type);

  const overflowWarning = <QAList onlyElementId={element.id} />;

  return (
    <aside className="w-72 shrink-0 border-s border-[var(--studio-border)] bg-[var(--studio-panel-bg)] flex flex-col min-h-0 overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--studio-border)] flex items-center justify-between">
        <div className="min-w-0">
          <div className="studio-inspector-kicker">{tr('Selected')}</div>
          <div className="studio-inspector-title capitalize truncate">{tr(element.type)}</div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button variant="ghost" size="icon" className={`h-7 w-7 ${element.locked ? 'text-amber-600 bg-amber-50' : ''}`} onClick={() => toggleLock(element.id)} title={tr('Lock (L)')} aria-label={tr('Lock (L)')} aria-pressed={!!element.locked}>{element.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}</Button>
          <Button variant="ghost" size="icon" className={`h-7 w-7 ${element.hidden ? 'text-blue-600 bg-blue-50' : ''}`} onClick={() => toggleHidden(element.id)} title={tr('Hide (H)')} aria-label={tr('Hide (H)')} aria-pressed={!!element.hidden}>{element.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</Button>
          <div className="w-px h-5 bg-[var(--studio-border)] mx-0.5" />
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => bringToFront(element.id)} title={tr('Bring to front')} aria-label={tr('Bring to front')}><ArrowUp className="h-3.5 w-3.5" /></Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => sendToBack(element.id)} title={tr('Send to back')} aria-label={tr('Send to back')}><ArrowDown className="h-3.5 w-3.5" /></Button>
        </div>
      </div>
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        {isText && <TypographySection element={element as TextElement} g={g} paper={post.palette.paper} paletteSwatches={paletteSwatches} overflowWarning={overflowWarning} />}
        {isText && <TextEffectsSection element={element as TextElement} />}

        {element.type === 'image' && <ImageSection element={element} g={g} paper={post.palette.paper} paletteSwatches={paletteSwatches} />}
        {element.type === 'path' && <Section title="Freehand path" icon={Paintbrush}>
          <Row label="Color"><ColorPicker {...gp(g)} value={element.color} onChange={(color) => g.update({ color })} swatches={paletteSwatches} /></Row>
          <ScrubNumber {...gp(g)} label="Stroke width" value={element.thickness} min={1} max={100} step={1} suffix="px"
            onChange={(thickness) => g.update({ thickness })} />
        </Section>}
        {element.type === 'rule' && <RuleSection element={element} g={g} paper={post.palette.paper} paletteSwatches={paletteSwatches} />}
        {element.type === 'dots' && <DotsSection element={element} g={g} paper={post.palette.paper} paletteSwatches={paletteSwatches} />}
        {element.type === 'seal' && <SealSection element={element} g={g} paper={post.palette.paper} paletteSwatches={paletteSwatches} />}

        <Section title="Transform" label="Position & size" icon={Move} group="place">
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            <ScrubNumber {...gp(g)} label="X" testId="x-input" value={element.x} onChange={(v) => g.update({ x: v })} step={0.5} suffix="%" />
            <ScrubNumber {...gp(g)} label="Y" testId="y-input" value={element.y} onChange={(v) => g.update({ y: v })} step={0.5} suffix="%" />
            <ScrubNumber {...gp(g)} label="Width" testId="w-input" value={element.width} onChange={(v) => g.update({ width: v })} step={0.5} min={0.5} suffix="%" />
            <ScrubNumber {...gp(g)} label="Height" testId="h-input" value={element.height} onChange={(v) => g.update({ height: v })} step={0.5} min={0.5} suffix="%" />
          </div>
          <ScrubNumber {...gp(g)} label="Rotation" testId="rotation-input" value={element.rotation} onChange={(v) => g.update({ rotation: v })} step={1} min={-360} max={360} suffix="°" />
          <Row label="Opacity">
            <div className="flex items-center gap-2 w-40">
              <Slider {...sp(g)} value={[element.opacity * 100]} min={0} max={100} step={1} onValueChange={([v]) => g.update({ opacity: v / 100 })} className="flex-1" />
              <span className="text-[10px] text-[var(--studio-muted)] w-8 text-end">{Math.round(element.opacity * 100)}%</span>
            </div>
          </Row>
          {isFlippable(element) && (
            <Row label="Flip">
              <div className="flex gap-1">
                <Button variant={element.flipH ? 'default' : 'outline'} size="icon" className="h-7 w-7" data-testid="flip-h" onClick={() => flipSelected('h')} title={tr('Flip horizontal') + ' (Shift+H)'} aria-label={tr('Flip horizontal')} aria-pressed={!!element.flipH}><FlipHorizontal className="h-3.5 w-3.5" /></Button>
                <Button variant={element.flipV ? 'default' : 'outline'} size="icon" className="h-7 w-7" data-testid="flip-v" onClick={() => flipSelected('v')} title={tr('Flip vertical') + ' (Shift+V)'} aria-label={tr('Flip vertical')} aria-pressed={!!element.flipV}><FlipVertical className="h-3.5 w-3.5" /></Button>
              </div>
            </Row>
          )}
          <Button variant="outline" size="sm" className="w-full h-7 text-xs" onClick={() => resetElementPosition(element.id)}>
            <RotateCcw className="h-3 w-3 me-1.5" /> {tr('Reset position')}
          </Button>
        </Section>

        <Section title="Auto-stack" icon={Rows3} group="place">
          <StackControls element={element} g={g} />
        </Section>

        <Section title="Role" label="Role & template name" icon={Tag} group="more">
          <Row label="Role">
            <Select value={element.role || 'none'} onValueChange={(v) => g.update({ role: v === 'none' ? undefined : (v as ElementRole) })}>
              <SelectTrigger aria-label={tr('Role')} className="h-7 text-xs w-36"><SelectValue placeholder={tr('None')} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{tr('None')}</SelectItem>
                <SelectItem value="quote">{tr('Quote')}</SelectItem>
                <SelectItem value="translation">{tr('Translation')}</SelectItem>
                <SelectItem value="category">{tr('Category')}</SelectItem>
                <SelectItem value="source">{tr('Source')}</SelectItem>
                <SelectItem value="archive">{tr('Archive')}</SelectItem>
                <SelectItem value="scholar">{tr('Scholar Name')}</SelectItem>
                <SelectItem value="scholar-latin">{tr('Scholar Latin')}</SelectItem>
                <SelectItem value="portrait">{tr('Portrait')}</SelectItem>
                <SelectItem value="band">{tr('Band')}</SelectItem>
                <SelectItem value="divider">{tr('Divider')}</SelectItem>
                <SelectItem value="background">{tr('Background')}</SelectItem>
                <SelectItem value="frame">{tr('Frame')}</SelectItem>
                <SelectItem value="brand">{tr('Brand')}</SelectItem>
                <SelectItem value="counter-label">{tr('Counter label')}</SelectItem>
                <SelectItem value="location-label">{tr('Place & date')}</SelectItem>
                <SelectItem value="poet">{tr('Poet')}</SelectItem>
                <SelectItem value="theme">{tr('Theme line')}</SelectItem>
                <SelectItem value="seal-caption">{tr('Seal caption')}</SelectItem>
                <SelectItem value="ornament">{tr('Decoration mark')}</SelectItem>
                <SelectItem value="heading">{tr('Heading')}</SelectItem>
                <SelectItem value="body">{tr('Body')}</SelectItem>
                <SelectItem value="ajuz">{tr('Second hemistich')}</SelectItem>
                <SelectItem value="meta">{tr('Details line')}</SelectItem>
                <SelectItem value="topic-label">{tr('Topic label')}</SelectItem>
                <SelectItem value="slide-counter">{tr('Slide counter')}</SelectItem>
              </SelectContent>
            </Select>
          </Row>
          {isText && (
            <SlotField key={`${element.id}:${element.slot ?? ""}`} value={element.slot} onCommit={(slot) => g.update({ slot })} />
          )}
        </Section>

        {'color' in element && <Section title="Design tokens" icon={PaletteIcon} group="more" defaultOpen={false}><TokenControls key={post.id} post={post} element={element} /></Section>}

        <Section title="Component" icon={Puzzle} group="more">
          <ComponentControls element={element} />
        </Section>

        <Section title="Actions" icon={MousePointerClick} group="more" defaultOpen={false}>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => duplicateElement(element.id)}><Copy className="h-3 w-3 me-1.5" /> {tr('Duplicate')}</Button>
            <Button variant="outline" size="sm" className="h-7 text-xs text-rose-600 hover:text-rose-700" onClick={() => removeElement(element.id)}><Trash2 className="h-3 w-3 me-1.5" /> {tr('Delete')}</Button>
          </div>
        </Section>

        <div className="px-4 py-3 text-[10px] text-[var(--studio-muted)] leading-relaxed border-t border-[var(--studio-border)]">
          <div className="font-semibold mb-1 text-[var(--studio-muted)]">{tr('Shortcuts')}</div>
          {tr('Drag to move · Handles resize (Shift keeps proportions) · Top knob rotates · Arrow keys nudge 2px, Shift+Arrow 20px · Alt while dragging turns snapping off · Double-click edits text · Ctrl+D duplicate · Delete removes · Ctrl+Z undo')}
        </div>
      </ScrollArea>
    </aside>
  );
};

const WRAP_LABEL: Record<TextWrap, string> = { balance: 'Balanced', pretty: 'No lone word', wrap: 'Plain' };
const ARABIC_RE = /[\u0600-\u06FF]/;

/** Line breaks, kashida and the type scale: how the text sits in its box and next to the other texts. */
const LayoutRows: React.FC<{ element: TextElement; g: Gesture }> = ({ element, g }) => {
  const post = useEditorStore((s) => s.currentPost());
  const setTypeScale = useEditorStore((s) => s.setTypeScale);
  const wrap = effectiveWrap(element);
  const hero = post ? heroOf(post.elements) : undefined;
  const role = hero ? scaleRoleOf(element, hero.id) : null;
  const target = hero && role && role !== 'hero' ? stepSize(hero.fontSize, ROLE_STEPS[role].target) : null;
  return (
    <>
      {element.type !== 'verse' && (
        <Row label="Line breaks">
          <div className="flex items-center gap-1" role="group" aria-label={tr('Line breaks')}>
            {(['balance', 'pretty', 'wrap'] as TextWrap[]).map((w) => (
              <Pill key={w} on={wrap === w} data-testid={`wrap-${w}`} onClick={() => g.update({ textWrap: w } as Partial<AnyElement>)}
                title={tr(w === 'balance' ? 'Lines of even length' : w === 'pretty' ? 'Never one word alone on the last line' : "The browser's plain line breaks")}
              >{tr(WRAP_LABEL[w])}</Pill>
            ))}
          </div>
        </Row>
      )}
      {element.type !== 'verse' && ARABIC_RE.test(element.text) && (
        <Row label="Kashida">
          <Pill on={!!element.kashida} data-testid="kashida-toggle"
            title={tr('Fill justified lines by stretching letters (ـ) instead of widening the spaces. The saved text does not change.')}
            onClick={() => g.update((element.kashida ? { kashida: false } : { kashida: true, textAlign: 'justify' }) as Partial<AnyElement>)}
          >{element.kashida ? tr('ON') : tr('OFF')}</Pill>
        </Row>
      )}
      {hero && role && (
        <Row label="Type scale">
          <div className="flex items-center gap-1" data-testid="type-scale">
            <span className="text-[10px] text-[var(--studio-muted)] mr-1">{tr(ROLE_NAME[role])}{target != null ? ` · ${target}px` : ''}</span>
            {target != null && (
              <Pill on={element.fontSize === target} data-testid="scale-use" title={tr('Use the type-scale size for this role')}
                onClick={() => g.update({ fontSize: target } as Partial<AnyElement>)}
              >{tr('Use')}</Pill>
            )}
            <Pill on={false} data-testid="scale-post" title={tr('Put every text size of this post on the type scale (nearest step from the main text)')}
              onClick={() => { const n = setTypeScale('snap'); toast({ title: n ? tr('{n} sizes moved onto the type scale', { n }) : tr('Every size is already on the type scale') }); }}
            >{tr('Whole post')}</Pill>
          </div>
        </Row>
      )}
    </>
  );
};

const TypographySection: React.FC<{ element: TextElement; g: Gesture; paper?: string; paletteSwatches: string[]; overflowWarning: React.ReactNode }> = ({ element, g, paper, paletteSwatches, overflowWarning }) => {
  const post = useEditorStore((s) => s.currentPost());
  return (
    <Section title="Typography" label="Text & font" icon={Type}>
      {overflowWarning}
      <Row label="Content">
        <Textarea data-testid="content-input"
          value={element.text}
          onChange={(e) => g.update({ text: e.target.value } as Partial<AnyElement>)}
          className="text-xs min-h-[64px] w-full"
          dir="rtl"
        />
      </Row>
      <div className="text-[10px] text-[var(--studio-muted)] leading-relaxed bg-black/[0.02] rounded p-2">
        <div className="font-semibold mb-0.5">{tr('Style part of the text')}</div>
        {tr('Double-click or double-tap the text on the canvas, select words, then use the toolbar. You can also type the markers below.')} <span dir="ltr" className="inline-block">==highlight== · *accent* · **bold** · [[tag]] · {'{muted|colour}'}</span>
      </div>
      <div className="space-y-1.5">
        <Label className="text-[11px] text-[var(--studio-muted)]">{tr('Font')}</Label>
        <FontPicker {...gp(g)} testId="font-picker" value={element.fontFamily} sample={element.text.replace(/==|\*\*|\*|\[\[|\]\]/g, '')} onChange={(v) => g.update({ fontFamily: v } as Partial<AnyElement>)} />
      </div>
      <Row label="Auto-fit">
        <Pill on={!!element.fontSizeAuto} data-testid="autofit-toggle" onClick={() => g.update({ fontSizeAuto: !element.fontSizeAuto } as Partial<AnyElement>)}>
          {element.fontSizeAuto ? tr('ON') : tr('OFF')}
        </Pill>
      </Row>
      <Row label="Size">
        <div className="flex items-center gap-2 w-40">
          <Slider {...sp(g)} value={[element.fontSize]} min={8} max={300} step={1} onValueChange={([v]) => g.update({ fontSize: v, fontSizeAuto: false } as Partial<AnyElement>)} className="flex-1" disabled={element.fontSizeAuto} />
          <ScrubNumber {...gp(g)} testId="size-input" value={element.fontSize} onChange={(v) => g.update({ fontSize: v, fontSizeAuto: false } as Partial<AnyElement>)} step={1} min={8} max={300} />
        </div>
      </Row>
      <div className="flex items-center justify-end gap-1" role="group" aria-label={tr('Quick sizes')}>
        {(['S', 'M', 'L', 'XL'] as const).map((k, i) => {
          const px = (QUICK_SIZES[element.type] ?? QUICK_DEFAULT)[i];
          const on = !element.fontSizeAuto && element.fontSize === px;
          return (
            <Pill key={k} on={on} data-testid={`quick-size-${k}`} title={tr('{name}: {px}px', { name: tr(QUICK_LABEL[k]), px })} aria-label={tr('{name}: {px}px', { name: tr(QUICK_LABEL[k]), px })}
              onClick={() => g.update({ fontSize: px, fontSizeAuto: false } as Partial<AnyElement>)} className="min-w-8"
            >{k}</Pill>
          );
        })}
      </div>
      <Row label="Align">
        <div className="flex items-center gap-1">
          {(['right', 'center', 'left', 'justify'] as TextAlign[]).map((a) => (
            <Pill key={a} on={element.textAlign === a} onClick={() => g.update({ textAlign: a } as Partial<AnyElement>)}
              title={tr(ALIGN_LABEL[a])} aria-label={tr(ALIGN_LABEL[a])}
            >{a === 'right' ? '⇥' : a === 'center' ? '↔' : a === 'left' ? '⇤' : '☰'}</Pill>
          ))}
        </div>
      </Row>
      <LayoutRows element={element} g={g} />
      <Row label="Color">
        <ColorPicker {...gp(g)} against={paper} value={element.color} onChange={(c) => g.update({ color: c } as Partial<AnyElement>)} swatches={paletteSwatches} testId="text-color" />
      </Row>
      <MoreRows title="Spacing, weight, italic" testId="more-typography">
        <Row label="Line H">
          <div className="flex items-center gap-2 w-40">
            <Slider {...sp(g)} value={[element.lineHeight * 100]} min={80} max={300} step={5} onValueChange={([v]) => g.update({ lineHeight: v / 100 } as Partial<AnyElement>)} className="flex-1" />
            <ScrubNumber {...gp(g)} value={element.lineHeight} onChange={(v) => g.update({ lineHeight: v } as Partial<AnyElement>)} step={0.05} min={0.5} max={4} />
          </div>
        </Row>
        <Row label="Tracking">
          <div className="flex items-center gap-2 w-40">
            <Slider {...sp(g)} value={[element.letterSpacing]} min={-5} max={20} step={0.5} onValueChange={([v]) => g.update({ letterSpacing: v } as Partial<AnyElement>)} className="flex-1" />
            <ScrubNumber {...gp(g)} value={element.letterSpacing} onChange={(v) => g.update({ letterSpacing: v } as Partial<AnyElement>)} step={0.5} min={-20} max={60} />
          </div>
        </Row>
        <Row label="Weight">
          <Select value={String(element.fontWeight)} onValueChange={(v) => g.update({ fontWeight: parseInt(v) } as Partial<AnyElement>)}>
            <SelectTrigger aria-label={tr('Weight')} className="h-7 text-xs w-24"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[300, 400, 500, 600, 700, 800, 900].map((w) => (
                <SelectItem key={w} value={String(w)}>{w}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Style">
          <div className="flex items-center gap-1">
            <Pill on={(element.fontStyle || 'normal') === 'normal'} onClick={() => g.update({ fontStyle: 'normal' } as Partial<AnyElement>)}>{tr('Normal')}</Pill>
            <Pill on={element.fontStyle === 'italic'} onClick={() => g.update({ fontStyle: 'italic' } as Partial<AnyElement>)} className="italic font-serif">{tr('Italic')}</Pill>
          </div>
        </Row>
      </MoreRows>
      {TASHKEEL_RE.test(element.text) && (
        <>
          <Row label="Tashkeel">
            <div className="flex items-center gap-1">
              {[false, true].map((hide) => (
                <Pill key={String(hide)} on={!!element.hideTashkeel === hide} data-testid={hide ? 'tashkeel-hide' : 'tashkeel-show'}
                  onClick={() => g.update({ hideTashkeel: hide } as Partial<AnyElement>)}
                >{hide ? tr('Without') : tr('With')}</Pill>
              ))}
            </div>
          </Row>
          {!element.hideTashkeel && <SubCard testId="tashkeel-settings"><TashkeelColourRows element={element} /></SubCard>}
        </>
      )}
      {element.text.includes('==') && (
        <SubCard>
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--studio-muted)]">{tr('Highlight bar')}</div>
          <Row label="Colour"><ColorPicker {...gp(g)} value={(element.highlightColor && element.highlightColor.startsWith('#')) ? element.highlightColor : (post?.palette.highlight || post?.palette.accent || '#E9D9A6')} onChange={(c) => g.update({ highlightColor: c } as Partial<AnyElement>)} swatches={[...(post?.palette.highlight ? [post.palette.highlight] : []), ...paletteSwatches]} testId="hl-color" /></Row>
          <Row label="Height">
            <div className="flex items-center gap-2 w-40">
              <Slider {...sp(g)} data-testid="hl-height-slider" value={[element.highlightHeight ?? 37]} min={8} max={100} step={1} onValueChange={([v]) => g.update({ highlightHeight: v } as Partial<AnyElement>)} className="flex-1" />
              <ScrubNumber {...gp(g)} testId="hl-height" value={element.highlightHeight ?? 37} onChange={(v) => g.update({ highlightHeight: Math.max(5, Math.min(100, v)) } as Partial<AnyElement>)} step={1} min={5} max={100} suffix="%" />
            </div>
          </Row>
          <Row label="Position">
            <div className="flex items-center gap-2 w-40">
              <Slider {...sp(g)} value={[element.highlightLift ?? 8]} min={0} max={60} step={1} onValueChange={([v]) => g.update({ highlightLift: v } as Partial<AnyElement>)} className="flex-1" />
              <ScrubNumber {...gp(g)} testId="hl-lift" value={element.highlightLift ?? 8} onChange={(v) => g.update({ highlightLift: Math.max(0, Math.min(90, v)) } as Partial<AnyElement>)} step={1} min={0} max={90} suffix="%" />
            </div>
          </Row>
        </SubCard>
      )}
      {element.type === 'verse' && (
        <Row label="Bayt">
          <Select value={element.baytLayout || 'stacked'} onValueChange={(v) => g.update({ baytLayout: v as BaytLayout } as Partial<AnyElement>)}>
            <SelectTrigger data-testid="bayt-select" className="h-7 text-xs w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="stacked">{tr('Stacked (sadr / ajuz)')}</SelectItem>
              <SelectItem value="side-by-side">{tr('Side-by-side (diwan)')}</SelectItem>
            </SelectContent>
          </Select>
        </Row>
      )}
      {(element.type === 'paragraph' || element.type === 'logo') && (
        <Row label="Boxed">
          <Pill on={!!element.boxed} onClick={() => g.update({ boxed: !element.boxed } as Partial<AnyElement>)}>
            {element.boxed ? tr('ON') : tr('OFF')}
          </Pill>
        </Row>
      )}
      {element.boxed && (
        <SubCard>
          <Row label="Box bg"><ColorPicker {...gp(g)} alpha value={element.boxBg || post?.palette?.ink || '#1a1a1a'} onChange={(c) => g.update({ boxBg: c } as Partial<AnyElement>)} swatches={paletteSwatches} /></Row>
          <Row label="Box fg"><ColorPicker {...gp(g)} against={element.boxBg || post?.palette?.ink || '#1a1a1a'} value={element.boxColor || post?.palette?.paper || '#fff'} onChange={(c) => g.update({ boxColor: c } as Partial<AnyElement>)} swatches={paletteSwatches} /></Row>
          <Row label="Border"><Input value={element.boxBorder || ''} placeholder="1px solid #D4AF73" onChange={(e) => g.update({ boxBorder: e.target.value } as Partial<AnyElement>)} className="h-7 text-xs w-36" /></Row>
          <Row label="Radius">
            <div className="flex items-center gap-2 w-40">
              <Slider {...sp(g)} value={[element.boxRadius ?? 3]} min={0} max={50} step={1} onValueChange={([v]) => g.update({ boxRadius: v } as Partial<AnyElement>)} className="flex-1" />
              <ScrubNumber {...gp(g)} value={element.boxRadius ?? 3} onChange={(v) => g.update({ boxRadius: v } as Partial<AnyElement>)} step={1} min={0} max={1000} suffix="px" />
            </div>
          </Row>
        </SubCard>
      )}
    </Section>
  );
};

type LibraryPhoto = { id: string; fileName: string; label: string; url: string; category: string };

/** The photo library (/api/photos): null while loading, [] when there are none or it could not be read. */
export function useLibraryPhotos(): LibraryPhoto[] | null {
  const [photos, setPhotos] = useState<LibraryPhoto[] | null>(null);
  React.useEffect(() => {
    let live = true;
    fetch('/api/photos')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ photos?: LibraryPhoto[] }>;
      })
      .then((data) => { if (live) setPhotos(data.photos ?? []); })
      .catch((err) => { console.error('Failed to load photos:', err); if (live) setPhotos([]); });
    return () => { live = false; };
  }, []);
  return photos;
}

const PhotoPicker: React.FC<{ value?: string; onSelect: (url: string) => void }> = ({ value, onSelect }) => {
  const loaded = useLibraryPhotos();
  const loading = loaded === null;
  const photos = loaded ?? [];
  const [search, setSearch] = useState('');

  const filtered = photos.filter((p) => (p.label || p.fileName || '').toLowerCase().includes(search.toLowerCase()) || (p.category || '').toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-[11px] text-[var(--studio-muted)]">{tr('Photo Library')} ({photos.length})</Label>
      </div>
      {photos.length > 4 && (
        <Input
          placeholder={tr('Search photos...')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-6 text-[11px]"
        />
      )}
      <div className="grid grid-cols-4 gap-1.5 max-h-36 overflow-y-auto p-1 bg-black/[0.02] border border-[var(--studio-border)] rounded">
        {loading && <div className="col-span-4 text-center text-[10px] text-[var(--studio-muted)] py-3">{tr('Loading photos...')}</div>}
        {!loading && filtered.length === 0 && <div className="col-span-4 text-center text-[10px] text-[var(--studio-muted)] py-3">{tr('No photos found')}</div>}
        {filtered.map((p) => {
          const isSelected = value === p.url;
          return (
            <button
              key={p.id}
              type="button"
              data-testid={`photo-thumb-${p.id}`}
              onClick={() => onSelect(p.url)}
              title={p.label || p.fileName}
              className={`relative aspect-square rounded overflow-hidden border transition-all ${
                isSelected ? 'border-amber-600 ring-2 ring-amber-600/30' : 'border-[var(--studio-border)] hover:border-neutral-400'
              } bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:6px_6px]`}
            >
              <img src={assetUrl(p.url)} alt={p.label || p.fileName} loading="lazy" className="w-full h-full object-contain p-0.5" />
            </button>
          );
        })}
      </div>
    </div>
  );
};

const ImageSection: React.FC<{ element: ImageElement; g: Gesture; paper?: string; paletteSwatches?: string[] }> = ({ element, g, paper, paletteSwatches = [] }) => {
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    fileToImageSrc(file)
      .then((src) => g.update({ src }))
      .catch((err) => { console.error('Image upload failed:', err); toast({ title: tr('Could not use this image'), description: (err as Error).message }); });
  };
  return (
    <Section title="Image" icon={FileImage}>
      <PhotoPicker value={element.src} onSelect={(url) => g.update({ src: url })} />
      <div className="pt-1">
        <Label className="text-[11px] text-[var(--studio-muted)] mb-1.5 block">{tr('Custom Upload')}</Label>
        <input type="file" accept="image/*" onChange={onFile} className="text-[10px] w-full" />
      </div>
      {element.src && (
        <div className="relative w-full h-24 rounded border border-[var(--studio-border)] overflow-hidden bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:8px_8px] flex items-center justify-center">
          <img src={assetUrl(element.src)} alt="" className="max-w-full max-h-full object-contain" />
        </div>
      )}
      <Row label="Fit">
        <Select value={element.fit} onValueChange={(v) => g.update({ fit: v as 'cover' | 'contain' })}>
          <SelectTrigger aria-label={tr('Fit')} className="h-7 text-xs w-32"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="cover">{tr('Cover')}</SelectItem><SelectItem value="contain">{tr('Contain')}</SelectItem></SelectContent>
        </Select>
      </Row>
      <Row label="Position">
        <Select value={element.objectPosition} onValueChange={(v) => g.update({ objectPosition: v as 'center' | 'top' | 'bottom' })}>
          <SelectTrigger aria-label={tr('Position')} className="h-7 text-xs w-32"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="center">{tr('Center')}</SelectItem><SelectItem value="top">{tr('Top')}</SelectItem><SelectItem value="bottom">{tr('Bottom')}</SelectItem></SelectContent>
        </Select>
      </Row>
      <Row label="Blur">
        <div className="flex items-center gap-2 w-40">
          <Slider {...sp(g)} data-testid="image-blur" value={[element.blur ?? 0]} min={0} max={40} step={1} onValueChange={([v]) => g.update({ blur: v })} className="flex-1" />
          <ScrubNumber {...gp(g)} value={element.blur ?? 0} onChange={(v) => g.update({ blur: v })} step={1} min={0} max={100} suffix="px" />
        </div>
      </Row>
      <Row label="Darken">
        <div className="flex items-center gap-2 w-40">
          <Slider {...sp(g)} value={[element.darken ?? 0]} min={0} max={100} step={1} onValueChange={([v]) => g.update({ darken: v })} className="flex-1" />
          <ScrubNumber {...gp(g)} value={element.darken ?? 0} onChange={(v) => g.update({ darken: v })} step={1} min={0} max={100} suffix="%" />
        </div>
      </Row>
      <ImageFiltersSection element={element} g={g} paletteSwatches={paletteSwatches} />
      <Row label="Fade mask">
        <Pill on={!!element.fadeMask} onClick={() => g.update({ fadeMask: !element.fadeMask })}>{element.fadeMask ? tr('ON') : tr('OFF')}</Pill>
      </Row>
      <Row label="Radius">
        <div className="flex items-center gap-2 w-40">
          <Slider {...sp(g)} value={[element.borderRadius]} min={0} max={50} step={1} onValueChange={([v]) => g.update({ borderRadius: v })} className="flex-1" />
          <ScrubNumber {...gp(g)} value={element.borderRadius} onChange={(v) => g.update({ borderRadius: v })} step={1} min={0} max={50} suffix="%" />
        </div>
      </Row>
      <Row label="Photo mask"><select data-testid="photo-mask" className="h-8 rounded border px-2 text-xs" aria-label={tr('Photo mask')} value={element.maskShape ?? ''}
        onChange={(e) => g.update({ maskShape: (e.target.value || undefined) as ImageElement['maskShape'] })}>
        <option value="">{tr('Rectangle')}</option><option value="arch">{tr('Arch')}</option><option value="mihrab">{tr('Mihrab')}</option><option value="star">{tr('Star mask')}</option>
      </select></Row>
      <Row label="Halo circle">
        <Pill on={!!element.halo} data-testid="halo-toggle" onClick={() => g.update({ halo: !element.halo })}>
          {element.halo ? tr('ON') : tr('OFF')}
        </Pill>
      </Row>
      {element.halo && (
        <div className="space-y-2.5 rounded-md bg-black/[0.025] p-2">
          <Row label="Halo Color"><ColorPicker {...gp(g)} alpha value={element.haloColor || '#E0A39A'} onChange={(c) => g.update({ haloColor: c })} swatches={paletteSwatches} /></Row>
          <Row label="Halo Size">
            <div className="flex items-center gap-2 w-40">
              <Slider {...sp(g)} value={[element.haloSize ?? 75]} min={20} max={150} step={1} onValueChange={([v]) => g.update({ haloSize: v })} className="flex-1" />
              <ScrubNumber {...gp(g)} value={element.haloSize ?? 75} onChange={(v) => g.update({ haloSize: v })} step={1} min={0} max={300} suffix="%" />
            </div>
          </Row>
          <Row label="Halo Y">
            <div className="flex items-center gap-2 w-40">
              <Slider {...sp(g)} value={[element.haloY ?? 38]} min={0} max={100} step={1} onValueChange={([v]) => g.update({ haloY: v })} className="flex-1" />
              <ScrubNumber {...gp(g)} value={element.haloY ?? 38} onChange={(v) => g.update({ haloY: v })} step={1} min={0} max={100} suffix="%" />
            </div>
          </Row>
        </div>
      )}
      <Row label="Drop Shadow">
        <Pill on={!!element.shadow} data-testid="shadow-toggle" onClick={() => g.update({ shadow: !element.shadow })}>
          {element.shadow ? tr('ON') : tr('OFF')}
        </Pill>
      </Row>
    </Section>
  );
};

const RuleSection: React.FC<{ element: RuleElement; g: Gesture; paper?: string; paletteSwatches: string[] }> = ({ element, g, paper, paletteSwatches }) => (
  <Section title="Rule" icon={Paintbrush}>
    <Row label="Color"><ColorPicker {...gp(g)} against={paper} value={element.color} onChange={(c) => g.update({ color: c })} swatches={paletteSwatches} /></Row>
    <Row label="Thickness">
      <div className="flex items-center gap-2 w-40">
        <Slider {...sp(g)} value={[element.thickness]} min={0.5} max={20} step={0.5} onValueChange={([v]) => g.update({ thickness: v })} className="flex-1" />
        <ScrubNumber {...gp(g)} value={element.thickness} onChange={(v) => g.update({ thickness: v })} step={0.5} min={0.5} max={100} suffix="px" />
      </div>
    </Row>
  </Section>
);

const DotsSection: React.FC<{ element: DotsElement; g: Gesture; paper?: string; paletteSwatches: string[] }> = ({ element, g, paper, paletteSwatches }) => (
  <Section title="Dots" icon={Paintbrush}>
    <ScrubNumber {...gp(g)} label="Count" value={element.count} onChange={(v) => { const count = Math.round(v); g.update({ count, activeIndex: Math.min(element.activeIndex, count - 1) }); }} step={1} min={1} max={20} />
    <ScrubNumber {...gp(g)} label="Active" value={element.activeIndex} onChange={(v) => g.update({ activeIndex: Math.round(v) })} step={1} min={0} max={Math.max(0, element.count - 1)} />
    <Row label="Color"><ColorPicker {...gp(g)} against={paper} value={element.color} onChange={(c) => g.update({ color: c })} swatches={paletteSwatches} /></Row>
    <Row label="Active"><ColorPicker {...gp(g)} against={paper} value={element.activeColor} onChange={(c) => g.update({ activeColor: c })} swatches={paletteSwatches} /></Row>
  </Section>
);

const SealSection: React.FC<{ element: SealElement; g: Gesture; paper?: string; paletteSwatches: string[] }> = ({ element, g, paper, paletteSwatches }) => (
  <Section title="Seal" icon={Paintbrush}>
    <Row label="Text"><Input value={element.text} onChange={(e) => g.update({ text: e.target.value })} className="h-7 text-xs w-32" dir="rtl" /></Row>
    <div className="space-y-1.5"><Label className="text-[11px] text-[var(--studio-muted)]">{tr('Font')}</Label><FontPicker {...gp(g)} value={element.fontFamily} sample={element.text} onChange={(v) => g.update({ fontFamily: v })} /></div>
    <ScrubNumber {...gp(g)} label="Size" value={element.fontSize} onChange={(v) => g.update({ fontSize: v })} step={1} min={8} max={80} suffix="px" />
    <Row label="Color"><ColorPicker {...gp(g)} against={element.background?.startsWith('#') ? element.background : paper} value={element.color} onChange={(c) => g.update({ color: c })} swatches={paletteSwatches} /></Row>
    <Row label="Ring"><ColorPicker {...gp(g)} value={element.ringColor} onChange={(c) => g.update({ ringColor: c })} swatches={paletteSwatches} /></Row>
    <Row label="Bg"><ColorPicker {...gp(g)} alpha value={element.background} onChange={(c) => g.update({ background: c })} swatches={[...paletteSwatches, 'transparent']} /></Row>
  </Section>
);
