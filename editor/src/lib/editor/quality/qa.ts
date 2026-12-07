'use client';

import { useEditorStore } from '../store';
import { tokenOwner, resolveToken } from '../colorTokens';
import { create } from 'zustand';
import { Post, AnyElement, TextElement, PostFormat, FORMAT_DIMENSIONS } from '../types';
import { familyName } from '../text/fonts';
import { stripMarkers, stripTashkeel } from '../text/markers';
import { useTaste } from '../prefs/taste';
import { tr } from '../../i18n';
import { backgroundPixels, averageUnder, toHex } from '../canvas/bgPixels';
import { heroOf, scaleBreaks, ROLE_NAME } from '../text/typeScale';
import { readLines, wordsPerLine, orphanLines, ARABIC_WORDS_PER_LINE } from '../text/textLines';

// ── QA gate ───────────────────────────────────────────────────────────────
// Measures the REAL rendered DOM (not estimates). "error" issues block export.

export type Severity = 'error' | 'warning';
export interface Issue { elementId: string | null; severity: Severity; message: string }

interface QAState {
  issues: Issue[];
  checkedAt: number;
  checking: boolean; // a check of the current post is running: the issues shown may belong to the previous state
  set: (issues: Issue[]) => void;
  setChecking: (b: boolean) => void;
}
export const useQA = create<QAState>((set) => ({
  issues: [], checkedAt: 0, checking: false,
  set: (issues) => { (window as unknown as { __qa: Issue[]; __qaChecking: boolean }).__qa = issues; (window as unknown as { __qaChecking: boolean }).__qaChecking = false; set({ issues, checkedAt: Date.now(), checking: false }); },
  setChecking: (b) => { (window as unknown as { __qaChecking: boolean }).__qaChecking = b; set({ checking: b }); },
}));

/** Instagram UI safe zones in native px: text must stay inside. */
export const SAFE: Record<PostFormat, { top: number; bottom: number; side: number }> = {
  feed: { top: 40, bottom: 40, side: 60 },   // profile grid crops ~34px per side of 4:5 posts
  grid: { top: 40, bottom: 40, side: 60 },
  square: { top: 40, bottom: 40, side: 60 },
  story: { top: 250, bottom: 250, side: 60 },
  reel: { top: 250, bottom: 400, side: 60 },
  avatar: { top: 40, bottom: 40, side: 60 }, // Instagram shows it as a circle: see the circle check below
};

const TEXT_TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
const isText = (e: AnyElement): e is TextElement => TEXT_TYPES.has(e.type);
const hasVisibleText = (e: TextElement) => stripMarkers(e.text).trim().length > 0;

const TYPE_NAME: Record<string, string> = {
  verse: 'Bayt', headline: 'Headline', paragraph: 'Text', label: 'Label', logo: 'Logo', footer: 'Footer', counter: 'Counter',
};
export const elementName = (e: AnyElement) => {
  if (isText(e)) {
    const t = stripMarkers(e.text).replace(/\s+/g, ' ').trim();
    return `${tr(TYPE_NAME[e.type] ?? e.type)} “${t.slice(0, 18)}${t.length > 18 ? '…' : ''}”`;
  }
  return tr(e.type.charAt(0).toUpperCase() + e.type.slice(1));
};

// cache of glyph checks: key -> missing chars
const glyphCache = new Map<string, string[]>();

