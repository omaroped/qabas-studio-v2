'use client';

import { HOSTED } from '../../hosted/mode';
import { create } from 'zustand';

// Fonts come ONLY from Omar's local font folders (see studio.config.json),
// served by /api/fonts. No Google Fonts, no network.

export type FontScript = 'arabic' | 'arabic-no-tashkeel' | 'latin';
export interface FontFamily {
  family: string;
  script: FontScript;
  favorite: boolean;
  weights: number[];
}

interface FontState {
  families: FontFamily[];
  folders: string[];
  loaded: boolean;
  load: (rescan?: boolean) => Promise<void>;
}

export const useFonts = create<FontState>((set) => ({
  families: [],
  folders: [],
  loaded: false,
  load: async (rescan = false) => {
    const res = await fetch(`/api/fonts${rescan ? '?rescan=1' : ''}`);
    const data = await res.json();
    set({ families: data.families, folders: data.folders, loaded: true });
    if (rescan && !HOSTED) {
      // refresh @font-face rules
      const link = document.getElementById('studio-fonts') as HTMLLinkElement | null;
      if (link) link.href = `/api/fonts/css?t=${Date.now()}`;
    }
  },
}));

/** Stored element fonts are family names; old posts may hold a CSS stack like '"Amiri", serif'. */
export function familyName(fontFamily: string): string {
  return fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
}

/** CSS font-family value. A generic fallback keeps text visible; QA flags any glyph the chosen font lacks. */
export function cssFamily(fontFamily: string): string {
  const name = familyName(fontFamily);
  return `"${name}", "Qabas Missing Glyph", serif`;
}

export const SCRIPT_LABEL: Record<FontScript, string> = {
  arabic: 'Arabic + tashkeel',
  'arabic-no-tashkeel': 'Arabic, no tashkeel',
  latin: 'Latin only',
};

export const TASHKEEL_SAMPLE = 'وَقُلْ رَبِّ زِدْنِي عِلْمًا';
