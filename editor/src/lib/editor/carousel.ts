import { AnyElement, Post, PostFormat, TextElement } from './types';
import { uid } from './elements';
import { stripMarkers } from './markers';

// Carousel = a set of posts you swipe through. Every slide is an ordinary post with `carousel: { id, index }`:
// slides of one set share the id, `index` is the order (0 = first). All slides share the first slide's format.
// Counters ("01 / 07", "[ 02 / 05 ]  •  …") and pagination dots are numbered by the studio, never by hand.

const TEXT_TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
const isText = (e: AnyElement): e is TextElement => TEXT_TYPES.has(e.type);

/** The slides of a set, in order. */
export function slidesOf(posts: Post[], setId: string | undefined): Post[] {
  if (!setId) return [];
  return posts.filter((p) => p.carousel?.id === setId).sort((a, b) => a.carousel!.index - b.carousel!.index);
}

/** Text elements that show the slide number. */
const isCounter = (e: AnyElement) => e.type === 'counter' || e.role === 'slide-counter' || e.role === 'counter-label';
const COUNT_RE = /(\d{1,3})(\s*\/\s*)(\d{1,3})/;

/** Number one slide: counters show "NN / total", dots show the total with this slide active. Same post back when nothing changed. */
export function numberSlide(post: Post, index: number, total: number, setId: string, format: PostFormat): Post {
  let changed = post.carousel?.id !== setId || post.carousel.index !== index || post.format !== format;
  const elements = post.elements.map((e) => {
    if (isText(e) && isCounter(e)) {
      const m = COUNT_RE.exec(e.text);
      if (!m) return e;
      const pad = Math.max(2, m[1].length);
      const text = e.text.replace(COUNT_RE, `${String(index + 1).padStart(pad, '0')}${m[2]}${String(total).padStart(pad, '0')}`);
      if (text === e.text) return e;
      changed = true;
      return { ...e, text } as AnyElement;
    }
    if (e.type === 'dots' && (e.count !== total || e.activeIndex !== index)) { changed = true; return { ...e, count: total, activeIndex: index } as AnyElement; }
    return e;
  });
  return changed ? { ...post, format, carousel: { id: setId, index }, elements } : post;
}

/** Renumber a whole set (order of `slides` is the new order); returns the changed posts by id. */
export function numberSet(slides: Post[], setId: string): Map<string, Post> {
  const out = new Map<string, Post>();
  const format = slides[0]?.format;
  slides.forEach((p, i) => { const next = numberSlide(p, i, slides.length, setId, format); if (next !== p) out.set(p.id, next); });
  return out;
}

/** The slot a slide's own text goes into: the body, else the quote, else the biggest paragraph / bayt / headline. */
export function bodySlot(post: Post): TextElement | undefined {
  const texts = post.elements.filter((e) => isText(e) && !e.hidden && !isCounter(e)) as TextElement[];
  const area = (e: TextElement) => e.width * e.height;
  return texts.find((e) => e.role === 'body') ?? texts.find((e) => e.role === 'quote')
    ?? texts.filter((e) => e.type === 'paragraph').sort((a, b) => area(b) - area(a))[0]
    ?? texts.find((e) => e.type === 'verse')
    ?? texts.filter((e) => !['label', 'footer', 'logo'].includes(e.type)).sort((a, b) => b.fontSize - a.fontSize)[0];
}

/** The slide's title slot (heading role or the headline), when it is not the body slot. */
export function titleSlot(post: Post): TextElement | undefined {
  const body = bodySlot(post);
  const texts = post.elements.filter((e) => isText(e) && !e.hidden && e.id !== body?.id && !isCounter(e)) as TextElement[];
  return texts.find((e) => e.role === 'heading') ?? texts.find((e) => e.type === 'headline');
}

/** A new slide with the look of `from`: same style, format, palette, texture and elements (fresh ids); its own text
 *  goes into the body slot (empty when none is given), an optional title into the title slot. */
export function slideFrom(from: Post, text = '', title?: string): Post {
  const copy: Post = JSON.parse(JSON.stringify(from));
  delete copy.content; delete copy.revision; delete copy.updatedAt;
  const body = bodySlot(from), head = titleSlot(from);
  copy.id = uid();
  copy.createdAt = Date.now();
  copy.elements = copy.elements.map((e, i) => {
    const src = from.elements[i];
    const el = { ...e, id: uid() } as AnyElement;
    if (src.id === body?.id) (el as TextElement).text = text;
    if (title !== undefined && src.id === head?.id) (el as TextElement).text = title;
    return el;
  });
  return copy;
}

/** Put text into a slide's body (and title) slot. */
export function fillSlide(post: Post, text: string, title?: string): Post {
  const body = bodySlot(post), head = titleSlot(post);
  return { ...post, elements: post.elements.map((e) => e.id === body?.id ? { ...e, text } as AnyElement : title !== undefined && e.id === head?.id ? { ...e, text: title } as AnyElement : e) };
}

/** Split a story / page of information into slide texts: paragraphs first, long ones at sentence ends.
 *  `slides` = how many slides you want (else each slide holds about `maxChars` letters). */
export function splitIntoSlides(text: string, opts: { slides?: number; maxChars?: number } = {}): string[] {
  const paras = text.replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const len = (s: string) => stripMarkers(s).replace(/[ً-ْٰ]/g, '').length; // tashkeel does not take space
  const total = paras.reduce((n, p) => n + len(p), 0);
  if (!total) return [];
  const want = opts.slides && opts.slides > 0 ? Math.min(20, Math.floor(opts.slides)) : 0;
  const max = want ? Math.ceil(total / want) : Math.max(60, opts.maxChars ?? 280);
  // pieces: whole paragraphs, or the sentences of a paragraph too long for one slide
  const pieces: { text: string; para: boolean }[] = [];
  for (const p of paras) {
    if (len(p) <= max && !want) { pieces.push({ text: p, para: true }); continue; }
    const sentences = p.match(/[^.!?؟…\n]+(?:[.!?؟…]+|\n|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [p];
    sentences.forEach((s, i) => pieces.push({ text: s, para: i === 0 }));
  }
  const out: string[] = [];
  let cur = '';
  for (const piece of pieces) {
    const joined = cur ? `${cur}${piece.para ? '\n\n' : ' '}${piece.text}` : piece.text;
    const room = want ? out.length < want - 1 : true;
    if (cur && len(joined) > max && room) { out.push(cur); cur = piece.text; } else cur = joined;
  }
  if (cur) out.push(cur);
  return out.length > 20 ? splitIntoSlides(text, { slides: 20 }) : out;
}
