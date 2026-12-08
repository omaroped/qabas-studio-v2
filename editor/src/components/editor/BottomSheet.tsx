'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useT } from '@/lib/i18n';

const CLOSE_DRAG_PX = 80; // drag the sheet down this far to close it
const FOCUSABLE = 'button, a[href], input, select, textarea, [contenteditable], [tabindex]';

/** Phone panel that slides up from the bottom. Half height (tall = most of the screen).
 *  Closes on: swipe down on its top strip, a tap on the dimmed canvas above it, Escape, or the × button. */
export const BottomSheet: React.FC<{ title: string; onClose: () => void; tall?: boolean; testId?: string; children: React.ReactNode }> = ({ title, onClose, tall, testId, children }) => {
  const t = useT();
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: number; y: number } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const opener = document.activeElement;
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  useLayoutEffect(() => { closeButton.current?.focus({ preventScroll: true }); }, [testId]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
    if (event.key !== 'Tab') return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) =>
      element.tabIndex >= 0 && !element.matches(':disabled') && !element.closest('[inert]') && element.getClientRects().length > 0);
    const end = event.shiftKey ? items[0] : items.at(-1);
    if (document.activeElement === end) {
      event.preventDefault();
      (event.shiftKey ? items.at(-1) : items[0])?.focus();
    }
  };

  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return; // the × button is a click, not a swipe
    drag.current = { id: e.pointerId, y: e.clientY };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) setDy(Math.max(0, e.clientY - drag.current.y)); };
  const up = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (dy > CLOSE_DRAG_PX) onClose(); else setDy(0);
  };

  return (
    <>
      <div data-testid="sheet-backdrop" className="studio-sheet-backdrop"
        // close on the click, not the press: closing on pointerdown let that same tap's click land on the button underneath
        onPointerDown={(e) => e.preventDefault()} onClick={onClose} />
      <section role="dialog" aria-modal="true" aria-label={title} data-testid={testId ?? 'bottom-sheet'}
        onKeyDown={onKeyDown}
        className={`studio-sheet ${tall ? 'tall' : ''}`} style={{ transform: dy ? `translateY(${dy}px)` : undefined, transition: dragging ? 'none' : undefined }}>
        <header className="studio-sheet-head" data-testid="sheet-handle" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="studio-sheet-grip" aria-hidden="true" />
          <h2>{title}</h2>
          <button ref={closeButton} data-testid="sheet-close" aria-label={t('Close')} onClick={onClose}><X aria-hidden="true" className="h-4 w-4" /></button>
        </header>
        <div className="studio-sheet-body studio-scroll">{children}</div>
      </section>
    </>
  );
};
