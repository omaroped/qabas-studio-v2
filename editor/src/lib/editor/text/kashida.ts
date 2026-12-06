// ── Kashida justification ─────────────────────────────────────────────────
// A justified Arabic line can be filled by stretching letters with tatweel (ـ, U+0640) instead of widening the
// spaces between words. Browsers do not do this (text-justify: kashida is not supported), so the studio does it:
//   1. lay the text out normally, read each line back from the DOM (textLines.ts) and measure its free room;
//   2. pick valid places inside the words of that line (between two letters that join) and give each some ـ;
//   3. draw the text with those ـ added. The saved text never changes: this is display only, like hiding tashkeel.
// A ـ goes after a letter's tashkeel, so the harakat stay on their letter.

import { readLines } from './textLines';

export const TATWEEL = 'ـ';

// letters that join on both sides (a ـ may follow them)
const DUAL = new Set([...'ئبتثجحخسشصضطظعغفقكلمنهيى', 'پ', 'چ', 'ڤ', 'ک', 'گ', 'ی']);
// letters that only join to the letter before them (a ـ may come before them, not after)
const RIGHT = new Set([...'آأؤإاةدذرزوٱ']);
const ALEFS = new Set([...'اأإآٱ']);
// letters after which a ـ looks best (the long, flat strokes of seen, sad, tah, kaf)
const STRETCHY = new Set([...'سشصضطظك']);
const isMark = (c: string) => /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/.test(c);

export interface Slot { at: number; priority: number } // `at`: index of the character a ـ is inserted after

/** The places inside one word where a ـ may go, best first. */
export function kashidaSlots(word: string): Slot[] {
  const bases: number[] = [];
  for (let i = 0; i < word.length; i++) if (!isMark(word[i])) bases.push(i);
  // the name of Allah (الله, لله, بالله…) keeps its own ligature: never stretched
  if (bases.map((i) => word[i]).join('').includes('لله')) return [];
  const out: Slot[] = [];
  for (let k = 0; k + 1 < bases.length; k++) {
    const a = word[bases[k]], b = word[bases[k + 1]];
    if (!DUAL.has(a) || !(DUAL.has(b) || RIGHT.has(b))) continue; // the two letters must join
    if (a === 'ل' && ALEFS.has(b)) continue; // lam-alef is one ligature: a ـ would break it apart
    let at = bases[k];
    while (at + 1 < word.length && isMark(word[at + 1])) at++; // after the letter's tashkeel
    const last = k + 1 === bases.length - 1;
    out.push({ at, priority: (STRETCHY.has(a) ? 3 : last ? 2 : 1) + k / 100 }); // later in the word wins a tie
  }
  return out.sort((x, y) => y.priority - x.priority);
}

const MAX_PER_SLOT = 4;

/**
 * Where to add ـ (character offset → how many) so every full line of `root` reaches its width.
 * `root` must show the text without kashida, laid out as it will be drawn. Offsets count text-node characters.
 * Each line is measured with its ـ really in it (a ـ can break a ligature and widen a word by more than its own width),
 * so a stretched line never gets wider than the box.
 */
export function planKashida(root: HTMLElement): Map<number, number> {
  const plan = new Map<number, number>();
  const text = root.textContent ?? '';
  if (!/[\u0600-\u06FF]/.test(text)) return plan;
  const saved = [root.style.textAlign, root.style.textAlignLast];
  root.style.textAlign = 'start'; root.style.textAlignLast = 'start'; // natural line widths (justify would spread them)
  // a hidden copy of one line, in the text's own font, to measure it with and without ـ
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;left:0;top:0';
  root.appendChild(probe);
  const measure = (s: string) => { probe.textContent = s; return probe.getBoundingClientRect().width; };
  try {
    const tw = measure(TATWEEL.repeat(20)) / 20;
    if (!(tw > 0)) return plan; // the font draws no ـ
    probe.textContent = ''; // empty while the lines are read, so it adds no words
    const width = root.getBoundingClientRect().width;
    for (const line of readLines(root)) {
      if (line.lastOfParagraph || !line.words.length) continue; // the last line of a paragraph keeps its natural length
      const from = line.words[0].start, lineText = text.slice(from, line.words[line.words.length - 1].end);
      const room = width - tw / 2; // a little short: never push a word to the next line
      if (measure(lineText) >= room) continue;
      // the order the ـ are handed out: one per word in turn (best place first), so the stretch spreads over the line
      const words = line.words.map((w) => kashidaSlots(text.slice(w.start, w.end)).slice(0, 2).map((s) => w.start + s.at)).filter((s) => s.length);
      const order: number[] = [], count = new Map<number, number>();
      const need = Math.ceil((width - measure(lineText)) / tw);
      for (let round = 0; order.length < need && round < 2 * MAX_PER_SLOT; round++) {
        for (const slots of words) {
          if (order.length >= need) break;
          const at = slots[round < MAX_PER_SLOT || slots.length < 2 ? 0 : 1];
          if ((count.get(at) ?? 0) >= MAX_PER_SLOT) continue;
          count.set(at, (count.get(at) ?? 0) + 1); order.push(at);
        }
      }
      // the most ـ (the first k of `order`) that still fit the line
      const firstK = (k: number) => { const m = new Map<number, number>(); for (const at of order.slice(0, k)) m.set(at, (m.get(at) ?? 0) + 1); return m; };
      let lo = 0, hi = order.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (measure(withKashida(lineText, from, firstK(mid))) <= room) lo = mid; else hi = mid - 1;
      }
      for (const [at, n] of firstK(lo)) plan.set(at, n);
    }
  } finally {
    probe.remove();
    root.style.textAlign = saved[0]; root.style.textAlignLast = saved[1];
  }
  return plan;
}

/** `text` (a piece of the drawn text starting at offset `base`) with the planned ـ added. */
export function withKashida(text: string, base: number, plan: Map<number, number> | null): string {
  if (!plan || !plan.size) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    out += text[i];
    const n = plan.get(base + i);
    if (n) out += TATWEEL.repeat(n);
  }
  return out;
}

/** The same plan with fewer ـ (each place keeps `f` of its count, rounded down). */
export function shrinkPlan(plan: Map<number, number>, f: number): Map<number, number> {
  const out = new Map<number, number>();
  for (const [at, n] of plan) { const m = Math.floor(n * f); if (m > 0) out.set(at, m); }
  return out;
}

/** Lines and words per line as laid out now (to check the ـ did not move a word to another line). */
export const lineShape = (root: HTMLElement) => readLines(root).map((l) => l.words.length).join(',');
