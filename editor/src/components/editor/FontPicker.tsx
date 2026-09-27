'use client';

import { tr, plural } from '@/lib/i18n';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Star, Search, ChevronsUpDown, RefreshCw, EyeOff, Eye } from 'lucide-react';
import { useTaste, isFavorite, orderFavorites } from '@/lib/editor/taste';
import { useFonts, familyName, SCRIPT_LABEL, TASHKEEL_SAMPLE, FontFamily } from '@/lib/editor/fonts';
import { useEditorStore } from '@/lib/editor/store';
import { toast } from '@/hooks/use-toast';

// Font picker that lists ONLY Omar's local fonts. Each row previews the font itself.
// Rows use content-visibility so fonts are only downloaded for rows actually scrolled into view.
export const FontPicker: React.FC<{ value: string; onChange: (family: string) => void; sample?: string; testId?: string }> = ({ value, onChange, sample, testId }) => {
  const { families, loaded, load } = useFonts();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const { bannedFonts, unbanFont, favoriteFonts, unfavoriteFonts, toggleFavorite } = useTaste();
  const hideFont = useEditorStore((s) => s.hideFont);
  // hiding a font takes it out of every post too (your top favorite stands in)
  const hide = async (family: string) => {
    const r = await hideFont(family);
    toast({ title: r.replaced && r.with ? tr('“{f}” removed: replaced with “{g}” in {n} post(s).', { f: family, g: r.with, n: r.replaced }) : tr('“{f}” hidden.', { f: family }) });
  };
  const box = useRef<HTMLDivElement>(null);
  const current = familyName(value);

  useEffect(() => { if (!loaded) load(); }, [loaded, load]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [families, q, bannedFonts, showHidden, favoriteFonts, unfavoriteFonts]);

  const currentInfo = families.find((f) => f.family === current);
  const text = sample?.trim() ? sample.split('\n')[0].slice(0, 40) : TASHKEEL_SAMPLE;

  return (
    <div ref={box} className="relative w-full">
      <button
        data-testid={testId}
        onClick={() => setOpen(!open)}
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
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('Search {n} fonts', { n: families.length - bannedFonts.length })} className="flex-1 text-xs outline-none bg-transparent" />
            <button title={tr('Rescan font folder')} onClick={() => load(true)} className="text-neutral-400 hover:text-neutral-700"><RefreshCw className="h-3.5 w-3.5" /></button>
          </div>
          <div className="overflow-y-auto studio-scroll">
            {groups.map((g) => (
              <div key={g.title}>
                <div data-testid="font-group" className="sticky top-0 bg-white/95 px-2.5 py-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-400">{g.title}</div>
                {g.items.map((f) => (
                  <div key={f.family} className="group relative">
                  <button
                    data-font={f.family}
                    onClick={() => { onChange(f.family); setOpen(false); }}
                    className={`w-full text-start px-2.5 py-1.5 hover:bg-neutral-50 ${f.family === current ? 'bg-neutral-100' : ''} ${bannedFonts.includes(f.family) ? 'opacity-50' : ''}`}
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
                    <button data-testid={`fav-${f.family}`} title={isFavorite(f) ? tr('Remove from favorites') : tr('Add to favorites (goes to the top)')}
                      onClick={() => toggleFavorite(f.family, isFavorite(f))}
                      className={`absolute end-8 top-1.5 rounded bg-white/90 p-1 ${isFavorite(f) ? 'text-amber-500' : 'text-neutral-400 opacity-0 group-hover:opacity-100 hover:text-amber-500'}`}>
                      <Star className={`h-3 w-3 ${isFavorite(f) ? 'fill-amber-400' : ''}`} />
                    </button>
                  )}
                  {bannedFonts.includes(f.family) ? (
                    <button data-testid={`unban-${f.family}`} title={tr('Show this font again')} onClick={() => unbanFont(f.family)} className="absolute end-1.5 top-1.5 rounded bg-white/90 p-1 text-neutral-500 hover:text-black"><Eye className="h-3 w-3" /></button>
                  ) : (
                    <button data-testid={`ban-${f.family}`} title={tr('I don’t like this font — hide it (AI agents won’t use it either)')} onClick={() => hide(f.family)} className="absolute end-1.5 top-1.5 rounded bg-white/90 p-1 text-neutral-400 opacity-0 group-hover:opacity-100 hover:text-rose-600"><EyeOff className="h-3 w-3" /></button>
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
