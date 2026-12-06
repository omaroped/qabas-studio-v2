'use client';

// Alt-measure: hold Alt with an element selected and point at another element (or the bare post) to see the
// distances between them in post px, drawn with the same dashed labels as the drag gaps. It lives in the
// editor-only overlay, so exports never contain it.
import React, { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '@/lib/editor/store';
import { Gap } from '@/lib/editor/canvas/gaps';
import { Edges, measureBetween } from '@/lib/editor/canvas/measure';

const edgesOf = (r: DOMRect, c: DOMRect): Edges => ({
  l: ((r.left - c.left) / c.width) * 100, r: ((r.right - c.left) / c.width) * 100,
  t: ((r.top - c.top) / c.height) * 100, b: ((r.bottom - c.top) / c.height) * 100,
});

export function MeasureLayer({ canvasW, canvasH }: { canvasW: number; canvasH: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const selectedId = useEditorStore((s) => s.selectedElementId);
  const [gaps, setGaps] = useState<Gap[]>([]);
  const alt = useRef(false);
  const last = useRef({ x: -1, y: -1 });

  useEffect(() => {
    const clear = () => setGaps((g) => (g.length ? [] : g));
    const measure = () => {
      const host = ref.current;
      if (!alt.current || !selectedId || !host) return clear();
      const c = host.getBoundingClientRect(), { x, y } = last.current;
      if (x < c.left || x > c.right || y < c.top || y > c.bottom) return clear();
      const mine = document.querySelector<HTMLElement>(`.studio-canvas [data-el-id="${CSS.escape(selectedId)}"]`);
      if (!mine) return clear();
      const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-el-id]');
      if (hit && hit === mine) return clear();
      const a = edgesOf(mine.getBoundingClientRect(), c);
      const b: Edges = hit ? edgesOf(hit.getBoundingClientRect(), c) : { l: 0, t: 0, r: 100, b: 100 };
      const next = measureBetween(a, b, canvasW, canvasH);
      setGaps((g) => (JSON.stringify(g) === JSON.stringify(next) ? g : next));
    };
    const onKey = (e: KeyboardEvent) => { alt.current = e.altKey; measure(); };
    const onMove = (e: MouseEvent) => { alt.current = e.altKey; last.current = { x: e.clientX, y: e.clientY }; measure(); };
    const off = () => { alt.current = false; clear(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('blur', off);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('blur', off);
    };
  }, [selectedId, canvasW, canvasH]);

  return (
    <div ref={ref} data-testid="measure-layer" className="absolute inset-0 pointer-events-none">
      {gaps.map((g, i) => (
        <div key={i} data-testid="measure-gap" className={`guide-gap ${g.axis}`}
          style={g.axis === 'x' ? { left: `${g.from}%`, width: `${g.to - g.from}%`, top: `${g.at}%` } : { top: `${g.from}%`, height: `${g.to - g.from}%`, left: `${g.at}%` }}>
          <span>{g.px}</span>
        </div>
      ))}
    </div>
  );
}
