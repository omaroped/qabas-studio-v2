// Content library: the daily posts written by the content AI
// (media_and_design_studio/PROMPT-qabas-content-1000-days.md). Pure functions: used by the browser and the server.

export const CONTENT_TYPES = ['bayt', 'qissat_qasida', 'kalima', 'furuq', 'nusiba_khata', 'akmil', 'muqarana', 'hikma', 'sual', 'story_quiz', 'story_ayah', 'story'] as const;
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
  highlight?: string | string[]; // one word/phrase, or several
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
export const CONTENT_STYLES = ['night-archive', 'hairline-classic', 'highlighter-quote', 'coral-glossary', 'explainer-bayt', 'calligraphic-watermark', 'reflection-question', 'panel-card', 'carousel-cover', 'cinematic-midnight', 'luxury-parchment', 'maroon-blush'];
// When the content does not suggest a style, the day number picks one from the type's list, so the
// profile grid does not repeat the same design (idea from GLM's content library; the suggested style still wins).
export const STYLE_ROTATION: Record<string, string[]> = {
  bayt: ['night-archive', 'hairline-classic', 'cinematic-midnight', 'luxury-parchment', 'calligraphic-watermark', 'explainer-bayt'],
  akmil: ['hairline-classic', 'cinematic-midnight', 'luxury-parchment'],
  kalima: ['coral-glossary', 'explainer-bayt'],
  furuq: ['explainer-bayt', 'coral-glossary'], nusiba_khata: ['explainer-bayt', 'highlighter-quote'],
  qissat_qasida: ['carousel-cover'], muqarana: ['carousel-cover'],
  hikma: ['highlighter-quote', 'panel-card', 'hairline-classic', 'cinematic-midnight'],
  sual: ['reflection-question', 'panel-card'],
  story_quiz: ['reflection-question'], story_ayah: ['calligraphic-watermark', 'cinematic-midnight'], story: ['calligraphic-watermark', 'reflection-question', 'cinematic-midnight'],
};
export const DEFAULT_STYLE: Record<string, string> = Object.fromEntries(Object.entries(STYLE_ROTATION).map(([k, v]) => [k, v[0]]));

const TASHKEEL = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;
export const plainArabic = (s: string) => s.replace(TASHKEEL, '').replace(/[أإآ]/g, 'ا').replace(/ـ/g, '').trim();

/** Every piece of text a post shows (to check that the highlighted word is really in it). */
export function postText(p: ContentPost): string {
  const t = p.text ?? {};
  return [t.sadr, t.ajuz, ...(t.extra_lines ?? []), t.body, p.shahid, p.quiz?.question, ...(p.slides ?? []).flatMap((s) => [s.title, s.body])].filter(Boolean).join('\n');
}

// ── Other layouts we accept ────────────────────────────────────────────────
// GLM's content database: one object per day with poetry / wisdom / word / reflection / story inside,
// and its CSV export (day,theme,type,text,poet_speaker,source,meter,highlighted_word,meaning,root,question,comment,tags).
type Bundle = Record<string, unknown>;
const pad = (n: number) => String(n).padStart(3, '0');
const tagsOf = (t: unknown) => (Array.isArray(t) ? t : String(t ?? '').split(/\s+/)).map(String).filter(Boolean).map((x) => (x.startsWith('#') ? x : `#${x}`));
const linesOf = (t: unknown) => String(t ?? '').split('\n').map((l) => l.trim()).filter(Boolean);

function fromBundlePart(kind: string, v: Bundle, day: number, theme: string): ContentPost | null {
  const id = `D${pad(day)}-${kind.toUpperCase()}`;
  const base = { id, day, theme, caption: (v.comment as string) || undefined, hashtags: tagsOf(v.tags), source: (v.source as string) || undefined };
  switch (kind) {
    case 'poetry': {
      const l = linesOf(v.text);
      return { ...base, type: 'bayt', format: 'feed', text: { sadr: l[0], ajuz: l[1], extra_lines: l.slice(2) }, poet: v.poet as string, bahr: (v.meter as string) || undefined, highlight: (v.highlightedWord as string) || undefined };
    }
    case 'wisdom':
      return { ...base, type: 'hikma', format: 'feed', text: { body: String(v.text ?? '') }, poet: (v.speaker as string) || (v.poet as string), highlight: (v.highlightedWord as string) || undefined };
    case 'word':
      return { ...base, type: 'kalima', format: 'feed', word: v.word as string, root: v.root as string, meaning: v.meaning as string, shahid: (v.witness as string) || undefined, poet: (v.witnessPoet as string) || undefined, text: { body: '' } };
    case 'reflection':
      return { ...base, type: 'sual', format: 'feed', text: { body: String(v.question ?? v.text ?? '') }, question: v.question as string };
    case 'story':
      return { ...base, type: 'story', format: 'story', text: { body: String(v.text ?? '') }, poet: (v.poet as string) || undefined };
    default: return null;
  }
}
const BUNDLE_KINDS = ['poetry', 'wisdom', 'word', 'reflection', 'story'];
const isBundle = (d: Bundle) => BUNDLE_KINDS.some((k) => d[k] && typeof d[k] === 'object');
function fromBundle(d: Bundle): ContentPost[] {
  const day = Number(d.day ?? 0), theme = String(d.theme ?? '');
  return BUNDLE_KINDS.flatMap((k) => (d[k] && typeof d[k] === 'object' ? [fromBundlePart(k, d[k] as Bundle, day, theme)] : [])).filter(Boolean) as ContentPost[];
}

