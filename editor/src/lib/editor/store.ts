'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AnyElement, Post, PostFormat, Palette, TextureConfig } from './types';
import { styleById, STYLE_PRESETS } from '../styles/presets';
import { textureById } from '../styles/textures';
import { makePost, uid } from './elements';

export type LeftDock = 'posts' | 'styles' | 'presets' | 'render' | 'layers';
export type ZoomMode = 'fit' | '50' | '100';

interface EditorState {
  // documents
  posts: Post[];
  currentPostId: string | null;

  // selection & view
  selectedElementId: string | null;
  leftDock: LeftDock;
  leftDockOpen: boolean;
  zoomMode: ZoomMode;
  showSafeArea: boolean;
  showShortcuts: boolean;

  // clipboard (element copy/paste)
  clipboard: AnyElement | null;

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
  selectPost: (id: string) => void;
  setLeftDock: (d: LeftDock) => void;
  toggleLeftDock: () => void;
  setZoomMode: (z: ZoomMode) => void;
  setShowSafeArea: (b: boolean) => void;
  setShowShortcuts: (b: boolean) => void;
  selectElement: (id: string | null) => void;

  applyStyle: (styleId: string) => void;
  applyTexture: (textureId: string) => void;
  updateTextureConfig: (patch: Partial<TextureConfig>) => void;
  setFormat: (format: PostFormat) => void;
  updatePalette: (patch: Partial<Palette>) => void;
  updatePost: (patch: Partial<Pick<Post, 'title'>>) => void;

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

  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
}

const MAX_HISTORY = 60;

