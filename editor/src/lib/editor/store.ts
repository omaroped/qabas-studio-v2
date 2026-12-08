'use client';

import { create } from 'zustand';
import { resolveToken, tokenOwner } from './colorTokens';
import { HOSTED } from '../hosted/mode';
import { FONT_ALIASES } from '../hosted/assets';
import { persist } from 'zustand/middleware';
import { AnyElement, Post, PostComment, PostFormat, Palette, TextureConfig, FORMAT_DIMENSIONS, StackAnchor } from './types';
import { styleById, STYLE_PRESETS } from '../styles/presets';
import { textureById } from '../styles/textures';
import { carryText } from './text/carryText';
import { makePost, uid } from './elements';
import { registerSavedBrandKit } from './prefs/brandKitApply';
import { tr } from '../i18n';
import { presetById } from '../styles/profilePresets';
import { withLook } from '../styles/look';
import { recolorElements } from '../styles/recolor';
import { useFonts, familyName } from './text/fonts';
import { stripMarkers } from './text/markers';
import { alignElements, distributeElements, copyStyleOf, pasteStyleOnto, reorderLayers, AlignMode, DistributeAxis, CopiedStyle } from './canvas/arrange';
import { useTaste, orderFavorites } from './prefs/taste';

import { applyQuoteToPost, QuoteItem, ScholarInfo } from './library/quotes';
import { withTurathVerse } from './library/turathVerse';
import { slidesOf, numberSet, slideFrom } from './carousel/carousel';
import { applyTypeScale } from './text/typeScale';
import { flipElements, setOpacity } from './canvas/flip';
import { makeStack, unstack, dropEmptyStacks, autoStackIds, stackMates, anchorFor, stackColumn, type StackMoves } from './canvas/stack';

export type LeftDock = 'posts' | 'styles' | 'photos' | 'content' | 'quotes' | 'turath' | 'presets' | 'render' | 'layers' | 'versions' | 'template' | 'comments' | 'components';
export type ZoomMode = 'fit' | '50' | '100';

interface EditorState {
  // documents
  posts: Post[];
  currentPostId: string | null;

  // selection & view
  selectedElementId: string | null;
  // multi-select (Shift+click): every selected element, the primary one (selectedElementId) included.
  // Read it with selectedIds(state): a list that does not contain the primary is stale and means "just the primary".
  selectedElementIds: string[];
  leftDock: LeftDock;
  leftDockOpen: boolean;
  zoomMode: ZoomMode;
  showSafeArea: boolean;
  showShortcuts: boolean;
  workspacePanel: 'canvas' | 'library' | 'inspector';
  setWorkspacePanel: (panel: 'canvas' | 'library' | 'inspector') => void;
  focusMode: boolean;
  toggleFocusMode: () => void;

  // profile-wide look (data/profile.json)
  activePresetId: string | null;
  showProfileGrid: boolean;

  // clipboard (element copy/paste)
  clipboard: AnyElement | null;
  styleClipboard: CopiedStyle | null; // copy style / paste style

  // context menu (right-click on canvas element)
  contextMenu: { elementId: string; x: number; y: number } | null;

  // history (per-post). Keyed by post id; each entry is a stack of post snapshots.
  undoStack: Record<string, Post[]>;
  redoStack: Record<string, Post[]>;

  // computed getters
  currentPost: () => Post | null;
  selectedElement: () => AnyElement | null;

  // actions
  newPost: (styleId?: string, format?: PostFormat) => string;
  deletePost: (id: string) => void;
  duplicatePost: (id: string) => void;
  /** Add posts from a backup file, each with a fresh id. Returns how many were added. */
  importPosts: (posts: Post[]) => number;
  /** Carousel: a new slide after the open one, with its look (the open post becomes a set when it is not one yet). Returns the new id. */
  addSlide: (text?: string, title?: string) => string | null;
  /** Carousel: move a slide to another place in its set (0 = first). */
  moveSlide: (id: string, toIndex: number) => void;
  /** Carousel: a new set from texts, one slide each, with a style's look (default: the open post's look). Returns the slide ids. */
  makeCarousel: (parts: { text: string; title?: string }[], opts?: { styleId?: string; format?: PostFormat }) => string[];
  /** The look a new carousel copies: a fresh post of the style with the profile look (default: the open post, else Calligraphic Watermark). Not saved. */
  carouselTemplate: (opts?: { styleId?: string; format?: PostFormat }) => Post;
  /** Save ready-made slides as a new carousel set (numbered, the first one opened). Returns the slide ids. */
  commitCarousel: (slides: Post[]) => string[];
  selectPost: (id: string) => void;
  setLeftDock: (d: LeftDock) => void;
  toggleLeftDock: () => void;
  setZoomMode: (z: ZoomMode) => void;
  setShowSafeArea: (b: boolean) => void;
  setShowShortcuts: (b: boolean) => void;
  selectElement: (id: string | null) => void;

  useQuote: (quote: QuoteItem, scholar?: ScholarInfo) => void;
  /** Put a Turath verse (sadr, ajuz, poet, book) in the open post as one undo step; returns the bayt's and source line's ids. */
  useTurathVerse: (v: Parameters<typeof withTurathVerse>[1]) => { verseId: string; sourceId: string } | null;
  applyStyle: (styleId: string) => void;
  /** Put the open post's text sizes on the type scale ('snap' = nearest step, 'roles' = each role's fixed size); returns how many changed. */
  setTypeScale: (mode?: 'snap' | 'roles') => number;
  applyTexture: (textureId: string) => void;
  updateTextureConfig: (patch: Partial<TextureConfig>) => void;
  setFormat: (format: PostFormat) => void;
  updatePalette: (patch: Partial<Palette>) => void;
  updatePost: (patch: Partial<Pick<Post, 'title' | 'colorTokens' | 'paperGradient' | 'guides'>>) => void;
  setActivePreset: (id: string | null) => void;
  setPostLook: (mode: 'profile' | 'style' | string) => void;
  setShowProfileGrid: (b: boolean) => void;
  setAllTashkeel: (hide: boolean) => void;
  hideFont: (family: string) => Promise<{ replaced: number; with: string | null }>;
  exportScale: 1 | 2;
  setExportScale: (k: 1 | 2) => void;

