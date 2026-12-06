'use client';

import { useEditorStore } from '../store';
import { useFonts, familyName } from '../text/fonts';
import { useTaste, orderFavorites } from '../prefs/taste';
import { useQA, runQA } from '../quality/qa';
import { stripMarkers } from '../text/markers';
import { presetById } from '../../styles/profilePresets';
import { readSeries, planSeries, keywordOf, type FontRole, type Marks, type Unit, type SlideKind } from './series';
import { buildSlides, fontsOfTemplate, frameOf, type SeriesFonts } from './seriesBuild';
import { domMeasurer } from '../text/measureText';
import type { Post, PostFormat, TextElement } from '../types';

// Series composer, part 3 (in the studio): read → choose fonts that can draw every letter → measure → plan → build →
// save as one carousel → run the quality check on every slide. The AI calls it once with the whole text.
// makePost does the same for one post (one slide, no counter).

const S = () => useEditorStore.getState();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface SeriesArgs { text: string; title?: string; style?: string; format?: PostFormat; emphasis?: string[]; maxSlides?: number }
interface SeriesReport {
  set: string | undefined; open: string; bodySize: number; fonts: SeriesFonts; marks: Marks;
  slides: { id: string; slide: number; kind: SlideKind; errors: string[]; warnings: string[] }[];
}

/** Open-licence fonts that ship with the studio (tracked in editor/fonts) and draw everything a series needs (ﷺ « » ﴿ ﴾ ” and Uthmani marks like ۡ ۢ):
 *  the last resort when the look's fonts, the house fonts and your favourites cannot (e.g. a checkout without the paid fonts). */
const SHIPPED_FALLBACKS = ['Amiri', 'Noto Naskh Arabic', 'Scheherazade New'];

/** Fonts you may use: on this computer (once the list is loaded) and not hidden by Omar. */
function usable(family: string): boolean {
  if (!family || useTaste.getState().bannedFonts.includes(family)) return false;
  const fams = useFonts.getState().families;
  return !fams.length || fams.some((f) => f.family === family);
}

/** The text each font role has to draw. */
function textsByRole(units: Unit[]): Record<FontRole, string> {
  const out: Record<FontRole, string> = { body: '', display: '', title: '' };
  for (const u of units) {
    if (u.kind === 'title') out.title += u.text;
    else if (u.kind === 'prose') out.body += u.text;
    else if (u.kind === 'closing') out.display += u.text;
    else if (u.kind === 'bayt') out.display += u.sadr + u.ajuz;
    else { // the slides draw a quote inside «» and an ayah inside ﴿﴾, so the font must have those too; a short quote may sit in the story
      const q = u.q === 'ayah' ? '﴿﴾' : '«»';
      out.display += u.text + q; out.body += (u.lead ?? '') + (u.ref ?? '') + u.text + q;
    }
  }
  return out;
}

/** Look-alikes for each decorative mark, best first; the first one the fonts can draw is used ('' = none fits, leave it out). */
const MARK_CHOICES: { [K in keyof Marks]: { chars: string[]; roles: FontRole[] } } = {
  star: { chars: ['★', '✦', '٭', '۞', '◆', '•'], roles: ['title', 'body'] }, // before the title and the lead lines (٭ = the Arabic star, nearly every Arabic font has it)
  flower: { chars: ['❁', '✿', '❀', '۞', '٭', '◆'], roles: ['body'] }, // above the closing line
  arrow: { chars: ['←', '⟵', '⬅', '◀'], roles: ['body'] }, // the swipe cue on the cover
};

