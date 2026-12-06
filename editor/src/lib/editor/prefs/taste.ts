'use client';

import { create } from 'zustand';
import { Post, TextElement } from '../types';
import { familyName, useFonts } from '../text/fonts';

// Client side of the taste memory (data/taste.json + data/feedback.jsonl).
interface TasteState {
  bannedFonts: string[];
  rules: string[];
  favoriteFonts: string[];    // fonts you starred, newest first (they sit at the very top)
  unfavoriteFonts: string[];  // master fonts you un-starred
  toggleFavorite: (family: string, isFavNow: boolean) => Promise<void>;
  loaded: boolean;
  load: () => Promise<void>;
  save: (patch: { bannedFonts?: string[]; rules?: string[]; favoriteFonts?: string[]; unfavoriteFonts?: string[] }) => Promise<void>;
  banFont: (family: string) => Promise<void>;
  unbanFont: (family: string) => Promise<void>;
  addRule: (rule: string) => Promise<void>;
  removeRule: (index: number) => Promise<void>;
}

export const useTaste = create<TasteState>((set, get) => ({
  bannedFonts: [], rules: [], favoriteFonts: [], unfavoriteFonts: [], loaded: false,
  load: async () => {
    const t = await (await fetch('/api/taste')).json();
    set({ bannedFonts: t.bannedFonts ?? [], rules: t.rules ?? [], favoriteFonts: t.favoriteFonts ?? [], unfavoriteFonts: t.unfavoriteFonts ?? [], loaded: true });
  },
  save: async (patch) => {
    set(patch as Partial<TasteState>);
    const t = await (await fetch('/api/taste', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bannedFonts: get().bannedFonts, rules: get().rules, favoriteFonts: get().favoriteFonts, unfavoriteFonts: get().unfavoriteFonts }) })).json();
    set({ bannedFonts: t.bannedFonts, rules: t.rules, favoriteFonts: t.favoriteFonts ?? [], unfavoriteFonts: t.unfavoriteFonts ?? [] });
  },
  banFont: (f) => get().save({ bannedFonts: [...get().bannedFonts.filter((x) => x !== f), f] }),
  unbanFont: (f) => get().save({ bannedFonts: get().bannedFonts.filter((x) => x !== f) }),
  addRule: (r) => get().save({ rules: [...get().rules, r.trim()] }),
  removeRule: (i) => get().save({ rules: get().rules.filter((_, k) => k !== i) }),
  toggleFavorite: (f, isFavNow) => isFavNow
    // un-star: a master font is remembered as un-starred; any other font simply leaves the list
    ? get().save({ favoriteFonts: get().favoriteFonts.filter((x) => x !== f), unfavoriteFonts: useFonts.getState().families.some((x) => x.family === f && x.favorite) ? [...get().unfavoriteFonts.filter((x) => x !== f), f] : get().unfavoriteFonts })
    : get().save({ favoriteFonts: [f, ...get().favoriteFonts.filter((x) => x !== f)], unfavoriteFonts: get().unfavoriteFonts.filter((x) => x !== f), bannedFonts: get().bannedFonts.filter((x) => x !== f) }),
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

/** Is this font a favorite? Starred by you, or one of the master fonts you haven't un-starred. */
export function isFavorite(f: { family: string; favorite: boolean }): boolean {
  const t = useTaste.getState();
  return t.favoriteFonts.includes(f.family) || (f.favorite && !t.unfavoriteFonts.includes(f.family));
}

/** Favorites in display order: the ones you starred (newest first), then the master fonts. */
export function orderFavorites<T extends { family: string; favorite: boolean }>(list: T[]): T[] {
  const starred = useTaste.getState().favoriteFonts;
  const fav = list.filter(isFavorite);
  const rank = (x: T) => { const i = starred.indexOf(x.family); return i === -1 ? 1e6 : i; };
  return [...fav].sort((a, b) => rank(a) - rank(b));
}

if (typeof window !== 'undefined') (window as unknown as { __taste: typeof useTaste }).__taste = useTaste;