  updateElement: (id: string, patch: Partial<AnyElement>, opts?: { skipHistory?: boolean }) => void;
  moveElement: (id: string, dxPct: number, dyPct: number) => void;
  commitDrag: (preDragPost: Post) => void;
  nudgeElement: (id: string, dxPct: number, dyPct: number) => void;
  addElement: (el: AnyElement) => void;
  removeElement: (id: string) => void;
  duplicateElement: (id: string) => void;
  resetElementPosition: (id: string) => void;
  resetLayout: () => void;
  bringToFront: (id: string) => void;
  sendToBack: (id: string) => void;
  moveElementForward: (id: string) => void;
  moveElementBackward: (id: string) => void;
  toggleLock: (id: string) => void;
  toggleHidden: (id: string) => void;
  copyElement: (id: string) => void;
  pasteElement: () => void;
  setContextMenu: (m: { elementId: string; x: number; y: number } | null) => void;
  setSelection: (ids: string[], primary?: string) => void;
  flipSelected: (axis: 'h' | 'v') => void;
  setSelectedOpacity: (opacity: number) => void;
  alignSelected: (mode: AlignMode) => void;
  distributeSelected: (axis: DistributeAxis) => void;
  copyStyle: (id: string) => void;
  pasteStyle: () => void;
  reorderLayer: (id: string, toIndex: number) => void;
  /** Auto-stack (lib/editor/canvas/stack.ts): put these elements (default: the selection) in one column; false if fewer than 2. */
  stackElements: (ids?: string[], anchor?: StackAnchor) => boolean;
  /** Stack the post's centred column in one step; returns how many elements joined. */
  autoStack: () => number;
  unstackElement: (id: string) => void;
  setStackAnchor: (stackId: string, anchor: StackAnchor) => void;
  /** Positions found by measuring the canvas (and the gaps of `measured` pending stacks): not an undo step (undo brings back the change that caused them). */
  applyStackLayout: (postId: string, moves: StackMoves, measured?: string[]) => void;
  /** Comments (lib/editor/comments.ts): the open post's new comment list as one undo step; `fn` returns null for no change. */
  editComments: (fn: (post: Post) => PostComment[] | null) => boolean;

  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
}

export const MAX_HISTORY = 60;
/** True while undo / redo puts a saved copy back (lib/editor/components.ts then updates the other posts without new undo steps). */
export const history = { restoring: false };

function snapshot(post: Post): Post {
  return JSON.parse(JSON.stringify(post));
}

/** Undo / redo bring back one slide's saved copy, but its place in the carousel and its counters ("03 / 07") belong to
 *  the set as it is now: keep the set's current numbering, so the slide never shows a number another slide has. */
function withCurrentNumbering(restored: Post, current: Post, posts: Post[]): Post {
  if (!current.carousel) return restored;
  const back: Post = { ...restored, carousel: current.carousel, format: current.format };
  const set = slidesOf(posts.map((p) => (p.id === current.id ? back : p)), current.carousel.id);
  return numberSet(set, current.carousel.id).get(back.id) ?? back;
}

