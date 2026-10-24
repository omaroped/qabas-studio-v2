import { Palette, TextureConfig } from '../editor/types';

// Profile presets = the "look" of the whole Instagram profile: palette + fonts + texture.
// One is active for all posts (data/profile.json); a post can override it.
// Ported from the old social-studio (brand/presets/*.css): warm_paper_ink, midnight_brass,
// andalusian_twilight, andalusian_olive, editorial_mono.

export interface ProfilePreset {
  id: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr?: string;
  palette: Palette;
  // font families from your font folder. body: bayt + paragraphs; display: headlines; brand: logo + seal.
  // Latin labels keep their font. A font that is missing on this computer is skipped.
  fonts: { body: string; display: string; brand: string };
  textureId: string;
  texture: TextureConfig;
}

export const PROFILE_PRESETS: ProfilePreset[] = [
  {
    id: 'warm-paper-ink',
    descriptionAr: 'ورق عاجي بشبكة نقاط ناعمة، حبر فحمي، ولون تمييز قرمزي واحد.',
    name: 'Warm Paper & Ink',
    nameAr: 'ورق عاجي وحبر فحمي',
    description: 'Ivory paper with a fine dot grid, charcoal ink, one cinnabar accent.',
    palette: { paper: '#F7F4EC', ink: '#1A1816', accent: '#A83224', muted: '#706A62', highlight: '#EADFC6' },
    fonts: { body: 'NT Panorama Naskh', display: 'thmanyah serif display', brand: 'Asal Arabic ITF' },
    textureId: 'dot-grid',
    texture: { tint: '#B8AE9C', intensity: 0.45, scale: 1, blend: 'multiply' },
  },
  {
    id: 'cinematic-midnight',
    descriptionAr: 'خلفية ليلية مظلمة (3hutf / ديوان قَبَس)، حبر أبيض ناصع، وزخارف بلون الذهب الدافئ.',
    name: 'Cinematic Midnight (3hutf)',
    nameAr: 'الليل السينمائي (قَبَس / 3hutf)',
    description: 'Deep obsidian study atmosphere, pure white calligraphy, warm gold accents.',
    palette: { paper: '#0E1016', ink: '#FFFFFF', accent: '#D4AF73', muted: '#A0A5B0', panel: '#151922', highlight: '#2D2818' },
    fonts: { body: 'NT Panorama Naskh', display: 'Asal Arabic ITF', brand: 'thmanyah serif display' },
    textureId: 'fine-dark-grain',
    texture: { tint: '#FFFFFF', intensity: 0.16, scale: 1, blend: 'screen' },
  },
  {
    id: 'luxury-parchment',
    descriptionAr: 'ورق فاخر مقسوم وقاعدة رملية (أسلوب د. نايف)، حبر فحمي ولون طيني.',
    name: 'Luxury Editorial Parchment',
    nameAr: 'الرَّقّ التحريري الفاخر',
    description: 'Two-tone parchment ivory with warm sand baseline, terracotta and charcoal ink.',
    palette: { paper: '#FBF9F4', ink: '#1A1817', accent: '#AF3C29', muted: '#787369', panel: '#F3E8C8', highlight: '#EADFC6' },
    fonts: { body: 'NT Panorama Naskh', display: 'Milan Display', brand: 'Asal Arabic ITF' },
    textureId: 'laid-paper',
    texture: { tint: '#C8BAA0', intensity: 0.28, scale: 1, blend: 'multiply' },
  },
  {
    id: 'midnight-brass',
    descriptionAr: 'ليل ياقوتي عميق بحبيبات كالنجوم ولون نحاسي مصقول.',
    name: 'Midnight Indigo & Brass',
    nameAr: 'كحلي ملكي ونحاس مصقول',
    description: 'Deep sapphire night, starlight grain, burnished brass accent.',
    palette: { paper: '#0B1322', ink: '#F8F6F0', accent: '#CCA65A', muted: '#8A96A8', panel: '#13213A', highlight: '#3A3320' },
    fonts: { body: 'NT Panorama Naskh', display: 'Milan Display', brand: 'Asal Arabic ITF' },
    textureId: 'fine-dark-grain',
    texture: { tint: '#FFFFFF', intensity: 0.14, scale: 1, blend: 'screen' },
  },
  {
    id: 'andalusian-twilight',
    descriptionAr: 'أزرق ليلي بشبكة نجوم ثمانية خافتة، حبر عاجي ولون ذهبي.',
    name: 'Andalusian Twilight',
    nameAr: 'غسق أندلسي',
    description: 'Night-blue with a faint eight-point star lattice, ivory ink, gold accent.',
    palette: { paper: '#121926', ink: '#F5EFEB', accent: '#D4AF37', muted: '#9A968F', panel: '#1C2536', highlight: '#3B3522' },
    fonts: { body: 'NT Panorama Naskh', display: 'thmanyah serif display', brand: 'Asal Arabic ITF' },
    textureId: 'geometric-tessellation',
    texture: { tint: '#F5EFEB', intensity: 0.14, scale: 1, blend: 'screen' },
  },
  {
    id: 'andalusian-olive',
    descriptionAr: 'زيتوني عميق بشبكة النجوم، حبر كريمي ولون ذهبي.',
    name: 'Andalusian Olive',
    nameAr: 'زيتون أندلسي',
    description: 'Deep olive with the star lattice, cream ink, gold accent.',
    palette: { paper: '#232B1E', ink: '#F3EEDF', accent: '#D4AF37', muted: '#A3A68F', panel: '#2E3827', highlight: '#434126' },
    fonts: { body: 'NT Panorama Naskh', display: 'thmanyah serif display', brand: 'Asal Arabic ITF' },
    textureId: 'geometric-tessellation',
    texture: { tint: '#F3EEDF', intensity: 0.12, scale: 1, blend: 'screen' },
  },
  {
    id: 'editorial-mono',
    descriptionAr: 'أسود تقريبًا بشبكة نقاط خافتة، حبر أبيض ولون بلاتيني.',
    name: 'Editorial Monochrome',
    nameAr: 'أبيض وأسود تحريري',
    description: 'Near-black with a faint dot grid, white ink, platinum accent.',
    palette: { paper: '#0A0A0A', ink: '#FAFAFA', accent: '#D2D6DC', muted: '#8C8C8C', panel: '#1A1A1A', highlight: '#333333' },
    fonts: { body: 'NT Panorama Naskh', display: 'thmanyah serif display', brand: 'Asal Arabic ITF' },
    textureId: 'dot-grid',
    texture: { tint: '#FFFFFF', intensity: 0.16, scale: 1.5, blend: 'screen' },
  },
];

/** Put the imported brand kit's look in the list (replaces the previous one), or take it out (null). */
export function setBrandKitPreset(preset: ProfilePreset | null): void {
  const at = PROFILE_PRESETS.findIndex((p) => p.id === 'brand-kit');
  if (at >= 0) PROFILE_PRESETS.splice(at, 1);
  if (preset) PROFILE_PRESETS.push(preset);
}

export function presetById(id: string | null | undefined): ProfilePreset | null {
  return PROFILE_PRESETS.find((p) => p.id === id) ?? null;
}
