'use client';

import { useEffect, useState } from 'react';
import { familyName } from './fonts';
import { withMarkColor } from './tashkeelFont';

// Tashkeel colour in the browser: for a font family + colour, build the coloured-mark copy of every @font-face file
// of that family (see tashkeelFont.ts), register it as its own family, and hand back that family's name.
// The @font-face rules live in a <style> element, so the PNG export (html-to-image) embeds them like any other font.

const cache = new Map<string, Promise<string | null>>();

/** "#RGB", "#RRGGBB" or "#RRGGBBAA" → [r, g, b, a]; anything else → null. */
export function hexRgba(c: string): [number, number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(c.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((x) => x + x).join('') : m[1];
  return [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) : 255)) as [number, number, number, number];
}

function faceRules(family: string): { rule: CSSFontFaceRule; base: string }[] {
  const out: { rule: CSSFontFaceRule; base: string }[] = [];
  const walk = (rules: CSSRuleList, base: string) => {
    for (const r of Array.from(rules)) {
      if (r instanceof CSSFontFaceRule && familyName(r.style.getPropertyValue('font-family')) === family) out.push({ rule: r, base });
      else if (r instanceof CSSImportRule && r.styleSheet) walk(r.styleSheet.cssRules, r.styleSheet.href || base);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch (error) { console.warn('tashkeel colour: cannot read stylesheet', sheet.href, error); continue; }
    walk(rules, sheet.href || location.href);
  }
  return out;
}

async function build(family: string, hex: string, rgba: [number, number, number, number]): Promise<string | null> {
  const faces = faceRules(family);
  if (!faces.length) { console.warn(`tashkeel colour: no @font-face for "${family}"`); return null; }
  const name = `${family} tashkeel ${hex.replace('#', '')}`;
  const css: string[] = [];
  for (const { rule, base } of faces) {
    const src = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(rule.style.getPropertyValue('src'))?.[1];
    if (!src) continue;
    try {
      const res = await fetch(new URL(src, base));
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const url = URL.createObjectURL(new Blob([withMarkColor(await res.arrayBuffer(), rgba)], { type: 'font/ttf' }));
      const s = rule.style;
      css.push(`@font-face{font-family:"${name}";src:url("${url}");font-weight:${s.getPropertyValue('font-weight') || 'normal'};font-style:${s.getPropertyValue('font-style') || 'normal'};${s.getPropertyValue('unicode-range') ? `unicode-range:${s.getPropertyValue('unicode-range')};` : ''}font-display:block;}`);
    } catch (error) {
      console.warn(`tashkeel colour: cannot colour the marks of "${family}" (${src})`, error);
    }
  }
  if (!css.length) return null;
  const style = document.createElement('style');
  style.dataset.tashkeelColor = name;
  style.textContent = css.join('\n');
  document.head.appendChild(style);
  return name;
}

/** The family that draws `fontFamily` with its tashkeel in `color` (null until it is ready, or when the font cannot be coloured). */
export function tashkeelFamily(fontFamily: string, color: string): Promise<string | null> {
  const family = familyName(fontFamily), rgba = hexRgba(color);
  if (!rgba) return Promise.resolve(null);
  const hex = '#' + rgba.map((v) => v.toString(16).padStart(2, '0')).join('');
  const key = `${family}|${hex}`;
  // no @font-face yet (the font stylesheet is still loading): try again next time instead of remembering "no"
  if (!cache.has(key)) cache.set(key, build(family, hex, rgba).then((name) => { if (!name) cache.delete(key); return name; }));
  return cache.get(key)!;
}

export function useTashkeelFamily(fontFamily: string, color: string | undefined): string | null {
  const [ready, setReady] = useState<{ key: string; name: string | null } | null>(null);
  const key = color ? `${fontFamily}|${color}` : '';
  useEffect(() => {
    if (!key) return;
    let live = true;
    tashkeelFamily(fontFamily, color!).then((name) => { if (live) setReady({ key, name }); });
    return () => { live = false; };
  }, [key, fontFamily, color]);
  return ready && ready.key === key ? ready.name : null;
}
