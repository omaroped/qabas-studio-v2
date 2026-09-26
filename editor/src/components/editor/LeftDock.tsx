'use client';

import React, { useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Trash2, Download, Copy, Image as ImageIcon } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { STYLE_PRESETS, styleById } from '@/lib/styles/presets';
import { TEXTURES, textureById } from '@/lib/styles/textures';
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
  const posts = useEditorStore((s) => s.posts);
  const currentPostId = useEditorStore((s) => s.currentPostId);
  const selectPost = useEditorStore((s) => s.selectPost);
  const newPost = useEditorStore((s) => s.newPost);
  const deletePost = useEditorStore((s) => s.deletePost);
  const duplicatePost = useEditorStore((s) => s.duplicatePost);

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title="Posts" subtitle={`${posts.length} document(s)`} action={<Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => newPost()}><Plus className="h-3 w-3 mr-1" /> New</Button>} />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-2">
          {posts.map((p) => (
            <div key={p.id} className={`group rounded-lg border ${currentPostId === p.id ? 'border-black ring-1 ring-black/5' : 'border-[var(--studio-border)]'} overflow-hidden bg-white`}>
              <button onClick={() => selectPost(p.id)} className="block w-full text-left">
                <div className="aspect-[4/5] bg-[var(--studio-canvas-bg)] flex items-center justify-center overflow-hidden">
                  <StaticCanvas post={p} width={160} />
                </div>
                <div className="px-2 py-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium truncate" title={p.title}>{p.title}</span>
                  <span className="text-[10px] text-[var(--studio-muted)] shrink-0 ml-1">{FORMAT_DIMENSIONS[p.format].label.split(' ')[0]}</span>
                </div>
              </button>
              <div className="px-2 pb-1.5 flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button size="icon" variant="ghost" className="h-6 w-6" title="Duplicate post" onClick={() => duplicatePost(p.id)}><Copy className="h-3 w-3" /></Button>
                <Button size="icon" variant="ghost" className="h-6 w-6 text-rose-500" title="Delete post" onClick={() => deletePost(p.id)}><Trash2 className="h-3 w-3" /></Button>
              </div>
            </div>
          ))}
          {posts.length === 0 && <div className="text-xs text-[var(--studio-muted)] text-center py-8">No posts yet. Click "New" to start.</div>}
        </div>
      </ScrollArea>
    </div>
  );
};