/** After a look changed fonts: any element whose new font cannot draw its text goes back to its previous font. */
async function guardFonts(pairs: { before: Post; after: Post }[]) {
  const items: { id: string; family: string; text: string; postId: string; prev: string; checked: string }[] = [];
  for (const { before, after } of pairs) {
    for (const el of after.elements) {
      const old = before.elements.find((e) => e.id === el.id) as { fontFamily?: string } | undefined;
      const now = el as { fontFamily?: string; text?: string };
      if (!now.fontFamily || !old?.fontFamily || now.fontFamily === old.fontFamily || !now.text) continue;
      items.push({ id: `${after.id}:${el.id}`, family: familyName(now.fontFamily), text: stripMarkers(now.text), postId: after.id, prev: old.fontFamily, checked: now.fontFamily });
    }
  }
  if (!items.length) return;
  try {
    const res = await fetch('/api/fonts/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: items.map(({ id, family, text }) => ({ id, family, text })) }) });
    if (!res.ok) throw new Error(`font check failed (${res.status})`);
    const { results } = await res.json();
    const bad = items.filter((i) => (results?.[i.id] ?? []).length > 0);
    if (!bad.length) return;
    useEditorStore.setState((s) => ({
      posts: s.posts.map((p) => {
        const mine = bad.filter((b) => b.postId === p.id);
        if (!mine.length) return p;
        let changed = false;
        const elements = p.elements.map((e) => {
          const b = mine.find((m) => m.id === `${p.id}:${e.id}`);
          // only undo the look's font: a font picked by hand while the check ran stays
          if (!b || (e as { fontFamily?: string }).fontFamily !== b.checked) return e;
          changed = true;
          return { ...e, fontFamily: b.prev } as AnyElement;
        });
        return changed ? { ...p, elements } : p;
      }),
    }));
  } catch (e) { console.warn('Checking the new fonts failed; QA will still flag missing letters', e); }
}

/** A new, unsaved post of a style (fonts you hid already swapped), titled in the interface language.
 *  Only new posts get the translated title: saved posts keep the title they were stored with. */
function freshOf(st: ReturnType<typeof styleById>, format: PostFormat): Post {
  return dropHidden({ ...makePost(st.id, { ...st.palette }, st.buildElements(format), format, st.defaultTextureId), title: tr('Untitled post'), createdAt: Date.now(), followProfile: !st.keepsOwnLook });
}

/** A post just laid out by a style: its centred column becomes one auto-stack (styles with `autoStack: false` stay loose). */
function stackedOf(st: ReturnType<typeof styleById>, post: Post): Post {
  const loose = { ...post, stacks: [] };
  return st.autoStack === false ? loose : stackColumn(loose);
}

/** Fonts available on this computer (null until the list is loaded: then fonts are not checked). */
function fontsAvail(): Set<string> | null {
  const f = useFonts.getState().families;
  const banned = new Set(useTaste.getState().bannedFonts); // presets skip fonts Omar hid
  return f.length ? new Set(f.map((x) => x.family).filter((x) => !banned.has(x))) : null;
}

const ARABIC_RE = /[\u0600-\u06FF]/;

/** The font that stands in for a hidden one: your top favorite (Arabic text: one with full tashkeel), else the first font you haven't hidden. */
function preferredFont(forArabic = true): string | null {
  const banned = new Set(useTaste.getState().bannedFonts);
  const fams = useFonts.getState().families.filter((f) => !banned.has(f.family) && (!forArabic || f.script === 'arabic'));
  return (orderFavorites(fams)[0] ?? fams[0])?.family ?? null;
}

/** Elements that use a font you hid get the preferred font instead (returns the same post if nothing changed).
 *  Web edition: a font that is not published there (e.g. a look's commercial font) gets its open-licence stand-in. */
function dropHidden(post: Post): Post {
  const banned = new Set(useTaste.getState().bannedFonts);
  const have = HOSTED ? new Set(useFonts.getState().families.map((f) => f.family)) : null;
  const missing = (name: string) => !!have?.size && !have.has(name);
  if (!banned.size && !have?.size) return post;
  let changed = false;
  const elements = post.elements.map((e) => {
    const t = e as { fontFamily?: string; text?: string };
    if (!t.fontFamily) return e;
    const name = familyName(t.fontFamily);
    if (!banned.has(name) && !missing(name)) return e;
    const alias = FONT_ALIASES[name];
    const sub = alias && !banned.has(alias) && !missing(alias) ? alias : preferredFont(t.text == null || ARABIC_RE.test(t.text));
    if (!sub) return e;
    changed = true;
    return { ...e, fontFamily: sub } as AnyElement;
  });
  return changed ? { ...post, elements } : post;
}

/** Take every hidden font out of every post (one undo step per post that changed). Returns how many posts changed. */
function sweepHidden(): number {
  let replaced = 0;
  useEditorStore.setState((s) => {
    const undoStack = { ...s.undoStack }, redoStack = { ...s.redoStack };
    const posts = s.posts.map((p) => {
      const next = dropHidden(p);
      if (next === p) return p;
      replaced++;
      undoStack[p.id] = [...(undoStack[p.id] || []).slice(-MAX_HISTORY + 1), snapshot(p)];
      redoStack[p.id] = []; // redo would bring the hidden font back
      return next;
    });
    return replaced ? { posts, undoStack, redoStack } : {};
  });
  return replaced;
}

export const useEditorStore = create<EditorState>()(
  persist(
    (set, get) => ({
      posts: [],
      currentPostId: null,
      selectedElementId: null,
      leftDock: 'styles',
      leftDockOpen: true,
      zoomMode: 'fit',
      showSafeArea: false,
      showShortcuts: false,
      workspacePanel: 'canvas',
      setWorkspacePanel: (workspacePanel) => set({ workspacePanel }),
      focusMode: false,
      toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
      clipboard: null,
      styleClipboard: null,
      selectedElementIds: [],
      activePresetId: null,
      showProfileGrid: false,
      contextMenu: null,
      undoStack: {},
      redoStack: {},

      currentPost: () => {
        const { posts, currentPostId } = get();
        return posts.find((p) => p.id === currentPostId) || null;
      },
      selectedElement: () => {
        const post = get().currentPost();
        if (!post || !get().selectedElementId) return null;
        return post.elements.find((e) => e.id === get().selectedElementId) || null;
      },

      newPost: (styleId = 'hairline-classic', format = 'feed') => {
        const style = styleById(styleId);
        const base = stackedOf(style, freshOf(style, format));
        const active = style.keepsOwnLook ? null : presetById(get().activePresetId);
        const post = active ? withLook(base, active, fontsAvail()) : base;
        if (active) setTimeout(() => guardFonts([{ before: base, after: post }]), 0);
        set((s) => ({ posts: [...s.posts, post], currentPostId: post.id, selectedElementId: null, undoStack: { ...s.undoStack, [post.id]: [] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
        return post.id;
      },
      deletePost: (id) => {
        set((s) => {
          const gone = s.posts.find((p) => p.id === id);
          let posts = s.posts.filter((p) => p.id !== id);
          const undoStack = { ...s.undoStack }; delete undoStack[id];
          const redoStack = { ...s.redoStack }; delete redoStack[id];
          // a deleted slide: the next one of its set opens and the rest of the set is numbered again
          const rest = slidesOf(posts, gone?.carousel?.id);
          if (gone?.colorTokens && rest.length) rest[0] = { ...rest[0], colorTokens: gone.colorTokens };
          const renumbered = numberSet(rest, gone?.carousel?.id ?? '');
          if (gone?.colorTokens && rest.length && !renumbered.has(rest[0].id)) renumbered.set(rest[0].id, rest[0]);
          posts = posts.map((p) => { const next = renumbered.get(p.id); if (!next) return p; undoStack[p.id] = [...(undoStack[p.id] || []).slice(-MAX_HISTORY + 1), snapshot(p)]; return next; });
          const neighbour = rest[Math.min(gone?.carousel?.index ?? 0, rest.length - 1)]?.id;
          const currentPostId = s.currentPostId === id ? (neighbour ?? posts[0]?.id ?? null) : s.currentPostId;
          return { posts, currentPostId, selectedElementId: null, undoStack, redoStack };
        });
      },
      duplicatePost: (id) => {
        const src = get().posts.find((p) => p.id === id);
        if (!src) return;
        const copy: Post = {
          ...JSON.parse(JSON.stringify(src)),
          id: uid(),
          title: src.title + ' (copy)',
          createdAt: Date.now(), revision: 0,
        };
        copy.colorTokens = tokenOwner(src, get().posts).colorTokens;
        delete copy.carousel; // a copy is a post of its own, not a second slide at the same place (Add slide makes slides)
        delete copy.comments; // notes are about the original, not its copy
        // give every element a fresh id so they don't collide
        copy.elements = copy.elements.map((e) => ({ ...e, id: uid() }));
        set((s) => ({ posts: [...s.posts, copy], currentPostId: copy.id, selectedElementId: null, undoStack: { ...s.undoStack, [copy.id]: [] }, redoStack: { ...s.redoStack, [copy.id]: [] } }));
      },
      importPosts: (incoming) => {
        if (!incoming.length) return 0;
        // Always a fresh id: an old id may belong to a post deleted earlier (its tombstone would refuse every save
        // as "deleted in another tab") or to a post on disk with a newer revision.
        // A carousel keeps its slides together under a fresh set id; reusing the old one would merge this copy into
        // the set already in the library (importing the same file twice made one set with twice the slides).
        const setIds = new Map<string, string>();
        const added = incoming.map((p): Post => {
          const copy: Post = { ...JSON.parse(JSON.stringify(p)), id: uid(), revision: 0 };
          if (copy.carousel) copy.carousel = { ...copy.carousel, id: setIds.get(copy.carousel.id) ?? (setIds.set(copy.carousel.id, uid()), setIds.get(copy.carousel.id)!) };
          return copy;
        });
        set((s) => ({
          posts: [...s.posts, ...added], currentPostId: added[0].id, selectedElementId: null,
          undoStack: { ...s.undoStack, ...Object.fromEntries(added.map((p) => [p.id, []])) },
          redoStack: { ...s.redoStack, ...Object.fromEntries(added.map((p) => [p.id, []])) },
        }));
        return added.length;
      },
      addSlide: (text = '', title) => {
        const post = get().currentPost();
        if (!post) return null;
        const setId = post.carousel?.id ?? uid();
        const slides = post.carousel ? slidesOf(get().posts, setId) : [post];
        const slide = slideFrom(post, text, title);
        delete slide.colorTokens; // the existing slide owns the series library
        slides.splice(slides.findIndex((p) => p.id === post.id) + 1, 0, slide);
        commitSet(slides, setId, slide.id);
        return slide.id;
      },
      moveSlide: (id, toIndex) => {
        const post = get().posts.find((p) => p.id === id);
        if (!post?.carousel) return;
        const slides = slidesOf(get().posts, post.carousel.id).filter((p) => p.id !== id);
        slides.splice(Math.max(0, Math.min(slides.length, Math.round(toIndex))), 0, post);
        commitSet(slides, post.carousel.id, get().currentPostId);
      },
      makeCarousel: (parts, opts = {}) => {
        if (!parts.length) return [];
        const style = opts.styleId ? styleById(opts.styleId) : null;
        const open = get().currentPost();
        const format = opts.format ?? (style ? style.defaultFormat : open?.format) ?? 'feed';
        // the look every slide copies: a fresh post of the style (with the profile look), else the open post
        const st = style ?? (open ? null : styleById('hairline-classic'));
        const template: Post = st ? freshOf(st, format) : { ...open!, format };
        if (!st && open) template.colorTokens = tokenOwner(open, get().posts).colorTokens;
        const look = st && !st.keepsOwnLook ? presetById(get().activePresetId) : null;
        const pairs: { before: Post; after: Post }[] = [];
        const slides = parts.map((part) => {
          const before = slideFrom(template, part.text, part.title);
          const after = look ? withLook(before, look, fontsAvail()) : before;
          if (look) pairs.push({ before, after });
          return after;
        });
        commitSet(slides, uid(), slides[0].id);
        if (pairs.length) setTimeout(() => guardFonts(pairs), 0);
        return slides.map((p) => p.id);
      },
      carouselTemplate: (opts = {}) => {
        const style = opts.styleId ? styleById(opts.styleId) : null;
        const open = get().currentPost();
        const st = style ?? (open ? null : styleById('calligraphic-watermark'));
        const format = opts.format ?? (st ? st.defaultFormat : open?.format) ?? 'feed';
        if (!st) return { ...open!, format, colorTokens: tokenOwner(open!, get().posts).colorTokens };
        const look = st.keepsOwnLook ? null : presetById(get().activePresetId);
        const fresh = freshOf(st, format);
        return look ? withLook(fresh, look, fontsAvail()) : fresh;
      },
      commitCarousel: (slides) => {
        if (!slides.length || slides.length > 20) throw new Error('A carousel has 1 to 20 slides.');
        const format = slides[0].format;
        commitSet(slides.map((p) => ({ ...p, format })), uid(), slides[0].id);
        return slides.map((p) => p.id);
      },
      selectPost: (id) => { if (get().posts.some((p) => p.id === id)) set({ currentPostId: id, selectedElementId: null, workspacePanel: 'canvas' }); },

      setLeftDock: (d) => set({ leftDock: d, leftDockOpen: true, workspacePanel: 'library', focusMode: false }),
      toggleLeftDock: () => set((s) => ({ leftDockOpen: !s.leftDockOpen, workspacePanel: 'library', focusMode: false })),
      setZoomMode: (z) => set({ zoomMode: z }),
      setShowSafeArea: (b) => set({ showSafeArea: b }),
      setShowShortcuts: (b) => set({ showShortcuts: b }),
      selectElement: (id) => {
        // Shift+click (canvas or Layers) adds / removes; a plain click on a member of the group keeps the group
        // (so it can be dragged together) and becomes the primary — releasing without a drag selects only it.
        const s = get(), ids = selectedIds(s);
        if (id && pointer.shift && s.selectedElementId) {
          const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
          set({ selectedElementIds: next, selectedElementId: next.includes(id) ? id : next[next.length - 1] ?? null });
        } else if (id && pointer.inEvent && ids.length > 1 && ids.includes(id)) {
          if (pointer.down) pointer.collapseTo = id; // left button only: a right-click keeps the group for the menu
          set({ selectedElementId: id });
        } else set({ selectedElementId: id, selectedElementIds: id ? [id] : [] });
      },

      useQuote: (quote, scholar) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const next = applyQuoteToPost(post, quote, scholar);
        set((s) => ({
          posts: s.posts.map((p) => (p.id === next.id ? next : p)),
          selectedElementId: null,
          undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] },
          redoStack: { ...s.redoStack, [post.id]: [] },
        }));
      },

      useTurathVerse: (v) => {
        const post = get().currentPost();
        if (!post) return null;
        const { elements, verseId, sourceId } = withTurathVerse(post, v, get().selectedElementId);
        commitElements(post, elements);
        set({ selectedElementId: verseId, selectedElementIds: [verseId] });
        return { verseId, sourceId };
      },

      applyStyle: (styleId) => {
        const style = styleById(styleId);
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const tex = textureById(style.defaultTextureId);
        const textureConfig: TextureConfig = { tint: tex.defaultTint, intensity: tex.defaultIntensity, scale: tex.defaultScale, blend: tex.defaultBlend };
        // styles built around their own colours never take the profile look; leaving one goes back to following the profile
        const followProfile = style.keepsOwnLook ? false : styleById(post.styleId).keepsOwnLook ? true : post.followProfile;
        const fresh: Post = stackedOf(style, dropHidden({ ...post, styleId: style.id, palette: { ...style.palette }, textureId: style.defaultTextureId, textureConfig, elements: carryText(post, style.buildElements(post.format), post.format), presetId: null, followProfile })); // your words move into the new layout
        // keep the post's look: the profile preset (or its own override) is applied on top of the new layout
        const look = style.keepsOwnLook ? null : followProfile === false ? presetById(post.presetId) : presetById(get().activePresetId);
        const next = look ? withLook(fresh, look, fontsAvail()) : fresh;
        if (look) setTimeout(() => guardFonts([{ before: fresh, after: next }]), 0);
        set((s) => ({
          posts: s.posts.map((p) => (p.id === post.id ? next : p)),
          selectedElementId: null,
          undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] },
          redoStack: { ...s.redoStack, [post.id]: [] },
        }));
      },
      applyTexture: (textureId) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const tex = textureById(textureId);
        const textureConfig: TextureConfig = { tint: tex.defaultTint, intensity: tex.defaultIntensity, scale: tex.defaultScale, blend: tex.defaultBlend };
        const next = { ...post, textureId, textureConfig };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      updateTextureConfig: (patch: Partial<TextureConfig>) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const next = { ...post, textureConfig: { ...post.textureConfig, ...patch } };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      setFormat: (format) => {
        if (!Object.hasOwn(FORMAT_DIMENSIONS, format)) return;
        const post = get().currentPost();
        if (!post) return;
        // every slide of a carousel has the same size: changing one changes the whole set
        const ids = new Set(post.carousel ? slidesOf(get().posts, post.carousel.id).map((p) => p.id) : [post.id]);
        set((s) => {
          const undoStack = { ...s.undoStack }, redoStack = { ...s.redoStack };
          const posts = s.posts.map((p) => {
            if (!ids.has(p.id) || p.format === format) return p;
            undoStack[p.id] = [...(undoStack[p.id] || []).slice(-MAX_HISTORY + 1), snapshot(p)]; redoStack[p.id] = [];
            return { ...p, format };
          });
          return { posts, undoStack, redoStack };
        });
      },
      updatePalette: (patch) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        // elements drawn in a palette colour follow the change (e.g. every ink-coloured text when Ink changes)
        const palette = { ...post.palette, ...patch };
        const next = { ...post, palette, elements: recolorElements(post.elements, post.palette, palette) };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      updatePost: (patch) => {
        const post = get().currentPost();
        if (!post || Object.entries(patch).every(([k, v]) => post[k as keyof typeof patch] === v)) return;
        const prev = snapshot(post);
        const next = { ...post, ...patch };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },

      setActivePreset: (id) => {
        const preset = presetById(id);
        const avail = fontsAvail();
        const pairs: { before: Post; after: Post }[] = [];
        set((s) => {
          const undoStack = { ...s.undoStack }, redoStack = { ...s.redoStack };
          const posts = s.posts.map((p) => {
            if (p.followProfile === false || styleById(p.styleId).keepsOwnLook) return p; // this post keeps its own look
            undoStack[p.id] = [...(undoStack[p.id] || []).slice(-MAX_HISTORY + 1), snapshot(p)];
            redoStack[p.id] = [];
            const after = withLook(p, preset, avail);
            pairs.push({ before: p, after });
            return after;
          });
          return { activePresetId: preset?.id ?? null, posts, undoStack, redoStack };
        });
        guardFonts(pairs);
        fetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ activePresetId: preset?.id ?? null }) }).catch((e) => console.warn('Saving the active look failed', e));
      },
      setPostLook: (mode) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const next = mode === 'profile'
          ? withLook({ ...post, followProfile: true }, presetById(get().activePresetId), fontsAvail())
          : withLook({ ...post, followProfile: false }, mode === 'style' ? null : presetById(mode), fontsAvail());
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
        guardFonts([{ before: post, after: next }]);
      },
      setShowProfileGrid: (b) => set({ showProfileGrid: b }),
      exportScale: 1,
      setExportScale: (k) => set({ exportScale: k }),
      setAllTashkeel: (hide) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const next = { ...post, elements: post.elements.map((e) => ('text' in e ? ({ ...e, hideTashkeel: hide } as AnyElement) : e)) };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },

      setTypeScale: (mode = 'snap') => {
        const post = get().currentPost();
        if (!post) return 0;
        const elements = applyTypeScale(post.elements, mode);
        const changed = elements.filter((e, i) => e !== post.elements[i]).length;
        if (!changed) return 0;
        const prev = snapshot(post);
        const next = { ...post, elements };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
        return changed;
      },

      hideFont: async (family) => {
        await useTaste.getState().banFont(family);
        return { replaced: sweepHidden(), with: preferredFont() };
      },

      updateElement: (id, patch, opts) => {
        const post = get().currentPost();
        if (!post) return;
        const element = post.elements.find((e) => e.id === id);
        if (element?.colorToken && 'color' in patch && !('colorToken' in patch)) patch = { ...patch, colorToken: undefined };
        if (!element || Object.entries(patch).every(([key, value]) => Object.is(element[key as keyof AnyElement], value))) return;
        const prev = opts?.skipHistory ? null : snapshot(post);
        const next = { ...post, elements: post.elements.map((e) => (e.id === id ? ({ ...e, ...patch } as AnyElement) : e)) };
        set((s) => {
          const undo = prev ? { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] } : s.undoStack;
          return { posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: undo, redoStack: prev ? { ...s.redoStack, [post.id]: [] } : s.redoStack };
        });
      },
      moveElement: (id, dxPct, dyPct) => {
        // high-frequency drag: skip history per-frame (committed on pointer-up)
        if (!dxPct && !dyPct) return;
        const post = get().currentPost();
        if (!post) return;
        pointer.collapseTo = null; // a drag keeps the group selected
        const group = movingIds(get(), id);
        const next = { ...post, elements: post.elements.map((e) => (group.includes(e.id) ? { ...e, x: Math.max(0, Math.min(100, e.x + dxPct)), y: Math.max(0, Math.min(100, e.y + dyPct)) } : e)) };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)) }));
      },
      commitDrag: (preDragPost) => {
        // Push the pre-drag snapshot as a single undo entry (drag itself used skipHistory).
        // Nothing to record when the gesture changed nothing or the post is gone.
        const now = get().posts.find((p) => p.id === preDragPost.id);
        if (!now || now === preDragPost) return;
        set((s) => ({
          undoStack: { ...s.undoStack, [preDragPost.id]: [...(s.undoStack[preDragPost.id] || []).slice(-MAX_HISTORY + 1), preDragPost] },
          redoStack: { ...s.redoStack, [preDragPost.id]: [] },
        }));
      },
      nudgeElement: (id, dxPct, dyPct) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post), group = movingIds(get(), id);
        const next = { ...post, elements: post.elements.map((e) => (group.includes(e.id) ? { ...e, x: Math.max(0, Math.min(100, e.x + dxPct)), y: Math.max(0, Math.min(100, e.y + dyPct)) } : e)) };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      addElement: (el) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const next = { ...post, elements: [...post.elements, el] };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), selectedElementId: el.id, undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      removeElement: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const next = dropEmptyStacks({ ...post, elements: post.elements.filter((e) => e.id !== id) });
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), selectedElementId: s.selectedElementId === id ? null : s.selectedElementId, undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      duplicateElement: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const el = post.elements.find((e) => e.id === id);
        if (!el) return;
        const prev = snapshot(post);
        const copy = { ...el, id: uid(), x: Math.min(95, el.x + 3), y: Math.min(95, el.y + 3), stack: undefined, stackGap: undefined } as AnyElement; // a copy is loose: it would push its stack
        if (copy.component) copy.component = { ...copy.component, instance: uid() };
        const next = { ...post, elements: [...post.elements, copy] };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), selectedElementId: copy.id, undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      resetElementPosition: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const el = post.elements.find((e) => e.id === id);
        if (!el) return;
        const prev = snapshot(post);
        const next = { ...post, elements: post.elements.map((e) => (e.id === id ? { ...e, x: 50, y: 50, rotation: 0 } : e)) };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      resetLayout: () => {
        const post = get().currentPost();
        if (!post) return;
        const style = styleById(post.styleId);
        const prev = snapshot(post);
        const fresh = stackedOf(style, dropHidden({ ...post, palette: { ...style.palette }, elements: style.buildElements(post.format) }));
        const look = post.followProfile === false ? presetById(post.presetId) : presetById(get().activePresetId);
        const next = look ? withLook(fresh, look, fontsAvail()) : withLook(fresh, null, null);
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), selectedElementId: null, undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      bringToFront: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const maxZ = Math.max(...post.elements.map((e) => e.zIndex), 0);
        get().updateElement(id, { zIndex: maxZ + 1 });
      },
      sendToBack: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const minZ = Math.min(...post.elements.map((e) => e.zIndex), 0);
        get().updateElement(id, { zIndex: minZ - 1 });
      },
      moveElementForward: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const el = post.elements.find((e) => e.id === id);
        if (!el) return;
        get().updateElement(id, { zIndex: el.zIndex + 1 });
      },
      moveElementBackward: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const el = post.elements.find((e) => e.id === id);
        if (!el) return;
        get().updateElement(id, { zIndex: el.zIndex - 1 });
      },
      toggleLock: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const el = post.elements.find((e) => e.id === id);
        if (!el) return;
        get().updateElement(id, { locked: !el.locked });
      },
      toggleHidden: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const el = post.elements.find((e) => e.id === id);
        if (!el) return;
        get().updateElement(id, { hidden: !el.hidden });
      },
      copyElement: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const el = post.elements.find((e) => e.id === id);
        if (!el) return;
        set({ clipboard: JSON.parse(JSON.stringify(resolveToken(el, tokenOwner(post, get().posts).colorTokens))) });
      },
      pasteElement: () => {
        const clip = get().clipboard;
        const post = get().currentPost();
        if (!clip || !post) return;
        const copy = { ...JSON.parse(JSON.stringify(clip)), id: uid(), x: Math.min(95, clip.x + 3), y: Math.min(95, clip.y + 3), stack: undefined, stackGap: undefined } as AnyElement;
        if (copy.component) copy.component = { ...copy.component, instance: uid() };
        get().addElement(copy);
      },
      setContextMenu: (m) => set({ contextMenu: m }),
      setSelection: (ids, primary) => {
        const post = get().currentPost();
        const valid = ids.filter((id) => post?.elements.some((e) => e.id === id));
        set({ selectedElementIds: valid, selectedElementId: primary && valid.includes(primary) ? primary : valid[valid.length - 1] ?? null });
      },
      flipSelected: (axis) => { const post = get().currentPost(); if (post) commitElements(post, flipElements(post.elements, selectedIds(get()), axis)); },
      setSelectedOpacity: (opacity) => { const post = get().currentPost(); if (post) commitElements(post, setOpacity(post.elements, selectedIds(get()), opacity)); },
      alignSelected: (mode) => { const post = get().currentPost(); if (post) commitElements(post, alignElements(post.elements, selectedIds(get()), mode)); },
      distributeSelected: (axis) => { const post = get().currentPost(); if (post) commitElements(post, distributeElements(post.elements, selectedIds(get()), axis)); },
      copyStyle: (id) => {
        const post = get().currentPost();
        const el = post?.elements.find((e) => e.id === id);
        if (el && post) set({ styleClipboard: copyStyleOf(resolveToken(el, tokenOwner(post, get().posts).colorTokens)) });
      },
      pasteStyle: () => {
        const post = get().currentPost(), style = get().styleClipboard;
        if (post && style) commitElements(post, pasteStyleOnto(post.elements, selectedIds(get()), style));
      },
      reorderLayer: (id, toIndex) => { const post = get().currentPost(); if (post) commitElements(post, reorderLayers(post.elements, id, toIndex)); },
      stackElements: (ids, anchor) => {
        const post = get().currentPost();
        if (!post) return false;
        const next = makeStack(post, ids ?? selectedIds(get()), document.querySelector(`.studio-canvas[data-post-id="${CSS.escape(post.id)}"]`), anchor);
        if (next === post) return false;
        commitPost(post, next);
        return true;
      },
      autoStack: () => {
        const post = get().currentPost();
        if (!post) return 0;
        const ids = autoStackIds(post);
        return get().stackElements(ids, anchorFor(post, ids)) ? ids.length : 0;
      },
      unstackElement: (id) => {
        const post = get().currentPost();
        const s = post?.elements.find((e) => e.id === id)?.stack;
        if (post && s) commitPost(post, unstack(post, s));
      },
      setStackAnchor: (stackId, anchor) => {
        const post = get().currentPost();
        if (post?.stacks?.some((s) => s.id === stackId && s.anchor !== anchor)) commitPost(post, { ...post, stacks: post.stacks.map((s) => (s.id === stackId ? { ...s, anchor } : s)) });
      },
      editComments: (fn) => {
        const post = get().currentPost();
        const comments = post ? fn(post) : null;
        if (!post || !comments) return false;
        commitPost(post, { ...post, comments });
        return true;
      },
      applyStackLayout: (postId, moves, measured = []) => set((s) => ({
        posts: s.posts.map((p) => (p.id !== postId ? p : {
          ...p, elements: p.elements.map((e) => (moves[e.id] ? ({ ...e, ...moves[e.id] } as AnyElement) : e)),
          ...(measured.length ? { stacks: p.stacks?.map((st) => (measured.includes(st.id) ? { id: st.id, anchor: st.anchor } : st)) } : {}),
        })),
      })),

      undo: () => {
        const post = get().currentPost();
        if (!post) return;
        const stack = get().undoStack[post.id] || [];
        if (stack.length === 0) return;
        const prev = stack[stack.length - 1];
        const cur = snapshot(post);
        history.restoring = true;
        try {
          set((s) => ({
            posts: s.posts.map((p) => (p.id === post.id ? withCurrentNumbering(prev, post, s.posts) : p)),
            undoStack: { ...s.undoStack, [post.id]: stack.slice(0, -1) },
            redoStack: { ...s.redoStack, [post.id]: [...(s.redoStack[post.id] || []), cur] },
          }));
        } finally { history.restoring = false; }
      },
      redo: () => {
        const post = get().currentPost();
        if (!post) return;
        const stack = get().redoStack[post.id] || [];
        if (stack.length === 0) return;
        const next = stack[stack.length - 1];
        const cur = snapshot(post);
        history.restoring = true;
        try {
          set((s) => ({
            posts: s.posts.map((p) => (p.id === post.id ? withCurrentNumbering(next, post, s.posts) : p)),
            redoStack: { ...s.redoStack, [post.id]: stack.slice(0, -1) },
            undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []), cur] },
          }));
        } finally { history.restoring = false; }
      },
      canUndo: () => {
        const post = get().currentPost();
        if (!post) return false;
        return (get().undoStack[post.id] || []).length > 0;
      },
      canRedo: () => {
        const post = get().currentPost();
        if (!post) return false;
        return (get().redoStack[post.id] || []).length > 0;
      },
    }),
    {
      name: 'qabas-ui-v2',
      // Only view preferences live in the browser. Posts are saved as files by lib/editor/persistence/sync.ts.
      partialize: (s) => ({ currentPostId: s.currentPostId, leftDock: s.leftDock, leftDockOpen: s.leftDockOpen, zoomMode: s.zoomMode, showSafeArea: s.showSafeArea, exportScale: s.exportScale }),
    }
  )
);

