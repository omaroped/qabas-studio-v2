'use client';

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useEditorStore } from '@/lib/editor/store';
import { FORMAT_DIMENSIONS, AnyElement } from '@/lib/editor/types';
import { textureDataUrl, textureBackgroundSize } from '@/lib/styles/textures';
import { CanvasElement } from './CanvasElement';
import { postsNewestFirst } from '@/lib/editor/postOrder';
import { runQA, useQA, SAFE } from '@/lib/editor/qa';

import { Guides } from '@/lib/editor/snap';
import { useLang } from '@/lib/i18n';

export const Canvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const qaInFlight = useRef<Promise<unknown> | null>(null);
  const setIssues = useQA((s) => s.set);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });
  const [guides, setGuides] = useState<Guides | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const post = useEditorStore((s) => s.currentPost());
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const selectElement = useEditorStore((s) => s.selectElement);
  const zoomMode = useEditorStore((s) => s.zoomMode);
  const showSafeArea = useEditorStore((s) => s.showSafeArea);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const setShowShortcuts = useEditorStore((s) => s.setShowShortcuts);
  const showShortcuts = useEditorStore((s) => s.showShortcuts);
  const setContextMenu = useEditorStore((s) => s.setContextMenu);
  const lang = useLang((s) => s.lang);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const { width, height } = e.contentRect;
        setContainerSize({ w: width, h: height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const dims = post ? FORMAT_DIMENSIONS[post.format] : FORMAT_DIMENSIONS.square;
  const nativeW = dims.w, nativeH = dims.h;

  // compute scale
  const scale = useMemo(() => {
    if (!containerSize.w || !containerSize.h) return 0.1;
    if (zoomMode === '100') return 1;
    if (zoomMode === '50') return 0.5;
    // fit
    const pad = 48;
    const sx = (containerSize.w - pad) / nativeW;
    const sy = (containerSize.h - pad) / nativeH;
    return Math.max(0.05, Math.min(sx, sy, 1.2));
  }, [containerSize, nativeW, nativeH, zoomMode]);

  // The texture image only depends on these values — build it once, not on every mouse move / keystroke
  // (Fine Dark Grain alone is ~12,000 SVG circles, encoded to a ~1 MB string).
  const tcx = post?.textureConfig;
  const svgDataUrl = useMemo(() => {
    if (!post || !tcx) return '';
    return textureDataUrl(post.textureId, nativeW, nativeH, tcx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.textureId, tcx?.tint, tcx?.intensity, tcx?.scale, tcx?.blend, nativeW, nativeH]);
  const displayW = nativeW * scale;
  const displayH = nativeH * scale;

  // Global keyboard: undo/redo, escape (delegates element keys to element)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // ignore when typing in an input/textarea/contenteditable
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (document.querySelector('[data-testid="palette"]')) return; // the Ctrl+K switcher is open: its keys are its own
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); }
      else if (e.key === 'Escape') { selectElement(null); setEditingId(null); setContextMenu(null); }
      else if (e.key === '?' || (e.shiftKey && e.key === '/')) { e.preventDefault(); setShowShortcuts(!showShortcuts); }
      else if (e.key === 'PageDown' || e.key === 'PageUp') { // next / previous post (newest first, like the Posts panel)
        e.preventDefault();
        const S = useEditorStore.getState(), order = postsNewestFirst(S.posts), i = order.findIndex((x) => x.id === S.currentPostId);
        const next = order[Math.min(order.length - 1, Math.max(0, i + (e.key === 'PageDown' ? 1 : -1)))];
        if (next && next.id !== S.currentPostId) S.selectPost(next.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, selectElement, setShowShortcuts, showShortcuts, setContextMenu]);

  // QA: re-check the real rendered canvas shortly after every change (and after fonts load)
  useEffect(() => {
    if (!post) return;
    let cancelled = false;
    useQA.getState().setChecking(true); // the post changed: the shown issues are from before until this check finishes
    const run = async () => {
      if (qaInFlight.current) await qaInFlight.current;
      const el = canvasRef.current;
      if (!el || cancelled) return;
      qaInFlight.current = runQA(post, el).then((issues) => { if (!cancelled) setIssues(issues); }).catch((error) => { if (!cancelled) setIssues([{ elementId: null, severity: 'error', message: String(error) }]); });
    };
    let t = setTimeout(run, 350);
    const onFonts = () => { clearTimeout(t); t = setTimeout(run, 100); };
    document.fonts?.addEventListener?.('loadingdone', onFonts);
    return () => { cancelled = true; clearTimeout(t); document.fonts?.removeEventListener?.('loadingdone', onFonts); };

  }, [post, scale, setIssues, lang]);

  // Ctrl/⌘ + click: select the next element underneath (walks through every layer at that spot, backdrops too)
  const onDeepSelect = useCallback((e: React.PointerEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.button !== 0 || !post || !canvasRef.current) return;
    const r = canvasRef.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * 100, py = ((e.clientY - r.top) / r.height) * 100;
    const stack = post.elements
      .filter((el) => !el.hidden && Math.abs(px - el.x) <= el.width / 2 && Math.abs(py - el.y) <= Math.max(el.height, 1) / 2)
      .sort((a, b) => b.zIndex - a.zIndex);
    if (!stack.length) return;
    e.preventDefault(); e.stopPropagation();
    const i = stack.findIndex((el) => el.id === selectedElementId);
    selectElement(stack[(i + 1) % stack.length].id);
  }, [post, selectedElementId, selectElement]);

  // click on empty canvas -> deselect
  const onCanvasPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.target === e.currentTarget) {
      selectElement(null);
      setEditingId(null);
    }
  }, [selectElement]);

  if (!post) {
    return <div ref={containerRef} className="studio-canvas-workspace min-w-0 flex-1 flex items-center justify-center text-sm text-[var(--studio-muted)]">No post selected.</div>;
  }

  const tc = post.textureConfig;

  // sort elements by zIndex
  const sorted = [...post.elements].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div ref={containerRef} dir="ltr" data-testid="canvas-workspace" className="studio-canvas-workspace min-w-0 flex-1 relative overflow-auto studio-scroll bg-[var(--studio-canvas-bg)] flex items-center justify-center p-6">
      <div style={{ width: displayW, height: displayH }} className="relative shrink-0">
        <div
          ref={canvasRef}
          data-format={post.format}
          className="studio-canvas absolute top-0 left-0 shadow-[0_8px_40px_rgba(0,0,0,0.18)] ring-1 ring-black/5"
          style={{
            width: nativeW, height: nativeH,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            isolation: 'isolate', // own stacking context: elements sent to the back (negative layer) stay above the paper, also in the export (which drops the scale transform)
            background: post.palette.paper,
          }}
          onPointerDownCapture={onDeepSelect}
          onPointerDown={onCanvasPointerDown}
        >
          {/* Texture overlay layer */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `url("${svgDataUrl}")`,
              backgroundSize: textureBackgroundSize(post.textureId),
              mixBlendMode: tc.blend as React.CSSProperties['mixBlendMode'],
              opacity: Math.min(1, tc.intensity * 2.2),
            }}
          />

          {/* Elements */}
          {sorted.map((el) => (
            <CanvasElement
              key={el.id}
              element={el}
              canvasW={nativeW}
              canvasH={nativeH}
              displayW={displayW}
              displayH={displayH}
              selected={selectedElementId === el.id}
              onSelect={() => selectElement(el.id)}
              onGuides={setGuides}
              editing={editingId === el.id}
              setEditing={(b) => setEditingId(b ? el.id : null)}
              palette={post.palette}
              otherElements={post.elements.filter((e) => e.id !== el.id)}
              safeSidePct={(SAFE[post.format].side / nativeW) * 100}
            />
          ))}

          {/* Profile picture: Instagram shows it as a circle (guide only, never exported) */}
          {post.format === 'avatar' && (
            <div data-editor-only data-testid="avatar-circle-guide" className="absolute inset-0 rounded-full border-2 border-dashed border-sky-500/80 pointer-events-none" style={{ zIndex: 9999 }} />
          )}

          {/* Safe-area overlay */}
          {showSafeArea && (
            <>
              <div data-editor-only className="absolute border border-dashed border-rose-500/70 pointer-events-none" style={{ top: SAFE[post.format].top, bottom: SAFE[post.format].bottom, left: SAFE[post.format].side, right: SAFE[post.format].side }} />
              <div data-editor-only className="absolute top-2 left-2 text-[18px] text-rose-500/80 font-medium tracking-wide pointer-events-none">SAFE AREA</div>
            </>
          )}

          {/* Alignment guides */}
          {guides?.h.map((y, i) => (
            <div key={`h${i}`} data-editor-only className="guide-line h" style={{ top: `${y}%` }} />
          ))}
          {guides?.v.map((x, i) => (
            <div key={`v${i}`} data-editor-only className="guide-line v" style={{ left: `${x}%` }} />
          ))}
        </div>

        {/* Zoom badge */}
        <div className="absolute -bottom-7 left-0 text-[11px] text-[var(--studio-muted)] tracking-wide">
          {Math.round(scale * 100)}% · {nativeW}×{nativeH}
        </div>
      </div>
    </div>
  );
};
