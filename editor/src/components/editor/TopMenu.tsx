'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

type Place = { top: number; left?: number; right?: number };

/** A small menu that opens from one button, so rarely used controls stay one click away instead of filling the bar.
 *  It closes on Escape, on a click outside, or when an item calls `close`. The panel is fixed-positioned so a
 *  sideways-scrolling row cannot clip it: `below` hangs it under the button (aligned to its start or end edge),
 *  `side` opens it beside the button, away from the screen edge (the tool rail). Mirrors itself in Arabic. */
export const TopMenu: React.FC<{
  label: string;
  testId: string;
  button: React.ReactNode;
  buttonClassName?: string;
  pressed?: boolean;
  place?: 'below-start' | 'below-end' | 'side';
  children: (close: () => void) => React.ReactNode;
}> = ({ label, testId, button, buttonClassName = 'studio-menu-btn', pressed, place = 'below-start', children }) => {
  const [at, setAt] = useState<Place | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setAt(null), []);

  const open = () => {
    const b = btn.current;
    if (!b) return;
    const r = b.getBoundingClientRect(), w = window.innerWidth;
    const rtl = getComputedStyle(b).direction === 'rtl';
    if (place === 'side') setAt({ top: Math.max(8, r.top), ...(rtl ? { right: w - r.left + 8 } : { left: r.right + 8 }) });
    else {
      const startEdge = (place === 'below-start') !== rtl; // left edge in LTR start / RTL end
      setAt({ top: r.bottom + 6, ...(startEdge ? { left: Math.max(8, r.left) } : { right: Math.max(8, w - r.right) }) });
    }
  };

  useEffect(() => {
    if (!at) return;
    const away = (e: PointerEvent) => {
      const n = e.target as Node;
      if (!panel.current?.contains(n) && !btn.current?.contains(n)) close();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); btn.current?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', close);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); window.removeEventListener('resize', close); };
  }, [at, close]);

  // keep a side menu on screen when the button sits low in the rail
  useEffect(() => {
    const p = panel.current;
    if (!at || !p) return;
    const over = p.getBoundingClientRect().bottom - (window.innerHeight - 8);
    if (over > 0) setAt((a) => (a ? { ...a, top: Math.max(8, a.top - over) } : a));
  }, [at]);

  return (
    <>
      <button ref={btn} type="button" data-testid={testId} aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={!!at}
        aria-pressed={pressed} onClick={() => (at ? close() : open())} className={buttonClassName}>
        {button}
      </button>
      {at && (
        <div ref={panel} role="dialog" aria-label={label} data-testid={`${testId}-panel`} className="studio-pop"
          style={{ top: at.top, left: at.left, right: at.right }}>
          {children(close)}
        </div>
      )}
    </>
  );
};
