import { StylePreset, AnyElement, PostFormat, Palette } from '../editor/types';
import { verse, headline, paragraph, label, logo, footer, counter, rule, dots, seal, imageSlot, BRAND } from '../editor/elements';
import { applyTypeScale } from '../editor/text/typeScale';
import { STUDIO_PICKS, STUDIO_PICKS_AR } from './studioPicks';

// Sample Arabic text (our own, per copyright rule) used across all presets.
// Each verse is a real classical Arabic line with full tashkeel so fonts render properly.
const SADR = 'عَلى قَدْرِ أَهْلِ العَزْمِ تَأْتي العَزائِمُ';
const AJUZ = 'وَتَأْتي عَلى قَدْرِ الكِرامِ المَكارِمُ';
const POET = 'المُتَنَبِّي';
const ATTR = '— المُتَنَبِّي';

// ── Profile pictures ──────────────────────────────────────────────────────
// One factory, five looks. Numbers from the script (1080×1080): tone circle r=430 with a 1px
// stroke, inner hairline ring r=412, symbol in thmanyah serif display Black 530px (ق) / 380px (word),
// optional caption at cy+430−95 with the symbol lifted 25px.
interface AvatarVariant { id: string; name: string; ar: string; symbol: string; caption?: string; texture: string; palette: Palette; stroke: string; ring: string }
const AVATAR_VARIANTS: AvatarVariant[] = [
  { id: 'avatar-qaf-obsidian', name: 'Avatar ق · Obsidian', ar: 'صورة الحساب: ق (ليلي)', symbol: 'ق', texture: 'fine-dark-grain',
    palette: { paper: '#111215', panel: '#181A1F', ink: '#EBE8E2', accent: '#EBE8E2', muted: '#8C877D' }, stroke: '#30343E', ring: '#373C46' },
  { id: 'avatar-qabas-obsidian', name: 'Avatar قَبَس · Obsidian', ar: 'صورة الحساب: قَبَس (ليلي)', symbol: 'قَبَسْ', texture: 'fine-dark-grain',
    palette: { paper: '#111215', panel: '#181A1F', ink: '#EBE8E2', accent: '#EBE8E2', muted: '#8C877D' }, stroke: '#30343E', ring: '#373C46' },
  { id: 'avatar-qaf-cotton', name: 'Avatar ق · Cotton', ar: 'صورة الحساب: ق (عاجي وتيراكوتا)', symbol: 'ق', texture: 'cotton-paper',
    palette: { paper: '#F4F1EA', panel: '#ECE8DF', ink: '#AF3C29', accent: '#AF3C29', muted: '#965041' }, stroke: '#D8D2C6', ring: '#C8C3B9' },
  { id: 'avatar-qabas-sapphire', name: 'Avatar قَبَس · Sapphire', ar: 'صورة الحساب: قَبَس (ياقوتي)', symbol: 'قَبَسْ', texture: 'fine-dark-grain',
    palette: { paper: '#0B1424', panel: '#101C30', ink: '#F0EEE8', accent: '#F0EEE8', muted: '#8296B4' }, stroke: '#1E304E', ring: '#233758' },
  { id: 'avatar-qabas-citation', name: 'Avatar قَبَس · Citation', ar: 'صورة الحساب: قَبَس مع سطر توثيق', symbol: 'قَبَسْ', caption: '© Arabic literature', texture: 'fine-dark-grain',
    palette: { paper: '#111215', panel: '#181A1F', ink: '#EBE8E2', accent: '#EBE8E2', muted: '#8C877D' }, stroke: '#30343E', ring: '#373C46' },
];

function avatarStyle(v: AvatarVariant): StylePreset {
  return {
    id: v.id,
    name: v.name,
    refId: 'AV',
    description: `Profile picture: ${v.symbol} centred in a tone circle with a hairline ring${v.caption ? ', one tiny citation line' : ''}.`,
    defaultFormat: 'avatar',
    keepsOwnLook: true,
    defaultTextureId: v.texture,
    palette: v.palette,
    buildElements: (f) => {
      const k = DIMS[f].w / DIMS[f].h; // keep the circles round on non-square formats
      const word = v.symbol !== 'ق';
      const els: AnyElement[] = [
        paragraph({ x: 50, y: 50, width: 79.63, height: 79.63 * k, role: 'frame', text: '', boxed: true, boxBg: v.palette.panel, boxBorder: `1px solid ${v.stroke}`, boxRadius: 430, zIndex: 1 }),
        paragraph({ x: 50, y: 50, width: 76.3, height: 76.3 * k, role: 'frame', text: '', boxed: true, boxBg: 'transparent', boxBorder: `1px solid ${v.ring}`, boxRadius: 412, opacity: 0.55, zIndex: 2 }),
        headline({ x: 50, y: 50 - (v.caption ? 2.3 * k : 0), width: 76, height: 64 * k, role: 'brand', text: v.symbol, color: v.palette.ink, fontFamily: '"thmanyah serif display", serif', fontSize: word ? 380 : 530, fontWeight: 900, lineHeight: 1.15, zIndex: 3 }),
      ];
      if (v.caption) els.push(paragraph({ x: 50, y: 50 + 32.5 * k, width: 40, height: 3 * k, role: 'seal-caption', text: v.caption, color: v.palette.muted, fontFamily: '"thmanyah serif text", serif', fontSize: 24, textAlign: 'center', lineHeight: 1.2, opacity: 0.86, zIndex: 3 }));
      return els;
    },
  };
}

