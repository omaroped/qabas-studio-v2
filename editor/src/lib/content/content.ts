// Content library: the daily posts written by the content AI
// (media_and_design_studio/PROMPT-qabas-content-1000-days.md). Pure functions: used by the browser and the server.

export const CONTENT_TYPES = ['bayt', 'qissat_qasida', 'kalima', 'furuq', 'nusiba_khata', 'akmil', 'muqarana', 'hikma', 'sual', 'story_quiz', 'story_ayah'] as const;
export type ContentType = typeof CONTENT_TYPES[number];

export interface ContentPost {
  id: string;
  day: number;
  theme?: string;
  type: ContentType | string;
  format?: 'feed' | 'story' | 'carousel' | string;
  style_hint?: string;
  hook?: string;
  text?: { sadr?: string; ajuz?: string; extra_lines?: string[]; body?: string };
  highlight?: string;
  poet?: string;
  era?: string;
  occasion?: string;
  bahr?: string;
  taqti?: string;
  meaning?: string;
  caption?: string;
  question?: string;
  hashtags?: string[];
  source?: string;
  attribution?: string;
  confidence?: string;
  review_notes?: string;
  word?: string;
  root?: string;
  surprise_fact?: string;
  shahid?: string;
  shahid_source?: string;
  slides?: { n: number; title?: string; body?: string }[];
  quiz?: { question: string; options: string[]; answer: number };
}

export interface ContentIssue { severity: 'error' | 'warning'; message: string }

// Styles the prompt may suggest (anything else falls back to the default for the post type)
export const CONTENT_STYLES = ['night-archive', 'hairline-classic', 'highlighter-quote', 'coral-glossary', 'explainer-bayt', 'calligraphic-watermark', 'reflection-question', 'panel-card', 'carousel-cover', 'cinematic-midnight', 'luxury-parchment'];
export const DEFAULT_STYLE: Record<string, string> = {
  bayt: 'night-archive', akmil: 'hairline-classic', kalima: 'coral-glossary', furuq: 'explainer-bayt', nusiba_khata: 'explainer-bayt',
  qissat_qasida: 'carousel-cover', muqarana: 'carousel-cover', hikma: 'highlighter-quote', sual: 'reflection-question',
  story_quiz: 'reflection-question', story_ayah: 'calligraphic-watermark',
};

const TASHKEEL = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;
export const plainArabic = (s: string) => s.replace(TASHKEEL, '').replace(/[أإآ]/g, 'ا').replace(/ـ/g, '').trim();

/** Every piece of text a post shows (to check that the highlighted word is really in it). */
export function postText(p: ContentPost): string {
  const t = p.text ?? {};
  return [t.sadr, t.ajuz, ...(t.extra_lines ?? []), t.body, p.shahid, p.quiz?.question, ...(p.slides ?? []).flatMap((s) => [s.title, s.body])].filter(Boolean).join('\n');
}

/** Read what the content AI wrote: a whole reply (```json blocks between text), one day, a list of days, or JSON lines. */
export function parseContent(raw: string): { posts: ContentPost[]; errors: string[] } {
  const errors: string[] = [];
  const chunks: string[] = [];
  const fenced = [...raw.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1].trim());
  if (fenced.length) chunks.push(...fenced);
  else chunks.push(raw.trim());
  const days: unknown[] = [];
  for (const [i, chunk] of chunks.entries()) {
    if (!chunk) continue;
    try {
      const v = JSON.parse(chunk);
      days.push(...(Array.isArray(v) ? v : [v]));
    } catch {
      // JSON lines: one object per line
      const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
      let ok = 0;
      for (const l of lines) { try { days.push(JSON.parse(l)); ok++; } catch { /* not a JSON line */ } }
      if (!ok) errors.push(`Block ${i + 1}: not valid JSON (${chunk.slice(0, 40).replace(/\s+/g, ' ')}…)`);
    }
  }
  const posts: ContentPost[] = [];
  for (const d of days as Record<string, unknown>[]) {
    if (!d || typeof d !== 'object') continue;
    if (Array.isArray(d.posts)) {
      for (const p of d.posts as ContentPost[]) posts.push({ ...p, day: Number(d.day ?? p.day ?? 0), theme: (d.theme as string) ?? p.theme });
    } else if (d.id && d.type) {
      posts.push({ ...(d as unknown as ContentPost), day: Number(d.day ?? 0) });
    } else {
      errors.push(`An object without "posts" or "id/type" was skipped (keys: ${Object.keys(d).slice(0, 5).join(', ')}).`);
    }
  }
  if (!posts.length && !errors.length) errors.push('No posts found. Paste the reply that contains the ```json blocks.');
  return { posts, errors };
}

/** Check one post against the rules of the content prompt. Errors = can't be made into a post as-is. */
export function validatePost(p: ContentPost, all: ContentPost[] = []): ContentIssue[] {
  const out: ContentIssue[] = [];
  const err = (message: string) => out.push({ severity: 'error', message });
  const warn = (message: string) => out.push({ severity: 'warning', message });
  if (!p.id) err('No id.');
  else if (all.filter((q) => q.id === p.id).length > 1) err(`The id ${p.id} is used more than once.`);
  if (!CONTENT_TYPES.includes(p.type as ContentType)) err(`Unknown type “${p.type}”.`);
  const text = postText(p);
  if (!plainArabic(text)) err('No text.');
  const poetic = p.type === 'bayt' || p.type === 'akmil';
  if (poetic && (!p.text?.sadr || (p.type === 'bayt' && !p.text?.ajuz))) err('A bayt needs both the sadr and the ajuz.');
  if (p.highlight && !plainArabic(text).includes(plainArabic(p.highlight))) err(`The highlighted word “${p.highlight}” is not in the text.`);
  if (p.type === 'kalima' && p.word && p.shahid && !plainArabic(p.shahid).includes(plainArabic(p.word).replace(/^ال/, ''))) warn(`The example (shahid) does not contain the word “${p.word}”.`);
  if (poetic && p.bahr && !p.taqti) warn('The metre is given without the scansion (taqti).');
  if (!p.source && p.type !== 'sual' && p.type !== 'story_quiz') warn('No source.');
  if (p.attribution && p.attribution.includes('لا تثبت') && p.type !== 'nusiba_khata') err('The attribution is marked “لا تثبت”: do not publish it as a quote.');
  if (p.confidence && !p.confidence.includes('عالية')) warn(`Confidence: ${p.confidence} — check it before posting.`);
  if (p.style_hint && !CONTENT_STYLES.includes(p.style_hint)) warn(`Unknown style “${p.style_hint}”: the default for ${p.type} will be used.`);
  if (p.caption && p.caption.length > 400) warn(`Caption is ${p.caption.length} characters (max 400).`);
  return out;
}

export function styleFor(p: ContentPost): string {
  return p.style_hint && CONTENT_STYLES.includes(p.style_hint) ? p.style_hint : DEFAULT_STYLE[p.type] ?? 'hairline-classic';
}

/** Instagram caption, ready to paste: hook, caption, question, source, hashtags. */
export function fullCaption(p: ContentPost): string {
  return [p.hook, p.caption, p.question, p.source ? `المصدر: ${p.source}` : '', (p.hashtags ?? []).join(' ')].filter(Boolean).join('\n\n');
}
