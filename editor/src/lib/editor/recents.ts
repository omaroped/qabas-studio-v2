'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Colours and fonts you used last, newest first. Saved in this browser (localStorage "qabas-recents").
const MAX_COLORS = 12;
const MAX_FONTS = 8;

interface RecentsState {
  colors: string[];
  fonts: string[];
  addColor: (c: string) => void;
  addFont: (family: string) => void;
}

const push = (list: string[], item: string, max: number) => [item, ...list.filter((x) => x.toLowerCase() !== item.toLowerCase())].slice(0, max);

export const useRecents = create<RecentsState>()(persist((set) => ({
  colors: [],
  fonts: [],
  addColor: (c) => { if (c && c !== 'transparent' && !c.startsWith('linear-gradient')) set((s) => ({ colors: push(s.colors, c, MAX_COLORS) })); },
  addFont: (family) => { if (family) set((s) => ({ fonts: push(s.fonts, family, MAX_FONTS) })); },
}), { name: 'qabas-recents' }));
