'use client';

import { pathData } from '@/lib/editor/canvas/freehand';
import { scalePath } from '@/lib/editor/agent/draw';
import { photoClip } from '@/lib/editor/canvas/paint';
import { PhotoImg } from '@/lib/editor/canvas/imageFilters';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { cssFamily } from '@/lib/editor/text/fonts';
import { assetUrl } from '@/lib/hosted/assets';
import {
  AnyElement, TextElement, ImageElement, RuleElement, DotsElement, SealElement, Palette,
} from '@/lib/editor/types';
import { parseMarkers, Segment, stripTashkeel, stripMarkers } from '@/lib/editor/text/markers';
import { useTashkeelFamily } from '@/lib/editor/text/tashkeelColor';
import { planKashida, withKashida, lineShape, shrinkPlan } from '@/lib/editor/text/kashida';
import { effectiveWrap, readLines, orphanLines } from '@/lib/editor/text/textLines';
import { RichEditable } from './RichEditable';

interface Props {
  element: AnyElement;
  palette: Palette;
  // native canvas dimensions in px (e.g. 1080 x 1350)
  canvasW: number;
  canvasH: number;
  editing?: boolean; // when true, allow contenteditable for text
  onTextChange?: (id: string, text: string) => void;  // leaving edit mode
  onTextApply?: (id: string, text: string) => void;   // toolbar change while editing
  editPoint?: { x: number; y: number } | null;        // where the double-click happened
}

// Scale factor: fontSize is stored as px at 1080 canvas width.
function fontScale(canvasW: number) { return canvasW / 1080; }

/** A marker colour: a palette key (ink, accent, muted, paper, panel) or a #hex. */
export function markerColor(c: string | undefined, palette: Palette): string {
  if (!c) return palette.ink;
  if (c.startsWith('#')) return c;
  // own keys only: 'constructor' or 'toString' must not read the object's prototype
  return (Object.prototype.hasOwnProperty.call(palette, c) ? palette[c as keyof Palette] : undefined) ?? palette.ink;
}

// ── The highlighter bar must stay readable: text on the bar needs ≥ 3:1 contrast. A bar too close to the text colour
// (e.g. dark green behind black text after a profile look) keeps its hue but is lightened (dark text) or darkened
// (light text) until it reads. Colours like "#RRGGBBAA" are first blended over the background.
type RGB = [number, number, number];
const hexRgb = (h: string): { rgb: RGB; a: number } | null => {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(h.trim()); if (!m) return null;
  const n = parseInt(m[1], 16); return { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255], a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
};
const lumOf = ([r, g, b]: RGB) => { const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a: RGB, b: RGB) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mixRgb = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const toHex = (c: RGB) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function readableHighlight(bar: string, text: string, background: string): string {
  const b = hexRgb(bar), t = hexRgb(text), bg = hexRgb(background);
  if (!b || !t) return bar;
  let c = bg ? mixRgb(bg.rgb, b.rgb, b.a) : b.rgb; // what the eye sees
  if (ratio(c, t.rgb) >= 3) return bar;
  const toward: RGB = lumOf(t.rgb) < 0.4 ? [255, 255, 255] : [0, 0, 0];
  for (let k = 0.1; k <= 0.95 && ratio(c, t.rgb) < 3; k += 0.05) c = mixRgb(b.rgb, toward, k);
  return toHex(c);
}

/** Kashida to draw: ـ to add per character offset; `n` counts the drawn characters so far (see kashida.ts). */
interface KashidaRun { plan: Map<number, number>; n: number }

// data-mark / data-color let the on-canvas editor read the styling back into markers
function renderSegments(segments: Segment[], palette: Palette, fontFamily: string, fontWeight: number, kash?: KashidaRun | null) {
  return segments.map((src, i) => {
    let seg = src;
    if (kash) { seg = { ...src, text: withKashida(src.text, kash.n, kash.plan) }; kash.n += src.text.length; }
    if (seg.kind === 'plain') return <React.Fragment key={i}>{seg.text}</React.Fragment>;
    if (seg.kind === 'highlight')
      return <span key={i} data-mark="highlight" className="marker-highlight" style={{ ['--marker-color' as string]: palette.highlight || `${palette.accent}55` }}>{seg.text}</span>;
    if (seg.kind === 'accent')
      return <span key={i} data-mark="accent" className="marker-accent" style={{ ['--accent-color' as string]: palette.accent }}>{seg.text}</span>;
    if (seg.kind === 'bold')
      return <span key={i} data-mark="bold" className="marker-bold" style={{ fontWeight: Math.max(700, fontWeight) }}>{seg.text}</span>;
    if (seg.kind === 'tag')
      return <span key={i} data-mark="tag" className="marker-tag" style={{ ['--tag-bg' as string]: palette.ink, ['--tag-color' as string]: palette.paper }}>{seg.text}</span>;
    if (seg.kind === 'color')
      return <span key={i} data-mark="color" data-color={seg.color} className="marker-color" style={{ color: markerColor(seg.color, palette) }}>{seg.text}</span>;
    return <React.Fragment key={i}>{seg.text}</React.Fragment>;
  });
}

