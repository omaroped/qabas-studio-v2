'use client';

import React, { useMemo, useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Trash2, Download, Copy, Grid3x3, Upload, Save } from 'lucide-react';
import { downloadBackup, readBackup, restoreExtras } from '@/lib/editor/persistence/backup';
import { toast } from '@/hooks/use-toast';
import { useEditorStore } from '@/lib/editor/store';
import { STYLE_PRESETS, styleById } from '@/lib/styles/presets';
import { PROFILE_PRESETS, presetById } from '@/lib/styles/profilePresets';
import { withLook } from '@/lib/styles/look';
import { useGallery } from '@/lib/editor/ui/firstRun';
import { useT, useLang, plural } from '@/lib/i18n';
import { STYLE_AR } from '@/lib/styles/presets';
import { FORMAT_DIMENSIONS, Post, PostFormat } from '@/lib/editor/types';
import { AllFormatsCard } from './AllFormatsCard';
import { makePost } from '@/lib/editor/elements';
import { StaticCanvas, LazyStaticCanvas } from './StaticCanvas';
import { BrandKitSection } from './BrandKitSection';
import { exportCurrentPost, exportCarousel, exportCurrentVideo } from '@/lib/editor/export/renderPng';
import { isVideoFormat } from '@/lib/editor/export/videoSettings';
import { VideoExportCard } from './VideoExportCard';
import { slidesOf } from '@/lib/editor/carousel/carousel';
import { HOSTED } from '@/lib/hosted/mode';
import { useQA } from '@/lib/editor/quality/qa';
import { QAList } from './QAList';
import { InstagramPublish } from './InstagramPublish';
import { carryText, isUntouched } from '@/lib/editor/text/carryText';
import { postsNewestFirst } from '@/lib/editor/postOrder';
import { useQuotesStore, QuoteItem, QuoteStatus, ScholarInfo } from '@/lib/editor/library/quotes';