function snapshot(post: Post): Post {
  return JSON.parse(JSON.stringify(post));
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
      clipboard: null,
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
        const post = { ...makePost(style.id, style.palette, style.buildElements(format), format, style.defaultTextureId), createdAt: Date.now() };
        set((s) => ({ posts: [...s.posts, post], currentPostId: post.id, selectedElementId: null, undoStack: { ...s.undoStack, [post.id]: [] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
        return post.id;
      },
      deletePost: (id) => {
        set((s) => {
          const posts = s.posts.filter((p) => p.id !== id);
          const currentPostId = s.currentPostId === id ? (posts[0]?.id ?? null) : s.currentPostId;
          const undoStack = { ...s.undoStack }; delete undoStack[id];
          const redoStack = { ...s.redoStack }; delete redoStack[id];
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
        };
        // give every element a fresh id so they don't collide
        copy.elements = copy.elements.map((e) => ({ ...e, id: uid() }));
        set((s) => ({ posts: [...s.posts, copy], currentPostId: copy.id, selectedElementId: null, undoStack: { ...s.undoStack, [copy.id]: [] }, redoStack: { ...s.redoStack, [copy.id]: [] } }));
      },
      selectPost: (id) => set({ currentPostId: id, selectedElementId: null }),

      setLeftDock: (d) => set((s) => ({ leftDock: d, leftDockOpen: true })),
      toggleLeftDock: () => set((s) => ({ leftDockOpen: !s.leftDockOpen })),
      setZoomMode: (z) => set({ zoomMode: z }),
      setShowSafeArea: (b) => set({ showSafeArea: b }),
      setShowShortcuts: (b) => set({ showShortcuts: b }),
      selectElement: (id) => set({ selectedElementId: id }),

      applyStyle: (styleId) => {
        const style = styleById(styleId);
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const tex = textureById(style.defaultTextureId);
        const textureConfig: TextureConfig = { tint: tex.defaultTint, intensity: tex.defaultIntensity, scale: tex.defaultScale, blend: tex.defaultBlend };
        const next: Post = { ...post, styleId: style.id, palette: { ...style.palette }, textureId: style.defaultTextureId, textureConfig, elements: style.buildElements(post.format) };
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
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const next = { ...post, format };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      updatePalette: (patch) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const next = { ...post, palette: { ...post.palette, ...patch } };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      updatePost: (patch) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const next = { ...post, ...patch };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },

      updateElement: (id, patch, opts) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = opts?.skipHistory ? null : snapshot(post);
        const next = { ...post, elements: post.elements.map((e) => (e.id === id ? ({ ...e, ...patch } as AnyElement) : e)) };
        set((s) => {
          const undo = prev ? { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] } : s.undoStack;
          return { posts: s.posts.map((p) => (p.id === post.id ? next : p)), undoStack: undo, redoStack: prev ? { ...s.redoStack, [post.id]: [] } : s.redoStack };
        });
      },
      moveElement: (id, dxPct, dyPct) => {
        // high-frequency drag: skip history per-frame (committed on pointer-up)
        get().updateElement(id, {}, { skipHistory: true });
        const post = get().currentPost();
        if (!post) return;
        const next = { ...post, elements: post.elements.map((e) => (e.id === id ? { ...e, x: Math.max(0, Math.min(100, e.x + dxPct)), y: Math.max(0, Math.min(100, e.y + dyPct)) } : e)) };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)) }));
      },
      commitDrag: (preDragPost) => {
        // Push the pre-drag snapshot as a single undo entry (drag itself used skipHistory).
        set((s) => ({
          undoStack: { ...s.undoStack, [preDragPost.id]: [...(s.undoStack[preDragPost.id] || []).slice(-MAX_HISTORY + 1), preDragPost] },
          redoStack: { ...s.redoStack, [preDragPost.id]: [] },
        }));
      },
      nudgeElement: (id, dxPct, dyPct) => {
        const post = get().currentPost();
        if (!post) return;
        const prev = snapshot(post);
        const next = { ...post, elements: post.elements.map((e) => (e.id === id ? { ...e, x: Math.max(0, Math.min(100, e.x + dxPct)), y: Math.max(0, Math.min(100, e.y + dyPct)) } : e)) };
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
        const next = { ...post, elements: post.elements.filter((e) => e.id !== id) };
        set((s) => ({ posts: s.posts.map((p) => (p.id === post.id ? next : p)), selectedElementId: s.selectedElementId === id ? null : s.selectedElementId, undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []).slice(-MAX_HISTORY + 1), prev] }, redoStack: { ...s.redoStack, [post.id]: [] } }));
      },
      duplicateElement: (id) => {
        const post = get().currentPost();
        if (!post) return;
        const el = post.elements.find((e) => e.id === id);
        if (!el) return;
        const prev = snapshot(post);
        const copy = { ...el, id: uid(), x: Math.min(95, el.x + 3), y: Math.min(95, el.y + 3) } as AnyElement;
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
        const next = { ...post, elements: style.buildElements(post.format) };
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
        set({ clipboard: JSON.parse(JSON.stringify(el)) });
      },
      pasteElement: () => {
        const clip = get().clipboard;
        const post = get().currentPost();
        if (!clip || !post) return;
        const copy = { ...JSON.parse(JSON.stringify(clip)), id: uid(), x: Math.min(95, clip.x + 3), y: Math.min(95, clip.y + 3) } as AnyElement;
        get().addElement(copy);
      },
      setContextMenu: (m) => set({ contextMenu: m }),

      undo: () => {
        const post = get().currentPost();
        if (!post) return;
        const stack = get().undoStack[post.id] || [];
        if (stack.length === 0) return;
        const prev = stack[stack.length - 1];
        const cur = snapshot(post);
        set((s) => ({
          posts: s.posts.map((p) => (p.id === post.id ? prev : p)),
          undoStack: { ...s.undoStack, [post.id]: stack.slice(0, -1) },
          redoStack: { ...s.redoStack, [post.id]: [...(s.redoStack[post.id] || []), cur] },
        }));
      },
      redo: () => {
        const post = get().currentPost();
        if (!post) return;
        const stack = get().redoStack[post.id] || [];
        if (stack.length === 0) return;
        const next = stack[stack.length - 1];
        const cur = snapshot(post);
        set((s) => ({
          posts: s.posts.map((p) => (p.id === post.id ? next : p)),
          redoStack: { ...s.redoStack, [post.id]: stack.slice(0, -1) },
          undoStack: { ...s.undoStack, [post.id]: [...(s.undoStack[post.id] || []), cur] },
        }));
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
      // Only view preferences live in the browser. Posts are saved as files by lib/editor/sync.ts.
      partialize: (s) => ({ currentPostId: s.currentPostId, leftDock: s.leftDock, leftDockOpen: s.leftDockOpen, zoomMode: s.zoomMode, showSafeArea: s.showSafeArea }),
    }
  )
);

// Bootstrap: load posts from disk; if the folder is empty, start with one post.
export async function ensureBootstrap() {
  const { hydrateFromDisk } = await import('./sync');
  await hydrateFromDisk();
  const s = useEditorStore.getState();
  if (s.posts.length === 0) {
    const first = STYLE_PRESETS[0];
    s.newPost(first.id, first.defaultFormat);
  } else if (!s.currentPostId || !s.posts.find((p) => p.id === s.currentPostId)) {
    s.selectPost(s.posts[0].id);
  }
}

// Exposed for automated click-tests (read-only use).
if (typeof window !== 'undefined') (window as unknown as { __studio: typeof useEditorStore }).__studio = useEditorStore;
