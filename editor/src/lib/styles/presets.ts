import { StylePreset, AnyElement, PostFormat, Palette } from '../editor/types';
import { verse, headline, paragraph, label, logo, footer, counter, rule, dots, seal, imageSlot, BRAND } from '../editor/elements';

// Sample Arabic text (our own, per copyright rule) used across all presets.
// Each verse is a real classical Arabic line with full tashkeel so fonts render properly.
const SADR = 'عَلى قَدْرِ أَهْلِ العَزْمِ تَأْتي العَزائِمُ';
const AJUZ = 'وَتَأْتي عَلى قَدْرِ الكِرامِ المَكارِمُ';
const POET = 'المُتَنَبِّي';
const ATTR = '— المُتَنَبِّي';

const RAW_PRESETS: StylePreset[] = [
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
        verse({ x: 50, y: 39, width: 78, height: 28, text: `${SADR}\n${AJUZ}`, color: ink, fontFamily: '"Amiri", serif', fontSize: 64, lineHeight: 1.9, zIndex: 3 }),
        // poet name flanked by dots
        paragraph({ x: 50, y: 58, width: 30, height: 4, text: `·  ${POET}  ·`, color: ink, fontFamily: '"Amiri", serif', fontSize: 24, textAlign: 'center', lineHeight: 1.2, zIndex: 4 }),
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
          text: '« إِنَّ ==الصَّمْتَ== فِي وَقْتِ المِحْنَةِ *خَيْرٌ* مِنْ كَثْرَةِ **القَوْلِ**، وَقَدْ قَالَ [[الحُكَمَاءُ]]: مَنْ سَكَتَ سَلِمَ. »',
          color: ink, fontFamily: '"Amiri", serif', fontSize: 38, textAlign: 'justify', lineHeight: 2.1, zIndex: 3,
        }),
        rule({ x: 50, y: 75, width: 80, height: 0.3, color: '#8A8275', thickness: 1, zIndex: 2 }),
        footer({ x: 50, y: 78, text: ATTR, color: ink, fontFamily: '"Amiri", serif', letterSpacing: 0, fontSize: 22, zIndex: 3 }),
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
    description: 'Cream paper, coral accent. Two-line Latin label top-left, logo right. Accent term + definition, accent subheading, verses in black, accent closing line. Footer with copyright + carousel dots.',
    defaultFormat: 'feed',
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#FAF3E8', ink: '#1A1A1A', accent: '#E8825A', muted: '#9A8E78' },
    buildElements: (_f) => {
      const ink = '#1A1A1A';
      const accent = '#E8825A';
      return [
        label({ x: 12, y: 6, text: 'GLOSSARY\nOF LIGHT', color: ink, textAlign: 'left', letterSpacing: 4, fontSize: 12, height: 6, zIndex: 2 }),
        logo({ x: 88, y: 6, text: BRAND, color: ink, fontFamily: '"Reem Kufi", sans-serif', fontSize: 18, zIndex: 2 }),
        paragraph({ x: 12, y: 18, width: 76, height: 6, text: '*النُّورُ*:', color: accent, fontFamily: '"Amiri", serif', fontSize: 40, textAlign: 'left', fontWeight: 700, zIndex: 3 }),
        paragraph({ x: 12, y: 26, width: 76, height: 12, text: 'ضِيَاءٌ يَتَجَلَّى فِي القُلُوبِ قَبْلَ أَنْ يَتَجَلَّى فِي العُيُونِ.', color: ink, fontFamily: '"Amiri", serif', fontSize: 32, textAlign: 'left', lineHeight: 1.8, zIndex: 3 }),
        paragraph({ x: 12, y: 42, width: 76, height: 6, text: '*فِي وَصْفِهِ:*', color: accent, fontFamily: '"Amiri", serif', fontSize: 28, textAlign: 'left', fontWeight: 700, zIndex: 3 }),
        verse({ x: 50, y: 58.5, height: 23, width: 80, text: `${SADR}\n${AJUZ}`, color: ink, fontFamily: '"Amiri", serif', fontSize: 44, textAlign: 'center', lineHeight: 1.7, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 12, y: 78, width: 76, height: 4, text: '— وَمِنْهُ يَنْشَرُ الخَيْرُ.', color: accent, fontFamily: '"Amiri", serif', fontSize: 26, textAlign: 'left', zIndex: 3 }),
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
        label({ x: 12, y: 6, text: 'WISDOM\nOF DAWN', color: maroon, textAlign: 'left', letterSpacing: 4, fontSize: 12, height: 6, zIndex: 2 }),
        logo({ x: 88, y: 6, text: BRAND, color: maroon, fontFamily: '"Reem Kufi", sans-serif', fontSize: 18, zIndex: 2 }),
        headline({ x: 50, y: 36, width: 86, text: 'الصَّبَاحُ', color: maroon, fontFamily: '"Aref Ruqaa", serif', fontSize: 140, fontWeight: 700, lineHeight: 1.2, zIndex: 3 }),
        paragraph({ x: 50, y: 52, width: 76, height: 16, text: 'إِذَا أَقْبَلَ الصَّبَاحُ بَعْدَ لَيْلٍ طَوِيلٍ، عَادَتِ الرُّوحُ إِلَى أُنْسِهَا، وَاطْمَأَنَّ القَلْبُ إِلَى سَكِينَتِهِ.', color: maroon, fontFamily: '"Markazi Text", serif', fontSize: 34, textAlign: 'center', lineHeight: 1.9, zIndex: 3 }),
        rule({ x: 50, y: 72, width: 50, height: 0.3, color: maroon, thickness: 1, zIndex: 2 }),
        footer({ x: 50, y: 75, text: ATTR, color: maroon, fontFamily: '"Amiri", serif', letterSpacing: 0, fontSize: 22, zIndex: 3 }),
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
        headline({ x: 50, y: 18, width: 86, text: 'فِي مَعْنَى الصَّبَاحِ', color: ink, fontFamily: '"Aref Ruqaa", serif', fontSize: 72, fontWeight: 700, lineHeight: 1.2, zIndex: 3 }),
        paragraph({ x: 12, y: 30, width: 76, height: 22, text: 'الصَّبَاحُ فِي لُغَةِ العَرَبِ **أَوَّلُ** النَّهَارِ، وَفِيهِ مِنْ ==الاسْتِبْشَارِ== مَا فِيهِ مِنْ *الرَّجَاءِ*. قَالَ [[الشُّعَرَاءُ]] فِيهِ أَبْيَاتًا كَثِيرَةً.', color: ink, fontFamily: '"Amiri", serif', fontSize: 32, textAlign: 'justify', lineHeight: 1.9, zIndex: 3 }),
        // side-by-side diwan bayt: sadr right, ajuz left, both on one line
        verse({ x: 50, y: 64, width: 90, text: `${SADR}\n${AJUZ}`, color: ink, fontFamily: '"Scheherazade New", serif', fontSize: 38, textAlign: 'center', lineHeight: 1.8, baytLayout: 'side-by-side', zIndex: 3 }),
        rule({ x: 50, y: 78, width: 50, height: 0.3, color: ink, thickness: 1, zIndex: 2 }),
        footer({ x: 50, y: 82, text: ATTR, color: ink, fontFamily: '"Amiri", serif', letterSpacing: 0, fontSize: 22, zIndex: 3 }),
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
        paragraph({ x: 50, y: 80, width: 40, height: 4, text: '— تَوْقِيعٌ', color: navy, fontFamily: '"Amiri", serif', fontSize: 22, textAlign: 'center', zIndex: 3 }),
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
        verse({ x: 50, y: 32, width: 84, text: SADR, color: ink, fontFamily: '"Amiri", serif', fontSize: 68, textAlign: 'center', lineHeight: 1.9, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 50, y: 44, width: 6, height: 3, text: '· ·', color: brown, fontFamily: '"Amiri", serif', fontSize: 28, textAlign: 'center', zIndex: 3 }),
        verse({ x: 50, y: 54, width: 84, text: AJUZ, color: ink, fontFamily: '"Amiri", serif', fontSize: 68, textAlign: 'center', lineHeight: 1.9, baytLayout: 'stacked', zIndex: 3 }),
        paragraph({ x: 50, y: 72, width: 70, height: 8, text: 'فِي كُلِّ **صَبَاحٍ** رِسَالَةٌ، وَفِي كُلِّ مَسَاءٍ *شُكْرٌ*.', color: brown, fontFamily: '"Markazi Text", serif', fontSize: 30, textAlign: 'center', lineHeight: 1.8, zIndex: 3 }),
        paragraph({ x: 50, y: 82, width: 30, height: 4, text: `* ${POET}`, color: brown, fontFamily: '"Amiri", serif', fontSize: 24, textAlign: 'center', zIndex: 3 }),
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
        paragraph({ x, y, width: 2, height: 2, text: '◆', color: '#A9B4C0', fontFamily: '"Inter", sans-serif', fontSize: 14, textAlign: 'center', lineHeight: 1, zIndex: 4 });
      return [
        // dark panel as an image-less box rendered via paragraph with boxed bg
        paragraph({ x: 50, y: 50, width: 70, height: 60, text: '', color: white, boxed: true, boxBg: panel, boxColor: white, fontFamily: '"Inter", sans-serif', fontSize: 1, textAlign: 'center', zIndex: 2 }),
        diamond(16, 22), diamond(84, 22), diamond(16, 78), diamond(84, 78),
        paragraph({ x: 50, y: 38, width: 60, height: 4, text: 'ON SOLITUDE', color: '#A9B4C0', fontFamily: '"Inter", sans-serif', fontSize: 13, textAlign: 'center', letterSpacing: 6, fontWeight: 500, zIndex: 4 }),
        paragraph({ x: 50, y: 50, width: 60, height: 18, text: 'الوَحْدَةُ مَدْرَسَةُ الرُّوحِ؛ فِيهَا يَتَعَلَّمُ المَرْءُ مَتَى يَنْطَقُ وَمَتَى يَصْمُتُ، وَكَيْفَ يَرَى نَفْسَهُ كَمَا هِيَ.', color: white, fontFamily: '"Amiri", serif', fontSize: 34, textAlign: 'justify', lineHeight: 1.9, zIndex: 4 }),
        dots({ x: 50, y: 74, count: 7, activeIndex: 2, color: '#5A6573', activeColor: white, width: 20, zIndex: 4 }),
        counter({ x: 14, y: 96, text: '02 / 07', color: panel, textAlign: 'left', letterSpacing: 3, fontSize: 13, zIndex: 2 }),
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
        headline({ x: 50, y: 42, width: 80, text: 'مَتَى آخِرَ مَرَّةٍ سَكَنْتَ إِلَى صَمْتِكَ؟', color: white, fontFamily: '"Aref Ruqaa", serif', fontSize: 76, fontWeight: 700, lineHeight: 1.4, zIndex: 3 }),
        rule({ x: 50, y: 58, width: 8, height: 0.3, color: accent, thickness: 2, zIndex: 2 }),
        paragraph({ x: 50, y: 70, width: 60, height: 8, text: 'فَكِّرْ لِلَّحْظَةٍ، ثُمَّ اكْتُبْ جَوَابَكَ.', color: accent, fontFamily: '"Markazi Text", serif', fontSize: 30, textAlign: 'center', lineHeight: 1.6, zIndex: 3 }),
        paragraph({ x: 50, y: 92, width: 40, height: 4, text: '•  ضَعْ إِجَابَتَكَ فِي التَّعْلِيقَاتِ', color: accent, fontFamily: '"Noto Naskh Arabic", serif', fontSize: 12, textAlign: 'center', letterSpacing: 3, zIndex: 2 }),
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
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#FFFFFF', ink: '#1A1A1A', accent: '#C0392B', muted: '#8A8A8A' },
    buildElements: (_f) => {
      const ink = '#1A1A1A';
      const red = '#C0392B';
      return [
        label({ x: 50, y: 6, text: 'MIRACLES OF CREATION · 03', color: ink, letterSpacing: 4, fontSize: 12, zIndex: 2 }),
        verse({ x: 50, y: 16, width: 84, text: 'وَفِي السَّمَاءِ رِزْقُكُمْ وَمَا تُوعَدُونَ', color: ink, fontFamily: '"Amiri", serif', fontSize: 42, textAlign: 'center', lineHeight: 1.7, baytLayout: 'stacked', zIndex: 3 }),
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
        verse({ x: 50, y: 22, width: 84, text: SADR, color: white, fontFamily: '"Amiri", serif', fontSize: 56, textAlign: 'center', lineHeight: 1.8, baytLayout: 'stacked', zIndex: 3 }),
        label({ x: 14, y: 8, text: 'CINEMATIC · 04', color: gold, textAlign: 'left', letterSpacing: 4, fontSize: 11, zIndex: 4 }),
        label({ x: 86, y: 8, text: 'DIWAN', color: white, textAlign: 'right', letterSpacing: 4, fontSize: 11, zIndex: 4 }),
        paragraph({ x: 50, y: 36, width: 60, height: 6, text: '· الشَّاعِر: قَبَس\n· المَصْدَر: الدِّيوَان', color: white, fontFamily: '"Amiri", serif', fontSize: 22, textAlign: 'center', lineHeight: 1.8, zIndex: 4 }),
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
        paragraph({ x: 22, y: 33, width: 20, height: 3, text: 'السَّائِلُ', color: muted, fontFamily: '"Amiri", serif', fontSize: 20, textAlign: 'center', zIndex: 3 }),
        paragraph({ x: 24, y: 42, width: 44, height: 10, text: 'مَا أَجْمَلُ شَيْءٍ فِي هَذَا العَالَمِ؟', color: white, fontFamily: '"Amiri", serif', fontSize: 28, textAlign: 'left', lineHeight: 1.7, zIndex: 3 }),
        // right speaker (bottom half)
        imageSlot({ x: 78, y: 60, width: 18, height: 18, src: '', fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 50, zIndex: 2 }),
        paragraph({ x: 78, y: 71, width: 20, height: 3, text: 'الحَكِيمُ', color: muted, fontFamily: '"Amiri", serif', fontSize: 20, textAlign: 'center', zIndex: 3 }),
        paragraph({ x: 76, y: 80, width: 44, height: 12, text: 'الصَّمْتُ حِينَ يَحِنُّ القَلْبُ، وَالكَلِمَةُ حِينَ يَبْحَثُ عَنْ أُنْسٍ.', color: white, fontFamily: '"Amiri", serif', fontSize: 28, textAlign: 'right', lineHeight: 1.7, zIndex: 3 }),
        logo({ x: 50, y: 95, text: BRAND, color: white, fontFamily: '"Reem Kufi", sans-serif', fontSize: 16, zIndex: 2 }),
      ];
    },
  },
];

// ── Layout normalization ───────────────────────────────────────────────────
// Element x/y are the element CENTER in % of the canvas. Some style layouts were written with
// x meaning the left edge for left-aligned text (or right edge for right-aligned). Normalize them,
// keep every text box inside the Instagram safe zone for the chosen format, and let the design
// font size act as a maximum (auto-fit shrinks only when the text would not fit).
const TEXT_TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
const SAFE_PX: Record<PostFormat, { top: number; bottom: number; side: number }> = {
  feed: { top: 40, bottom: 40, side: 60 }, grid: { top: 40, bottom: 40, side: 60 }, square: { top: 40, bottom: 40, side: 60 },
  story: { top: 250, bottom: 250, side: 60 }, reel: { top: 250, bottom: 400, side: 60 },
};
const DIMS: Record<PostFormat, { w: number; h: number }> = { feed: { w: 1080, h: 1350 }, grid: { w: 1080, h: 1440 }, square: { w: 1080, h: 1080 }, story: { w: 1080, h: 1920 }, reel: { w: 1080, h: 1920 } };

export function normalizeLayout(elements: AnyElement[], format: PostFormat): AnyElement[] {
  const safe = SAFE_PX[format], dim = DIMS[format];
  const side = ((safe.side + 8) / dim.w) * 100, top = ((safe.top + 8) / dim.h) * 100, bottom = ((safe.bottom + 8) / dim.h) * 100;
  return elements.map((raw) => {
    const e = { ...raw } as AnyElement & { textAlign?: string; fontSizeAuto?: boolean; text?: string; boxed?: boolean };
    if (!TEXT_TYPES.has(e.type)) return e;
    if (e.textAlign === 'left' && e.x < 40) e.x = e.x + e.width / 2;
    if (e.textAlign === 'right' && e.x > 60) e.x = e.x - e.width / 2;
    // Arabic text reads from the right: a left-aligned Arabic block is mirrored to the right side
    if (e.textAlign === 'left' && e.text && /[\u0600-\u06FF]/.test(e.text)) { e.textAlign = 'right'; e.x = 100 - e.x; }
    if (!e.text) return e; // empty boxes are decorative panels
    e.width = Math.min(e.width, 100 - 2 * side);
    e.x = Math.min(Math.max(e.x, side + e.width / 2), 100 - side - e.width / 2);
    e.height = Math.min(e.height, 100 - top - bottom);
    e.y = Math.min(Math.max(e.y, top + e.height / 2), 100 - bottom - e.height / 2);
    e.fontSizeAuto = true;
    return e;
  });
}

export const STYLE_PRESETS: StylePreset[] = RAW_PRESETS.map((p) => ({ ...p, buildElements: (f: PostFormat) => normalizeLayout(p.buildElements(f), f) }));

export function styleById(id: string): StylePreset {
  return STYLE_PRESETS.find((s) => s.id === id) || STYLE_PRESETS[0];
}

// Arabic names and descriptions for the interface in Arabic
export const STYLE_AR: Record<string, { name: string; description: string }> = {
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
};
