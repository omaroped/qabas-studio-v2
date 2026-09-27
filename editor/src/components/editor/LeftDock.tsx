'use client';

import React, { useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Trash2, Download, Copy, Grid3x3 } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { STYLE_PRESETS, styleById } from '@/lib/styles/presets';
import { PROFILE_PRESETS, presetById } from '@/lib/styles/profilePresets';
import { withLook } from '@/lib/styles/look';
import { useT, useLang, plural } from '@/lib/i18n';
import { STYLE_AR } from '@/lib/styles/presets';
import { FORMAT_DIMENSIONS, Post, PostFormat } from '@/lib/editor/types';
import { makePost } from '@/lib/editor/elements';
import { StaticCanvas } from './StaticCanvas';
import { exportCurrentPost } from '@/lib/editor/renderPng';
import { QAList } from './QAList';

function buildPreviewPost(styleId: string, format?: PostFormat): Post {
  const style = styleById(styleId);
  const fmt = format || style.defaultFormat;
  return makePost(style.id, style.palette, style.buildElements(fmt), fmt, style.defaultTextureId);
}

// ─────────────────────────────── Posts ───────────────────────────────
export const PostsPanel: React.FC = () => {
  const t = useT();
  const ar = useLang((st) => st.lang) === 'ar';
  const posts = useEditorStore((s) => s.posts);
  const currentPostId = useEditorStore((s) => s.currentPostId);
  const selectPost = useEditorStore((s) => s.selectPost);
  const newPost = useEditorStore((s) => s.newPost);
  const deletePost = useEditorStore((s) => s.deletePost);
  const duplicatePost = useEditorStore((s) => s.duplicatePost);

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title={t('Posts')} subtitle={plural('{n} document(s)', posts.length)} action={<Button data-testid="new-post" size="sm" variant="outline" className="h-7 text-xs" onClick={() => newPost()}><Plus className="h-3 w-3 me-1" /> {t('New')}</Button>} />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-2">
          {posts.map((p) => (
            <div key={p.id} className={`group rounded-lg border ${currentPostId === p.id ? 'border-black ring-1 ring-black/5' : 'border-[var(--studio-border)]'} overflow-hidden bg-white`}>
              <button onClick={() => selectPost(p.id)} className="block w-full text-start">
                <div className="aspect-[4/5] bg-[var(--studio-canvas-bg)] flex items-center justify-center overflow-hidden">
                  <StaticCanvas post={p} width={160} />
                </div>
                <div className="px-2 py-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium truncate" title={p.title}>{p.title}</span>
                  <span className="text-[10px] text-[var(--studio-muted)] shrink-0 ms-1">{FORMAT_DIMENSIONS[p.format].label.split(' ')[0]}</span>
                </div>
              </button>
              <div className="px-2 pb-1.5 flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button size="icon" variant="ghost" className="h-6 w-6" title={t('Duplicate post')} onClick={() => duplicatePost(p.id)}><Copy className="h-3 w-3" /></Button>
                <Button size="icon" variant="ghost" className="h-6 w-6 text-rose-500" title={t('Delete post')} onClick={() => deletePost(p.id)}><Trash2 className="h-3 w-3" /></Button>
              </div>
            </div>
          ))}
          {posts.length === 0 && <div className="text-xs text-[var(--studio-muted)] text-center py-8">{t('No posts yet. Click "New" to start.')}</div>}
        </div>
      </ScrollArea>
    </div>
  );
};

