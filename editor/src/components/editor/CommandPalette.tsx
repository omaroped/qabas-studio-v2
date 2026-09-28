'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { Search, FileText, LayoutTemplate, Frame, PanelLeft, Zap, BookOpen } from 'lucide-react';
import { useEditorStore, LeftDock } from '@/lib/editor/store';
import { STYLE_PRESETS, STYLE_AR } from '@/lib/styles/presets';
import { FORMAT_DIMENSIONS, PostFormat } from '@/lib/editor/types';
import { postsNewestFirst } from '@/lib/editor/postOrder';
import { useContent } from '@/lib/content/store';
import { useT, useLang, tr } from '@/lib/i18n';

// Ctrl+K: jump anywhere by typing — a post, a style (your words are kept), a format, a panel, an action,
// or a content-library post (makes it). Arabic or English, tashkeel and alef forms ignored.

export const usePalette = create<{ open: boolean; setOpen: (b: boolean) => void }>((set) => ({ open: false, setOpen: (open) => set({ open }) }));

type Kind = 'post' | 'style' | 'format' | 'panel' | 'action' | 'content';
interface Item { id: string; kind: Kind; label: string; hint?: string; run: () => void | Promise<unknown> }

const norm = (s: string) => s.toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const KIND_ICON: Record<Kind, React.ReactNode> = {
  post: <FileText className="h-3.5 w-3.5" />, style: <LayoutTemplate className="h-3.5 w-3.5" />, format: <Frame className="h-3.5 w-3.5" />,
  panel: <PanelLeft className="h-3.5 w-3.5" />, action: <Zap className="h-3.5 w-3.5" />, content: <BookOpen className="h-3.5 w-3.5" />,
};
const KIND_LABEL: Record<Kind, string> = { post: 'Post', style: 'Style', format: 'Format', panel: 'Panel', action: 'Action', content: 'Content' };
const PANELS: { id: LeftDock; label: string }[] = [
  { id: 'posts', label: 'Posts' }, { id: 'styles', label: 'Styles' }, { id: 'content', label: 'Content' }, { id: 'quotes', label: 'Quotes' },
  { id: 'presets', label: 'Profile look (presets)' }, { id: 'layers', label: 'Layers' }, { id: 'render', label: 'Render' },
];

