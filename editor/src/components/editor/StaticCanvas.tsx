'use client';

import { paperFill } from '@/lib/editor/canvas/paint';
import { resolveToken, tokenOwner } from '@/lib/editor/colorTokens';

import React, { useEffect, useRef, useState } from 'react';
import { Post, FORMAT_DIMENSIONS, AnyElement } from '@/lib/editor/types';
import { useEditorStore } from '@/lib/editor/store';
import { textureDataUrl, textureBackgroundSize } from '@/lib/styles/textures';
import { ElementContent } from './ElementContent';
import { elementTransform } from '@/lib/editor/canvas/flip';

interface Props {
  post: Post;
  width: number;          // display width in px
  showTexture?: boolean;
  className?: string;
}

// Texture SVGs are expensive (a grain texture is thousands of dots): build each one once.
const textureCache = new Map<string, string>();
function textureUrl(post: Post, w: number, h: number): string {
  const tc = post.textureConfig;
  const key = `${post.textureId}|${w}|${h}|${tc.tint}|${tc.intensity}|${tc.scale}|${tc.blend}`;
  let url = textureCache.get(key);
  if (!url) {
    url = textureDataUrl(post.textureId, w, h, tc);
    if (textureCache.size > 200) textureCache.clear();
    textureCache.set(key, url);
  }
  return url;
}

/** Draws the preview only once it scrolls near the view (long post lists stay fast); a same-size box until then. */
export const LazyStaticCanvas: React.FC<Props> = (props) => {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  const dims = FORMAT_DIMENSIONS[props.post.format];
  if (seen) return <StaticCanvas {...props} />;
  return <div ref={ref} style={{ width: props.width, height: dims.h * (props.width / dims.w), background: paperFill(props.post) }} />;
};

// Renders a post at a given display width, scaled from native resolution.
// Used by Styles gallery, Render preview, and Posts thumbnails. Memoized: an unchanged post is not redrawn.
export const StaticCanvas: React.FC<Props> = React.memo(function StaticCanvas({ post, width, showTexture = true, className }) {
  const dims = FORMAT_DIMENSIONS[post.format];
  const tokens = useEditorStore((s) => tokenOwner(post, s.posts).colorTokens);
  const scale = width / dims.w;
  const height = dims.h * scale;
  const nativeW = dims.w, nativeH = dims.h;

  const tc = post.textureConfig;
  const svgDataUrl = showTexture ? textureUrl(post, nativeW, nativeH) : '';

  const sorted = [...post.elements].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div
      dir="ltr"
      className={className}
      style={{
        width, height, position: 'relative', overflow: 'hidden',
        background: paperFill(post),
        boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
      }}
    >
      <div style={{ width: nativeW, height: nativeH, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', top: 0, left: 0 }}>
        {showTexture && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `url("${svgDataUrl}")`,
              backgroundSize: textureBackgroundSize(post.textureId),
              mixBlendMode: tc.blend as React.CSSProperties['mixBlendMode'],
              opacity: Math.min(1, tc.intensity * 2.2),
            }}
          />
        )}
        {sorted.map((el) => (
          <StaticElement key={el.id} element={resolveToken(el, tokens)} palette={post.palette} canvasW={nativeW} canvasH={nativeH} />
        ))}
      </div>
    </div>
  );
});

const StaticElement: React.FC<{ element: AnyElement; palette: Post['palette']; canvasW: number; canvasH: number }> = ({ element, palette, canvasW, canvasH }) => {
  if (element.hidden) return null;
  const style: React.CSSProperties = {
    position: 'absolute',
    left: `${element.x - element.width / 2}%`,
    top: `${element.y - element.height / 2}%`,
    width: `${element.width}%`,
    height: `${element.height}%`,
    transform: elementTransform(element),
    opacity: element.opacity,
    zIndex: element.zIndex,
  };
  return (
    <div style={style}>
      <ElementContent element={element} palette={palette} canvasW={canvasW} canvasH={canvasH} />
    </div>
  );
};
