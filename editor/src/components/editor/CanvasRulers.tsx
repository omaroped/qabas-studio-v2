'use client';

import { useRef, useState, type PointerEvent, type RefObject } from 'react';
import { useT } from '@/lib/i18n';
import { useEditorStore } from '@/lib/editor/store';
import { uid } from '@/lib/editor/elements';
import type { CanvasGuide, Post } from '@/lib/editor/types';

export function CanvasRulers({ post, canvas, width, height, shown }: {
  post: Post; canvas: RefObject<HTMLDivElement | null>; width: number; height: number; shown: boolean;
}) {
  const t = useT();
  const guides = post.guides ?? [];
  const active = useRef<{ id: string; axis: CanvasGuide['axis']; pointer: number } | null>(null);
  const [preview, setPreview] = useState<CanvasGuide | null>(null);

  function position(e: PointerEvent, axis: CanvasGuide['axis']) {
    const rect = canvas.current?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return null;
    const percent = axis === 'x' ? (e.clientX - rect.x) / rect.width : (e.clientY - rect.y) / rect.height;
    return Math.round(percent * 10000) / 100;
  }

  function store(id: string, next?: CanvasGuide) {
    const s = useEditorStore.getState();
    if (s.currentPostId !== post.id) return;
    const rest = (s.currentPost()?.guides ?? []).filter((g) => g.id !== id);
    if (next) rest.push(next);
    s.updatePost({ guides: rest });
  }

  function drag(axis: CanvasGuide['axis'], id?: string) {
    return {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        if (e.button !== 0 || active.current || (!id && guides.length >= 100)) return;
        e.stopPropagation();
        active.current = { id: id ?? uid(), axis, pointer: e.pointerId };
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        const d = active.current;
        if (!d || d.pointer !== e.pointerId) return;
        const percent = position(e, d.axis);
        if (percent !== null) setPreview({ id: d.id, axis: d.axis, at: Math.max(0, Math.min(100, percent)) });
      },
      onPointerUp(e: PointerEvent<HTMLElement>) {
        const d = active.current;
        if (!d || d.pointer !== e.pointerId) return;
        active.current = null;
        setPreview(null);
        const at = position(e, d.axis);
        if (at !== null && at >= 0 && at <= 100) store(d.id, { id: d.id, axis: d.axis, at });
        else if (id) store(id);
      },
      onLostPointerCapture() {
        active.current = null;
        setPreview(null);
      },
    };
  }

  const withPreview = preview ? [...guides.filter((g) => g.id !== preview.id), preview] : guides;
  return <div data-rulers style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 20 }}>
    {shown && (['x', 'y'] as const).map((axis) => {
      const horizontal = axis === 'x';
      const size = horizontal ? width : height;
      const title = t(horizontal ? 'Horizontal ruler' : 'Vertical ruler');
      return <button type="button" key={axis} aria-label={title} title={title}
        data-testid={horizontal ? 'ruler-x' : 'ruler-y'}
        className="select-none bg-white/95 text-[9px] text-neutral-500 border border-neutral-300"
        style={{ position: 'absolute', pointerEvents: 'auto', touchAction: 'none', ...(horizontal
          ? { left: 0, width: '100%', top: -16, height: 16, cursor: 'ns-resize' }
          : { top: 0, height: '100%', left: -16, width: 16, cursor: 'ew-resize' }) }}
        onClick={(e) => {
          if (e.detail !== 0 || guides.length >= 100) return;
          const guide = { id: uid(), axis: horizontal ? 'y' as const : 'x' as const, at: 50 };
          store(guide.id, guide);
        }} {...drag(horizontal ? 'y' : 'x')}>
        {Array.from({ length: 10 }, (_, i) => <span key={i} className={`absolute whitespace-nowrap ${horizontal ? 'bottom-0 ps-0.5 border-s border-neutral-300' : 'left-0 pb-0.5 border-b border-neutral-300 [writing-mode:vertical-rl]'}`}
          style={horizontal ? { left: `${i * 10}%`, bottom: 0, position: 'absolute' } : { top: `${i * 10}%`, left: 0, position: 'absolute', writingMode: 'vertical-rl' }}>{Math.round(size * i / 10)}</span>)}
      </button>;
    })}
    {withPreview.map((g) => <button key={g.id} type="button" data-testid="manual-guide" data-axis={g.axis}
      aria-label={t('Alignment guide')} title={t('Drag to move. Delete removes the guide.')}
      className="group"
      style={{ position: 'absolute', pointerEvents: 'auto', touchAction: 'none', ...(g.axis === 'x'
        ? { left: `${g.at}%`, top: 0, height: '100%', width: 12, transform: 'translateX(-50%)', cursor: 'ew-resize' }
        : { top: `${g.at}%`, left: 0, width: '100%', height: 12, transform: 'translateY(-50%)', cursor: 'ns-resize' }) }}
      onDoubleClick={() => store(g.id)}
      onKeyDown={(e) => {
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); store(g.id); }
      }} {...drag(g.axis, g.id)}>
      <span className="bg-cyan-600 group-focus-visible:bg-blue-800" style={{ position: 'absolute', ...(g.axis === 'x'
        ? { left: '50%', top: 0, height: '100%', width: 1 } : { top: '50%', left: 0, width: '100%', height: 1 }) }} />
    </button>)}
  </div>;
}
