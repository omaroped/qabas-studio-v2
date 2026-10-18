'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useT } from '@/lib/i18n';

const CLOSE_DRAG_PX = 80; // drag the sheet down this far to close it

/** Phone panel that slides up from the bottom. Half height (tall = most of the screen).
 *  Closes on: swipe down on its top strip, a tap on the dimmed canvas above it, Escape, or the × button. */
export const BottomSheet: React.FC<{ title: string; onClose: () => void; tall?: boolean; testId?: string; children: React.ReactNode }> = ({ title, onClose, tall, testId, children }) => {
  const t = useT();
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: number; y: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
      <div data-testid="sheet-backdrop" className="studio-sheet-backdrop" onPointerDown={(e) => { e.preventDefault(); onClose(); }} />
      <section role="dialog" aria-modal="true" aria-label={title} data-testid={testId ?? 'bottom-sheet'}
        className={`studio-sheet ${tall ? 'tall' : ''}`} style={{ transform: dy ? `translateY(${dy}px)` : undefined, transition: dragging ? 'none' : undefined }}>
        <header className="studio-sheet-head" data-testid="sheet-handle" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="studio-sheet-grip" aria-hidden="true" />
          <h2>{title}</h2>
          <button data-testid="sheet-close" aria-label={t('Close')} onClick={onClose}><X className="h-4 w-4" /></button>
        </header>
        <div className="studio-sheet-body studio-scroll">{children}</div>
      </section>
    </>
  );
};
