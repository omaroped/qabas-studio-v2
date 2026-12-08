'use client';

import React, { useRef, useState } from 'react';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { ChevronDown } from 'lucide-react';
import { useEditorStore, finishHistoryGroup } from '@/lib/editor/store';
import { AnyElement, TextElement } from '@/lib/editor/types';
import { isArcType, markerColor } from './ElementContent';
import { tr } from '@/lib/i18n';

// Text effects for the selected text element: outline, shadow, arc. The tashkeel colour lives under the
// Tashkeel switch in Typography (TashkeelColourRows). A switch's own settings sit right below it in a SubCard.
// A slider drag is ONE undo step: the moves skip history and the whole drag is recorded when it ends.

/** Arabic harakat (fatha … sukun) and the dagger alif: text with any of these has tashkeel. */
export const TASHKEEL_RE = /[\u064B-\u0652\u0670]/;
type Patch = Partial<TextElement>;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label className="text-[11px] text-[var(--studio-muted)] shrink-0">{tr(label)}</Label>
      <div className="flex-1 flex items-center justify-end gap-2">{children}</div>
    </div>
  );
}

function Toggle({ on, onClick, testId }: { on: boolean; onClick: () => void; testId: string }) {
  return (
    <button data-testid={testId} onClick={onClick}
      className={`text-[10px] px-2 py-1 rounded border ${on ? 'bg-[var(--qabas-ink)] text-white border-[var(--qabas-ink)]' : 'bg-transparent border-[var(--studio-border)]'}`}>
      {tr(on ? 'On' : 'Off')}
    </button>
  );
}

function ColorPick({ value, onChange, testId, swatches }: { value: string; onChange: (c: string) => void; testId: string; swatches: string[] }) {
  return (
    <div className="flex items-center gap-1.5">
      <input data-testid={testId} type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#888888'} onChange={(e) => onChange(e.target.value)}
        className="h-6 w-6 rounded border border-[var(--studio-border)] cursor-pointer p-0" />
      {swatches.map((c, i) => <button key={`${c}-${i}`} onClick={() => onChange(c)} className="h-4 w-4 rounded-full border border-black/10" style={{ background: c }} title={c} />)}
    </div>
  );
}

function SliderRow({ label, value, min, max, step = 1, onChange, onEnd, testId, suffix = 'px' }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; onEnd: () => void; testId: string; suffix?: string }) {
  // a key press calls onValueCommit BEFORE its onValueChange: ending the step after it keeps each press its own undo step
  return (
    <Row label={label}>
      <div className="flex items-center gap-2 w-40">
        <Slider data-testid={testId} value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} onValueCommit={() => queueMicrotask(onEnd)} className="flex-1" />
        <span className="text-[10px] text-[var(--studio-muted)] w-10 text-end tabular-nums">{value}{suffix}</span>
      </div>
    </Row>
  );
}

/** The settings that belong to the switch just above: indented, tied to it by a line on the start side. */
export function SubCard({ children, testId }: { children: React.ReactNode; testId?: string }) {
  return (
    <div data-testid={testId} className="ms-1 space-y-2.5 rounded-md border-s-2 border-[var(--studio-border)] bg-black/[0.025] p-2">
      {children}
    </div>
  );
}

/** Tashkeel colour switch and its colour, and the tashkeel distance, shown under the Tashkeel With / Without switch. */
export const TashkeelColourRows: React.FC<{ element: TextElement }> = ({ element }) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  const palette = useEditorStore((s) => s.currentPost()?.palette);
  const dragStart = useRef<ReturnType<typeof useEditorStore.getState> | null>(null);
  if (!palette) return null;
  const set = (patch: Patch) => updateElement(element.id, patch as Partial<AnyElement>);
  // slider: live preview without history, one undo entry on release
  const slide = (patch: Patch) => { if (!dragStart.current) dragStart.current = useEditorStore.getState(); updateElement(element.id, patch as Partial<AnyElement>, { skipHistory: true }); };
  const slideEnd = () => { if (dragStart.current) finishHistoryGroup(dragStart.current); dragStart.current = null; };
  const swatches = [palette.accent, palette.ink, palette.paper, palette.muted, '#D4A017', '#B8312F'];
  return (
    <>
      {/* + moves marks above the letters up and marks below down (0 = where the font puts them) */}
      <SliderRow onEnd={slideEnd} label="Distance" testId="tashkeel-distance" value={element.tashkeelDistance ?? 0} min={-10} max={40} suffix="%" onChange={(v) => slide({ tashkeelDistance: v || undefined })} />
      <Row label="Tashkeel colour">
        <Toggle testId="tashkeel-color-toggle" on={!!element.tashkeelColor} onClick={() => set({ tashkeelColor: element.tashkeelColor ? undefined : '#D4A017' })} />
      </Row>
      {element.tashkeelColor && <Row label="Colour"><ColorPick swatches={swatches} testId="tashkeel-color" value={markerColor(element.tashkeelColor, palette)} onChange={(c) => set({ tashkeelColor: c })} /></Row>}
    </>
  );
};

