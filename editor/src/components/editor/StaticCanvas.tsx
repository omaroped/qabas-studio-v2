'use client';

import React from 'react';
import { Post, FORMAT_DIMENSIONS, AnyElement } from '@/lib/editor/types';
import { textureById } from '@/lib/styles/textures';
import { ElementContent } from './ElementContent';

interface Props {
  post: Post;
  width: number;          // display width in px
  showTexture?: boolean;
  className?: string;
}

// Renders a post at a given display width, scaled from native resolution.
// Used by Styles gallery, Render preview, and Posts thumbnails.
export const StaticCanvas: React.FC<Props> = ({ post, width, showTexture = true, className }) => {
  const dims = FORMAT_DIMENSIONS[post.format];
  const scale = width / dims.w;
  const height = dims.h * scale;
  const nativeW = dims.w, nativeH = dims.h;

  const tex = textureById(post.textureId);
  const tc = post.textureConfig;
  const svgStr = tex.build(nativeW, nativeH, tc.tint, tc.intensity, tc.scale, tc.blend);
  const svgDataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svgStr)}`;

  const sorted = [...post.elements].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div
      dir="ltr"
      className={className}
      style={{
        width, height, position: 'relative', overflow: 'hidden',
        background: post.palette.paper,
        boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
      }}
    >
      <div style={{ width: nativeW, height: nativeH, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', top: 0, left: 0 }}>
        {showTexture && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `url("${svgDataUrl}")`,
              backgroundSize: '100% 100%',
              mixBlendMode: tc.blend as React.CSSProperties['mixBlendMode'],
              opacity: Math.min(1, tc.intensity * 2.2),
            }}
          />
        )}
        {sorted.map((el) => (
          <StaticElement key={el.id} element={el} palette={post.palette} canvasW={nativeW} canvasH={nativeH} />
        ))}
      </div>
    </div>
  );
};

const StaticElement: React.FC<{ element: AnyElement; palette: Post['palette']; canvasW: number; canvasH: number }> = ({ element, palette, canvasW, canvasH }) => {
  if (element.hidden) return null;
  const style: React.CSSProperties = {
    position: 'absolute',
    left: `${element.x - element.width / 2}%`,
    top: `${element.y - element.height / 2}%`,
    width: `${element.width}%`,
    height: `${element.height}%`,
    transform: `rotate(${element.rotation}deg)`,
    opacity: element.opacity,
    zIndex: element.zIndex,
  };
  return (
    <div style={style}>
      <ElementContent element={element} palette={palette} canvasW={canvasW} canvasH={canvasH} />
    </div>
  );
};
