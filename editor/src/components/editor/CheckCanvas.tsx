'use client';

import React, { useMemo } from 'react';
import { useEditorStore } from '@/lib/editor/store';
import { FORMAT_DIMENSIONS } from '@/lib/editor/types';
import { paperFill } from '@/lib/editor/canvas/paint';
import { resolveToken, tokenOwner } from '@/lib/editor/colorTokens';
import { textureDataUrl, textureBackgroundSize } from '@/lib/styles/textures';
import { SAFE } from '@/lib/editor/quality/qa';
import { useCheckPost } from '@/lib/editor/quality/checkOffscreen';
import { CanvasElement } from './CanvasElement';

const noop = () => {};

/** Mounted once beside the canvas; draws nothing until a check asks for a post. */
export function CheckCanvas() {
  const id = useCheckPost((s) => s.id);
  const post = useEditorStore((s) => (id ? s.posts.find((p) => p.id === id) : undefined));
  const tokens = useEditorStore((s) => post && tokenOwner(post, s.posts).colorTokens);
  const dims = post ? FORMAT_DIMENSIONS[post.format] : null;
  const texture = useMemo(() => (post && dims ? textureDataUrl(post.textureId, dims.w, dims.h, post.textureConfig) : ''), [post, dims]);
  const sorted = useMemo(() => (post ? [...post.elements].sort((a, b) => a.zIndex - b.zIndex) : []), [post]);
  if (!post || !dims) return null;
  const safeSidePct = (SAFE[post.format].side / dims.w) * 100;
  return (
    <div aria-hidden data-editor-only style={{ position: 'fixed', left: -4 * dims.w, top: 0, pointerEvents: 'none' }}>
      <div
        ref={(node) => { if (node && useCheckPost.getState().node !== node) useCheckPost.setState({ node }); }}
        data-check-canvas data-post-id={post.id} data-format={post.format}
        style={{ position: 'relative', width: dims.w, height: dims.h, isolation: 'isolate', background: paperFill(post) }}
      >
        <div className="absolute inset-0 pointer-events-none" style={{
          backgroundImage: `url("${texture}")`, backgroundSize: textureBackgroundSize(post.textureId),
          mixBlendMode: post.textureConfig.blend as React.CSSProperties['mixBlendMode'], opacity: Math.min(1, post.textureConfig.intensity * 2.2),
        }} />
        {sorted.map((el) => (
          <CanvasElement key={el.id} element={resolveToken(el, tokens ?? undefined)}
            canvasW={dims.w} canvasH={dims.h} displayW={dims.w} displayH={dims.h}
            selected={false} onSelect={noop} onGuides={noop} editing={false} editPoint={null} setEditingId={noop}
            palette={post.palette} safeSidePct={safeSidePct} />
        ))}
      </div>
    </div>
  );
}
