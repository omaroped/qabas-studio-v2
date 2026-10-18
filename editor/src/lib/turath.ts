// Turath (turath.io) search results → ready-to-use verses (bayt = sadr + ajuz) with their source.
// Pure parsing: shared by the server route, the panel and the studio AI.

export interface TurathVerse {
  sadr: string;
  ajuz: string;
  poet: string;        // the name the book gives before the verse ("قال المتنبي:"), or '' when the book does not say
  bookName: string;
  authorName: string;  // the book's author (the compiler), not always the poet
  bookId: number;
  page: number;
  vol: string;
  url: string;         // the page on app.turath.io
}

export interface TurathResult {
  query: string;
  total: number;       // pages in Turath that match (not verses)
  page: number;
  verses: TurathVerse[];
}

interface RawHit { book_id: number; meta: string; text: string }

const TASHKEEL = /[ً-ْٰـ]/g;
/** Text without tashkeel/tatweel and extra spaces: used to spot the same verse twice. */
export const bare = (s: string) => s.replace(TASHKEEL, '').replace(/\s+/g, ' ').trim();

const stripTags = (s: string) => s.replace(/<[^>]*>/g, '');
const clean = (s: string) =>
  stripTags(s)
    .replace(/«[^»]{1,4}»/g, '')                                          // footnote marks «١»
    .replace(/\((?:[٠-٩0-9]{1,3})\)/g, '')                                 // footnote marks (١)
    .replace(/^\s*[[(]?[٠-٩0-9]{1,5}[\])]?\s*[-–.:]?\s*/, '')               // numbering ٣٦٤٦ - / [١٤٣]-
    .replace(/^\s*[-–*•]\s*/, '')                                          // leading dash
    .replace(/\s+/g, ' ')
    .trim();

const SPLIT = /\s*(?:\.\.\.|…)\s*/;

/** "وقال البرقعي:" / "١٧- العتابي «٤»:" / "...لقتله. قال المتنبي:" → the poet's name, or '' ("وأنشد:"). */
function poetFrom(line: string): string {
  if (!line.trim().endsWith(':')) return '';
  let s = clean(line).replace(/:$/, '');
  s = s.split(/[.،؛!؟]/).pop()!.trim();                                    // only the last sentence
  s = s.replace(/^(?:و|ف)?(?:قالت|قال|أنشدني|أنشدنا|أنشد|يقول|لـ)\s*/, '').trim();
  if (!s || s.split(' ').length > 6 || /^(?:الشاعر|شاعر|آخر|غيره|بعضهم|القائل)$/.test(s)) return '';
  return s;
}

/** Every bayt on a hit's page that contains the searched words (marked <em> by Turath). */
export function versesOfHit(hit: RawHit): TurathVerse[] {
  let meta: { page?: number; vol?: string; book_name?: string; author_name?: string } = {};
  try { meta = JSON.parse(hit.meta); } catch (e) { console.error('Turath: unreadable meta for book', hit.book_id, e); }
  const lines = hit.text.split('\n');
  const out: TurathVerse[] = [];
  let poet = '';
  for (const line of lines) {
    const halves = line.split(SPLIT);
    if (halves.length !== 2) { poet = poetFrom(line) || (line.trim() ? '' : poet); continue; }
    if (!/<em>/.test(line)) continue;                                       // a verse of the poem that does not hold the words
    const sadr = clean(halves[0]), ajuz = clean(halves[1]);
    if (sadr.length < 6 || ajuz.length < 6 || sadr.length > 90 || ajuz.length > 90) continue; // prose with "..." in it
    out.push({
      sadr, ajuz, poet,
      bookName: meta.book_name || '',
      authorName: meta.author_name || '',
      bookId: hit.book_id,
      page: Number(meta.page) || 0,
      vol: String(meta.vol ?? ''),
      url: `https://app.turath.io/book/${hit.book_id}?page=${Number(meta.page) || 1}`,
    });
  }
  return out;
}

/** All verses from a Turath search response, the same bayt kept once. */
export function versesOf(data: { data?: RawHit[] }): TurathVerse[] {
  const seen = new Set<string>();
  const out: TurathVerse[] = [];
  for (const hit of data.data || []) {
    for (const v of versesOfHit(hit)) {
      const key = bare(v.sadr + ' ' + v.ajuz);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}

/** The line under the verse: "المتنبي — ربيع الأبرار، الزمخشري، ج٣ ص٩٥". */
export function sourceLine(v: Pick<TurathVerse, 'poet' | 'bookName' | 'authorName' | 'vol' | 'page'>): string {
  const ar = (n: string | number) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
  const where = [v.vol && v.vol !== '0' ? `ج${ar(v.vol)}` : '', v.page ? `ص${ar(v.page)}` : ''].filter(Boolean).join(' ');
  const book = [v.bookName, v.authorName, where].filter(Boolean).join('، ');
  return v.poet ? `${v.poet} — ${book}` : book;
}
