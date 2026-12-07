'use client';

import { counter, headline, imageSlot, makePost, paragraph, rule } from '../elements';
import { paletteForComposition, isDarkSlide } from './imageLooks';
import { parseImageComposition, type ImageComposition, type ImageSlide } from './imageComposition';
import { useEditorStore } from '../store';
import { waitForSaved } from '../persistence/sync';
import { useTaste, orderFavorites } from '../prefs/taste';
import { stripMarkers } from '../text/markers';
import { cssFamily, useFonts } from '../text/fonts';
import { domMeasurer } from '../text/measureText';
import { SAFE, runQA, useQA, luminance } from '../quality/qa';
import { checkOffscreen } from '../quality/checkOffscreen';
import { presetById, type ProfilePreset } from '../../styles/profilePresets';
import { FORMAT_DIMENSIONS, type AnyElement, type Palette } from '../types';
import type { Measure } from './series';

const DISPLAY = ['Asal Arabic ITF', 'thmanyah serif display', 'DigitalKhatt Old Madina', 'Markazi Text', 'Noto Naskh Arabic'];
const BODY = ['NT Panorama Naskh', 'Noto Naskh Arabic', 'Scheherazade New', 'Markazi Text'];
const requestSignal = () => AbortSignal.timeout(20000);

/** The profile's identity (a look preset or the imported brand kit) when one is active, else null (the studio's own looks). */
const activeIdentity = (): ProfilePreset | null => presetById(useEditorStore.getState().activePresetId);

async function chooseFonts(plan: ImageComposition, identity: ProfilePreset | null) {
  const fonts = useFonts.getState();
  if (!fonts.loaded) await fonts.load();
  const families = useFonts.getState().families;
  const have = new Set(families.map((f) => f.family));
  const banned = new Set(useTaste.getState().bannedFonts);
  const titleText = plan.slides.map((s) => stripMarkers(s.title)).join('\n');
  const bodyText = plan.slides.map((s) => stripMarkers(s.body)).join('\n');
  // the slide counter ("03 / 10") may need a font of its own: a Naskh identity font often has no "/"
  const counterText = '0123456789 /';
  // allowed = on this computer (or in this browser) and not hidden; the identity's own fonts first, then your favourites
  const favourites = orderFavorites(families.filter((f) => f.script === 'arabic')).map((f) => f.family);
  const allowed = (list: (string | undefined)[]) => [...new Set(list)].filter((f): f is string => !!f && have.has(f) && !banned.has(f));
  const display = allowed([identity?.fonts.display, identity?.fonts.brand, ...favourites, ...DISPLAY]);
  const body = allowed([identity?.fonts.body, ...favourites, ...BODY]);
  const items = [
    ...display.map((family) => ({ id: 'title/' + family, family, text: titleText })),
    ...body.map((family) => ({ id: 'body/' + family, family, text: bodyText })),
    ...body.map((family) => ({ id: 'counter/' + family, family, text: counterText })),
  ];
  if (!display.length || !body.length) throw new Error('A supported Arabic display and text font must be available.');
  const response = await fetch('/api/fonts/check', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }), signal: requestSignal(),
  });
  if (!response.ok) throw new Error('Could not verify the fonts for this design.');
  const { results } = await response.json() as { results?: Record<string, string[]> };
  const displayFont = display.find((f) => results?.['title/' + f]?.length === 0);
  const bodyFont = body.find((f) => results?.['body/' + f]?.length === 0);
  const counterFont = [bodyFont, ...body].find((f) => f && results?.['counter/' + f]?.length === 0);
  if (!displayFont || !bodyFont || !counterFont) throw new Error('The available fonts do not cover every character in the composition.');
  return { title: displayFont, display: displayFont, body: bodyFont, counter: counterFont };
}

async function libraryPhotos(plan: ImageComposition) {
  const ids = new Set(plan.slides.flatMap((s) => s.photoId ? [s.photoId] : []));
  if (!ids.size) return new Map<string, string>();
  const response = await fetch('/api/photos', { signal: requestSignal() });
  if (!response.ok) throw new Error('Could not read the photo library.');
  const { photos } = await response.json() as { photos: { id: string; url: string }[] };
  const urls = new Map(photos.filter((p) => ids.has(p.id)).map((p) => [p.id, p.url]));
  if (urls.size !== ids.size) throw new Error('Select photos using IDs from list_photos.');
  return urls;
}

