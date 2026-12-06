'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { useFindReplace, listMatches, scopePosts, applyReplace } from '@/lib/editor/text/findReplace';
import { useT } from '@/lib/i18n';

// Ctrl/Cmd+H (or the Ctrl+K action "Find and replace text"): find a word or phrase in every text element of the
// open post or its whole carousel set, step through the matches, replace one or all. Mounted once by the Editor.

export const FindReplace: React.FC = () => {
  const t = useT();
  const { open, query, replacement, ignoreTashkeel, scope, active, set } = useFindReplace();
  const posts = useEditorStore((s) => s.posts);
  const currentPostId = useEditorStore((s) => s.currentPostId);
  const inputRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        set({ open: true });
        setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select(); }, 0);
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [set]);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 0); }, [open]);

  const cur = posts.find((p) => p.id === currentPostId);
  const inSet = !!cur?.carousel;
  const effScope = inSet ? scope : 'post';
  const matches = useMemo(() => listMatches(scopePosts(posts, currentPostId, effScope), query, ignoreTashkeel), [posts, currentPostId, effScope, query, ignoreTashkeel]);
  const idx = matches.length ? Math.min(active, matches.length - 1) : -1;

  if (!open) return null;

  const go = (to: number) => {
    if (!matches.length) return;
    const n = (to + matches.length) % matches.length, m = matches[n];
    set({ active: n });
    const s = useEditorStore.getState();
    if (m.postId !== s.currentPostId) s.selectPost(m.postId);
    s.selectElement(m.elementId);
  };
  const doReplace = (all: boolean) => {
    if (!matches.length) return;
    const r = applyReplace(effScope, query, replacement, ignoreTashkeel, all ? undefined : matches[idx]);
    setNote(all ? t('Replaced {n} in {p} post(s)', { n: r.matches, p: r.posts }) : t('Replaced 1'));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); set({ open: false }); }
    else if (e.key === 'Enter') { e.preventDefault(); go(idx + (e.shiftKey ? -1 : 1)); }
  };
  const fieldCls = 'h-8 w-full rounded-md border border-[var(--studio-border)] bg-white px-2 text-[13px] outline-none focus:border-neutral-500';
  const btnCls = 'h-8 px-2.5 rounded-md border border-[var(--studio-border)] bg-white text-[12px] hover:bg-black/[0.05] disabled:opacity-40 disabled:pointer-events-none';

  return (
    <div data-testid="find-panel" role="dialog" aria-label={t('Find and replace text')} onKeyDown={onKey}
      className="fixed top-16 end-4 z-[10040] w-[330px] max-w-[92vw] rounded-xl border border-[var(--studio-border)] bg-white shadow-xl p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="text-[11px] uppercase tracking-[0.15em] text-[var(--studio-muted)]">{t('Find and replace text')}</h2>
        <button data-testid="find-close" aria-label={t('Close')} className="text-[var(--studio-muted)] hover:text-black" onClick={() => set({ open: false })}><X className="h-4 w-4" /></button>
      </div>
      <div className="flex items-center gap-1.5">
        <input ref={inputRef} data-testid="find-input" dir="auto" className={fieldCls} placeholder={t('Find')} value={query}
          onChange={(e) => { set({ query: e.target.value, active: 0 }); setNote(''); }} />
        <button data-testid="find-prev" aria-label={t('Previous match')} className={btnCls} disabled={!matches.length} onClick={() => go(idx - 1)}><ChevronUp className="h-3.5 w-3.5" /></button>
        <button data-testid="find-next" aria-label={t('Next match')} className={btnCls} disabled={!matches.length} onClick={() => go(idx + 1)}><ChevronDown className="h-3.5 w-3.5" /></button>
      </div>
      <input data-testid="replace-input" dir="auto" className={fieldCls} placeholder={t('Replace with')} value={replacement}
        onChange={(e) => { set({ replacement: e.target.value }); setNote(''); }} />
      <label className="flex items-center gap-2 text-[12px] cursor-pointer">
        <input data-testid="find-ignore-tashkeel" type="checkbox" checked={ignoreTashkeel} onChange={(e) => set({ ignoreTashkeel: e.target.checked, active: 0 })} />
        {t('Ignore tashkeel while searching')}
      </label>
      {inSet && (
        <div className="flex gap-1.5 text-[12px]" role="radiogroup" aria-label={t('Where to search')}>
          {(['post', 'set'] as const).map((s) => (
            <button key={s} data-testid={`find-scope-${s}`} role="radio" aria-checked={effScope === s} onClick={() => set({ scope: s, active: 0 })}
              className={`${btnCls} flex-1 ${effScope === s ? 'bg-black/[0.08] border-neutral-500' : ''}`}>{s === 'post' ? t('This post') : t('Whole carousel')}</button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <button data-testid="find-replace" className={btnCls} disabled={!matches.length} onClick={() => doReplace(false)}>{t('Replace')}</button>
        <button data-testid="find-replace-all" className={btnCls} disabled={!matches.length} onClick={() => doReplace(true)}>{t('Replace all')}</button>
        <span data-testid="find-count" className="ms-auto text-[12px] text-[var(--studio-muted)]" aria-live="polite">
          {!query ? '' : matches.length ? t('{i} of {n}', { i: idx + 1, n: matches.length }) : t('No matches')}
        </span>
      </div>
      {note && <div data-testid="find-note" className="text-[11px] text-[var(--studio-muted)]">{note}</div>}
    </div>
  );
};
