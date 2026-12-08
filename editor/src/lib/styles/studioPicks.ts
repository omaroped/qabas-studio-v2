import { StylePreset, AnyElement, PathPart } from '../editor/types';
import { verse, headline, paragraph, label, logo, imageSlot, uid, BRAND } from '../editor/elements';

// The studio's own first-look layouts (2026-12-08, second pass). Each one shows off a different set of the
// studio's tools so a visitor sees what the editor can do at first glance:
//   mihrab mask + gold halo + coloured tashkeel · duotone photo + hollow outlined letters + text on an arc ·
//   hand-drawn vector frame + marker highlight · gradient tag + custom glow + kashida justification ·
//   a round medallion card over marbled paper · a blurred photo under a sharp arch-masked copy.
// The pictures were made for the studio (templates/backgrounds/qabas_*.jpg, no people). Texts: classical lines.
const PH = (name: string) => `/api/photos/file/qabas-${name}`;
// Omar's professional fonts on the laptop; each name is followed by the open font the web edition draws instead.
const SERIF = 'thmanyah serif display';
const NASKH = 'NT Panorama Naskh';
const SANS = 'thmanyah sans';
const LOGO = 'OYMandisa'; // the font the قبس logo was drawn from
const MILAN = 'Milan Display Swashes';
const SWASH = 'Thick Naskh Swash';
const ASAL = 'Asal Arabic ITF';

/** A vector drawing in a 0–100 box (the same element the pen and the assistant make). */
const drawing = (o: { x: number; y: number; width: number; height: number; parts: PathPart[]; zIndex: number; opacity?: number; name: string }): AnyElement => ({
  id: uid(), type: 'path', role: 'ornament', x: o.x, y: o.y, width: o.width, height: o.height, rotation: 0,
  opacity: o.opacity ?? 1, zIndex: o.zIndex, points: [], color: '#000000', thickness: 2, parts: o.parts, name: o.name,
});