type Fonts = Awaited<ReturnType<typeof chooseFonts>>;

/** A dark slide of an identity: the darker of its paper and ink is the paper (a dark identity stays as it is), accent and muted stay. */
const needsSwap = (p: Palette) => (luminance(p.paper) ?? 0) > (luminance(p.ink) ?? 0);
const darkOf = (p: Palette): Palette => (needsSwap(p) ? { ...p, paper: p.ink, ink: p.paper } : { ...p });

function buildSlide(plan: ImageComposition, slide: ImageSlide, i: number, fonts: Fonts, measure: Measure, identity: ProfilePreset | null, photo?: string) {
  const { w, h } = FORMAT_DIMENSIONS[plan.format];
  const safe = SAFE[plan.format];
  const px = (value: number) => value / w * 100;
  const py = (value: number) => value / h * 100;
  const dark = isDarkSlide(plan.look, slide.layout);
  const palette = identity ? (dark ? darkOf(identity.palette) : { ...identity.palette }) : paletteForComposition(plan.look, slide.layout);
  const left = safe.side + 35;
  const right = w - left;
  const width = right - left;
  const top = safe.top + 55;
  const bottom = h - safe.bottom - 42;
  const bodyEnd = bottom - 65;
  const aligned = ['cover', 'editorial', 'photo'].includes(slide.layout) ? 'right' : 'center';
  const maxTitle = { cover: 145, editorial: 90, quote: 114, photo: 105, closing: 128 }[slide.layout];
  const photoHeight = photo ? Math.round((bodyEnd - top) * 0.39) : 0;
  const textStart = top + 44;
  const textEnd = bodyEnd - (photo ? photoHeight + 40 : 0);
  const lineHeight = 1.33;
  const textHeight = textEnd - textStart;
  const blockGap = slide.body ? 34 : 0;
  const subtitleSize = slide.layout === 'editorial' ? 43 : 36;
  const measureLine = (text: string, size: number, kind: 'body' | 'title') => measure({
    role: kind === 'title' ? 'heading' : 'body', text, size, font: kind, lineHeight,
    widthPx: width, align: aligned, tone: 'ink', weight: kind === 'title' ? 700 : 400,
  }) + 16;
  let bodySize = subtitleSize;
  let bodyHeight = slide.body ? measureLine(slide.body, bodySize, 'body') : 0;
  while (bodyHeight > textHeight * .55 && bodySize > 30) {
    bodySize -= 1;
    bodyHeight = measureLine(slide.body, bodySize, 'body');
  }
  let titleSize = maxTitle;
  let titleHeight = measureLine(slide.title, titleSize, 'title');
  while (titleHeight + bodyHeight + blockGap > textHeight && titleSize > 46) {
    titleSize -= 3;
    titleHeight = measureLine(slide.title, titleSize, 'title');
  }
  if (titleHeight + bodyHeight + blockGap > textHeight || bodyHeight > textHeight * .70) {
    throw new Error(`Slide ${i + 1} is too dense for this layout. Split the text across slides or use editorial.`);
  }
  const total = titleHeight + bodyHeight + blockGap;
  const y = textStart + (textHeight - total) * (slide.layout === 'editorial' ? .26 : .5);
  const elements: AnyElement[] = [
    rule({ role: 'ornament', x: 50, y: py(top), width: px(width), color: palette.muted, thickness: 1 }),
    headline({ role: 'heading', text: slide.title, x: 50, y: py(y + titleHeight / 2), width: px(width), height: py(titleHeight),
      color: palette.ink, fontFamily: fonts.title, fontWeight: 700, fontSize: titleSize, lineHeight, textAlign: aligned, fontSizeAuto: true, textWrap: 'wrap' }),
  ];
  if (slide.body) elements.push(paragraph({ role: 'body', text: slide.body, x: 50, y: py(y + titleHeight + blockGap + bodyHeight / 2),
    width: px(width), height: py(bodyHeight), fontFamily: fonts.body, fontSize: bodySize, color: palette.ink,
    fontSizeAuto: true, textWrap: 'wrap', textAlign: aligned, lineHeight }));
  if (photo) elements.push(imageSlot({ role: 'background', src: photo, x: 50, y: py(bodyEnd - photoHeight / 2), width: px(width), height: py(photoHeight), fit: 'cover', objectPosition: 'center', fadeMask: false, borderRadius: 0 }));
  if (plan.slides.length > 1) elements.push(counter({ role: 'slide-counter', text: '01 / 01', x: px(right - 72), y: py(bottom), width: px(140), height: py(40),
    fontFamily: fonts.counter, fontSize: 24, letterSpacing: 0, color: palette.ink }));
  const title = plan.slides.length > 1 ? `${plan.title} · ${i + 1}` : plan.title;
  if (identity) {
    // a slide in the identity's own colours follows the profile (a later change of identity restyles it); an inverted one keeps this identity
    const post = makePost('hairline-classic', palette, elements, plan.format, identity.textureId, { ...identity.texture });
    return { ...post, title, presetId: identity.id, followProfile: !(dark && needsSwap(identity.palette)), createdAt: Date.now() + i };
  }
  const post = makePost('hairline-classic', palette, elements, plan.format, 'laid-paper', { tint: palette.muted, intensity: .07, scale: 1, blend: 'multiply' });
  return { ...post, title, followProfile: false, createdAt: Date.now() + i };
}

