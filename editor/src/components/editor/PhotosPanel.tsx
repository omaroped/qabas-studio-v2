'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, Loader2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useEditorStore } from '@/lib/editor/store';
import { useT } from '@/lib/i18n';
import { HOSTED } from '@/lib/hosted/mode';
import { imageSlot } from '@/lib/editor/elements';
import { FORMAT_DIMENSIONS } from '@/lib/editor/types';
import { fileToImageSrc } from '@/lib/editor/canvas/imageUpload';
import type { StockPhoto, StockResult } from '@/lib/stock/unsplash';
import { PanelHeader } from './LeftDock';

// Free stock photos from Unsplash. The search goes through our own server (laptop: /api/stock, web: /stock),
// which holds the key. A picked photo is copied into the post like an upload, so it exports and works offline.
const BASE = HOSTED ? '/stock' : '/api/stock';

export const PhotosPanel: React.FC = () => {
  const t = useT();
  const [q, setQ] = useState('');
  const [photos, setPhotos] = useState<StockPhoto[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState('');
  const [error, setError] = useState('');
  const [noKey, setNoKey] = useState(false);
  const asked = useRef('');

  const search = async (pg: number, query = q.trim()) => {
    setBusy(true); setError('');
    asked.current = `${query}\n${pg}`;
    try {
      const res = await fetch(`${BASE}/search?${new URLSearchParams({ q: query, page: String(pg) })}`);
      const data = (await res.json()) as StockResult & { error?: string; code?: string };
      if (asked.current !== `${query}\n${pg}`) return; // a newer search is on its way
      if (data.code === 'no-key') { setNoKey(true); return; }
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNoKey(false);
      setPhotos((old) => (pg === 1 ? data.photos : [...old, ...data.photos.filter((p) => !old.some((o) => o.id === p.id))]));
      setPage(pg); setMore(data.more);
    } catch (e) {
      console.error('Photo search failed', e);
      setError(t((e as Error).message));
    } finally {
      setBusy(false);
    }
  };
  // the panel opens with Unsplash's newest photos, so it is never an empty box
  const first = useRef(search);
  useEffect(() => { const id = setTimeout(() => void first.current(1, ''), 0); return () => clearTimeout(id); }, []);

  const use = async (p: StockPhoto) => {
    if (adding) return;
    setAdding(p.id);
    try {
      const res = await fetch(`${BASE}/file?${new URLSearchParams({ u: p.full, id: p.id })}`);
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || `HTTP ${res.status}`);
      const blob = await res.blob();
      const src = await fileToImageSrc(new File([blob], `unsplash-${p.id}.jpg`, { type: blob.type || 'image/jpeg' }));
      const s = useEditorStore.getState();
      const post = s.currentPost();
      if (!post) throw new Error('No post is open.');
      const picked = post.elements.find((e) => e.id === s.selectedElementId);
      if (picked?.type === 'image') { s.updateElement(picked.id, { src }); toast({ title: t('Photo replaced') }); return; }
      const { w, h } = FORMAT_DIMENSIONS[post.format];
      const width = 70;
      const height = Math.min(90, (width * w * p.height) / (p.width * h));
      const el = imageSlot({ x: 50, y: 50, width, height, src, fit: 'cover', fadeMask: false, name: `Unsplash · ${p.by}` });
      s.addElement(el);
      s.selectElement(el.id);
      toast({ title: t('Photo added') });
    } catch (e) {
      console.error('Could not add the stock photo', e);
      toast({ title: t('Could not use this image'), description: t((e as Error).message) });
    } finally {
      setAdding('');
    }
  };

  return (
    <div className="h-full flex flex-col" data-testid="photos-panel">
      <PanelHeader title={t('Photos')} subtitle={t('Free photos from Unsplash')} />
      <form className="p-3 border-b border-[var(--studio-border)]" onSubmit={(e) => { e.preventDefault(); void search(1); }}>
        <div className="flex gap-1.5">
          <Input data-testid="photos-query" dir="auto" placeholder={t('Search photos… (English works best)')} value={q} onChange={(e) => setQ(e.target.value)} className="h-7 text-xs" />
          <Button data-testid="photos-search" type="submit" size="sm" className="h-7 px-2" disabled={busy} aria-label={t('Search')}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </form>
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-2.5">
          {noKey && <div data-testid="photos-no-key" className="text-xs leading-relaxed text-[var(--studio-muted)] bg-white border border-[var(--studio-border)] rounded p-2.5">{t('The photo search is not connected yet. It needs a free Unsplash key.')}</div>}
          {error && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded p-2">{error}</div>}
          {!busy && !noKey && !error && page > 0 && photos.length === 0 && <div className="text-center text-xs text-[var(--studio-muted)] py-6">{t('No photos for these words. Try other words.')}</div>}
          <div className="columns-2 gap-2">
            {photos.map((p) => (
              <div key={p.id} className="mb-2 break-inside-avoid rounded overflow-hidden border border-[var(--studio-border)] hover:border-neutral-400 transition-colors">
                <button data-testid="photos-result" onClick={() => void use(p)} disabled={!!adding} title={p.alt || p.by} className="relative block w-full">
                  <img src={p.thumb} alt={p.alt} loading="lazy" width={p.width} height={p.height} className="w-full h-auto block bg-neutral-100" />
                  {adding === p.id && <span className="absolute inset-0 grid place-items-center bg-white/70"><Loader2 className="h-4 w-4 animate-spin" /></span>}
                </button>
                <a data-testid="photos-by" href={p.byUrl} target="_blank" rel="noreferrer" className="block px-1.5 py-1 text-[10px] text-[var(--studio-muted)] truncate hover:underline" dir="ltr">{p.by}</a>
              </div>
            ))}
          </div>
          {more && <Button data-testid="photos-more" variant="outline" size="sm" className="w-full h-7 text-xs" disabled={busy} onClick={() => void search(page + 1)}>{t('More photos')}</Button>}
          {photos.length > 0 && (
            <a href="https://unsplash.com/?utm_source=qabas_studio&utm_medium=referral" target="_blank" rel="noreferrer" className="block text-center text-[10px] text-[var(--studio-muted)] hover:underline">{t('Photos provided by Unsplash')}</a>
          )}
        </div>
      </ScrollArea>
    </div>
  );
};