/** Collapse a completed AI editing batch to one undo entry per changed existing post. */
export function finishHistoryGroup(before: ReturnType<typeof useEditorStore.getState>) {
  useEditorStore.setState((after) => {
    const undoStack = { ...after.undoStack }, redoStack = { ...after.redoStack };
    const previous = new Map(before.posts.map((p) => [p.id, p]));
    for (const post of after.posts) {
      const old = previous.get(post.id);
      if (!old || old === post) continue;
      undoStack[post.id] = [...(before.undoStack[post.id] ?? []).slice(-MAX_HISTORY + 1), old];
      redoStack[post.id] = [];
    }
    return { undoStack, redoStack };
  });
}

// Bootstrap: load posts from disk; if the folder is empty, start with one post.
export async function ensureBootstrap() {
  const { hydrateFromDisk } = await import('./persistence/sync');
  await Promise.all([
    hydrateFromDisk(),
    useFonts.getState().loaded ? null : useFonts.getState().load().catch((e) => console.warn('Loading fonts failed', e)),
    fetch('/api/profile').then((r) => r.json()).then((p) => { registerSavedBrandKit(p.brandKit); useEditorStore.setState({ activePresetId: p.activePresetId ?? null }); }).catch((e) => console.warn('Loading the profile failed', e)),
    useTaste.getState().load().catch((e) => console.warn('Loading taste failed', e)),
  ]);
  // a font you hid never stays in a post (e.g. hidden from another tab or by an AI agent while this tab was closed)
  if (useFonts.getState().families.length) sweepHidden();
  // components follow the posts' saver (sync.ts), so their copies into other posts are saved too
  const { startComponentSync } = await import('./components');
  await startComponentSync().catch((e) => console.error('Loading components failed', e));
  const s = useEditorStore.getState();
  if (s.posts.length === 0) {
    const first = STYLE_PRESETS[0];
    s.newPost(first.id, first.defaultFormat);
  } else if (!s.currentPostId || !s.posts.find((p) => p.id === s.currentPostId)) {
    s.selectPost(s.posts[0].id);
  }
}

