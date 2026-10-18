// Small colour helpers for the inspector controls (hex / rgba parsing, WCAG contrast).

export interface Rgba { r: number; g: number; b: number; a: number }

export function parseColor(value: string): Rgba | null {
  const v = value.trim();
  let m = /^#?([0-9a-f]{3})$/i.exec(v);
  if (m) {
    const [r, g, b] = m[1].split('').map((c) => parseInt(c + c, 16));
    return { r, g, b, a: 1 };
  }
  m = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(v);
  if (m) {
    const n = parseInt(m[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
  }
  m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(v);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? Math.max(0, Math.min(1, +m[4])) : 1 };
  return null;
}

const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');

export const toHex = (c: Rgba) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;

/** Solid colours stay #hex (what the rest of the studio expects); see-through ones become rgba(). */
export function formatColor(c: Rgba): string {
  if (c.a >= 1) return toHex(c);
  return `rgba(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)},${Math.round(c.a * 100) / 100})`;
}

/** Normalise what the user typed: "abc" / "#aabbcc" → "#aabbcc"; anything else → null. */
export function normaliseHex(text: string): string | null {
  const t = text.trim();
  if (!/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t)) return null;
  const c = parseColor(t);
  return c ? toHex(c) : null;
}

function luminance(c: Rgba): number {
  const ch = [c.r, c.g, c.b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** WCAG contrast ratio of two solid colours, or null if either cannot be read. */
export function contrastRatio(a: string, b: string): number | null {
  const ca = parseColor(a), cb = parseColor(b);
  if (!ca || !cb) return null;
  const la = luminance(ca), lb = luminance(cb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
