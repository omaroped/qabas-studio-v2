import { AnyElement, Post, PostFormat, TextElement } from '../types';
import { styleById } from '../../styles/presets';
import { stripMarkers } from './markers';

// Switching style keeps YOUR words. The new layout's text slots are filled from the old post:
// main text (bayt / quote) → the new main slot, poet → the new poet slot (its decoration kept), and the
// other roles (theme, heading, body, meta, day label) when both layouts have them. Slots of the new layout
// that only hold sample words the old post had no value for are hidden, so no sample text is left behind.
// A post nobody has written in yet (still the old style's sample text) simply takes the new sample.

const TEXT_TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
const SAMPLE_POETS = ['المُتَنَبِّي', 'ابْنُ الرُّومِيّ'];
const CARRY_ROLES = ['theme', 'heading', 'body', 'meta', 'counter-label'];
const HIDE_IF_EMPTY = new Set(['theme', 'heading', 'body', 'meta', 'counter-label', 'location-label', 'topic-label', 'slide-counter',
  'source', 'archive', 'category', 'translation', 'scholar-latin']); // scholar layouts: sample archive, source, English line
const CARRY_ALSO = ['source', 'archive', 'category', 'translation', 'scholar-latin'];

const isText = (e: AnyElement): e is TextElement => TEXT_TYPES.has(e.type);
const visibleText = (e: AnyElement) => isText(e) && !e.hidden && stripMarkers(e.text).trim().length > 0;
const core = (s: string) => s.replace(/^[\s—·*•\-–]+|[\s—·*•\-–]+$/g, '').trim();
export function decorate(sample: string, value: string): string {
  const m = /^([\s—·*•\-–]*)([\s\S]*?)([\s—·*•\-–]*)$/.exec(sample);
  return m ? `${m[1]}${value}${m[3]}` : value;
}

/** The post's main text: the quote slot (+ ajuz slot), else the first bayt, else the biggest text. */
function mainOf(els: AnyElement[]): TextElement | undefined {
  const texts = els.filter(visibleText) as TextElement[];
  return texts.find((e) => e.role === 'quote') ?? texts.find((e) => e.type === 'verse')
    ?? [...texts].filter((e) => !['label', 'footer', 'counter', 'logo'].includes(e.type)).sort((a, b) => b.fontSize - a.fontSize)[0];
}
const poetOf = (els: AnyElement[]) => (els.filter(visibleText) as TextElement[]).find((e) => e.role === 'poet' || e.role === 'scholar' || SAMPLE_POETS.some((n) => e.text.includes(n)));

/** Has anyone written in this post, or is it still the style's own sample text? */
export function isUntouched(post: Post): boolean {
  const sample = new Set(styleById(post.styleId).buildElements(post.format).filter(isText).map((e) => (e as TextElement).text));
  return post.elements.filter(visibleText).every((e) => sample.has((e as TextElement).text));
}

/** Fill the new layout's elements with the old post's words. */
export function carryText(old: Post, fresh: AnyElement[], _format: PostFormat): AnyElement[] {
  if (isUntouched(old)) return fresh;
  const oldMain = mainOf(old.elements);
  const oldAjuz = (old.elements.find((e) => e.role === 'ajuz' && visibleText(e)) as TextElement | undefined)?.text;
  const mainText = oldMain ? (oldAjuz && oldMain.role === 'quote' ? `${oldMain.text}\n${oldAjuz}` : oldMain.text) : undefined;
  const oldPoet = poetOf(old.elements);
  const byRole = new Map<string, string>();
  for (const e of old.elements) if (visibleText(e) && e.role && [...CARRY_ROLES, ...CARRY_ALSO].includes(e.role) && !byRole.has(e.role)) byRole.set(e.role, (e as TextElement).text);

  const newMain = mainOf(fresh);
  const ajuzSlot = fresh.find((e) => e.role === 'ajuz');
  const [first, ...rest] = (mainText ?? '').split('\n');
  const newPoet = poetOf(fresh);

  const hadPhoto = old.elements.some((e) => e.type === 'image' && !e.hidden && !/-default$/.test((e as { src?: string }).src ?? ''));
  return fresh.map((raw) => {
    // a layout's sample scholar photo only appears when your post had a photo of its own
    if (raw.type === 'image' && /-default$/.test((raw as { src?: string }).src ?? '') && !hadPhoto) return { ...raw, hidden: true } as AnyElement;
    if (!isText(raw)) return raw;
    const el = { ...raw } as TextElement;
    if (mainText && el.id === newMain?.id) { el.text = ajuzSlot ? first : mainText; el.role ??= 'quote'; return el; } // labelled: found again on the next switch
    if (mainText && ajuzSlot && el.id === ajuzSlot.id) { el.text = rest.join('\n'); el.hidden = !rest.length; return el; }
    if (el.id === newPoet?.id) {
      if (oldPoet) { el.text = decorate(el.text, core(oldPoet.text)); if (!el.role) el.role = 'poet'; } else el.hidden = true;
      return el;
    }
    if (el.role && byRole.has(el.role)) { el.text = byRole.get(el.role)!; return el; }
    if (el.role && HIDE_IF_EMPTY.has(el.role)) { el.hidden = true; return el; } // only sample words here
    // an unlabelled sample SENTENCE of the old-style layouts (not a short series label like «رَوَائِعُ القَرِيضِ») is hidden too
    if (!el.role && ['paragraph', 'headline'].includes(el.type) && /[\u0600-\u06FF]/.test(el.text) && stripMarkers(el.text).split(/\s+/).filter((w) => /[\u0600-\u06FF]/.test(w)).length > 4) { el.hidden = true; return el; }
    return el;
  });
}
