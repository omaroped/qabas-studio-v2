'use client';

// Every canvas key in one table, read by one window keydown listener (useCanvasKeymap, mounted once by the Canvas).
// Before this the keys lived in three places (the Canvas, each focused element, the group layer) and the group
// arrow-nudge ran twice depending on where the focus was.
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useEditorStore } from '../store';
import { FORMAT_DIMENSIONS, AnyElement } from '../types';
import { postsNewestFirst } from '../postOrder';
import { opacityForKey } from './flip';
import { pasteReplaceElement } from '../text/pasteReplace';
import { useComments } from '../comments';

/** Text elements can be edited in place (Enter, double-click). */
export const isTextType = (t: AnyElement['type']) => t !== 'image' && t !== 'rule' && t !== 'dots' && t !== 'seal' && t !== 'path';

/** What the keys need from the canvas that is not in the store. */
type KeymapHost = {
  setEditingId: (id: string | null) => void;
  toggleShortcuts: () => void;
  /** zoom the view by a factor, around the middle of the visible canvas area */
  zoomBy: (factor: number) => void;
  /** the view at 100% */
  zoomActual: () => void;
  /** the whole post fitted in the view */
  zoomFit: () => void;
};

type S = ReturnType<typeof useEditorStore.getState>;
type Binding = {
  /** matches the key event (modifiers included) */
  test: (e: KeyboardEvent) => boolean;
  /** where the key works (never while typing in a text field): 'global' anywhere; 'selection' needs a selected element;
   *  'element' also needs the focus on the canvas or nowhere, so a panel's own buttons and lists keep their arrows and letters */
  scope: 'global' | 'selection' | 'element';
  run: (e: KeyboardEvent, s: S, host: KeymapHost, id: string) => void;
  /** leave the browser's default alone (Escape: dialogs and menus see it too) */
  keepDefault?: boolean;
};

const mod = (e: KeyboardEvent) => e.ctrlKey || e.metaKey;
export const SHORTCUT_COMMANDS = {
  comment: { key: 'C', label: 'Comment tool: click the post to pin a note (Esc leaves it)', shift: false },
  reset: { key: 'R', label: 'Reset position', shift: false },
  lock: { key: 'L', label: 'Lock / unlock', shift: false },
  hide: { key: 'H', label: 'Hide / show', shift: false },
  flipH: { key: 'H', label: 'Flip horizontal', shift: true },
  flipV: { key: 'V', label: 'Flip vertical', shift: true },
} as const;
type Command = keyof typeof SHORTCUT_COMMANDS;
type Keys = Partial<Record<Command, string>>;
export const shortcutCommands = Object.keys(SHORTCUT_COMMANDS) as Command[];
export const shortcutLetter = (id: Command, keys: Keys) => keys[id] ?? SHORTCUT_COMMANDS[id].key;
export const shortcutLetters = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ');

export const useShortcutKeys = create<{ keys: Keys; assign: (id: Command, letter: string) => void; reset: () => void }>()(persist((set) => ({
  keys: {},
  assign: (id, letter) => set(({ keys }) => {
    if (!shortcutLetters.includes(letter) || shortcutCommands.some((other) =>
      other !== id && SHORTCUT_COMMANDS[other].shift === SHORTCUT_COMMANDS[id].shift && shortcutLetter(other, keys) === letter)) return { keys };
    return { keys: { ...keys, [id]: letter } };
  }),
  reset: () => set({ keys: {} }),
}), { name: 'qabas-shortcuts-v1', partialize: (s) => ({ keys: s.keys }) }));

