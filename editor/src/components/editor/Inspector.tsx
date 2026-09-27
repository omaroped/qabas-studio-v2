'use client';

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
import { ChevronDown, RotateCcw, Copy, Trash2, ArrowUp, ArrowDown, ChevronsUpDown, AlertTriangle, Lock, Unlock, Eye, EyeOff } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { FontPicker } from './FontPicker';
import { QAList } from './QAList';
import { STYLE_PRESETS } from '@/lib/styles/presets';
import { TEXTURES } from '@/lib/styles/textures';
import { PROFILE_PRESETS, presetById } from '@/lib/styles/profilePresets';
import { tr, useLang } from '@/lib/i18n';
import { STYLE_AR } from '@/lib/styles/presets';
import { FORMAT_DIMENSIONS, AnyElement, TextElement, PostFormat, TextAlign, BaytLayout, Post } from '@/lib/editor/types';

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="border-b border-[var(--studio-border)]">
      <CollapsibleTrigger className="group flex w-full items-center justify-between px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--studio-muted)] hover:bg-black/[0.025] hover:text-neutral-700 transition-colors">
        <span>{tr(title)}</span>
        <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${open ? '' : '-rotate-90'} group-hover:text-neutral-500`} />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="px-4 pb-4 pt-1 space-y-3.5">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label className="text-[11px] text-[var(--studio-muted)] shrink-0">{tr(label)}</Label>
      <div className="flex-1 flex items-center justify-end gap-2">{children}</div>
    </div>
  );
}

function NumberField({ value, onChange, step = 0.1, min, max, suffix, testId }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string; testId?: string }) {
  return (
    <div className="flex items-center gap-1 w-24">
      <Input
        data-testid={testId}
        type="number"
        value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        className="h-7 text-xs w-full"
      />
      {suffix && <span className="text-[10px] text-[var(--studio-muted)]">{suffix}</span>}
    </div>
  );
}

function ColorField({ value, onChange, swatches, testId }: { value: string; onChange: (v: string) => void; swatches?: string[]; testId?: string }) {
  // If value is a gradient string, fall back to a neutral color for the picker
  const isGradient = value.startsWith('linear-gradient') || value.startsWith('rgba') || value === 'transparent';
  return (
    <div className="flex items-center gap-1.5">
      <input
        data-testid={testId}
        type="color"
        value={isGradient ? '#888888' : value}
        onChange={(e) => onChange(e.target.value)}
        className="h-6 w-6 rounded border border-[var(--studio-border)] cursor-pointer p-0"
      />
      {swatches && swatches.length > 0 && (
        <div className="flex items-center gap-1">
          {swatches.map((c, i) => {
            if (c.startsWith('linear-gradient') || c === 'transparent') {
              return (
                <button key={`${c}-${i}`} onClick={() => onChange(c)} className="h-4 w-4 rounded border border-[var(--studio-border)]" style={{ background: c === 'transparent' ? 'transparent' : c }} title={c.slice(0, 24)} />
              );
            }
            return <button key={`${c}-${i}`} onClick={() => onChange(c)} className="h-4 w-4 rounded-full border border-black/10" style={{ background: c }} title={c} />;
          })}
        </div>
      )}
    </div>
  );
}

export const Inspector: React.FC = () => {
  useLang((st) => st.lang); // re-render on language change (children use tr())
  const post = useEditorStore((s) => s.currentPost());
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const element = post?.elements.find((e) => e.id === selectedElementId) || null;

  if (!post) return <div className="w-72 border-s border-[var(--studio-border)] bg-[var(--studio-panel-bg)]" />;

  if (!element) return <PostInspector />;

  return <ElementInspector element={element} post={post} />;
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
        <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)]">{tr('Post')}</div>
        <div className="text-sm font-medium mt-0.5">{ar ? STYLE_AR[post.styleId]?.name ?? post.styleId : STYLE_PRESETS.find((x) => x.id === post.styleId)?.name ?? post.styleId}</div>
      </div>
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <Section title="Document">
          <Row label="Title">
            <Input value={post.title} onChange={(e) => updatePost({ title: e.target.value })} className="h-7 text-xs w-40" />
          </Row>
          <Row label="Format">
            <Select value={post.format} onValueChange={(v) => setFormat(v as PostFormat)}>
              <SelectTrigger className="h-7 text-xs w-40"><SelectValue /></SelectTrigger>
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

        <Section title="Look">
          <Select value={post.followProfile === false ? (post.presetId ?? 'style') : 'profile'} onValueChange={setPostLook}>
            <SelectTrigger data-testid="post-look" className="h-7 text-xs w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="profile"><span className="text-xs">{tr('Follow profile ({name})', { name: (ar ? presetById(activePresetId)?.nameAr : presetById(activePresetId)?.name) ?? tr('style colours') })}</span></SelectItem>
              {PROFILE_PRESETS.map((p) => <SelectItem key={p.id} value={p.id}><span className="text-xs">{tr('{name} — this post only', { name: ar ? p.nameAr : p.name })}</span></SelectItem>)}
              <SelectItem value="style"><span className="text-xs">{tr('Style colours — this post only')}</span></SelectItem>
            </SelectContent>
          </Select>
        </Section>

        <Section title="Style">
          <Select value={post.styleId} onValueChange={applyStyle}>
            <SelectTrigger className="h-7 text-xs w-full"><SelectValue /></SelectTrigger>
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

        <Section title="Texture">
          <Select value={post.textureId} onValueChange={applyTexture}>
            <SelectTrigger data-testid="texture-select" className="h-7 text-xs w-full"><SelectValue /></SelectTrigger>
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
            <ColorField value={post.textureConfig.tint} onChange={(c) => updateTextureConfig({ tint: c })} swatches={paletteSwatches} />
          </Row>
          <Row label="Blend">
            <Select value={post.textureConfig.blend} onValueChange={(v) => updateTextureConfig({ blend: v })}>
              <SelectTrigger className="h-7 text-xs w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                {['multiply', 'screen', 'overlay', 'darken', 'lighten', 'normal'].map((b) => (
                  <SelectItem key={b} value={b}><span className="text-xs capitalize">{tr(b)}</span></SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>
        </Section>

        <Section title="Palette">
          <Row label="Paper"><ColorField value={post.palette.paper} onChange={(c) => updatePalette({ paper: c })} swatches={paletteSwatches} /></Row>
          <Row label="Ink"><ColorField value={post.palette.ink} onChange={(c) => updatePalette({ ink: c })} swatches={paletteSwatches} /></Row>
          <Row label="Accent"><ColorField value={post.palette.accent} onChange={(c) => updatePalette({ accent: c })} swatches={paletteSwatches} /></Row>
          <Row label="Muted"><ColorField value={post.palette.muted} onChange={(c) => updatePalette({ muted: c })} swatches={paletteSwatches} /></Row>
          <Row label="Panel"><ColorField value={post.palette.panel || 'transparent'} onChange={(c) => updatePalette({ panel: c })} swatches={paletteSwatches} /></Row>
          <Row label="Highlight"><ColorField value={post.palette.highlight || post.palette.accent} onChange={(c) => updatePalette({ highlight: c })} swatches={paletteSwatches} /></Row>
        </Section>
      </ScrollArea>
    </aside>
  );
};

const ElementInspector: React.FC<{ element: AnyElement; post: Post }> = ({ element, post }) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  const removeElement = useEditorStore((s) => s.removeElement);
  const duplicateElement = useEditorStore((s) => s.duplicateElement);
  const resetElementPosition = useEditorStore((s) => s.resetElementPosition);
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
          <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)]">{tr('Element')}</div>
          <div className="text-sm font-medium mt-0.5 capitalize truncate">{tr(element.type)}</div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button variant="ghost" size="icon" className={`h-7 w-7 ${element.locked ? 'text-amber-600 bg-amber-50' : ''}`} onClick={() => toggleLock(element.id)} title={tr('Lock (L)')}>{element.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}</Button>
          <Button variant="ghost" size="icon" className={`h-7 w-7 ${element.hidden ? 'text-blue-600 bg-blue-50' : ''}`} onClick={() => toggleHidden(element.id)} title={tr('Hide (H)')}>{element.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</Button>
          <div className="w-px h-5 bg-[var(--studio-border)] mx-0.5" />
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => bringToFront(element.id)} title={tr('Bring to front')}><ArrowUp className="h-3.5 w-3.5" /></Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => sendToBack(element.id)} title={tr('Send to back')}><ArrowDown className="h-3.5 w-3.5" /></Button>
        </div>
      </div>
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <Section title="Transform">
          <Row label="X"><NumberField value={element.x} onChange={(v) => updateElement(element.id, { x: v })} step={0.5} suffix="%" /></Row>
          <Row label="Y"><NumberField value={element.y} onChange={(v) => updateElement(element.id, { y: v })} step={0.5} suffix="%" /></Row>
          <Row label="Width"><NumberField value={element.width} onChange={(v) => updateElement(element.id, { width: v })} step={0.5} suffix="%" /></Row>
          <Row label="Height"><NumberField value={element.height} onChange={(v) => updateElement(element.id, { height: v })} step={0.5} suffix="%" /></Row>
          <Row label="Rotation"><NumberField value={element.rotation} onChange={(v) => updateElement(element.id, { rotation: v })} step={1} suffix="°" /></Row>
          <Row label="Opacity">
            <div className="flex items-center gap-2 w-40">
              <Slider value={[element.opacity * 100]} min={0} max={100} step={1} onValueChange={([v]) => updateElement(element.id, { opacity: v / 100 })} className="flex-1" />
              <span className="text-[10px] text-[var(--studio-muted)] w-8 text-end">{Math.round(element.opacity * 100)}%</span>
            </div>
          </Row>
          <Button variant="outline" size="sm" className="w-full h-7 text-xs" onClick={() => resetElementPosition(element.id)}>
            <RotateCcw className="h-3 w-3 me-1.5" /> {tr('Reset position')}
          </Button>
        </Section>

        {isText && <TypographySection element={element as TextElement} updateElement={updateElement} paletteSwatches={paletteSwatches} overflowWarning={overflowWarning} />}

        {element.type === 'image' && <ImageSection element={element as any} updateElement={updateElement} />}
        {element.type === 'rule' && <RuleSection element={element as any} updateElement={updateElement} paletteSwatches={paletteSwatches} />}
        {element.type === 'dots' && <DotsSection element={element as any} updateElement={updateElement} paletteSwatches={paletteSwatches} />}
        {element.type === 'seal' && <SealSection element={element as any} updateElement={updateElement} paletteSwatches={paletteSwatches} />}

        <Section title="Actions" defaultOpen={false}>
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

const TypographySection: React.FC<{ element: TextElement; updateElement: (id: string, patch: Partial<AnyElement>) => void; paletteSwatches: string[]; overflowWarning: React.ReactNode }> = ({ element, updateElement, paletteSwatches, overflowWarning }) => {
  const post = useEditorStore((s) => s.currentPost());
  return (
    <Section title="Typography">
      {overflowWarning}
      <Row label="Content">
        <Textarea data-testid="content-input"
          value={element.text}
          onChange={(e) => updateElement(element.id, { text: e.target.value } as Partial<AnyElement>)}
          className="text-xs min-h-[64px] w-full"
          dir="rtl"
        />
      </Row>
      <div className="text-[10px] text-[var(--studio-muted)] leading-relaxed bg-black/[0.02] rounded p-2">
        <div className="font-semibold mb-0.5">{tr('Style part of the text')}</div>
        {tr('Double-click the text on the canvas, select words, use the toolbar. Or type:')} <span dir="ltr" className="inline-block">==highlight== · *accent* · **bold** · [[tag]] · {'{muted|colour}'}</span>
      </div>
      <div className="space-y-1.5">
        <Label className="text-[11px] text-[var(--studio-muted)]">{tr('Font')}</Label>
        <FontPicker testId="font-picker" value={element.fontFamily} sample={element.text.replace(/==|\*\*|\*|\[\[|\]\]/g, '')} onChange={(v) => updateElement(element.id, { fontFamily: v } as Partial<AnyElement>)} />
      </div>
      <Row label="Auto-fit">
        <button
          data-testid="autofit-toggle"
          onClick={() => updateElement(element.id, { fontSizeAuto: !element.fontSizeAuto } as Partial<AnyElement>)}
          className={`text-[10px] px-2 py-1 rounded border ${element.fontSizeAuto ? 'bg-black text-white border-black' : 'bg-transparent border-[var(--studio-border)]'}`}
        >
          {element.fontSizeAuto ? tr('ON') : tr('OFF')}
        </button>
      </Row>
      <Row label="Size">
        <div className="flex items-center gap-2 w-40">
          <Slider value={[element.fontSize]} min={8} max={300} step={1} onValueChange={([v]) => updateElement(element.id, { fontSize: v, fontSizeAuto: false } as Partial<AnyElement>)} className="flex-1" disabled={element.fontSizeAuto} />
          <NumberField testId="size-input" value={element.fontSize} onChange={(v) => updateElement(element.id, { fontSize: v, fontSizeAuto: false } as Partial<AnyElement>)} step={1} min={8} max={300} />
        </div>
      </Row>
      <Row label="Line H">
        <div className="flex items-center gap-2 w-40">
          <Slider value={[element.lineHeight * 100]} min={80} max={300} step={5} onValueChange={([v]) => updateElement(element.id, { lineHeight: v / 100 } as Partial<AnyElement>)} className="flex-1" />
          <NumberField value={element.lineHeight} onChange={(v) => updateElement(element.id, { lineHeight: v } as Partial<AnyElement>)} step={0.05} />
        </div>
      </Row>
      <Row label="Tracking">
        <div className="flex items-center gap-2 w-40">
          <Slider value={[element.letterSpacing]} min={-5} max={20} step={0.5} onValueChange={([v]) => updateElement(element.id, { letterSpacing: v } as Partial<AnyElement>)} className="flex-1" />
          <NumberField value={element.letterSpacing} onChange={(v) => updateElement(element.id, { letterSpacing: v } as Partial<AnyElement>)} step={0.5} />
        </div>
      </Row>
      <Row label="Weight">
        <Select value={String(element.fontWeight)} onValueChange={(v) => updateElement(element.id, { fontWeight: parseInt(v) } as Partial<AnyElement>)}>
          <SelectTrigger className="h-7 text-xs w-24"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[300, 400, 500, 600, 700, 800, 900].map((w) => (
              <SelectItem key={w} value={String(w)}>{w}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Row>
      <Row label="Align">
        <div className="flex items-center gap-1">
          {(['right', 'center', 'left', 'justify'] as TextAlign[]).map((a) => (
            <button
              key={a}
              onClick={() => updateElement(element.id, { textAlign: a } as Partial<AnyElement>)}
              className={`text-[10px] px-2 py-1 rounded border ${element.textAlign === a ? 'bg-black text-white border-black' : 'bg-transparent border-[var(--studio-border)]'}`}
              title={a}
            >{a === 'right' ? '⇥' : a === 'center' ? '↔' : a === 'left' ? '⇤' : '☰'}</button>
          ))}
        </div>
      </Row>
      <Row label="Color">
        <ColorField value={element.color} onChange={(c) => updateElement(element.id, { color: c } as Partial<AnyElement>)} swatches={paletteSwatches} />
      </Row>
      {/[\u064B-\u0652]/.test(element.text) && (
        <Row label="Tashkeel">
          <div className="flex items-center gap-1">
            {[false, true].map((hide) => (
              <button key={String(hide)} data-testid={hide ? 'tashkeel-hide' : 'tashkeel-show'}
                onClick={() => updateElement(element.id, { hideTashkeel: hide } as Partial<AnyElement>)}
                className={`text-[10px] px-2 py-1 rounded border ${!!element.hideTashkeel === hide ? 'bg-black text-white border-black' : 'bg-transparent border-[var(--studio-border)]'}`}
              >{hide ? tr('Without') : tr('With')}</button>
            ))}
          </div>
        </Row>
      )}
      {element.text.includes('==') && (
        <div className="space-y-2.5 rounded-md bg-black/[0.025] p-2">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--studio-muted)]">{tr('Highlight bar')}</div>
          <Row label="Colour"><ColorField value={(element.highlightColor && element.highlightColor.startsWith('#')) ? element.highlightColor : (post?.palette.highlight || post?.palette.accent || '#E9D9A6')} onChange={(c) => updateElement(element.id, { highlightColor: c } as Partial<AnyElement>)} swatches={[...(post?.palette.highlight ? [post.palette.highlight] : []), ...paletteSwatches]} testId="hl-color" /></Row>
          <Row label="Height">
            <div className="flex items-center gap-2 w-40">
              <Slider data-testid="hl-height-slider" value={[element.highlightHeight ?? 37]} min={8} max={100} step={1} onValueChange={([v]) => updateElement(element.id, { highlightHeight: v } as Partial<AnyElement>)} className="flex-1" />
              <NumberField testId="hl-height" value={element.highlightHeight ?? 37} onChange={(v) => updateElement(element.id, { highlightHeight: Math.max(5, Math.min(100, v)) } as Partial<AnyElement>)} step={1} suffix="%" />
            </div>
          </Row>
          <Row label="Position">
            <div className="flex items-center gap-2 w-40">
              <Slider value={[element.highlightLift ?? 8]} min={0} max={60} step={1} onValueChange={([v]) => updateElement(element.id, { highlightLift: v } as Partial<AnyElement>)} className="flex-1" />
              <NumberField testId="hl-lift" value={element.highlightLift ?? 8} onChange={(v) => updateElement(element.id, { highlightLift: Math.max(0, Math.min(90, v)) } as Partial<AnyElement>)} step={1} suffix="%" />
            </div>
          </Row>
        </div>
      )}
      {element.type === 'verse' && (
        <Row label="Bayt">
          <Select value={(element as any).baytLayout || 'stacked'} onValueChange={(v) => updateElement(element.id, { baytLayout: v as BaytLayout } as Partial<AnyElement>)}>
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
          <button
            onClick={() => updateElement(element.id, { boxed: !element.boxed } as Partial<AnyElement>)}
            className={`text-[10px] px-2 py-1 rounded border ${element.boxed ? 'bg-black text-white border-black' : 'bg-transparent border-[var(--studio-border)]'}`}
          >
            {element.boxed ? tr('ON') : tr('OFF')}
          </button>
        </Row>
      )}
      {element.boxed && (
        <>
          <Row label="Box bg"><ColorField value={element.boxBg || post?.palette?.ink || '#1a1a1a'} onChange={(c) => updateElement(element.id, { boxBg: c } as Partial<AnyElement>)} swatches={paletteSwatches} /></Row>
          <Row label="Box fg"><ColorField value={element.boxColor || post?.palette?.paper || '#fff'} onChange={(c) => updateElement(element.id, { boxColor: c } as Partial<AnyElement>)} swatches={paletteSwatches} /></Row>
        </>
      )}
    </Section>
  );
};

const ImageSection: React.FC<{ element: any; updateElement: (id: string, patch: Partial<AnyElement>) => void }> = ({ element, updateElement }) => {
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => updateElement(element.id, { src: reader.result as string });
    reader.readAsDataURL(file);
  };
  return (
    <Section title="Image">
      <input type="file" accept="image/*" onChange={onFile} className="text-[10px] w-full" />
      {element.src && <img src={element.src} alt="" className="w-full h-20 object-cover rounded border border-[var(--studio-border)]" />}
      <Row label="Fit">
        <Select value={element.fit} onValueChange={(v) => updateElement(element.id, { fit: v as 'cover' | 'contain' })}>
          <SelectTrigger className="h-7 text-xs w-32"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="cover">{tr('Cover')}</SelectItem><SelectItem value="contain">{tr('Contain')}</SelectItem></SelectContent>
        </Select>
      </Row>
      <Row label="Position">
        <Select value={element.objectPosition} onValueChange={(v) => updateElement(element.id, { objectPosition: v as 'center' | 'top' | 'bottom' })}>
          <SelectTrigger className="h-7 text-xs w-32"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="center">{tr('Center')}</SelectItem><SelectItem value="top">{tr('Top')}</SelectItem><SelectItem value="bottom">{tr('Bottom')}</SelectItem></SelectContent>
        </Select>
      </Row>
      <Row label="Fade mask">
        <button onClick={() => updateElement(element.id, { fadeMask: !element.fadeMask })} className={`text-[10px] px-2 py-1 rounded border ${element.fadeMask ? 'bg-black text-white border-black' : 'bg-transparent border-[var(--studio-border)]'}`}>{element.fadeMask ? tr('ON') : tr('OFF')}</button>
      </Row>
      <Row label="Radius">
        <div className="flex items-center gap-2 w-40">
          <Slider value={[element.borderRadius]} min={0} max={50} step={1} onValueChange={([v]) => updateElement(element.id, { borderRadius: v })} className="flex-1" />
          <NumberField value={element.borderRadius} onChange={(v) => updateElement(element.id, { borderRadius: v })} step={1} suffix="%" />
        </div>
      </Row>
    </Section>
  );
};

const RuleSection: React.FC<{ element: any; updateElement: (id: string, patch: Partial<AnyElement>) => void; paletteSwatches: string[] }> = ({ element, updateElement, paletteSwatches }) => (
  <Section title="Rule">
    <Row label="Color"><ColorField value={element.color} onChange={(c) => updateElement(element.id, { color: c })} swatches={paletteSwatches} /></Row>
    <Row label="Thickness">
      <div className="flex items-center gap-2 w-40">
        <Slider value={[element.thickness]} min={0.5} max={20} step={0.5} onValueChange={([v]) => updateElement(element.id, { thickness: v })} className="flex-1" />
        <NumberField value={element.thickness} onChange={(v) => updateElement(element.id, { thickness: v })} step={0.5} suffix="px" />
      </div>
    </Row>
  </Section>
);

const DotsSection: React.FC<{ element: any; updateElement: (id: string, patch: Partial<AnyElement>) => void; paletteSwatches: string[] }> = ({ element, updateElement, paletteSwatches }) => (
  <Section title="Dots">
    <Row label="Count"><NumberField value={element.count} onChange={(v) => updateElement(element.id, { count: Math.round(v) })} step={1} min={1} max={20} /></Row>
    <Row label="Active"><NumberField value={element.activeIndex} onChange={(v) => updateElement(element.id, { activeIndex: Math.round(v) })} step={1} min={0} max={element.count - 1} /></Row>
    <Row label="Color"><ColorField value={element.color} onChange={(c) => updateElement(element.id, { color: c })} swatches={paletteSwatches} /></Row>
    <Row label="Active"><ColorField value={element.activeColor} onChange={(c) => updateElement(element.id, { activeColor: c })} swatches={paletteSwatches} /></Row>
  </Section>
);

const SealSection: React.FC<{ element: any; updateElement: (id: string, patch: Partial<AnyElement>) => void; paletteSwatches: string[] }> = ({ element, updateElement, paletteSwatches }) => (
  <Section title="Seal">
    <Row label="Text"><Input value={element.text} onChange={(e) => updateElement(element.id, { text: e.target.value })} className="h-7 text-xs w-32" dir="rtl" /></Row>
    <div className="space-y-1.5"><Label className="text-[11px] text-[var(--studio-muted)]">{tr('Font')}</Label><FontPicker value={element.fontFamily} sample={element.text} onChange={(v) => updateElement(element.id, { fontFamily: v })} /></div>
    <Row label="Size"><NumberField value={element.fontSize} onChange={(v) => updateElement(element.id, { fontSize: v })} step={1} min={8} max={80} /></Row>
    <Row label="Color"><ColorField value={element.color} onChange={(c) => updateElement(element.id, { color: c })} swatches={paletteSwatches} /></Row>
    <Row label="Ring"><ColorField value={element.ringColor} onChange={(c) => updateElement(element.id, { ringColor: c })} swatches={paletteSwatches} /></Row>
    <Row label="Bg"><ColorField value={element.background} onChange={(c) => updateElement(element.id, { background: c })} swatches={[...paletteSwatches, 'transparent']} /></Row>
  </Section>
);