// ─────────────────────────────── Posts ───────────────────────────────
const postText = (p: Post) => p.elements.map((e) => ('text' in e ? (e as { text: string }).text : '')).join(' ').replace(/[ً-ٰٟ]/g, '');
function ago(ts: number | undefined, t: ReturnType<typeof useT>): string {
  if (!ts) return '';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return t('now'); if (m < 60) return t('{n} min', { n: m });
  const h = Math.round(m / 60); if (h < 24) return t('{n} h', { n: h });
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export const PostsPanel: React.FC = () => {
  const t = useT();
  const posts = useEditorStore((s) => s.posts);
  const currentPostId = useEditorStore((s) => s.currentPostId);
  const selectPost = useEditorStore((s) => s.selectPost);
  const newPost = useEditorStore((s) => s.newPost);
  const deletePost = useEditorStore((s) => s.deletePost);
  const duplicatePost = useEditorStore((s) => s.duplicatePost);
  const importPosts = useEditorStore((s) => s.importPosts);
  const restoreRef = React.useRef<HTMLInputElement>(null);
  const onRestore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { posts: found, skipped, extras } = await readBackup(file);
      const n = importPosts(found);
      const added = useEditorStore.getState().posts.slice(-n);   // importPosts appends the copies in file order
      const r = await restoreExtras(extras, found, added);
      const parts = [
        skipped ? plural('{n} post(s) skipped (damaged)', skipped) : '',
        r.versions ? plural('{n} version(s)', r.versions) : '',
        r.components ? plural('{n} component(s)', r.components) : '',
        r.fonts ? plural('{n} font(s)', r.fonts) : '',
        r.content ? plural('{n} library item(s)', r.content) : '',
        r.identity === 'restored' ? t('brand identity restored') : r.identity === 'kept' ? t('your current brand identity was kept') : '',
        r.problems.length ? `${t('Not restored')}: ${r.problems.join('; ')}` : '',
      ].filter(Boolean);
      toast({ title: plural('{n} post(s) restored', n), description: parts.join(' · ') || undefined, variant: r.problems.length ? 'destructive' : undefined });
    } catch (e) {
      console.error('Restore failed', e);
      toast({ title: t('Could not restore'), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
    }
  };
  const onBackup = async () => {
    try {
      const { leftOutFonts } = await downloadBackup(posts);
      if (leftOutFonts.length) toast({ title: t('Backup saved'), description: `${t('Fonts left out (their licence does not allow copying)')}: ${leftOutFonts.join(', ')}` });
    } catch (e) {
      console.error('Backup failed', e);
      toast({ title: t('Could not save the backup'), description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    }
  };
  const [q, setQ] = useState('');
  const [oldest, setOldest] = useState(false);
  const list = useMemo(() => {
    const needle = q.trim().replace(/[ً-ٰٟ]/g, '').toLowerCase();
    const l = postsNewestFirst(posts).filter((p) => !needle || `${p.title} ${postText(p)} ${p.styleId}`.toLowerCase().includes(needle));
    return oldest ? l.reverse() : l;
  }, [posts, q, oldest]);
  // keep the open post in view (after PageUp / PageDown or a new post)
  const listRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { listRef.current?.querySelector(`[data-post-card="${currentPostId}"]`)?.scrollIntoView({ block: 'nearest' }); }, [currentPostId]);

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title={t('Posts')} subtitle={q ? `${list.length} / ${posts.length}` : plural('{n} document(s)', posts.length)} action={<div className="flex gap-1">
        <Button data-testid="posts-backup" size="icon" variant="ghost" className="h-7 w-7" title={t('Save a backup of all posts')} disabled={!posts.length} onClick={() => void onBackup()}><Save className="h-3.5 w-3.5" /></Button>
        <Button data-testid="posts-restore" size="icon" variant="ghost" className="h-7 w-7" title={t('Restore posts from a backup')} onClick={() => restoreRef.current?.click()}><Upload className="h-3.5 w-3.5" /></Button>
        <input ref={restoreRef} data-testid="posts-restore-file" type="file" accept="application/json,.json" className="hidden" onChange={(e) => { void onRestore(e.target.files?.[0]); e.target.value = ''; }} />
        <Button data-testid="new-post" size="sm" variant="outline" className="h-7 text-xs" onClick={() => newPost()}><Plus className="h-3 w-3 me-1" /> {t('New')}</Button>
      </div>} />
      <div className="px-3 pt-2.5 pb-2 flex gap-2 border-b border-[var(--studio-border)]">
        <Input data-testid="posts-search" placeholder={t('Search posts…')} value={q} onChange={(e) => setQ(e.target.value)} className="h-7 text-xs flex-1" />
        <button data-testid="posts-order" onClick={() => setOldest((o) => !o)} className="h-7 px-2 rounded-md border border-[var(--studio-border)] text-[11px] shrink-0" title={t('PageUp / PageDown: previous / next post')}>{oldest ? t('Oldest') : t('Newest')}</button>
      </div>
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div ref={listRef} className="p-3 grid grid-cols-2 gap-2.5">
          {list.map((p) => (
            <div key={p.id} data-post-card={p.id} className={`group relative rounded-lg border ${currentPostId === p.id ? 'border-black ring-2 ring-black/80' : 'border-[var(--studio-border)]'} overflow-hidden bg-white`}>
              <button onClick={() => selectPost(p.id)} className="block w-full text-start" title={p.title}>
                <div className="bg-[var(--studio-canvas-bg)] flex items-center justify-center overflow-hidden">
                  <LazyStaticCanvas post={p} width={124} />
                </div>
                <div className="px-2 pt-1 pb-1.5">
                  <div className="text-[11px] font-medium truncate" dir="auto">{p.title}</div>
                  <div className="text-[9.5px] text-[var(--studio-muted)] flex items-center gap-1">
                    <span>{FORMAT_DIMENSIONS[p.format].label.split(' ')[0]}</span>
                    {p.content && <span className="px-1 rounded bg-amber-500/10 text-amber-900/80">{t('Day {n}', { n: p.content.day })}</span>}
                    <span className="ms-auto">{ago(p.createdAt, t)}</span>
                  </div>
                </div>
              </button>
              <div className="absolute top-1 end-1 flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button size="icon" variant="secondary" className="h-6 w-6 shadow-sm" title={t('Duplicate post')} onClick={() => duplicatePost(p.id)}><Copy className="h-3 w-3" /></Button>
                <Button size="icon" variant="secondary" className="h-6 w-6 shadow-sm text-rose-600" title={t('Delete post')} onClick={() => deletePost(p.id)}><Trash2 className="h-3 w-3" /></Button>
              </div>
            </div>
          ))}
          {list.length === 0 && <div className="col-span-2 text-xs text-[var(--studio-muted)] text-center py-8">{posts.length ? t('No post matches.') : t('No posts yet. Click "New" to start.')}</div>}
        </div>
      </ScrollArea>
    </div>
  );
};

// ─────────────────────────────── Styles board ───────────────────────────────
// Style categories for the picker. "With photo" and "Dark" are worked out from the style itself.
const STYLE_TAGS: Record<string, string[]> = {
  poetry: ['colonnade-poster', 'word-echo', 'horizon-seam', 'zellige-ribbon', 'pomegranate-editorial', 'ebru-poster', 'zellige-mihrab', 'dune-duotone', 'manuscript-glow', 'ebru-medallion', 'hairline-classic', 'explainer-bayt', 'calligraphic-watermark', 'cinematic-midnight', 'luxury-parchment', 'night-archive', 'night-archive-paper', 'cinematic-scene', 'title-over-faded-scene', 'calligraphy-showcase', 'coral-glossary'],
  quote: ['pomegranate-page', 'lantern-arch', 'highlighter-quote', 'panel-card', 'maroon-blush', 'proverb-cover', 'bold-hook', 'dialogue', 'grid-paper-student', 'stucco-chalk', 'torn-parchment-cyan', 'vintage-scrapbook', 'mustard-popart', 'hadith-infographic', 'illustrated-insight', 'scholar-portrait', 'scholar-side', 'podcast-circle', 'scholar-card'],
  word: ['coral-glossary', 'explainer-bayt'],
  question: ['reflection-question'],
  carousel: ['carousel-cover'],
};
export const STYLE_CHIPS: { id: string; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'poetry', label: 'Poetry' }, { id: 'quote', label: 'Quote' }, { id: 'word', label: 'Word' },
  { id: 'question', label: 'Question' }, { id: 'photo', label: 'With photo' }, { id: 'dark', label: 'Dark' },
  { id: 'carousel', label: 'Carousel' }, { id: 'avatar', label: 'Profile picture' },
];
const lum = (hex: string) => { const n = parseInt(hex.replace('#', '').slice(0, 6), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255; };
export const styleHas = (s: (typeof STYLE_PRESETS)[number], chip: string): boolean => {
  if (chip === 'all') return true;
  if (chip === 'avatar') return s.defaultFormat === 'avatar';
  if (chip === 'dark') return lum(s.palette.paper) < 0.35;
  if (chip === 'photo') return s.buildElements(s.defaultFormat).some((e) => e.type === 'image');
  return (STYLE_TAGS[chip] ?? []).includes(s.id);
};

/** A style's preview: your current post's words in that layout (or the style's sample). */
export function stylePreview(styleId: string, current: Post | null, mine: boolean): Post {
  const style = styleById(styleId);
  const fmt = style.defaultFormat === 'avatar' ? 'avatar' : current?.format && current.format !== 'avatar' ? current.format : style.defaultFormat;
  const base = makePost(style.id, style.palette, style.buildElements(fmt), fmt, style.defaultTextureId);
  if (!mine || !current || isUntouched(current) || style.defaultFormat === 'avatar') return base;
  return { ...base, elements: carryText(current, base.elements, fmt) };
}

export const StylesPanel: React.FC = () => {
  const t = useT();
  const ar = useLang((st) => st.lang) === 'ar';
  const applyStyle = useEditorStore((s) => s.applyStyle);
  const current = useEditorStore((s) => s.currentPost()) ?? null;
  const currentStyleId = current?.styleId;
  const [q, setQ] = useState('');
  const [chip, setChip] = useState('all');
  const [mine, setMine] = useState(true);
  // previews follow your words only (not every drag or colour change)
  const textSig = current ? current.elements.map((e) => ('text' in e ? `${e.id}:${(e as { text: string }).text}:${e.hidden ? 1 : 0}` : '')).join('|') + current.format : '';
  const previews = useMemo(() => new Map(STYLE_PRESETS.map((s) => [s.id, stylePreview(s.id, current, mine)])),

    [textSig, mine]);
  const needle = q.trim().toLowerCase();
  const shown = STYLE_PRESETS.filter((s) => styleHas(s, chip) && (!needle || `${s.name} ${s.id} ${STYLE_AR[s.id]?.name ?? ''} ${s.description}`.toLowerCase().includes(needle)));

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title={t('Layouts')} subtitle={t('How this post is arranged ({n})', { n: shown.length })}
        action={<span className="flex items-center gap-1 shrink-0">
          <button data-testid="styles-gallery" onClick={() => useGallery.getState().setOpen(true)} title={t('See every layout large')}
            className="h-7 px-2 rounded-md border border-[var(--studio-mint-ink)] bg-[var(--studio-mint-wash)] text-[var(--studio-mint-ink)] text-[11px] font-semibold">{t('Gallery')}</button>
          <button data-testid="styles-mine" onClick={() => setMine((m) => !m)} title={t('Show my text in the previews')}
            className={`h-7 px-2 rounded-md border text-[11px] ${mine ? 'bg-[var(--qabas-ink)] text-white border-[var(--qabas-ink)]' : 'border-[var(--studio-border)]'}`}>{mine ? t('My text') : t('Sample')}</button>
        </span>} />
      <div className="px-3 pt-2.5 pb-2 space-y-2 border-b border-[var(--studio-border)]">
        <Input data-testid="styles-search" placeholder={t('Search layouts…')} value={q} onChange={(e) => setQ(e.target.value)} className="h-7 text-xs" />
        <div className="flex flex-wrap gap-1">
          {STYLE_CHIPS.map((c) => (
            <button key={c.id} data-testid={`styles-chip-${c.id}`} onClick={() => setChip(c.id)}
              className={`h-6 px-2 rounded-full text-[10.5px] border transition-colors ${chip === c.id ? 'bg-[var(--qabas-ink)] text-white border-[var(--qabas-ink)]' : 'border-[var(--studio-border)] hover:border-neutral-400'}`}>{t(c.label)}</button>
          ))}
        </div>
      </div>
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 grid grid-cols-2 gap-2.5">
          {shown.map((s) => {
            const name = ar ? STYLE_AR[s.id]?.name ?? s.name : s.name;
            const active = currentStyleId === s.id;
            return (
              <button key={s.id} data-testid={`style-card-${s.id}`} onClick={() => applyStyle(s.id)} title={ar ? STYLE_AR[s.id]?.description ?? s.description : s.description}
                className={`group rounded-lg border overflow-hidden bg-white text-start transition-shadow hover:shadow-md ${active ? 'border-[var(--studio-mint-ink)] ring-2 ring-[var(--studio-mint-ink)]' : 'border-[var(--studio-border)]'}`}>
                <div className="bg-[var(--studio-canvas-bg)] flex items-center justify-center overflow-hidden p-1.5">
                  <div className="overflow-hidden rounded-[3px] shadow-[0_6px_14px_-8px_#17243a99,0_0_0_1px_#17243a14] transition-transform group-hover:-translate-y-0.5"><LazyStaticCanvas post={previews.get(s.id)!} width={104} /></div>
                </div>
                <div className="px-2 py-1.5 flex items-center gap-1">
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-[var(--qabas-ink)] shrink-0" />}
                  <span className="text-[11px] font-medium truncate">{name}</span>
                </div>
              </button>
            );
          })}
          {shown.length === 0 && <div className="col-span-2 text-center text-xs text-[var(--studio-muted)] py-8">{t('No style matches.')}</div>}
        </div>
      </ScrollArea>
    </div>
  );
};

