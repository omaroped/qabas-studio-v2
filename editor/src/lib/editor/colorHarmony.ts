// Matching colours for the picker: complementary, analogous and a lighter/darker ramp, all computed locally in HSL.

export interface Harmony { id: 'complement' | 'analogous-a' | 'analogous-b' | 'darker-2' | 'darker-1' | 'lighter-1' | 'lighter-2'; group: 'complement' | 'analogous' | 'ramp'; hex: string }

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const hex2 = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');

export function hexToHsl(hex: string): { h: number; s: number; l: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (d > 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s, l };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = clamp(s, 0, 1), ll = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  const [r, g, b] = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
  return `#${hex2((r + m) * 255)}${hex2((g + m) * 255)}${hex2((b + m) * 255)}`;
}

/** Suggestions for a solid #rrggbb colour; [] when it cannot be read. */
export function harmonies(hex: string): Harmony[] {
  const c = hexToHsl(hex);
  if (!c) return [];
  const at = (dh: number, dl = 0) => hslToHex(c.h + dh, c.s, c.l + dl);
  return [
    { id: 'complement', group: 'complement', hex: at(180) },
    { id: 'analogous-a', group: 'analogous', hex: at(-30) },
    { id: 'analogous-b', group: 'analogous', hex: at(30) },
    { id: 'darker-2', group: 'ramp', hex: at(0, -0.24) },
    { id: 'darker-1', group: 'ramp', hex: at(0, -0.12) },
    { id: 'lighter-1', group: 'ramp', hex: at(0, 0.12) },
    { id: 'lighter-2', group: 'ramp', hex: at(0, 0.24) },
  ];
}
