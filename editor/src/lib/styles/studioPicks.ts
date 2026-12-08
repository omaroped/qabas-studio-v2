import { StylePreset } from '../editor/types';
import { verse, headline, paragraph, label, logo, rule, seal, imageSlot, BRAND } from '../editor/elements';

// The studio's own first-look layouts (2026-12-08). Moods studied from Arabic literature pages Omar follows
// (dark calligraphy tiles, warm bookshop cream, the plain diwan sheet, bold caption bars, halftone quote
// posters, cinematic photo with one marked word). Every layout, colour and line here is our own; no picture
// or artwork of theirs is used. Text: classical lines in the public domain.
const SANS = '"thmanyah sans", sans-serif';
const SERIF = '"thmanyah serif display", serif';
const NASKH = '"NT Panorama Naskh", serif';
const KUFI = '"Reem Kufi", sans-serif';

export const STUDIO_PICKS: StylePreset[] = [
  // Charcoal tile: one giant faint letter behind, a white bayt with one gold word, a tiny mark in the corner.
  {
    id: 'ink-tile',
    name: 'Ink Tile',
    refId: 'SP1',
    description: 'Charcoal tile with one giant faint letter behind, a white Naskh bayt with one word in gold, the poet small under it, a tiny brand mark in the corner.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#1E1E20', ink: '#F3F1EC', accent: '#D9B56A', muted: '#8C8A85' },
    buildElements: () => [
      headline({ x: 50, y: 50, width: 96, height: 90, role: 'ornament', text: 'ع', color: '#F3F1EC', fontFamily: SERIF, fontSize: 900, fontWeight: 900, lineHeight: 1, opacity: 0.05, zIndex: 1 }),
      logo({ x: 90, y: 6, width: 12, height: 3, role: 'brand', text: BRAND, color: '#D9B56A', fontFamily: KUFI, fontSize: 22, textAlign: 'right', zIndex: 3 }),
      verse({ x: 50, y: 46, width: 82, height: 26, role: 'quote', text: 'وَمَا نَيْلُ المَطالِبِ بِالتَّمَنِّي\nوَلَكِنْ تُؤْخَذُ *الدُّنْيا* غِلابا', color: '#F3F1EC', fontFamily: NASKH, fontSize: 70, lineHeight: 2, zIndex: 4 }),
      paragraph({ x: 50, y: 64, width: 40, height: 3.4, role: 'poet', text: '— أَحْمَد شَوْقِي', color: '#8C8A85', fontFamily: SANS, fontSize: 26, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
      label({ x: 50, y: 94, width: 30, height: 2, role: 'meta', text: '@QAB.ASA', color: '#8C8A85', fontSize: 15, letterSpacing: 3, zIndex: 3 }),
    ],
  },

  // Warm bookshop cream: round seal on top, a brown title, a short line, ornament divider, small info under it.
  {
    id: 'bookshop-cream',
    name: 'Bookshop Cream',
    refId: 'SP2',
    description: 'Warm cream paper, a round seal on top, a large brown title, one short line, a ─── ◆ ─── divider and a small info line at the bottom.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#EADFCB', ink: '#4A3426', accent: '#9C6B3F', muted: '#8B7663', panel: '#F3EBDD' },
    buildElements: () => [
      seal({ x: 50, y: 14, width: 11, height: 8.8, text: 'ق', fontFamily: SERIF, fontSize: 64, color: '#4A3426', ringColor: '#9C6B3F', background: '#F3EBDD', zIndex: 3 }),
      label({ x: 50, y: 23.5, width: 30, height: 2.4, role: 'brand', text: 'قَبَس', color: '#8B7663', fontFamily: SANS, fontSize: 22, zIndex: 3 }),
      headline({ x: 50, y: 42, width: 84, height: 18, role: 'heading', text: 'كِتابُ الأُسْبوع', color: '#4A3426', fontFamily: SERIF, fontSize: 120, fontWeight: 900, lineHeight: 1.25, zIndex: 3 }),
      paragraph({ x: 50, y: 56, width: 76, height: 9, role: 'body', text: 'صَفْحَةٌ واحِدَةٌ كُلَّ يَوْمٍ تَصْنَعُ قارِئًا جَديدًا.', color: '#4A3426', fontFamily: SANS, fontSize: 38, textAlign: 'center', lineHeight: 1.6, zIndex: 3 }),
      label({ x: 50, y: 70, width: 40, height: 2.4, role: 'ornament', text: '───  ◆  ───', color: '#9C6B3F', fontFamily: '"DejaVu Sans", sans-serif', fontSize: 20, letterSpacing: 0, zIndex: 3 }),
      paragraph({ x: 50, y: 88, width: 70, height: 3.4, role: 'meta', text: 'كُلَّ جُمُعَة  •  مَكْتَبَةُ قَبَس', color: '#8B7663', fontFamily: SANS, fontSize: 24, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
    ],
  },

  // The plain diwan sheet: soft grey paper, the sadr on the right and the ajuz lower on the left, like a printed diwan.
  {
    id: 'diwan-sheet',
    name: 'Diwan Sheet',
    refId: 'SP3',
    description: 'Soft grey paper, the first half-line high on the right and the second lower on the left like a printed diwan, a small name in the top corner.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    defaultTextureId: 'laid-paper',
    palette: { paper: '#E3E1DC', ink: '#2A2A2A', accent: '#6B5B45', muted: '#8E8B85' },
    buildElements: () => [
      logo({ x: 88, y: 6, width: 14, height: 3, role: 'brand', text: BRAND, color: '#2A2A2A', fontFamily: KUFI, fontSize: 22, textAlign: 'right', zIndex: 3 }),
      label({ x: 88, y: 9, width: 14, height: 1.8, role: 'meta', text: '@qab.asa', color: '#8E8B85', fontSize: 13, letterSpacing: 1, textAlign: 'right', zIndex: 3 }),
      paragraph({ x: 60, y: 40, width: 72, height: 8, role: 'quote', text: 'أَعَزُّ مَكانٍ في الدُّنى سَرْجُ سابِحٍ', color: '#2A2A2A', fontFamily: NASKH, fontSize: 56, textAlign: 'right', lineHeight: 1.6, zIndex: 3 }),
      paragraph({ x: 40, y: 52, width: 72, height: 8, role: 'quote', text: 'وَخَيْرُ جَليسٍ في الزَّمانِ كِتابُ', color: '#2A2A2A', fontFamily: NASKH, fontSize: 56, textAlign: 'left', lineHeight: 1.6, zIndex: 3 }),
      paragraph({ x: 50, y: 64, width: 40, height: 3.4, role: 'poet', text: 'المُتَنَبِّي', color: '#6B5B45', fontFamily: SANS, fontSize: 24, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
    ],
  },

  // Photo with a bold caption block: a soft mint block at the bottom, dark green words, a small yellow tag above it.
  {
    id: 'caption-block',
    name: 'Caption Block',
    refId: 'SP4',
    description: 'Full photo, a solid mint block across the lower third with a bold dark-green headline, a small yellow tag on its edge and the brand mark under it.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#0F3D2E', ink: '#0F3D2E', accent: '#F1E04B', muted: '#5C7F70', panel: '#A9E2C6' },
    buildElements: () => [
      imageSlot({ x: 50, y: 40, width: 100, height: 80, role: 'background', src: '/api/photos/file/study-night', fit: 'cover', fadeMask: false, zIndex: 0 }),
      paragraph({ x: 50, y: 82, width: 100, height: 36, role: 'frame', text: '', boxed: true, boxBg: '#A9E2C6', boxRadius: 0, zIndex: 1 }),
      label({ x: 80, y: 66, width: 26, height: 3.4, role: 'topic-label', text: 'سُؤالُ اليَوْم', color: '#0F3D2E', fontFamily: SANS, fontSize: 26, fontWeight: 700, boxed: true, boxBg: '#F1E04B', boxRadius: 4, letterSpacing: 0, zIndex: 3 }),
      headline({ x: 50, y: 79, width: 84, height: 16, role: 'heading', text: 'لِماذا نَحْفَظُ الشِّعْرَ\nأَسْرَعَ مِنَ النَّثْر؟', color: '#0F3D2E', fontFamily: SANS, fontSize: 72, fontWeight: 800, lineHeight: 1.35, zIndex: 3 }),
      logo({ x: 50, y: 94, width: 14, height: 3, role: 'brand', text: BRAND, color: '#0F3D2E', fontFamily: KUFI, fontSize: 20, zIndex: 3 }),
    ],
  },

  // Black quote poster: a photo on the left in deep shadow, big quote mark, a tall stack of heavy white words on the right.
  {
    id: 'night-quote',
    name: 'Night Quote',
    refId: 'SP5',
    description: 'Black poster, a darkened photo on the left half, a large quote mark and a tall stack of heavy white words on the right, the speaker and brand small at the bottom.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#0B0B0C', ink: '#FFFFFF', accent: '#FFFFFF', muted: '#9A9A9A' },
    buildElements: () => [
      imageSlot({ x: 30, y: 50, width: 60, height: 100, role: 'background', src: '/api/photos/file/study-night', fit: 'cover', fadeMask: false, darken: 68, darkenColor: '#0B0B0C', zIndex: 0 }),
      label({ x: 78, y: 16, width: 16, height: 7, role: 'ornament', text: '❝', color: '#FFFFFF', fontFamily: '"DejaVu Sans", sans-serif', fontSize: 110, letterSpacing: 0, zIndex: 3 }),
      headline({ x: 74, y: 50, width: 44, height: 56, role: 'quote', text: 'العِلْمُ\nصَيْدٌ\nوَالكِتابَةُ\nقَيْدُه', color: '#FFFFFF', fontFamily: SANS, fontSize: 96, fontWeight: 800, textAlign: 'right', lineHeight: 1.2, zIndex: 3 }),
      paragraph({ x: 74, y: 82, width: 44, height: 3.4, role: 'poet', text: 'الإمامُ الشّافِعيّ', color: '#9A9A9A', fontFamily: SANS, fontSize: 24, textAlign: 'right', lineHeight: 1.3, zIndex: 3 }),
      logo({ x: 88, y: 94, width: 14, height: 3, role: 'brand', text: BRAND, color: '#FFFFFF', fontFamily: KUFI, fontSize: 22, textAlign: 'right', zIndex: 3 }),
    ],
  },

  // Cinematic photo, white words, one word marked in a warm orange bar.
  {
    id: 'ember-word',
    name: 'Ember Word',
    refId: 'SP6',
    description: 'A dark cinematic photo, a short white line in the lower half with one word on a warm orange bar, a thin rule and the brand.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#120E0B', ink: '#FFFFFF', accent: '#E0662F', muted: '#B9AFA6', highlight: '#E0662F' },
    buildElements: () => [
      imageSlot({ x: 50, y: 50, width: 100, height: 100, role: 'background', src: '/api/photos/file/study-night', fit: 'cover', fadeMask: false, darken: 62, darkenColor: '#120E0B', zIndex: 0 }),
      headline({ x: 50, y: 68, width: 84, height: 18, role: 'quote', text: 'يا أَيُّها الرَّجُلُ المُعَلِّمُ ==غَيْرَهُ==', color: '#FFFFFF', fontFamily: SERIF, fontSize: 80, fontWeight: 900, lineHeight: 1.5, highlightColor: '#E0662F', highlightHeight: 70, highlightLift: 10, shadow: true, zIndex: 3 }),
      paragraph({ x: 50, y: 80, width: 50, height: 3.4, role: 'poet', text: 'أَبو الأَسْوَدِ الدُّؤَلِيّ', color: '#B9AFA6', fontFamily: SANS, fontSize: 24, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
      rule({ x: 50, y: 90, width: 20, height: 0.3, color: '#B9AFA6', thickness: 1, opacity: 0.6, zIndex: 2 }),
      logo({ x: 50, y: 94, width: 14, height: 3, role: 'brand', text: BRAND, color: '#FFFFFF', fontFamily: KUFI, fontSize: 20, zIndex: 3 }),
    ],
  },
];

export const STUDIO_PICKS_AR: Record<string, { name: string; description: string }> = {
  'ink-tile': { name: 'البلاطة الحبرية', description: 'خلفية فحمية بحرف ضخم باهت خلفها، بيت أبيض بخط نسخ وكلمة واحدة بالذهبي، واسم الشاعر صغيرًا تحته.' },
  'bookshop-cream': { name: 'كريمي المكتبة', description: 'ورق كريمي دافئ، ختم دائري في الأعلى، عنوان بني كبير، سطر قصير، فاصل ─── ◆ ─── وسطر معلومات صغير.' },
  'diwan-sheet': { name: 'ورقة الديوان', description: 'ورق رمادي هادئ، الصدر عاليًا يمينًا والعجز أخفض يسارًا كالديوان المطبوع، واسم صغير في الزاوية.' },
  'caption-block': { name: 'كتلة العنوان', description: 'صورة كاملة وكتلة نعناعية في الثلث السفلي بعنوان أخضر داكن عريض، ووسم أصفر صغير على حافتها.' },
  'night-quote': { name: 'اقتباس ليلي', description: 'ملصق أسود، صورة معتمة في النصف الأيسر، علامة اقتباس كبيرة وكلمات بيضاء عريضة متراصة على اليمين.' },
  'ember-word': { name: 'الكلمة الجمرة', description: 'صورة سينمائية داكنة، سطر أبيض قصير وكلمة واحدة على شريط برتقالي دافئ، وخط رفيع والعلامة.' },
};