// Render multi-line text (split on \n) preserving markers per line
function renderText(text: string, palette: Palette, fontFamily: string, fontWeight: number, kash?: KashidaRun | null) {
  const lines = text.split('\n');
  return lines.map((line, i) => (
    <React.Fragment key={i}>
      {renderSegments(parseMarkers(line), palette, fontFamily, fontWeight, kash)}
      {i < lines.length - 1 && <br />}
    </React.Fragment>
  ));
}

export const ElementContent: React.FC<Props> = ({ element, palette, canvasW, canvasH, editing, onTextChange, onTextApply, editPoint }) => {
  const fs = fontScale(canvasW);
  const el = element;

  switch (el.type) {
    case 'verse':
    case 'headline':
    case 'paragraph':
    case 'label':
    case 'logo':
    case 'footer':
    case 'counter':
      return <TextContent el={el} palette={palette} canvasW={canvasW} canvasH={canvasH} editing={editing} onTextChange={onTextChange} onTextApply={onTextApply} editPoint={editPoint} fs={fs} />;

    case 'image':
      return <ImageContent el={el} canvasW={canvasW} canvasH={canvasH} />;

    case 'path': {
      const w = Math.max(1, canvasW * el.width / 100), h = Math.max(1, canvasH * el.height / 100);
      if (el.parts?.length) return <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: 'block', overflow: 'visible' }}>
        {el.parts.map((p, i) => { const t = (p.thickness ?? el.thickness) * fs; return (
          <path key={i} d={scalePath(p.d, w / 100, h / 100)} fill={p.fill ?? 'none'} stroke={t > 0.02 * fs ? p.stroke ?? el.color : 'none'} strokeWidth={t}
            strokeLinecap="round" strokeLinejoin="round" />); })}
      </svg>;
      return <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: 'block', overflow: 'visible' }}>
        <path d={pathData(el.points.map(([x, y]) => [x * w / 100, y * h / 100]))} fill="none" stroke={el.color} strokeWidth={el.thickness * fs}
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>;
    }

    case 'rule':
      return <RuleContent el={el} fs={fs} />;

    case 'dots':
      return <DotsContent el={el} fs={fs} />;

    case 'seal':
      return <SealContent el={el} fs={fs} />;

    default:
      return null;
  }
};