/** Resolve assets and fit the entire document before saving any of it. */
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The quality check of each slide, on the real canvas (each slide is opened in turn), then the first slide is opened again. */
/** Check every slide as the export will: the open one on the canvas, the others drawn off screen (the view stays on the cover). */
async function checkSlides(ids: string[]) {
  await wait(700); // fonts, auto-fit of the open cover
  return Promise.all(ids.map(async (id, i) => {
    const open = useEditorStore.getState().currentPostId === id;
    const canvas = open ? document.querySelector('.studio-canvas') as HTMLElement | null : null;
    const post = useEditorStore.getState().posts.find((p) => p.id === id);
    if (!post) throw new Error(`Slide ${i + 1} is gone, so it could not be checked.`);
    const issues = canvas ? await runQA(post, canvas) : await checkOffscreen(id);
    if (open) useQA.getState().set(issues);
    return { id, slide: i + 1, errors: issues.filter((x) => x.severity === 'error').map((x) => x.message), warnings: issues.filter((x) => x.severity === 'warning').map((x) => x.message) };
  }));
}

export async function composeImages(input: unknown) {
  const plan = parseImageComposition(input);
  const identity = activeIdentity();
  const [fonts, photos] = await Promise.all([chooseFonts(plan, identity), libraryPhotos(plan)]);
  await document.fonts.load('700 40px ' + cssFamily(fonts.title), plan.slides.map((s) => stripMarkers(s.title)).join(' '));
  const { measure, done } = await domMeasurer(fonts);
  try {
    const posts = plan.slides.map((s, i) => buildSlide(plan, s, i, fonts, measure, identity, s.photoId ? photos.get(s.photoId) : undefined));
    const store = useEditorStore.getState();
    let ids: string[];
    if (posts.length === 1) {
      store.importPosts(posts);
      ids = [useEditorStore.getState().currentPostId!];
    } else {
      ids = store.commitCarousel(posts);
    }
    const current = useEditorStore.getState().currentPost();
    // the set counts as done only once every slide is stored; a failed slide stays queued for Retry save
    let saveError = '';
    try { await waitForSaved(ids); } catch (e) { saveError = (e as Error).message; console.warn('compose_images: slide set not fully saved', e); }
    // then the quality check of every slide: "ready" means saved AND no slide has an error that blocks export
    const qa = await checkSlides(ids);
    const needFixing = qa.filter((q) => q.errors.length).map((q) => q.slide);
    return {
      open: ids[0],
      set: current?.carousel?.id,
      slides: ids.map((id, i) => ({ id, layout: plan.slides[i].layout, errors: qa[i].errors, warnings: qa[i].warnings })),
      fonts: { title: fonts.title, body: fonts.body },
      identity: identity ? { id: identity.id, name: identity.name } : null,
      saved: !saveError,
      ready: !saveError && !needFixing.length,
      ...(needFixing.length ? { needFixing } : {}),
      ...(saveError ? { saveError, fix: 'The unsaved slides stay in the save queue: press Retry save, or download the recovery copy.' } : {}),
    };
  } finally { done(); }
}
