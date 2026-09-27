'use client';

import { create } from 'zustand';
import { Post, TextElement } from './types';
import { familyName } from './fonts';

// Client side of the taste memory (data/taste.json + data/feedback.jsonl).
interface TasteState {
  bannedFonts: string[];
  rules: string[];
  loaded: boolean;
  load: () => Promise<void>;
  save: (patch: { bannedFonts?: string[]; rules?: string[] }) => Promise<void>;
  banFont: (family: string) => Promise<void>;
  unbanFont: (family: string) => Promise<void>;
  addRule: (rule: string) => Promise<void>;
  removeRule: (index: number) => Promise<void>;
}

export const useTaste = create<TasteState>((set, get) => ({
  bannedFonts: [], rules: [], loaded: false,
  load: async () => {
    const t = await (await fetch('/api/taste')).json();
    set({ bannedFonts: t.bannedFonts ?? [], rules: t.rules ?? [], loaded: true });
  },
  save: async (patch) => {
    set(patch as Partial<TasteState>);
    const t = await (await fetch('/api/taste', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bannedFonts: get().bannedFonts, rules: get().rules }) })).json();
    set({ bannedFonts: t.bannedFonts, rules: t.rules });
  },
  banFont: (f) => get().save({ bannedFonts: [...get().bannedFonts.filter((x) => x !== f), f] }),
  unbanFont: (f) => get().save({ bannedFonts: get().bannedFonts.filter((x) => x !== f) }),
  addRule: (r) => get().save({ rules: [...get().rules, r.trim()] }),
  removeRule: (i) => get().save({ rules: get().rules.filter((_, k) => k !== i) }),
}));

/** Rate the current post: the rating is stored with its style, look, fonts and texture so patterns show up over time. */
export async function sendFeedback(post: Post, rating: 'like' | 'dislike', note?: string) {
  const fonts: Record<string, string> = {};
  for (const e of post.elements) { const t = e as Partial<TextElement>; if (t.fontFamily && !fonts[e.type]) fonts[e.type] = familyName(t.fontFamily); }
  await fetch('/api/feedback', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postId: post.id, rating, note: note?.trim() || undefined, style: post.styleId, preset: post.presetId ?? null, format: post.format, fonts, texture: post.textureId, palette: post.palette }),
  });
}
