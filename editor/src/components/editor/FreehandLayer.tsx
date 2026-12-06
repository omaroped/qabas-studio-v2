'use client';

import { useRef, useState, type PointerEvent } from 'react';
import { useT } from '@/lib/i18n';
import { MAX_PATH_POINTS, pathData, pathElement } from '@/lib/editor/canvas/freehand';
import { useEditorStore } from '@/lib/editor/store';
import type { PathPoint, Post } from '@/lib/editor/types';

export function FreehandLayer({ post, width, height, finish }: {
  post: Post; width: number; height: number; finish: () => void;
}) {
  const t = useT();
  const stroke = useRef<{ pointer: number; points: PathPoint[] } | null>(null);
  const [preview, setPreview] = useState('');
  const minDistance = 1.5 * 100; // sampled in canvas percentages converted to native pixels
  const clamp = (n: number) => Math.max(0, Math.min(100, n));

  function point(e: PointerEvent<SVGSVGElement>): PathPoint {
    const rect = e.currentTarget.getBoundingClientRect();
    return [clamp((e.clientX - rect.x) / rect.width * 100), clamp((e.clientY - rect.y) / rect.height * 100)];
  }

  return <svg data-editor-only data-freehand data-testid="freehand-surface" aria-label={t('Draw on the canvas')}
    viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none"
    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 40, cursor: 'crosshair', touchAction: 'none' }}
    onPointerDown={(e) => {
      if (e.button !== 0 || stroke.current || post.elements.length >= 500) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      stroke.current = { pointer: e.pointerId, points: [point(e)] };
    }}
    onPointerMove={(e) => {
      const current = stroke.current;
      if (!current || current.pointer !== e.pointerId) return;
      const next = point(e), last = current.points.at(-1)!;
      if (Math.hypot((next[0] - last[0]) * width, (next[1] - last[1]) * height) < minDistance) return;
      if (current.points.length >= MAX_PATH_POINTS - 1) current.points = current.points.filter((_, i) => i % 2 === 0);
      current.points.push(next);
      setPreview(pathData(current.points.map(([x, y]) => [x * width / 100, y * height / 100])));
    }}
    onPointerUp={(e) => {
      const current = stroke.current;
      if (!current || current.pointer !== e.pointerId) return;
      const last = point(e), first = current.points[0];
      if (current.points.length > 1 || Math.hypot((last[0] - first[0]) * width, (last[1] - first[1]) * height) >= minDistance) current.points.push(last);
      const state = useEditorStore.getState();
      const open = state.currentPost();
      const element = open?.id === post.id && open.elements.length < 500 ? pathElement(open, current.points) : null;
      stroke.current = null;
      setPreview('');
      if (element) { state.addElement(element); finish(); }
    }}
    onLostPointerCapture={() => { stroke.current = null; setPreview(''); }}>
    <path d={preview} fill="none" stroke={post.palette.ink} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
  </svg>;
}
