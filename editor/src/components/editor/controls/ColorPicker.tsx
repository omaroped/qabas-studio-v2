'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pipette } from 'lucide-react';
import { tr } from '@/lib/i18n';
import { useRecents } from '@/lib/editor/prefs/recents';
import { harmonies } from '@/lib/editor/prefs/colorHarmony';
import { contrastRatio, formatColor, normaliseHex, parseColor, toHex } from './color';
import { useWheelStep } from './useWheelStep';

/** The opacity range: drag it, or hover and turn the wheel (one burst = one undo step). */
const AlphaRange: React.FC<{ pct: number; onPct: (p: number) => void; onStart: () => void; onEnd: () => void }> = ({ pct, onPct, onStart, onEnd }) => {
  const ref = useRef<HTMLInputElement>(null);
  const cur = useRef(pct);
  useLayoutEffect(() => { cur.current = pct; }, [pct]);
  useWheelStep(ref, {
    onStart,
    onStep: (dir, f) => {
      const p = Math.min(100, Math.max(0, Math.round(cur.current + dir * Math.max(1, f))));
      if (p !== cur.current) { cur.current = p; onPct(p); }
    },
    onEnd,
  });
  return (
    <input
      ref={ref}
      data-testid="color-opacity"
      type="range" min={0} max={100} step={1}
      value={pct}
      onPointerDown={onStart}
      onPointerUp={onEnd}
      onChange={(e) => onPct(+e.target.value)}
      className="flex-1 accent-neutral-800"
    />
  );
};

// Colour control: a swatch that opens a small panel (the post's colours, your recent colours, a full picker,
// opacity when the field allows see-through colours, the browser's eyedropper where it has one, and a contrast hint),
// plus a hex field you can type into directly.

interface ColorPickerProps {
  value: string;
  onChange: (c: string) => void;
  swatches?: string[];
  testId?: string;
  /** The field accepts see-through colours (rgba). */
  alpha?: boolean;
  /** Background to measure contrast against (the post's paper colour). */
  against?: string;
  onGestureStart?: () => void;
  onGestureEnd?: (commit: boolean) => void;
}