export const CommandPalette: React.FC = () => {
  const t = useT();
  const ar = useLang((s) => s.lang) === 'ar';
  const { open, setOpen } = usePalette();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const posts = useEditorStore((s) => s.posts);
  const content = useContent((s) => s.posts);

  // Ctrl/⌘+K anywhere (also while typing in a field)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setQ(''); setSel(0); setOpen(!usePalette.getState().open); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [setOpen]);
  // on open only: empty search, focus the box (not when the content library finishes loading — that would wipe what you typed)
  useEffect(() => {
    if (!open) return;
    setQ(''); setSel(0);
    useEditorStore.getState().setShowShortcuts(false); // the switcher replaces any open overlay (it would trap the keyboard)
    setTimeout(() => inputRef.current?.focus(), 0);
    if (!useContent.getState().loaded) useContent.getState().fetch().catch((e) => console.error('Loading content for the switcher:', e));
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const S = () => useEditorStore.getState();
    const click = (testId: string) => (document.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null)?.click();
    const actions: Item[] = [
      { id: 'a-new', kind: 'action', label: tr('New post'), run: () => { S().newPost(); } },
      { id: 'a-export', kind: 'action', label: tr('Export PNG'), run: () => click('topbar-export') },
      { id: 'a-undo', kind: 'action', label: tr('Undo'), hint: 'Ctrl+Z', run: () => S().undo() },
      { id: 'a-redo', kind: 'action', label: tr('Redo'), hint: 'Ctrl+Shift+Z', run: () => S().redo() },
      { id: 'a-safe', kind: 'action', label: tr('Toggle safe-area overlay'), run: () => S().setShowSafeArea(!S().showSafeArea) },
      { id: 'a-tashkeel-off', kind: 'action', label: tr('Hide tashkeel on all text'), run: () => S().setAllTashkeel(true) },
      { id: 'a-tashkeel-on', kind: 'action', label: tr('Show tashkeel on all text'), run: () => S().setAllTashkeel(false) },
      { id: 'a-lang', kind: 'action', label: tr('Switch interface language (English / العربية)'), run: () => useLang.getState().setLang(useLang.getState().lang === 'ar' ? 'en' : 'ar') },
      { id: 'a-keys', kind: 'action', label: tr('Keyboard shortcuts'), hint: '?', run: () => S().setShowShortcuts(true) },
      { id: 'a-import', kind: 'action', label: tr('Import content'), run: () => { S().setLeftDock('content'); setTimeout(() => click('content-toggle-import'), 50); } },
    ];
    const panels: Item[] = PANELS.map((p) => ({ id: `p-${p.id}`, kind: 'panel', label: tr(p.label), run: () => S().setLeftDock(p.id) }));
    const formats: Item[] = (Object.keys(FORMAT_DIMENSIONS) as PostFormat[]).map((f) => ({ id: `f-${f}`, kind: 'format', label: tr(FORMAT_DIMENSIONS[f].label), run: () => S().setFormat(f) }));
    const styles: Item[] = STYLE_PRESETS.map((s) => ({ id: `s-${s.id}`, kind: 'style', label: ar ? STYLE_AR[s.id]?.name ?? s.name : s.name, hint: ar ? s.name : STYLE_AR[s.id]?.name, run: () => S().applyStyle(s.id) }));
    const postItems: Item[] = postsNewestFirst(posts).map((p) => {
      const text = p.elements.map((e) => ('text' in e && !e.hidden ? (e as { text: string }).text : '')).filter(Boolean).join(' ').replace(/==|\*\*|\*|\[\[|\]\]/g, '');
      return { id: `post-${p.id}`, kind: 'post', label: p.title, hint: text.slice(0, 60), run: () => S().selectPost(p.id) };
    });
    const contentItems: Item[] = content.map((c) => ({
      id: `c-${c.id}`, kind: 'content', label: `${tr('Day {n}', { n: c.day })} · ${c.theme ?? ''} · ${c.type}`,
      hint: (c.text?.sadr || c.text?.body || c.word || '').slice(0, 50), run: () => useContent.getState().makePost(c.id),
    }));
    return [...actions, ...panels, ...formats, ...styles, ...postItems, ...contentItems];
  }, [posts, content, ar]);

  // every item can also be found by its kind: "panel content", "style night", "لوحة المحتوى"
  const shown = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    const list = words.length ? items.filter((it) => { const hay = norm(`${it.label} ${it.hint ?? ''} ${it.id} ${KIND_LABEL[it.kind]} ${tr(KIND_LABEL[it.kind])}`); return words.every((w) => hay.includes(w)); })
      : items.filter((it) => it.kind !== 'post' && it.kind !== 'content').concat(items.filter((it) => it.kind === 'post').slice(0, 8));
    return list.slice(0, 60);
  }, [items, q]);
  useEffect(() => { setSel(0); }, [q]);
  useEffect(() => { listRef.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: 'nearest' }); }, [sel]);

  if (!open) return null;
  // closing empties the box, so the switcher always opens clean
  const close = () => { setOpen(false); setQ(''); setSel(0); };
  const runAt = async (i: number) => { const it = shown[i]; if (!it) return; close(); await it.run(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(shown.length - 1, s + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); runAt(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  };

  return (
    <div data-testid="palette" className="fixed inset-0 z-[10050] bg-black/25 flex items-start justify-center pt-[12vh]" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="w-[560px] max-w-[92vw] rounded-xl bg-white shadow-2xl border border-[var(--studio-border)] overflow-hidden">
        <div className="flex items-center gap-2 px-3 border-b border-[var(--studio-border)]">
          <Search className="h-4 w-4 text-[var(--studio-muted)]" />
          <input ref={inputRef} autoFocus data-testid="palette-input" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
            placeholder={t('Type a post, style, format, panel or action…')} className="flex-1 h-11 text-sm outline-none bg-transparent" />
          <kbd className="text-[10px] text-[var(--studio-muted)] border border-[var(--studio-border)] rounded px-1.5 py-0.5">Esc</kbd>
        </div>
        <div ref={listRef} className="max-h-[52vh] overflow-y-auto py-1">
          {shown.map((it, i) => (
            <button key={it.id} data-idx={i} data-testid={`palette-item-${it.id}`} onMouseEnter={() => setSel(i)} onClick={() => runAt(i)}
              className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-start ${i === sel ? 'bg-black/[0.06]' : ''}`}>
              <span className="text-[var(--studio-muted)] shrink-0">{KIND_ICON[it.kind]}</span>
              <span className="text-[13px] truncate" dir="auto">{it.label}</span>
              {it.hint && <span className="text-[11px] text-[var(--studio-muted)] truncate" dir="auto">{it.hint}</span>}
              <span className="ms-auto text-[10px] text-[var(--studio-muted)] shrink-0">{t(KIND_LABEL[it.kind])}</span>
            </button>
          ))}
          {shown.length === 0 && <div className="px-3 py-6 text-center text-xs text-[var(--studio-muted)]">{t('Nothing found.')}</div>}
        </div>
      </div>
    </div>
  );
};