/** An eight-pointed star (two squares) centred at cx,cy with radius r, in the drawing's 0–100 box. */
const star8 = (cx: number, cy: number, r: number) => {
  const pt = (a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  const sq = (o: number) => `M${pt(o)} L${pt(o + Math.PI / 2)} L${pt(o + Math.PI)} L${pt(o + 1.5 * Math.PI)} Z`;
  return `${sq(0)} ${sq(Math.PI / 4)}`;
};

export const STUDIO_PICKS: StylePreset[] = [
  // A film poster: the colonnade fills the page, one giant gold word glows in the sky of the first arch, the bayt sits on the dark floor.
  {
    id: 'colonnade-poster',
    name: 'Colonnade Poster',
    refId: 'SP7',
    description: 'A full-page night colonnade like a film poster: one giant glowing gold word in the sky of the first arch, the floor fading into deep navy under the bayt.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#081022', ink: '#F5EBD7', accent: '#F0C46A', muted: '#9AA6C0' },
    buildElements: () => [
      imageSlot({ x: 50, y: 50, width: 100, height: 100, role: 'background', src: PH('arches'), fit: 'cover', fadeMask: false, brightness: 88, contrast: 108, zIndex: 0 }),
      paragraph({ x: 50, y: 50, width: 100, height: 100, role: 'frame', text: '', boxed: true, boxRadius: 0,
        boxBg: 'linear-gradient(to bottom, #08102299 0%, #08102200 22%, #08102200 40%, #081022D9 58%, #081022 76%)', zIndex: 1 }),
      logo({ x: 50, y: 96, width: 20, height: 3, role: 'brand', text: BRAND, color: '#F0C46A', fontFamily: LOGO, fontSize: 28, zIndex: 3 }),
      headline({ x: 50, y: 59, width: 100, height: 28, role: 'ornament', name: 'Big word', text: 'الصَّبْر', hideTashkeel: true, color: '#F6D27E', fontFamily: SWASH, fontSize: 340, fontWeight: 700, lineHeight: 1.2,
        shadowBlur: 60, shadowX: 0, shadowY: 0, shadowColor: '#F0B44ACC', zIndex: 3 }),
      verse({ x: 50, y: 80, width: 88, height: 14, role: 'quote', text: 'وَلا تَجْزَعْ لِحادِثَةِ اللَّيالي\nفَما لِحَوادِثِ الدُّنْيا بَقاءُ', color: '#F5EBD7',
        tashkeelColor: '#F0C46A', fontFamily: NASKH, fontSize: 80, lineHeight: 1.7, shadow: true, zIndex: 3 }),
      paragraph({ x: 50, y: 90.5, width: 56, height: 3, role: 'poet', text: 'الإمامُ الشّافِعيّ · ت ٢٠٤ هـ', color: '#C9D1E3', fontFamily: SANS, fontSize: 30, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
    ],
  },

  // Pure type: one word repeated down the page as fading outlines, like a ripple, landing in solid colour.
  {
    id: 'word-echo',
    name: 'Word Echo',
    refId: 'SP8',
    description: 'No photo: one word repeated down a deep oxblood page as fading gold outlines, like a ripple, landing as a solid word, with the bayt under it.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#3A0F14', ink: '#F7E6CF', accent: '#E8B65C', muted: '#C08F86' },
    buildElements: () => [
      ...[14, 27, 40].map((y, i) => headline({ x: 50, y, width: 100, height: 26, role: 'ornament', name: `Echo ${i + 1}`, text: 'صَبْر', hideTashkeel: true,
        color: '#E8B65C00', strokeWidth: 2.5, strokeColor: '#E8B65C', opacity: [0.16, 0.34, 0.6][i], fontFamily: MILAN, fontSize: 520, fontWeight: 900, lineHeight: 1, zIndex: 1 + i })),
      headline({ x: 50, y: 53, width: 100, height: 26, role: 'ornament', name: 'Big word', text: 'صَبْر', hideTashkeel: true, color: '#F3C771', fontFamily: MILAN, fontSize: 520, fontWeight: 900, lineHeight: 1,
        shadowBlur: 40, shadowX: 0, shadowY: 0, shadowColor: '#E8B65C55', zIndex: 5 }),
      verse({ x: 50, y: 77, width: 86, height: 12, role: 'quote', text: 'فَإِنَّ الصَّبْرَ مِنَ الإيمانِ\nكَالرَّأْسِ مِنَ الجَسَدِ', color: '#F7E6CF',
        tashkeelColor: '#E8B65C', fontFamily: NASKH, fontSize: 64, lineHeight: 1.7, zIndex: 5 }),
      paragraph({ x: 50, y: 87, width: 60, height: 3, role: 'poet', text: 'عَلِيُّ بْنُ أَبي طالِب · نَهْجُ البَلاغَة', color: '#E2B9AE', fontFamily: SANS, fontSize: 30, textAlign: 'center', lineHeight: 1.3, zIndex: 5 }),
      logo({ x: 50, y: 94, width: 20, height: 3, role: 'brand', text: BRAND, color: '#E8B65C', fontFamily: LOGO, fontSize: 26, zIndex: 5 }),
    ],
  },

  // A magazine cover cut in two: the dunes above a straight horizon, a solid night block below, the word sitting right on the seam.
  {
    id: 'horizon-seam',
    name: 'Horizon Seam',
    refId: 'SP9',
    description: 'A magazine page cut in two: blue-hour dunes above a straight line, a solid night block below, one apricot word sitting right on the seam, the bayt in the block.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#141530', ink: '#F7E2C6', accent: '#F3A86B', muted: '#9C98C2' },
    buildElements: () => [
      imageSlot({ x: 50, y: 30, width: 100, height: 60, role: 'background', src: PH('dunes'), fit: 'cover', objectPosition: 'bottom', fadeMask: false, saturation: 110, zIndex: 0 }),
      logo({ x: 50, y: 5.5, width: 20, height: 3, role: 'brand', text: BRAND, color: '#F7E2C6', fontFamily: LOGO, fontSize: 30, zIndex: 3 }),
      headline({ x: 50, y: 56, width: 100, height: 34, role: 'ornament', name: 'Big word', text: 'رِحْلَة', hideTashkeel: true, color: '#F3A86B', fontFamily: SERIF, fontSize: 470, fontWeight: 900, lineHeight: 1,
        shadowBlur: 50, shadowX: 0, shadowY: 0, shadowColor: '#141530AA', zIndex: 3 }),
      verse({ x: 50, y: 82.5, width: 86, height: 12, role: 'quote', text: 'سافِرْ تَجِدْ عِوَضًا عَمَّنْ تُفارِقُهُ\nوَانْصَبْ فَإِنَّ لَذيذَ العَيْشِ في النَّصَبِ', color: '#F7E2C6',
        tashkeelColor: '#F3A86B', fontFamily: NASKH, fontSize: 62, lineHeight: 1.7, zIndex: 3 }),
      paragraph({ x: 50, y: 93, width: 56, height: 3, role: 'poet', text: 'الإمامُ الشّافِعيّ · ت ٢٠٤ هـ', color: '#C4C0E4', fontFamily: SANS, fontSize: 30, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
    ],
  },

  // Zellige fills the page; a solid night ribbon with gold edges runs across it, holding one giant word and the bayt.
  {
    id: 'zellige-ribbon',
    name: 'Zellige Ribbon',
    refId: 'SP10',
    description: 'Zellige tilework fills the page; a wide night-teal ribbon with thin gold edges runs straight across it, holding one giant gold word and the bayt.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#0B2426', ink: '#F4EDE0', accent: '#E2B65E', muted: '#8FB0AA' },
    buildElements: () => [
      imageSlot({ x: 50, y: 50, width: 100, height: 100, role: 'background', src: PH('zellige'), fit: 'cover', fadeMask: false, brightness: 82, saturation: 108, zIndex: 0 }),
      paragraph({ x: 50, y: 53, width: 100, height: 48, role: 'frame', text: '', boxed: true, boxBg: '#0B2426', boxRadius: 0,
        shadowBlur: 60, shadowY: 0, shadowColor: '#000000AA', zIndex: 1 }),
      drawing({ x: 50, y: 53, width: 100, height: 48, zIndex: 2, name: 'Gold edges', parts: [
        { d: 'M0 0.6 L100 0.6', stroke: '#E2B65E', thickness: 3 }, { d: 'M0 99.4 L100 99.4', stroke: '#E2B65E', thickness: 3 },
      ] }),
      logo({ x: 50, y: 33.5, width: 20, height: 3, role: 'brand', text: BRAND, color: '#E2B65E', fontFamily: LOGO, fontSize: 28, zIndex: 3 }),
      headline({ x: 50, y: 46, width: 100, height: 22, role: 'ornament', name: 'Big word', text: 'هِمَّة', hideTashkeel: true, color: '#E9C16E', fontFamily: ASAL, fontSize: 420, fontWeight: 700, lineHeight: 1.1,
        shadowBlur: 40, shadowX: 0, shadowY: 0, shadowColor: '#E2B65E55', zIndex: 3 }),
      verse({ x: 50, y: 65, width: 86, height: 11, role: 'quote', text: 'وَإِذا كانَتِ النُّفوسُ كِبارًا\nتَعِبَتْ في مُرادِها الأَجْسامُ', color: '#F4EDE0',
        tashkeelColor: '#E2B65E', fontFamily: NASKH, fontSize: 60, lineHeight: 1.7, zIndex: 3 }),
      paragraph({ x: 50, y: 73, width: 50, height: 3, role: 'poet', text: 'المُتَنَبِّي · ت ٣٥٤ هـ', color: '#B9D3CD', fontFamily: SANS, fontSize: 28, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
    ],
  },

  // A book page: a giant crimson Ruqaa word across the top, the painted pomegranate under it, one phrase under a yellow marker.
  {
    id: 'pomegranate-editorial',
    name: 'Pomegranate Editorial',
    refId: 'SP11',
    description: 'A painted pomegranate on cotton paper like a book page: one giant crimson Ruqaa word across the top, the quote under it with one phrase under a yellow marker.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#F3EADB', ink: '#3B2A22', accent: '#9E2B2B', muted: '#8A7464', highlight: '#FFF38C' },
    buildElements: () => [
      imageSlot({ x: 50, y: 68, width: 100, height: 64, role: 'background', src: PH('botanical'), fit: 'cover', fadeMask: false, zIndex: 0 }),
      headline({ x: 50, y: 12, width: 100, height: 20, role: 'ornament', name: 'Big word', text: 'كِتاب', hideTashkeel: true, color: '#9E2B2B', fontFamily: SWASH, fontSize: 420, fontWeight: 700, lineHeight: 1.1, zIndex: 3 }),
      paragraph({ x: 50, y: 29, width: 86, height: 12, role: 'quote', text: 'الكِتابُ ==بُسْتانٌ يُحْمَلُ في رُدْن==،\nوَرَوْضَةٌ تُقَلَّبُ في حِجْر.', color: '#3B2A22',
        fontFamily: NASKH, fontSize: 62, textAlign: 'center', lineHeight: 1.8, highlightColor: '#FFF38C', highlightHeight: 42, highlightLift: 6, zIndex: 3 }),
      paragraph({ x: 50, y: 37.5, width: 50, height: 3, role: 'poet', text: 'الجاحِظ · كِتابُ الحَيَوان', color: '#6E5646', fontFamily: SANS, fontSize: 30, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
      logo({ x: 14, y: 95, width: 18, height: 3, role: 'brand', text: BRAND, color: '#9E2B2B', fontFamily: LOGO, fontSize: 28, textAlign: 'left', zIndex: 3 }),
    ],
  },

  // Marbled paper fills the page; one giant cream word with a hard indigo poster shadow, a cream strip at the foot.
  {
    id: 'ebru-poster',
    name: 'Ebru Poster',
    refId: 'SP12',
    description: 'Indigo and saffron marbled paper fills the page; one giant cream word with a hard indigo poster shadow, and a cream strip at the foot with a short line.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'laid-paper',
    palette: { paper: '#F5ECDC', ink: '#1F2A5C', accent: '#C2531E', muted: '#7A6A58' },
    buildElements: () => [
      imageSlot({ x: 50, y: 50, width: 100, height: 100, role: 'background', src: PH('marbling'), fit: 'cover', fadeMask: false, saturation: 112, zIndex: 0 }),
      headline({ x: 50, y: 40, width: 100, height: 52, role: 'ornament', name: 'Big word', text: 'قَلَم', hideTashkeel: true, color: '#F7EEDD', fontFamily: MILAN, fontSize: 700, fontWeight: 900, lineHeight: 1,
        shadowBlur: 0, shadowX: 16, shadowY: 16, shadowColor: '#1F2A5C', zIndex: 3 }),
      paragraph({ x: 50, y: 89, width: 100, height: 22, role: 'frame', text: '', boxed: true, boxBg: '#F5ECDC', boxRadius: 0, zIndex: 1 }),
      paragraph({ x: 50, y: 84, width: 88, height: 5.5, role: 'body', text: 'وَالسَّيْفُ وَالرُّمْحُ وَالقِرْطاسُ وَالقَلَمُ', color: '#1F2A5C', fontFamily: NASKH, fontSize: 58, fontWeight: 700, textAlign: 'center', lineHeight: 1.4, zIndex: 3 }),
      paragraph({ x: 50, y: 89.6, width: 50, height: 3, role: 'poet', text: 'المُتَنَبِّي · ت ٣٥٤ هـ', color: '#C2531E', fontFamily: SANS, fontSize: 30, fontWeight: 700, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
      logo({ x: 50, y: 95.4, width: 20, height: 3, role: 'brand', text: BRAND, color: '#1F2A5C', fontFamily: LOGO, fontSize: 28, zIndex: 3 }),
    ],
  },

  // Zellige in a mihrab window with a gold halo, the bayt under it with its tashkeel in gold.
  {
    id: 'zellige-mihrab',
    name: 'Zellige Mihrab',
    refId: 'SP1',
    description: 'Deep teal night, a zellige photo cut into a mihrab window with a gold halo behind it, two gold stars, the bayt in ivory Naskh with its tashkeel in gold.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#0C2426', ink: '#F4EDE0', accent: '#D6AE5C', muted: '#8FA8A3' },
    buildElements: () => [
      logo({ x: 50, y: 5, width: 20, height: 3.4, role: 'brand', text: BRAND, color: '#D6AE5C', fontFamily: 'OYMandisa', fontSize: 40, zIndex: 3 }),
      imageSlot({ x: 50, y: 36, width: 60, height: 52, role: 'portrait', src: PH('zellige'), fit: 'cover', fadeMask: false, maskShape: 'mihrab',
        halo: true, haloColor: '#17403F', haloSize: 130, haloY: 52, shadow: true, saturation: 112, zIndex: 2 }),
      drawing({ x: 50, y: 36, width: 88, height: 52, zIndex: 1, opacity: 0.9, name: 'Stars', parts: [
        { d: star8(3, 52, 2.8), fill: '#D6AE5C' }, { d: star8(97, 52, 2.8), fill: '#D6AE5C' },
      ] }),
      verse({ x: 50, y: 75.5, width: 90, height: 20, role: 'quote', text: 'إِذا غامَرْتَ في شَرَفٍ مَرومِ\nفَلا تَقْنَعْ بِما دونَ النُّجومِ', color: '#F4EDE0',
        tashkeelColor: '#D6AE5C', fontFamily: NASKH, fontSize: 92, lineHeight: 1.6, zIndex: 3 }),
      paragraph({ x: 50, y: 91, width: 56, height: 4.4, role: 'poet', text: 'المُتَنَبِّي · ت ٣٥٤ هـ', color: '#D6AE5C', fontFamily: SANS, fontSize: 44, fontWeight: 700, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
    ],
  },

  // Dunes mapped onto two colours, one giant hollow word, a small line bent on an arc above it.
  {
    id: 'dune-duotone',
    name: 'Dune Duotone',
    refId: 'SP2',
    description: 'A dune photo mapped onto deep violet and apricot (duotone), one giant hollow word drawn only with its outline, a small line bent on an arc above it.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#1D1238', ink: '#FBE3C8', accent: '#F4A66A', muted: '#C9A9C2' },
    buildElements: () => [
      imageSlot({ x: 50, y: 50, width: 100, height: 100, role: 'background', src: PH('dunes'), fit: 'cover', fadeMask: false,
        duotone: true, duoDark: '#1D1238', duoLight: '#F7B47A', contrast: 112, zIndex: 0 }),
      label({ x: 50, y: 11, width: 34, height: 9, role: 'topic-label', text: 'لِلسَّفَرِ خَمْسُ فَوائِد', color: '#F4A66A', fontFamily: SERIF, fontSize: 48, fontWeight: 700, letterSpacing: 0, arc: 160, zIndex: 3 }),
      headline({ x: 50, y: 27, width: 94, height: 22, role: 'heading', text: 'سَفَر', hideTashkeel: true, color: '#FBE3C800', strokeWidth: 3, strokeColor: '#FBE3C8',
        fontFamily: SERIF, fontSize: 300, fontWeight: 900, lineHeight: 1.1, zIndex: 3 }),
      paragraph({ x: 50, y: 46.5, width: 90, height: 15, role: 'body', text: 'تَغَرَّبْ عَنِ الأَوْطانِ في طَلَبِ العُلا\nوَسافِرْ فَفي الأَسْفارِ خَمْسُ فَوائِدِ', color: '#FFF1DE',
        fontFamily: NASKH, fontSize: 70, textAlign: 'center', lineHeight: 1.6, shadow: true, zIndex: 3 }),
      paragraph({ x: 50, y: 57, width: 56, height: 4.2, role: 'poet', text: 'الإمامُ الشّافِعيّ · ت ٢٠٤ هـ', color: '#F4A66A', fontFamily: SANS, fontSize: 42, fontWeight: 700, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
      logo({ x: 50, y: 94, width: 20, height: 3.4, role: 'brand', text: BRAND, color: '#FBE3C8', fontFamily: 'OYMandisa', fontSize: 34, zIndex: 3 }),
    ],
  },

  // A painted pomegranate page: a hand-drawn crimson frame, a Ruqaa title, one phrase under a yellow marker.
  {
    id: 'pomegranate-page',
    name: 'Pomegranate Page',
    refId: 'SP3',
    description: 'A painted pomegranate branch on cotton paper, a hand-drawn crimson double frame with corner stars, a Ruqaa title and one phrase under a yellow marker.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'cotton-paper',
    palette: { paper: '#F3EADB', ink: '#3B2A22', accent: '#9E2B2B', muted: '#8A7464', highlight: '#FFF38C' },
    buildElements: () => [
      imageSlot({ x: 50, y: 50, width: 100, height: 100, role: 'background', src: PH('botanical'), fit: 'cover', fadeMask: false, zIndex: 0 }),
      drawing({ x: 50, y: 50, width: 92, height: 94, zIndex: 1, name: 'Frame', parts: [
        { d: 'M1 1 L99 1 L99 99 L1 99 Z', stroke: '#9E2B2B', thickness: 3 },
        { d: 'M2.6 2 L97.4 2 L97.4 98 L2.6 98 Z', stroke: '#9E2B2B', thickness: 1 },
        { d: star8(1, 1, 2.2), fill: '#9E2B2B' }, { d: star8(99, 1, 2.2), fill: '#9E2B2B' },
        { d: star8(1, 99, 2.2), fill: '#9E2B2B' }, { d: star8(99, 99, 2.2), fill: '#9E2B2B' },
      ] }),
      label({ x: 50, y: 6.6, width: 50, height: 3, role: 'topic-label', text: 'دَفْتَرُ الكُتُب · بَيْتٌ وَمَعْنى', color: '#6E5646', fontFamily: SANS, fontSize: 28, fontWeight: 700, textAlign: 'center', letterSpacing: 0, zIndex: 3 }),
      headline({ x: 50, y: 15.2, width: 80, height: 9.5, role: 'heading', text: 'خَيْرُ جَليس', color: '#9E2B2B', fontFamily: SWASH, fontSize: 130, fontWeight: 700, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
      paragraph({ x: 29, y: 33, width: 48, height: 26, role: 'quote', text: 'أَعَزُّ مَكانٍ في الدُّنى\nسَرْجُ سابِحٍ\n==وَخَيْرُ جَليسٍ==\n==في الزَّمانِ كِتابُ==', color: '#3B2A22',
        fontFamily: NASKH, fontSize: 70, textAlign: 'right', lineHeight: 1.55, highlightColor: '#FFF38C', highlightHeight: 42, highlightLift: 6, zIndex: 3 }),
      paragraph({ x: 22, y: 48.5, width: 32, height: 3.6, role: 'poet', text: '— المُتَنَبِّي', color: '#9E2B2B', fontFamily: SANS, fontSize: 40, fontWeight: 700, textAlign: 'right', lineHeight: 1.3, zIndex: 3 }),
      logo({ x: 50, y: 93.6, width: 20, height: 3, role: 'brand', text: BRAND, color: '#9E2B2B', fontFamily: LOGO, fontSize: 30, zIndex: 3 }),
    ],
  },

  // A dark manuscript still life, a gold gradient tag, a glowing Naskh line, and a justified paragraph stretched with kashida.
  {
    id: 'manuscript-glow',
    name: 'Manuscript Glow',
    refId: 'SP4',
    description: 'An old open book with a reed pen in low light, a gold gradient tag, a glowing Naskh title and a justified paragraph filled with kashida instead of wide gaps.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#140D08', ink: '#F2E3C6', accent: '#E0B562', muted: '#A48B6A' },
    buildElements: () => [
      imageSlot({ x: 50, y: 50, width: 100, height: 100, role: 'background', src: PH('manuscript'), fit: 'cover', fadeMask: false, brightness: 92, zIndex: 0 }),
      paragraph({ x: 50, y: 30, width: 100, height: 60, role: 'frame', text: '', boxed: true, boxRadius: 0,
        boxBg: 'linear-gradient(to bottom, #140D08E6 0%, #140D08B3 55%, #140D0800 100%)', zIndex: 1 }),
      label({ x: 50, y: 5.5, width: 30, height: 3.8, role: 'topic-label', text: 'في طَلَبِ العِلْم', color: '#2A1A0C', fontFamily: SANS, fontSize: 30, fontWeight: 700, letterSpacing: 0,
        boxed: true, boxBg: 'linear-gradient(90deg, #F6D58E, #C98F3A)', boxRadius: 40, zIndex: 3 }),
      headline({ x: 50, y: 14.5, width: 78, height: 10, role: 'heading', text: 'العِلْمُ صَيْدٌ وَالكِتابَةُ قَيْدُه', color: '#F6DFA8', fontFamily: SERIF, fontSize: 96, fontWeight: 900, lineHeight: 1.4,
        shadowBlur: 34, shadowX: 0, shadowY: 0, shadowColor: '#E0B562AA', zIndex: 3 }),
      paragraph({ x: 50, y: 30, width: 70, height: 21, role: 'body', text: 'قَيِّدْ صُيودَكَ بِالحِبالِ الواثِقَة، فَمِنَ الحَماقَةِ أَنْ تَصيدَ غَزالَةً وَتَتْرُكَها بَيْنَ الخَلائِقِ طالِقَة.', color: '#F2E6CF',
        fontFamily: NASKH, fontSize: 54, textAlign: 'justify', kashida: true, lineHeight: 1.9, zIndex: 3 }),
      paragraph({ x: 50, y: 43.5, width: 56, height: 4, role: 'poet', text: 'يُنْسَبُ لِلإمامِ الشّافِعيّ', color: '#E0B562', fontFamily: SANS, fontSize: 40, fontWeight: 700, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
      logo({ x: 50, y: 95, width: 20, height: 3.4, role: 'brand', text: BRAND, color: '#E0B562', fontFamily: 'OYMandisa', fontSize: 34, zIndex: 3 }),
    ],
  },

  // Ebru marbled paper with a round ivory medallion: a line bent along its top, one big Ruqaa word, a small line under it.
  {
    id: 'ebru-medallion',
    name: 'Ebru Medallion',
    refId: 'SP5',
    description: 'Indigo and saffron marbled paper, a round ivory medallion in the middle with a thin gold ring, a line bent along its top, one big Ruqaa word in indigo and a small line under it.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'laid-paper',
    palette: { paper: '#F5ECDC', ink: '#1F2A5C', accent: '#C2531E', muted: '#7A6A58' },
    buildElements: () => [
      imageSlot({ x: 50, y: 50, width: 100, height: 100, role: 'background', src: PH('marbling'), fit: 'cover', fadeMask: false, saturation: 115, zIndex: 0 }),
      paragraph({ x: 50, y: 50, width: 74, height: 59.2, role: 'frame', text: '', boxed: true, boxBg: 'radial-gradient(circle, #FBF5EA 0%, #F2E6D2 100%)',
        boxBorder: '6px solid #D9A441', boxRadius: 1000, shadowBlur: 40, shadowY: 12, shadowColor: '#1F2A5C66', zIndex: 1 }),
      label({ x: 50, y: 29, width: 36, height: 8, role: 'topic-label', text: 'مِنْ حِكَمِ العَرَب', color: '#C2531E', fontFamily: SERIF, fontSize: 54, fontWeight: 700, letterSpacing: 0, arc: 150, zIndex: 3 }),
      headline({ x: 50, y: 49, width: 54, height: 26, role: 'heading', text: 'بَيان', hideTashkeel: true, color: '#1F2A5C', fontFamily: MILAN, fontSize: 440, fontWeight: 900, lineHeight: 1, zIndex: 3 }),
      paragraph({ x: 50, y: 67.5, width: 58, height: 5, role: 'body', text: '«القَلَمُ أَحَدُ اللِّسانَيْن»', color: '#1F2A5C', fontFamily: SERIF, fontSize: 52, fontWeight: 700, textAlign: 'center', lineHeight: 1.4, zIndex: 3 }),
      paragraph({ x: 50, y: 94, width: 16, height: 4.4, role: 'frame', text: '', boxed: true, boxBg: '#1F2A5C', boxRadius: 1000, zIndex: 2 }),
      logo({ x: 50, y: 94, width: 14, height: 3.4, role: 'brand', text: BRAND, color: '#F5ECDC', fontFamily: LOGO, fontSize: 34, zIndex: 3 }),
    ],
  },

  // Lantern arches: the photo blurred and dimmed fills the page, the same photo sharp inside an arch window.
  {
    id: 'lantern-arch',
    name: 'Lantern Arch',
    refId: 'SP6',
    description: 'The lantern colonnade blurred and dimmed behind everything, the same photo sharp inside an arch window with a soft shadow, a white title and a small line under it.',
    defaultFormat: 'feed',
    keepsOwnLook: true,
    autoStack: false,
    defaultTextureId: 'fine-dark-grain',
    palette: { paper: '#0E1630', ink: '#FFFFFF', accent: '#F0C477', muted: '#B9C1D6' },
    buildElements: () => [
      imageSlot({ x: 50, y: 50, width: 100, height: 100, role: 'background', src: PH('arches'), fit: 'cover', fadeMask: false, blur: 60, darken: 72, darkenColor: '#0E1630', saturation: 110, zIndex: 0 }),
      // a navy vignette over the blurred photo: only a warm glow stays behind the arch, the edges sink into night
      paragraph({ x: 50, y: 50, width: 100, height: 100, role: 'frame', text: '', boxed: true, boxBg: 'radial-gradient(ellipse 70% 55% at 50% 36%, #0E163000 0%, #0E1630B3 60%, #0E1630 100%)', zIndex: 1 }),
      imageSlot({ x: 50, y: 32, width: 60, height: 54, role: 'portrait', src: PH('arches'), fit: 'cover', fadeMask: false, maskShape: 'arch', shadow: true, zIndex: 2 }),
      headline({ x: 50, y: 66.5, width: 90, height: 10, role: 'heading', text: 'سَهَرُ اللَّيالي', color: '#FFFFFF', fontFamily: ASAL, fontSize: 140, fontWeight: 900, lineHeight: 1.2, hideTashkeel: true, zIndex: 3 }),
      verse({ x: 50, y: 79, width: 86, height: 12, role: 'quote', text: 'بِقَدْرِ الكَدِّ تُكْتَسَبُ المَعالي\nوَمَنْ طَلَبَ العُلا سَهِرَ اللَّيالي', color: '#F4EEE2',
        tashkeelColor: '#F0C477', fontFamily: NASKH, fontSize: 62, lineHeight: 1.7, zIndex: 3 }),
      paragraph({ x: 50, y: 88.4, width: 56, height: 3, role: 'poet', text: 'يُنْسَبُ لِلإمامِ الشّافِعيّ', color: '#F0C477', fontFamily: SANS, fontSize: 30, fontWeight: 700, textAlign: 'center', lineHeight: 1.3, zIndex: 3 }),
      logo({ x: 50, y: 94.6, width: 20, height: 3.4, role: 'brand', text: BRAND, color: '#F0C477', fontFamily: 'OYMandisa', fontSize: 34, zIndex: 3 }),
    ],
  },
];

export const STUDIO_PICKS_AR: Record<string, { name: string; description: string }> = {
  'colonnade-poster': { name: 'ملصق الرواق', description: 'رواق ليلي يملأ الصفحة كملصق فيلم: كلمة ذهبية ضخمة متوهّجة في سماء القوس الأول، والأرض تذوب في كحلي عميق تحت البيت.' },
  'word-echo': { name: 'صدى الكلمة', description: 'بلا صورة: كلمة واحدة تتكرر نزولًا بحدود ذهبية تخفت كالتموّج، ثم تستقر كلمة مصمتة والبيت تحتها.' },
  'zellige-ribbon': { name: 'شريط الزليج', description: 'زليج يملأ الصفحة، وشريط ليلي عريض بحافتين ذهبيتين يعبرها مستقيمًا، فيه كلمة ذهبية ضخمة والبيت.' },
  'pomegranate-editorial': { name: 'صفحة الرمان', description: 'رمانة مرسومة على ورق قطني كصفحة كتاب: كلمة رقعة قرمزية ضخمة في الأعلى، والقول تحتها وجملة منه تحت قلم التظليل.' },
  'ebru-poster': { name: 'ملصق الإبرو', description: 'ورق مجزّع يملأ الصفحة، وكلمة كريمية ضخمة بظل نيلي حاد كالملصقات، وشريط كريمي في الأسفل بسطر قصير.' },
  'horizon-seam': { name: 'خط الأفق', description: 'صفحة مجلة مقسومة: الكثبان فوق خط مستقيم، وكتلة ليلية مصمتة تحته، وكلمة مشمشية تجلس على خط القطع تمامًا.' },
  'zellige-mihrab': { name: 'محراب الزليج', description: 'ليل فيروزي، صورة زليج داخل نافذة محراب بهالة ذهبية خلفها، نجمتان ذهبيتان، والبيت بخط نسخ عاجي وتشكيله بالذهبي.' },
  'dune-duotone': { name: 'كثبان بلونين', description: 'صورة كثبان بلونين بنفسجي ومشمشي، كلمة ضخمة مفرّغة بحدودها فقط، وسطر صغير منحنٍ فوقها.' },
  'pomegranate-page': { name: 'صفحة الرمان', description: 'غصن رمان مرسوم على ورق قطني، إطار قرمزي مزدوج مرسوم بنجوم في الزوايا، عنوان بالرقعة وجملة تحت قلم التظليل الأصفر.' },
  'manuscript-glow': { name: 'وهج المخطوط', description: 'كتاب قديم وقلم قصب في ضوء خافت، وسم ذهبي متدرّج، عنوان نسخ متوهّج وفقرة مضبوطة بالكشيدة بدل الفراغات.' },
  'ebru-medallion': { name: 'ميدالية الإبرو', description: 'ورق مجزّع نيلي وزعفراني، ميدالية عاجية مستديرة بحلقة ذهبية، سطر منحنٍ أعلاها وكلمة كبيرة بالرقعة.' },
  'lantern-arch': { name: 'قنطرة الفوانيس', description: 'رواق الفوانيس مموّه ومعتم خلف كل شيء، ونفس الصورة واضحة داخل نافذة قوس بظل ناعم، وعنوان أبيض.' },
};
