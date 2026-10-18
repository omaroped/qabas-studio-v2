'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { tr } from '@/lib/i18n';

// A number you can drag. Drag the label (or the field itself) left/right: Shift = ×10, Alt = ÷10.
// A click without dragging types. While typing: ↑/↓ ±step (Shift ×10, Alt ÷10), mouse wheel, Enter keeps, Escape restores.
// Pointer events, so touch works too. A whole drag, or one burst of wheel turns, is ONE gesture (onGestureStart … onGestureEnd)
// = one undo step; each typed value and each arrow press is its own step.

export interface ScrubNumberProps {
  value: number;
  onChange: (v: number) => void;
  onGestureStart?: () => void;
  onGestureEnd?: (commit: boolean) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  /** Drag handle text shown before the field (a row label). */
  label?: string;
  testId?: string;
  className?: string;
}

const DRAG_START_PX = 3;
const PX_PER_STEP = 2;

const round = (v: number) => Math.round(v * 100) / 100;

export const ScrubNumber: React.FC<ScrubNumberProps> = ({ value, onChange, onGestureStart, onGestureEnd, step = 0.1, min, max, suffix, label, testId, className }) => {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null); // text while typing, null when not focused
  const [scrubbing, setScrubbing] = useState(false);
  const drag = useRef<{ id: number; startX: number; lastX: number; acc: number; v: number; moved: boolean; fromInput: boolean } | null>(null);
  const original = useRef<number | null>(null); // value when the field got focus (Escape puts it back)
  const wheel = useRef<ReturnType<typeof setTimeout> | null>(null); // a burst of wheel turns = one gesture
  const live = useRef(value);
  useLayoutEffect(() => { live.current = value; }, [value]);

  const clamp = (v: number) => {
    let x = v;
    if (min !== undefined) x = Math.max(min, x);
    if (max !== undefined) x = Math.min(max, x);
    return round(x);
  };
  const shown = Number.isFinite(value) ? String(round(value)) : '0';
  const factor = (e: { shiftKey: boolean; altKey: boolean }) => (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);

  const emit = (v: number) => {
    const c = clamp(v);
    if (!Object.is(c, live.current)) { live.current = c; onChange(c); }
    return c;
  };

  // ---- typing ---------------------------------------------------------
  const endWheel = () => {
    if (!wheel.current) return;
    clearTimeout(wheel.current);
    wheel.current = null;
    onGestureEnd?.(true);
  };
  const stepBy = (dir: number, e: { shiftKey: boolean; altKey: boolean }) => {
    const v = emit(live.current + dir * step * factor(e));
    setDraft(String(v));
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      endWheel();
      stepBy(e.key === 'ArrowUp' ? 1 : -1, e);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      input.current?.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      endWheel();
      if (original.current !== null) emit(original.current);
      input.current?.blur();
    }
  };

  // the wheel needs a non-passive listener to stop the panel from scrolling
  const wheelRef = useRef((e: WheelEvent) => { void e; });
  useLayoutEffect(() => {
    wheelRef.current = (e: WheelEvent) => {
      if (!wheel.current) onGestureStart?.();
      else clearTimeout(wheel.current);
      wheel.current = setTimeout(endWheel, 400);
      stepBy(e.deltaY < 0 ? 1 : -1, e);
    };
  });
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (document.activeElement !== el || !e.deltaY) return;
      e.preventDefault();
      wheelRef.current(e);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ---- dragging ---------------------------------------------------------
  const onPointerDown = (e: React.PointerEvent<HTMLElement>, fromInput: boolean) => {
    if (e.button !== 0) return;
    if (fromInput && document.activeElement === input.current) return; // typing: let the caret move
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, startX: e.clientX, lastX: e.clientX, acc: 0, v: live.current, moved: false, fromInput };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved) {
      if (Math.abs(e.clientX - d.startX) < DRAG_START_PX) return;
      d.moved = true;
      d.lastX = e.clientX;
      setScrubbing(true);
      onGestureStart?.();
      return;
    }
    d.acc += (e.clientX - d.lastX) / PX_PER_STEP;
    d.lastX = e.clientX;
    const steps = Math.trunc(d.acc);
    if (!steps) return;
    d.acc -= steps;
    d.v = emit(d.v + steps * step * factor(e));
  };
  const finishDrag = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (d.moved) {
      setScrubbing(false);
      onGestureEnd?.(!cancelled);
    } else if (!cancelled) {
      input.current?.focus();
      input.current?.select();
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLElement>) => finishDrag(e, false);
  const onPointerCancel = (e: React.PointerEvent<HTMLElement>) => finishDrag(e, true);

  const focused = draft !== null;
  return (
    <div className={`flex items-center gap-1 ${label ? 'w-full' : 'w-24'} ${className ?? ''}`}>
      {label && (
        <span
          onPointerDown={(e) => onPointerDown(e, false)}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          data-scrub-label={testId}
          title={tr('Drag to change · click to type')}
          className={`flex-1 select-none text-[11px] text-[var(--studio-muted)] cursor-ew-resize touch-none ${scrubbing ? 'text-neutral-900' : 'hover:text-neutral-700'}`}
        >{tr(label)}</span>
      )}
      <input
        ref={input}
        onPointerDown={(e) => onPointerDown(e, true)}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        data-testid={testId}
        type="text"
        inputMode="decimal"
        aria-label={label ? tr(label) : undefined}
        value={focused ? draft : shown}
        onFocus={() => { setDraft(shown); original.current = live.current; }}
        onBlur={() => { setDraft(null); original.current = null; endWheel(); }}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = parseFloat(e.target.value.replace(',', '.'));
          if (Number.isFinite(v)) emit(v);
        }}
        onKeyDown={onKeyDown}
        className={`h-7 w-full min-w-0 rounded-md border border-[var(--studio-border)] bg-transparent px-2 text-xs tabular-nums outline-none focus:border-neutral-500 touch-none ${focused ? 'cursor-text' : 'cursor-ew-resize'} ${scrubbing ? 'border-neutral-500 bg-black/[0.03]' : ''} ${label ? 'max-w-20' : ''}`}
      />
      {suffix && <span className="text-[10px] text-[var(--studio-muted)] select-none">{suffix}</span>}
    </div>
  );
};
