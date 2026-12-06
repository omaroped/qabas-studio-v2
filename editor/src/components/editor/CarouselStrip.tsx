'use client';

import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { slidesOf } from '@/lib/editor/carousel/carousel';
import { FORMAT_DIMENSIONS } from '@/lib/editor/types';
import { useT } from '@/lib/i18n';
import { LazyStaticCanvas } from './StaticCanvas';

export const STRIP_HEIGHT = 112; // px kept free under the canvas for the strip

/** The slides of the open carousel, in order, under the canvas: open, move, delete, add. */
export const CarouselStrip: React.FC = () => {
  const t = useT();
  const posts = useEditorStore((s) => s.posts);
  const currentPostId = useEditorStore((s) => s.currentPostId);
  const setId = posts.find((p) => p.id === currentPostId)?.carousel?.id;
  const slides = useMemo(() => slidesOf(posts, setId), [posts, setId]);
  if (!setId || !slides.length) return null;
  const { selectPost, moveSlide, deletePost, addSlide } = useEditorStore.getState();
  const thumbH = 64, d = FORMAT_DIMENSIONS[slides[0].format], thumbW = Math.round((d.w / d.h) * thumbH);

  return (
    <div data-carousel-strip data-testid="carousel-strip" dir="ltr" onPointerDown={(e) => e.stopPropagation()}
      className="absolute inset-x-0 bottom-0 flex items-center gap-2 px-3 overflow-x-auto studio-scroll border-t border-[var(--studio-border)] bg-[var(--studio-panel-bg)]/95 backdrop-blur"
      style={{ height: STRIP_HEIGHT }}>
      <div className="shrink-0 text-[10px] text-[var(--studio-muted)] leading-tight pe-1" dir="auto">{t('Carousel')}<br />{t('{n} slides', { n: slides.length })}</div>
      {slides.map((p, i) => {
        const open = p.id === currentPostId;
        return (
          <div key={p.id} data-testid="carousel-slide" data-slide-id={p.id} data-open={open} className="group relative shrink-0 flex flex-col items-center gap-0.5">
            <button onClick={() => selectPost(p.id)} title={t('Slide {n}', { n: i + 1 })}
              className={`block overflow-hidden rounded-sm bg-white ${open ? 'ring-2 ring-black' : 'ring-1 ring-[var(--studio-border)]'}`} style={{ width: thumbW, height: thumbH }}>
              <LazyStaticCanvas post={p} width={thumbW} />
            </button>
            <div className="flex items-center gap-0.5 text-[10px]">
              <button data-testid="slide-earlier" aria-label={t('Move slide earlier')} title={t('Move slide earlier')} disabled={i === 0} onClick={() => moveSlide(p.id, i - 1)} className="disabled:opacity-25"><ChevronLeft className="h-3 w-3" /></button>
              <span className="tabular-nums w-4 text-center">{i + 1}</span>
              <button data-testid="slide-later" aria-label={t('Move slide later')} title={t('Move slide later')} disabled={i === slides.length - 1} onClick={() => moveSlide(p.id, i + 1)} className="disabled:opacity-25"><ChevronRight className="h-3 w-3" /></button>
              <button data-testid="slide-delete" aria-label={t('Delete slide')} title={t('Delete slide')} onClick={() => deletePost(p.id)} className="text-rose-600 opacity-0 group-hover:opacity-100 focus:opacity-100"><Trash2 className="h-3 w-3" /></button>
            </div>
          </div>
        );
      })}
      <button data-testid="strip-add-slide" onClick={() => addSlide()} title={t('Add slide')}
        className="shrink-0 flex flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-[var(--studio-border)] text-[10px] text-[var(--studio-muted)] hover:text-[var(--foreground)]" style={{ width: thumbW, height: thumbH }}>
        <Plus className="h-4 w-4" />{t('Add slide')}
      </button>
    </div>
  );
};
