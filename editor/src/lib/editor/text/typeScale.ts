// ── Type scale ────────────────────────────────────────────────────────────
// Every text size in a post is a step of one ratio away from the main text (the "hero": the quote or the bayt).
// Sizes on the scale look related to each other; sizes in between look like a mistake.
// A step is ×1.2 (a minor third): +1 is 20% bigger than the hero, −1 is 1/1.2 of it, and so on.
// Each role has a target step and a biggest step it may use (a poet line is never as big as the bayt).

import type { AnyElement, TextElement } from '../types';

export const SCALE_RATIO = 1.2;

export type ScaleRole = 'hero' | 'heading' | 'verse' | 'body' | 'poet' | 'label' | 'footer';

/**
 * Target step and the biggest step each role may use. There is no lower limit: a small caption under a
 * huge title is a design choice, a poet line as big as the bayt is not.
 */
export const ROLE_STEPS: Record<ScaleRole, { target: number; max: number }> = {
  hero:    { target: 0,  max: 0 },
  heading: { target: 2,  max: 4 },  // a cover title may be much bigger than the quote; a theme line under it may be small
  verse:   { target: 0,  max: 0 },  // a second bayt next to the main one
  body:    { target: -2, max: 0 },  // text that explains the hero is never bigger than it
  poet:    { target: -3, max: -1 }, // who said it: clearly under the hero
  label:   { target: -5, max: -1 },
  footer:  { target: -5, max: -1 },
};

export const ROLE_NAME: Record<ScaleRole, string> = {
  hero: 'Main text', heading: 'Heading', verse: 'Bayt', body: 'Body', poet: 'Poet / source', label: 'Label', footer: 'Footer',
};

const TEXT_TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
// decorations and empty panels have no place on the scale
const SKIP_ROLES = new Set(['ornament', 'brand', 'frame', 'band', 'background', 'divider', 'portrait']);
const LABEL_ROLES = new Set(['category', 'topic-label', 'meta', 'counter-label', 'location-label', 'slide-counter', 'seal-caption', 'theme', 'scholar-latin']);
const POET_ROLES = new Set(['poet', 'scholar', 'source']);

// a text with no letter or digit (a big “ or ◆) is a decoration, not a size on the scale
const hasText = (e: AnyElement): e is TextElement => TEXT_TYPES.has(e.type) && /[\p{L}\p{N}]/u.test((e as TextElement).text ?? '');

/** The element every other size is measured from: the quote, else the first bayt, else the biggest text. */
export function heroOf(elements: AnyElement[]): TextElement | undefined {
  const shown = elements.filter((e) => !e.hidden && hasText(e) && !SKIP_ROLES.has(e.role ?? '')) as TextElement[];
  return shown.find((e) => e.role === 'quote') ?? shown.find((e) => e.type === 'verse')
    ?? [...shown].filter((e) => e.type === 'headline' || e.type === 'paragraph').sort((a, b) => b.fontSize - a.fontSize)[0];
}

/** Where an element sits on the scale (null = not on it: decorations, empty boxes, the round logo). */
export function scaleRoleOf(el: AnyElement, heroId?: string): ScaleRole | null {
  if (!hasText(el) || SKIP_ROLES.has(el.role ?? '')) return null;
  if (el.id === heroId) return 'hero';
  if (el.type === 'logo') return el.variant === 'round' ? null : 'footer';
  if (el.type === 'footer' || el.role === 'archive') return 'footer';
  if (el.type === 'label' || el.type === 'counter' || LABEL_ROLES.has(el.role ?? '')) return 'label';
  if (POET_ROLES.has(el.role ?? '')) return 'poet';
  if (el.type === 'verse') return 'verse';
  if (el.type === 'headline' || el.role === 'heading') return 'heading';
  return 'body';
}

/** The size `steps` steps away from `hero` (rounded to whole px, never under 8). */
export const stepSize = (hero: number, steps: number) => Math.max(8, Math.round(hero * SCALE_RATIO ** steps));

/** How many steps `size` is from `hero` (a real number: 0.5 = half a step bigger). */
export const stepsFrom = (hero: number, size: number) => Math.log(size / hero) / Math.log(SCALE_RATIO);

/** The fixed size of every role for a hero size (what "apply the type scale" sets). */
export function scaleSizes(hero: number): Record<ScaleRole, number> {
  const out = {} as Record<ScaleRole, number>;
  for (const r of Object.keys(ROLE_STEPS) as ScaleRole[]) out[r] = stepSize(hero, ROLE_STEPS[r].target);
  return out;
}

/** The scale size nearest to `size`, never above the role's biggest step (keeps a design's hierarchy, puts it on the scale). */
export function snapToScale(hero: number, size: number, role: ScaleRole): number {
  return stepSize(hero, Math.min(ROLE_STEPS[role].max, Math.round(stepsFrom(hero, size))));
}

/**
 * Put every text size of a post on the scale. 'snap' moves each size to the nearest step its role allows
 * (a style keeps its look); 'roles' gives every role its fixed size. The hero keeps its size.
 */
export function applyTypeScale<T extends AnyElement>(elements: T[], mode: 'snap' | 'roles' = 'snap'): T[] {
  const hero = heroOf(elements);
  if (!hero) return elements;
  return elements.map((e) => {
    const role = scaleRoleOf(e, hero.id);
    if (!role || role === 'hero') return e;
    const t = e as unknown as TextElement;
    const fontSize = mode === 'roles' ? stepSize(hero.fontSize, ROLE_STEPS[role].target) : snapToScale(hero.fontSize, t.fontSize, role);
    return fontSize === t.fontSize ? e : ({ ...e, fontSize } as T);
  });
}

/** Elements drawn bigger than their role's biggest step allows (a quarter step of slack for rounding). */
export function scaleBreaks(items: { el: TextElement; px: number }[], heroId: string, heroPx: number): { el: TextElement; role: ScaleRole; steps: number; target: number }[] {
  const out: { el: TextElement; role: ScaleRole; steps: number; target: number }[] = [];
  for (const { el, px } of items) {
    const role = scaleRoleOf(el, heroId);
    if (!role || role === 'hero' || !(px > 0) || !(heroPx > 0)) continue;
    const steps = stepsFrom(heroPx, px), max = ROLE_STEPS[role].max;
    if (steps > max + 0.25) out.push({ el, role, steps, target: stepSize(heroPx, max) });
  }
  return out;
}
