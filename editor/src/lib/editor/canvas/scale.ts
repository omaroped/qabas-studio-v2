import type { AnyElement } from '../types';

// Shift + corner scales the whole element, not just its box: every size stored in px is multiplied by k.
// Auto-fit text needs nothing — it refits to the new box by itself.
const SCALED_KEYS = ['fontSize', 'letterSpacing', 'strokeWidth', 'boxRadius', 'shadowBlur', 'shadowX', 'shadowY', 'thickness'] as const;
export const scaledContent = (s: AnyElement, k: number): Partial<AnyElement> => {
  const src = s as unknown as Record<string, unknown>, out: Record<string, number> = {};
  for (const key of SCALED_KEYS) {
    if (key === 'fontSize' && src.fontSizeAuto) continue;
    const v = src[key];
    if (typeof v === 'number') out[key] = Math.round(v * k * 10) / 10;
  }
  return out as Partial<AnyElement>;
};
