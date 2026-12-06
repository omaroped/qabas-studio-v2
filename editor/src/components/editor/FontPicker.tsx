'use client';

import { tr, plural } from '@/lib/i18n';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Star, Search, ChevronsUpDown, RefreshCw, EyeOff, Eye, Upload } from 'lucide-react';
import { useTaste, isFavorite, orderFavorites } from '@/lib/editor/prefs/taste';
import { useFonts, familyName, SCRIPT_LABEL, TASHKEEL_SAMPLE, FontFamily } from '@/lib/editor/text/fonts';
import { useEditorStore } from '@/lib/editor/store';
import { toast } from '@/hooks/use-toast';
import { HOSTED } from '@/lib/hosted/mode';
import { useRecents } from '@/lib/editor/prefs/recents';

// Font picker that lists ONLY Omar's local fonts. Each row previews the font itself.
// Rows use content-visibility so fonts are only downloaded for rows actually scrolled into view.
// Keyboard: ↑/↓ try fonts on the canvas right away, Enter keeps, Escape puts the original font back.
// A trial is one gesture (onGestureStart … onGestureEnd) so it is a single undo step.
export const FontPicker: React.FC<{ value: string; onChange: (family: string) => void; sample?: string; testId?: string; onGestureStart?: () => void; onGestureEnd?: (commit: boolean) => void }> = ({ value, onChange, sample, testId, onGestureStart, onGestureEnd }) => {
  const { families, loaded, load } = useFonts();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [uploading, setUploading] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const { bannedFonts, unbanFont, favoriteFonts, unfavoriteFonts, toggleFavorite } = useTaste();
  const hideFont = useEditorStore((s) => s.hideFont);
  // hiding a font takes it out of every post too (your top favorite stands in)
  const hide = async (family: string) => {
    const r = await hideFont(family);
    toast({ title: r.replaced && r.with ? tr('“{f}” removed: replaced with “{g}” in {n} post(s).', { f: family, g: r.with, n: r.replaced }) : tr('“{f}” hidden.', { f: family }) });
  };
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const current = familyName(value);
  const recentFonts = useRecents((s) => s.fonts);
  const addFont = useRecents((s) => s.addFont);
  const [cursor, setCursor] = useState<string | null>(null); // the font the arrow keys are on
  const trial = useRef<{ original: string } | null>(null); // fonts tried with the arrow keys since the list opened

  const endTrial = (keep: boolean) => {
    const t = trial.current;
    if (!t) return;
    trial.current = null;
    if (!keep) onChange(t.original);
    onGestureEnd?.(keep);
  };
  const choose = (family: string) => {
    onChange(family);
    endTrial(true);
    addFont(family);
    setOpen(false);
  };
  const close = (keep: boolean) => {
    if (keep && trial.current && cursor) addFont(cursor);
    endTrial(keep);
    setOpen(false);
  };
  const closeRef = useRef(close);
  useLayoutEffect(() => { closeRef.current = close; });

  useEffect(() => { if (!loaded) load(); }, [loaded, load]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) closeRef.current(true); };
    window.addEventListener('mousedown', outside);
    return () => window.removeEventListener('mousedown', outside);
  }, [open]);

  const groups = useMemo(() => {
    const match = families.filter((x) => !q || x.family.toLowerCase().includes(q.toLowerCase()));
    const f = match.filter((x) => !bannedFonts.includes(x.family)); // fonts you hid never show up
    const out: { title: string; items: FontFamily[] }[] = [];
    if (showHidden) { const hid = match.filter((x) => bannedFonts.includes(x.family)); if (hid.length) out.push({ title: tr('Hidden (you don’t like these)'), items: hid }); }
    const fav = orderFavorites(f); // the fonts you star go to the very top
    if (fav.length) out.push({ title: tr('Favorites'), items: fav });
    for (const s of ['arabic', 'arabic-no-tashkeel', 'latin'] as const) {
      const items = f.filter((x) => !isFavorite(x) && x.script === s);
      if (items.length) out.push({ title: tr(SCRIPT_LABEL[s]), items });
    }
    return out;

  }, [families, q, bannedFonts, showHidden, favoriteFonts, unfavoriteFonts]);

  // recent fonts: a strip above the list (the starred fonts stay the first rows of the list itself)
  const recent = useMemo(() => recentFonts
    .map((r) => families.find((f) => f.family === r))
    .filter((f): f is FontFamily => !!f && !bannedFonts.includes(f.family) && (!q || f.family.toLowerCase().includes(q.toLowerCase())))
    .slice(0, 5), [recentFonts, families, bannedFonts, q]);
  const order = useMemo(() => {
    const seen = new Set<string>();
    return [...recent, ...groups.flatMap((g) => g.items)].map((f) => f.family).filter((f) => !seen.has(f) && !!seen.add(f));
  }, [recent, groups]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!order.length) return;
      const at = order.indexOf(cursor ?? current);
      const next = order[at < 0 ? (e.key === 'ArrowDown' ? 0 : order.length - 1) : Math.max(0, Math.min(order.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (!trial.current) { trial.current = { original: value }; onGestureStart?.(); }
      setCursor(next);
      onChange(next);
      requestAnimationFrame(() => list.current?.querySelector(`[data-font-row="${CSS.escape(next)}"]`)?.scrollIntoView({ block: 'nearest' }));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (cursor) choose(cursor); else close(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(false);
    }
  };

  const upload = async (file?: File) => {
    if (!file || uploading) return;
    const form = new FormData();
    form.set('font', file);
    setUploading(true);
    try {
      const res = await fetch('/api/fonts', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await load(true);
      setQ(data.family);
    } catch (error) {
      toast({ title: tr('Could not upload the font'), description: tr(error instanceof Error ? error.message : 'Choose a valid font file.'), variant: 'destructive' });
    } finally { setUploading(false); }
  };

  const currentInfo = families.find((f) => f.family === current);
  const text = sample?.trim() ? sample.split('\n')[0].slice(0, 40) : TASHKEEL_SAMPLE;

  return (
    <div ref={box} className="relative w-full">
      <button
        type="button"
        data-testid={testId}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => { if (open) close(true); else { setCursor(null); setOpen(true); } }}
        className="w-full h-9 px-2.5 flex items-center justify-between gap-2 rounded-md border border-[var(--studio-border)] bg-white hover:border-neutral-400 text-start"
      >
        <span className="flex flex-col min-w-0">
          <span className="text-[11px] text-neutral-800 truncate">{current}</span>
          {currentInfo && currentInfo.script !== 'arabic' && (
            <span className="text-[9px] text-amber-700">{tr(SCRIPT_LABEL[currentInfo.script])}</span>
          )}
          {loaded && !currentInfo && <span className="text-[9px] text-red-600">{tr('Not in your font folder')}</span>}
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
      </button>
      {open && (
        <div className="mt-1 w-full max-h-[380px] flex flex-col rounded-lg border border-[var(--studio-border)] bg-white shadow-sm">
          <div className="flex items-center gap-2 px-2.5 py-2 border-b border-[var(--studio-border)]">
            <Search className="h-3.5 w-3.5 text-neutral-400" />
            <input data-testid="font-search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKeyDown} placeholder={tr('Search {n} fonts', { n: families.length - bannedFonts.length })} className="flex-1 text-xs outline-none bg-transparent" />
            {!HOSTED && <button title={tr('Rescan font folder')} onClick={() => load(true)} className="text-neutral-400 hover:text-neutral-700"><RefreshCw className="h-3.5 w-3.5" /></button>}
          </div>
          <label className="flex items-center gap-2 px-2.5 py-2 text-xs border-b border-[var(--studio-border)]">
            <Upload className="h-3.5 w-3.5" />
            <span>{tr(uploading ? 'Uploading font…' : 'Upload font')}</span>
            <input data-testid="upload-font" type="file" accept=".ttf,.otf,.woff,.woff2" disabled={uploading}
              className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void upload(file); }} />
          </label>
          <div ref={list} className="overflow-y-auto studio-scroll">
            {recent.length > 0 && (
              <div data-testid="font-recent-group" className="border-b border-[var(--studio-border)] pb-1">
                <div className="sticky top-0 z-[1] bg-white/95 px-2.5 py-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-400">{tr('Recent')}</div>
                {recent.map((f) => (
                  <button
                    key={f.family}
                    data-recent-font={f.family}
                    data-font-row={f.family}
                    onClick={() => choose(f.family)}
                    className={`w-full flex items-baseline gap-2 px-2.5 py-1 text-start hover:bg-neutral-50 ${f.family === current ? 'bg-neutral-100' : ''} ${cursor === f.family ? 'ring-1 ring-inset ring-neutral-500' : ''}`}
                  >
                    <span dir="rtl" className="flex-1 min-w-0 truncate text-[16px] leading-[1.6] text-neutral-900" style={{ fontFamily: `"${f.family}"` }}>{f.script === 'latin' ? 'QABAS · Arabic Culture' : text}</span>
                    <span className="max-w-[45%] shrink-0 truncate text-[9px] text-neutral-500">{f.family}</span>
                  </button>
                ))}
              </div>
            )}
            {groups.map((g) => (
              <div key={g.title}>
                <div data-testid="font-group" className="sticky top-0 bg-white/95 px-2.5 py-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-400">{g.title}</div>
                {g.items.map((f) => (
                  <div key={f.family} className="group relative">
                  <button
                    data-font={f.family}
                    data-font-row={recent.some((r) => r.family === f.family) ? undefined : f.family}
                    onClick={() => choose(f.family)}
                    className={`w-full text-start px-2.5 py-1.5 hover:bg-neutral-50 ${f.family === current ? 'bg-neutral-100' : ''} ${cursor === f.family ? 'ring-1 ring-inset ring-neutral-500' : ''} ${bannedFonts.includes(f.family) ? 'opacity-50' : ''}`}
                    style={{ contentVisibility: 'auto', containIntrinsicSize: '0 52px' } as React.CSSProperties}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] text-neutral-500">
                      {isFavorite(f) && <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />}
                      <span className="truncate">{f.family}</span>
                    </div>
                    <div dir="rtl" className="text-[19px] leading-[1.6] text-neutral-900 truncate" style={{ fontFamily: `"${f.family}"` }}>
                      {f.script === 'latin' ? 'QABAS · Arabic Culture' : text}
                    </div>
                  </button>
                  {!bannedFonts.includes(f.family) && (
                    <button data-testid={`fav-${f.family}`} title={isFavorite(f) ? tr('Remove from favorites') : tr('Add to favorites (goes to the top)')} aria-label={isFavorite(f) ? tr('Remove from favorites') : tr('Add to favorites (goes to the top)')} aria-pressed={isFavorite(f)}
                      onClick={() => toggleFavorite(f.family, isFavorite(f))}
                      className={`absolute end-8 top-1.5 rounded bg-white/90 p-1 ${isFavorite(f) ? 'text-amber-500' : 'text-neutral-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 hover:text-amber-500'}`}>
                      <Star className={`h-3 w-3 ${isFavorite(f) ? 'fill-amber-400' : ''}`} />
                    </button>
                  )}
                  {bannedFonts.includes(f.family) ? (
                    <button data-testid={`unban-${f.family}`} title={tr('Show this font again')} aria-label={tr('Show this font again')} onClick={() => unbanFont(f.family)} className="absolute end-1.5 top-1.5 rounded bg-white/90 p-1 text-neutral-500 hover:text-black"><Eye className="h-3 w-3" /></button>
                  ) : (
                    <button data-testid={`ban-${f.family}`} title={tr('I don’t like this font — hide it (AI agents won’t use it either)')} aria-label={tr('I don’t like this font — hide it (AI agents won’t use it either)')} onClick={() => hide(f.family)} className="absolute end-1.5 top-1.5 rounded bg-white/90 p-1 text-neutral-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 hover:text-rose-600"><EyeOff className="h-3 w-3" /></button>
                  )}
                  </div>
                ))}
              </div>
            ))}
            {bannedFonts.length > 0 && (
              <button data-testid="toggle-hidden-fonts" onClick={() => setShowHidden(!showHidden)} className="w-full px-2.5 py-2 text-start text-[10px] text-neutral-500 hover:text-black border-t border-[var(--studio-border)]">
                {showHidden ? tr('Hide the fonts you hid') : plural('Show {n} hidden font(s)', bannedFonts.length)}
              </button>
            )}
            {loaded && families.length === 0 && (
              <div className="p-3 text-[11px] text-neutral-500">{tr('No fonts found. Set fontsDirs in studio.config.json.')}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