// ─────────────────────────────── Styles board ───────────────────────────────
export const StylesPanel: React.FC = () => {
  const applyStyle = useEditorStore((s) => s.applyStyle);
  const currentStyleId = useEditorStore((s) => s.currentPost()?.styleId);

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title="Styles" subtitle="15 reference-inspired presets" />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-3">
          {STYLE_PRESETS.map((s) => {
            const previewPost = buildPreviewPost(s.id);
            return (
              <div key={s.id} className={`rounded-lg border ${currentStyleId === s.id ? 'border-black ring-1 ring-black/5' : 'border-[var(--studio-border)]'} overflow-hidden bg-white`}>
                <button onClick={() => applyStyle(s.id)} className="block w-full text-left">
                  <div className="aspect-square bg-[var(--studio-canvas-bg)] flex items-center justify-center overflow-hidden">
                    <StaticCanvas post={previewPost} width={200} />
                  </div>
                  <div className="px-3 py-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{s.name}</span>
                      <span className="text-[9px] font-mono text-[var(--studio-muted)] bg-black/[0.05] px-1.5 py-0.5 rounded">ref {s.refId}</span>
                    </div>
                    <p className="text-[10px] text-[var(--studio-muted)] mt-1 leading-relaxed line-clamp-3">{s.description}</p>
                    {s.notes && <p className="text-[10px] text-amber-700 mt-1 italic">{s.notes}</p>}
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

// ─────────────────────────────── Presets (palette + textures) ───────────────────────────────
export const PresetsPanel: React.FC = () => {
  const post = useEditorStore((s) => s.currentPost());
  const applyTexture = useEditorStore((s) => s.applyTexture);
  const updateTextureConfig = useEditorStore((s) => s.updateTextureConfig);
  const updatePalette = useEditorStore((s) => s.updatePalette);

  if (!post) return <div className="p-4 text-xs text-[var(--studio-muted)]">No post selected.</div>;

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title="Presets" subtitle="Textures & palettes" />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-4">
          <div>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)] mb-2">Textures</div>
            <div className="grid grid-cols-2 gap-2">
              {TEXTURES.map((t) => {
                const svg = t.build(80, 80, t.defaultTint, t.defaultIntensity, t.defaultScale, t.defaultBlend);
                const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
                return (
                  <button key={t.id} onClick={() => applyTexture(t.id)} className={`rounded-md border ${post.textureId === t.id ? 'border-black ring-1 ring-black/10' : 'border-[var(--studio-border)]'} overflow-hidden bg-white text-left`}>
                    <div className="aspect-square" style={{ backgroundImage: `url("${url}")`, backgroundSize: 'cover', background: '#f5f5f0' }}>
                      <div style={{ width: '100%', height: '100%', backgroundImage: `url("${url}")`, backgroundSize: '100% 100%' }} />
                    </div>
                    <div className="px-1.5 py-1 text-[10px] font-medium">{t.name}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)] mb-2">Texture tuning</div>
            <div className="space-y-2 bg-white rounded-md border border-[var(--studio-border)] p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[var(--studio-muted)]">Intensity</span>
                <input type="range" min={0} max={100} value={Math.round(post.textureConfig.intensity * 100)} onChange={(e) => updateTextureConfig({ intensity: parseInt(e.target.value) / 100 })} className="studio-range w-32" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[var(--studio-muted)]">Scale</span>
                <input type="range" min={25} max={400} value={Math.round(post.textureConfig.scale * 100)} onChange={(e) => updateTextureConfig({ scale: parseInt(e.target.value) / 100 })} className="studio-range w-32" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[var(--studio-muted)]">Tint</span>
                <input type="color" value={post.textureConfig.tint} onChange={(e) => updateTextureConfig({ tint: e.target.value })} className="h-6 w-8 rounded border border-[var(--studio-border)]" />
              </div>
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)] mb-2">Palette swatches</div>
            <div className="space-y-1.5 bg-white rounded-md border border-[var(--studio-border)] p-3">
              {(['paper', 'ink', 'accent', 'muted', 'panel'] as const).map((key) => (
                <div key={key} className="flex items-center justify-between">
                  <span className="text-[11px] text-[var(--studio-muted)] capitalize">{key}</span>
                  <input type="color" value={(post.palette as any)[key] || '#888888'} onChange={(e) => updatePalette({ [key]: e.target.value } as any)} className="h-6 w-8 rounded border border-[var(--studio-border)]" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
};

// ─────────────────────────────── Render ───────────────────────────────
export const RenderPanel: React.FC = () => {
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

  if (!post) return <div className="p-4 text-xs text-[var(--studio-muted)]">No post selected.</div>;

  return (
    <div className="h-full flex flex-col">
      <PanelHeader title="Render" subtitle="Export to PNG" />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-3">
          <div className="bg-white rounded-md border border-[var(--studio-border)] p-3">
            <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)] mb-2">Preview</div>
            <div className="flex justify-center bg-[var(--studio-canvas-bg)] rounded p-3">
              <StaticCanvas post={post} width={180} />
            </div>
            <div className="mt-2 text-[10px] text-[var(--studio-muted)] text-center">{FORMAT_DIMENSIONS[post.format].w} × {FORMAT_DIMENSIONS[post.format].h}px · {post.format}</div>
          </div>

          <div className="bg-white rounded-md border border-[var(--studio-border)] p-3 space-y-2">
            <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)]">Export</div>
            <QAList />
            {blocked && <p data-testid="export-blocked" className="text-[11px] text-red-700">Export blocked until the problems above are fixed.</p>}
            <Button data-testid="export-btn" onClick={onRender} disabled={rendering} className="w-full h-8 text-xs" size="sm">
              <Download className="h-3.5 w-3.5 mr-1.5" /> {rendering ? 'Rendering…' : `Export PNG (${FORMAT_DIMENSIONS[post.format].w}×${FORMAT_DIMENSIONS[post.format].h})`}
            </Button>
            <p className="text-[10px] text-[var(--studio-muted)] leading-relaxed">
              Saved to data/exports on your computer and downloaded. Exports are blocked while QA finds problems.
            </p>
          </div>

          {lastDataUrl && (
            <div className="bg-white rounded-md border border-[var(--studio-border)] p-3">
              <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)] mb-2">Last export</div>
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