const TextContent: React.FC<{
  el: TextElement; palette: Palette; canvasW: number; canvasH: number; editing?: boolean; fs: number;
  onTextChange?: (id: string, text: string) => void; onTextApply?: (id: string, text: string) => void; editPoint?: { x: number; y: number } | null;
}> = ({ el, palette: sourcePalette, canvasW, canvasH, editing, onTextChange, onTextApply, editPoint, fs }) => {
  let palette = sourcePalette;
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [fitted, setFitted] = useState<number | null>(null);
  const [fontsTick, setFontsTick] = useState(0);
  const isLabel = el.type === 'label' || el.type === 'footer' || el.type === 'counter';
  const outlineId = `ol${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // tashkeel colour / distance = the same font with a colour table for its mark glyphs and moved mark anchors (see
  // tashkeelFont.ts); until it is built the plain font shows
  const tashkeelFamily = useTashkeelFamily(el.fontFamily, el.tashkeelColor && !el.hideTashkeel ? markerColor(el.tashkeelColor, sourcePalette) : undefined,
    el.hideTashkeel ? 0 : el.tashkeelDistance ?? 0);

  // Re-measure when web fonts finish loading (metrics change once the real font arrives).
  useEffect(() => {
    let alive = true;
    const on = () => { if (alive) setFontsTick((t) => t + 1); };
    document.fonts?.addEventListener?.('loadingdone', on);
    document.fonts?.ready.then(on);
    return () => { alive = false; document.fonts?.removeEventListener?.('loadingdone', on); };
  }, []);

  // REAL auto-fit: shrink the font until the text truly fits its box (measured in the DOM).
  // Then flag overflow on the wrapper so QA can block export.
  useLayoutEffect(() => {
    const box = boxRef.current, inner = innerRef.current;
    if (!box || !inner || editing) return; // while typing, keep the size you see (no jumps)
    const fits = () => inner.scrollHeight <= box.clientHeight + 1 && inner.scrollWidth <= box.clientWidth + 1;
    const maxPx = el.fontSize * fs;
    if (el.fontSizeAuto && !editing) {
      const minPx = Math.max(8, 10 * fs);
      let lo = minPx, hi = maxPx, best = minPx;
      inner.style.fontSize = `${hi}px`;
      if (fits()) best = hi;
      else {
        // every step forces a layout: stop at a quarter pixel (14 steps went to ~0.01 px, far below what shows)
        for (let i = 0; i < 14 && hi - lo > 0.25; i++) {
          const mid = (lo + hi) / 2;
          inner.style.fontSize = `${mid}px`;
          if (fits()) { best = mid; lo = mid; } else hi = mid;
        }
      }
      inner.style.fontSize = `${best}px`;
      if (fitted !== best) setFitted(best);
    } else {
      inner.style.fontSize = `${maxPx}px`;
      if (fitted !== null) setFitted(null);
    }
    const wrapper = box.closest('[data-el-id]') as HTMLElement | null;
    if (wrapper) wrapper.dataset.overflow = fits() ? 'false' : 'true';
  }, [el.text, el.fontFamily, el.fontSize, el.fontSizeAuto, el.fontWeight, el.fontStyle, el.lineHeight, el.letterSpacing, el.width, el.height, el.baytLayout, el.boxed, el.hideTashkeel, el.textAlign, el.strokeWidth, el.arc, tashkeelFamily, fs, canvasW, canvasH, editing, fontsTick]);

  const fontSizePx = el.fontSizeAuto && fitted != null ? fitted : el.fontSize * fs;
  const chosenWrap = effectiveWrap(el);
  // No lone word: Chrome's text-wrap pretty does not always move a word up (a two-line paragraph can end 18 + 1), so
  // when a lone word is left on the last line this layout is drawn balanced instead
  const layoutKey = [el.text, el.hideTashkeel, el.fontFamily, fontSizePx, el.fontWeight, el.fontStyle, el.lineHeight, el.letterSpacing, el.width, el.height, el.boxed, tashkeelFamily, canvasW, canvasH, fontsTick].join('|');
  const [loneWordAt, setLoneWordAt] = useState<string | null>(null);
  const wrap = chosenWrap === 'pretty' && loneWordAt === layoutKey ? 'balance' : chosenWrap;

  // Kashida: lay the text out plain, measure each line's free room, then draw it with ـ added (kashida.ts).
  // The plan belongs to one layout (`kashKey`): any change draws the plain text again first and measures anew.
  const kashidaOn = !!el.kashida && el.textAlign === 'justify' && el.type !== 'verse' && !el.arc && !editing;
  const kashKey = kashidaOn ? `${layoutKey}|${wrap}` : '';
  const [kash, setKash] = useState<{ key: string; plan: Map<number, number>; shape: string; checked: boolean; tries: number } | null>(null);
  const kashPlan = kash && kash.key === kashKey ? kash.plan : null;
  useLayoutEffect(() => {
    const inner = innerRef.current;
    if (!inner || editing || chosenWrap !== 'pretty' || loneWordAt === layoutKey || kashPlan?.size) return;
    if (orphanLines(readLines(inner)).length) setLoneWordAt(layoutKey);
  });
  useLayoutEffect(() => {
    const inner = innerRef.current;
    if (!kashidaOn || !inner) return; // an old plan is ignored: its key no longer matches
    if (kash?.key !== kashKey) { setKash({ key: kashKey, plan: planKashida(inner), shape: lineShape(inner), checked: false, tries: 0 }); return; }
    if (kash.checked) return;
    // drawn with ـ: if a word moved to another line the stretch was too much (a ـ can break a ligature and widen the
    // word), so try less, twice; then this layout keeps plain spacing
    if (lineShape(inner) === kash.shape) setKash({ ...kash, checked: true });
    else if (kash.tries < 2) setKash({ ...kash, plan: shrinkPlan(kash.plan, kash.tries ? 0.5 : 0.6), tries: kash.tries + 1 });
    else setKash({ ...kash, plan: new Map(), checked: true });
  });
  const boxStyle: React.CSSProperties = {
    width: '100%', height: '100%',
    display: 'flex', flexDirection: 'column', justifyContent: 'center',
    alignItems: 'stretch',
    overflow: 'visible',
  };
  // with / without tashkeel is a display choice: the saved text keeps its diacritics (edit mode shows them)
  const shownEl = el.hideTashkeel ? { ...el, text: stripTashkeel(el.text) } : el;
  // highlight bar: colour + height + position can be set per element
  const hlH = el.highlightHeight ?? 37, hlLift = el.highlightLift ?? 8;
  if (el.highlightColor) palette = { ...palette, highlight: markerColor(el.highlightColor, palette) };
  { // keep the bar readable under this element's text (on its own box when boxed)
    const textCol = el.boxed ? el.boxColor || el.color || palette.paper : el.color;
    palette = { ...palette, highlight: readableHighlight(palette.highlight || `${palette.accent}55`, textCol, el.boxed ? el.boxBg || palette.ink : palette.paper) };
  }
  const innerStyle: React.CSSProperties = {
    ['--hl-start' as string]: `${Math.max(0, 100 - hlLift - hlH)}%`,
    ['--hl-end' as string]: `${100 - hlLift}%`,
    fontFamily: tashkeelFamily ? `"${tashkeelFamily}", ${cssFamily(el.fontFamily)}` : cssFamily(el.fontFamily),
    fontSize: `${fontSizePx}px`,
    lineHeight: el.lineHeight,
    letterSpacing: `${el.letterSpacing * fs}px`,
    fontWeight: el.fontWeight,
    fontStyle: el.fontStyle || 'normal',
    textAlign: el.textAlign,
    textAlignLast: el.textAlign === 'justify' ? 'right' : undefined,
    // with kashida the lines were chosen on the plain text and the ـ fill each one to the edge, so plain wrapping keeps
    // those same breaks (balance would re-balance the stretched words and move them)
    ['textWrap' as string]: kashPlan?.size ? 'wrap' : wrap, // balance = even lines, pretty = no word alone on the last line (the PNG keeps it: it is drawn from this DOM)
    color: el.color,
    textShadow: textShadow(el, sourcePalette, fs),
    // outline: drawn under the fill (paint-order), so strokeWidth is what shows outside the letters
    ...(el.strokeWidth ? { WebkitTextStroke: `${2 * el.strokeWidth * fs}px ${markerColor(el.strokeColor, sourcePalette)}`, paintOrder: 'stroke fill' } : {}),
    direction: 'rtl',
    unicodeBidi: 'plaintext',
    width: '100%',
    overflowWrap: 'break-word',
  };
  if (isLabel) { innerStyle.textTransform = 'uppercase'; }
  if (el.boxed) {
    const bg = el.boxBg || palette.ink;
    boxStyle.background = bg;
    boxStyle.borderRadius = el.boxRadius != null ? `${el.boxRadius * fs}px` : '3px';
    if (el.boxBorder) boxStyle.border = el.boxBorder;
    boxStyle.padding = `${0.35 * fontSizePx}px ${0.7 * fontSizePx}px`;
    innerStyle.color = el.boxColor || el.color || palette.paper;
  }

  if (el.arc && isArcType(el) && !editing) return <ArcText el={shownEl} style={innerStyle} fontSizePx={el.fontSize * fs} canvasW={canvasW} canvasH={canvasH} boxStyle={boxStyle} />;

  if (editing) {
    // styled text stays styled while editing; a bayt is shown stacked (one hemistich per line) while typing
    return (
      <div ref={boxRef} style={boxStyle}>
        <RichEditable
          el={el} palette={palette} style={innerStyle} editPoint={editPoint}
          renderText={(t) => renderText(el.type === 'verse' ? t.split('\n').filter((l) => l.trim()).join('\n') : t, palette, el.fontFamily, el.fontWeight)}
          onApply={(t) => onTextApply?.(el.id, t)}
          onCommit={(t) => onTextChange?.(el.id, t)}
        />
      </div>
    );
  }

  // Outline: drawn by an SVG filter on the whole shaped line, not by -webkit-text-stroke. The stroke outlines every glyph
  // contour, so where Arabic letters join or overlap its lines show inside the word; the filter grows the ink as one shape
  // (feMorphology) and so only follows the outer edge. Hollow text (a clear fill) keeps just the ring around the edge.
  const outline = el.strokeWidth ? { r: el.strokeWidth * fs, color: markerColor(el.strokeColor, sourcePalette), hollow: isClear(el.color) } : null;
  const shownStyle: React.CSSProperties = outline ? {
    ...innerStyle, WebkitTextStroke: undefined, paintOrder: undefined, textShadow: undefined,
    ...(outline.hollow ? { color: outline.color } : {}),
    filter: [`url(#${outlineId})`, dropShadow(innerStyle.textShadow)].filter(Boolean).join(' '),
  } as React.CSSProperties : innerStyle;

  return (
    <div ref={boxRef} style={boxStyle} className={isLabel ? 'label-caps' : ''}>
      {outline && (
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
          <defs>
            <filter id={outlineId} colorInterpolationFilters="sRGB" x="-20%" y="-30%" width="140%" height="160%">
              <feMorphology in="SourceAlpha" operator="dilate" radius={outline.r} result="grown" />
              <feFlood floodColor={outline.color} />
              <feComposite in2="grown" operator="in" result="edge" />
              {outline.hollow ? (<>
                <feMorphology in="SourceAlpha" operator="erode" radius={outline.r} result="shrunk" />
                <feComposite in="edge" in2="shrunk" operator="out" />
              </>) : (
                <feMerge><feMergeNode in="edge" /><feMergeNode in="SourceGraphic" /></feMerge>
              )}
            </filter>
          </defs>
        </svg>
      )}
      <div ref={innerRef} data-text-inner style={shownStyle}>
        {el.type === 'verse' ? renderBayt(shownEl, palette) : renderText(shownEl.text, palette, el.fontFamily, el.fontWeight, kashPlan && { plan: kashPlan, n: 0 })}
      </div>
    </div>
  );
};

