// Read the lines of a rendered text block back from the DOM: which words the browser put on which line.
// Used by the QA (words per line, a lone word on a last line) and by kashida justification (how much room each line has).
//
// Offsets count the characters of the text nodes only, in order (a <br> adds nothing). ElementContent counts the
// same way when it draws the text, so an offset here is the same character there.

export interface LineWord { start: number; end: number; left: number; right: number; top: number; bottom: number }
export interface TextLine {
  words: LineWord[];
  left: number; right: number; top: number; bottom: number;
  paragraph: number;      // which hard line (split on \n) it belongs to
  lastOfParagraph: boolean;
}

/** The lines of `root` as laid out now, top to bottom (rects in viewport px). */
export function readLines(root: HTMLElement): TextLine[] {
  const words: (LineWord & { paragraph: number })[] = [];
  let offset = 0, paragraph = 0, joinNext = false;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.ELEMENT_NODE) {
      if ((n as Element).tagName === 'BR') { paragraph++; joinNext = false; }
      continue;
    }
    const text = n.textContent ?? '';
    for (const m of text.matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(n, m.index!); range.setEnd(n, m.index! + m[0].length);
      const r = range.getBoundingClientRect();
      const w = { start: offset + m.index!, end: offset + m.index! + m[0].length, left: r.left, right: r.right, top: r.top, bottom: r.bottom, paragraph };
      const prev = words[words.length - 1];
      // a word cut by a marker (*accent* inside a word) is one word on the page
      if (m.index === 0 && joinNext && prev && prev.paragraph === paragraph && Math.abs(prev.top - r.top) < (r.bottom - r.top) / 2) {
        prev.end = w.end; prev.left = Math.min(prev.left, w.left); prev.right = Math.max(prev.right, w.right);
      } else if (r.width > 0 || r.height > 0) words.push(w);
    }
    offset += text.length;
    joinNext = text.length > 0 && !/\s$/.test(text);
  }
  const lines: TextLine[] = [];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    const sameLine = cur && cur.paragraph === w.paragraph && w.top < cur.top + (cur.bottom - cur.top) / 2;
    if (sameLine) {
      cur.words.push(w); cur.left = Math.min(cur.left, w.left); cur.right = Math.max(cur.right, w.right); cur.bottom = Math.max(cur.bottom, w.bottom);
    } else lines.push({ words: [w], left: w.left, right: w.right, top: w.top, bottom: w.bottom, paragraph: w.paragraph, lastOfParagraph: false });
  }
  lines.forEach((l, i) => { l.lastOfParagraph = i === lines.length - 1 || lines[i + 1].paragraph !== l.paragraph; });
  return lines;
}

/** Words-per-line ranges that read comfortably in Arabic (a word ≈ 5 letters, so 6–12 words ≈ 35–70 letters). */
export const ARABIC_WORDS_PER_LINE = {
  body: { min: 5, max: 13 },    // explaining text, translations
  display: { min: 2, max: 9 },  // a big quote or title: few words, read at a glance
};

/** Average words on the full lines (the last line of a paragraph is allowed to be short). */
export function wordsPerLine(lines: TextLine[]): number | null {
  const full = lines.filter((l) => !l.lastOfParagraph);
  if (!full.length) return null;
  return full.reduce((n, l) => n + l.words.length, 0) / full.length;
}

/** Paragraphs whose last line is one word alone under a line of several (an orphan). */
export function orphanLines(lines: TextLine[]): TextLine[] {
  return lines.filter((l, i) => l.lastOfParagraph && l.words.length === 1 && i > 0 && lines[i - 1].paragraph === l.paragraph && lines[i - 1].words.length >= 2);
}

/** The line breaking an element really uses: its own choice, else Balanced for short centred text, No lone word for running text. */
export function effectiveWrap(el: { textWrap?: 'balance' | 'pretty' | 'wrap'; type: string; textAlign: string }): 'balance' | 'pretty' | 'wrap' {
  if (el.textWrap) return el.textWrap;
  return el.type === 'paragraph' || el.textAlign === 'justify' ? 'pretty' : 'balance';
}