function matchesShortcut(e: KeyboardEvent, id: Command): boolean {
  const keys = useShortcutKeys.getState().keys;
  if (mod(e) || e.altKey || e.shiftKey !== SHORTCUT_COMMANDS[id].shift) return false;
  const letter = shortcutLetter(id, keys);
  return SHORTCUT_COMMANDS[id].shift || keys[id] ? e.code === 'Key' + letter : e.key.toUpperCase() === letter;
}
/** One press of + or − changes the zoom by this factor (multiplicative, so the steps feel even at any zoom). */
export const ZOOM_KEY_STEP = 1.25;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// order matters: the first match wins (Ctrl+Alt+C before Ctrl+C)
const KEYMAP: Binding[] = [
  { scope: 'global', test: (e) => mod(e) && !e.shiftKey && e.key.toLowerCase() === 'z', run: (_e, s) => s.undo() },
  { scope: 'global', test: (e) => mod(e) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z')), run: (_e, s) => s.redo() },
  { scope: 'global', keepDefault: true, test: (e) => e.key === 'Escape', run: (_e, s, host) => {
    if (useComments.getState().escape()) return; // a comment draft / thread / the comment tool closes first
    s.selectElement(null); host.setEditingId(null); s.setContextMenu(null);
  } },
  { scope: 'global', test: (e) => matchesShortcut(e, 'comment'), run: () => { const c = useComments.getState(); c.setTool(!c.tool); } }, // comment tool
  { scope: 'global', test: (e) => e.key === '?' || (e.shiftKey && e.key === '/'), run: (_e, _s, host) => host.toggleShortcuts() },
  { scope: 'global', test: (e) => e.key === 'PageDown' || e.key === 'PageUp', run: (e, s) => { // next / previous post (newest first, like the Posts panel)
    const order = postsNewestFirst(s.posts), i = order.findIndex((x) => x.id === s.currentPostId);
    const next = order[Math.min(order.length - 1, Math.max(0, i + (e.key === 'PageDown' ? 1 : -1)))];
    if (next && next.id !== s.currentPostId) s.selectPost(next.id);
  } },
  // view: + / = zoom in, − zoom out, Shift+0 = 100%, Shift+1 = fit (plain digits stay the opacity keys; Ctrl +/− stays the browser's own zoom)
  { scope: 'global', test: (e) => !mod(e) && !e.altKey && (e.key === '+' || e.key === '='), run: (_e, _s, host) => host.zoomBy(ZOOM_KEY_STEP) },
  { scope: 'global', test: (e) => !mod(e) && !e.altKey && e.key === '-', run: (_e, _s, host) => host.zoomBy(1 / ZOOM_KEY_STEP) },
  { scope: 'global', test: (e) => e.shiftKey && !mod(e) && !e.altKey && e.code === 'Digit0', run: (_e, _s, host) => host.zoomActual() },
  { scope: 'global', test: (e) => e.shiftKey && !mod(e) && !e.altKey && e.code === 'Digit1', run: (_e, _s, host) => host.zoomFit() },
  // e.code: Alt changes e.key on some layouts
  { scope: 'selection', test: (e) => mod(e) && e.altKey && e.code === 'KeyC', run: (_e, s, _h, id) => s.copyStyle(id) },
  { scope: 'selection', test: (e) => mod(e) && e.altKey && e.code === 'KeyV', run: (_e, s) => s.pasteStyle() },
  // nudge 2px (Shift: 20px) of the real canvas, stored as %; the whole group moves with its primary
  { scope: 'element', test: (e) => !!ARROWS[e.key] && !mod(e) && !e.altKey, run: (e, s, _h, id) => {
    const post = s.currentPost()!, { w, h } = FORMAT_DIMENSIONS[post.format], [ax, ay] = ARROWS[e.key], px = e.shiftKey ? 20 : 2;
    s.nudgeElement(id, ((ax * px) / w) * 100, ((ay * px) / h) * 100);
  } },
  { scope: 'element', test: (e) => !mod(e) && (e.key === 'Delete' || e.key === 'Backspace'), run: (_e, s, _h, id) => s.removeElement(id) },
  { scope: 'element', test: (e) => mod(e) && !e.altKey && e.key.toLowerCase() === 'd', run: (_e, s, _h, id) => s.duplicateElement(id) },
  { scope: 'element', test: (e) => mod(e) && !e.altKey && e.key.toLowerCase() === 'c' && !String(window.getSelection() ?? ''), run: (_e, s, _h, id) => s.copyElement(id) }, // selected page text: let the browser copy it
  { scope: 'element', test: (e) => mod(e) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v', run: () => { pasteReplaceElement(); } }, // paste over the selection, keeping its box and layer
  { scope: 'element', test: (e) => mod(e) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'v', run: (_e, s) => s.pasteElement() },
  { scope: 'element', test: (e) => matchesShortcut(e, 'lock'), run: (_e, s, _h, id) => s.toggleLock(id) },
  // Shift+H / Shift+V mirror images and ornaments (never text); must come before plain H (hide)
  { scope: 'element', test: (e) => matchesShortcut(e, 'flipH'), run: (_e, s) => s.flipSelected('h') },
  { scope: 'element', test: (e) => matchesShortcut(e, 'flipV'), run: (_e, s) => s.flipSelected('v') },
  // 1..9 = 10%..90% opacity, 0 = 100% (e.code: the digit row, whatever the layout types)
  { scope: 'element', test: (e) => !e.shiftKey && !mod(e) && !e.altKey && /^Digit[0-9]$/.test(e.code), run: (e, s) => { const o = opacityForKey(e.code.slice(5)); if (o !== null) s.setSelectedOpacity(o); } },
  { scope: 'element', test: (e) => matchesShortcut(e, 'hide'), run: (_e, s, _h, id) => s.toggleHidden(id) },
  { scope: 'element', test: (e) => matchesShortcut(e, 'reset'), run: (_e, s, _h, id) => s.resetElementPosition(id) },
  { scope: 'element', test: (e) => e.key === 'Enter' && !mod(e) && !e.altKey, run: (_e, s, host, id) => {
    const el = s.currentPost()?.elements.find((x) => x.id === id);
    if (el && isTextType(el.type)) host.setEditingId(id);
  } },
];

/** True when the key event comes from a place where the user types text. */
export const typingIn = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
const focusOnCanvas = () => { const a = document.activeElement; return !a || a === document.body || !!a.closest('.studio-canvas-workspace'); };

/** Handle one keydown; true when a binding took it. */
function handleCanvasKey(e: KeyboardEvent, host: KeymapHost): boolean {
  if (e.defaultPrevented || typingIn(e.target)) return false;
  if (document.querySelector('[data-testid="palette"]')) return false; // the Ctrl+K switcher is open: its keys are its own
  const s = useEditorStore.getState();
  for (const b of KEYMAP) {
    if (!b.test(e)) continue;
    const id = s.selectedElementId;
    if (b.scope !== 'global' && (!id || !s.currentPost())) return false;
    if (b.scope === 'element' && !focusOnCanvas()) return false;
    if (!b.keepDefault) e.preventDefault();
    b.run(e, s, host, id ?? '');
    return true;
  }
  return false;
}

/** The one window keydown listener for canvas keys. */
export function useCanvasKeymap(host: KeymapHost) {
  const ref = useRef(host);
  useEffect(() => { ref.current = host; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { handleCanvasKey(e, ref.current); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