export const TextEffectsSection: React.FC<{ element: TextElement }> = ({ element }) => {
  const [open, setOpen] = useState(false);
  const updateElement = useEditorStore((s) => s.updateElement);
  const palette = useEditorStore((s) => s.currentPost()?.palette);
  const dragStart = useRef<ReturnType<typeof useEditorStore.getState> | null>(null);
  if (!palette) return null;
  const set = (patch: Patch) => updateElement(element.id, patch as Partial<AnyElement>);
  // slider: live preview without history, one undo entry on release
  const slide = (patch: Patch) => { if (!dragStart.current) dragStart.current = useEditorStore.getState(); updateElement(element.id, patch as Partial<AnyElement>, { skipHistory: true }); };
  const slideEnd = () => { if (dragStart.current) finishHistoryGroup(dragStart.current); dragStart.current = null; };
  const swatches = [palette.accent, palette.ink, palette.paper, palette.muted, '#D4A017', '#B8312F'];
  const colour = (v: string | undefined, fallback: string) => (v ? markerColor(v, palette) : fallback);

  const hasCustomShadow = element.shadowBlur != null || element.shadowX != null || element.shadowY != null || element.shadowColor != null;
  const shadowOn = !!element.shadow || hasCustomShadow;

  return (
    <Collapsible open={open} onOpenChange={setOpen} data-testid="text-effects" className="border-b border-[var(--studio-border)]">
      <CollapsibleTrigger data-testid="text-effects-toggle" className="group flex w-full items-center justify-between px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--studio-muted)] hover:bg-black/[0.025] hover:text-neutral-700 transition-colors">
        <span>{tr('Text effects')}</span>
        <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${open ? '' : '-rotate-90'} group-hover:text-neutral-500`} />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="px-4 pb-4 pt-1 space-y-3.5">
          <Row label="Outline">
            <Toggle testId="outline-toggle" on={!!element.strokeWidth} onClick={() => set(element.strokeWidth ? { strokeWidth: undefined } : { strokeWidth: 3, strokeColor: element.strokeColor ?? palette.paper })} />
          </Row>
          {!!element.strokeWidth && (
            <SubCard>
              <SliderRow onEnd={slideEnd} label="Width" testId="outline-width" value={element.strokeWidth} min={0.5} max={20} step={0.5} onChange={(v) => slide({ strokeWidth: v })} />
              <Row label="Colour"><ColorPick swatches={swatches} testId="outline-color" value={colour(element.strokeColor, palette.paper)} onChange={(c) => set({ strokeColor: c })} /></Row>
            </SubCard>
          )}

          <Row label="Shadow">
            <Toggle testId="shadow-toggle" on={shadowOn} onClick={() => set(shadowOn ? { shadow: undefined, shadowBlur: undefined, shadowX: undefined, shadowY: undefined, shadowColor: undefined } : { shadow: true })} />
          </Row>
          {shadowOn && (
            <SubCard>
              <SliderRow onEnd={slideEnd} label="Blur" testId="shadow-blur" value={element.shadowBlur ?? 10} min={0} max={60} onChange={(v) => slide({ shadowBlur: v })} />
              <SliderRow onEnd={slideEnd} label="Offset X" testId="shadow-x" value={element.shadowX ?? 0} min={-40} max={40} onChange={(v) => slide({ shadowX: v })} />
              <SliderRow onEnd={slideEnd} label="Offset Y" testId="shadow-y" value={element.shadowY ?? 2} min={-40} max={40} onChange={(v) => slide({ shadowY: v })} />
              <Row label="Colour"><ColorPick swatches={swatches} testId="shadow-color" value={colour(element.shadowColor, '#000000')} onChange={(c) => set({ shadowColor: c })} /></Row>
            </SubCard>
          )}

          {isArcType(element) && (
            <SliderRow onEnd={slideEnd} label="Arc" testId="arc" value={element.arc ?? 0} min={-180} max={180} suffix="°" onChange={(v) => slide({ arc: v || undefined })} />
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};