/** A fill you cannot see: 'transparent', #RGBA / #RRGGBBAA with zero alpha, or rgba()/hsla() with alpha 0. */
const isClear = (c?: string) => !!c && (/^transparent$/i.test(c.trim()) || /^#(?:[0-9a-f]{3}0|[0-9a-f]{6}00)$/i.test(c.trim()) || /^(?:rgba|hsla)\(.*,\s*0(?:\.0+)?\s*\)$/i.test(c.trim()));

/** The `shadow` switch is the preset; any of the four custom values turns it into a custom shadow. */
function textShadow(el: TextElement, palette: Palette, fs: number): string | undefined {
  if (el.shadowBlur == null && el.shadowX == null && el.shadowY == null && el.shadowColor == null) return el.shadow ? `0 ${2 * fs}px ${10 * fs}px rgba(0,0,0,0.63)` : undefined;
  return `${(el.shadowX ?? 0) * fs}px ${(el.shadowY ?? 2) * fs}px ${(el.shadowBlur ?? 10) * fs}px ${el.shadowColor ? markerColor(el.shadowColor, palette) : 'rgba(0,0,0,0.63)'}`;
}
// text-shadow has the same syntax as drop-shadow() for a single shadow
const dropShadow = (textShadowValue: unknown) => (textShadowValue ? `drop-shadow(${textShadowValue})` : undefined);

let measureCtx: CanvasRenderingContext2D | null = null;
/** Width of one shaped line in px (the browser shapes it, as on the canvas). */
function measureLine(text: string, font: string): number {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return 0;
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

export const isArcType = (el: AnyElement) => el.type === 'headline' || el.type === 'label';

// Arc text: one line on a circular arc, drawn by the browser with SVG <textPath>, so the whole word is shaped at once
// (joining and tashkeel kept); the glyphs are then placed along the curve. The chord of the arc is the element's width.
const ArcText: React.FC<{ el: TextElement; style: React.CSSProperties; fontSizePx: number; canvasW: number; canvasH: number; boxStyle: React.CSSProperties }> = ({ el, style, fontSizePx, canvasW, canvasH, boxStyle }) => {
  const W = (el.width / 100) * canvasW, H = (el.height / 100) * canvasH;
  const deg = Math.max(-180, Math.min(180, el.arc ?? 0)), t = (Math.abs(deg) * Math.PI) / 180;
  const R = W / 2 / Math.sin(t / 2), sag = R * (1 - Math.cos(t / 2)); // sag: how far the middle bulges
  const id = `arc-${el.id}`;
  const { textShadow: shadow, WebkitTextStroke: stroke, ...rest } = style as React.CSSProperties & { WebkitTextStroke?: string };
  const text = stripMarkers(el.text).replace(/\s*\n\s*/g, ' ');
  // the text covers only the middle of the arc: its ends drop by `drop` below the apex (canvas measureText shapes the Arabic too)
  const L = measureLine(text, `${rest.fontStyle ?? 'normal'} ${rest.fontWeight ?? 400} ${fontSizePx}px ${rest.fontFamily}`);
  const drop = R * (1 - Math.cos(Math.min(t / 2, L / 2 / R)));
  // centre the ink (ascent ≈ 0.8em above the baseline, descent ≈ 0.3em below, plus the drop) in the box; apex = baseline at the middle
  const up = deg > 0, apex = up ? H / 2 - drop / 2 + 0.25 * fontSizePx : H / 2 + drop / 2 + 0.25 * fontSizePx;
  const base = up ? apex + sag : apex - sag;
  const d = `M 0 ${base} A ${R} ${R} 0 0 ${up ? 1 : 0} ${W} ${base}`;
  const [sw, ...sc] = String(stroke ?? '').split(' ');
  // <textPath> silently drops the glyphs that run past the end of the arc: flag that as overflow so QA blocks the export
  // (the auto-fit effect does not run for arc text, so without this an old flag from the straight layout would stay)
  const wrap = useRef<HTMLDivElement>(null);
  const overflow = L > R * t + 1;
  useLayoutEffect(() => {
    const host = wrap.current?.closest('[data-el-id]') as HTMLElement | null;
    if (host) host.dataset.overflow = overflow ? 'true' : 'false';
  }, [overflow]);
  return (
    // the font is also set on this HTML wrapper: the PNG export collects fonts from HTML elements only, not from SVG <text>
    <div ref={wrap} style={{ ...boxStyle, overflow: 'visible', fontFamily: rest.fontFamily, fontWeight: rest.fontWeight, fontStyle: rest.fontStyle }} data-arc>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ overflow: 'visible', filter: dropShadow(shadow) }}>
        <defs><path id={id} d={d} fill="none" /></defs>
        <text style={{ ...rest, fontSize: `${fontSizePx}px`, width: undefined, overflowWrap: undefined, unicodeBidi: undefined, textAlign: undefined, textAlignLast: undefined }}
          fill={String(style.color)} {...(stroke ? { stroke: sc.join(' '), strokeWidth: parseFloat(sw), paintOrder: 'stroke fill', strokeLinejoin: 'round' as const } : {})}>
          <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">{text}</textPath>
        </text>
      </svg>
    </div>
  );
};

