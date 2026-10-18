'use client';

import React, { useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, ExternalLink, Loader2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useEditorStore } from '@/lib/editor/store';
import { useT } from '@/lib/i18n';
import { sourceLine, type TurathResult, type TurathVerse } from '@/lib/turath';
import { PanelHeader } from './LeftDock';

// Find a verse in Turath's books (turath.io) and put it in the post with its source under it.
export const TurathPanel: React.FC = () => {
  const t = useT();
  const applyVerse = useEditorStore((s) => s.useTurathVerse);
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const [verses, setVerses] = useState<TurathVerse[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState('');

  const search = async (pg: number, query = q.trim()) => {
    if (query.length < 2 || busy) return;
    setBusy(true); setError('');
    try {
      const res = await fetch(`/api/turath?${new URLSearchParams({ q: query, page: String(pg), ...(all ? { all: '1' } : {}) })}`);
      const data = (await res.json()) as TurathResult & { error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setVerses((old) => (pg === 1 ? data.verses : [...old, ...data.verses.filter((v) => !old.some((o) => o.sadr === v.sadr && o.ajuz === v.ajuz))]));
      setPage(pg); setTotal(data.total); setSearched(query);
    } catch (e) {
      console.error('Turath search failed', e);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const use = (v: TurathVerse) => {
    if (applyVerse(v)) toast({ title: t('Verse added with its source') });
  };

  return (
    <div className="h-full flex flex-col" data-testid="turath-panel">
      <PanelHeader title={t('Find a verse')} subtitle={searched ? `${verses.length} ${t('verses')} · turath.io` : 'turath.io'} />
      <form className="p-3 border-b border-[var(--studio-border)] space-y-2" onSubmit={(e) => { e.preventDefault(); search(1); }}>
        <div className="flex gap-1.5">
          <Input data-testid="turath-query" dir="rtl" placeholder={t('A word or a line of poetry…')} value={q} onChange={(e) => setQ(e.target.value)} className="h-7 text-xs" />
          <Button data-testid="turath-search" type="submit" size="sm" className="h-7 px-2" disabled={busy || q.trim().length < 2} aria-label={t('Search')}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          </Button>
        </div>
        <label className="flex items-center gap-1.5 text-[11px] text-[var(--studio-muted)] cursor-pointer">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          {t('Search all books (not only poetry and adab)')}
        </label>
      </form>
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-2.5">
          {error && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded p-2">{error}</div>}
          {!busy && searched && !error && verses.length === 0 && (
            <div className="text-center text-xs text-[var(--studio-muted)] py-6">{t('No verses on these pages. Try other words or All books.')}</div>
          )}
          {!searched && !busy && <div className="text-center text-xs text-[var(--studio-muted)] py-6 leading-relaxed">{t('Search Turath’s 8,000 Arabic books for a bayt. The book and page go under the verse.')}</div>}
          {verses.map((v, i) => (
            <div key={`${v.bookId}-${v.page}-${i}`} data-testid="turath-result" className="rounded-lg border border-[var(--studio-border)] bg-white p-2.5 space-y-1.5 hover:border-neutral-400 transition-colors">
              <p dir="rtl" className="text-[13px] font-serif leading-relaxed text-neutral-900 text-center">{v.sadr}<br />{v.ajuz}</p>
              <div dir="rtl" className="text-[10px] text-[var(--studio-muted)] leading-snug">{sourceLine(v)}</div>
              <div className="pt-1 flex items-center justify-between border-t border-[var(--studio-border)]">
                <a href={v.url} target="_blank" rel="noreferrer" className="text-[10px] text-[var(--studio-muted)] hover:underline inline-flex items-center gap-1">
                  <ExternalLink className="h-3 w-3" />{t('Open the page')}
                </a>
                <Button data-testid="turath-use" size="sm" className="h-6 text-[11px] px-2.5" onClick={() => use(v)}>{t('Use')}</Button>
              </div>
            </div>
          ))}
          {searched && verses.length > 0 && page * 20 < total && (
            <Button data-testid="turath-more" variant="outline" size="sm" className="w-full h-7 text-[11px]" disabled={busy} onClick={() => search(page + 1, searched)}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t('More')}
            </Button>
          )}
        </div>
      </ScrollArea>
    </div>
  );
};
