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
export const MAX_ZOOM = 4;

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
export const gesture = { pinching: false };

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
export const PHONE_QUERY = '(max-width: 767px)';
export const useIsPhone = () => useMedia(PHONE_QUERY);
/** Finger input: bigger handle hit areas. */
export const useCoarsePointer = () => useMedia('(pointer: coarse)');