async function glyphIssues(post: Post): Promise<Issue[]> {
  const items = post.elements.filter((e) => isText(e) && !e.hidden && hasVisibleText(e as TextElement)).map((e) => {
    const t = e as TextElement;
    const shown = stripMarkers(t.text);
    return { id: t.id, family: familyName(t.fontFamily), text: t.hideTashkeel ? stripTashkeel(shown) : shown };
  });
  const todo = items.filter((i) => !glyphCache.has(`${i.family}\u0000${i.text}`));
  let unchecked = false;
  if (todo.length) {
    try {
      const res = await fetch('/api/fonts/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: todo }) });
      if (!res.ok) throw new Error(`font check answered ${res.status}`);
      const { results } = await res.json();
      for (const i of todo) glyphCache.set(`${i.family}\u0000${i.text}`, results[i.id] ?? []);
    } catch (e) { console.warn('Glyph check skipped this round (font server unreachable)', e); unchecked = true; }
  }
  const out: Issue[] = [];
  // never show a clean bill of health for a check that did not run (nothing is cached for these texts)
  if (unchecked && items.some((i) => !glyphCache.has(`${i.family}\u0000${i.text}`))) out.push({ elementId: null, severity: 'warning', message: tr('The font check could not run, so missing letters are not checked yet.') });
  for (const i of items) {
    const missing = glyphCache.get(`${i.family}\u0000${i.text}`);
    if (!missing || missing.length === 0) continue;
    const el = post.elements.find((e) => e.id === i.id)!;
    if (missing[0] === '__family_not_found__') {
      out.push({ elementId: i.id, severity: 'error', message: tr('{name}: font “{f}” is not in your font folder.', { name: elementName(el), f: i.family }) });
    } else {
      const shown = missing.slice(0, 8).map((c) => (/[ً-ْ]/.test(c) ? `ـ${c}` : c)).join(' ');
      out.push({ elementId: i.id, severity: 'error', message: tr('{name}: “{f}” cannot draw {chars}. Pick another font.', { name: elementName(el), f: i.family, chars: shown + (missing.length > 8 ? ' …' : '') }) });
    }
  }
  return out;
}

export function luminance(hex: string): number | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function contrast(a: string, b: string): number | null {
  const la = luminance(a), lb = luminance(b);
  if (la == null || lb == null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Run every check against the live canvas. */
export async function runQA(post: Post, canvasEl: HTMLElement): Promise<Issue[]> {
  const tokens = tokenOwner(post, useEditorStore.getState().posts).colorTokens;
  if (tokens) post = { ...post, elements: post.elements.map((e) => resolveToken(e, tokens)) };
  const issues: Issue[] = [];
  const { w: W, h: H } = FORMAT_DIMENSIONS[post.format];
  const safe = SAFE[post.format];
  const cRect = canvasEl.getBoundingClientRect();
  const scale = cRect.width / W || 1;
  const toNative = (r: DOMRect) => ({ l: (r.left - cRect.left) / scale, t: (r.top - cRect.top) / scale, r: (r.right - cRect.left) / scale, b: (r.bottom - cRect.top) / scale });

  const inkRects: { id: string; l: number; t: number; r: number; b: number }[] = [];
  // with a photo in the post, contrast is measured against the pixels really behind each text
  const hasPhoto = post.elements.some((e) => e.type === 'image' && !e.hidden && (e as { src?: string }).src);
  const photoPx = hasPhoto || post.paperGradient ? await backgroundPixels(canvasEl, W, H, 0.25).catch((e) => { console.warn('QA could not read the photo pixels', e); return null; }) : null;

  for (const el of post.elements) {
    if (el.hidden) continue;
    const node = canvasEl.querySelector(`[data-el-id="${el.id}"]`) as HTMLElement | null;
    if (!node) continue;
    const name = elementName(el);

    if (isText(el)) {
      if (!hasVisibleText(el)) continue;
      if (node.dataset.overflow === 'true') {
        issues.push({ elementId: el.id, severity: 'error', message: tr("{name}: text doesn't fit its box. Make the box bigger, the text smaller, or turn on Auto-fit.", { name }) });
      }
      // measure the actual text (ink), not the element box
      const inner = node.querySelector('[data-text-inner]') as HTMLElement | null;
      let rect = (inner ?? node).getBoundingClientRect();
      if (inner) { const range = document.createRange(); range.selectNodeContents(inner); const rr = range.getBoundingClientRect(); if (rr.width > 0 && rr.height > 0) rect = rr; }
      if (el.boxed) rect = node.getBoundingClientRect(); // a boxed tag's box is part of the design
      const r = toNative(rect);
      if (r.l < -1 || r.t < -1 || r.r > W + 1 || r.b > H + 1) {
        issues.push({ elementId: el.id, severity: 'error', message: tr('{name}: goes past the edge of the post.', { name }) });
      } else if (r.l < safe.side || r.r > W - safe.side || r.t < safe.top || r.b > H - safe.bottom) {
        const where = r.t < safe.top ? 'top' : r.b > H - safe.bottom ? 'bottom' : 'side';
        issues.push({ elementId: el.id, severity: 'error', message: tr('{name}: too close to the {where} edge — Instagram {what} this area.', { name, where: tr(where), what: tr(post.format === 'story' || post.format === 'reel' ? 'buttons cover' : 'crops') }) });
      }
      // profile picture: Instagram crops it to a circle, so every corner of the text must be inside it
      if (post.format === 'avatar') {
        const R = W / 2, out = [[r.l, r.t], [r.r, r.t], [r.l, r.b], [r.r, r.b]].some(([x, y]) => Math.hypot(x - R, y - H / 2) > R);
        if (out) issues.push({ elementId: el.id, severity: 'warning', message: tr('{name}: goes outside the circle — Instagram shows profile pictures round.', { name }) });
      }
      inkRects.push({ id: el.id, ...r });
      // contrast against what is actually behind the text: a boxed panel under it, else the paper
      if (!el.boxed && el.role !== 'ornament') {
        const cx = (r.l + r.r) / 2, cy = (r.t + r.b) / 2;
        const under = post.elements
          .filter((o) => o.id !== el.id && !o.hidden && o.zIndex <= el.zIndex && isText(o) && o.boxed && o.boxBg && /^#[0-9a-f]{6}$/i.test(o.boxBg))
          .filter((o) => Math.abs(cx / W * 100 - o.x) <= o.width / 2 && Math.abs(cy / H * 100 - o.y) <= o.height / 2)
          .sort((a, b) => b.zIndex - a.zIndex)[0] as TextElement | undefined;
        const bg = photoPx ? toHex(averageUnder(photoPx, { x: r.l, y: r.t, w: r.r - r.l, h: r.b - r.t })) : under?.boxBg ?? post.palette.paper;
        const c = contrast(el.color, bg);
        if (c != null && c < 1.5) issues.push({ elementId: el.id, severity: 'error', message: tr('{name}: can hardly be seen — its colour is almost the same as what is behind it ({c}:1).', { name, c: c.toFixed(1) }) });
        else if (c != null && c < 3) issues.push({ elementId: el.id, severity: 'warning', message: tr('{name}: low contrast with the background ({c}:1).', { name, c: c.toFixed(1) }) });
      }
    } else {
      const r = toNative(node.getBoundingClientRect());
      const decorative = el.type === 'image';
      if (!decorative && (r.l < -1 || r.t < -1 || r.r > W + 1 || r.b > H + 1)) {
        issues.push({ elementId: el.id, severity: 'warning', message: tr('{name}: partly outside the post.', { name }) });
      }
    }
  }

  // text-on-text collisions (actual ink areas, 4px tolerance)
  for (let i = 0; i < inkRects.length; i++) {
    for (let j = i + 1; j < inkRects.length; j++) {
      const a = inkRects[i], b = inkRects[j];
      const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l);
      const oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      // line boxes of tall scripts overlap slightly by design; only a real overlap counts
      if (ox > 4 && oy > 4 && oy > 0.3 * Math.min(a.b - a.t, b.b - b.t) && ox > 0.1 * Math.min(a.r - a.l, b.r - b.l)) {
        const ea = post.elements.find((e) => e.id === a.id)!, eb = post.elements.find((e) => e.id === b.id)!;
        if (ea.role === 'ornament' || eb.role === 'ornament') continue; // a decoration mark (◆, ق monogram) may sit on or beside text
        issues.push({ elementId: a.id, severity: 'error', message: tr('{a} overlaps {b}.', { a: elementName(ea), b: elementName(eb) }) });
      }
    }
  }

  // ── design rules (from GLM's design grammar, checked on the rendered post) ──
  const ARABIC = /[\u0600-\u06FF]/;
  const shown = post.elements.filter((e) => !e.hidden && isText(e) && hasVisibleText(e as TextElement)) as TextElement[];
  const pxOf = (el: TextElement) => {
    const inner = canvasEl.querySelector(`[data-el-id="${el.id}"] [data-text-inner]`) as HTMLElement | null;
    return inner ? parseFloat(getComputedStyle(inner).fontSize) : el.fontSize;
  };
  // 1. tracking pulls joined Arabic letters apart
  for (const el of shown) if (ARABIC.test(stripMarkers(el.text)) && el.letterSpacing > 0) {
    issues.push({ elementId: el.id, severity: 'warning', message: tr('{name}: letter spacing pulls Arabic letters apart — set it to 0.', { name: elementName(el) }) });
  }
  // 2. too many Arabic fonts
  const arabicFams = [...new Set(shown.filter((e) => ARABIC.test(stripMarkers(e.text))).map((e) => familyName(e.fontFamily)))];
  if (arabicFams.length > 3) issues.push({ elementId: null, severity: 'warning', message: tr('This post uses {n} Arabic fonts ({f}) — 2 or 3 look calmer.', { n: arabicFams.length, f: arabicFams.join(', ') }) });
  // 3. the main text must lead: no footer / label / logo / counter / poet line bigger than it
  const main = shown.find((e) => e.role === 'quote') ?? shown.find((e) => e.type === 'verse');
  if (main) {
    const mainPx = pxOf(main);
    for (const el of shown) {
      if (el === main || !(['footer', 'label', 'logo', 'counter'].includes(el.type) || el.role === 'poet')) continue;
      if (pxOf(el) > mainPx) issues.push({ elementId: el.id, severity: 'warning', message: tr('{name} is bigger than the main text — the main text should lead.', { name: elementName(el) }) });
    }
  }
  // 4. crowded: the text (its ink, union on an 8px grid) covers more than 55% of the post
  {
    const G = 8, cols = Math.ceil(W / G), rows = Math.ceil(H / G), grid = new Uint8Array(cols * rows);
    for (const r of inkRects) for (let y = Math.max(0, Math.floor(r.t / G)); y < Math.min(rows, Math.ceil(r.b / G)); y++)
      for (let x = Math.max(0, Math.floor(r.l / G)); x < Math.min(cols, Math.ceil(r.r / G)); x++) grid[y * cols + x] = 1;
    const cover = grid.reduce((n, v) => n + v, 0) / grid.length;
    if (cover > 0.55) issues.push({ elementId: null, severity: 'warning', message: tr('The post is crowded: text covers {p}% of it — leave more empty space.', { p: Math.round(cover * 100) }) });
  }

  // 5. type scale: no text bigger than its role allows, measured from the main text as drawn (typeScale.ts)
  const hero = heroOf(shown);
  if (hero) {
    for (const b of scaleBreaks(shown.map((el) => ({ el, px: pxOf(el) })), hero.id, pxOf(hero))) {
      const target = Math.round(b.target * 1080 / W); // drawn px → the stored size (px at a 1080-wide canvas)
      issues.push({ elementId: b.el.id, severity: 'warning', message: tr('{name} breaks the type scale: as a {role} it should be {px}px or smaller next to the main text.', { name: elementName(b.el), role: tr(ROLE_NAME[b.role]).toLowerCase(), px: target }) });
    }
  }

  // 6. line length (Arabic): words per full line inside a comfortable range; 7. no word alone on a last line
  for (const el of shown) {
    if (el.type === 'verse' || !['paragraph', 'headline'].includes(el.type) || el.boxed || el.arc || el.role === 'ornament' || !ARABIC.test(stripMarkers(el.text))) continue;
    const inner = canvasEl.querySelector(`[data-el-id="${el.id}"] [data-text-inner]`) as HTMLElement | null;
    if (!inner) continue;
    const lines = readLines(inner);
    const range = ARABIC_WORDS_PER_LINE[el.type === 'headline' ? 'display' : 'body']; // a quote in running prose reads like body text
    const avg = lines.length >= 3 ? wordsPerLine(lines) : null; // two lines are too few to call a measure (a short caption)
    const wpl = avg == null ? null : Math.round(avg); // judged on the number the message shows
    if (wpl != null && wpl > range.max) issues.push({ elementId: el.id, severity: 'warning', message: tr('{name}: lines are long (about {n} words each) — {min}–{max} words read best. Make the box narrower or the text bigger.', { name: elementName(el), n: wpl, min: range.min, max: range.max }) });
    else if (wpl != null && wpl < range.min) issues.push({ elementId: el.id, severity: 'warning', message: tr('{name}: lines are short (about {n} words each) — {min}–{max} words read best. Make the box wider or the text smaller.', { name: elementName(el), n: wpl, min: range.min, max: range.max }) });
    if (orphanLines(lines).length) issues.push({ elementId: el.id, severity: 'warning', message: tr('{name}: one word sits alone on the last line — set Line breaks to Balanced or No lone word.', { name: elementName(el) }) });
  }

  // fonts Omar hid (taste memory): allowed, but flagged so nobody uses them by accident
  const banned = useTaste.getState().bannedFonts;
  for (const el of post.elements) {
    const f = (el as { fontFamily?: string }).fontFamily;
    if (!el.hidden && f && banned.includes(familyName(f))) issues.push({ elementId: el.id, severity: 'warning', message: tr("{name}: “{f}” is a font you hid (you don't like it).", { name: elementName(el), f: familyName(f) }) });
  }
  issues.push(...(await glyphIssues(post)));
  return issues;
}
