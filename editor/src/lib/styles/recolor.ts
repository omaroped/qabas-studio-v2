import { AnyElement, Palette, TextElement } from '../editor/types';

// Recolouring a layout from one palette to another (profile presets, palette edits).
// Each element colour is expressed in terms of the OLD palette — an exact role (ink, paper…)
// or a mix of two roles (e.g. dots that are 30% muted over paper) — and rebuilt from the NEW one.

type RGB = [number, number, number];
const ROLES: (keyof Palette)[] = ['ink', 'paper', 'muted', 'accent', 'panel', 'highlight'];

function rgb(c: string | undefined): RGB | null {
  if (!c) return null;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const hex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const lumOf = (c: RGB) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
/** lightPanel: the style's panel is a light surface near its paper (a sand band), not a dark card. */
function roleColor(p: Palette, k: keyof Palette, lightPanel = false): RGB {
  const direct = rgb(p[k]);
  if (direct) return direct;
  const ink = rgb(p.ink)!, paper = rgb(p.paper)!, accent = rgb(p.accent) ?? ink;
  if (k === 'highlight') return mix(accent, paper, 0.6);
  // a look without a panel colour: a light band stays a light band (a shade of the paper), a dark card stays dark
  return lightPanel ? mix(paper, ink, 0.07) : ink;
}

export function mapColor(c: string, from: Palette, to: Palette): string {
  const col = rgb(c);
  if (!col) return c; // gradients, rgba(), transparent: leave as designed
  const fp = rgb(from.panel), fpaper = rgb(from.paper);
  const lightPanel = !!fp && !!fpaper && Math.abs(lumOf(fp) - lumOf(fpaper)) < 0.2;
  const roles = ROLES.filter((k) => rgb(from[k]));
  for (const k of roles) if (dist(col, rgb(from[k])!) < 2) return hex(roleColor(to, k, lightPanel));
  let best: { d: number; a: keyof Palette; b: keyof Palette; t: number } | null = null;
  for (let i = 0; i < roles.length; i++) for (let j = i + 1; j < roles.length; j++) {
    const A = rgb(from[roles[i]])!, B = rgb(from[roles[j]])!;
    const AB: RGB = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const len2 = AB[0] ** 2 + AB[1] ** 2 + AB[2] ** 2;
    const t = len2 ? Math.max(0, Math.min(1, ((col[0] - A[0]) * AB[0] + (col[1] - A[1]) * AB[1] + (col[2] - A[2]) * AB[2]) / len2)) : 0;
    const d = dist(col, mix(A, B, t));
    if (!best || d < best.d) best = { d, a: roles[i], b: roles[j], t };
  }
  if (!best) return c;
  return hex(mix(roleColor(to, best.a, lightPanel), roleColor(to, best.b, lightPanel), best.t));
}

const COLOR_FIELDS = ['color', 'boxBg', 'boxColor', 'ringColor', 'background', 'activeColor'] as const;

export function recolorElements(elements: AnyElement[], from: Palette, to: Palette): AnyElement[] {
  if (ROLES.every((k) => (from[k] ?? '') === (to[k] ?? ''))) return elements;
  return elements.map((el) => {
    const next = { ...el } as Record<string, unknown>;
    for (const f of COLOR_FIELDS) if (typeof next[f] === 'string') next[f] = mapColor(next[f] as string, from, to);
    return next as unknown as AnyElement;
  });
}

const ARABIC = /[؀-ۿ]/;

/** Which preset font an element should use (null = keep its own, e.g. Latin labels). */
export function presetFontFor(el: AnyElement, fonts: { body: string; display: string; brand: string }): string | null {
  const text = (el as TextElement).text ?? '';
  if (el.type === 'seal' || el.type === 'logo') return ARABIC.test(text) ? fonts.brand : null;
  if (!ARABIC.test(text)) return null;
  if (el.type === 'headline') return fonts.display;
  return fonts.body; // bayt, paragraphs, Arabic footers/labels
}
