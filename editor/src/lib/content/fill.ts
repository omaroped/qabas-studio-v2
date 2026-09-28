import { AnyElement, Post, TextElement } from '../editor/types';
import { ContentPost, plainArabic } from './content';

// Put a content post into a style's slots. Every text slot of the content styles has a role
// (quote, ajuz, poet, theme, heading, body, meta, counter-label …). A slot the content has
// nothing for is hidden, so no sample text from the style is ever left on the post.

const TEXT_TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
const CAROUSEL = new Set(['qissat_qasida', 'muqarana']);
const IGNORABLE = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/;

/** Wrap the first occurrence of `word` in `text` with a marker, ignoring tashkeel and alef forms. */
export function markFirst(text: string, word: string | undefined, open = '==', close = '=='): string {
  if (!word || text.includes(open + word)) return text;
  const target = plainArabic(word);
  if (!target) return text;
  // plain version of the text + index back into the original
  let plain = ''; const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (IGNORABLE.test(c)) continue;
    plain += /[أإآ]/.test(c) ? 'ا' : c; map.push(i);
  }
  const at = plain.indexOf(target);
  if (at < 0) return text;
  const start = map[at];
  let end = map[at + target.length - 1] + 1;
  while (end < text.length && IGNORABLE.test(text[end])) end++; // keep the word's last tashkeel inside the marker
  return text.slice(0, start) + open + text.slice(start, end) + close + text.slice(end);
}

/** Keep a slot's decoration ("— X", "·  X  ·", "* X") and put the new name inside it. */
function decorate(sample: string, value: string): string {
  const m = /^([\s—·*•\-–]*)([\s\S]*?)([\s—·*•\-–]*)$/.exec(sample);
  return m ? `${m[1]}${value}${m[3]}` : value;
}

export interface FillResult { post: Post; hidden: string[] }

export function fillPostFromContent(post: Post, c: ContentPost): FillResult {
  const t = c.text ?? {};
  const lines = [t.sadr, c.type === 'akmil' ? '……………… ؟' : t.ajuz, ...(t.extra_lines ?? [])].filter(Boolean) as string[];
  const slide1 = CAROUSEL.has(c.type) ? c.slides?.[0] : undefined;
  let main = '';
  if (c.type === 'bayt' || c.type === 'akmil') main = lines.join('\n');
  else if (c.type === 'kalima') main = c.shahid || t.body || '';
  else if (c.type === 'story_quiz') main = c.quiz?.question || t.body || '';
  else if (slide1) main = lines.length ? lines.join('\n') : t.body || slide1.body || '';
  else main = t.body || lines.join('\n');
  // several highlights: each phrase is marked (a phrase that is not found word-for-word is marked word by word)
  const marks = [c.type === 'kalima' ? c.highlight || c.word : c.highlight].flat().filter(Boolean) as string[];
  for (const h of marks) { const once = markFirst(main, h); main = once !== main ? once : h.split(/\s+/).reduce((t, w) => markFirst(t, w), main); }

  // undefined = leave the style's own text (e.g. the answer prompt on a question post); '' = hide the slot
  const question = c.type === 'sual' || c.type === 'story_quiz';
  const values: Record<string, string | undefined> = {
    heading: c.type === 'kalima' && c.word ? `*${c.word}*` : slide1?.title || c.theme || '',
    body: c.type === 'sual' ? undefined : c.type === 'kalima' ? c.meaning || '' : c.type === 'story_quiz' ? (c.quiz?.options ?? []).join('   •   ') : slide1?.body || c.meaning || '',
    theme: c.occasion || c.theme || '',
    poet: c.type === 'story_ayah' ? c.source || '' : question ? undefined : c.poet || '',
    meta: [c.bahr ? `بَحْرُ ${c.bahr.replace(/^بحر\s*/, '')}` : '', c.era || ''].filter(Boolean).join(' • '),
    'counter-label': c.day ? `[ DAY ${String(c.day).padStart(3, '0')} ]` : '',
  };
  const hideRoles = new Set(['location-label', 'topic-label', 'slide-counter']);
  // a style without a text slot (e.g. a carousel cover) takes the text as its heading; without a poet slot the poet goes under it
  const hasRole = (r: string) => post.elements.some((e) => e.role === r);
  if (!hasRole('quote') && !slide1) values.heading = main;
  if (!hasRole('poet') && values.poet) values.body = values.poet;

  const verseSlots = post.elements.filter((e) => e.role === 'quote');
  const hasAjuzSlot = post.elements.some((e) => e.role === 'ajuz');
  const [first, ...rest] = main.split('\n');
  const hidden: string[] = [];

  const elements = post.elements.map((raw) => {
    // a style's sample scholar photo never goes on a content post (poetry is not a scholar quote)
    if (raw.type === 'image' && /-default$/.test((raw as { src?: string }).src ?? '')) { hidden.push('photo'); return { ...raw, hidden: true } as AnyElement; }
    if (!TEXT_TYPES.has(raw.type) || !raw.role) return raw;
    const el = { ...raw } as TextElement;
    const role = el.role as string;
    if (hideRoles.has(role)) { el.hidden = true; hidden.push(role); return el as AnyElement; }
    let value: string | undefined;
    if (role === 'quote') value = hasAjuzSlot && el.id === verseSlots[0]?.id ? first : main;
    else if (role === 'ajuz') value = rest.join('\n');
    else if (role in values && values[role] !== undefined) value = values[role];
    else return raw; // roles this content does not touch (brand, frame, seal caption…)
    if (!value || !plainArabic(value.replace(/[*=]/g, ''))) { el.hidden = true; hidden.push(role); return el as AnyElement; }
    el.hidden = false;
    if (role === 'poet') el.text = decorate(el.text, value);
    else if (role === 'heading' && c.type === 'kalima' && /:\s*$/.test(el.text)) el.text = `${value}:`;
    else el.text = value;
    return el as AnyElement;
  });

  return {
    post: {
      ...post,
      title: plainArabic(c.hook || main.replace(/==|\*/g, '')).split('\n')[0].slice(0, 40) || post.title,
      elements,
      content: { id: c.id, day: c.day, type: c.type },
    },
    hidden,
  };
}