async function checkGlyphs(items: { id: string; family: string; text: string }[]): Promise<Record<string, string[]>> {
  const res = await fetch('/api/fonts/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) });
  if (!res.ok) throw new Error(`font check failed (${res.status})`);
  return ((await res.json()) as { results?: Record<string, string[]> }).results ?? {};
}

/** The decorative marks the series fonts can really draw, so no slide shows an empty box. */
async function marksThatDraw(fonts: SeriesFonts): Promise<Marks> {
  const keys = Object.keys(MARK_CHOICES) as (keyof Marks)[];
  const items = keys.flatMap((k) => MARK_CHOICES[k].chars.flatMap((ch) => MARK_CHOICES[k].roles.map((r) => ({ id: `${k}:${ch}:${r}`, family: fonts[r], text: ch }))));
  try {
    const results = await checkGlyphs(items);
    const out = { star: '', flower: '', arrow: '' } as Marks;
    for (const k of keys) out[k] = MARK_CHOICES[k].chars.find((ch) => MARK_CHOICES[k].roles.every((r) => !(results[`${k}:${ch}:${r}`] ?? [ch]).length)) ?? '';
    return out;
  } catch (e) {
    console.warn('Could not check the decorative marks; leaving them out', e);
    return { star: '', flower: '', arrow: '' };
  }
}

/** Keep each role's font if it has every letter of its text (Uthmani ayat need full tashkeel), else the first one that does. */
async function fontsThatDraw(want: SeriesFonts, units: Unit[]): Promise<SeriesFonts> {
  const texts = textsByRole(units);
  const favs = orderFavorites(useFonts.getState().families.filter((f) => f.script === 'arabic')).map((f) => f.family);
  const roles: FontRole[] = ['body', 'display', 'title'];
  const candidates = (r: FontRole) => [...new Set([want[r], ...roles.map((x) => want[x]), 'NT Panorama Naskh', 'thmanyah serif display', ...favs, ...SHIPPED_FALLBACKS])].filter(usable);
  const items = roles.flatMap((r) => candidates(r).map((family) => ({ id: `${r}:${family}`, family, text: stripMarkers(texts[r]) })));
  try {
    const results = await checkGlyphs(items);
    const out = { ...want };
    for (const r of roles) out[r] = candidates(r).find((f) => !(results?.[`${r}:${f}`] ?? []).length) ?? candidates(r)[0] ?? want[r];
    return out;
  } catch (e) {
    console.warn('Could not check the series fonts; keeping the look’s fonts (QA still flags missing letters)', e);
    return want;
  }
}

/** The frame's own text (footer, handle, running labels) keeps the look's font only if that font draws it, else the first series font that does. */
async function frameFontsThatDraw(slides: Post[], fonts: SeriesFonts): Promise<Post[]> {
  const texts = slides.flatMap((p) => p.elements).filter((e): e is TextElement => 'fontFamily' in e && !e.hidden && !!stripMarkers((e as TextElement).text ?? '').trim());
  const favs = orderFavorites(useFonts.getState().families.filter((f) => f.script === 'arabic')).map((f) => f.family);
  const candidates = [...new Set([fonts.body, fonts.display, fonts.title, 'NT Panorama Naskh', 'thmanyah serif display', ...favs, ...SHIPPED_FALLBACKS])].filter(usable);
  const keyOf = (e: TextElement) => `${familyName(e.fontFamily)}\u0000${stripMarkers(e.text)}`;
  const own = [...new Map(texts.map((e) => [keyOf(e), { id: keyOf(e), family: familyName(e.fontFamily), text: stripMarkers(e.text) }])).values()];
  try {
    const first = await checkGlyphs(own);
    const bad = own.filter((i) => (first[i.id] ?? []).length);
    if (!bad.length) return slides;
    const tries = bad.flatMap((i) => candidates.map((family) => ({ id: `${i.id}\u0000${family}`, family, text: i.text })));
    const second = await checkGlyphs(tries);
    const swap = new Map(bad.map((i) => [i.id, candidates.find((f) => !(second[`${i.id}\u0000${f}`] ?? [f]).length)]));
    return slides.map((p) => ({ ...p, elements: p.elements.map((e) => {
      const f = 'fontFamily' in e && !e.hidden ? swap.get(keyOf(e as TextElement)) : undefined;
      return f ? { ...e, fontFamily: `"${familyName(f)}", serif` } : e;
    }) }));
  } catch (e) {
    console.warn('Could not check the frame fonts; keeping them (QA still flags missing letters)', e);
    return slides;
  }
}

/** Read the text, pick fonts that draw it, measure and plan (one slide only when single), then build the posts (not saved yet). */
async function compose(a: SeriesArgs, single: boolean) {
  const text = String(a.text ?? '');
  if (text.trim().length < (single ? 2 : 20)) throw new Error(single ? 'Give the text of the post in { text }.' : 'Give the whole text of the series in { text }.');
  let units = readSeries(text);
  if (a.title?.trim()) units = [{ kind: 'title', text: a.title.trim() }, ...units.filter((u) => u.kind !== 'title')];
  const title = units[0]?.kind === 'title' ? units[0].text : undefined;
  if (units.filter((u) => u.kind !== 'title').length === 0) throw new Error('The text has nothing after its title.');

  // a single post starts from a clean copy of the open post's style (never from a filled slide of another post)
  const template = S().carouselTemplate({ styleId: a.style ?? (single ? S().currentPost()?.styleId : undefined), format: a.format });
  const preset = template.presetId ? presetById(template.presetId) : null;
  const base = fontsOfTemplate(template);
  const pick = (f: string | undefined, fallback: string) => (f && usable(f) ? f : fallback);
  const fonts = await fontsThatDraw(preset
    ? { body: pick(preset.fonts.body, base.body), display: pick(preset.fonts.display, base.display), title: pick(preset.fonts.display, base.title) }
    : base, units);

  const marks = await marksThatDraw(fonts);

  const kw = keywordOf(title);
  const emphasis = (a.emphasis?.length ? a.emphasis : kw ? [kw] : []).map(String);
  const { zone, columnPx } = frameOf(template, single);
  const { measure, done } = await domMeasurer(fonts);
  try {
    // a single post: with its heading when that fits on one page, else the heading is left out (a hadith or bayt needs no cover)
    const tries = single && title ? [units, units.filter((u) => u.kind !== 'title')] : [units];
    let plan;
    for (const [i, us] of tries.entries()) {
      // one post has the whole page: it may use bigger type than a carousel, whose slides must match
      try { plan = planSeries(us, { widthPx: columnPx, heightPx: zone.bottom - zone.top }, measure, { emphasis, maxSlides: single ? 1 : a.maxSlides, marks, ...(single ? { bodySizes: SINGLE_SIZES } : {}) }); break; }
      catch (e) {
        if (i < tries.length - 1) continue;
        const n = /needs (\d+) slides/.exec((e as Error).message)?.[1];
        throw single ? new Error(`This text is too long for one post${n ? ` (it needs ${n} slides)` : ''}. Use make_series for it.`) : e;
      }
    }
    const built = buildSlides(template, plan!, { title: single ? a.title?.trim() || undefined : title, measure, fonts, single, ctx: { sizes: plan!.sizes, widthPx: columnPx, emphasis, marks } });
    built.slides = await frameFontsThatDraw(built.slides, fonts);
    return { built, sizes: plan!.sizes, fonts, marks };
  } finally { done(); }
}

const SINGLE_SIZES = [60, 56, 52, 48, 44, 42, 40, 38, 36, 34];

async function issuesOf(id: string) {
  S().selectPost(id);
  await wait(700); // fonts, auto-fit
  const post = S().currentPost(), canvas = document.querySelector('.studio-canvas') as HTMLElement | null;
  return post && canvas ? await runQA(post, canvas) : [];
}
const errorsOf = (issues: Awaited<ReturnType<typeof issuesOf>>) => ({ errors: issues.filter((x) => x.severity === 'error').map((x) => x.message), warnings: issues.filter((x) => x.severity === 'warning').map((x) => x.message) });

export async function makeSeries(a: SeriesArgs): Promise<SeriesReport> {
  const { built, sizes, fonts, marks } = await compose(a, false);
  const ids = S().commitCarousel(built.slides);

  // the quality check runs on the slide that is shown: open each one in turn
  const slides: SeriesReport['slides'] = [];
  for (const [i, id] of ids.entries()) {
    const issues = await issuesOf(id);
    if (i === ids.length - 1) useQA.getState().set(issues);
    slides.push({ id, slide: i + 1, kind: built.kinds[i], ...errorsOf(issues) });
  }
  S().selectPost(ids[0]);
  return { set: S().posts.find((p) => p.id === ids[0])?.carousel?.id, open: ids[0], bodySize: sizes.body, fonts, marks, slides };
}

interface PostReport { id: string; kind: SlideKind; bodySize: number; fonts: SeriesFonts; marks: Marks; errors: string[]; warnings: string[] }

/** One designed post from a short text (a bayt or a few, a hadith, an ayah, a quote, a paragraph) in one call, checked by QA. */
export async function makePost(a: Omit<SeriesArgs, 'maxSlides'>): Promise<PostReport> {
  const { built, sizes, fonts, marks } = await compose(a, true);
  const words = stripMarkers(a.title?.trim() || String(a.text)).replace(/[«»﴿﴾]/g, '').trim().split(/\s+/).slice(0, 6).join(' ');
  S().importPosts([{ ...built.slides[0], title: words }]);
  const id = S().currentPostId!;
  const issues = await issuesOf(id);
  useQA.getState().set(issues);
  return { id, kind: built.kinds[0], bodySize: sizes.body, fonts, marks, ...errorsOf(issues) };
}
