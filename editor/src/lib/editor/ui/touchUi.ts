'use client';

import { useSyncExternalStore } from 'react';
import { create } from 'zustand';

// Touch and phone UI state (Track B): free zoom from pinch / Ctrl+wheel, the open bottom sheet,
// and a live "is this a phone / a touch screen" check. Kept out of the post store: none of it is saved.

/** Manual zoom (pinch, Ctrl+wheel). null = use the store's zoom mode (Fit / 50% / 100%). */
export const useCanvasZoom = create<{ scale: number | null; setScale: (s: number | null) => void }>((set) => ({
  scale: null,
  setScale: (scale) => set({ scale }),
}));

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 32; // 3200%: deep enough to see single export pixels (the pixel grid shows from 800%)

export type SheetId =
  | 'font' | 'size' | 'colour' | 'align' | 'layer' | 'more'
  | 'replace' | 'fit' | 'opacity'
  | 'style' | 'menu' | 'posts' | 'layers' | 'content' | 'presets' | 'render';

export const useSheet = create<{ sheet: SheetId | null; open: (s: SheetId) => void; close: () => void }>((set) => ({
  sheet: null,
  open: (sheet) => set({ sheet }),
  close: () => set({ sheet: null }),
}));

/** Pointer-down / move state shared by the canvas and its elements: while two fingers are down
 *  the canvas pinches and pans, and element drags stand still. */
export const gesture = { pinching: false, active: false };

/** Counts finished drags / resizes / rotations: work that waits for the gesture (QA) re-runs when it changes. */
export const useGestureEnd = create<{ n: number }>(() => ({ n: 0 }));
/** A drag, resize or rotation starts: QA and other per-change work hold off until endGesture. */
export const beginGesture = () => { gesture.active = true; };
/** The angle shown next to the selection while it is being turned (knob or two fingers), at a canvas point in %. */
export const useAngleReadout = create<{ angle: { deg: number; x: number; y: number } | null }>(() => ({ angle: null }));
export const showAngle = (deg: number, x: number, y: number) => useAngleReadout.setState({ angle: { deg, x, y } });
export const hideAngle = () => { if (useAngleReadout.getState().angle) useAngleReadout.setState({ angle: null }); };
export const endGesture = () => { gesture.active = false; useGestureEnd.setState((s) => ({ n: s.n + 1 })); };

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Phone layout: the context bottom bar and the trimmed top bar. */
const PHONE_QUERY = '(max-width: 767px)';
export const useIsPhone = () => useMedia(PHONE_QUERY);
/** Finger input: bigger handle hit areas. */
export const useCoarsePointer = () => useMedia('(pointer: coarse)');

/**
 * iPhone Safari opens the keyboard only when focus happens inside the tap itself, but the text editor
 * appears one render later. So the tap focuses this hidden field (the keyboard opens), and the editor
 * takes the focus over when it mounts; iOS keeps the keyboard up when focus moves field to field.
 * 16px text: smaller text makes iOS zoom the page. Placed at the tap so the page does not scroll.
 */
export function openKeyboardNow(x: number, y: number) {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('qabas-keyboard-proxy') as HTMLTextAreaElement | null;
  if (!el) {
    el = document.createElement('textarea');
    el.id = 'qabas-keyboard-proxy';
    el.setAttribute('aria-hidden', 'true');
    el.tabIndex = -1;
    el.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;font-size:16px;padding:0;border:0;pointer-events:none;';
    document.body.appendChild(el);
  }
  el.style.left = `${Math.round(x)}px`;
  el.style.top = `${Math.round(y)}px`;
  el.focus({ preventScroll: true });
}
