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
    palette: { paper: '#F2F0EB', ink: '#222222', accent: '#8C2F2B', muted: '#9A9A9A' },
    notes: 'Grays plus one deep oxblood accent on the poet line.',
    buildElements: (_f) => {
      const ink = '#222222';
      const muted = '#9A9A9A';
      const accent = '#8C2F2B';
      return [
        rule({ x: 50, y: 8, width: 70, height: 0.3, color: muted, thickness: 1, zIndex: 1 }),
        rule({ x: 50, y: 11, width: 70, height: 0.3, color: muted, thickness: 1, zIndex: 1 }),
        label({ x: 50, y: 9.5, width: 60, height: 3, text: 'مِنْ عُيونِ الشِّعْرِ العَرَبيّ', color: ink, fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 24, zIndex: 2 }),
        // Vertically centered block between hairlines (y=11 → y=92, center y=51.5).
        // Two verses + poet name form a 3-row cluster centered on y=51.5.
        verse({ x: 50, y: 46, width: 88, height: 40, role: 'quote', text: 'نَقِّلْ فُؤادَكَ حَيْثُ شِئْتَ مِنَ الهَوى\nما الحُبُّ إِلّا لِلْحَبيبِ الأَوَّلِ', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 70, lineHeight: 1.85, zIndex: 3 }),
        // poet name flanked by dots, two steps under the bayt (84 / 1.2² ≈ 58)
        paragraph({ x: 50, y: 72, width: 56, height: 6.5, role: 'poet', text: '·  أَبو تَمّام  ·', color: accent, fontFamily: '"thmanyah serif display", serif', fontSize: 58, textAlign: 'center', lineHeight: 1.2, zIndex: 4 }),
        rule({ x: 50, y: 90, width: 70, height: 0.3, color: muted, thickness: 1, zIndex: 1 }),
        footer({ x: 50, y: 93.5, height: 3, text: '@QAB.ASA', color: ink, fontSize: 17, zIndex: 2 }),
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
        logo({ x: 86, y: 7, height: 5, text: BRAND, color: ink, fontFamily: 'OYMandisa', fontSize: 36, zIndex: 2 }),
        label({ x: 14, y: 7, width: 24, text: 'حِكْمَةُ اليَوْم', color: '#8A5F14', textAlign: 'left', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 26, fontWeight: 700, zIndex: 2 }),
        paragraph({
          x: 50, y: 44, width: 82, height: 50,
          role: 'quote', text: '« تَكَلَّموا *تُعْرَفوا*، فَإِنَّ ==المَرْءَ مَخْبوءٌ== تَحْتَ **لِسانِهِ**. »',
          color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 78, textAlign: 'center', lineHeight: 1.9, zIndex: 3,
        }),
        rule({ x: 50, y: 76, width: 82, height: 0.3, color: '#8A8275', thickness: 1, zIndex: 2 }),
        footer({ x: 50, y: 81, width: 70, height: 5, role: 'poet', text: '— عَلِيُّ بْنُ أَبي طالِب · نَهْجُ البَلاغَة', color: ink, fontFamily: '"thmanyah serif display", serif', letterSpacing: 0, fontSize: 36, zIndex: 3 }),
        footer({ x: 22, y: 94, width: 40, text: 'احْفَظْها لِتَعودَ إِلَيْها', color: '#8A5F14', textAlign: 'left', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 24, fontWeight: 700, zIndex: 2 }),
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
    palette: { paper: '#FAF3E8', ink: '#1A1A1A', accent: '#B4502A', muted: '#9A8E78' },
    buildElements: (_f) => {
      const ink = '#1A1A1A';
      const accent = '#B4502A';
      return [
        label({ x: 14, y: 7, width: 24, role: 'topic-label', text: 'مُعْجَمُ المَعاني', color: ink, textAlign: 'left', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 26, fontWeight: 700, height: 4, zIndex: 2 }),
        logo({ x: 86, y: 7, height: 5, text: BRAND, color: ink, fontFamily: 'OYMandisa', fontSize: 36, zIndex: 2 }),
        paragraph({ x: 50, y: 19, width: 80, height: 10, role: 'heading', text: '*العَزْمُ*:', color: accent, fontFamily: '"thmanyah serif display", serif', fontSize: 96, textAlign: 'right', fontWeight: 700, lineHeight: 1.3, zIndex: 3 }),
        paragraph({ x: 50, y: 31, width: 80, height: 13, role: 'body', text: 'عَقْدُ القَلْبِ عَلى إِمْضاءِ الأَمْرِ، وَالثَّباتُ عَلَيْهِ حَتّى يَتِمّ.', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 64, textAlign: 'right', lineHeight: 1.7, zIndex: 3 }),
        rule({ x: 50, y: 40.5, width: 80, height: 0.3, color: '#D8CFC0', thickness: 1, zIndex: 2 }),
        paragraph({ x: 50, y: 45.5, width: 80, height: 6, text: '*قالَ المُتَنَبِّي:*', color: accent, fontFamily: '"thmanyah serif display", serif', fontSize: 53, textAlign: 'right', fontWeight: 700, lineHeight: 1.3, zIndex: 3 }),
        verse({ x: 50, y: 63, height: 26, width: 84, role: 'quote', text: `${SADR}\n${AJUZ}`, color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 64, textAlign: 'center', lineHeight: 1.75, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 50, y: 82, width: 80, height: 5.5, role: 'poet', text: '— احْفَظْ هذا البَيْتَ لِيَوْمٍ تَحْتاجُه.', color: accent, fontFamily: '"thmanyah serif display", serif', fontSize: 44, textAlign: 'right', lineHeight: 1.3, zIndex: 3 }),
        footer({ x: 20, y: 94, width: 30, text: 'تابِعْ لِلْمَزيد', color: ink, textAlign: 'left', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 22, fontWeight: 700, zIndex: 2 }),
        dots({ x: 80, y: 94, count: 8, activeIndex: 2, color: '#D8CFC0', activeColor: accent, width: 24, zIndex: 2 }),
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
        label({ x: 14, y: 7, width: 24, role: 'topic-label', text: 'بَيْتٌ لِلْيَوْم', color: maroon, textAlign: 'left', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 26, fontWeight: 700, height: 4, zIndex: 2 }),
        logo({ x: 86, y: 7, height: 5, text: BRAND, color: maroon, fontFamily: 'OYMandisa', fontSize: 36, zIndex: 2 }),
        headline({ x: 50, y: 33, width: 86, height: 26, role: 'quote', text: 'الأَمَلُ', color: maroon, fontFamily: '"Aref Ruqaa", serif', fontSize: 220, fontWeight: 700, lineHeight: 1.25, zIndex: 3 }),
        paragraph({ x: 50, y: 60, width: 88, height: 18, role: 'body', text: 'أُعَلِّلُ النَّفْسَ بِالآمالِ أَرْقُبُها\nما أَضْيَقَ العَيْشَ لَوْلا فُسْحَةُ الأَمَلِ', color: '#3A1414', fontFamily: '"NT Panorama Naskh", serif', fontSize: 68, textAlign: 'center', lineHeight: 1.8, zIndex: 3 }),
        rule({ x: 50, y: 76, width: 40, height: 0.3, color: maroon, thickness: 1, zIndex: 2 }),
        footer({ x: 50, y: 81, width: 70, height: 5, role: 'poet', text: '— الطُّغْرائيّ · لامِيَّةُ العَجَم', color: maroon, fontFamily: '"thmanyah serif display", serif', letterSpacing: 0, fontSize: 40, zIndex: 3 }),
        footer({ x: 20, y: 94, width: 30, text: 'احْفَظِ المَنْشور', color: maroon, textAlign: 'left', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 22, fontWeight: 700, zIndex: 2 }),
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
        rule({ x: 50, y: 5, width: 100, height: 1.2, color: ink, thickness: 8, zIndex: 1 }),
        label({ x: 82, y: 9.5, width: 30, text: 'مِنَ المُعَلَّقات · ٠١', color: ink, textAlign: 'right', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 26, fontWeight: 700, zIndex: 2 }),
        headline({ x: 50, y: 33, width: 94, height: 26, text: 'ما تُخْفيهِ *سَيُعْرَف*', color: ink, fontFamily: '"Reem Kufi", sans-serif', fontSize: 200, fontWeight: 700, lineHeight: 1.1, hideTashkeel: true, zIndex: 3 }),
        paragraph({ x: 50, y: 56, width: 86, height: 15, text: 'وَمَهْما تَكُنْ عِنْدَ امْرِئٍ مِنْ خَليقَةٍ\nوَإِنْ خالَها تَخْفى عَلى النّاسِ تُعْلَمِ', color: ink, fontFamily: '"thmanyah sans", sans-serif', fontSize: 60, textAlign: 'center', fontWeight: 700, lineHeight: 1.6, zIndex: 3 }),
        paragraph({ x: 50, y: 68, width: 70, height: 4, role: 'poet', text: 'زُهَيْرُ بْنُ أَبي سُلْمى · مُعَلَّقَتُه', color: accent, fontFamily: '"thmanyah sans", sans-serif', fontSize: 34, textAlign: 'center', fontWeight: 700, lineHeight: 1.3, zIndex: 3 }),
        // two stacked decorative bars bottom-left, both starting on the left margin
        rule({ x: 20, y: 81, width: 24, height: 1, color: accent, thickness: 10, zIndex: 2 }),
        rule({ x: 14, y: 84.5, width: 12, height: 0.6, color: ink, thickness: 5, zIndex: 2 }),
        rule({ x: 50, y: 91.5, width: 100, height: 0.2, color: ink, thickness: 1.5, zIndex: 1 }),
        counter({ x: 8, y: 95.5, width: 24, text: '01 / 11', color: ink, textAlign: 'left', letterSpacing: 3, fontSize: 18, fontWeight: 600, zIndex: 2 }),
        footer({ x: 92, y: 95.5, width: 40, text: '@QAB.ASA', color: ink, textAlign: 'right', letterSpacing: 3, fontSize: 18, fontWeight: 500, zIndex: 2 }),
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
        label({ x: 18, y: 7.5, width: 28, text: 'أَمْثالُ العَرَب', color: ink, textAlign: 'left', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 28, fontWeight: 700, height: 4, zIndex: 2 }),
        // number badge top-right (inverted tag)
        paragraph({ x: 86, y: 7.5, width: 12, height: 7.5, text: '01', color: '#F7EEDD', fontFamily: '"Inter", sans-serif', fontSize: 40, textAlign: 'center', fontWeight: 700, lineHeight: 1.2, boxed: true, boxBg: ink, boxColor: '#F7EEDD', zIndex: 3 }),
        headline({ x: 50, y: 41, width: 92, height: 28, text: 'مَنْ جَدَّ وَجَدَ »', color: ink, fontFamily: '"Aref Ruqaa", serif', fontSize: 210, fontWeight: 700, lineHeight: 1.2, zIndex: 3 }),
        paragraph({ x: 50, y: 61, width: 84, height: 12, text: 'يُضْرَبُ لِمَنْ يَطْلُبُ الغايَةَ بِلا تَعَب:\nلا يَنالُ المَرْءُ إِلّا عَلى قَدْرِ سَعْيِه.', color: ink, fontFamily: '"Markazi Text", serif', fontSize: 58, textAlign: 'center', lineHeight: 1.6, zIndex: 3 }),
        // attribution as inverted tag
        paragraph({ x: 50, y: 77, width: 32, height: 7.5, text: 'مَثَلٌ عَرَبيّ', color: '#F7EEDD', fontFamily: '"Reem Kufi", sans-serif', fontSize: 48, textAlign: 'center', fontWeight: 600, lineHeight: 1.3, boxed: true, boxBg: ink, boxColor: '#F7EEDD', zIndex: 3 }),
        footer({ x: 22, y: 94.5, width: 36, text: 'احْفَظْهُ وَأَرْسِلْهُ لِصَديق', color: ink, textAlign: 'left', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 24, fontWeight: 700, zIndex: 2 }),
        dots({ x: 78, y: 94.5, height: 3, count: 11, activeIndex: 0, color: '#CFC3A8', activeColor: ink, width: 28, zIndex: 2 }),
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
        label({ x: 18, y: 7.5, width: 28, text: 'قِصَّةُ بَيْت', color: ink, textAlign: 'left', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 28, fontWeight: 700, height: 4, zIndex: 2 }),
        logo({ x: 86, y: 7.5, width: 14, height: 5, text: BRAND, color: ink, fontFamily: 'OYMandisa', fontSize: 34, zIndex: 2 }),
        headline({ x: 50, y: 20, width: 88, height: 13, role: 'heading', text: 'السَّيْفُ أَصْدَقُ أَنْباءً', color: ink, fontFamily: '"Aref Ruqaa", serif', fontSize: 104, fontWeight: 700, lineHeight: 1.2, zIndex: 3 }),
        paragraph({ x: 50, y: 39, width: 84, height: 21, role: 'body', text: 'قالَهُ **أَبو تَمّام** في ==فَتْحِ عَمّورِيَّةَ== سَنَةَ ٢٢٣ هـ، رَدًّا عَلى *المُنَجِّمينَ* الَّذينَ قالوا إِنَّها لا تُفْتَحُ في ذلِكَ الوَقْت، فَفَتَحَها [[المُعْتَصِمُ]].', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 44, textAlign: 'center', lineHeight: 1.8, zIndex: 3 }),
        // side-by-side diwan bayt: sadr right, ajuz left, both on one line
        verse({ x: 50, y: 62, width: 92, height: 10, role: 'quote', text: 'السَّيْفُ أَصْدَقُ أَنْباءً مِنَ الكُتُبِ\nفي حَدِّهِ الحَدُّ بَيْنَ الجِدِّ وَاللَّعِبِ', color: ink, fontFamily: '"NT Panorama Naskh", serif', fontSize: 50, textAlign: 'center', lineHeight: 1.8, baytLayout: 'side-by-side', zIndex: 3 }),
        rule({ x: 50, y: 72, width: 40, height: 0.3, color: ink, thickness: 1.5, zIndex: 2 }),
        footer({ x: 50, y: 77, width: 60, height: 5, role: 'poet', text: '— أَبو تَمّام · ت ٢٣١ هـ', color: ink, fontFamily: '"thmanyah serif display", serif', letterSpacing: 0, fontSize: 36, zIndex: 3 }),
        footer({ x: 22, y: 94.5, width: 36, text: 'احْفَظْ لِتَعودَ إِلَيْه', color: ink, textAlign: 'left', fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 24, fontWeight: 700, zIndex: 2 }),
        dots({ x: 78, y: 94.5, height: 3, count: 8, activeIndex: 1, color: '#CFC3A8', activeColor: ink, width: 28, zIndex: 2 }),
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
        // top: brand mark on the right, its hairline running left to the margin
        rule({ x: 43, y: 7, width: 70, height: 0.2, color: muted, thickness: 1.5, zIndex: 1 }),
        logo({ x: 86, y: 7, width: 12, height: 5, text: BRAND, color: navy, fontFamily: 'OYMandisa', fontSize: 36, zIndex: 2 }),
        headline({ x: 50, y: 46, width: 86, height: 64, text: 'قِيمَةُ\nكُلِّ امْرِئٍ\nما يُحْسِنُهُ', color: navy, fontFamily: '"Aref Ruqaa", serif', fontSize: 180, fontWeight: 700, lineHeight: 1.12, zIndex: 3 }),
        paragraph({ x: 50, y: 83, width: 60, height: 5, text: '— عَلِيُّ بْنُ أَبي طالِب', color: navy, fontFamily: '"thmanyah serif display", serif', fontSize: 36, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
        // bottom: handle on the left, its hairline running right to the margin
        rule({ x: 57, y: 93, width: 70, height: 0.2, color: muted, thickness: 1.5, zIndex: 1 }),
        footer({ x: 8, y: 93, width: 40, text: '@QAB.ASA', color: navy, textAlign: 'left', letterSpacing: 3, fontSize: 17, fontWeight: 500, zIndex: 2 }),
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
    palette: { paper: '#F8F4EE', ink: '#1A1A1A', accent: '#76583D', muted: '#B8A995' },
    buildElements: (f) => {
      const ink = '#1A1A1A';
      const brown = '#76583D'; // deep enough to read on the cream paper
      const k = DIMS[f].w / DIMS[f].h; // keeps the round seal round on every format
      return [
        verse({ x: 50, y: 29, width: 88, height: 12, role: 'quote', text: 'قِفا نَبْكِ مِنْ ذِكْرى حَبيبٍ وَمَنْزِلِ', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 80, textAlign: 'center', lineHeight: 1.7, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 50, y: 40, width: 12, height: 4, role: 'ornament', text: '· ·', color: brown, fontFamily: '"thmanyah serif display", serif', fontSize: 56, textAlign: 'center', lineHeight: 1, zIndex: 3 }),
        verse({ x: 50, y: 51, width: 88, height: 12, role: 'ajuz', text: 'بِسِقْطِ اللِّوى بَيْنَ الدَّخولِ فَحَوْمَلِ', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 80, textAlign: 'center', lineHeight: 1.7, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 50, y: 68, width: 84, height: 8, role: 'body', text: 'مَطْلَعُ أَشْهَرِ قَصيدَةٍ في **الشِّعْرِ العَرَبيّ**، وَأَوَّلُ *المُعَلَّقات*.', color: brown, fontFamily: '"Markazi Text", serif', fontSize: 46, textAlign: 'center', lineHeight: 1.6, zIndex: 3 }),
        paragraph({ x: 50, y: 77, width: 50, height: 5, role: 'poet', text: '* امْرُؤُ القَيْس', color: brown, fontFamily: '"thmanyah serif display", serif', fontSize: 36, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
        seal({ x: 13, y: 91, width: 10, height: 10 * k, text: BRAND, color: ink, ringColor: ink, background: 'transparent', fontFamily: 'OYMandisa', fontSize: 30, zIndex: 3 }),
        footer({ x: 20, y: 91, width: 40, text: '@QAB.ASA', color: ink, textAlign: 'left', letterSpacing: 3, fontSize: 17, fontWeight: 500, zIndex: 2 }),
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
        // topic label: the hook names the subject before the reader meets the giant word
        paragraph({ x: 50, y: 8, width: 60, height: 3.6, role: 'topic-label', text: 'حِكْمَةٌ عَرَبِيَّةٌ', color: red, fontFamily: '"thmanyah sans", sans-serif', fontSize: 28, fontWeight: 700, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
        // giant display word: role 'ornament' so the type scale keeps it at full size
        headline({ x: 50, y: 26, width: 88, height: 28, role: 'ornament', text: 'الوَقْتُ', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 300, fontWeight: 700, lineHeight: 1.1, textAlign: 'center', hideTashkeel: true, zIndex: 3 }),
        paragraph({ x: 50, y: 46, width: 84, height: 10, role: 'quote', text: 'كَالسَّيْفِ؛ إِنْ لَمْ تَقْطَعْهُ قَطَعَكَ', color: red, fontFamily: '"Aref Ruqaa", serif', fontSize: 72, textAlign: 'center', lineHeight: 1.4, zIndex: 3 }),
        paragraph({ x: 50, y: 54.5, width: 60, height: 4, role: 'poet', text: '— مَثَلٌ عَرَبِيٌّ سَائِرٌ', color: ink, opacity: 0.7, fontFamily: '"thmanyah serif display", serif', fontSize: 34, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
        // image slot in bottom third with fade mask
        imageSlot({ x: 50, y: 80, width: 100, height: 40, src: '/api/photos/file/qabas-dunes', fit: 'cover', objectPosition: 'center', fadeMask: true, zIndex: 2 }),
        footer({ x: 22, y: 95, width: 40, height: 3.6, text: 'احْفَظْهَا لِتَذْكُرَهَا', color: ink, fontFamily: '"thmanyah sans", sans-serif', textAlign: 'left', letterSpacing: 0, fontSize: 26, fontWeight: 500, zIndex: 4 }),
        logo({ x: 86, y: 95, width: 16, height: 5, text: BRAND, color: red, fontFamily: 'OYMandisa', fontSize: 38, textAlign: 'right', zIndex: 4 }),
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
    palette: { paper: '#E8EDF0', ink: '#2E3944', accent: '#E2C58F', muted: '#9AA5B0', panel: '#2E3944' },
    buildElements: (f) => {
      const panel = '#2E3944';
      const white = '#F5F7FA';
      // story/reel: the bottom safe zone pulls the counter up, so the panel ends higher to keep them apart
      const tall = f === 'story' || f === 'reel';
      const pTop = tall ? 14 : 11, pBot = tall ? 76 : 85;
      // four diamond markers on panel corners
      const diamond = (x: number, y: number) =>
        paragraph({ x, y, width: 2, height: 2, role: 'ornament', text: '◆', color: '#E2C58F', fontFamily: '"Inter", sans-serif', fontSize: 14, textAlign: 'center', lineHeight: 1, zIndex: 4 });
      return [
        // dark panel as an image-less box rendered via paragraph with boxed bg
        paragraph({ x: 50, y: (pTop + pBot) / 2, width: 82, height: pBot - pTop, text: '', color: white, boxed: true, boxBg: panel, boxColor: white, fontFamily: '"Inter", sans-serif', fontSize: 1, textAlign: 'center', zIndex: 2 }),
        diamond(11.5, pTop + 2.5), diamond(88.5, pTop + 2.5), diamond(11.5, pBot - 2.5), diamond(88.5, pBot - 2.5),
        paragraph({ x: 50, y: tall ? 22 : 20, width: 60, height: 4, role: 'topic-label', text: 'تَأَمُّلٌ فِي العُمُرِ', color: '#E2C58F', fontFamily: '"thmanyah sans", sans-serif', fontSize: 30, textAlign: 'center', letterSpacing: 0, fontWeight: 700, zIndex: 4 }),
        paragraph({ x: 50, y: tall ? 43 : 44, width: 70, height: tall ? 28 : 34, role: 'quote', text: 'يَا ابْنَ آدَمَ، إِنَّمَا أَنْتَ أَيَّامٌ، كُلَّمَا ذَهَبَ يَوْمٌ ذَهَبَ بَعْضُكَ.', color: white, fontFamily: '"thmanyah serif display", serif', fontSize: 72, textAlign: 'center', lineHeight: 1.7, zIndex: 4 }),
        paragraph({ x: 50, y: tall ? 63 : 66, width: 56, height: 5, role: 'poet', text: '— الحَسَنُ البَصْرِيُّ', color: white, opacity: 0.75, fontFamily: '"thmanyah serif display", serif', fontSize: 38, textAlign: 'center', lineHeight: 1.3, zIndex: 4 }),
        dots({ x: 50, y: tall ? 70 : 77, count: 7, activeIndex: 2, color: '#5A6573', activeColor: '#E2C58F', width: 26, zIndex: 4 }),
        counter({ x: 15, y: 93, width: 20, role: 'slide-counter', text: '02 / 07', color: panel, textAlign: 'left', letterSpacing: 4, fontSize: 20, fontWeight: 600, zIndex: 2 }),
        footer({ x: 85, y: 93, width: 20, height: 5, text: BRAND, color: panel, fontFamily: 'OYMandisa', textAlign: 'right', letterSpacing: 0, fontSize: 34, zIndex: 2 }),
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
    palette: { paper: '#10261D', ink: '#FFFFFF', accent: '#E2C58F', muted: '#A8C8B8', panel: '#1A3A2D' },
    buildElements: (_f) => {
      const green = '#10261D';
      const white = '#FFFFFF';
      const accent = '#A8C8B8';
      const gold = '#E2C58F'; // the one warm accent on the green
      return [
        // frosted rounded pill label
        paragraph({ x: 50, y: 17, width: 44, height: 5.5, text: 'سُؤَالُ اليَوْمِ', color: gold, fontFamily: '"thmanyah sans", sans-serif', fontSize: 30, textAlign: 'center', letterSpacing: 0, fontWeight: 700, boxed: true, boxBg: '#1A3A2D', boxColor: gold, zIndex: 3 }),
        headline({ x: 50, y: 40, width: 86, height: 30, role: 'quote', text: 'مَا الَّذِي يَسْرِقُ وَقْتَكَ كُلَّ يَوْمٍ؟', color: white, fontFamily: '"Aref Ruqaa", serif', fontSize: 120, fontWeight: 700, lineHeight: 1.45, zIndex: 3 }),
        rule({ x: 50, y: 58, width: 10, height: 0.3, color: gold, thickness: 3, zIndex: 2 }),
        paragraph({ x: 50, y: 67, width: 80, height: 12, role: 'body', text: '«إِضَاعَةُ الوَقْتِ أَشَدُّ مِنَ المَوْتِ؛ لِأَنَّ إِضَاعَةَ الوَقْتِ تَقْطَعُكَ عَنِ اللهِ وَالدَّارِ الآخِرَةِ»', color: accent, fontFamily: '"thmanyah serif display", serif', fontSize: 50, textAlign: 'center', lineHeight: 1.6, zIndex: 3 }),
        paragraph({ x: 50, y: 75.5, width: 60, height: 4, role: 'poet', text: '— ابْنُ القَيِّمِ، الفَوَائِدُ', color: gold, fontFamily: '"thmanyah serif display", serif', fontSize: 34, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
        paragraph({ x: 50, y: 85, width: 76, height: 5, role: 'meta', text: 'اكْتُبْ جَوَابَكَ فِي التَّعْلِيقَاتِ، وَاحْفَظِ المَنْشُورَ', color: white, opacity: 0.8, fontFamily: '"thmanyah sans", sans-serif', fontSize: 30, fontWeight: 500, textAlign: 'center', lineHeight: 1.4, zIndex: 2 }),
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
        label({ x: 50, y: 5, width: 70, height: 3.5, text: 'آيَاتٌ فِي الخَلْقِ · ٣', color: red, fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 28, fontWeight: 700, zIndex: 2 }),
        verse({ x: 50, y: 16, width: 90, height: 16, role: 'quote', text: 'وَفِي السَّمَاءِ رِزْقُكُمْ وَمَا تُوعَدُونَ', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 80, textAlign: 'center', lineHeight: 1.6, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 50, y: 26.5, width: 70, height: 4.5, role: 'poet', text: '[ الذَّارِيَات : ٢٢ ] · قَالَ ابْنُ كَثِيرٍ: يَعْنِي المَطَرَ', color: '#5E5E5E', fontFamily: '"thmanyah serif display", serif', fontSize: 32, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
        // large image slot bleeding to edges
        imageSlot({ x: 50, y: 61, width: 100, height: 54, src: '/api/photos/file/qabas-dunes', fit: 'cover', objectPosition: 'top', fadeMask: false, borderRadius: 0, zIndex: 2 }),
        // red annotation marker pinned on the illustration
        paragraph({ x: 24, y: 47, width: 8, height: 6, role: 'ornament', text: '↖', color: '#FFFFFF', fontFamily: '"Inter", sans-serif', fontSize: 56, textAlign: 'center', fontWeight: 700, lineHeight: 1, zIndex: 4 }),
        paragraph({ x: 38, y: 51.5, width: 26, height: 6, role: 'ornament', text: 'مِنْهَا يَنْزِلُ المَطَرُ', color: '#FFFFFF', fontFamily: '"thmanyah serif display", serif', fontSize: 40, textAlign: 'center', fontWeight: 700, lineHeight: 1.3, zIndex: 4 }),
        logo({ x: 14, y: 94, width: 16, height: 5, text: BRAND, color: ink, fontFamily: 'OYMandisa', fontSize: 36, textAlign: 'left', zIndex: 2 }),
        dots({ x: 82, y: 94, count: 7, activeIndex: 2, color: '#C8C8C8', activeColor: ink, width: 26, zIndex: 2 }),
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
        imageSlot({ x: 50, y: 50, width: 100, height: 100, src: '/api/photos/file/qabas-dunes', fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 0, zIndex: 1 }),
        // top dark gradient (a tall rectangle as paragraph-boxed with transparent->black gradient via CSS later)
        paragraph({ x: 50, y: 24, width: 100, height: 48, text: '', color: white, boxed: true, boxBg: 'linear-gradient(to bottom, rgba(0,0,0,0.88), rgba(0,0,0,0.55) 55%, rgba(0,0,0,0))', boxColor: white, fontFamily: '"Inter", sans-serif', fontSize: 1, zIndex: 2 }),
        verse({ x: 50, y: 24, width: 84, height: 24, role: 'quote', text: 'إِذَا غَامَرْتَ فِي شَرَفٍ مَرُومِ\nفَلا تَقْنَعْ بِمَا دُونَ النُّجُومِ', color: white, fontFamily: '"thmanyah serif display", serif', fontSize: 88, textAlign: 'center', lineHeight: 1.6, baytLayout: 'stacked', zIndex: 3 }),
        label({ x: 18, y: 6, width: 30, height: 3.5, text: 'بَيْتٌ وَمَعْنًى', color: gold, fontFamily: '"thmanyah sans", sans-serif', textAlign: 'left', letterSpacing: 0, fontSize: 26, fontWeight: 700, zIndex: 4 }),
        label({ x: 82, y: 6, width: 30, height: 3.5, text: 'مِنْ دِيوَانِ العَرَبِ', color: white, fontFamily: '"thmanyah sans", sans-serif', textAlign: 'right', letterSpacing: 0, fontSize: 26, fontWeight: 500, zIndex: 4 }),
        paragraph({ x: 50, y: 41, width: 70, height: 4.5, role: 'poet', text: '— أَبُو الطَّيِّبِ المُتَنَبِّي', color: gold, fontFamily: '"thmanyah serif display", serif', fontSize: 40, textAlign: 'center', lineHeight: 1.4, zIndex: 4 }),
        paragraph({ x: 50, y: 88, width: 80, height: 4, role: 'meta', text: 'لا تَرْضَ بِالقَلِيلِ وَأَنْتَ قَادِرٌ عَلَى الكَثِيرِ', color: white, opacity: 0.85, fontFamily: '"thmanyah sans", sans-serif', fontSize: 30, fontWeight: 500, textAlign: 'center', lineHeight: 1.4, zIndex: 4 }),
        logo({ x: 15, y: 94, width: 18, height: 5, text: BRAND, color: white, fontFamily: 'OYMandisa', fontSize: 36, textAlign: 'left', zIndex: 4 }),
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
    buildElements: (f) => {
      const white = '#FFFFFF';
      const gold = '#E0C56E';
      // canvas height / width, so a round slot stays a circle (width and height are % of different sides)
      const ar = f === 'square' || f === 'avatar' ? 1 : f === 'feed' ? 1.25 : f === 'grid' ? 4 / 3 : 16 / 9;
      const disc = 24; // portrait diameter, % of the canvas width
      const tall = ar > 1.5;
      const yA = tall ? 24 : 25; // first speaker row centre
      const yB = tall ? 62 : 66; // second speaker row centre
      return [
        label({ x: 50, y: tall ? 6 : 6.5, width: 70, height: 3.6, text: 'سُؤَالٌ وَجَوَابٌ', color: gold, fontFamily: '"thmanyah sans", sans-serif', letterSpacing: 0, fontSize: 30, fontWeight: 700, zIndex: 2 }),
        rule({ x: 50, y: (yA + yB) / 2, width: 64, height: 0.2, color: 'rgba(224,197,110,0.35)', thickness: 1, zIndex: 2 }),
        // first speaker: portrait on the right, words beside it
        imageSlot({ x: 80, y: yA - 2, width: disc, height: disc / ar, src: '/api/photos/file/qabas-dunes', fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 50, zIndex: 2 }),
        paragraph({ x: 80, y: yA - 2 + disc / ar / 2 + 3.5, width: 30, height: 4, text: 'سَائِلٌ', color: gold, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 34, textAlign: 'center', zIndex: 3 }),
        paragraph({ x: 36, y: yA, width: 60, height: 16, role: 'body', text: 'مَتَى يَجِدُ العَبْدُ طَعْمَ الرَّاحَةِ؟', color: white, fontFamily: '"thmanyah serif display", serif', fontSize: 62, textAlign: 'right', lineHeight: 1.6, zIndex: 3 }),
        // second speaker: portrait on the left, the answer beside it
        imageSlot({ x: 20, y: yB - 2, width: disc, height: disc / ar, src: '/api/photos/file/qabas-arches', fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 50, zIndex: 2 }),
        paragraph({ x: 20, y: yB - 2 + disc / ar / 2 + 3.5, width: 30, height: 4, text: 'الإِمَامُ أَحْمَدُ', color: gold, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 34, textAlign: 'center', zIndex: 3 }),
        // right-aligned text with x > 60 is placed by its right edge (normalizeLayout): box 34–94 %
        paragraph({ x: 94, y: yB, width: 60, height: 22, role: 'quote', text: 'عِنْدَ أَوَّلِ قَدَمٍ يَضَعُهَا فِي الجَنَّةِ.', color: white, fontFamily: '"thmanyah serif display", serif', fontSize: 72, textAlign: 'right', lineHeight: 1.6, zIndex: 3 }),
        logo({ x: 50, y: tall ? 94 : 93, text: BRAND, color: gold, fontFamily: 'OYMandisa', fontSize: 34, zIndex: 2 }),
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
      const tall = f === 'story' || f === 'reel';
      // canvas height / width: header sizes are kept in pixels, not in % of a taller canvas
      const ar = f === 'square' || f === 'avatar' ? 1 : f === 'feed' ? 1.25 : f === 'grid' ? 4 / 3 : 16 / 9;
      const k = 1 / ar;
      const hdr = tall ? 12 : 0; // story/reel: the header starts under the Instagram top bar
      // one row of positions (% of the canvas) per canvas shape, so nothing touches and the arch never leaves the canvas
      const L = tall
        ? { quoteY: 26, quoteH: 12, transY: 34.5, nameY: 39, divY: 42.6, archTop: 45.5, archBottom: 86, archW: 60 }
        : isPortrait
          ? { quoteY: 21.5, quoteH: 15, transY: 32, nameY: 37.4, divY: 43.4, archTop: 47.5, archBottom: 96, archW: 48 }
          : { quoteY: 24, quoteH: 17, transY: 35.5, nameY: 42, divY: 48, archTop: 51.5, archBottom: 96, archW: 42 };
      const { archTop, archBottom, archW } = L;
      const bandTop = archTop + (archBottom - archTop) * 0.62; // the window stands on the sand
      return [
        // Background Sand Band
        paragraph({
          x: 50, y: (bandTop + 100) / 2, width: 100, height: 100 - bandTop,
          role: 'band', text: '', boxed: true, boxBg: '#F3E8C8', boxBorder: '2px solid #D4AF73',
          zIndex: 1,
        }),
        // Top Left Source & Archive Info
        paragraph({
          // left-aligned text with x < 40 is placed by its left edge (normalizeLayout): box 7–53 %
          x: 7, y: hdr + 5.5 * k + 0.5, width: 46, height: 4 * k,
          role: 'source', text: '«أسطر: من النقل والعقل والفكر»', color: '#736E69',
          fontFamily: '"thmanyah serif text", serif', fontSize: 22, textAlign: 'left', zIndex: 3,
        }),
        paragraph({
          x: 7, y: hdr + 9.2 * k + 0.5, width: 46, height: 3 * k,
          role: 'archive', text: 'سِلْسِلَةُ دُرَرِ الطَّرِيفِيِّ • احْفَظْهَا', color: '#736E69',
          fontFamily: '"thmanyah serif text", serif', fontSize: 18, textAlign: 'left', zIndex: 3,
        }),
        // Hairline divider across top
        rule({ x: 50, y: hdr + 12.5 * k + 0.5, width: 86, height: 0.2, color: '#E1DACD', thickness: 1, zIndex: 2 }),
        // Top Right Category Pill
        paragraph({
          x: 78, y: hdr + 7.2 * k + 0.5, width: 28, height: 5.5 * k,
          role: 'category', text: 'الحَقُّ وَالبَاطِلُ', boxed: true, boxBg: '#FFFFFF',
          boxBorder: '1px solid #D4AF73', boxColor: '#8E1B1B', boxRadius: 14,
          fontFamily: '"thmanyah serif text", serif', fontSize: 22, textAlign: 'center', zIndex: 3,
        }),
        // Centred Quote
        paragraph({
          x: 50, y: L.quoteY, width: 86, height: L.quoteH,
          role: 'quote', text: 'مَن عَرَفَ الحَقَّ فَلْيَلْزَمْهُ وَلَوْ كَانَ وَحْدَهُ، ==فَيَوْمَ القِيَامَةِ سَيُسْأَلُ عَنِ الحَقِّ== لَا عَنِ النَّاسِ الَّذِينَ كَانُوا مَعَهُ.',
          color: '#1A1817', fontFamily: '"NT Panorama Naskh", serif',
          fontSize: 48, lineHeight: 1.5, textAlign: 'center', highlightColor: '#FFF38C', zIndex: 4,
        }),
        // Takeaway line in Arabic (the slot the English translation used to fill)
        paragraph({
          x: 50, y: L.transY, width: 84, height: 5 * k,
          role: 'translation', text: 'الخُلَاصَةُ: الحَقُّ لا يُوزَنُ بِكَثْرَةِ مَنْ مَعَهُ.',
          color: '#8E1B1B', fontFamily: '"thmanyah sans", sans-serif', fontWeight: 700, fontSize: 28, textAlign: 'center', lineHeight: 1.4, zIndex: 4,
        }),
        // Scholar Signature
        paragraph({
          x: 50, y: L.nameY, width: 70, height: 5.5 * k,
          role: 'scholar', text: 'الشيخ عبد العزيز الطريفي', color: '#1A1817',
          fontFamily: '"Asal Arabic ITF", "Arsenica Arabic Antiqua Trial", serif', fontWeight: 900, fontSize: 34, textAlign: 'center', zIndex: 4,
        }),
        // Divider Flourish
        paragraph({
          x: 50, y: L.divY, width: 40, height: 3 * k,
          role: 'divider', text: '—— ◆ ——', color: '#8E1B1B', fontFamily: '"Inter", sans-serif', fontSize: 20, textAlign: 'center', zIndex: 4,
        }),
        // Hero Scholar Portrait: an arch window with a terracotta halo frame, standing on the sand band
        imageSlot({
          x: 50, y: (archTop + archBottom) / 2, width: archW, height: archBottom - archTop,
          role: 'portrait', src: '/api/photos/file/al-tarefe-default', fit: 'cover', objectPosition: 'top', maskShape: 'arch',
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
          x: 50, y: 87, width: 100, height: 26,
          role: 'band', text: '', boxed: true, boxBg: '#F4EBD9', boxBorder: '2px solid #E6DAC4',
          zIndex: 1,
        }),
        // Left Column: Quote (the column stops at 51%, the portrait starts at 55%)
        paragraph({
          x: 28, y: 27, width: 46, height: 30,
          role: 'quote', text: '«لسنا أمة (اقرأ) مجردة، بل نحن أمة: ﴿اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ﴾ فالقراءةُ بلا قيدٍ إيمانيّ قد تصنعُ ==مستبداً أو مفسداً==»',
          color: '#1A1918', fontFamily: '"thmanyah serif display", serif', fontSize: 44, lineHeight: 1.6, textAlign: 'right', highlightColor: '#FFF38C', zIndex: 3,
        }),
        // Left Column: takeaway line in Arabic (the slot the English translation used to fill)
        paragraph({
          x: 28, y: 47.5, width: 46, height: 7,
          role: 'translation', text: 'الخُلَاصَةُ: القِرَاءَةُ وَسِيلَةٌ، وَالإِيمَانُ بُوصَلَتُهَا.',
          color: '#8E1B1B', fontFamily: '"thmanyah sans", sans-serif', fontWeight: 700, fontSize: 28, textAlign: 'right', lineHeight: 1.45, zIndex: 3,
        }),
        // Scholar Attribution
        paragraph({
          x: 28, y: 58, width: 46, height: 5.5,
          role: 'scholar', text: 'د. نايف بن نهار', color: '#1A1918',
          fontFamily: '"Asal Arabic ITF", "Arsenica Arabic Antiqua Trial", serif', fontWeight: 900, fontSize: 36, textAlign: 'right', zIndex: 3,
        }),
        paragraph({
          x: 28, y: 63.5, width: 46, height: 3.5,
          role: 'scholar-latin', text: 'مُدِيرُ مَرْكَزِ ابْنِ خَلْدُونَ لِلْعُلُومِ الإِنْسَانِيَّةِ',
          color: '#54504D', fontFamily: '"thmanyah sans", sans-serif', fontSize: 22, textAlign: 'right', zIndex: 3,
        }),
        // Stamp Footer: the brand mark and a save prompt on the sand band
        logo({ x: 10, y: 91, width: 14, height: 5, text: BRAND, color: '#8E1B1B', fontFamily: 'OYMandisa', fontSize: 40, textAlign: 'left', zIndex: 2 }),
        paragraph({
          x: 34, y: 91, width: 30, height: 4,
          text: 'احْفَظْ لِتَعُودَ إِلَيْهِ', color: '#54504D', fontFamily: '"thmanyah sans", sans-serif', fontSize: 24, fontWeight: 500, textAlign: 'center', zIndex: 2,
        }),
        // Right Scholar Portrait: a tall window that stands on the sand band, fully inside the canvas
        imageSlot({
          x: 76, y: 52, width: 42, height: 80, borderRadius: 3,
          role: 'portrait', src: '/api/photos/file/dr-nayef-default', objectPosition: 'center',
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
    buildElements: (f) => {
      // canvas height / width, so the round portrait stays a circle (width and height are % of different sides)
      const ar = f === 'square' || f === 'avatar' ? 1 : f === 'feed' ? 1.25 : f === 'grid' ? 4 / 3 : 16 / 9;
      const disc = ar > 1 ? 48 : 36; // portrait diameter, % of the canvas width
      const ring = disc + 4;         // terracotta halo ring around it
      const discY = ar > 1.5 ? 62 : ar > 1 ? 64 : 67; // the circle sits on the top edge of the podcast still
      const bandTop = discY;
      return [
        // Category / Podcast Badge
        paragraph({
          x: 50, y: 5.5, width: 80, height: 4,
          role: 'category', text: 'مِنَ الحَلْقَةِ • حِوَارَاتٌ فِكْرِيَّةٌ', color: '#8E1B1B',
          fontFamily: '"thmanyah sans", sans-serif', fontWeight: 700, fontSize: 28, textAlign: 'center', zIndex: 3,
        }),
        // Top Quote
        paragraph({
          x: 50, y: ar > 1 ? 17 : 18, width: 86, height: ar > 1 ? 17 : 19,
          role: 'quote', text: '«الحريةُ ليست غايةً بذاتها، بل هي ==وسيلةٌ لتحقيق العدل== وإعمار الأرض بالحق والإنصاف.»',
          color: '#1A1918', fontFamily: '"thmanyah serif display", serif', fontSize: 50, lineHeight: 1.5, textAlign: 'center', highlightColor: '#FFF38C', zIndex: 3,
        }),
        // Translation
        paragraph({
          x: 50, y: ar > 1 ? 30 : 32, width: 80, height: ar > 1 ? 6 : 7,
          role: 'translation', text: 'الخُلَاصَةُ: الحُرِّيَّةُ طَرِيقٌ إِلَى العَدْلِ، لا نِهَايَةُ الطَّرِيقِ.',
          color: '#8E1B1B', fontFamily: '"thmanyah sans", sans-serif', fontWeight: 700, fontSize: 28, textAlign: 'center', lineHeight: 1.4, zIndex: 3,
        }),
        // Scholar Name
        paragraph({
          x: 50, y: ar > 1 ? 37 : 39.5, width: 80, height: 5,
          role: 'scholar', text: 'د. نايف بن نهار', color: '#1A1918',
          fontFamily: '"Asal Arabic ITF", "Arsenica Arabic Antiqua Trial", serif', fontWeight: 900, fontSize: 36, textAlign: 'center', zIndex: 3,
        }),
        // Lower Podcast Still (Video Frame): the same photo, dimmed like a paused episode
        imageSlot({
          x: 50, y: (bandTop + 100) / 2, width: 100, height: 100 - bandTop,
          role: 'band', src: '/api/photos/file/dr-nayef-default', fit: 'cover', objectPosition: 'center',
          blur: 6, darken: 45, darkenColor: '#1A1918', fadeMask: false, zIndex: 2,
        }),
        // Terracotta halo ring behind the round portrait
        paragraph({
          x: 50, y: discY, width: ring, height: ring / ar,
          role: 'frame', text: '', boxed: true, boxBg: '#DCA59C', boxRadius: 2000, zIndex: 4,
        }),
        // Round Scholar Portrait on the halo
        imageSlot({
          x: 50, y: discY, width: disc, height: disc / ar, borderRadius: 50,
          role: 'portrait', src: '/api/photos/file/dr-nayef-default', objectPosition: 'top',
          shadow: true, fadeMask: false, zIndex: 5,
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
    buildElements: (f) => {
      // canvas height / width, so the avatar stays a circle (width and height are % of different sides)
      const ar = f === 'square' || f === 'avatar' ? 1 : f === 'feed' ? 1.25 : f === 'grid' ? 4 / 3 : 16 / 9;
      const disc = ar > 1.5 ? 30 : 22; // avatar diameter, % of the canvas width
      const k = 1 / Math.sqrt(ar); // vertical spacing shrinks on taller canvases (each % is more pixels)
      const top = ar > 1.5 ? 12 : 6;
      const nameY = top + disc / ar + 4.5 * k;
      return [
        // Circular Avatar at Top
        imageSlot({
          x: 50, y: top + disc / ar / 2, width: disc, height: disc / ar, borderRadius: 50,
          role: 'portrait', src: '/api/photos/file/al-tarefe-default', objectPosition: 'top',
          shadow: true, fadeMask: false, zIndex: 3,
        }),
        // Scholar Name & Latin Subtitle
        paragraph({
          x: 50, y: nameY, width: 76, height: 5.5 * k,
          role: 'scholar', text: 'الشيخ عبد العزيز الطريفي', color: '#1C1A18',
          fontFamily: '"Asal Arabic ITF", "Arsenica Arabic Antiqua Trial", serif', fontWeight: 900, fontSize: 36, textAlign: 'center', zIndex: 3,
        }),
        paragraph({
          x: 50, y: nameY + 5 * k, width: 76, height: 3.5 * k,
          role: 'scholar-latin', text: 'مِنْ دُرَرِ الشَّيْخِ • فِي إِصْلَاحِ القُلُوبِ', color: '#7D756C',
          fontFamily: '"thmanyah sans", sans-serif', fontSize: 22, letterSpacing: 0, textAlign: 'center', zIndex: 3,
        }),
        // Diamond Hairline
        paragraph({
          x: 50, y: nameY + 9.5 * k, width: 60, height: 3 * k,
          role: 'divider', text: '——— ◆ ———', color: '#8E1B1B', fontFamily: '"Inter", sans-serif', fontSize: 20, textAlign: 'center', zIndex: 3,
        }),
        // Centered Quote
        paragraph({
          x: 50, y: ar > 1.5 ? 56 : ar > 1 ? 56 : 60, width: 86, height: ar > 1.5 ? 20 : 24,
          role: 'quote', text: '«الخَيْرُ كَالمَاءِ يَجِبُ تَكْرَارُهُ وَلَوْ كَانَ مَعْرُوفاً، ==فَالقُلُوبُ تَتَأَثَّرُ بِتَكْرَارِ الشَّرِّ عَلَيْهَا==، وَذِكْرُ الخَيْرِ يَغْسِلُ شَرَّهَا وَيُلَيِّنُ قَسْوَتَهَا.»',
          color: '#1C1A18', fontFamily: '"thmanyah serif display", serif',
          fontSize: 58, lineHeight: 1.6, textAlign: 'center', highlightColor: '#FFF38C', zIndex: 3,
        }),
        // Translation
        paragraph({
          x: 50, y: ar > 1.5 ? 71 : ar > 1 ? 74 : 79, width: 80, height: 8 * k,
          role: 'translation', text: 'الخُلَاصَةُ: لا تَمَلَّ مِنْ تَكْرَارِ الخَيْرِ، فَالقُلُوبُ تَنْسَى.',
          color: '#8E1B1B', fontFamily: '"thmanyah sans", sans-serif', fontWeight: 700, fontSize: 28, textAlign: 'center', lineHeight: 1.4, zIndex: 3,
        }),
        // Source
        paragraph({
          x: 50, y: ar > 1.5 ? 79 : ar > 1 ? 83 : 87, width: 60, height: 4 * k,
          role: 'source', text: '«الفصل بين النفس والعقل»', color: '#8E1B1B',
          fontFamily: '"thmanyah serif text", serif', fontSize: 24, textAlign: 'center', zIndex: 3,
        }),
        // Footer Brand
        paragraph({
          x: 50, y: ar > 1.5 ? 92 : 94, width: 40, height: 3 * k,
          text: '@QAB.ASA', color: '#7D756C', fontFamily: '"Inter", sans-serif', fontSize: 15, letterSpacing: 5, textAlign: 'center', zIndex: 3,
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
        logo({ x: 86, y: 6.5, width: 18, height: 5.5, text: BRAND, color: '#FFFFFF', fontFamily: 'OYMandisa', fontSize: 44, zIndex: 2 }),
        // Top series pill
        paragraph({
          x: 19, y: 6.5, width: 28, height: 4.6,
          text: 'رَوَائِعُ القَرِيضِ', color: gold, fontFamily: '"thmanyah serif display", serif', fontSize: 26, lineHeight: 1.4, textAlign: 'center', zIndex: 2,
          boxed: true, boxBg: '#1C1B18', boxBorder: '1.5px solid #D4AF7366', boxRadius: 40,
        }),
        // Topic header
        paragraph({
          x: 50, y: 27, width: 70, height: 5.5,
          role: 'theme', text: 'أَشْهَرُ لَيْلٍ فِي الشِّعْرِ العَرَبِيِّ', color: gold, fontFamily: '"thmanyah serif display", serif', fontSize: 44, lineHeight: 1.4, textAlign: 'center', zIndex: 3,
        }),
        // Gold hairline divider
        rule({ x: 50, y: 32, width: 18, height: 0.2, color: gold, thickness: 1.5, zIndex: 2 }),
        // Main verse in pure white calligraphy
        verse({
          x: 50, y: 50, width: 90, height: 30,
          role: 'quote', text: 'وَلَيْلٍ كَمَوْجِ البَحْرِ أَرْخَى سُدُولَهُ\nعَلَيَّ بِأَنْوَاعِ الهُمُومِ لِيَبْتَلِي', color: '#FFFFFF', fontFamily: '"NT Panorama Naskh", serif', fontSize: 92, lineHeight: 1.8, zIndex: 4,
          shadow: true,
        }),
        // Poet attribution
        paragraph({
          x: 50, y: 70, width: 60, height: 5.5,
          role: 'poet', text: '— امْرُؤُ القَيْسِ —', color: gold, fontFamily: '"thmanyah serif display", serif', fontSize: 44, lineHeight: 1.4, textAlign: 'center', zIndex: 3,
        }),
        // Context line: where the bayt comes from
        paragraph({
          x: 50, y: 76, width: 80, height: 4,
          role: 'meta', text: 'مِنَ المُعَلَّقَةِ • سُدُولُهُ: سُتُورُهُ', color: '#A0A5B0', fontFamily: '"thmanyah sans", sans-serif', fontSize: 28, fontWeight: 500, lineHeight: 1.4, textAlign: 'center', zIndex: 3,
        }),
        // Bottom hairline above the footer
        rule({ x: 50, y: 89, width: 84, height: 0.2, color: '#2A2E38', thickness: 1, zIndex: 2 }),
        // Bottom identity footer
        footer({
          x: 50, y: 93.5, width: 80, height: 4.5, text: 'احْفَظِ البَيْتَ • وَشَارِكْهُ مَنْ يَسْهَرُ', color: '#A0A5B0', fontFamily: '"thmanyah serif display", serif', fontSize: 24, letterSpacing: 0, zIndex: 2,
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
        logo({ x: 87, y: 6.5, width: 18, height: 5.5, text: BRAND, color: terracotta, fontFamily: 'OYMandisa', fontSize: 44, zIndex: 3 }),
        // Top series badge
        paragraph({
          x: 30, y: 6.5, width: 52, height: 4.5,
          text: 'دِيوَانُ العَرَبِ • رَوَائِعُ الشِّعْر', color: '#6E695F', fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 26, lineHeight: 1.4, textAlign: 'left', zIndex: 3,
        }),
        // Header separator hairline
        rule({ x: 50, y: 11, width: 88, height: 0.2, color: '#DCD3C4', thickness: 1, zIndex: 2 }),
        // Topic badge
        paragraph({
          x: 50, y: 24, width: 84, height: 5.5,
          role: 'theme', text: 'دُمُوعٌ تَشْفِي.. وَلا تُعِيدُ', color: terracotta, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 44, lineHeight: 1.4, textAlign: 'center', zIndex: 3,
        }),
        // Main verse in thmanyah serif display (editorial serif, lighter than the old heavy display face)
        verse({
          x: 50, y: 46, width: 90, height: 30,
          role: 'quote', text: 'بُكَاؤُكُمَا يَشْفِي وَإِنْ كَانَ لا يُجْدِي\nفَجُودَا فَقَدْ أَوْدَى نَظِيرُكُمَا عِنْدِي', color: '#1A1817', fontFamily: '"thmanyah serif display", serif', fontSize: 88, lineHeight: 1.8, zIndex: 3,
        }),
        // Diamond divider
        paragraph({
          x: 50, y: 67, width: 40, height: 4,
          role: 'ornament', text: '───  ◆  ───', color: gold, fontFamily: '"DejaVu Sans", sans-serif', fontSize: 30, lineHeight: 1.2, textAlign: 'center', zIndex: 3,
        }),
        // Lower zone: poet attribution
        paragraph({
          x: 50, y: 87.5, width: 70, height: 5.5,
          role: 'poet', text: '— ابْنُ الرُّومِيّ —', color: terracotta, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 44, lineHeight: 1.4, textAlign: 'center', zIndex: 3,
        }),
        // Lower zone: context line
        paragraph({
          x: 50, y: 94, width: 84, height: 4.5,
          role: 'meta', text: 'مَطْلَعُ دَالِيَّتِهِ فِي رِثَاءِ ابْنِهِ مُحَمَّدٍ • يُخَاطِبُ عَيْنَيْهِ', color: '#6E695F', fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 26, lineHeight: 1.4, textAlign: 'center', zIndex: 3,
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
          x: 50, y: 7.5, width: 88, height: 3.5,
          role: 'counter-label', text: '١ / ٥  •  سِلْسِلَةُ طَالِبِ العِلْمِ', color: gold,
          fontFamily: '"thmanyah sans", sans-serif', fontSize: 28, fontWeight: 700, lineHeight: 1.3, letterSpacing: 0, textAlign: 'center', zIndex: 2,
        }),
        // Hero visual image frame
        imageSlot({
          x: 50, y: 33, width: 84, height: 36,
          src: '/api/photos/file/qabas-manuscript', fit: 'cover', borderRadius: 4, boxRadius: 4, zIndex: 2,
          fadeMask: false, boxBorder: '1px solid #414652',
        }),
        // Main Headline
        headline({
          x: 50, y: 60.5, width: 90, height: 9,
          role: 'heading', text: 'سِرُّ الحِفْظِ عِنْدَ الشَّافِعِيِّ', color: ink,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 76, lineHeight: 1.3, textAlign: 'center', zIndex: 3,
        }),
        // Subtitle
        paragraph({
          x: 50, y: 70.5, width: 86, height: 6,
          role: 'body', text: 'شَكْوَى إِلَى شَيْخِهِ وَكِيعٍ.. وَجَوَابٌ فِي بَيْتَيْنِ', color: '#C9C3B8',
          fontFamily: '"NT Panorama Naskh", serif', fontSize: 44, lineHeight: 1.5, textAlign: 'center', zIndex: 3,
        }),
        // Gold hairline between title block and metadata
        rule({ x: 50, y: 78, width: 14, height: 0.2, color: gold, thickness: 1.5, zIndex: 2 }),
        // Coordinates and metadata
        paragraph({
          x: 50, y: 82.5, width: 88, height: 3.5,
          role: 'location-label', text: 'اسْحَبْ لِتَعْرِفَ الجَوَابَ', color: '#A29C91',
          fontFamily: '"thmanyah sans", "DejaVu Sans", sans-serif', fontSize: 26, fontWeight: 500, lineHeight: 1.3, textAlign: 'center', zIndex: 2,
        }),
        // Debossed gold monogram seal (square in px: 10% of 1080 = 8% of 1350)
        seal({ x: 50, y: 90.5, width: 10, height: 8, fontSize: 40, text: 'ق', color: gold, ringColor: '#5A5F6B', zIndex: 3 }),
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
          x: 72, y: 9, width: 46, height: 5.5,
          text: 'قال أبو هريرة -رضي الله عنه-:', color: crimson,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 34, lineHeight: 1.4, textAlign: 'center',
          boxed: true, boxBg: '#E8E5DD', boxRadius: 40, zIndex: 2,
        }),
        // First paragraph (Charcoal Black)
        paragraph({
          role: 'quote',
          x: 50, y: 24, width: 88, height: 19,
          text: 'إن البيت ليتسع على أهله وتحضره الملائكة وتهجره الشياطين ويكثر خيره أن يقرأ فيه القرآن.',
          color: ink, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 50, lineHeight: 1.6, textAlign: 'right', zIndex: 3,
        }),
        // Second paragraph (Crimson Contrast)
        paragraph({
          x: 50, y: 45, width: 88, height: 19,
          text: 'وإن البيت ليضيق على أهله وتهجره الملائكة وتحضره الشياطين ويقل خيره أن لا يقرأ فيه القرآن.',
          color: crimson, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 50, lineHeight: 1.6, textAlign: 'right', zIndex: 3,
        }),
        // Source reference on bottom left
        paragraph({
          role: 'source',
          x: 24, y: 59, width: 36, height: 4.5,
          text: '— سنن الدارمي', color: '#5E6674',
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 34, lineHeight: 1.4, textAlign: 'left', zIndex: 3,
        }),
        // Quran reader illustration card at bottom right
        imageSlot({
          x: 64, y: 79.5, width: 60, height: 29,
          src: '/api/photos/file/qabas-manuscript', fit: 'cover', borderRadius: 5, zIndex: 2,
          fadeMask: false, shadow: true,
        }),
        // Share prompt beside the card, in the free column on the left
        paragraph({
          x: 18, y: 79.5, width: 24, height: 12,
          text: 'أَرْسِلْهُ\nلِأَهْلِ بَيْتِكَ', color: crimson,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 38, lineHeight: 1.5, textAlign: 'center', zIndex: 3,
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
          role: 'source',
          x: 50, y: 7.5, width: 84, height: 5,
          text: 'قال رسول الله صلى الله عليه وسلم:', color: wine,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 44, lineHeight: 1.4, textAlign: 'right', zIndex: 3,
        }),
        // Hadith body with accent phrasing
        paragraph({
          role: 'quote',
          x: 50, y: 18, width: 88, height: 13,
          text: 'ما أَسفَلَ مِنَ الكَعبَينِ مِنَ الإِزارِ ==ففي النَّارِ==.',
          color: ink, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 72, lineHeight: 1.6, textAlign: 'center', zIndex: 3,
        }),
        // Short explanation line in Arabic (the slot the English translation used to fill)
        paragraph({
          x: 50, y: 29.5, width: 86, height: 6,
          text: 'الإِزَارُ: مَا يُلْبَسُ أَسْفَلَ البَدَنِ، وَالكَعْبَانِ: العَظْمَتَانِ البَارِزَتَانِ عِنْدَ مَفْصِلِ القَدَمِ.',
          color: '#4F4943', fontFamily: '"thmanyah sans", sans-serif', fontWeight: 500, fontSize: 28, lineHeight: 1.45, textAlign: 'center', zIndex: 3,
        }),
        // Multi-diamond metadata strip
        paragraph({
          role: 'meta',
          x: 50, y: 37.5, width: 92, height: 4,
          text: 'الـراوي : أبو هريرة  •  المـصدر : صحيح البخاري  •  الرقم : 5787',
          color: '#5F5A55', fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 26, lineHeight: 1.4, textAlign: 'center', zIndex: 2,
          boxed: true, boxBg: '#F3ECE4', boxRadius: 40,
        }),
        // Center illustration frame
        imageSlot({
          x: 50, y: 67, width: 84, height: 46,
          src: '/api/photos/file/qabas-manuscript', fit: 'cover', borderRadius: 5, zIndex: 2,
          fadeMask: false, shadow: true,
        }),
        // Page counter
        counter({
          x: 50, y: 95, width: 20, height: 3.5, text: '14 / 48', color: wine, fontSize: 22, zIndex: 2,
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
    keepsOwnLook: true, // navy + rust chalk on pale plaster is the whole idea
    autoStack: false, // the name is pinned beside the cutout
    defaultTextureId: 'stucco-plaster',
    palette: { paper: '#EAECEF', ink: '#2B4C6F', accent: '#C84B31', muted: '#6F7B8C', highlight: '#FBE8E4' },
    buildElements: (_f) => {
      const navy = '#23415F';
      const rust = '#B8432B';
      return [
        // Upper headline in navy chalk (the main text)
        paragraph({
          x: 50, y: 13.5, width: 84, height: 15, role: 'quote',
          text: 'الانتصار للنفس قد يجعل المظلوم ظالماً', color: navy,
          fontFamily: '"thmanyah serif display", serif', fontSize: 80, fontWeight: 700, lineHeight: 1.35, textAlign: 'center', zIndex: 3,
        }),
        // Central Hadith narration in rust coral chalk
        paragraph({
          x: 50, y: 31.5, width: 82, height: 16,
          text: 'ففي الأثر: (لا يزال المظلوم يشتم الظالم وينتقصه حتى يستوفي حقه، ويكون للظالم الفضل عليه)',
          color: rust, fontFamily: '"thmanyah serif display", serif', fontSize: 46, lineHeight: 1.6, textAlign: 'center', zIndex: 3,
        }),
        // Social handle
        label({
          x: 50, y: 42.4, width: 40, height: 2.4, role: 'ornament',
          text: 'احْفَظْهَا قَبْلَ أَنْ تُخَاصِمَ', color: navy, opacity: 0.8,
          fontFamily: '"thmanyah sans", sans-serif', fontSize: 26, letterSpacing: 0, fontWeight: 700, textAlign: 'center', zIndex: 3,
        }),
        // Scholar cutout, standing on the bottom edge, right of centre
        imageSlot({
          x: 62, y: 73, width: 64, height: 54, objectPosition: 'bottom',
          src: '/api/photos/file/al-tarefe-default', fit: 'contain', zIndex: 2,
          fadeMask: false, shadow: true,
        }),
        // Scholar title on the left, beside the cutout
        paragraph({
          x: 19, y: 72, width: 26, height: 16, role: 'scholar',
          text: 'العلامة المحدث\nعبد العزيز الطريفي\nفك الله أسره', color: navy,
          fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 34, lineHeight: 1.55, textAlign: 'center', zIndex: 3,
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
    keepsOwnLook: true, // the cyan aura around a pale sheet is the whole idea
    defaultTextureId: 'aged-parchment',
    palette: { paper: '#88D9E6', ink: '#1F2937', accent: '#0E7490', muted: '#64748B', panel: '#FAFDFD', highlight: '#CFFAFE' },
    buildElements: (_f) => {
      const teal = '#0B6478';
      const ink = '#16202C';
      return [
        // Floating Parchment Sheet Container Box
        paragraph({
          x: 50, y: 48.5, width: 86, height: 87, role: 'frame',
          text: '', color: ink, boxed: true, boxBg: '#FAFDFD', boxBorder: '#D5E6EC', boxRadius: 10, zIndex: 1,
        }),
        // Scholar Cutout with Cyan Circle Halo
        imageSlot({
          x: 50, y: 22.5, width: 46, height: 30, objectPosition: 'bottom',
          src: '/api/photos/file/al-tarefe-default', fit: 'contain', zIndex: 2,
          fadeMask: false, halo: true, haloColor: '#BAE6FD', haloSize: 150,
        }),
        // Top right publisher logo mark
        logo({ x: 82, y: 10.5, width: 14, height: 4, role: 'brand', text: 'قَبَس', color: teal, fontFamily: 'OYMandisa', fontSize: 44, zIndex: 3 }),
        // Opening clause in teal
        paragraph({
          x: 50, y: 43.5, width: 76, height: 6,
          text: 'غَـين (غـزة) المبـين: لا يُذهِبه إلا عين (عِـزّة)', color: teal,
          fontFamily: '"thmanyah serif display", serif', fontSize: 46, fontWeight: 700, textAlign: 'center', zIndex: 3,
        }),
        // Quote Body with Quranic Verses (the main text)
        paragraph({
          x: 50, y: 60.5, width: 76, height: 24, role: 'quote',
          text: 'تصديقًا لوعد الله في قوله: ﴿ولن يجعل الله للكافرين على المؤمنين سبيلا﴾؛ فحققوا إيمانكم تُنصروا، وأقيموا دينكم تظفروا.',
          color: ink, fontFamily: '"NT Panorama Naskh", serif', fontSize: 54, lineHeight: 1.75, textAlign: 'center', zIndex: 3,
        }),
        // Scholar Attribution & Date
        paragraph({
          x: 50, y: 81.5, width: 64, height: 8, role: 'scholar',
          text: 'الشيخ عبد العزيز الطريفي\nالثلاثاء ٩ صفر ١٤٤٦', color: '#4B5B6E',
          fontFamily: '"thmanyah sans", sans-serif', fontSize: 30, fontWeight: 500, lineHeight: 1.5, textAlign: 'center', zIndex: 3,
        }),
        // Social strip at bottom of canvas
        footer({
          x: 50, y: 96, width: 40, height: 2.6, text: '@QAB.ASA', color: '#0A4A5A', fontFamily: '"Inter", sans-serif', fontSize: 22, fontWeight: 600, letterSpacing: 3, zIndex: 2,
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
    keepsOwnLook: true, // craft paper, amber halo and terracotta are the whole idea
    autoStack: false, // a collage of pinned, overlapping pieces
    defaultTextureId: 'laid-paper',
    palette: { paper: '#E4DDD2', ink: '#1A1816', accent: '#D97736', muted: '#7C7469', panel: '#F5F2EB', highlight: '#FDE8D7' },
    buildElements: (_f) => {
      const orange = '#C9652A';
      const ink = '#1A1816';
      return [
        // Top right Arabic logo word
        logo({ x: 84, y: 6.6, width: 22, height: 4.4, role: 'brand', text: 'الأقوال', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 48, fontWeight: 700, zIndex: 2 }),
        // Background postcard stamp / envelope frame
        paragraph({
          x: 50, y: 34, width: 86, height: 42, role: 'frame',
          text: '', color: ink, boxed: true, boxBg: '#EDE8DF', boxBorder: '#D2C7B4', boxRadius: 4, zIndex: 1,
        }),
        // Postcard caption along the top edge of the card
        label({
          x: 21, y: 16.2, width: 24, height: 2.2, role: 'ornament',
          text: 'بِطَاقَةٌ مِنَ الدِّيوَانِ', color: '#9C8F7F',
          fontFamily: '"thmanyah sans", sans-serif', fontSize: 22, letterSpacing: 0, fontWeight: 700, textAlign: 'center', zIndex: 2,
        }),
        // Author portrait in center with warm amber halo
        imageSlot({
          x: 50, y: 34, width: 50, height: 30, objectPosition: 'bottom',
          src: '/api/photos/file/qabas-manuscript', fit: 'cover', maskShape: 'arch', zIndex: 2,
          fadeMask: false, halo: true, haloColor: '#F2A33A', haloSize: 150, shadow: true,
        }),
        // Author pinned name pill, straddling the postcard's bottom edge
        paragraph({
          x: 50, y: 54.4, width: 40, height: 5.2, role: 'poet',
          text: 'أَبُو الطَّيِّبِ المُتَنَبِّي', color: '#5C381E', boxed: true, boxBg: '#FAF7F2', boxBorder: '#D9CDB8', boxRadius: 4,
          fontFamily: '"thmanyah serif display", serif', fontSize: 38, fontWeight: 700, textAlign: 'center', zIndex: 4,
        }),
        // 3D Quotation Glyph, tucked on the note card's top corner
        label({
          x: 84, y: 63, width: 16, height: 16, role: 'ornament',
          text: '”', color: orange, fontFamily: '"thmanyah serif display", serif', fontSize: 170, letterSpacing: 0, fontWeight: 700, textAlign: 'center', zIndex: 5,
        }),
        // Pinned Note Card with Dark Bold Quote (the main text)
        paragraph({
          x: 50, y: 77.5, width: 86, height: 27, role: 'quote',
          text: 'أَعَزُّ مَكَانٍ فِي الدُّنَى سَرْجُ سَابِحٍ\nوَخَيْرُ جَلِيسٍ فِي الزَّمَانِ كِتَابُ',
          color: ink, boxed: true, boxBg: '#FAF8F5', boxBorder: '#D9CFBE', boxRadius: 6,
          fontFamily: '"thmanyah serif display", serif', fontSize: 56, fontWeight: 700, lineHeight: 1.6, textAlign: 'center', zIndex: 3,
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
    keepsOwnLook: true, // mustard gold paper is the whole idea
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#F0B90B', ink: '#121110', accent: '#D97706', muted: '#6B5712', panel: '#F8F6EB', highlight: '#FDE047' },
    buildElements: (_f) => {
      const ink = '#121110';
      return [
        // Monochrome portrait on left side, standing on the bottom edge
        imageSlot({
          x: 27, y: 62, width: 46, height: 66, objectPosition: 'center',
          src: '/api/photos/file/qabas-arches', fit: 'cover', maskShape: 'arch', zIndex: 2,
          fadeMask: false, shadow: true,
        }),
        // Notebook paper card on right side
        paragraph({
          x: 66, y: 45, width: 54, height: 60, role: 'frame',
          text: '', color: ink, boxed: true, boxBg: '#F8F6EB', boxBorder: '#E5DFCA', boxRadius: 6, zIndex: 1,
        }),
        // Giant quotation glyph above the card's top corner
        label({
          x: 85, y: 11, width: 18, height: 17, role: 'ornament',
          text: '”', color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 190, letterSpacing: 0, fontWeight: 700, textAlign: 'center', zIndex: 3,
        }),
        // Display Quote with solid mustard highlight boxes (the main text)
        paragraph({
          x: 70, y: 44, width: 42, height: 46, role: 'quote',
          text: '==مَنْ أَرَادَ==\n==الإِنْصَافَ==\nفَلْيَتَوَهَّمْ نَفْسَهُ\n==مَكَانَ خَصْمِهِ.==',
          color: ink, fontFamily: '"thmanyah serif display", serif', fontSize: 76, fontWeight: 700, lineHeight: 1.5, textAlign: 'center', zIndex: 3,
        }),
        // Mustard quote glyph at the bottom of the card
        label({
          x: 58, y: 70, width: 14, height: 14, role: 'ornament',
          text: '“', color: '#E0A800', fontFamily: '"thmanyah serif display", serif', fontSize: 150, letterSpacing: 0, fontWeight: 700, textAlign: 'center', zIndex: 3,
        }),
        // Author attribution under the card
        paragraph({
          x: 72, y: 83, width: 40, height: 5, role: 'poet',
          text: '— ابْنُ حَزْمٍ', color: ink,
          fontFamily: '"thmanyah serif display", serif', fontSize: 44, fontWeight: 700, textAlign: 'center', zIndex: 2,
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
        logo({ x: 92.59, y: 6.9, width: 9, height: 3.6, role: 'brand', text: BRAND, color: gold, fontFamily: 'OYMandisa', fontSize: 34, fontWeight: 700, letterSpacing: 0, textAlign: 'right', zIndex: 3 }),
        label({ x: 85.4, y: 7.0, width: 10, height: 2.2, role: 'brand', text: 'QABAS', color: ink, fontFamily: '"DejaVu Sans", sans-serif', fontSize: 18, letterSpacing: 0.5, fontWeight: 400, textAlign: 'right', opacity: 0.9, zIndex: 3 }),
        rule({ x: 50, y: 9.19, width: 86.67, height: 0.3, color: subtle, thickness: 1, opacity: 0.63, zIndex: 2 }),
        verse({
          x: 50, y: 43.5, width: 82, height: 28, role: 'quote',
          text: 'طَوَاهُ الرَّدَى عَنِّي فَأَضْحَى مَزَارُهُ\nبَعِيداً عَلَى قُرْبٍ قَرِيباً عَلَى بُعْدِ',
          color: ink, fontFamily: '"NT Panorama Naskh", serif', fontSize: 84, lineHeight: 2.0, shadow: true, zIndex: 4,
        }),
        paragraph({ x: 50, y: 61, width: 82, height: 4, role: 'theme', text: 'بَيْتٌ يَخْتَصِرُ الفَقْدَ • مِنْ رِثَائِهِ لِابْنِهِ مُحَمَّدٍ', color: '#B3AEA3', fontFamily: '"thmanyah sans", sans-serif', fontSize: 30, fontWeight: 500, textAlign: 'center', lineHeight: 1.4, zIndex: 3 }),
        seal({ x: 50, y: 67.6, width: 7.6, height: 6.08, text: 'ق', fontFamily: '"thmanyah serif display", serif', fontSize: 50, color: gold, ringColor: '#3A3F4C', background: '#101218', zIndex: 3 }),
        label({ x: 50, y: 72.4, width: 44, height: 2, role: 'seal-caption', text: 'AUTHENTIC ARABIC LITERATURE', color: muted, fontFamily: mono, fontSize: 15, letterSpacing: 0, fontWeight: 400, opacity: 0.8, zIndex: 3 }),
        rule({ x: 50, y: 91.11, width: 86.67, height: 0.3, color: subtle, thickness: 1, opacity: 0.63, zIndex: 2 }),
        label({ x: 7.41, y: 93.75, width: 55, height: 2.2, role: 'location-label', text: '[ 283 AH — BAGHDAD ]\u00A0\u00A0\u00A033.3152° N, 44.3661° E', color: muted, fontFamily: mono, fontSize: 19, letterSpacing: 0, fontWeight: 400, textAlign: 'left', opacity: 0.86, zIndex: 3 }),
        paragraph({ x: 92.59, y: 93.75, width: 30, height: 3.6, role: 'poet', text: '— ابْنُ الرُّومِيّ', color: ink, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 32, fontWeight: 700, textAlign: 'right', lineHeight: 1.3, zIndex: 3 }),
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
        logo({ x: 92.59, y: 6.9, width: 9, height: 3.6, role: 'brand', text: BRAND, color: red, fontFamily: 'OYMandisa', fontSize: 34, fontWeight: 700, letterSpacing: 0, textAlign: 'right', zIndex: 3 }),
        label({ x: 84.1, y: 7.0, width: 12, height: 2.2, role: 'brand', text: 'QABAS  ◆', color: ink, fontFamily: '"DejaVu Sans", sans-serif', fontSize: 18, letterSpacing: 0.5, fontWeight: 400, textAlign: 'right', zIndex: 3 }),
        rule({ x: 50, y: 9.19, width: 86.67, height: 0.3, color: subtle, thickness: 1, zIndex: 2 }),
        verse({
          x: 50, y: 43.5, width: 68, height: 28, role: 'quote',
          text: 'طَوَاهُ الرَّدَى عَنِّي فَأَضْحَى مَزَارُهُ\nبَعِيداً عَلَى قُرْبٍ قَرِيباً عَلَى بُعْدِ',
          color: ink, fontFamily: '"NT Panorama Naskh", serif', fontSize: 84, lineHeight: 2.0, zIndex: 4,
        }),
        // «…» are separate marks: Panorama Naskh has no guillemets (QA would block the export).
        label({ x: QR, y: 37.1, width: 6, height: 5, role: 'ornament', text: '\u00AB', color: red, fontFamily: '"thmanyah serif display", serif', fontSize: 84, letterSpacing: 0, fontWeight: 400, zIndex: 4 }),
        label({ x: QL, y: 49.5, width: 6, height: 5, role: 'ornament', text: '\u00BB', color: red, fontFamily: '"thmanyah serif display", serif', fontSize: 84, letterSpacing: 0, fontWeight: 400, zIndex: 4 }),
        label({ x: 50, y: 56.4, width: 6, height: 2.2, role: 'ornament', text: '◆', color: red, fontFamily: '"DejaVu Sans", sans-serif', fontSize: 22, letterSpacing: 0, fontWeight: 400, zIndex: 3 }),
        paragraph({ x: 50, y: 61, width: 82, height: 4, role: 'theme', text: 'بَيْتٌ يَخْتَصِرُ الفَقْدَ • مِنْ رِثَائِهِ لِابْنِهِ مُحَمَّدٍ', color: muted, fontFamily: '"thmanyah sans", sans-serif', fontSize: 30, fontWeight: 500, textAlign: 'center', lineHeight: 1.4, zIndex: 3 }),
        seal({ x: 50, y: 67.6, width: 7.6, height: 6.08, text: 'ق', fontFamily: '"thmanyah serif display", serif', fontSize: 50, color: red, ringColor: frame, background: '#F8F3E9', zIndex: 3 }),
        label({ x: 50, y: 72.4, width: 44, height: 2, role: 'seal-caption', text: 'AUTHENTIC ARABIC LITERATURE', color: muted, fontFamily: mono, fontSize: 15, letterSpacing: 0, fontWeight: 400, zIndex: 3 }),
        rule({ x: 50, y: 91.11, width: 86.67, height: 0.3, color: subtle, thickness: 1, zIndex: 2 }),
        label({ x: 7.41, y: 93.75, width: 55, height: 2.2, role: 'location-label', text: '[ 283 AH — BAGHDAD ]   33.3152° N, 44.3661° E', color: muted, fontFamily: mono, fontSize: 19, letterSpacing: 0, fontWeight: 400, textAlign: 'left', zIndex: 3 }),
        paragraph({ x: 85.2, y: 93.75, width: 44, height: 3.6, role: 'poet', text: 'ابْنُ الرُّومِيّ · دِيوَانُ المَرَاثِي', color: ink, fontFamily: '"Asal Arabic ITF", sans-serif', fontSize: 30, fontWeight: 700, textAlign: 'right', lineHeight: 1.3, zIndex: 3 }),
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