const RAW_PRESETS: StylePreset[] = [
  // the studio's own first-look layouts lead the gallery
  ...STUDIO_PICKS,
  // ─────────────────────────────────────────────────────────────────────
  // 1. HAIRLINE CLASSIC (ref 01)
  {
    id: 'hairline-classic',
    name: 'Hairline Classic',
    refId: '01',
    description: 'Paper with two hairlines bracketing a small centered label, classical Naskh verse with tashkeel, poet name flanked by dots, bottom hairline + handle.',
    defaultFormat: 'feed',
    defaultTextureId: 'laid-paper',
    palette: { paper: '#F2F0EB', ink: '#3A3A3A', accent: '#3A3A3A', muted: '#9A9A9A' },
    notes: 'No accent color by design; only grays used.',
    buildElements: (_f) => {
      const ink = '#3A3A3A';
      const muted = '#9A9A9A';
      return [
        rule({ x: 50, y: 8, width: 70, height: 0.3, color: muted, thickness: 1, zIndex: 1 }),
        rule({ x: 50, y: 11, width: 70, height: 0.3, color: muted, thickness: 1, zIndex: 1 }),
        label({ x: 50, y: 9.5, text: 'POETRY · DIWAN', color: ink, zIndex: 2 }),
        // Vertically centered block between hairlines (y=11 → y=92, center y=51.5).
        // Two verses + poet name form a 3-row cluster centered on y=51.5.
        verse({ x: 50, y: 39, width: 78, height: 28, role: 'quote', text: `${SADR}\n${AJUZ}`, color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 64, lineHeight: 1.9, zIndex: 3 }),
        // poet name flanked by dots, on the poet step of the type scale (64 / 1.2³ ≈ 37)
        paragraph({ x: 50, y: 58.5, width: 50, height: 5, role: 'poet', text: `·  ${POET}  ·`, color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 37, textAlign: 'center', lineHeight: 1.2, zIndex: 4 }),
        rule({ x: 50, y: 92, width: 70, height: 0.3, color: muted, thickness: 1, zIndex: 1 }),
        footer({ x: 50, y: 94, text: '@QAB.ASA', color: ink, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 2. HIGHLIGHTER QUOTE (ref 02, 12)
  {
    id: 'highlighter-quote',
    name: 'Highlighter Quote',
    refId: '02',
    description: 'Beige paper with a soft highlighter bar behind key phrases, justified Naskh paragraph with «» quotes, long hairline attribution, logo right.',
    defaultFormat: 'feed',
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#EFEADF', ink: '#2B2B2B', accent: '#B8862B', muted: '#8A8275', highlight: '#E6D194' },
    buildElements: (_f) => {
      const ink = '#2B2B2B';
      return [
        logo({ x: 88, y: 6, text: BRAND, color: ink, fontFamily: '"Reem Kufi", sans-serif', fontSize: 20, zIndex: 2 }),
        label({ x: 14, y: 6, text: 'REFLECTION', color: ink, textAlign: 'left', zIndex: 2 }),
        paragraph({
          x: 50, y: 45, width: 80, height: 40,
          role: 'quote', text: '« إِنَّ ==الصَّمْتَ== فِي وَقْتِ المِحْنَةِ *خَيْرٌ* مِنْ كَثْرَةِ **القَوْلِ**، وَقَدْ قَالَ [[الحُكَمَاءُ]]: مَنْ سَكَتَ سَلِمَ. »',
          color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 38, textAlign: 'justify', lineHeight: 2.1, zIndex: 3,
        }),
        rule({ x: 50, y: 75, width: 80, height: 0.3, color: '#8A8275', thickness: 1, zIndex: 2 }),
        footer({ x: 50, y: 78, role: 'poet', text: ATTR, color: ink, fontFamily: '"thmanyah serif display", serif', letterSpacing: 0, fontSize: 22, zIndex: 3 }),
        footer({ x: 16, y: 96, text: '© QABAS 2026', color: ink, textAlign: 'left', zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 3. CORAL GLOSSARY (ref 03)
  {
    id: 'coral-glossary',
    name: 'Coral Glossary',
    refId: '03',
    description: 'Cream paper, coral accent. Two-line Latin label top-left, logo right. Arabic lines right-aligned: accent term + definition, accent subheading, verses in black, accent closing line. Footer with copyright + carousel dots.',
    defaultFormat: 'feed',
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#FAF3E8', ink: '#1A1A1A', accent: '#C8643C', muted: '#9A8E78' },
    buildElements: (_f) => {
      const ink = '#1A1A1A';
      const accent = '#C8643C';
      return [
        label({ x: 12, y: 6, role: 'topic-label', text: 'GLOSSARY\nOF LIGHT', color: ink, textAlign: 'left', letterSpacing: 4, fontSize: 12, height: 6, zIndex: 2 }),
        logo({ x: 88, y: 6, text: BRAND, color: ink, fontFamily: '"Reem Kufi", sans-serif', fontSize: 18, zIndex: 2 }),
        paragraph({ x: 88, y: 18, width: 76, height: 6, role: 'heading', text: '*النُّورُ*:', color: accent, fontFamily: '"thmanyah serif display", serif', fontSize: 40, textAlign: 'right', fontWeight: 700, zIndex: 3 }),
        paragraph({ x: 88, y: 26, width: 76, height: 12, role: 'body', text: 'ضِيَاءٌ يَتَجَلَّى فِي القُلُوبِ قَبْلَ أَنْ يَتَجَلَّى فِي العُيُونِ.', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 32, textAlign: 'right', lineHeight: 1.8, zIndex: 3 }),
        paragraph({ x: 88, y: 42, width: 76, height: 6, text: '*فِي وَصْفِهِ:*', color: accent, fontFamily: '"thmanyah serif display", serif', fontSize: 28, textAlign: 'right', fontWeight: 700, zIndex: 3 }),
        verse({ x: 50, y: 58.5, height: 23, width: 80, role: 'quote', text: `${SADR}\n${AJUZ}`, color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 44, textAlign: 'center', lineHeight: 1.7, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 88, y: 78, width: 76, height: 4, role: 'poet', text: '— وَمِنْهُ يَنْشَرُ الخَيْرُ.', color: accent, fontFamily: '"thmanyah serif display", serif', fontSize: 26, textAlign: 'right', zIndex: 3 }),
        footer({ x: 14, y: 96, text: '© QABAS 2026', color: ink, textAlign: 'left', letterSpacing: 3, zIndex: 2 }),
        dots({ x: 80, y: 96, count: 8, activeIndex: 2, color: '#D8CFC0', activeColor: accent, width: 24, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 4. MAROON BLUSH (ref 06)
  {
    id: 'maroon-blush',
    name: 'Maroon Blush',
    refId: '06',
    description: 'Blush paper, everything in maroon. Large calligraphic headline with kashida, smaller maroon paragraph below. Variant of Coral Glossary.',
    defaultFormat: 'feed',
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#F5E6DE', ink: '#7B1E1E', accent: '#7B1E1E', muted: '#B58C84' },
    buildElements: (_f) => {
      const maroon = '#7B1E1E';
      return [
        label({ x: 12, y: 6, role: 'topic-label', text: 'WISDOM\nOF DAWN', color: maroon, textAlign: 'left', letterSpacing: 4, fontSize: 12, height: 6, zIndex: 2 }),
        logo({ x: 88, y: 6, text: BRAND, color: maroon, fontFamily: '"Reem Kufi", sans-serif', fontSize: 18, zIndex: 2 }),
        headline({ x: 50, y: 36, width: 86, role: 'quote', text: 'الصَّبَاحُ', color: maroon, fontFamily: '"Aref Ruqaa", serif', fontSize: 140, fontWeight: 700, lineHeight: 1.2, zIndex: 3 }),
        paragraph({ x: 50, y: 52, width: 76, height: 16, role: 'body', text: 'إِذَا أَقْبَلَ الصَّبَاحُ بَعْدَ لَيْلٍ طَوِيلٍ، عَادَتِ الرُّوحُ إِلَى أُنْسِهَا، وَاطْمَأَنَّ القَلْبُ إِلَى سَكِينَتِهِ.', color: maroon, fontFamily: '"Markazi Text", serif', fontSize: 34, textAlign: 'center', lineHeight: 1.9, zIndex: 3 }),
        rule({ x: 50, y: 72, width: 50, height: 0.3, color: maroon, thickness: 1, zIndex: 2 }),
        footer({ x: 50, y: 75, role: 'poet', text: ATTR, color: maroon, fontFamily: '"thmanyah serif display", serif', letterSpacing: 0, fontSize: 22, zIndex: 3 }),
        footer({ x: 14, y: 96, text: '© QABAS 2026', color: maroon, textAlign: 'left', letterSpacing: 3, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 5. BOLD HOOK (ref 04)
  {
    id: 'bold-hook',
    name: 'Bold Hook',
    refId: '04',
    description: 'Sand cover. Thick black rule across the top with small label under it right. Giant ultra-heavy display headline with one phrase in burnt-orange accent. Bold smaller second line. Two stacked decorative bars bottom-left, bottom hairline with counter + handle.',
    defaultFormat: 'feed',
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#E6DAC3', ink: '#1A1A1A', accent: '#C4562C', muted: '#8A7E62' },
    buildElements: (_f) => {
      const ink = '#1A1A1A';
      const accent = '#C4562C';
      return [
        rule({ x: 50, y: 6, width: 100, height: 1.2, color: ink, thickness: 6, zIndex: 1 }),
        label({ x: 86, y: 10, text: 'COVER · 01', color: ink, textAlign: 'right', letterSpacing: 4, fontSize: 12, zIndex: 2 }),
        headline({ x: 50, y: 38, width: 90, text: 'كَلِمَةُ *الصَّبَاحِ*', color: ink, fontFamily: '"Reem Kufi", sans-serif', fontSize: 130, fontWeight: 700, lineHeight: 1.15, zIndex: 3 }),
        paragraph({ x: 50, y: 54, width: 84, height: 8, text: 'مَا أَجْمَلَ أَنْ نَبْدَأَ يَوْمَنَا بِذِكْرٍ يُنِيرُ القَلْبَ.', color: ink, fontFamily: '"Cairo", sans-serif', fontSize: 36, textAlign: 'center', fontWeight: 700, lineHeight: 1.4, zIndex: 3 }),
        // two stacked decorative bars bottom-left
        rule({ x: 14, y: 86, width: 24, height: 1, color: accent, thickness: 4, zIndex: 2 }),
        rule({ x: 14, y: 89, width: 12, height: 0.6, color: ink, thickness: 3, zIndex: 2 }),
        rule({ x: 50, y: 94, width: 100, height: 0.2, color: ink, thickness: 1, zIndex: 1 }),
        counter({ x: 14, y: 96, text: '01 / 11', color: ink, textAlign: 'left', letterSpacing: 3, fontSize: 13, zIndex: 2 }),
        footer({ x: 86, y: 96, text: '@QAB.ASA', color: ink, textAlign: 'right', letterSpacing: 3, fontSize: 13, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 6. PROVERB COVER (ref 09, 11)
  {
    id: 'proverb-cover',
    name: 'Proverb Cover',
    refId: '09',
    description: 'Cream paper, dark brown-black ink. Top-right number badge (dark box + light number). Giant calligraphic display headline with kashida + tashkeel and closing » mark. Small subtitle. Attribution as inverted tag. Footer copyright + dots.',
    defaultFormat: 'feed',
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#F7EEDD', ink: '#2A1E1A', accent: '#2A1E1A', muted: '#8A7E62' },
    buildElements: (_f) => {
      const ink = '#2A1E1A';
      return [
        label({ x: 12, y: 6, text: 'PROVERB\nNO. 01', color: ink, textAlign: 'left', letterSpacing: 4, fontSize: 12, height: 6, zIndex: 2 }),
        // number badge top-right (inverted tag)
        paragraph({ x: 88, y: 8, width: 12, height: 8, text: '01', color: '#F7EEDD', fontFamily: '"Inter", sans-serif', fontSize: 28, textAlign: 'center', fontWeight: 700, boxed: true, boxBg: ink, boxColor: '#F7EEDD', zIndex: 3 }),
        headline({ x: 50, y: 42, width: 88, text: 'الصَّمْتُ زَيْنٌ »', color: ink, fontFamily: '"Aref Ruqaa", serif', fontSize: 120, fontWeight: 700, lineHeight: 1.25, zIndex: 3 }),
        paragraph({ x: 50, y: 60, width: 80, height: 6, text: 'مَا نَالَ شَرَفَ المَرْءِ مِثْلَ صَمْتِهِ عِنْدَ الفِتَنِ.', color: ink, fontFamily: '"Markazi Text", serif', fontSize: 32, textAlign: 'center', lineHeight: 1.7, zIndex: 3 }),
        // attribution as inverted tag
        paragraph({ x: 50, y: 78, width: 24, height: 6, text: POET, color: '#F7EEDD', fontFamily: '"Reem Kufi", sans-serif', fontSize: 22, textAlign: 'center', fontWeight: 600, boxed: true, boxBg: ink, boxColor: '#F7EEDD', zIndex: 3 }),
        footer({ x: 14, y: 96, text: '© QABAS 2026', color: ink, textAlign: 'left', letterSpacing: 3, zIndex: 2 }),
        dots({ x: 80, y: 96, count: 11, activeIndex: 0, color: '#D8CFB8', activeColor: ink, width: 24, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 7. EXPLAINER + BAYT (ref 10)
  {
    id: 'explainer-bayt',
    name: 'Explainer + Bayt',
    refId: '10',
    description: 'Same palette as Proverb Cover. Explanatory paragraph with bold keywords, then abyat in SIDE-BY-SIDE diwan layout (sadr and ajuz on one line with a gap), smaller classical Naskh, full tashkeel.',
    defaultFormat: 'feed',
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#F7EEDD', ink: '#2A1E1A', accent: '#2A1E1A', muted: '#8A7E62' },
    buildElements: (_f) => {
      const ink = '#2A1E1A';
      return [
        label({ x: 12, y: 6, text: 'EXPLAINER\n02', color: ink, textAlign: 'left', letterSpacing: 4, fontSize: 12, height: 6, zIndex: 2 }),
        logo({ x: 88, y: 6, text: BRAND, color: ink, fontFamily: '"Reem Kufi", sans-serif', fontSize: 18, zIndex: 2 }),
        headline({ x: 50, y: 18, width: 86, role: 'heading', text: 'فِي مَعْنَى الصَّبَاحِ', color: ink, fontFamily: '"Aref Ruqaa", serif', fontSize: 72, fontWeight: 700, lineHeight: 1.2, zIndex: 3 }),
        paragraph({ x: 12, y: 30, width: 76, height: 22, role: 'body', text: 'الصَّبَاحُ فِي لُغَةِ العَرَبِ **أَوَّلُ** النَّهَارِ، وَفِيهِ مِنْ ==الاسْتِبْشَارِ== مَا فِيهِ مِنْ *الرَّجَاءِ*. قَالَ [[الشُّعَرَاءُ]] فِيهِ أَبْيَاتًا كَثِيرَةً.', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 32, textAlign: 'justify', lineHeight: 1.9, zIndex: 3 }),
        // side-by-side diwan bayt: sadr right, ajuz left, both on one line
        verse({ x: 50, y: 64, width: 90, role: 'quote', text: `${SADR}\n${AJUZ}`, color: ink, fontFamily: '"Scheherazade New", serif', fontSize: 38, textAlign: 'center', lineHeight: 1.8, baytLayout: 'side-by-side', zIndex: 3 }),
        rule({ x: 50, y: 78, width: 50, height: 0.3, color: ink, thickness: 1, zIndex: 2 }),
        footer({ x: 50, y: 82, role: 'poet', text: ATTR, color: ink, fontFamily: '"thmanyah serif display", serif', letterSpacing: 0, fontSize: 22, zIndex: 3 }),
        footer({ x: 14, y: 96, text: '© QABAS 2026', color: ink, textAlign: 'left', letterSpacing: 3, zIndex: 2 }),
        dots({ x: 80, y: 96, count: 8, activeIndex: 1, color: '#D8CFB8', activeColor: ink, width: 24, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 8. CALLIGRAPHY SHOWCASE (ref 14)
  {
    id: 'calligraphy-showcase',
    name: 'Calligraphy Showcase',
    refId: '14',
    description: 'Stone-gray paper with visible grain, navy ink. Stacked calligraphic composition, each line its own row. Small signature under it. Top-right brand label with hairline extending left. Bottom-left handle with hairline extending right. Image/SVG slot for own calligraphy.',
    defaultFormat: 'feed',
    defaultTextureId: 'stone-paper',
    palette: { paper: '#ECECEC', ink: '#1F3B6B', accent: '#1F3B6B', muted: '#7A8AA0' },
    buildElements: (_f) => {
      const navy = '#1F3B6B';
      const muted = '#7A8AA0';
      return [
        rule({ x: 50, y: 7, width: 70, height: 0.2, color: muted, thickness: 1, zIndex: 1 }),
        logo({ x: 88, y: 6, text: BRAND, color: navy, fontFamily: '"Reem Kufi", sans-serif', fontSize: 18, zIndex: 2 }),
        headline({ x: 50, y: 48, width: 80, height: 52, text: 'النُّورُ\nيُشْرِقُ\nفِي\nالظُّلُمَاتِ', color: navy, fontFamily: '"Aref Ruqaa", serif', fontSize: 110, fontWeight: 700, lineHeight: 1.25, zIndex: 3 }),
        paragraph({ x: 50, y: 80, width: 40, height: 4, text: '— تَوْقِيعٌ', color: navy, fontFamily: '"thmanyah serif display", serif', fontSize: 22, textAlign: 'center', zIndex: 3 }),
        rule({ x: 50, y: 90, width: 70, height: 0.2, color: muted, thickness: 1, zIndex: 1 }),
        footer({ x: 14, y: 92, text: '@QAB.ASA', color: navy, textAlign: 'left', letterSpacing: 3, zIndex: 2 }),
        // image slot for own calligraphy (hidden by default, toggle visible when user supplies art)
        imageSlot({ x: 50, y: 50, width: 60, height: 40, src: '', zIndex: 4, hidden: true }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 9. CALLIGRAPHIC WATERMARK (ref 16)
  {
    id: 'calligraphic-watermark',
    name: 'Calligraphic Watermark',
    refId: '16',
    description: 'Cream paper, black ink, warm brown prose. Huge faint calligraphic letters cropped by edges. Verse in two large lines with tashkeel + generous gap, ".." separator, short brown prose with bold words, "* name" attribution. Round logo bottom-left with handle.',
    defaultFormat: 'feed',
    defaultTextureId: 'calligraphic-watermark',
    palette: { paper: '#F8F4EE', ink: '#1A1A1A', accent: '#8A6E54', muted: '#B8A995' },
    buildElements: (_f) => {
      const ink = '#1A1A1A';
      const brown = '#8A6E54';
      return [
        verse({ x: 50, y: 32, width: 84, role: 'quote', text: SADR, color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 68, textAlign: 'center', lineHeight: 1.9, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 50, y: 44, width: 6, height: 3, text: '· ·', color: brown, fontFamily: '"thmanyah serif display", serif', fontSize: 28, textAlign: 'center', zIndex: 3 }),
        verse({ x: 50, y: 54, width: 84, role: 'ajuz', text: AJUZ, color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 68, textAlign: 'center', lineHeight: 1.9, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 50, y: 72, width: 70, height: 8, role: 'body', text: 'فِي كُلِّ **صَبَاحٍ** رِسَالَةٌ، وَفِي كُلِّ مَسَاءٍ *شُكْرٌ*.', color: brown, fontFamily: '"Markazi Text", serif', fontSize: 30, textAlign: 'center', lineHeight: 1.8, zIndex: 3 }),
        paragraph({ x: 50, y: 82, width: 30, height: 4, role: 'poet', text: `* ${POET}`, color: brown, fontFamily: '"thmanyah serif display", serif', fontSize: 24, textAlign: 'center', zIndex: 3 }),
        seal({ x: 12, y: 92, width: 8, height: 8, text: BRAND, color: ink, ringColor: ink, background: 'transparent', fontFamily: '"Reem Kufi", sans-serif', fontSize: 16, zIndex: 3 }),
        footer({ x: 22, y: 95, text: '@QAB.ASA', color: ink, textAlign: 'left', letterSpacing: 3, fontSize: 13, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 10. TITLE OVER FADED SCENE (ref 17)
  {
    id: 'title-over-faded-scene',
    name: 'Title Over Faded Scene',
    refId: '17',
    description: 'Cover variant of Calligraphic Watermark: one giant title word, dots/diacritics in deep red, red subtitle. Bottom third: image slot fading into background via gradient mask.',
    defaultFormat: 'feed',
    autoStack: false, // the title sits on the faded photo band
    defaultTextureId: 'calligraphic-watermark',
    palette: { paper: '#F8F4EE', ink: '#1A1A1A', accent: '#9E2A1F', muted: '#B8A995' },
    buildElements: (_f) => {
      const ink = '#1A1A1A';
      const red = '#9E2A1F';
      return [
        headline({ x: 50, y: 32, width: 90, text: 'فَجْرٌ', color: ink, fontFamily: '"Aref Ruqaa", serif', fontSize: 220, fontWeight: 700, lineHeight: 1.05, zIndex: 3 }),
        paragraph({ x: 50, y: 50, width: 60, height: 4, text: 'آيَةٌ مِنَ النُّورِ', color: red, fontFamily: '"Aref Ruqaa", serif', fontSize: 40, textAlign: 'center', zIndex: 3 }),
        // image slot in bottom third with fade mask
        imageSlot({ x: 50, y: 78, width: 100, height: 44, src: '', fit: 'cover', objectPosition: 'center', fadeMask: true, zIndex: 2 }),
        footer({ x: 14, y: 96, text: '© QABAS', color: ink, textAlign: 'left', letterSpacing: 3, zIndex: 4 }),
        logo({ x: 88, y: 96, text: BRAND, color: ink, fontFamily: '"Reem Kufi", sans-serif', fontSize: 16, textAlign: 'right', zIndex: 4 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 11. PANEL CARD (ref 13)
  {
    id: 'panel-card',
    name: 'Panel Card',
    refId: '13',
    description: 'Light frosted texture background, centered dark slate panel with white justified text, small diamond markers on panel corners, dots inside panel bottom. Outside: page counter left, name right.',
    defaultFormat: 'feed',
    defaultTextureId: 'frosted-snow',
    palette: { paper: '#E8EDF0', ink: '#2E3944', accent: '#A9B4C0', muted: '#9AA5B0', panel: '#2E3944' },
    buildElements: (_f) => {
      const panel = '#2E3944';
      const white = '#F5F7FA';
      // four diamond markers on panel corners
      const diamond = (x: number, y: number) =>
        paragraph({ x, y, width: 2, height: 2, role: 'ornament', text: '◆', color: '#A9B4C0', fontFamily: '"Inter", sans-serif', fontSize: 14, textAlign: 'center', lineHeight: 1, zIndex: 4 });
      return [
        // dark panel as an image-less box rendered via paragraph with boxed bg
        paragraph({ x: 50, y: 50, width: 70, height: 60, text: '', color: white, boxed: true, boxBg: panel, boxColor: white, fontFamily: '"Inter", sans-serif', fontSize: 1, textAlign: 'center', zIndex: 2 }),
        diamond(16, 22), diamond(84, 22), diamond(16, 78), diamond(84, 78),
        paragraph({ x: 50, y: 38, width: 60, height: 4, role: 'topic-label', text: 'ON SOLITUDE', color: '#A9B4C0', fontFamily: '"Inter", sans-serif', fontSize: 13, textAlign: 'center', letterSpacing: 6, fontWeight: 500, zIndex: 4 }),
        paragraph({ x: 50, y: 50, width: 60, height: 18, role: 'quote', text: 'الوَحْدَةُ مَدْرَسَةُ الرُّوحِ؛ فِيهَا يَتَعَلَّمُ المَرْءُ مَتَى يَنْطَقُ وَمَتَى يَصْمُتُ، وَكَيْفَ يَرَى نَفْسَهُ كَمَا هِيَ.', color: white, fontFamily: '"thmanyah serif display", serif', fontSize: 34, textAlign: 'justify', lineHeight: 1.9, zIndex: 4 }),
        paragraph({ x: 50, y: 64.5, width: 50, height: 3.5, role: 'poet', text: ATTR, color: white, opacity: 0.75, fontFamily: '"thmanyah serif text", serif', fontSize: 20, textAlign: 'center', lineHeight: 1.3, zIndex: 4 }),
        dots({ x: 50, y: 74, count: 7, activeIndex: 2, color: '#5A6573', activeColor: white, width: 20, zIndex: 4 }),
        counter({ x: 14, y: 96, role: 'slide-counter', text: '02 / 07', color: panel, textAlign: 'left', letterSpacing: 3, fontSize: 13, zIndex: 2 }),
        footer({ x: 86, y: 96, text: BRAND, color: panel, fontFamily: '"Reem Kufi", sans-serif', textAlign: 'right', letterSpacing: 2, fontSize: 16, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 12. REFLECTION QUESTION (ref 15)
  {
    id: 'reflection-question',
    name: 'Reflection Question',
    refId: '15',
    description: 'Deep green with low-contrast geometric tessellation. Label in frosted rounded pill with decorative diamonds. Question in white centered. Small footnote with icon at bottom.',
    defaultFormat: 'story',
    defaultTextureId: 'geometric-tessellation',
    palette: { paper: '#10261D', ink: '#FFFFFF', accent: '#A8C8B8', muted: '#5A7A6A', panel: '#1A3A2D' },
    buildElements: (_f) => {
      const green = '#10261D';
      const white = '#FFFFFF';
      const accent = '#A8C8B8';
      return [
        // frosted rounded pill label
        paragraph({ x: 50, y: 18, width: 36, height: 5, text: '◆  QUESTION  ◆', color: accent, fontFamily: '"Inter", sans-serif', fontSize: 13, textAlign: 'center', letterSpacing: 5, fontWeight: 500, boxed: true, boxBg: '#1A3A2D', boxColor: accent, zIndex: 3 }),
        headline({ x: 50, y: 42, width: 80, role: 'quote', text: 'مَتَى آخِرَ مَرَّةٍ سَكَنْتَ إِلَى صَمْتِكَ؟', color: white, fontFamily: '"Aref Ruqaa", serif', fontSize: 76, fontWeight: 700, lineHeight: 1.4, zIndex: 3 }),
        rule({ x: 50, y: 58, width: 8, height: 0.3, color: accent, thickness: 2, zIndex: 2 }),
        paragraph({ x: 50, y: 70, width: 60, height: 8, role: 'body', text: 'فَكِّرْ لِلَّحْظَةٍ، ثُمَّ اكْتُبْ جَوَابَكَ.', color: accent, fontFamily: '"Markazi Text", serif', fontSize: 30, textAlign: 'center', lineHeight: 1.6, zIndex: 3 }),
        paragraph({ x: 50, y: 92, width: 40, height: 4, role: 'poet', text: '•  ضَعْ إِجَابَتَكَ فِي التَّعْلِيقَاتِ', color: accent, fontFamily: '"Noto Naskh Arabic", serif', fontSize: 12, textAlign: 'center', letterSpacing: 3, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 13. ILLUSTRATED INSIGHT (ref 07)
  {
    id: 'illustrated-insight',
    name: 'Illustrated Insight',
    refId: '07',
    description: 'White background. Small label top; verse in bold calligraphic black with reference in gray brackets. Large illustration image slot bleeding to edges with optional annotation arrow in red. For science/miracles carousels.',
    defaultFormat: 'feed',
    autoStack: false, // the annotation is pinned on the illustration
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#FFFFFF', ink: '#1A1A1A', accent: '#C0392B', muted: '#8A8A8A' },
    buildElements: (_f) => {
      const ink = '#1A1A1A';
      const red = '#C0392B';
      return [
        label({ x: 50, y: 6, text: 'MIRACLES OF CREATION · 03', color: ink, letterSpacing: 4, fontSize: 12, zIndex: 2 }),
        verse({ x: 50, y: 16, width: 84, text: 'وَفِي السَّمَاءِ رِزْقُكُمْ وَمَا تُوعَدُونَ', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 42, textAlign: 'center', lineHeight: 1.7, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 50, y: 26, width: 30, height: 4, text: '[ الذَّارِيَات : 22 ]', color: '#8A8A8A', fontFamily: '"Noto Naskh Arabic", serif', fontSize: 14, textAlign: 'center', letterSpacing: 3, zIndex: 3 }),
        // large image slot bleeding to edges
        imageSlot({ x: 50, y: 58, width: 100, height: 50, src: '', fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 0, zIndex: 2 }),
        // red annotation arrow (text element acting as arrow marker)
        paragraph({ x: 30, y: 62, width: 10, height: 4, text: '↗ note', color: red, fontFamily: '"Inter", sans-serif', fontSize: 18, textAlign: 'center', fontWeight: 700, zIndex: 4 }),
        footer({ x: 14, y: 96, text: '© QABAS', color: ink, textAlign: 'left', letterSpacing: 3, zIndex: 2 }),
        dots({ x: 80, y: 96, count: 7, activeIndex: 2, color: '#D0D0D0', activeColor: ink, width: 24, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 14. CINEMATIC SCENE (ref 05)
  {
    id: 'cinematic-scene',
    name: 'Cinematic Scene',
    refId: '05',
    description: 'Full-bleed image slot with dark gradient at top. Verse large in white with tashkeel, top center. Tiny meta labels in corners (Latin small caps + Arabic), small bullet lines with poet + source. Logo bottom-left. Only with images supplied.',
    defaultFormat: 'feed',
    autoStack: false, // the verse is placed on the full-bleed photo
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#0A0A0A', ink: '#FFFFFF', accent: '#E0C56E', muted: '#888888' },
    buildElements: (_f) => {
      const white = '#FFFFFF';
      const gold = '#E0C56E';
      return [
        // full-bleed image
        imageSlot({ x: 50, y: 50, width: 100, height: 100, src: '', fit: 'cover', objectPosition: 'center', fadeMask: true, borderRadius: 0, zIndex: 1 }),
        // top dark gradient (a tall rectangle as paragraph-boxed with transparent->black gradient via CSS later)
        paragraph({ x: 50, y: 12, width: 100, height: 24, text: '', color: white, boxed: true, boxBg: 'linear-gradient(to bottom, rgba(0,0,0,0.85), rgba(0,0,0,0))', boxColor: white, fontFamily: '"Inter", sans-serif', fontSize: 1, zIndex: 2 }),
        verse({ x: 50, y: 22, width: 84, text: SADR, color: white, fontFamily: '"thmanyah serif display", serif', fontSize: 56, textAlign: 'center', lineHeight: 1.8, baytLayout: 'stacked', zIndex: 3 }),
        label({ x: 14, y: 8, text: 'CINEMATIC · 04', color: gold, textAlign: 'left', letterSpacing: 4, fontSize: 11, zIndex: 4 }),
        label({ x: 86, y: 8, text: 'DIWAN', color: white, textAlign: 'right', letterSpacing: 4, fontSize: 11, zIndex: 4 }),
        paragraph({ x: 50, y: 36, width: 60, height: 6, text: '· الشَّاعِر: قَبَس\n· المَصْدَر: الدِّيوَان', color: white, fontFamily: '"thmanyah serif display", serif', fontSize: 22, textAlign: 'center', lineHeight: 1.8, zIndex: 4 }),
        logo({ x: 14, y: 94, text: BRAND, color: white, fontFamily: '"Reem Kufi", sans-serif', fontSize: 18, textAlign: 'left', zIndex: 4 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 15. DIALOGUE (ref 08)
  {
    id: 'dialogue',
    name: 'Dialogue',
    refId: '08',
    description: 'Black with fine grain. Circular portrait image slots with name labels, speech blocks in white alternating sides. Optional style, image slots only.',
    defaultFormat: 'story',
    autoStack: false, // speech blocks alternate sides
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#0A0A0A', ink: '#FFFFFF', accent: '#E0C56E', muted: '#666666' },
    buildElements: (_f) => {
      const white = '#FFFFFF';
      const gold = '#E0C56E';
      const muted = '#888888';
      return [
        label({ x: 50, y: 6, text: 'DIALOGUE · 01', color: gold, letterSpacing: 4, fontSize: 12, zIndex: 2 }),
        // left speaker (top half)
        imageSlot({ x: 22, y: 22, width: 18, height: 18, src: '', fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 50, zIndex: 2 }),
        paragraph({ x: 22, y: 33, width: 20, height: 3, text: 'السَّائِلُ', color: muted, fontFamily: '"thmanyah serif display", serif', fontSize: 20, textAlign: 'center', zIndex: 3 }),
        paragraph({ x: 24, y: 42, width: 44, height: 10, text: 'مَا أَجْمَلُ شَيْءٍ فِي هَذَا العَالَمِ؟', color: white, fontFamily: '"thmanyah serif display", serif', fontSize: 28, textAlign: 'left', lineHeight: 1.7, zIndex: 3 }),
        // right speaker (bottom half)
        imageSlot({ x: 78, y: 60, width: 18, height: 18, src: '', fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 50, zIndex: 2 }),
        paragraph({ x: 78, y: 71, width: 20, height: 3, text: 'الحَكِيمُ', color: muted, fontFamily: '"thmanyah serif display", serif', fontSize: 20, textAlign: 'center', zIndex: 3 }),
        paragraph({ x: 76, y: 80, width: 44, height: 12, text: 'الصَّمْتُ حِينَ يَحِنُّ القَلْبُ، وَالكَلِمَةُ حِينَ يَبْحَثُ عَنْ أُنْسٍ.', color: white, fontFamily: '"thmanyah serif display", serif', fontSize: 28, textAlign: 'right', lineHeight: 1.7, zIndex: 3 }),
        logo({ x: 50, y: 95, text: BRAND, color: white, fontFamily: '"Reem Kufi", sans-serif', fontSize: 16, zIndex: 2 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 16. SCHOLAR PORTRAIT (Layout A - Centred Master Poster)
  {
    id: 'scholar-portrait',
    name: 'Scholar Portrait',
    refId: 'A',
    description: 'Centred scholar portrait cutout with terracotta halo and sand base, top category pill, quote with highlight bar, English translation, and scholar signature.',
    defaultFormat: 'square',
    autoStack: false, // the portrait stands on its halo and sand base
    defaultTextureId: 'laid-paper',
    palette: { paper: '#FBF9F4', ink: '#1A1817', accent: '#8E1B1B', muted: '#736E69', panel: '#F3E8C8', highlight: '#FFF38C' },
    buildElements: (f) => {
      const isPortrait = f === 'feed' || f === 'grid';
      return [
        // Background Sand Band
        paragraph({
          x: 50, y: isPortrait ? 82 : 82, width: 100, height: isPortrait ? 36 : 36,
          role: 'band', text: '', boxed: true, boxBg: '#F3E8C8', boxBorder: '2px solid #D4AF73',
          zIndex: 1,
        }),
        // Top Left Source & Archive Info
        paragraph({
          x: 27, y: isPortrait ? 5.5 : 5.5, width: 40, height: 3,
          role: 'source', text: '«أسطر: من النقل والعقل والفكر»', color: '#736E69',
          fontFamily: '"thmanyah serif text", serif', fontSize: 15, textAlign: 'left', zIndex: 3,
        }),
        paragraph({
          x: 27, y: isPortrait ? 8.2 : 8.2, width: 40, height: 2.8,
          role: 'archive', text: 'TAREFE ARCHIVE • دُرَرُ الطَّرِيفِي', color: '#968E87',
          fontFamily: '"thmanyah serif text", serif', fontSize: 11, textAlign: 'left', zIndex: 3,
        }),
        // Hairline divider across top
        rule({ x: 50, y: isPortrait ? 10.5 : 10.5, width: 86, height: 0.2, color: '#E1DACD', thickness: 1, zIndex: 2 }),
        // Top Right Category Pill
        paragraph({
          x: 79, y: isPortrait ? 6.5 : 6.5, width: 26, height: 3.5,
          role: 'category', text: 'الحق والباطل •', boxed: true, boxBg: '#FFFFFF',
          boxBorder: '1px solid #D4AF73', boxColor: '#8E1B1B', boxRadius: 14,
          fontFamily: '"thmanyah serif text", serif', fontSize: 14, textAlign: 'center', zIndex: 3,
        }),
        // Artisan Quote Mark
        paragraph({
          x: 85, y: isPortrait ? 13 : 13, width: 12, height: 6,
          text: '”', color: 'rgba(224, 163, 154, 0.65)', fontFamily: '"Arsenica Arabic Antiqua Trial", serif',
          fontSize: 70, textAlign: 'right', zIndex: 2,
        }),
        // Centred Quote
        paragraph({
          x: 50, y: isPortrait ? 23 : 23, width: 84, height: 16,
          role: 'quote', text: 'مَن عَرَفَ الحَقَّ فَلْيَلْزَمْهُ وَلَوْ كَانَ وَحْدَهُ، ==فَيَوْمَ القِيَامَةِ سَيُسْأَلُ عَنِ الحَقِّ== لَا عَنِ النَّاسِ الَّذِينَ كَانُوا مَعَهُ.',
          color: '#1A1817', fontFamily: '"PanoramaNaskh", "Arsenica Arabic Antiqua Trial", serif',
          fontSize: 38, lineHeight: 1.5, textAlign: 'center', highlightColor: '#FFF38C', zIndex: 4,
        }),
        // English Translation (Georgia Italic)
        paragraph({
          x: 50, y: isPortrait ? 32.5 : 32.5, width: 82, height: 5,
          role: 'translation', text: 'Whoever recognizes the truth must adhere to it even if he stands alone. On the Day of Resurrection, he will be questioned about the truth, not about the people who were with him.',
          color: '#736E69', fontFamily: '"Georgia", serif', fontStyle: 'italic', fontSize: 15, textAlign: 'center', lineHeight: 1.35, zIndex: 4,
        }),
        // Scholar Signature
        paragraph({
          x: 50, y: isPortrait ? 38.5 : 38.5, width: 60, height: 4,
          role: 'scholar', text: 'الشيخ عبد العزيز الطريفي', color: '#1A1817',
          fontFamily: '"Asal Arabic ITF", "Arsenica Arabic Antiqua Trial", serif', fontWeight: 900, fontSize: 24, textAlign: 'center', zIndex: 4,
        }),
        // Divider Flourish
        paragraph({
          x: 50, y: isPortrait ? 42.5 : 42.5, width: 40, height: 2.5,
          role: 'divider', text: '— • —', color: '#8E1B1B', fontFamily: '"thmanyah serif text", serif', fontSize: 13, textAlign: 'center', zIndex: 4,
        }),
        // Hero Scholar Cutout with Halo & Shadow
        imageSlot({
          x: 50, y: isPortrait ? 73 : 73, width: 85, height: 58,
          role: 'portrait', src: '/api/photos/file/al-tarefe-default',
          halo: true, haloColor: '#E0A39A', haloSize: 85, haloY: 42, shadow: true, fadeMask: false, zIndex: 5,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 17. SCHOLAR SIDE (Layout B - Editorial Split)
  {
    id: 'scholar-side',
    name: 'Scholar Side',
    refId: 'B',
    description: 'Editorial split layout with text column on one half and scholar portrait cutout on the other half over a sand baseline.',
    defaultFormat: 'square',
    autoStack: false, // split layout: text beside the portrait
    defaultTextureId: 'laid-paper',
    palette: { paper: '#FAF7F0', ink: '#1A1918', accent: '#8E1B1B', muted: '#54504D', panel: '#F4EBD9', highlight: '#FFF38C' },
    buildElements: (_f) => {
      return [
        // Lower Split Sand Block
        paragraph({
          x: 50, y: 83, width: 100, height: 34,
          role: 'band', text: '', boxed: true, boxBg: '#F4EBD9', boxBorder: '2px solid #E6DAC4',
          zIndex: 1,
        }),
        // Left Column: Quote
        paragraph({
          x: 28, y: 22, width: 44, height: 22,
          role: 'quote', text: '«لسنا أمة (اقرأ) مجردة، بل نحن أمة: ﴿اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ﴾ فالقراءةُ بلا قيدٍ إيمانيّ قد تصنعُ ==مستبداً أو مفسداً==»',
          color: '#1A1918', fontFamily: '"PanoramaNaskh", "Arsenica Arabic Antiqua Trial", serif', fontSize: 30, lineHeight: 1.6, textAlign: 'right', highlightColor: '#FFF38C', zIndex: 3,
        }),
        // Left Column: Translation
        paragraph({
          x: 28, y: 39, width: 44, height: 8,
          role: 'translation', text: '"We are not merely the nation of \'Read\'—we are the nation of: \'Read in the name of your Lord who created.\'"',
          color: '#54504D', fontFamily: '"Georgia", serif', fontStyle: 'italic', fontSize: 15, textAlign: 'right', lineHeight: 1.35, zIndex: 3,
        }),
        // Scholar Attribution
        paragraph({
          x: 28, y: 52, width: 44, height: 4,
          role: 'scholar', text: 'د. نايف بن نهار', color: '#1A1918',
          fontFamily: '"Asal Arabic ITF", "Arsenica Arabic Antiqua Trial", serif', fontWeight: 900, fontSize: 24, textAlign: 'right', zIndex: 3,
        }),
        paragraph({
          x: 28, y: 57, width: 44, height: 3.5,
          role: 'scholar-latin', text: 'Dr. Nayef Bin Nahar · Director of Ibn Khaldon Center',
          color: '#54504D', fontFamily: '"Inter", sans-serif', fontSize: 12, textAlign: 'right', zIndex: 3,
        }),
        // Stamp Footer
        paragraph({
          x: 28, y: 92, width: 44, height: 3,
          text: 'CRAFTED BY QABAS 2026', color: '#9E2A2B', fontFamily: '"Inter", sans-serif', fontSize: 11, letterSpacing: 2, textAlign: 'left', zIndex: 2,
        }),
        // Right Scholar Portrait
        imageSlot({
          x: 74, y: 58, width: 50, height: 75,
          role: 'portrait', src: '/api/photos/file/dr-nayef-default',
          shadow: true, fadeMask: false, zIndex: 4,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 18. PODCAST CIRCLE (Layout C - Halo Badge & Video Split)
  {
    id: 'podcast-circle',
    name: 'Podcast Circle',
    refId: 'C',
    description: 'Portrait layout with prominent halo circle behind scholar cutout and a podcast still image slot across the bottom.',
    defaultFormat: 'feed',
    autoStack: false, // the portrait sits in its halo over the bottom band
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#FFFFFF', ink: '#1A1918', accent: '#8E1B1B', muted: '#54504D', panel: '#FAF7F0', highlight: '#FFF38C' },
    buildElements: (_f) => {
      return [
        // Category / Podcast Badge
        paragraph({
          x: 50, y: 6, width: 80, height: 3.5,
          role: 'category', text: 'حِوَارَاتٌ فِكْرِيَّةٌ • بَوْدْكَاسْت', color: '#8E1B1B',
          fontFamily: '"thmanyah serif text", serif', fontSize: 15, textAlign: 'center', zIndex: 3,
        }),
        // Top Quote
        paragraph({
          x: 50, y: 17, width: 82, height: 14,
          role: 'quote', text: '«الحريةُ ليست غايةً بذاتها، بل هي ==وسيلةٌ لتحقيق العدل== وإعمار الأرض بالحق والإنصاف.»',
          color: '#1A1918', fontFamily: '"PanoramaNaskh", "Arsenica Arabic Antiqua Trial", serif', fontSize: 32, lineHeight: 1.5, textAlign: 'center', highlightColor: '#FFF38C', zIndex: 3,
        }),
        // Translation
        paragraph({
          x: 50, y: 26.5, width: 80, height: 5,
          role: 'translation', text: '"Freedom is not an end in itself; rather it is a means to achieve justice and cultivate the earth in truth."',
          color: '#54504D', fontFamily: '"Georgia", serif', fontStyle: 'italic', fontSize: 15, textAlign: 'center', zIndex: 3,
        }),
        // Scholar Name
        paragraph({
          x: 50, y: 32.5, width: 80, height: 3.5,
          role: 'scholar', text: 'د. نايف بن نهار', color: '#1A1918',
          fontFamily: '"Asal Arabic ITF", "Arsenica Arabic Antiqua Trial", serif', fontWeight: 900, fontSize: 22, textAlign: 'center', zIndex: 3,
        }),
        // Lower Podcast Still Slot (Video Frame)
        imageSlot({
          x: 50, y: 76, width: 100, height: 42,
          role: 'band', src: '', fit: 'cover', fadeMask: false, zIndex: 2,
        }),
        // Scholar Cutout with Large Terracotta Halo
        imageSlot({
          x: 50, y: 62, width: 66, height: 52,
          role: 'portrait', src: '/api/photos/file/dr-nayef-default',
          halo: true, haloColor: '#DCA59C', haloSize: 85, haloY: 40, shadow: true, fadeMask: false, zIndex: 5,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 19. SCHOLAR CARD (Layout D - Compact Header Avatar)
  {
    id: 'scholar-card',
    name: 'Scholar Card',
    refId: 'D',
    description: 'Centered card with a round circular scholar avatar at top, scholar name & Latin subtitle, diamond hairline, and prominent quote.',
    defaultFormat: 'square',
    defaultTextureId: 'laid-paper',
    palette: { paper: '#FAF8F3', ink: '#1C1A18', accent: '#8E1B1B', muted: '#7D756C', panel: '#F1ECE2', highlight: '#FFF38C' },
    buildElements: (_f) => {
      return [
        // Circular Avatar at Top
        imageSlot({
          x: 50, y: 14, width: 18, height: 18, borderRadius: 50,
          role: 'portrait', src: '/api/photos/file/al-tarefe-default',
          shadow: true, fadeMask: false, zIndex: 3,
        }),
        // Scholar Name & Latin Subtitle
        paragraph({
          x: 50, y: 26, width: 70, height: 4,
          role: 'scholar', text: 'الشيخ عبد العزيز الطريفي', color: '#1C1A18',
          fontFamily: '"Asal Arabic ITF", "Arsenica Arabic Antiqua Trial", serif', fontWeight: 900, fontSize: 24, textAlign: 'center', zIndex: 3,
        }),
        paragraph({
          x: 50, y: 29.5, width: 70, height: 3,
          role: 'scholar-latin', text: 'SHEIKH ABDULAZIZ AL-TAREFE', color: '#7D756C',
          fontFamily: '"Inter", sans-serif', fontSize: 11, letterSpacing: 3, textAlign: 'center', zIndex: 3,
        }),
        // Diamond Hairline
        paragraph({
          x: 50, y: 33, width: 60, height: 2.5,
          role: 'divider', text: '—— • ——', color: '#8E1B1B', fontFamily: '"Inter", sans-serif', fontSize: 14, textAlign: 'center', zIndex: 3,
        }),
        // Centered Quote
        paragraph({
          x: 50, y: 52, width: 80, height: 22,
          role: 'quote', text: '«الخَيْرُ كَالمَاءِ يَجِبُ تَكْرَارُهُ وَلَوْ كَانَ مَعْرُوفاً، ==فَالقُلُوبُ تَتَأَثَّرُ بِتَكْرَارِ الشَّرِّ عَلَيْهَا==، وَذِكْرُ الخَيْرِ يَغْسِلُ شَرَّهَا وَيُلَيِّنُ قَسْوَتَهَا.»',
          color: '#1C1A18', fontFamily: '"PanoramaNaskh", "Arsenica Arabic Antiqua Trial", serif',
          fontSize: 36, lineHeight: 1.6, textAlign: 'center', highlightColor: '#FFF38C', zIndex: 3,
        }),
        // Translation
        paragraph({
          x: 50, y: 70, width: 78, height: 8,
          role: 'translation', text: '"Goodness is like water; it must be repeated even if known. Hearts are influenced by repeated evil, and the reminder of good cleanses their malice."',
          color: '#7D756C', fontFamily: '"Georgia", serif', fontStyle: 'italic', fontSize: 16, textAlign: 'center', lineHeight: 1.35, zIndex: 3,
        }),
        // Source
        paragraph({
          x: 50, y: 84, width: 60, height: 3.5,
          role: 'source', text: '«الفصل بين النفس والعقل»', color: '#7D756C',
          fontFamily: '"thmanyah serif text", serif', fontSize: 15, textAlign: 'center', zIndex: 3,
        }),
        // Footer Brand
        paragraph({
          x: 50, y: 93, width: 40, height: 3,
          text: '@QAB.ASA', color: '#7D756C', fontFamily: '"Inter", sans-serif', fontSize: 12, letterSpacing: 4, textAlign: 'center', zIndex: 3,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 20. CINEMATIC MIDNIGHT (3hutf / Midnight Study Benchmark)
  {
    id: 'cinematic-midnight',
    name: 'Cinematic Midnight (3hutf)',
    refId: '20',
    description: 'Deep obsidian study atmosphere, top Qabas watermark, golden series pill, pure white calligraphy with ambient shadow, warm gold poet divider.',
    defaultFormat: 'feed',
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#0E1016', ink: '#FFFFFF', accent: '#D4AF73', muted: '#A0A5B0', panel: '#151922', highlight: '#2D2818' },
    buildElements: (_f) => {
      const gold = '#D4AF73';
      return [
        // Top watermark brand
        logo({ x: 86, y: 6, text: BRAND, color: '#FFFFFF', fontFamily: '"thmanyah serif display", serif', fontSize: 26, zIndex: 2 }),
        // Top series pill
        paragraph({
          x: 20, y: 6, width: 34, height: 3.5,
          text: 'رَوَائِعُ القَرِيضِ', color: gold, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 13, textAlign: 'left', zIndex: 2,
        }),
        // Topic header
        paragraph({
          x: 50, y: 32, width: 60, height: 4.5,
          role: 'theme', text: 'رِثَـاءُ ابْنِهِ مُحَمَّد', color: gold, fontFamily: '"thmanyah serif display", serif', fontSize: 22, textAlign: 'center', zIndex: 3,
        }),
        // Gold hairline divider
        rule({ x: 50, y: 36, width: 22, height: 0.2, color: gold, thickness: 1, zIndex: 2 }),
        // Main verse in pure white calligraphy
        verse({
          x: 50, y: 52, width: 84, height: 26,
          role: 'quote', text: `${SADR}\n${AJUZ}`, color: '#FFFFFF', fontFamily: '"NT Panorama Naskh", serif', fontSize: 58, lineHeight: 1.9, zIndex: 4,
          shadow: true,
        }),
        // Poet attribution
        paragraph({
          x: 50, y: 72, width: 50, height: 4,
          role: 'poet', text: '— ابْنُ الرُّومِيّ —', color: gold, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 22, textAlign: 'center', zIndex: 3,
        }),
        // Bottom identity footer
        footer({
          x: 50, y: 94, text: 'دِيوَانُ قَبَس • أَدَبٌ وَشِعْرٌ عَرَبِيّ', color: '#A0A5B0', fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 11, zIndex: 2,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 21. LUXURY EDITORIAL PARCHMENT (Style 1 Benchmark)
  {
    id: 'luxury-parchment',
    name: 'Luxury Editorial Parchment',
    refId: '21',
    description: 'Two-tone parchment ivory with warm sand lower band, terracotta brand header, quotation mark, Milan verse, classical diamond divider.',
    defaultFormat: 'feed',
    defaultTextureId: 'laid-paper',
    palette: { paper: '#FBF9F4', ink: '#1A1817', accent: '#AF3C29', muted: '#787369', panel: '#F3E8C8', highlight: '#EADFC6' },
    buildElements: (_f) => {
      const terracotta = '#AF3C29';
      const gold = '#D4AF73';
      return [
        // Lower sand background band
        paragraph({
          x: 50, y: 91, width: 100, height: 18,
          text: '', color: '#1A1817', boxed: true, boxBg: '#F3E8C8', zIndex: 1,
        }),
        // Gold separating line
        rule({ x: 50, y: 82, width: 100, height: 0.3, color: gold, thickness: 1.5, zIndex: 2 }),
        // Top brand logo
        logo({ x: 88, y: 6, text: BRAND, color: terracotta, fontFamily: '"thmanyah serif display", serif', fontSize: 26, zIndex: 3 }),
        // Top series badge
        paragraph({
          x: 24, y: 6, width: 44, height: 3.5,
          text: 'دِيوَانُ العَرَبِ • رَوَائِعُ الشِّعْر', color: '#787369', fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 12, textAlign: 'left', zIndex: 3,
        }),
        // Header separator hairline
        rule({ x: 50, y: 9.5, width: 88, height: 0.2, color: '#E1DAD0', thickness: 1, zIndex: 2 }),
        // Topic badge
        paragraph({
          x: 50, y: 26, width: 70, height: 4,
          role: 'theme', text: 'فِي تَشْرِيحِ الفَقْدِ وَأَلَمِ الرَّحِيل', color: terracotta, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 17, textAlign: 'center', zIndex: 3,
        }),
        // Main verse in Milan / Panorama
        verse({
          x: 50, y: 48, width: 84, height: 26,
          role: 'quote', text: `${SADR}\n${AJUZ}`, color: '#1A1817', fontFamily: '"Milan Display", serif', fontSize: 54, lineHeight: 1.85, zIndex: 3,
        }),
        // Diamond divider
        paragraph({
          x: 50, y: 68, width: 30, height: 3,
          role: 'ornament', text: '—  •  —', color: gold, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 16, textAlign: 'center', zIndex: 3,
        }),
        // Lower zone: poet attribution
        paragraph({
          x: 50, y: 87, width: 60, height: 4,
          role: 'poet', text: '— ابْنُ الرُّومِيّ —', color: terracotta, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 18, textAlign: 'center', zIndex: 3,
        }),
        // Lower zone: context line
        paragraph({
          x: 50, y: 93, width: 80, height: 3.5,
          role: 'meta', text: 'رِثَاءُ ابْنِهِ مُحَمَّد • بَغْدَاد، ٢٨٣ هـ', color: '#787369', fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 12, textAlign: 'center', zIndex: 3,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 22. CAROUSEL COVER (Unified Biocomputing & Qabas Intro)
  {
    id: 'carousel-cover',
    name: 'Carousel Master Cover',
    refId: '22',
    description: 'Unified multi-slide cover: Chapter index header, outer hairline frame, bold headline in Asal, subtitle, coordinates and gold monogram seal.',
    defaultFormat: 'feed',
    defaultTextureId: 'stone-paper',
    palette: { paper: '#0E1015', ink: '#F5F2EB', accent: '#D4AF73', muted: '#969187', panel: '#1D212A' },
    buildElements: (_f) => {
      const gold = '#D4AF73';
      const ink = '#F5F2EB';
      return [
        // Outer hairline frame
        rule({ x: 50, y: 3.5, width: 92, height: 0.2, color: '#414652', thickness: 1, zIndex: 1 }),
        rule({ x: 50, y: 96.5, width: 92, height: 0.2, color: '#414652', thickness: 1, zIndex: 1 }),
        // Chapter Monospace Index
        paragraph({
          x: 50, y: 6.5, width: 80, height: 3.5,
          role: 'counter-label', text: '[ 01 / 10 ]  •  BIOCOMPUTING & CREATION', color: gold,
          fontFamily: '"DejaVu Sans Mono", monospace', fontSize: 11, letterSpacing: 2, textAlign: 'center', zIndex: 2,
        }),
        // Hero visual image frame
        imageSlot({
          x: 50, y: 38, width: 78, height: 34,
          src: '/api/photos/file/al-tarefe-default', fit: 'cover', borderRadius: 4, boxRadius: 4, zIndex: 2,
          boxBorder: '#414652', halo: true, haloColor: gold, haloSize: 180,
        }),
        // Main Headline
        headline({
          x: 50, y: 64, width: 84, height: 10,
          role: 'heading', text: 'حَاسُوبٌ مِنْ خَلَايَا بَشَرِيَّةٍ حَيَّة!', color: ink,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 34, textAlign: 'center', zIndex: 3,
        }),
        // Subtitle
        paragraph({
          x: 50, y: 74, width: 80, height: 6,
          role: 'body', text: 'بَيْنَ إِعْجَازِ الخَلْقِ.. وَأَوْهَامِ الوَعْيِ الآلِيّ', color: '#B5AFA4',
          fontFamily: '"NT Panorama Naskh", serif', fontSize: 20, textAlign: 'center', zIndex: 3,
        }),
        // Coordinates and metadata
        paragraph({
          x: 50, y: 86, width: 70, height: 3.5,
          role: 'location-label', text: '[ 1448 AH — MELBOURNE ]   37.8136° S, 144.9631° E', color: '#969187',
          fontFamily: '"DejaVu Sans Mono", monospace', fontSize: 9.5, textAlign: 'center', zIndex: 2,
        }),
        // Debossed gold monogram seal
        seal({ x: 12, y: 92, width: 8, height: 8, fontSize: 16, text: 'ق', color: gold, ringColor: '#414652', zIndex: 3 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 23. GRID PAPER STUDENT (Style C Benchmark)
  {
    id: 'grid-paper-student',
    name: 'Grid Paper Student (دفتر الطالب)',
    refId: 'C',
    description: '5mm math graph paper, grey narrator pill badge, dual-tone black & crimson paragraphs, student photo at bottom right, source citation on left.',
    defaultFormat: 'feed',
    defaultTextureId: 'notebook-grid',
    palette: { paper: '#F4F3EF', ink: '#1A1A1A', accent: '#8B2E2E', muted: '#7B8494', panel: '#EAE8E1' },
    buildElements: (_f) => {
      const crimson = '#8B2E2E';
      const ink = '#1A1A1A';
      return [
        // Narrator pill badge
        paragraph({
          x: 65, y: 15, width: 50, height: 4,
          text: 'قال أبو هريرة -رضي الله عنه-:', color: crimson,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 15, textAlign: 'right',
          boxed: true, boxBg: '#E8E5DD', boxRadius: 4, zIndex: 2,
        }),
        // First paragraph (Charcoal Black)
        paragraph({
          x: 50, y: 28, width: 84, height: 16,
          text: 'ان البيت ليتسع على أهله وتحضره الملائكة وتهجره الشياطين ويكثر خيره ان يقرأ فيه القرآن.',
          color: ink, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 22, lineHeight: 1.6, textAlign: 'right', zIndex: 3,
        }),
        // Second paragraph (Crimson Contrast)
        paragraph({
          x: 50, y: 46, width: 84, height: 16,
          text: 'وان البيت ليضيق على أهله وتهجره الملائكة وتحضره الشياطين ويقل خيره ان لا يقرأ فيه القرآن.',
          color: crimson, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 22, lineHeight: 1.6, textAlign: 'right', zIndex: 3,
        }),
        // Source reference on bottom left
        paragraph({
          x: 24, y: 62, width: 34, height: 3.5,
          text: 'سنن الدارمي', color: '#6A7280',
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 14, textAlign: 'left', zIndex: 3,
        }),
        // Quran reader illustration/cutout at bottom right
        imageSlot({
          x: 65, y: 80, width: 55, height: 36,
          src: '/api/photos/file/al-tarefe-default', fit: 'contain', zIndex: 2,
          fadeMask: false, shadow: true,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 24. HADITH INFOGRAPHIC (Style D Benchmark)
  {
    id: 'hadith-infographic',
    name: 'Hadith Infographic (إنفوجرافيك الحديث)',
    refId: 'D',
    description: 'Clean ivory canvas, wine-red prophet header, accent Hadith phrasing, English translation, multi-diamond metadata strip, pagination counter.',
    defaultFormat: 'feed',
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#FAF7F0', ink: '#181614', accent: '#7C2836', muted: '#736E69', highlight: '#F5E6E8' },
    buildElements: (_f) => {
      const wine = '#7C2836';
      const ink = '#181614';
      return [
        // Prophet title
        paragraph({
          x: 60, y: 14, width: 60, height: 4.5,
          text: 'قال رسول الله ﷺ :', color: wine,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 22, textAlign: 'right', zIndex: 3,
        }),
        // Hadith body with accent phrasing
        paragraph({
          x: 50, y: 22, width: 84, height: 8,
          text: 'ما أَسفَلَ مِنَ الكَعبَينِ مِنَ الإِزارِ ==ففي النَّارِ==.',
          color: ink, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 24, textAlign: 'center', zIndex: 3,
        }),
        // English Translation
        paragraph({
          x: 50, y: 30, width: 84, height: 6,
          text: 'The Prophet ﷺ said, "The part of an Izar which hangs below the ankles is in the Fire."',
          color: '#5A544E', fontFamily: '"Georgia", serif', fontSize: 12.5, textAlign: 'center', zIndex: 3,
        }),
        // Multi-diamond metadata strip
        paragraph({
          x: 50, y: 38, width: 88, height: 3.5,
          text: 'الـراوي : أبو هريرة  ✦  المـصدر : صحيح البخاري  ✦  الرقم : 5787',
          color: '#736E69', fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 11, textAlign: 'center', zIndex: 2,
        }),
        // Center illustration frame with labeled badges
        imageSlot({
          x: 50, y: 68, width: 70, height: 48,
          src: '/api/photos/file/al-tarefe-default', fit: 'contain', zIndex: 2,
          fadeMask: false, shadow: true,
        }),
        // Page counter
        counter({
          x: 90, y: 94, text: '14 / 48', color: wine, fontSize: 11, zIndex: 2,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 25. STUCCO WALL CHALK (Style E Benchmark)
  {
    id: 'stucco-chalk',
    name: 'Stucco Wall Chalk (جدارية الجص)',
    refId: 'E',
    description: 'Textured stucco plaster canvas, indigo navy & rust coral chalk typography, center social handle, centered gold bisht scholar cutout.',
    defaultFormat: 'feed',
    autoStack: false, // the name is pinned beside the cutout
    defaultTextureId: 'stucco-plaster',
    palette: { paper: '#EAECEF', ink: '#2B4C6F', accent: '#C84B31', muted: '#6F7B8C', highlight: '#FBE8E4' },
    buildElements: (_f) => {
      const navy = '#2B4C6F';
      const rust = '#C84B31';
      return [
        // Upper headline in navy chalk
        paragraph({
          x: 50, y: 12, width: 88, height: 8,
          text: 'الانتصار للنفس قد يجعل المظلوم ظالماً', color: navy,
          fontFamily: '"thmanyah serif display", serif', fontSize: 26, textAlign: 'center', zIndex: 3,
        }),
        // Central Hadith narration in rust coral chalk
        paragraph({
          x: 50, y: 26, width: 88, height: 16,
          text: 'ففي الأثر: (لا يزال المظلوم يشتم الظالم وينتقصه حتى يستوفي حقه، ويكون للظالم الفضل عليه)',
          color: rust, fontFamily: '"thmanyah serif display", serif', fontSize: 22, lineHeight: 1.6, textAlign: 'center', zIndex: 3,
        }),
        // Social pill handle
        paragraph({
          x: 50, y: 40, width: 40, height: 3,
          text: 'EqtibasClub', color: navy,
          fontFamily: '"Inter", sans-serif', fontSize: 11, letterSpacing: 2, textAlign: 'center', zIndex: 3,
        }),
        // Scholar cutout in center bottom
        imageSlot({
          x: 50, y: 72, width: 78, height: 50,
          src: '/api/photos/file/al-tarefe-default', fit: 'contain', zIndex: 2,
          fadeMask: false, shadow: true,
        }),
        // Scholar title on the left
        paragraph({
          x: 20, y: 62, width: 30, height: 10,
          text: 'العلامة المحدث\nعبد العزيز الطريفي\nفك الله أسره', color: navy,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 12, lineHeight: 1.4, textAlign: 'left', zIndex: 3,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 26. TORN PARCHMENT CYAN (Style F Benchmark)
  {
    id: 'torn-parchment-cyan',
    name: 'Torn Parchment Cyan Aura (الرق الممزق والهالة السماوية)',
    refId: 'F',
    description: 'Luminous cyan aura background, floating weathered parchment sheet, scholar halo cutout, teal opening clause, bracketed Quranic verses.',
    defaultFormat: 'feed',
    defaultTextureId: 'aged-parchment',
    palette: { paper: '#88D9E6', ink: '#1F2937', accent: '#0E7490', muted: '#64748B', panel: '#FAFDFD', highlight: '#CFFAFE' },
    buildElements: (_f) => {
      const teal = '#0E7490';
      const ink = '#1F2937';
      return [
        // Floating Parchment Sheet Container Box
        paragraph({
          x: 50, y: 50, width: 84, height: 86,
          text: '', color: ink, boxed: true, boxBg: '#FAFDFD', boxBorder: '#E2E8F0', boxRadius: 6, zIndex: 1,
        }),
        // Scholar Cutout with Cyan Circle Halo
        imageSlot({
          x: 50, y: 24, width: 44, height: 30,
          src: '/api/photos/file/al-tarefe-default', fit: 'contain', zIndex: 2,
          halo: true, haloColor: '#BAE6FD', haloSize: 160,
        }),
        // Top right publisher logo mark
        logo({ x: 78, y: 14, text: 'قَـبَـس', color: teal, fontFamily: '"thmanyah serif display", serif', fontSize: 18, zIndex: 3 }),
        // Opening clause in teal
        paragraph({
          x: 50, y: 44, width: 74, height: 4,
          text: 'غَـين (غـزة) المبـين: لا يُذهِبه إلا عين (عِـزّة)', color: teal,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 16, textAlign: 'center', zIndex: 3,
        }),
        // Quote Body with Quranic Verses
        paragraph({
          x: 50, y: 60, width: 74, height: 22,
          text: 'تصديقًا لوعد الله في قوله: ﴿ولن يجعل الله للكافرين على المؤمنين سبيلا﴾؛ فحققوا إيمانكم تُنصروا، وأقيموا دينكم تظفروا.',
          color: ink, fontFamily: '"NT Panorama Naskh", serif', fontSize: 18, lineHeight: 1.8, textAlign: 'center', zIndex: 3,
        }),
        // Scholar Attribution & Date
        paragraph({
          x: 50, y: 82, width: 60, height: 4,
          text: 'الشيخ عبد العزيز الطريفي\nالثلاثاء ٩ صفر ١٤٤٦', color: '#64748B',
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 11, lineHeight: 1.4, textAlign: 'center', zIndex: 3,
        }),
        // Social strip at bottom of canvas
        footer({
          x: 50, y: 96, text: '@QAB.ASA', color: '#FFFFFF', fontFamily: '"Inter", sans-serif', fontSize: 11, zIndex: 2,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 27. VINTAGE SCRAPBOOK (Style G Benchmark)
  {
    id: 'vintage-scrapbook',
    name: 'Vintage Collage Scrapbook (قصاصات عتيقة)',
    refId: 'G',
    description: 'Aged craft paper, vintage French carte postale collage, author portrait with warm amber halo, terracotta 3D quote glyph, pinned note card.',
    defaultFormat: 'feed',
    autoStack: false, // a collage of pinned, overlapping pieces
    defaultTextureId: 'laid-paper',
    palette: { paper: '#E4DDD2', ink: '#1A1816', accent: '#D97736', muted: '#7C7469', panel: '#F5F2EB', highlight: '#FDE8D7' },
    buildElements: (_f) => {
      const orange = '#D97736';
      const ink = '#1A1816';
      return [
        // Top Left Arabic Calligraphic Logo
        logo({ x: 86, y: 8, text: 'الأقوال', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 24, zIndex: 2 }),
        // Background postcard stamp / envelope frame
        paragraph({
          x: 50, y: 34, width: 84, height: 40,
          text: 'CARTE POSTALE', color: '#B5ABA0', boxed: true, boxBg: '#EDE8DF', boxBorder: '#D8CFBF',
          fontFamily: '"Inter", sans-serif', fontSize: 10, letterSpacing: 6, textAlign: 'center', zIndex: 1,
        }),
        // Author portrait in center with warm amber halo
        imageSlot({
          x: 50, y: 32, width: 48, height: 34,
          src: '/api/photos/file/al-tarefe-default', fit: 'contain', zIndex: 2,
          halo: true, haloColor: '#F59E0B', haloSize: 170, shadow: true,
        }),
        // Author pinned name pill
        paragraph({
          x: 50, y: 50, width: 38, height: 4,
          text: 'محمود درويش', color: '#5C381E', boxed: true, boxBg: '#FAF7F2', boxBorder: '#E0D8C8', boxRadius: 3,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 15, textAlign: 'center', zIndex: 4,
        }),
        // 3D Quotation Glyph
        paragraph({
          x: 82, y: 54, width: 14, height: 6,
          text: '”', color: orange, fontFamily: '"thmanyah serif display", serif', fontSize: 50, textAlign: 'center', zIndex: 3,
        }),
        // Pinned Note Card with Dark Bold Quote
        paragraph({
          x: 50, y: 76, width: 84, height: 26,
          text: 'هناك من يرى الحب حياة، وهناك من يراه كذبة، كلاهما صادق فالأول التقى بروحه، والثاني فقدها.',
          color: ink, boxed: true, boxBg: '#FAF8F5', boxBorder: '#DDD5C7', boxRadius: 4,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 20, lineHeight: 1.7, textAlign: 'center', zIndex: 3,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 28. MUSTARD POP-ART (Style H Benchmark)
  {
    id: 'mustard-popart',
    name: 'Mustard Pop-Art Cutout (خردلي معاصر)',
    refId: 'H',
    description: 'High-energy mustard gold paper, monochrome portrait with yellow paint splash highlights, torn spiral notebook note with binder holes, solid mustard highlight bars.',
    defaultFormat: 'feed',
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#F0B90B', ink: '#121110', accent: '#D97706', muted: '#6B5712', panel: '#F8F6EB', highlight: '#FDE047' },
    buildElements: (_f) => {
      const ink = '#121110';
      return [
        // Monochrome portrait on left side
        imageSlot({
          x: 28, y: 55, width: 50, height: 65,
          src: '/api/photos/file/al-tarefe-default', fit: 'contain', zIndex: 2,
          fadeMask: false, shadow: true,
        }),
        // Torn notebook paper card on right side
        paragraph({
          x: 68, y: 44, width: 54, height: 58,
          text: '', color: ink, boxed: true, boxBg: '#F8F6EB', boxBorder: '#E5DFCA', boxRadius: 4, zIndex: 1,
        }),
        // Giant quotation glyph top right
        paragraph({
          x: 88, y: 12, width: 14, height: 8,
          text: '”', color: '#1A1816', fontFamily: '"thmanyah serif display", serif', fontSize: 60, textAlign: 'center', zIndex: 3,
        }),
        // Display Quote with solid mustard highlight boxes
        paragraph({
          x: 68, y: 42, width: 48, height: 44,
          text: '==العزلة زاوية==\nصغيرة يقف\n==فيها المرء==\n==أمام عقله.==',
          color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 28, lineHeight: 1.5, textAlign: 'center', zIndex: 3,
        }),
        // Yellow quote glyph at bottom left of card
        paragraph({
          x: 48, y: 72, width: 10, height: 6,
          text: '“', color: '#F0B90B', fontFamily: '"thmanyah serif display", serif', fontSize: 40, textAlign: 'center', zIndex: 3,
        }),
        // Author attribution bottom right
        paragraph({
          x: 75, y: 88, width: 40, height: 4,
          text: '- دستويفسكي.', color: '#1A1816',
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 16, textAlign: 'right', zIndex: 2,
        }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 29. NIGHT ARCHIVE (launch pack, branding_and_logos/render_qabas_launch_pack.py)
  // Numbers copied from the script (1080×1350): frame inset 52px, corner ticks ±12px,
  // header/footer hairlines at 124px / 1230px, labels at x 80px / right edge 1000px.
  {
    id: 'night-archive',
    name: 'Night Archive',
    keepsOwnLook: true,
    refId: 'LP',
    description: 'Blurred study-room photo under a dark veil, thin frame with gold corner ticks, spaced mono labels, ivory bayt with tashkeel, theme line, round ق seal, place/date and poet at the bottom.',
    defaultFormat: 'feed',
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#0E1015', ink: '#F5F2EB', accent: '#D4AF73', muted: '#969187', panel: '#101218' },
    buildElements: (_f) => {
      const ink = '#F5F2EB', gold = '#D4AF73', muted = '#969187';
      const frame = '#414652', subtle = '#2D303A';
      const mono = '"DejaVu Sans Mono", monospace';
      const L = 4.815, R = 95.185, T = 3.852, B = 96.148; // frame corners (52px inset)
      const ticks: AnyElement[] = [];
      for (const [x, y] of [[L, T], [R, T], [L, B], [R, B]]) {
        ticks.push(rule({ x, y, width: 2.22, height: 0.3, color: gold, thickness: 1, opacity: 0.86, zIndex: 2 }));
        ticks.push(rule({ x, y, width: 2.22, height: 0.3, color: gold, thickness: 1, opacity: 0.86, rotation: 90, zIndex: 2 }));
      }
      return [
        imageSlot({
          x: 50, y: 50, width: 100, height: 100, role: 'background', src: '/api/photos/file/study-night',
          fit: 'cover', fadeMask: false, blur: 22, darken: 83, darkenColor: '#0C0E13', zIndex: 0,
        }),
        paragraph({ x: 50, y: 50, width: 90.37, height: 92.3, role: 'frame', text: '', boxed: true, boxBg: 'transparent', boxBorder: `1px solid ${frame}`, boxRadius: 0, zIndex: 1 }),
        ...ticks,
        label({ x: 7.41, y: 7.05, width: 50, height: 2.2, role: 'counter-label', text: '[ 01 / 05 ]\u00A0\u00A0•\u00A0\u00A0IBN AL-RUMI', color: muted, fontFamily: mono, fontSize: 19, letterSpacing: 0, fontWeight: 400, textAlign: 'left', opacity: 0.9, zIndex: 3 }),
        logo({ x: 92.59, y: 7.0, width: 9, height: 3, role: 'brand', text: BRAND, color: gold, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 22, fontWeight: 700, letterSpacing: 0, textAlign: 'right', zIndex: 3 }),
        label({ x: 85.4, y: 7.0, width: 10, height: 2.2, role: 'brand', text: 'QABAS', color: ink, fontFamily: '"DejaVu Sans", sans-serif', fontSize: 18, letterSpacing: 0.5, fontWeight: 400, textAlign: 'right', opacity: 0.9, zIndex: 3 }),
        rule({ x: 50, y: 9.19, width: 86.67, height: 0.3, color: subtle, thickness: 1, opacity: 0.63, zIndex: 2 }),
        verse({
          x: 50, y: 42.2, width: 80.2, height: 24, role: 'quote',
          text: 'طَوَاهُ الرَّدَى عَنِّي فَأَضْحَى مَزَارُهُ\nبَعِيداً عَلَى قُرْبٍ قَرِيباً عَلَى بُعْدِ',
          color: ink, fontFamily: '"NT Panorama Naskh", serif', fontSize: 72, lineHeight: 2.08, shadow: true, zIndex: 4,
        }),
        paragraph({ x: 50, y: 57.4, width: 80, height: 3.4, role: 'theme', text: 'رِثَاءُ ابْنِهِ مُحَمَّدٍ • تَشْرِيحُ الفَقْدِ وَأَلَمُ الفِرَاق', color: muted, fontFamily: '"thmanyah sans", sans-serif', fontSize: 23, fontWeight: 500, textAlign: 'center', lineHeight: 1.4, opacity: 0.9, zIndex: 3 }),
        seal({ x: 50, y: 62.4, width: 7.04, height: 5.63, text: 'ق', fontFamily: '"thmanyah serif display", serif', fontSize: 46, color: gold, ringColor: '#2E323E', background: '#101218', zIndex: 3 }),
        label({ x: 50, y: 66.7, width: 40, height: 1.8, role: 'seal-caption', text: 'AUTHENTIC ARABIC LITERATURE', color: muted, fontFamily: mono, fontSize: 13, letterSpacing: 0, fontWeight: 400, opacity: 0.67, zIndex: 3 }),
        rule({ x: 50, y: 91.11, width: 86.67, height: 0.3, color: subtle, thickness: 1, opacity: 0.63, zIndex: 2 }),
        label({ x: 7.41, y: 93.75, width: 55, height: 2.2, role: 'location-label', text: '[ 283 AH — BAGHDAD ]\u00A0\u00A0\u00A033.3152° N, 44.3661° E', color: muted, fontFamily: mono, fontSize: 19, letterSpacing: 0, fontWeight: 400, textAlign: 'left', opacity: 0.86, zIndex: 3 }),
        paragraph({ x: 92.59, y: 93.75, width: 30, height: 3, role: 'poet', text: '— ابْنُ الرُّومِيّ', color: ink, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 22, fontWeight: 700, textAlign: 'right', lineHeight: 1.3, zIndex: 3 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 29b. NIGHT ARCHIVE · PAPER (the light version of the launch pack, from Omar's screenshot 2026-10-03)
  // Same frame / label / seal geometry as Night Archive; cream paper instead of the photo, garnet accents,
  // «…» around the bayt, a garnet diamond under it, "QABAS ◆ قَبَس" and "poet • diwan" at the bottom.
  {
    id: 'night-archive-paper',
    name: 'Night Archive · Paper',
    keepsOwnLook: true,
    refId: 'LP-light',
    description: 'The launch-pack layout on cream paper: thin frame with garnet corner ticks, spaced mono labels, «bayt» in ink with tashkeel, garnet diamond, theme line, round ق seal, place/date and poet • diwan at the bottom.',
    defaultFormat: 'feed',
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#F4EEE2', ink: '#1C1A17', accent: '#8E1B1B', muted: '#6F685E', panel: '#EDE5D4' },
    buildElements: (_f) => {
      const ink = '#1C1A17', red = '#8E1B1B', muted = '#6F685E';
      const frame = '#CFC4B0', subtle = '#DDD3C1';
      const mono = '"DejaVu Sans Mono", monospace';
      const L = 4.815, R = 95.185, T = 3.852, B = 96.148; // frame corners (52px inset), as Night Archive
      const QR = 87.5, QL = 12.5; // » / « marks just OUTSIDE the bayt box (16–84%): auto-fit keeps any bayt inside it, so they never collide (RTL mirrors them, so « is written on the right)
      const ticks: AnyElement[] = [];
      for (const [x, y] of [[L, T], [R, T], [L, B], [R, B]]) {
        ticks.push(rule({ x, y, width: 2.22, height: 0.3, color: red, thickness: 1, opacity: 0.8, zIndex: 2 }));
        ticks.push(rule({ x, y, width: 2.22, height: 0.3, color: red, thickness: 1, opacity: 0.8, rotation: 90, zIndex: 2 }));
      }
      return [
        paragraph({ x: 50, y: 50, width: 90.37, height: 92.3, role: 'frame', text: '', boxed: true, boxBg: 'transparent', boxBorder: `1px solid ${frame}`, boxRadius: 0, zIndex: 1 }),
        ...ticks,
        label({ x: 7.41, y: 7.05, width: 50, height: 2.2, role: 'counter-label', text: '[ 01 / 05 ]  •  IBN AL-RUMI', color: muted, fontFamily: mono, fontSize: 19, letterSpacing: 0, fontWeight: 400, textAlign: 'left', zIndex: 3 }),
        logo({ x: 92.59, y: 7.0, width: 9, height: 3, role: 'brand', text: BRAND, color: red, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 22, fontWeight: 700, letterSpacing: 0, textAlign: 'right', zIndex: 3 }),
        label({ x: 84.1, y: 7.0, width: 12, height: 2.2, role: 'brand', text: 'QABAS  ◆', color: ink, fontFamily: '"DejaVu Sans", sans-serif', fontSize: 18, letterSpacing: 0.5, fontWeight: 400, textAlign: 'right', zIndex: 3 }),
        rule({ x: 50, y: 9.19, width: 86.67, height: 0.3, color: subtle, thickness: 1, zIndex: 2 }),
        verse({
          x: 50, y: 42.2, width: 68, height: 24, role: 'quote',
          text: 'طَوَاهُ الرَّدَى عَنِّي فَأَضْحَى مَزَارُهُ\nبَعِيداً عَلَى قُرْبٍ قَرِيباً عَلَى بُعْدِ',
          color: ink, fontFamily: '"NT Panorama Naskh", serif', fontSize: 72, lineHeight: 2.08, zIndex: 4,
        }),
        // «…» are separate marks: Panorama Naskh has no guillemets (QA would block the export).
        label({ x: QR, y: 36.4, width: 5, height: 4, role: 'ornament', text: '\u00AB', color: red, fontFamily: '"thmanyah serif display", serif', fontSize: 84, letterSpacing: 0, fontWeight: 400, zIndex: 4 }),
        label({ x: QL, y: 47.6, width: 5, height: 4, role: 'ornament', text: '\u00BB', color: red, fontFamily: '"thmanyah serif display", serif', fontSize: 84, letterSpacing: 0, fontWeight: 400, zIndex: 4 }),
        label({ x: 50, y: 53.6, width: 6, height: 2, role: 'ornament', text: '◆', color: red, fontFamily: '"DejaVu Sans", sans-serif', fontSize: 18, letterSpacing: 0, fontWeight: 400, zIndex: 3 }),
        paragraph({ x: 50, y: 57.4, width: 80, height: 3.4, role: 'theme', text: 'رِثَاءُ ابْنِهِ مُحَمَّدٍ • تَشْرِيحُ الفَقْدِ وَأَلَمُ الفِرَاق', color: muted, fontFamily: '"thmanyah sans", sans-serif', fontSize: 23, fontWeight: 500, textAlign: 'center', lineHeight: 1.4, zIndex: 3 }),
        seal({ x: 50, y: 62.4, width: 7.04, height: 5.63, text: 'ق', fontFamily: '"thmanyah serif display", serif', fontSize: 46, color: red, ringColor: frame, background: '#F8F3E9', zIndex: 3 }),
        label({ x: 50, y: 66.7, width: 40, height: 1.8, role: 'seal-caption', text: 'AUTHENTIC ARABIC LITERATURE', color: muted, fontFamily: mono, fontSize: 13, letterSpacing: 0, fontWeight: 400, zIndex: 3 }),
        rule({ x: 50, y: 91.11, width: 86.67, height: 0.3, color: subtle, thickness: 1, zIndex: 2 }),
        label({ x: 7.41, y: 93.75, width: 55, height: 2.2, role: 'location-label', text: '[ 283 AH — BAGHDAD ]   33.3152° N, 44.3661° E', color: muted, fontFamily: mono, fontSize: 19, letterSpacing: 0, fontWeight: 400, textAlign: 'left', zIndex: 3 }),
        paragraph({ x: 85.2, y: 93.75, width: 44, height: 3, role: 'poet', text: 'ابْنُ الرُّومِيّ · دِيوَانُ المَرَاثِي', color: ink, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 22, fontWeight: 700, textAlign: 'right', lineHeight: 1.3, zIndex: 3 }),
      ];
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // 30–34. PROFILE PICTURES (archive_experiments/scripts/render_clean_avatars.py)
  ...AVATAR_VARIANTS.map(avatarStyle),
];

// ── Layout normalization ───────────────────────────────────────────────────
// Element x/y are the element CENTER in % of the canvas. Some style layouts were written with
// x meaning the left edge for left-aligned text (or right edge for right-aligned). Normalize them,
// keep every text box inside the Instagram safe zone for the chosen format, and let the design
// font size act as a maximum (auto-fit shrinks only when the text would not fit). Every size is then put on the
// type scale (lib/editor/text/typeScale.ts): the nearest step from the main text, never above what its role allows.
const TEXT_TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
const SAFE_PX: Record<PostFormat, { top: number; bottom: number; side: number }> = {
  feed: { top: 40, bottom: 40, side: 60 }, grid: { top: 40, bottom: 40, side: 60 }, square: { top: 40, bottom: 40, side: 60 },
  story: { top: 250, bottom: 250, side: 60 }, reel: { top: 250, bottom: 400, side: 60 }, avatar: { top: 40, bottom: 40, side: 60 },
};
const DIMS: Record<PostFormat, { w: number; h: number }> = { feed: { w: 1080, h: 1350 }, grid: { w: 1080, h: 1440 }, square: { w: 1080, h: 1080 }, story: { w: 1080, h: 1920 }, reel: { w: 1080, h: 1920 }, avatar: { w: 1080, h: 1080 } };

function normalizeLayout(elements: AnyElement[], format: PostFormat): AnyElement[] {
  const safe = SAFE_PX[format], dim = DIMS[format];
  const side = ((safe.side + 8) / dim.w) * 100, top = ((safe.top + 8) / dim.h) * 100, bottom = ((safe.bottom + 8) / dim.h) * 100;
  return applyTypeScale(elements.map((raw) => {
    const e = { ...raw } as AnyElement & { textAlign?: string; fontSizeAuto?: boolean; text?: string; boxed?: boolean };
    if (!TEXT_TYPES.has(e.type)) return e;
    if (e.textAlign === 'left' && e.x < 40 && !e.boxed) e.x = e.x + e.width / 2;
    if (e.textAlign === 'right' && e.x > 60 && !e.boxed) e.x = e.x - e.width / 2;
    if (!e.text) return e; // empty boxes are decorative panels
    if (/[\u0600-\u06FF]/.test(e.text) && (e as { letterSpacing?: number }).letterSpacing) (e as { letterSpacing?: number }).letterSpacing = 0; // never track Arabic: it pulls joined letters apart
    e.width = Math.min(e.width, 100 - 2 * side);
    e.x = Math.min(Math.max(e.x, side + e.width / 2), 100 - side - e.width / 2);
    e.height = Math.min(e.height, 100 - top - bottom);
    e.y = Math.min(Math.max(e.y, top + e.height / 2), 100 - bottom - e.height / 2);
    e.fontSizeAuto = true;
    return e;
  }));
}

export const STYLE_PRESETS: StylePreset[] = RAW_PRESETS.map((p) => ({ ...p, buildElements: (f: PostFormat) => normalizeLayout(p.buildElements(f), f) }));

export function styleById(id: string): StylePreset {
  return STYLE_PRESETS.find((s) => s.id === id) || STYLE_PRESETS[0];
}

// Arabic names and descriptions for the interface in Arabic
export const STYLE_AR: Record<string, { name: string; description: string }> = {
  ...STUDIO_PICKS_AR,
  'hairline-classic': { name: 'الخطوط الرفيعة الكلاسيكية', description: 'ورق هادئ بين خطين رفيعين، تسمية صغيرة في الوسط، بيت مشكول بخط نسخ، واسم الشاعر بين نقطتين.' },
  'highlighter-quote': { name: 'اقتباس مظلَّل', description: 'ورق بيج وشريط تظليل ناعم خلف العبارات المهمة، فقرة نسخ مضبوطة بين «»، وتوقيع تحت خط طويل.' },
  'coral-glossary': { name: 'المعجم المرجاني', description: 'ورق كريمي ولون مرجاني: الكلمة وشرحها، عنوان فرعي، أبيات بالأسود، وتذييل بنقاط الشرائح.' },
  'maroon-blush': { name: 'العنابي الوردي', description: 'ورق وردي وكل شيء بلون عنابي: عنوان خطي كبير وفقرة أصغر تحته.' },
  'bold-hook': { name: 'غلاف العنوان العريض', description: 'غلاف رملي بخط أسود سميك في الأعلى، عنوان ضخم بعبارة ملوّنة، وعدّاد الشرائح في الأسفل.' },
  'proverb-cover': { name: 'غلاف المثل', description: 'ورق كريمي وحبر بني داكن، رقم في مربع أعلى اليمين، مثل بخط كبير، والقائل في وسم معكوس.' },
  'explainer-bayt': { name: 'شرح وبيت', description: 'فقرة شرح بكلمات بارزة يليها البيت متجاورًا كالديوان (صدر وعجز في سطر واحد).' },
  'calligraphy-showcase': { name: 'معرض الخط', description: 'ورق رمادي بملمس حجري وحبر كحلي، تكوين خطي متتابع، ومكان لصورة خطك الخاص.' },
  'calligraphic-watermark': { name: 'العلامة الخطية', description: 'ورق كريمي بحروف خطية باهتة في الخلفية، بيت في سطرين كبيرين، ونثر قصير بلون بني.' },
  'title-over-faded-scene': { name: 'عنوان فوق مشهد متلاشٍ', description: 'كلمة عنوان ضخمة وعنوان فرعي أحمر، وصورة في الثلث السفلي تتلاشى في الخلفية.' },
  'panel-card': { name: 'بطاقة اللوح', description: 'خلفية فاتحة ولوح داكن في الوسط بنص أبيض مضبوط، ومعيّنات صغيرة على الزوايا.' },
  'reflection-question': { name: 'سؤال تأملي', description: 'أخضر داكن بزخرفة هندسية خافتة، تسمية في كبسولة، وسؤال أبيض في الوسط.' },
  'illustrated-insight': { name: 'فائدة مصوّرة', description: 'خلفية بيضاء، آية أو بيت بخط أسود مع المرجع، وصورة توضيحية كبيرة حتى الحواف.' },
  'cinematic-scene': { name: 'مشهد سينمائي', description: 'صورة تملأ المنشور مع تدرج داكن في الأعلى، بيت كبير بالأبيض، وتسميات صغيرة في الزوايا.' },
  'dialogue': { name: 'حوار', description: 'خلفية سوداء بحبيبات ناعمة، صور دائرية بأسماء، وكلام بالأبيض يتناوب بين الجانبين.' },
  'scholar-portrait': { name: 'بوستر العالم (مركزي)', description: 'صورة مجسمة للعالم في المنتصف مع هالة وقاعدة رملية، كبسولة التصنيف، اقتباس مظلل، والترجمة الإنجليزية.' },
  'scholar-side': { name: 'اقتباس العالم (جانبي)', description: 'تخطيط تحريري مقسوم: عمود النص والاقتباس على جانب وصورة العالم على الجانب الآخر فوق قاعدة رملية.' },
  'podcast-circle': { name: 'بودكاست ودائرة الهالة', description: 'تصميم عمودي مع هالة دائرية بارزة خلف العالم ومساحة لصورة لقطة الاستوديو أو البودكاست في الأسفل.' },
  'scholar-card': { name: 'بطاقة العالم المصغرة', description: 'بطاقة هادئة بصورة دائرية في الأعلى واسم العالم باللاتينية، وفاصل المعينات، واقتباس مركزي بخط عريض.' },
  'cinematic-midnight': { name: 'الليل السينمائي (قَبَس / 3hutf)', description: 'خلفية ليلية سينمائية مظلمة، علامة قَبَس بالأعلى، خط نسخ ناصع البياض بظل خفيف، وفاصل ذهبي دافئ.' },
  'luxury-parchment': { name: 'الرَّقّ التحريري الفاخر (أسلوب د. نايف)', description: 'ورق كريمي مقسوم مع قاعدة رملية سفلية، خط ديوان العرب، بيت عريض بفاصل معينات، وتوقيع الشاعر.' },
  'carousel-cover': { name: 'غلاف السلسلة الموحد (كاروسيل)', description: 'غلاف شرائح متعددة: ترويسة رقم الشريحة، إطار بخطوط رفيعة، عنوان عريض، ختم قَبَس الذهبي، وإحداثيات النشر.' },
  'grid-paper-student': { name: 'دفتر المربعات (طالب العلم)', description: 'ورق مربعات هندسي، كبسولة الراوي الرمادية، خط متمايز بلونين أسود وعنابي، ومجسم القارئ.' },
  'hadith-infographic': { name: 'إنفوجرافيك الحديث الشريف', description: 'عنوان خمري داكن، شريط بيانات الحديث ذو المعينات، نص الحديث المشكول، ورسومات ثلاثية الأبعاد.' },
  'stucco-chalk': { name: 'جدار الجص والطبشور', description: 'ملمس جصي رمادي خشن، خط طبشوري مرجاني وكحلي، مقبض الحساب بالوسط، ومجسم مفرغ بالبشت.' },
  'torn-parchment-cyan': { name: 'الرَّقّ الممزق والهالة السماوية', description: 'هالة مشعة بلون سماوي تركوازي، بطاقة ورق ممزق عائمة، وتنسيق آيات القرآن بالأقواس المزهرة.' },
  'vintage-scrapbook': { name: 'سجل القصاصات العتيق (كولاج)', description: 'ورق كرافت عتيق بطابع البطاقات الفرنسية، هالة دافئة، علامات اقتباس ثلاثية الأبعاد، وتوقيع عريض.' },
  'night-archive-paper': { name: 'الأرشيف الليلي · ورقي', description: 'تخطيط الأرشيف الليلي على ورق عاجي: إطار رفيع بزوايا عنابية، تسميات لاتينية صغيرة، «البيت» بالحبر مشكولًا، معيّن عنابي، سطر الموضوع، ختم ق، والمكان والشاعر والديوان في الأسفل.' },
  'night-archive': { name: 'الأرشيف الليلي', description: 'صورة مكتبة مموّهة تحت ستار داكن، إطار رفيع بزوايا ذهبية، تسميات لاتينية صغيرة، بيت عاجي مشكول، سطر الموضوع، ختم ق، والمكان والشاعر في الأسفل.' },
  ...Object.fromEntries(AVATAR_VARIANTS.map((v) => [v.id, { name: v.ar, description: `صورة حساب دائرية: ${v.symbol} في وسط دائرة بلون هادئ وحلقة رفيعة${v.caption ? '، وسطر توثيق صغير' : ''}.` }])),
  'mustard-popart': { name: 'ورق الخردل والبوب آرت التعبيري', description: 'ورق خردلي دافئ، قصاصة ورقية مسننة بالوسط، تمييز أصفر خلف الكلمات المفتاحية، ومجسم فوتوغرافي مونوكروم.' },
};
