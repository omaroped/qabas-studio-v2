import { TexturePreset } from '../editor/types';

// Helper: convert hex to rgb
function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgba(hex: string, a: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// Deterministic PRNG so grain stays stable across renders
function mulberry32(seed: number) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TEXTURES: TexturePreset[] = [
  {
    id: 'laid-paper',
    name: 'Laid Paper',
    category: 'paper',
    defaultIntensity: 0.18,
    defaultScale: 1,
    defaultTint: '#3a3a3a',
    defaultBlend: 'multiply',
    build: (w, h, tint, intensity, _scale, _blend) => {
      const lines = 28;
      const gap = h / lines;
      let paths = '';
      for (let i = 0; i < lines; i++) {
        const y = i * gap + gap / 2;
        paths += `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${rgba(tint, intensity * 0.5)}" stroke-width="1"/>`;
      }
      // vertical chain lines
      const vlines = 4;
      for (let i = 1; i < vlines; i++) {
        const x = (w / vlines) * i;
        paths += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="${rgba(tint, intensity * 0.3)}" stroke-width="2"/>`;
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${paths}</svg>`;
    },
  },
  {
    id: 'cotton-paper',
    name: 'Cotton Paper',
    category: 'paper',
    defaultIntensity: 0.12,
    defaultScale: 1,
    defaultTint: '#5a5a5a',
    defaultBlend: 'multiply',
    build: (w, h, tint, intensity, _scale, _blend) => {
      const rng = mulberry32(7);
      let dots = '';
      const count = Math.floor((w * h) / 600);
      for (let i = 0; i < count; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = rng() * 0.8 + 0.2;
        dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${rgba(tint, intensity)}"/>`;
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${dots}</svg>`;
    },
  },
  {
    id: 'stone-paper',
    name: 'Stone Paper (visible grain)',
    category: 'paper',
    defaultIntensity: 0.22,
    defaultScale: 1,
    defaultTint: '#6a6a6a',
    defaultBlend: 'multiply',
    build: (w, h, tint, intensity, _scale, _blend) => {
      const rng = mulberry32(13);
      let fibers = '';
      const count = Math.floor((w * h) / 220);
      for (let i = 0; i < count; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const len = rng() * 6 + 2;
        const ang = rng() * Math.PI;
        const dx = Math.cos(ang) * len;
        const dy = Math.sin(ang) * len;
        fibers += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x + dx).toFixed(1)}" y2="${(y + dy).toFixed(1)}" stroke="${rgba(tint, intensity * (0.5 + rng() * 0.5))}" stroke-width="0.8"/>`;
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${fibers}</svg>`;
    },
  },
  {
    id: 'aged-parchment',
    name: 'Aged Parchment',
    category: 'paper',
    defaultIntensity: 0.5,
    defaultScale: 1,
    defaultTint: '#7a5a3a',
    defaultBlend: 'multiply',
    build: (w, h, tint, intensity, _scale, _blend) => {
      // vignette + stains
      const cx = w / 2, cy = h / 2;
      const maxR = Math.hypot(cx, cy);
      const vignette = `<radialGradient id="pg" cx="50%" cy="50%" r="50%">
        <stop offset="60%" stop-color="${rgba(tint, 0)}"/>
        <stop offset="100%" stop-color="${rgba(tint, intensity)}"/>
      </radialGradient>
      <rect width="${w}" height="${h}" fill="url(#pg)"/>`;
      const rng = mulberry32(29);
      let stains = '';
      for (let i = 0; i < 6; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = rng() * 80 + 40;
        stains += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${rgba(tint, intensity * 0.18)}" opacity="0.6"/>`;
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${vignette}${stains}</svg>`;
    },
  },
  {
    id: 'frosted-snow',
    name: 'Frosted / Snow (light)',
    category: 'paper',
    defaultIntensity: 0.4,
    defaultScale: 1,
    defaultTint: '#ffffff',
    defaultBlend: 'screen',
    build: (w, h, tint, intensity, _scale, _blend) => {
      const rng = mulberry32(41);
      let flakes = '';
      const count = Math.floor((w * h) / 1500);
      for (let i = 0; i < count; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = rng() * 2.5 + 0.5;
        flakes += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${rgba(tint, intensity * (0.3 + rng() * 0.7))}"/>`;
      }
      // soft frost gradient
      const frost = `<radialGradient id="fg" cx="50%" cy="0%" r="80%">
        <stop offset="0%" stop-color="${rgba(tint, intensity * 0.5)}"/>
        <stop offset="100%" stop-color="${rgba(tint, 0)}"/>
      </radialGradient>
      <rect width="${w}" height="${h}" fill="url(#fg)"/>`;
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${frost}${flakes}</svg>`;
    },
  },
  {
    id: 'fine-dark-grain',
    name: 'Fine Dark Grain',
    category: 'grain',
    defaultIntensity: 0.35,
    defaultScale: 1,
    defaultTint: '#000000',
    defaultBlend: 'multiply',
    build: (w, h, tint, intensity, _scale, _blend) => {
      const rng = mulberry32(67);
      let dots = '';
      const count = Math.floor((w * h) / 120);
      for (let i = 0; i < count; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = rng() * 0.9 + 0.15;
        dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${rgba(tint, intensity * rng())}"/>`;
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${dots}</svg>`;
    },
  },
  {
    id: 'geometric-tessellation',
    name: 'Geometric Tessellation (dark)',
    category: 'pattern',
    defaultIntensity: 0.08,
    defaultScale: 1,
    defaultTint: '#ffffff',
    defaultBlend: 'screen',
    build: (w, h, tint, intensity, scale, _blend) => {
      const tile = 60 * scale;
      const cols = Math.ceil(w / tile) + 1;
      const rows = Math.ceil(h / tile) + 1;
      let paths = '';
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * tile;
          const y = r * tile;
          // eight-pointed star outline
          const cx = x + tile / 2;
          const cy = y + tile / 2;
          const R = tile * 0.32;
          let pts = '';
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
            const rr = k % 2 === 0 ? R : R * 0.45;
            pts += `${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)} `;
          }
          paths += `<polygon points="${pts.trim()}" fill="none" stroke="${rgba(tint, intensity)}" stroke-width="0.8"/>`;
        }
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${paths}</svg>`;
    },
  },
  {
    id: 'calligraphic-watermark',
    name: 'Calligraphic Watermark',
    category: 'watermark',
    defaultIntensity: 0.05,
    defaultScale: 1,
    defaultTint: '#000000',
    defaultBlend: 'multiply',
    build: (w, h, tint, intensity, _scale, _blend) => {
      // huge faint letters cropped by edges
      const letter = 'قَبَس';
      const size = Math.min(w, h) * 0.9;
      const x = w * 0.5;
      const y = h * 0.55;
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
        <text x="${x}" y="${y}" font-family="Aref Ruqaa, serif" font-size="${size.toFixed(0)}" fill="${rgba(tint, intensity)}" text-anchor="middle" dominant-baseline="middle">${letter}</text>
      </svg>`;
    },
  },
];

// Dot grid from the old social-studio presets (Warm Paper & Ink, Editorial Mono).
TEXTURES.push({
  id: 'dot-grid',
  name: 'Dot Grid',
  category: 'pattern',
  defaultIntensity: 0.35,
  defaultScale: 1,
  defaultTint: '#8A8070',
  defaultBlend: 'multiply',
  build: (w, h, tint, intensity, scale) => {
    const step = 24 * scale, r = Math.max(0.6, 1.1 * scale);
    let dots = '';
    for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><g fill="${rgba(tint, Math.min(1, intensity))}">${dots}</g></svg>`;
  },
});

// 5mm Math Graph Paper / Student Ruled Grid (Style C)
TEXTURES.push({
  id: 'notebook-grid',
  name: 'Notebook Grid (Graph Paper)',
  category: 'pattern',
  defaultIntensity: 0.22,
  defaultScale: 1,
  defaultTint: '#7B8494',
  defaultBlend: 'multiply',
  build: (w, h, tint, intensity, scale) => {
    const step = 22 * scale;
    let grid = '';
    for (let x = 0; x <= w; x += step) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="${rgba(tint, intensity * 0.75)}" stroke-width="0.75"/>`;
    for (let y = 0; y <= h; y += step) grid += `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${rgba(tint, intensity * 0.75)}" stroke-width="0.75"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${grid}</svg>`;
  },
});

// Coarse Stucco / Chalk Plaster Wall (Style E)
TEXTURES.push({
  id: 'stucco-plaster',
  name: 'Stucco Wall Plaster',
  category: 'grain',
  defaultIntensity: 0.28,
  defaultScale: 1,
  defaultTint: '#3E4652',
  defaultBlend: 'multiply',
  build: (w, h, tint, intensity, _scale) => {
    const rng = mulberry32(89);
    let specks = '';
    const count = Math.floor((w * h) / 160);
    for (let i = 0; i < count; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = rng() * 1.4 + 0.3;
      specks += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="${rgba(tint, intensity * (0.4 + rng() * 0.6))}"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${specks}</svg>`;
  },
});

export function textureById(id: string): TexturePreset {
  return TEXTURES.find((t) => t.id === id) || TEXTURES[0];
}

// Random-speck textures (no gradients) repeat invisibly, so draw ONE small tile and let the browser repeat it.
// Fine Dark Grain alone was ~12,000 SVG circles over the whole post (~1 MB) that the browser re-blended on every drag frame.
export const TEXTURE_TILE = 270;
const TILED_TEXTURES = new Set(['cotton-paper', 'stone-paper', 'fine-dark-grain', 'stucco-plaster']);
export const isTiledTexture = (id: string) => TILED_TEXTURES.has(id);
export function textureDataUrl(id: string, w: number, h: number, tc: { tint: string; intensity: number; scale: number; blend: string }): string {
  const t = isTiledTexture(id);
  const svg = textureById(id).build(t ? TEXTURE_TILE : w, t ? TEXTURE_TILE : h, tc.tint, tc.intensity, tc.scale, tc.blend);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
export const textureBackgroundSize = (id: string) => (isTiledTexture(id) ? `${TEXTURE_TILE}px ${TEXTURE_TILE}px` : '100% 100%');
