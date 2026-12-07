import type { Palette } from '../types';
import type { ImageComposition, ImageLayout } from './imageComposition';

/** An "ink" look draws its cover, closing, quote and photo slides dark (light text on dark paper). */
export const isDarkSlide = (look: ImageComposition['look'], layout: ImageLayout) => look === 'ink' && layout !== 'editorial';

export function paletteForComposition(look: ImageComposition['look'], layout: ImageLayout): Palette {
  if (isDarkSlide(look, layout)) return { paper: '#291B15', ink: '#F6E9D1', accent: '#D5A476', muted: '#BA8B68' };
  return layout === 'quote' ? { paper: '#ECE0CA', ink: '#36251C', accent: '#805038', muted: '#936E54' }
    : { paper: '#F7EFE1', ink: '#30231A', accent: '#805038', muted: '#936E54' };
}