interface EyeDropperCtor { new (): { open: () => Promise<{ sRGBHex: string }> } }
const eyeDropper = (): EyeDropperCtor | null =>
  typeof window !== 'undefined' && 'EyeDropper' in window ? (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper : null;

const CHECKER = 'repeating-conic-gradient(#d4d4d4 0% 25%, #ffffff 0% 50%) 50% / 8px 8px';
const PANEL_W = 232;

function Swatch({ color, onPick, testId }: { color: string; onPick: (c: string) => void; testId: string }) {
  const special = color.startsWith('linear-gradient') || color === 'transparent';
  return (
    <button
      type="button"
      data-testid={testId}
      data-color={color}
      onClick={() => onPick(color)}
      title={color.slice(0, 32)}
      className={`h-5 w-5 shrink-0 border border-black/15 ${special ? 'rounded' : 'rounded-full'} hover:scale-110 transition-transform`}
      style={{ background: color === 'transparent' ? CHECKER : color }}
    />
  );
}

export const ColorPicker: React.FC<ColorPickerProps> = ({ value, onChange, swatches, testId, alpha, against, onGestureStart, onGestureEnd }) => {
  const recents = useRecents((s) => s.colors);
  const addColor = useRecents((s) => s.addColor);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const native = useRef<HTMLInputElement>(null);
  const nativeActive = useRef(false);

  const parsed = parseColor(value);
  const hex = parsed ? toHex(parsed) : '#888888';
  const a = parsed?.a ?? 1;

  const pick = (c: string) => { onChange(c); addColor(c); };

  // place the panel under the swatch, kept inside the window (it lives in a portal so scroll areas never clip it)
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const h = panel.current?.offsetHeight ?? 260;
      const left = Math.max(8, Math.min(window.innerWidth - PANEL_W - 8, r.right - PANEL_W));
      const below = r.bottom + 6;
      const top = below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 6) : below;
      setPos({ top, left });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || anchor.current?.contains(t)) return;
      setOpen(false);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); anchor.current?.focus(); } };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key, true); };
  }, [open]);

  // the full picker sends many 'input' events while you drag in it: one gesture, ended by its 'change' event
  useEffect(() => {
    const el = native.current;
    if (!el) return;
    const done = () => {
      if (!nativeActive.current) return;
      nativeActive.current = false;
      onGestureEnd?.(true);
      addColor(el.value);
    };
    el.addEventListener('change', done);
    return () => el.removeEventListener('change', done);
  }, [open, onGestureEnd, addColor]);

  const fromNative = (h: string) => {
    if (!nativeActive.current) { nativeActive.current = true; onGestureStart?.(); }
    const c = parseColor(h);
    if (c) onChange(formatColor({ ...c, a }));
  };

  const dropper = async () => {
    const Ctor = eyeDropper();
    if (!Ctor) return;
    try {
      const r = await new Ctor().open();
      const c = parseColor(r.sRGBHex);
      if (c) pick(formatColor({ ...c, a }));
    } catch (err) {
      // the user pressed Escape while picking: nothing to change
      console.info('Eyedropper closed without a colour:', err);
    }
  };

  const ratio = against && parsed ? contrastRatio(hex, against) : null;
  const level = ratio == null ? null : ratio >= 4.5 ? 'good' : ratio >= 3 ? 'big' : 'low';
  const shownText = draft ?? (parsed ? (a < 1 ? `${hex} ${Math.round(a * 100)}%` : hex) : value);

  return (
    <div className="flex items-center gap-1.5">
      <button
        ref={anchor}
        type="button"
        data-testid={testId ? `${testId}-open` : 'color-open'}
        aria-label={tr('Pick a colour')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative h-6 w-6 shrink-0 overflow-hidden rounded border border-[var(--studio-border)] cursor-pointer"
        style={{ background: CHECKER }}
      >
        <span className="absolute inset-0" style={{ background: value === 'transparent' ? 'transparent' : value }} />
      </button>
      <input
        data-testid={testId}
        aria-label={tr('Hex colour')}
        value={shownText}
        spellCheck={false}
        onFocus={(e) => { setDraft(parsed ? hex : value); requestAnimationFrame(() => e.target.select()); }}
        onBlur={() => {
          const h = draft ? normaliseHex(draft) : null;
          if (h) addColor(formatColor({ ...parseColor(h)!, a }));
          setDraft(null);
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const h = normaliseHex(e.target.value);
          if (h) onChange(formatColor({ ...parseColor(h)!, a }));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') { e.stopPropagation(); setDraft(null); (e.target as HTMLInputElement).blur(); }
        }}
        className="h-7 w-[84px] rounded-md border border-[var(--studio-border)] bg-transparent px-1.5 font-mono text-[11px] outline-none focus:border-neutral-500"
      />
      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={panel}
          data-testid="color-panel"
          className="fixed z-[200] rounded-lg border border-[var(--studio-border)] bg-white p-2.5 shadow-lg space-y-2.5 text-neutral-800"
          style={{ width: PANEL_W, top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
        >
          <div className="flex items-center gap-2">
            <input
              ref={native}
              data-testid="color-native"
              type="color"
              value={hex}
              onChange={(e) => fromNative(e.target.value)}
              className="h-8 flex-1 cursor-pointer rounded border border-[var(--studio-border)] p-0.5"
            />
            {!!eyeDropper() && (
              <button type="button" data-testid="color-eyedropper" onClick={dropper} title={tr('Pick a colour from the screen')}
                className="h-8 w-8 grid place-items-center rounded border border-[var(--studio-border)] hover:border-neutral-400">
                <Pipette className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {swatches && swatches.length > 0 && (
            <div>
              <div className="mb-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-400">{tr('Post colours')}</div>
              <div className="flex flex-wrap gap-1.5">
                {swatches.map((c, i) => <Swatch key={`${c}-${i}`} color={c} onPick={pick} testId="color-swatch" />)}
              </div>
            </div>
          )}
          <div>
            <div className="mb-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-400">{tr('Recent colours')}</div>
            {recents.length ? (
              <div className="flex flex-wrap gap-1.5">
                {recents.map((c) => <Swatch key={c} color={c} onPick={pick} testId="recent-color" />)}
              </div>
            ) : <div className="text-[10px] text-neutral-400">{tr('Colours you pick appear here.')}</div>}
          </div>
          {parsed && value !== 'transparent' && (
            <div data-testid="color-harmony">
              <div className="mb-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-400">{tr('Matching colours')}</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {harmonies(hex).map((h) => {
                  const r = against ? contrastRatio(h.hex, against) : null;
                  return (
                    <span key={h.id} className="flex flex-col items-center gap-0.5">
                      <Swatch color={formatColor({ ...parseColor(h.hex)!, a })} onPick={pick} testId="harmony-swatch" />
                      {r != null && <span data-testid="harmony-pass" data-pass={r >= 4.5 ? 'yes' : 'no'} title={tr('Contrast {r}:1 with the paper', { r: r.toFixed(1) })}
                        className={`text-[8px] leading-none ${r >= 4.5 ? 'text-emerald-600' : 'text-rose-500'}`}>{r >= 4.5 ? '✓' : '✕'}</span>}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
          {alpha && (
            <label className="flex items-center gap-2 text-[10px] text-neutral-500">
              <span className="w-12 shrink-0">{tr('Opacity')}</span>
              <AlphaRange
                pct={Math.round(a * 100)}
                onStart={() => onGestureStart?.()}
                onEnd={() => { onGestureEnd?.(true); if (parsed) addColor(value); }}
                onPct={(p) => parsed && onChange(formatColor({ ...parsed, a: p / 100 }))}
              />
              <span className="w-8 text-end tabular-nums">{Math.round(a * 100)}%</span>
            </label>
          )}
          {level && (
            <div data-testid="color-contrast" data-level={level}
              className={`rounded px-2 py-1 text-[10px] ${level === 'good' ? 'bg-emerald-50 text-emerald-700' : level === 'big' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'}`}>
              {tr('Contrast {r}:1 with the paper', { r: ratio!.toFixed(1) })} · {level === 'good' ? tr('easy to read') : level === 'big' ? tr('big text only') : tr('hard to read')}
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
};
