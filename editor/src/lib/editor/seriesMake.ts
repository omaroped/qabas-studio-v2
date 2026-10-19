'use client';

import { useEditorStore } from './store';
import { useFonts } from './fonts';
import { useTaste, orderFavorites } from './taste';
import { useQA, runQA } from './qa';
import { stripMarkers } from './markers';
import { presetById } from '../styles/profilePresets';
import { readSeries, planSeries, keywordOf, type FontRole, type Unit, type SlideKind } from './series';
import { buildSlides, fontsOfTemplate, frameOf, type SeriesFonts } from './seriesBuild';
import { domMeasurer } from './measureText';
import type { PostFormat } from './types';

// Series composer, part 3 (in the studio): read → choose fonts that can draw every letter → measure → plan → build →
// save as one carousel → run the quality check on every slide. The AI calls it once with the whole text.

const S = () => useEditorStore.getState();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface SeriesArgs { text: string; title?: string; style?: string; format?: PostFormat; emphasis?: string[]; maxSlides?: number }
export interface SeriesReport {
  set: string | undefined; open: string; bodySize: number; fonts: SeriesFonts;
  slides: { id: string; slide: number; kind: SlideKind; errors: string[]; warnings: string[] }[];
}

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
    else { out.display += u.text; out.body += (u.lead ?? '') + (u.ref ?? '') + u.text; } // a short quote may sit in the story
  }
  out.body += '★─◆❁اسحب←'; out.title += '★';
  return out;
}

/** Keep each role's font if it has every letter of its text (Uthmani ayat need full tashkeel), else the first one that does. */
async function fontsThatDraw(want: SeriesFonts, units: Unit[]): Promise<SeriesFonts> {
  const texts = textsByRole(units);
  const favs = orderFavorites(useFonts.getState().families.filter((f) => f.script === 'arabic')).map((f) => f.family);
  const roles: FontRole[] = ['body', 'display', 'title'];
  const candidates = (r: FontRole) => [...new Set([want[r], ...roles.map((x) => want[x]), 'NT Panorama Naskh', 'thmanyah serif display', ...favs])].filter(usable);
  const items = roles.flatMap((r) => candidates(r).map((family) => ({ id: `${r}:${family}`, family, text: stripMarkers(texts[r]) })));
  try {
    const res = await fetch('/api/fonts/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) });
    if (!res.ok) throw new Error(`font check failed (${res.status})`);
    const { results } = (await res.json()) as { results?: Record<string, string[]> };
    const out = { ...want };
    for (const r of roles) out[r] = candidates(r).find((f) => !(results?.[`${r}:${f}`] ?? []).length) ?? candidates(r)[0] ?? want[r];
    return out;
  } catch (e) {
    console.warn('Could not check the series fonts; keeping the look’s fonts (QA still flags missing letters)', e);
    return want;
  }
}

export async function makeSeries(a: SeriesArgs): Promise<SeriesReport> {
  const text = String(a.text ?? '');
  if (text.trim().length < 20) throw new Error('Give the whole text of the series in { text }.');
  let units = readSeries(text);
  if (a.title?.trim()) units = [{ kind: 'title', text: a.title.trim() }, ...units.filter((u) => u.kind !== 'title')];
  const title = units[0]?.kind === 'title' ? units[0].text : undefined;
  if (units.filter((u) => u.kind !== 'title').length === 0) throw new Error('The text has nothing after its title.');

  const template = S().carouselTemplate({ styleId: a.style, format: a.format });
  const preset = template.presetId ? presetById(template.presetId) : null;
  const base = fontsOfTemplate(template);
  const pick = (f: string | undefined, fallback: string) => (f && usable(f) ? f : fallback);
  const fonts = await fontsThatDraw(preset
    ? { body: pick(preset.fonts.body, base.body), display: pick(preset.fonts.display, base.display), title: pick(preset.fonts.display, base.title) }
    : base, units);

  const kw = keywordOf(title);
  const emphasis = (a.emphasis?.length ? a.emphasis : kw ? [kw] : []).map(String);
  const { zone, columnPx } = frameOf(template);
  const { measure, done } = await domMeasurer(fonts);
  let built;
  let sizes;
  try {
    const plan = planSeries(units, { widthPx: columnPx, heightPx: zone.bottom - zone.top }, measure, { emphasis, maxSlides: a.maxSlides });
    sizes = plan.sizes;
    built = buildSlides(template, plan, { title, measure, fonts, ctx: { sizes: plan.sizes, widthPx: columnPx, emphasis } });
  } finally { done(); }
  const ids = S().commitCarousel(built.slides);

  // the quality check runs on the slide that is shown: open each one in turn
  const slides: SeriesReport['slides'] = [];
  for (const [i, id] of ids.entries()) {
    S().selectPost(id);
    await wait(700); // fonts, auto-fit
    const post = S().currentPost(), canvas = document.querySelector('.studio-canvas') as HTMLElement | null;
    const issues = post && canvas ? await runQA(post, canvas) : [];
    if (i === ids.length - 1) useQA.getState().set(issues);
    slides.push({ id, slide: i + 1, kind: built.kinds[i], errors: issues.filter((x) => x.severity === 'error').map((x) => x.message), warnings: issues.filter((x) => x.severity === 'warning').map((x) => x.message) });
  }
  S().selectPost(ids[0]);
  return { set: S().posts.find((p) => p.id === ids[0])?.carousel?.id, open: ids[0], bodySize: sizes.body, fonts, slides };
}