/** The selected element ids (Shift+click group), primary included; [] when nothing is selected. */
export function selectedIds(s: Pick<EditorState, 'selectedElementId' | 'selectedElementIds' | 'currentPost'>): string[] {
  if (!s.selectedElementId) return [];
  const ids = s.selectedElementIds.includes(s.selectedElementId) ? s.selectedElementIds : [s.selectedElementId];
  const post = s.currentPost();
  return ids.filter((id) => post?.elements.some((e) => e.id === id));
}
/** Dragging / nudging one element of the group moves every unlocked member; any other element moves alone. */
function movingIds(s: EditorState, id: string): string[] {
  const ids = selectedIds(s);
  const post = s.currentPost();
  const own = ids.includes(id) ? ids.filter((x) => x === id || !post?.elements.find((e) => e.id === x)?.locked) : [id];
  return [...new Set(own.flatMap((x) => stackMates(post, x)))]; // a stack moves as one column
}
/** Save a carousel set in this order: new slides are added, every slide is numbered (one undo step per changed slide), `open` is opened. */
function commitSet(slides: Post[], setId: string, open: string | null) {
  // Cloning a template into a new set may have copied the same library to each slide.
  const owner = slides.find((p) => p.colorTokens);
  if (owner) slides = slides.map((p) => {
    if (p === owner || !p.colorTokens) return p;
    const copy = { ...p };
    delete copy.colorTokens;
    return copy;
  });
  const changed = numberSet(slides, setId);
  const fresh = slides.filter((p) => !useEditorStore.getState().posts.some((x) => x.id === p.id)).map((p) => changed.get(p.id) ?? p);
  useEditorStore.setState((s) => {
    const undoStack = { ...s.undoStack }, redoStack = { ...s.redoStack };
    const posts = s.posts.map((p) => {
      const next = changed.get(p.id);
      if (!next) return p;
      undoStack[p.id] = [...(undoStack[p.id] || []).slice(-MAX_HISTORY + 1), snapshot(p)]; redoStack[p.id] = [];
      return next;
    });
    for (const p of fresh) { undoStack[p.id] = []; redoStack[p.id] = []; }
    return { posts: [...posts, ...fresh], undoStack, redoStack, ...(open && open !== s.currentPostId ? { currentPostId: open, selectedElementId: null, selectedElementIds: [] } : {}) };
  });
}
/** Replace the open post's elements as ONE undo step (nothing happens when nothing changed). */
/** Replace the post with `next` as one undo step. */
function commitPost(post: Post, next: Post) {
  const prev = snapshot(post);
  useEditorStore.setState((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
}
export function commitElements(post: Post, elements: AnyElement[]) {
  if (elements.every((e, i) => e === post.elements[i])) return;
  const prev = snapshot(post), next = { ...post, elements };
  useEditorStore.setState((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
}
// Shift is read from the pointer event that leads to selectElement (the canvas and Layers rows call it from pointerdown/click).
const pointer = { shift: false, inEvent: false, down: false, collapseTo: null as string | null, x: 0, y: 0 };
if (typeof window !== 'undefined') {
  const mark = (e: PointerEvent | MouseEvent) => { pointer.shift = e.shiftKey; pointer.inEvent = true; setTimeout(() => { pointer.shift = false; pointer.inEvent = false; }, 0); };
  window.addEventListener('pointerdown', (e) => { mark(e); pointer.down = e.button === 0; pointer.collapseTo = null; pointer.x = e.clientX; pointer.y = e.clientY; setTimeout(() => { pointer.down = false; }, 0); }, true);
  window.addEventListener('click', mark, true);
  window.addEventListener('contextmenu', mark, true);
  window.addEventListener('pointerup', (e) => {
    const id = pointer.collapseTo;
    pointer.collapseTo = null;
    if (id && Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < 3 && useEditorStore.getState().selectedElementId === id) useEditorStore.setState({ selectedElementIds: [id] });
  }, true);
}

// Exposed for automated click-tests (read-only use).
if (typeof window !== 'undefined') (window as unknown as { __studio: typeof useEditorStore }).__studio = useEditorStore;
