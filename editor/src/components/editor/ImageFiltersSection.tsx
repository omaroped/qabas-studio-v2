'use client';

import React from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { tr } from '@/lib/i18n';
import type { ImageElement } from '@/lib/editor/types';
import { DUO_DARK_DEFAULT, DUO_LIGHT_DEFAULT } from '@/lib/editor/canvas/imageFilters';
import { assetUrl } from '@/lib/hosted/assets';
import { ScrubNumber } from './controls/ScrubNumber';
import { ColorPicker } from './controls/ColorPicker';
import type { Gesture } from './controls/useElementGesture';

// Inspector rows for photo filters (brightness, contrast, saturation, warm tint, duotone) and the crop.
// Each slider / scrub drag is one undo step (the gesture handed in from the Inspector).

const gp = (g: Gesture) => ({ onGestureStart: g.start, onGestureEnd: g.end });
const sp = (g: Gesture) => ({ onPointerDown: g.start, onWheelStart: g.start, onValueCommit: () => g.end(true) });

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={tr(label)} className="flex items-center justify-between gap-3">
      <Label className="text-[11px] text-[var(--studio-muted)] shrink-0">{tr(label)}</Label>
      <div className="flex-1 flex items-center justify-end gap-2">{children}</div>
    </div>
  );
}

type NumKey = 'brightness' | 'contrast' | 'saturation' | 'tint' | 'cropL' | 'cropT' | 'cropR' | 'cropB';

const Scrub: React.FC<{ g: Gesture; id: string; label: string; field: NumKey; value: number; min: number; max: number }> = ({ g, id, label, field, value, min, max }) => (
  <Row label={label}>
    <div className="flex items-center gap-2 w-40">
      <Slider {...sp(g)} data-testid={`${id}-slider`} value={[value]} min={min} max={max} step={1} onValueChange={([v]) => g.update({ [field]: v })} className="flex-1" />
      <ScrubNumber {...gp(g)} testId={id} value={value} onChange={(v) => g.update({ [field]: v })} step={1} min={min} max={max} suffix="%" />
    </div>
  </Row>
);

export const ImageFiltersSection: React.FC<{ element: ImageElement; g: Gesture; paletteSwatches?: string[] }> = ({ element, g, paletteSwatches = [] }) => {
  const cropped = !!(element.cropL || element.cropT || element.cropR || element.cropB);
  const filtered = (element.brightness ?? 100) !== 100 || (element.contrast ?? 100) !== 100 || (element.saturation ?? 100) !== 100 || !!element.tint || !!element.duotone;
  const l = Math.min(90, element.cropL ?? 0), t = Math.min(90, element.cropT ?? 0), r = Math.min(90, element.cropR ?? 0), b = Math.min(90, element.cropB ?? 0);
  return (
    <div className="space-y-2.5 pt-1" data-testid="image-filters">
      <div className="text-[11px] font-medium">{tr('Photo filters')}</div>
      <Scrub g={g} id="image-brightness" label="Brightness" field="brightness" value={element.brightness ?? 100} min={0} max={200} />
      <Scrub g={g} id="image-contrast" label="Contrast" field="contrast" value={element.contrast ?? 100} min={0} max={200} />
      <Scrub g={g} id="image-saturation" label="Saturation" field="saturation" value={element.saturation ?? 100} min={0} max={200} />
      <Scrub g={g} id="image-tint" label="Warm tint" field="tint" value={element.tint ?? 0} min={0} max={100} />
      <Row label="Duotone">
        <button type="button" data-testid="image-duotone" aria-pressed={!!element.duotone} onClick={() => g.update({ duotone: !element.duotone })}
          className={`text-[10px] px-2 py-1 rounded border ${element.duotone ? 'bg-[var(--qabas-ink)] text-white border-[var(--qabas-ink)]' : 'bg-transparent border-[var(--studio-border)] hover:border-neutral-400'}`}>
          {element.duotone ? tr('ON') : tr('OFF')}
        </button>
      </Row>
      {element.duotone && (
        <div className="space-y-2.5 rounded-md bg-black/[0.025] p-2">
          <Row label="Shadows colour"><ColorPicker {...gp(g)} value={element.duoDark || DUO_DARK_DEFAULT} onChange={(c) => g.update({ duoDark: c })} swatches={paletteSwatches} /></Row>
          <Row label="Highlights colour"><ColorPicker {...gp(g)} value={element.duoLight || DUO_LIGHT_DEFAULT} onChange={(c) => g.update({ duoLight: c })} swatches={paletteSwatches} /></Row>
        </div>
      )}
      {filtered && (
        <button type="button" data-testid="image-filters-reset" className="text-[10px] underline text-[var(--studio-muted)]"
          onClick={() => g.update({ brightness: undefined, contrast: undefined, saturation: undefined, tint: undefined, duotone: undefined })}>
          {tr('Reset filters')}
        </button>
      )}
      <div className="text-[11px] font-medium pt-1">{tr('Crop')}</div>
      {element.src && (
        <div className="relative w-full h-24 rounded border border-[var(--studio-border)] overflow-hidden bg-black/5 flex items-center justify-center">
          <div className="relative max-w-full max-h-full inline-block leading-none" data-testid="crop-preview">
            <img src={assetUrl(element.src)} alt="" className="block max-w-full max-h-24 object-contain" crossOrigin="anonymous" />
            <div className="absolute inset-0 pointer-events-none" style={{
              background: 'rgba(0,0,0,0.45)',
              clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}% ${t}%, ${l}% ${100 - b}%, ${100 - r}% ${100 - b}%, ${100 - r}% ${t}%, ${l}% ${t}%)`,
            }} />
          </div>
        </div>
      )}
      <Scrub g={g} id="image-crop-left" label="Crop left" field="cropL" value={element.cropL ?? 0} min={0} max={90} />
      <Scrub g={g} id="image-crop-top" label="Crop top" field="cropT" value={element.cropT ?? 0} min={0} max={90} />
      <Scrub g={g} id="image-crop-right" label="Crop right" field="cropR" value={element.cropR ?? 0} min={0} max={90} />
      <Scrub g={g} id="image-crop-bottom" label="Crop bottom" field="cropB" value={element.cropB ?? 0} min={0} max={90} />
      {cropped && (
        <button type="button" data-testid="image-crop-reset" className="text-[10px] underline text-[var(--studio-muted)]"
          onClick={() => g.update({ cropL: undefined, cropT: undefined, cropR: undefined, cropB: undefined })}>
          {tr('Reset crop')}
        </button>
      )}
    </div>
  );
};