/** RFC-4180 CSV (quoted fields may contain commas, quotes "" and line breaks). */
export function parseCsv(raw: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let f = ''; let q = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (q) { if (c === '"') { if (raw[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && raw[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
function fromCsv(raw: string): ContentPost[] {
  const [head, ...rows] = parseCsv(raw.replace(/^﻿/, ''));
  const col = (r: string[], name: string) => r[head.indexOf(name)]?.trim() ?? '';
  const kindOf: Record<string, string> = { poetry: 'poetry', wisdom: 'wisdom', word: 'word', reflection: 'reflection', story: 'story' };
  return rows.map((r) => {
    const kind = kindOf[col(r, 'type')]; if (!kind) return null;
    const v: Bundle = { text: col(r, 'text'), poet: col(r, 'poet_speaker'), speaker: col(r, 'poet_speaker'), source: col(r, 'source'), meter: col(r, 'meter'), highlightedWord: col(r, 'highlighted_word'),
      meaning: col(r, 'meaning'), root: col(r, 'root'), question: col(r, 'question'), comment: col(r, 'comment'), tags: col(r, 'tags') };
    if (kind === 'word') Object.assign(v, { word: col(r, 'text'), witness: col(r, 'comment'), witnessPoet: col(r, 'poet_speaker'), comment: '' }); // the CSV puts the example verse in "comment"
    return fromBundlePart(kind, v, Number(col(r, 'day')), col(r, 'theme'));
  }).filter(Boolean) as ContentPost[];
}

/** Read what the content AI wrote: a whole reply (```json blocks between text), one day, a list of days, or JSON lines. */
export function parseContent(raw: string): { posts: ContentPost[]; errors: string[] } {
  const errors: string[] = [];
  if (/^\uFEFF?day,theme,type,/.test(raw.trimStart())) {
    const posts = fromCsv(raw.trimStart());
    return { posts, errors: posts.length ? [] : ['The CSV has no rows I can read.'] };
  }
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
    } else if (isBundle(d)) {
      posts.push(...fromBundle(d));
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
  for (const h of [p.highlight ?? []].flat()) if (h && !plainArabic(text).includes(plainArabic(h))) err(`The highlighted word “${h}” is not in the text.`);
  if (p.type === 'kalima' && p.word && p.shahid && !plainArabic(p.shahid).includes(plainArabic(p.word).replace(/^ال/, ''))) warn(`The example (shahid) does not contain the word “${p.word}”.`);
  if (poetic && p.bahr && !p.taqti) warn('The metre is given without the scansion (taqti).');
  if (!p.source && p.type !== 'sual' && p.type !== 'story_quiz') warn('No source.');
  if (p.attribution && p.attribution.includes('لا تثبت') && p.type !== 'nusiba_khata') err('The attribution is marked “لا تثبت”: do not publish it as a quote.');
  if (p.confidence && !p.confidence.includes('عالية')) warn(`Confidence: ${p.confidence} — check it before posting.`);
  if (!p.confidence) warn('The writer did not say how sure it is (no confidence) — check the text and who said it before posting.');
  if (p.style_hint && !CONTENT_STYLES.includes(p.style_hint)) warn(`Unknown style “${p.style_hint}”: the default for ${p.type} will be used.`);
  if (p.caption && p.caption.length > 400) warn(`Caption is ${p.caption.length} characters (max 400).`);
  return out;
}

/** avoid = styles already used that day: the rotation moves on to the next free one (then any free content style). */
export function styleFor(p: ContentPost, avoid: Set<string> = new Set()): string {
  if (p.style_hint && CONTENT_STYLES.includes(p.style_hint)) return p.style_hint;
  const list = STYLE_ROTATION[p.type] ?? ['hairline-classic'];
  const start = Math.abs(p.day || 0) % list.length;
  const ordered = [...list.slice(start), ...list.slice(0, start)];
  return ordered.find((s) => !avoid.has(s)) ?? CONTENT_STYLES.find((s) => !avoid.has(s) && s !== 'carousel-cover') ?? ordered[0];
}

/** The next style for "Another style": the type's list first, then every other content style. */
export function nextStyle(p: ContentPost, current: string): string {
  const order = [...new Set([...(STYLE_ROTATION[p.type] ?? []), ...CONTENT_STYLES])];
  return order[(order.indexOf(current) + 1) % order.length];
}

/** Instagram caption, ready to paste: hook, caption, question, source, hashtags. */
export function fullCaption(p: ContentPost): string {
  return [p.hook, p.caption, p.question, p.source ? `المصدر: ${p.source}` : '', (p.hashtags ?? []).join(' ')].filter(Boolean).join('\n\n');
}