// ─────────────────────────────── Styles board ───────────────────────────────
export const StylesPanel: React.FC = () => {
  const t = useT();
  const ar = useLang((st) => st.lang) === 'ar';
  const applyStyle = useEditorStore((s) => s.applyStyle);
  const currentStyleId = useEditorStore((s) => s.currentPost()?.styleId);

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title={t('Styles')} subtitle={t('{n} reference-inspired presets', { n: STYLE_PRESETS.length })} />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-3">
          {STYLE_PRESETS.map((s) => {
            const previewPost = buildPreviewPost(s.id);
            return (
              <div key={s.id} className={`rounded-lg border ${currentStyleId === s.id ? 'border-black ring-1 ring-black/5' : 'border-[var(--studio-border)]'} overflow-hidden bg-white`}>
                <button onClick={() => applyStyle(s.id)} className="block w-full text-start">
                  <div className="aspect-square bg-[var(--studio-canvas-bg)] flex items-center justify-center overflow-hidden">
                    <StaticCanvas post={previewPost} width={200} />
                  </div>
                  <div className="px-3 py-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{ar ? STYLE_AR[s.id]?.name ?? s.name : s.name}</span>
                      <span className="text-[9px] font-mono text-[var(--studio-muted)] bg-black/[0.05] px-1.5 py-0.5 rounded">{t('ref')} {s.refId}</span>
                    </div>
                    <p className="text-[10px] text-[var(--studio-muted)] mt-1 leading-relaxed line-clamp-3">{ar ? STYLE_AR[s.id]?.description ?? s.description : s.description}</p>
                    {s.notes && !ar && <p className="text-[10px] text-amber-700 mt-1 italic">{s.notes}</p>}
                    <div className="flex items-center gap-1 mt-2">
                      {[s.palette.paper, s.palette.ink, s.palette.accent, s.palette.muted].map((c, i) => (
                        <span key={i} className="h-3 w-3 rounded-full border border-black/10" style={{ background: c }} />
                      ))}
                    </div>
                  </div>
                </button>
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
      <PanelHeader title={t('Profile look')} subtitle={t('Palette + fonts + texture for {a} of {b} posts', { a: following, b: posts.length })}
        action={<Button data-testid="open-profile-grid" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setShowProfileGrid(true)}><Grid3x3 className="h-3 w-3 me-1" /> {t('Grid')}</Button>} />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-2.5">
          {options.map((o) => {
            const preview = withLook(post, presetById(o.id), null);
            const active = (activePresetId ?? null) === o.id;
            return (
              <button key={o.id ?? 'style'} data-testid={`preset-${o.id ?? 'style'}`} onClick={() => setActivePreset(o.id)}
                className={`w-full flex gap-2.5 rounded-lg border p-2 text-start bg-white ${active ? 'border-black ring-1 ring-black/10' : 'border-[var(--studio-border)] hover:border-neutral-400'}`}>
                <div className="shrink-0 overflow-hidden rounded" style={{ width: 64 }}><StaticCanvas post={preview} width={64} /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold truncate">{o.name}</span>
                    {active && <span className="text-[9px] uppercase tracking-wider bg-black text-white rounded px-1.5 py-0.5">{t('Active')}</span>}
                  </div>
                  {o.nameAr && <div dir={ar ? 'ltr' : 'rtl'} className="text-[11px] text-[var(--studio-muted)]">{o.nameAr}</div>}
                  <p className="text-[10px] text-[var(--studio-muted)] mt-0.5 leading-snug line-clamp-2">{o.description}</p>
                  <div className="flex items-center gap-1 mt-1.5">
                    {[o.palette.paper, o.palette.ink, o.palette.accent, o.palette.muted].map((c, i) => <span key={i} className="h-3 w-3 rounded-full border border-black/10" style={{ background: c }} />)}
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
                    <StaticCanvas post={p} width={d.w * k} />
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

  const [blocked, setBlocked] = useState(false);
  const onRender = async () => {
    if (!post) return;
    setRendering(true);
    try {
      const r = await exportCurrentPost();
      setBlocked(!r.ok);
      if (r.ok) setLastDataUrl(r.dataUrl);
    } finally {
      setRendering(false);
    }
  };

  if (!post) return <div className="p-4 text-xs text-[var(--studio-muted)]">{t('No post selected.')}</div>;

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title={t('Render')} subtitle={t('Export to PNG')} />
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
            {blocked && <p data-testid="export-blocked" className="text-[11px] text-red-700">{t('Export blocked until the problems above are fixed.')}</p>}
            <Button data-testid="export-btn" onClick={onRender} disabled={rendering} className="w-full h-8 text-xs" size="sm">
              <Download className="h-3.5 w-3.5 me-1.5" /> {rendering ? t('Rendering…') : `${t('Export PNG')} (${FORMAT_DIMENSIONS[post.format].w}×${FORMAT_DIMENSIONS[post.format].h})`}
            </Button>
            <p className="text-[10px] text-[var(--studio-muted)] leading-relaxed">
              {t('Saved to data/exports on your computer and downloaded. Exports are blocked while QA finds problems.')}
            </p>
          </div>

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
const PanelHeader: React.FC<{ title: string; subtitle?: string; action?: React.ReactNode }> = ({ title, subtitle, action }) => (
  <div className="px-3 py-2.5 border-b border-[var(--studio-border)] flex items-center justify-between">
    <div>
      <div className="text-sm font-semibold">{title}</div>
      {subtitle && <div className="text-[10px] text-[var(--studio-muted)]">{subtitle}</div>}
    </div>
    {action}
  </div>
);