// A verse element holds one or more abyat: lines alternate sadr / ajuz.
//  stacked       -> every hemistich on its own line
//  side-by-side  -> diwan layout: sadr (right) and ajuz (left) on one row with a gap
function renderBayt(el: TextElement, palette: Palette) {
  const lines = el.text.split('\n').filter((l) => l.trim().length);
  if (el.baytLayout !== 'side-by-side') return renderText(lines.join('\n'), palette, el.fontFamily, el.fontWeight);
  const rows: string[][] = [];
  for (let i = 0; i < lines.length; i += 2) rows.push([lines[i], lines[i + 1] ?? '']);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: '1.2em', direction: 'rtl' }}>
      {rows.map(([sadr, ajuz], i) => (
        <React.Fragment key={i}>
          <div style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>{renderSegments(parseMarkers(sadr), palette, el.fontFamily, el.fontWeight)}</div>
          <div style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>{renderSegments(parseMarkers(ajuz), palette, el.fontFamily, el.fontWeight)}</div>
        </React.Fragment>
      ))}
    </div>
  );
}

const ImageContent: React.FC<{ el: ImageElement; canvasW: number; canvasH: number }> = ({ el, canvasW, canvasH }) => {
  const src = assetUrl(el.src);
  const w = (el.width / 100) * canvasW;
  const h = (el.height / 100) * canvasH;
  const radius = (el.borderRadius / 100) * Math.min(w, h);
  if (!src) {
    return (
      <div style={{
        width: '100%', height: '100%',
        clipPath: photoClip(el),
        border: '1.5px dashed rgba(120,120,120,0.5)',
        background: 'rgba(200,200,200,0.18)',
        borderRadius: `${radius}px`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'rgba(120,120,120,0.8)',
        fontSize: `${12 * (canvasW / 1080)}px`,
        fontFamily: 'system-ui, sans-serif',
        letterSpacing: 2,
      }}>
        IMAGE SLOT
      </div>
    );
  }
  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {el.halo && el.maskShape && (
        // with a mask the halo takes the same shape, a little larger: a coloured frame around the window
        // (a round disc behind a cut-out shape only peeks out at odd places)
        <div
          style={{
            position: 'absolute',
            inset: `-${Math.min(w, h) * 0.035}px`,
            clipPath: photoClip(el),
            background: el.haloColor || '#E0A39A',
            zIndex: 0,
            pointerEvents: 'none',
          }}
        />
      )}
      {el.halo && !el.maskShape && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: `${Math.min(Math.max(el.haloY ?? 38, 20), 55)}%`,
            width: `${Math.min(el.haloSize ?? 75, 90)}%`,
            maxWidth: `${Math.min(canvasW * 0.48, canvasH * 0.48)}px`,
            aspectRatio: '1',
            transform: 'translate(-50%, -50%)',
            borderRadius: '50%',
            background: el.haloColor || '#E0A39A',
            zIndex: 0,
            pointerEvents: 'none',
          }}
        />
      )}
      <div style={{
        width: '100%', height: '100%', position: 'relative',
        borderRadius: `${radius}px`,
        clipPath: photoClip(el),
        overflow: el.halo ? 'visible' : 'hidden',
        zIndex: 1,
        filter: el.shadow ? 'drop-shadow(0 16px 24px rgba(0,0,0,0.22))' : undefined,
      }}>
        <PhotoImg el={el} src={src} radius={radius} boxAspect={w / h} blurPx={el.blur ? el.blur * (canvasW / 1080) : 0} />
        {!!el.darken && (
          <div data-testid="image-darken" style={{ position: 'absolute', inset: 0, borderRadius: `${radius}px`, background: el.darkenColor || '#0C0E13', opacity: el.darken / 100 }} />
        )}
        {el.fadeMask && (
          <div style={{
            position: 'absolute', inset: 0,
            borderRadius: `${radius}px`,
            background: 'linear-gradient(to bottom, transparent 40%, var(--fade-color, rgba(0,0,0,0.6)) 100%)',
            ['--fade-color' as string]: 'rgba(255,255,255,0.92)',
          }} />
        )}
      </div>
    </div>
  );
};

