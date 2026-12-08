'use client';

import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

// Hover a control and turn the mouse wheel to change it (up = more). Shift = ×10, Alt = ÷10.
// One burst of wheel turns is ONE gesture (onStart … onEnd) = one undo step.
//
// Scroll-through guard: while the panel is scrolling, a wheel that lands on a control keeps scrolling the panel
// (so a long inspector still scrolls when the pointer happens to pass over a slider). Once the panel has been still
// for a moment, the wheel belongs to the control under the pointer.

const BURST_END_MS = 400;
const SCROLL_THROUGH_MS = 350;
const PX_PER_NOTCH = 50; // trackpads send many small deltas: add them up into whole steps

let lastScrollAt = 0;
let watching = false;
function watchScrolls() {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  document.addEventListener('scroll', () => { lastScrollAt = performance.now(); }, { capture: true, passive: true });
}

export interface WheelStepOptions {
  /** dir = +1 (wheel up) or -1; factor = 10 with Shift, 0.1 with Alt, else 1. */
  onStep: (dir: number, factor: number) => void;
  onStart?: () => void;
  onEnd?: () => void;
  enabled?: boolean;
}

export function useWheelStep(ref: RefObject<HTMLElement | null>, opts: WheelStepOptions) {
  const live = useRef(opts);
  useLayoutEffect(() => { live.current = opts; });
  const burst = useRef<ReturnType<typeof setTimeout> | null>(null);
  const acc = useRef(0);

  useEffect(() => {
    watchScrolls();
    const el = ref.current;
    if (!el) return;
    const end = () => {
      if (burst.current) clearTimeout(burst.current);
      burst.current = null;
      acc.current = 0;
      live.current.onEnd?.();
    };
    const onWheel = (e: WheelEvent) => {
      const o = live.current;
      if (o.enabled === false || e.ctrlKey || e.metaKey) return; // Ctrl/⌘ + wheel stays the page/canvas zoom
      const delta = e.deltaY || e.deltaX; // Shift + wheel arrives as deltaX in Chromium
      if (!delta) return;
      if (!burst.current && performance.now() - lastScrollAt < SCROLL_THROUGH_MS) return; // still scrolling the panel
      e.preventDefault();
      if (!burst.current) o.onStart?.();
      else clearTimeout(burst.current);
      burst.current = setTimeout(end, BURST_END_MS);
      const px = e.deltaMode === 1 ? delta * 40 : e.deltaMode === 2 ? delta * 800 : delta;
      if (Math.abs(px) >= PX_PER_NOTCH) { acc.current = 0; o.onStep(px < 0 ? 1 : -1, e.shiftKey ? 10 : e.altKey ? 0.1 : 1); return; }
      acc.current += px;
      while (Math.abs(acc.current) >= PX_PER_NOTCH) {
        const dir = acc.current < 0 ? 1 : -1;
        acc.current += dir * PX_PER_NOTCH;
        o.onStep(dir, e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      if (burst.current) end();
    };
  }, [ref]);
}
