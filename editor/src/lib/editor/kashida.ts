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
 */
export function planKashida(root: HTMLElement): Map<number, number> {
  const plan = new Map<number, number>();
  const text = root.textContent ?? '';
  if (!/[\u0600-\u06FF]/.test(text)) return plan;
  const saved = [root.style.textAlign, root.style.textAlignLast];
  root.style.textAlign = 'start'; root.style.textAlignLast = 'start'; // natural line widths (justify would spread them)
  try {
    const probe = document.createElement('span');
    probe.textContent = TATWEEL.repeat(20);
    root.appendChild(probe);
    const tw = probe.getBoundingClientRect().width / 20;
    probe.remove();
    if (!(tw > 0.5)) return plan;
    const width = root.getBoundingClientRect().width;
    for (const line of readLines(root)) {
      if (line.lastOfParagraph) continue; // the last line of a paragraph keeps its natural length
      let need = Math.floor((width - (line.right - line.left)) / tw - 0.5); // a little short: never push a word to the next line
      if (need <= 0) continue;
      // each word's best places; one ـ per word in turn, so the stretch spreads over the line
      const words = line.words.map((w) => kashidaSlots(text.slice(w.start, w.end)).slice(0, 2).map((s) => w.start + s.at)).filter((s) => s.length);
      for (let round = 0; need > 0 && round < 2 * MAX_PER_SLOT; round++) {
        let gave = false;
        for (const slots of words) {
          if (need <= 0) break;
          const at = slots[round < MAX_PER_SLOT || slots.length < 2 ? 0 : 1];
          if ((plan.get(at) ?? 0) >= MAX_PER_SLOT) continue;
          plan.set(at, (plan.get(at) ?? 0) + 1); need--; gave = true;
        }
        if (!gave) break;
      }
    }
  } finally {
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

/** Lines and words per line as laid out now (to check the ـ did not move a word to another line). */
export const lineShape = (root: HTMLElement) => readLines(root).map((l) => l.words.length).join(',');