const RuleContent: React.FC<{ el: RuleElement; fs: number }> = ({ el, fs }) => {
  return (
    <div style={{
      width: '100%', height: '100%',
      display: 'flex', alignItems: 'center', justifyContent: el.type === 'rule' ? 'stretch' : 'center',
    }}>
      <div style={{ width: '100%', height: `${el.thickness * fs}px`, background: el.color, borderRadius: '1px' }} />
    </div>
  );
};

const DotsContent: React.FC<{ el: DotsElement; fs: number }> = ({ el, fs }) => {
  const dots = Array.from({ length: el.count }, (_, i) => i);
  return (
    <div className="dots-row" style={{ width: '100%', height: '100%', color: el.color, fontSize: `${8 * fs}px` }}>
      {dots.map((i) => (
        <span key={i} className={`dot ${i === el.activeIndex ? 'active' : ''}`} style={i === el.activeIndex ? { background: el.activeColor } : undefined} />
      ))}
    </div>
  );
};

const SealContent: React.FC<{ el: SealElement; fs: number }> = ({ el, fs }) => {
  return (
    <div className="seal-round" style={{ ['--ring-color' as string]: el.ringColor, ['--seal-bg' as string]: el.background, color: el.color }}>
      <span style={{ fontFamily: cssFamily(el.fontFamily), fontSize: `${el.fontSize * fs}px`, fontWeight: 600 }}>{el.text}</span>
    </div>
  );
};
