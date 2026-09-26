'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Star, Search, ChevronsUpDown, RefreshCw } from 'lucide-react';
import { useFonts, familyName, SCRIPT_LABEL, TASHKEEL_SAMPLE, FontFamily } from '@/lib/editor/fonts';

// Font picker that lists ONLY Omar's local fonts. Each row previews the font itself.
// Rows use content-visibility so fonts are only downloaded for rows actually scrolled into view.
export const FontPicker: React.FC<{ value: string; onChange: (family: string) => void; sample?: string; testId?: string }> = ({ value, onChange, sample, testId }) => {
  const { families, loaded, load } = useFonts();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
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
    const f = families.filter((x) => !q || x.family.toLowerCase().includes(q.toLowerCase()));
    const out: { title: string; items: FontFamily[] }[] = [];
    const fav = f.filter((x) => x.favorite);
    if (fav.length) out.push({ title: 'Favorites', items: fav });
    for (const s of ['arabic', 'arabic-no-tashkeel', 'latin'] as const) {
      const items = f.filter((x) => !x.favorite && x.script === s);
      if (items.length) out.push({ title: SCRIPT_LABEL[s], items });
    }
    return out;
  }, [families, q]);

  const currentInfo = families.find((f) => f.family === current);
  const text = sample?.trim() ? sample.split('\n')[0].slice(0, 40) : TASHKEEL_SAMPLE;

  return (
    <div ref={box} className="relative w-full">
      <button
        data-testid={testId}
        onClick={() => setOpen(!open)}
        className="w-full h-9 px-2.5 flex items-center justify-between gap-2 rounded-md border border-[var(--studio-border)] bg-white hover:border-neutral-400 text-left"
      >
        <span className="flex flex-col min-w-0">
          <span className="text-[11px] text-neutral-800 truncate">{current}</span>
          {currentInfo && currentInfo.script !== 'arabic' && (
            <span className="text-[9px] text-amber-700">{SCRIPT_LABEL[currentInfo.script]}</span>
          )}
          {loaded && !currentInfo && <span className="text-[9px] text-red-600">Not in your font folder</span>}
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
      </button>
      {open && (
        <div className="absolute z-50 right-0 mt-1 w-[300px] max-h-[420px] flex flex-col rounded-lg border border-[var(--studio-border)] bg-white shadow-xl">
          <div className="flex items-center gap-2 px-2.5 py-2 border-b border-[var(--studio-border)]">
            <Search className="h-3.5 w-3.5 text-neutral-400" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${families.length} fonts`} className="flex-1 text-xs outline-none bg-transparent" />
            <button title="Rescan font folder" onClick={() => load(true)} className="text-neutral-400 hover:text-neutral-700"><RefreshCw className="h-3.5 w-3.5" /></button>
          </div>
          <div className="overflow-y-auto studio-scroll">
            {groups.map((g) => (
              <div key={g.title}>
                <div className="sticky top-0 bg-white/95 px-2.5 py-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-400">{g.title}</div>
                {g.items.map((f) => (
                  <button
                    key={f.family}
                    data-font={f.family}
                    onClick={() => { onChange(f.family); setOpen(false); }}
                    className={`w-full text-left px-2.5 py-1.5 hover:bg-neutral-50 ${f.family === current ? 'bg-neutral-100' : ''}`}
                    style={{ contentVisibility: 'auto', containIntrinsicSize: '0 52px' } as React.CSSProperties}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] text-neutral-500">
                      {f.favorite && <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />}
                      <span className="truncate">{f.family}</span>
                    </div>
                    <div dir="rtl" className="text-[19px] leading-[1.6] text-neutral-900 truncate" style={{ fontFamily: `"${f.family}"` }}>
                      {f.script === 'latin' ? 'QABAS · Arabic Culture' : text}
                    </div>
                  </button>
                ))}
              </div>
            ))}
            {loaded && families.length === 0 && (
              <div className="p-3 text-[11px] text-neutral-500">No fonts found. Set <code>fontsDirs</code> in studio.config.json.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
