'use client';

import React, { useEffect, useId, useState } from 'react';
import type { ImageElement } from '../types';

// Non-destructive photo filters and crop for image elements. Everything is drawn with CSS filters and an
// inline SVG filter that lives inside the element itself, so the PNG export (which serialises the DOM)
// carries it along. The original file is never modified.

export const DUO_DARK_DEFAULT = '#1B2A4A';
export const DUO_LIGHT_DEFAULT = '#F2D9A6';

type FilterFields = Pick<ImageElement, 'brightness' | 'contrast' | 'saturation' | 'tint' | 'duotone' | 'duoDark' | 'duoLight'>;

export function hasCrop(el: Pick<ImageElement, 'cropL' | 'cropT' | 'cropR' | 'cropB'>): boolean {
  return !!(el.cropL || el.cropT || el.cropR || el.cropB);
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** CSS filter chain for the photo (without blur). `duoId` is the id of the inline SVG duotone filter. */
export function photoFilterCss(el: FilterFields, duoId: string, tintId = ''): string {
  const parts: string[] = [];
  if ((el.brightness ?? 100) !== 100) parts.push(`brightness(${(el.brightness ?? 100) / 100})`);
  if ((el.contrast ?? 100) !== 100) parts.push(`contrast(${(el.contrast ?? 100) / 100})`);
  if ((el.saturation ?? 100) !== 100) parts.push(`saturate(${(el.saturation ?? 100) / 100})`);
  if (el.tint) parts.push(`sepia(${((el.tint ?? 0) / 100) * 0.6})`, `url(#${tintId})`);
  if (el.duotone) parts.push(`url(#${duoId})`);
  return parts.join(' ');
}

/** Inline SVG filter for the warm tint: pulls blue (and a little green) down, so whites go cream and blues go dull. */
export const TintDefs: React.FC<{ id: string; amount: number }> = ({ id, amount }) => {
  const k = amount / 100;
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <filter id={id} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
          <feColorMatrix type="matrix" values={`1 0 0 0 0  0 ${1 - 0.1 * k} 0 0 0  0 0 ${1 - 0.4 * k} 0 0  0 0 0 1 0`} />
        </filter>
      </defs>
    </svg>
  );
};

/** Inline SVG filter: greyscale, then map black to the dark colour and white to the light colour. */
export const DuotoneDefs: React.FC<{ id: string; dark: string; light: string }> = ({ id, dark, light }) => {
  const [dr, dg, db] = hexToRgb(dark).map((v) => v / 255);
  const [lr, lg, lb] = hexToRgb(light).map((v) => v / 255);
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <filter id={id} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
          <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0" />
          <feComponentTransfer>
            <feFuncR type="table" tableValues={`${dr} ${lr}`} />
            <feFuncG type="table" tableValues={`${dg} ${lg}`} />
            <feFuncB type="table" tableValues={`${db} ${lb}`} />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  );
};

/** Natural pixel size of an image source (null until it has loaded). */
export function useNaturalSize(src: string): { w: number; h: number } | null {
  const [size, setSize] = useState<{ w: number; h: number; src: string } | null>(null);
  useEffect(() => {
    if (!src) return;
    let alive = true;
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => { if (alive) setSize({ w: im.naturalWidth, h: im.naturalHeight, src }); };
    im.onerror = () => console.error('Could not read the size of the photo for cropping:', src.slice(0, 80));
    im.src = src;
    return () => { alive = false; };
  }, [src]);
  return size && size.src === src ? size : null;
}

/** Placement of the full photo inside the box so that only the cropped rectangle shows, in % of the box. */
export function cropPlacement(
  el: Pick<ImageElement, 'cropL' | 'cropT' | 'cropR' | 'cropB' | 'fit'>,
  nat: { w: number; h: number },
  boxAspect: number, // box width / box height
): { left: number; top: number; width: number; height: number } {
  const l = Math.min(90, el.cropL ?? 0) / 100, t = Math.min(90, el.cropT ?? 0) / 100;
  const r = Math.min(90, el.cropR ?? 0) / 100, b = Math.min(90, el.cropB ?? 0) / 100;
  const cw = Math.max(0.05, 1 - l - r), ch = Math.max(0.05, 1 - t - b);
  const cropAspect = (nat.w * cw) / (nat.h * ch);
  const cover = el.fit !== 'contain';
  // true: the cropped rectangle's width is made equal to the box width
  const byWidth = cover ? cropAspect < boxAspect : cropAspect > boxAspect;
  // units of box height (box height = 1)
  const shownW = byWidth ? boxAspect : cropAspect;
  const shownH = byWidth ? boxAspect / cropAspect : 1;
  const fullW = shownW / cw, fullH = shownH / ch;
  const cx = l + cw / 2, cy = t + ch / 2;
  return {
    left: ((boxAspect / 2 - cx * fullW) / boxAspect) * 100,
    top: (0.5 - cy * fullH) * 100,
    width: (fullW / boxAspect) * 100,
    height: fullH * 100,
  };
}

/** The photo itself: the plain <img> when not cropped (unchanged look), the cropped placement otherwise. */
export const PhotoImg: React.FC<{
  el: ImageElement; src: string; radius: number; boxAspect: number; blurPx: number;
}> = ({ el, src, radius, boxAspect, blurPx }) => {
  const rid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const duoId = `duo${rid}`, tintId = `tin${rid}`;
  const nat = useNaturalSize(hasCrop(el) ? src : '');
  const chain = [photoFilterCss(el, duoId, tintId), blurPx ? `blur(${blurPx}px)` : ''].filter(Boolean).join(' ') || undefined;
  const duo = el.duotone ? <DuotoneDefs id={duoId} dark={el.duoDark || DUO_DARK_DEFAULT} light={el.duoLight || DUO_LIGHT_DEFAULT} /> : null;
  const tintDefs = el.tint ? <TintDefs id={tintId} amount={el.tint} /> : null;
  const scale = blurPx ? 'scale(1.06)' : undefined;
  if (hasCrop(el) && nat) {
    const p = cropPlacement(el, nat, boxAspect);
    return (
      <>
        {duo}{tintDefs}
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: `${radius}px`, filter: chain, transform: scale }}>
          <img data-testid="image-cropped" src={src} alt="" crossOrigin="anonymous"
            style={{ position: 'absolute', left: `${p.left}%`, top: `${p.top}%`, width: `${p.width}%`, height: `${p.height}%`, maxWidth: 'none' }} />
        </div>
      </>
    );
  }
  return (
    <>
      {duo}{tintDefs}
      <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: el.fit, objectPosition: el.objectPosition, borderRadius: `${radius}px`, filter: chain, transform: scale }} crossOrigin="anonymous" />
    </>
  );
};
