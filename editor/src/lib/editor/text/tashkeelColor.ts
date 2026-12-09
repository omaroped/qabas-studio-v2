'use client';

import { useEffect, useState } from 'react';
import { familyName } from './fonts';
import { withTashkeelLook } from './tashkeelFont';

// Tashkeel colour and distance in the browser: for a font family + colour and/or distance, build the changed copy of
// every @font-face file of that family (see tashkeelFont.ts), register it as its own family, and hand back its name.
// The @font-face rules live in a <style> element, so the PNG export (html-to-image) embeds them like any other font.

const cache = new Map<string, Promise<string | null>>();
// Each built family holds full copies of its font files in memory. Dragging the colour picker or distance slider
// builds many: free the ones no element uses any more (keep the newest few so undo / dragging back stays instant).
const built = new Map<string, { urls: string[]; style: HTMLStyleElement }>();
const users = new Map<string, number>();
const idle: string[] = []; // built, unused names, oldest first
const KEEP_IDLE = 6;

function use(name: string) {
  users.set(name, (users.get(name) ?? 0) + 1);
  const i = idle.indexOf(name);
  if (i >= 0) idle.splice(i, 1);
}
function release(name: string) {
  const n = (users.get(name) ?? 1) - 1;
  if (n > 0) { users.set(name, n); return; }
  users.delete(name);
  idle.push(name);
  while (idle.length > KEEP_IDLE) {
    const old = idle.shift()!;
    const b = built.get(old);
    if (!b) continue;
    b.style.remove();
    b.urls.forEach((u) => URL.revokeObjectURL(u));
    built.delete(old);
    cache.delete(old);
  }
}
const files = new Map<string, Promise<ArrayBuffer>>(); // font file URL → its bytes (a distance slider rebuilds often)

/** "#RGB", "#RRGGBB" or "#RRGGBBAA" → [r, g, b, a]; anything else → null. */
function hexRgba(c: string): [number, number, number, number] | null {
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

async function build(family: string, name: string, rgba: [number, number, number, number] | undefined, distance: number): Promise<string | null> {
  const faces = faceRules(family);
  if (!faces.length) { console.warn(`tashkeel colour: no @font-face for "${family}"`); return null; }
  const css: string[] = [], urls: string[] = [];
  for (const { rule, base } of faces) {
    const src = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(rule.style.getPropertyValue('src'))?.[1];
    if (!src) continue;
    try {
      const href = new URL(src, base).href;
      if (!files.has(href)) files.set(href, fetch(href).then((res) => {
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        return res.arrayBuffer();
      }));
      const bytes = await files.get(href)!.catch((error) => { files.delete(href); throw error; });
      const url = URL.createObjectURL(new Blob([withTashkeelLook(bytes, { rgba, distance })], { type: 'font/ttf' }));
      urls.push(url);
      const s = rule.style;
      css.push(`@font-face{font-family:"${name}";src:url("${url}");font-weight:${s.getPropertyValue('font-weight') || 'normal'};font-style:${s.getPropertyValue('font-style') || 'normal'};${s.getPropertyValue('unicode-range') ? `unicode-range:${s.getPropertyValue('unicode-range')};` : ''}font-display:block;}`);
    } catch (error) {
      console.warn(`tashkeel colour/distance: cannot change the marks of "${family}" (${src})`, error);
    }
  }
  if (!css.length) return null;
  const style = document.createElement('style');
  style.dataset.tashkeelColor = name;
  style.textContent = css.join('\n');
  document.head.appendChild(style);
  built.set(name, { urls, style });
  return name;
}

/** The family that draws `fontFamily` with its tashkeel in `color` and/or `distance` % of the font size further from
 *  the letters (null until it is ready, or when the font cannot be changed). */
function tashkeelFamily(fontFamily: string, color: string | undefined, distance: number): Promise<string | null> {
  const family = familyName(fontFamily), rgba = color ? hexRgba(color) ?? undefined : undefined;
  if (!rgba && !distance) return Promise.resolve(null);
  const hex = rgba ? rgba.map((v) => v.toString(16).padStart(2, '0')).join('') : '';
  const name = `${family} tashkeel${hex ? ` ${hex}` : ''}${distance ? ` d${String(distance).replace('-', 'm').replace('.', '_')}` : ''}`;
  // no @font-face yet (the font stylesheet is still loading): try again next time instead of remembering "no"
  if (!cache.has(name)) cache.set(name, build(family, name, rgba, distance).then((n) => { if (!n) cache.delete(name); return n; }));
  return cache.get(name)!;
}

export function useTashkeelFamily(fontFamily: string, color: string | undefined, distance = 0): string | null {
  const [ready, setReady] = useState<{ key: string; name: string | null } | null>(null);
  const key = color || distance ? `${fontFamily}|${color ?? ''}|${distance}` : '';
  useEffect(() => {
    if (!key) return;
    let live = true;
    let held: string | null = null;
    tashkeelFamily(fontFamily, color, distance).then((name) => {
      if (!live) { if (name) { use(name); release(name); } return; } // built for a look already left: count it as idle
      if (name) { use(name); held = name; }
      setReady({ key, name });
    });
    return () => { live = false; if (held) release(held); };
  }, [key, fontFamily, color, distance]);
  if (!key || !ready) return null;
  // while a new look builds (dragging the distance slider), keep the last one of the same font instead of flashing the plain font
  return ready.key === key || ready.key.startsWith(`${fontFamily}|`) ? ready.name : null;
}