// ─────────────────────────────── Quotes ───────────────────────────────
export const QuotesPanel: React.FC = () => {
  const t = useT();
  const ar = useLang((st) => st.lang) === 'ar';
  const { scholars, quotes, loading, selectedScholarId, search, selectedCategory, fetchQuotes, updateStatus, setSelectedScholarId, setSearch, setSelectedCategory } = useQuotesStore();
  const applyQuote = useEditorStore((s) => s.useQuote);

  React.useEffect(() => {
    fetchQuotes();
  }, [fetchQuotes]);

  const categories = Array.from(new Set(quotes.map((q) => q.category).filter(Boolean)));

  const filtered = quotes.filter((q) => {
    if (selectedScholarId !== 'all' && (q.scholarId || 'al-tarefe') !== selectedScholarId) return false;
    if (selectedCategory !== 'all' && q.category !== selectedCategory) return false;
    if (search.trim()) {
      const s = search.toLowerCase();
      const matchArabic = (q.arabic || '').toLowerCase().includes(s);
      const matchEnglish = (q.english || '').toLowerCase().includes(s);
      const matchCat = (q.category || '').toLowerCase().includes(s);
      const matchSource = (q.source || '').toLowerCase().includes(s);
      if (!matchArabic && !matchEnglish && !matchCat && !matchSource) return false;
    }
    return true;
  });

  const nextStatus = (current: QuoteStatus): QuoteStatus => {
    if (current === 'needs_checking') return 'checked';
    if (current === 'checked') return 'wrong';
    return 'needs_checking';
  };

  const statusBadge = (q: QuoteItem) => {
    const isChecked = q.status === 'checked';
    const isWrong = q.status === 'wrong';
    const label = isChecked ? '✅ ' + t('Checked') : isWrong ? '❌ ' + t('Wrong') : '⚠️ ' + t('Needs Checking');
    const colorClass = isChecked ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : isWrong ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-700 border-amber-200';

    return (
      <button
        type="button"
        data-testid={`quote-status-${q.id}`}
        onClick={(e) => {
          e.stopPropagation();
          updateStatus(q.scholarId || 'al-tarefe', q.id, nextStatus(q.status));
        }}
        title={t('Click to cycle review status')}
        className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${colorClass} transition-colors`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title={t('Quotes')} subtitle={plural('{n} quotes', filtered.length)} />
      <div className="p-3 border-b border-[var(--studio-border)] space-y-2 bg-[var(--studio-panel-bg)]">
        <Input
          placeholder={t('Search quotes...')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-7 text-xs"
        />
        {categories.length > 1 && (
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full h-7 text-xs bg-white border border-[var(--studio-border)] rounded px-2"
          >
            <option value="all">{t('All Categories')}</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        )}
      </div>
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-3">
          {loading && <div className="text-center text-xs text-[var(--studio-muted)] py-6">{t('Loading quotes...')}</div>}
          {!loading && filtered.length === 0 && (
            <div className="text-center text-xs text-[var(--studio-muted)] py-6">{t('No quotes found')}</div>
          )}
          {filtered.map((q) => {
            const scholar = scholars.find((s) => s.id === (q.scholarId || 'al-tarefe'));
            return (
              <div key={`${q.scholarId || 'al-tarefe'}_${q.id}`} className="rounded-lg border border-[var(--studio-border)] bg-white p-3 space-y-2 hover:border-neutral-400 transition-colors">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-mono text-[var(--studio-muted)] bg-black/[0.04] px-1.5 py-0.5 rounded">#{q.id}</span>
                  {statusBadge(q)}
                </div>
                <div className="text-[11px] font-medium text-amber-900/80 bg-amber-500/10 px-1.5 py-0.5 rounded inline-block">
                  {q.category}
                </div>
                <p dir="rtl" className="text-xs font-serif leading-relaxed text-neutral-900">
                  {q.arabic}
                </p>
                <p dir="ltr" className="text-[11px] text-[var(--studio-muted)] italic leading-snug">
                  {q.english}
                </p>
                <div className="text-[10px] text-[var(--studio-muted)] truncate" dir="rtl">
                  {q.source}
                </div>
                <div className="pt-1 flex items-center justify-between border-t border-[var(--studio-border)]">
                  <span className="text-[10px] text-[var(--studio-muted)]">{scholar?.nameAr || 'الشيخ عبد العزيز الطريفي'}</span>
                  <Button
                    data-testid={`use-quote-${q.id}`}
                    size="sm"
                    variant="default"
                    className="h-6 text-[11px] px-2.5"
                    onClick={() => applyQuote(q, scholar)}
                  >
                    {t('Use')}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
};

// ─────────────────────────────── Profile presets (the look of the whole profile) ───────────────────────────────
export const PresetsPanel: React.FC = () => {
  const t = useT();
  const ar = useLang((st) => st.lang) === 'ar';
  const post = useEditorStore((s) => s.currentPost());
  const activePresetId = useEditorStore((s) => s.activePresetId);
  const setActivePreset = useEditorStore((s) => s.setActivePreset);
  const setShowProfileGrid = useEditorStore((s) => s.setShowProfileGrid);
  const posts = useEditorStore((s) => s.posts);
  const following = posts.filter((p) => p.followProfile !== false).length;

  if (!post) return <div className="p-4 text-xs text-[var(--studio-muted)]">{t('No post selected.')}</div>;
  const options: { id: string | null; name: string; nameAr?: string; description: string; palette: Post['palette'] }[] = [
    { id: null, name: t('Style colours'), description: t('Each post keeps the colours of its style.'), palette: styleById(post.styleId).palette },
    ...PROFILE_PRESETS.map((p) => ({ id: p.id, name: ar ? p.nameAr : p.name, nameAr: ar ? p.name : p.nameAr, description: ar ? p.descriptionAr ?? p.description : p.description, palette: p.palette })),
  ];

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title={t('Colours, fonts & logo')} subtitle={t('Colours, fonts and texture for {a} of {b} posts, plus your logo', { a: following, b: posts.length })}
        action={<Button data-testid="open-profile-grid" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setShowProfileGrid(true)}><Grid3x3 className="h-3 w-3 me-1" /> {t('Grid')}</Button>} />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-2.5">
          <BrandKitSection />
          {options.map((o) => {
            const preview = withLook(post, presetById(o.id), null);
            const active = (activePresetId ?? null) === o.id;
            return (
              <button key={o.id ?? 'style'} data-testid={`preset-${o.id ?? 'style'}`} onClick={() => setActivePreset(o.id)}
                className={`w-full flex gap-2.5 rounded-lg border p-2 text-start bg-white ${active ? 'border-[var(--studio-mint-ink)] ring-2 ring-[var(--studio-mint-ink)]' : 'border-[var(--studio-border)] hover:border-neutral-400'}`}>
                <div className="shrink-0 overflow-hidden rounded-[3px] shadow-[0_6px_14px_-8px_#17243a99,0_0_0_1px_#17243a14]" style={{ width: 84 }}><StaticCanvas post={preview} width={84} /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold truncate">{o.name}</span>
                    {active && <span className="text-[9px] uppercase tracking-wider bg-[var(--qabas-ink)] text-white rounded px-1.5 py-0.5">{t('Active')}</span>}
                  </div>
                  {o.nameAr && <div dir={ar ? 'ltr' : 'rtl'} className="text-[11px] text-[var(--studio-muted)]">{o.nameAr}</div>}
                  <p className="text-[10px] text-[var(--studio-muted)] mt-0.5 leading-snug line-clamp-2">{o.description}</p>
                  <div className="flex items-center gap-1 mt-1.5">
                    {[o.palette.paper, o.palette.ink, o.palette.accent, o.palette.muted].map((c, i) => <span key={i} className="h-4 w-4 rounded-full border border-black/15" style={{ background: c }} />)}
                  </div>
                </div>
              </button>
            );
          })}
          <p className="text-[10px] text-[var(--studio-muted)] leading-relaxed px-1">
            {t('A post can keep its own look: select nothing on the canvas and choose it under')} <b>{t('Look')}</b> {t('on the right.')}
          </p>
        </div>
      </ScrollArea>
    </div>
  );
};

// Instagram profile grid preview: every post, 3 per row, cropped to the 3:4 grid tile.
export const ProfileGrid: React.FC = () => {
  const t = useT();
  const ar = useLang((st) => st.lang) === 'ar';
  const show = useEditorStore((s) => s.showProfileGrid);
  const setShow = useEditorStore((s) => s.setShowProfileGrid);
  const posts = useEditorStore((s) => s.posts);
  const selectPost = useEditorStore((s) => s.selectPost);
  if (!show) return null;
  const ordered = [...posts].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)); // newest first, like Instagram
  const W = 150, H = 200;
  return (
    <div className="fixed inset-0 z-[900] bg-black/60 flex items-center justify-center" onClick={() => setShow(false)}>
      <div data-testid="profile-grid" className="bg-white rounded-xl shadow-2xl max-h-[88vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="px-4 py-3 border-b border-[var(--studio-border)] flex items-center justify-between">
          <div><div className="text-sm font-semibold">{t('Profile grid')}</div><div className="text-[10px] text-[var(--studio-muted)]">{t('{n} posts · newest first · 3:4 tiles as Instagram shows them', { n: posts.length })}</div></div>
          <Button data-testid="grid-close" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setShow(false)}>{t('Close')}</Button>
        </div>
        <div className="overflow-y-auto studio-scroll p-3">
          <div className="grid grid-cols-3 gap-[3px]" style={{ width: W * 3 + 6 }}>
            {ordered.map((p) => {
              const d = FORMAT_DIMENSIONS[p.format];
              const k = Math.max(W / d.w, H / d.h); // cover the tile
              return (
                <button key={p.id} data-testid="grid-cell" title={p.title} onClick={() => { selectPost(p.id); setShow(false); }}
                  className="relative overflow-hidden bg-neutral-100" style={{ width: W, height: H }}>
                  <div className="absolute" style={{ left: (W - d.w * k) / 2, top: (H - d.h * k) / 2 }}>
                    <LazyStaticCanvas post={p} width={d.w * k} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────── Render ───────────────────────────────
export const RenderPanel: React.FC = () => {
  const t = useT();
  const ar = useLang((st) => st.lang) === 'ar';
  const post = useEditorStore((s) => s.currentPost());
  const [rendering, setRendering] = useState(false);
  const [lastDataUrl, setLastDataUrl] = useState<string | null>(null);
  const canExportVideo = !HOSTED && isVideoFormat(post?.format ?? '');

  const [blocked, setBlocked] = useState(false);
  const hasErrors = useQA((s) => s.issues.some((i) => i.severity === 'error')); // also when the top-bar button (not this panel) hit the block
  const onRender = async (force = false) => {
    if (!post) return;
    setRendering(true);
    try {
      const r = await exportCurrentPost({ force });
      setBlocked(!r.ok);
      if (r.ok) setLastDataUrl(r.dataUrl);
    } finally {
      setRendering(false);
    }
  };

  const onRenderVideo = async (seconds: number, audio: File | null) => {
    setRendering(true);
    try {
      const result = await exportCurrentVideo(seconds, audio);
      if (result.ok) toast({ title: t('Exported'), description: t('Saved {file} to data/exports', { file: result.fileName }) });
      else toast({ title: t('Export blocked'), description: result.issues[0]?.message, variant: 'destructive' });
    } catch (error) {
      toast({ title: t('Export failed'), description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    } finally { setRendering(false); }
  };

  // a carousel exports as one set: every slide, numbered 01.png, 02.png…
  const setId = post?.carousel?.id;
  const setSize = useEditorStore((s) => (setId ? slidesOf(s.posts, setId).length : 0));
  const [setBlockedAt, setSetBlockedAt] = useState<number | null>(null);
  const [setSaved, setSetSaved] = useState<string | null>(null);
  const [setWasPdf, setSetWasPdf] = useState(false); // 'Export anyway' repeats the last kind (zip or PDF)
  const onRenderSet = async (force = false, pdf = false) => {
    if (!post?.carousel) return;
    setSetWasPdf(pdf);
    setRendering(true);
    try {
      const r = await exportCarousel(post.carousel.id, { force, pdf });
      setSetBlockedAt(r.ok ? null : r.slide);
      setSetSaved(r.ok ? (r.saved ? `${r.saved}/ · ${r.zipName}` : r.zipName) : null);
      if (r.ok) toast({ title: t('Carousel exported'), description: t('{n} slides', { n: r.files.length }) });
    } catch (e) {
      console.error('Carousel export failed', e);
      toast({ title: t('Export failed'), description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    } finally {
      setRendering(false);
    }
  };

  if (!post) return <div className="p-4 text-xs text-[var(--studio-muted)]">{t('No post selected.')}</div>;

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title={t('Render')} subtitle={t(canExportVideo ? 'Export to PNG or MP4' : 'Export to PNG')} />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-3">
          <div className="bg-white rounded-md border border-[var(--studio-border)] p-3">
            <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)] mb-2">{t('Preview')}</div>
            <div className="flex justify-center bg-[var(--studio-canvas-bg)] rounded p-3">
              <StaticCanvas post={post} width={180} />
            </div>
            <div className="mt-2 text-[10px] text-[var(--studio-muted)] text-center">{FORMAT_DIMENSIONS[post.format].w} × {FORMAT_DIMENSIONS[post.format].h}px · {post.format}</div>
          </div>

          <div className="bg-white rounded-md border border-[var(--studio-border)] p-3 space-y-2">
            <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)]">{t('Export')}</div>
            <QAList />
            {blocked && <p data-testid="export-blocked" className="text-[11px] text-red-700">{t('Export blocked until the problems above are fixed — or choose Export anyway.')}</p>}
            <Button data-testid="export-btn" onClick={() => onRender()} disabled={rendering} className="w-full h-8 text-xs" size="sm">
              <Download className="h-3.5 w-3.5 me-1.5" /> {rendering ? t('Rendering…') : `${t('Export PNG')} (${FORMAT_DIMENSIONS[post.format].w}×${FORMAT_DIMENSIONS[post.format].h})`}
            </Button>
            {(blocked || hasErrors) && (
              <Button data-testid="export-anyway" variant="outline" onClick={() => onRender(true)} disabled={rendering} className="w-full h-8 text-xs" size="sm">
                {t('Export anyway')}
              </Button>
            )}
            <p className="text-[10px] text-[var(--studio-muted)] leading-relaxed">
              {t(HOSTED ? 'Downloaded to this device. Exports are blocked while QA finds problems.' : 'Saved to data/exports on your computer and downloaded. Exports are blocked while QA finds problems.')}
            </p>
          </div>

          {canExportVideo && <VideoExportCard key={post.id} disabled={rendering} onExport={onRenderVideo} />}

          {setSize > 0 && (
            <div data-testid="carousel-export" className="bg-white rounded-md border border-[var(--studio-border)] p-3 space-y-2">
              <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)]">{t('Carousel')} · {t('{n} slides', { n: setSize })}</div>
              {setBlockedAt != null && <p data-testid="carousel-export-blocked" className="text-[11px] text-red-700">{t('Slide {n} has problems (shown above). Fix them — or choose Export anyway.', { n: setBlockedAt })}</p>}
              <Button data-testid="export-set-btn" onClick={() => onRenderSet()} disabled={rendering} className="w-full h-8 text-xs" size="sm">
                <Download className="h-3.5 w-3.5 me-1.5" /> {rendering ? t('Rendering…') : t('Export all {n} slides', { n: setSize })}
              </Button>
              <Button data-testid="export-set-pdf" variant="outline" onClick={() => onRenderSet(false, true)} disabled={rendering} className="w-full h-8 text-xs" size="sm">
                <Download className="h-3.5 w-3.5 me-1.5" /> {t('Download as PDF')}
              </Button>
              {setBlockedAt != null && (
                <Button data-testid="export-set-anyway" variant="outline" onClick={() => onRenderSet(true, setWasPdf)} disabled={rendering} className="w-full h-8 text-xs" size="sm">{t('Export anyway')}</Button>
              )}
              {setSaved && <p data-testid="carousel-export-saved" className="text-[10px] text-emerald-700 break-all" dir="ltr">{setSaved}</p>}
              <p className="text-[10px] text-[var(--studio-muted)] leading-relaxed">
                {HOSTED ? t('Downloaded as one zip: 01.png, 02.png… in order.') : t('Saved as 01.png, 02.png… in one folder under data/exports, and downloaded as one zip.')}
              </p>
              <p className="text-[10px] text-[var(--studio-muted)] leading-relaxed">{t('One PDF, a page per slide at the slide\'s pixel size — made from the same checked PNGs.')}</p>
            </div>
          )}

          <AllFormatsCard />

          {!HOSTED && <InstagramPublish />}

          {lastDataUrl && (
            <div className="bg-white rounded-md border border-[var(--studio-border)] p-3">
              <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)] mb-2">{t('Last export')}</div>
              <img src={lastDataUrl} alt="last render" className="w-full rounded border border-[var(--studio-border)]" />
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
};

// ─────────────────────────────── Shared header ───────────────────────────────
export const PanelHeader: React.FC<{ title: string; subtitle?: string; action?: React.ReactNode }> = ({ title, subtitle, action }) => (
  <div className="px-3 py-2.5 border-b border-[var(--studio-border)] flex items-center justify-between gap-2 [&>:last-child:not(:first-child)]:shrink-0 [&>:last-child:not(:first-child)]:whitespace-nowrap">
    <div className="min-w-0">
      <div className="text-sm font-semibold">{title}</div>
      {subtitle && <div className="text-[10px] text-[var(--studio-muted)]">{subtitle}</div>}
    </div>
    {action}
  </div>
);
