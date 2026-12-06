// Series composer, part 1: read a long Arabic text (a topic, a story, a lesson) and plan a carousel from it.
//
//   1. READ   — the text becomes typed units: title, prose paragraphs, «hadith / athar» with the line that leads into
//               it and its reference (البخاري (١١٥٤)، رواه …), ﴿ayat﴾ with [سورة: n], bayts (sadr *** ajuz), a closing line.
//   2. PLAN   — every unit is measured at the size it would be shown (the browser measures with the real font), then a
//               dynamic program cuts the units into slides: cover first, closing last, a quote is never cut from its
//               lead or its reference, each slide is filled to a calm level (not crowded, not empty), several slides of
//               the same kind in a row cost a little (rhythm), and the body size is the same on every slide.
//   3. BUILD  — seriesBuild.ts turns the plan into posts with one look (palette, texture, fonts, frame).
//
// Pure: no DOM, no store. The measurer is passed in (DOM in the browser, an estimate in tests).

import { stepSize } from '../text/typeScale';

export type QuoteKind = 'hadith' | 'ayah';
export type Unit =
  | { kind: 'title'; text: string }
  | { kind: 'prose'; text: string; para: number; part?: number }
  | { kind: 'quote'; q: QuoteKind; lead?: string; text: string; ref?: string; para: number; part?: number; parts?: number }
  | { kind: 'bayt'; sadr: string; ajuz: string; para: number }
  | { kind: 'closing'; text: string };

/** Zero-width and direction marks that come with copied text: they take no room and only confuse the parsing. */
const INVISIBLE = /[​-‏‪-‮⁦-⁩﻿]/g;
const TASHKEEL = /[ً-ٰٟۖ-ۭـ]/g;
const ORNAMENT = /^[\s❁✦✧★☆◆◇❖•●▪■□◉○※✿❀❃❋✱✲✳✴✵*#\-–—_~]+/;
/** A reference after a quote: a book and a number «… (١١٥٤)», or a line that starts like one. */
const REF_START = /^(?:رواه|أخرجه|اخرجه|متفق عليه|صححه|صحّحه|حسنه|حسّنه|حسَّنه|صحَّحه|انظر|السلسلة|البخاري|مسلم|أحمد|احمد|النسائي|الترمذي|أبو داود|ابو داود|ابن ماجه|الدارمي|مالك|الطبراني|البيهقي|الحاكم|ابن حبان)/;
const HAS_NUMBER_REF = /\(\s*[\d٠-٩]+(?:\s*[/،,-]\s*[\d٠-٩]+)*\s*\)/;

const bare = (s: string) => s.replace(TASHKEEL, '');
/** Letters that take room on a line (tashkeel sits above or below). */
const visibleLength = (s: string) => bare(s).replace(/[=*[\]{}|]/g, '').length;

const tidy = (s: string) => s.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
const isRef = (s: string) => { const t = bare(s.trim()); return REF_START.test(t) || (HAS_NUMBER_REF.test(t) && t.length < 120); };
/** "[البقرة: 31]" → "البقرة: ٣١" style is kept as written; only the brackets go. */
const ayahRef = (s: string) => s.replace(/^\s*\[\s*|\s*\]\s*[.،]?\s*$/g, '').trim();

/** The title: a short first line that ends with ':' or starts with an ornament, or a first block of one short line. */
function takeTitle(blocks: string[]): { title?: string; rest: string[] } {
  if (!blocks.length) return { rest: blocks };
  const [first, ...more] = blocks[0].split('\n');
  const line = first.trim();
  const looksLikeTitle = visibleLength(line) <= 70 && (/[:：]\s*$/.test(line) || ORNAMENT.test(line) || (!more.length && blocks.length > 1 && !/[.!؟?]$/.test(line)));
  if (!looksLikeTitle || /[«﴿]/.test(line)) return { rest: blocks };
  const title = line.replace(ORNAMENT, '').replace(/[:：]\s*$/, '').trim();
  const rest = more.join('\n').trim() ? [more.join('\n').trim(), ...blocks.slice(1)] : blocks.slice(1);
  return { title, rest };
}

/** "sadr *** ajuz", "sadr … ajuz", "sadr — ajuz", or two halves split by a tab / 3+ spaces. */
function splitBayt(line: string): { sadr: string; ajuz: string } | null {
  const m = line.split(/\s*(?:\*{2,3}|…|\.{3}|—|--+|\t+)\s*| {3,}/).map((s) => s.trim()).filter(Boolean);
  if (m.length !== 2) return null;
  const [a, b] = m.map(visibleLength);
  if (a < 8 || b < 8 || a > 60 || b > 60 || Math.max(a, b) / Math.min(a, b) > 2) return null;
  if (m.some((h) => h.split(/\s+/).length < 2)) return null;
  return { sadr: m[0], ajuz: m[1] };
}

/** Abyat written the studio's way: sadr and ajuz on lines of their own, two lines per bayt (short halves, no sentence ends, no quotes). */
function baytPairs(lines: string[]): { sadr: string; ajuz: string }[] | null {
  if (lines.length < 2 || lines.length % 2 || lines.length > 16) return null;
  const half = (l: string) => { const n = visibleLength(l); return n >= 8 && n <= 60 && l.trim().split(/\s+/).length >= 2 && !/[«»﴿﴾:.!؟?]\s*$/.test(l.trim()) && !/[«﴿]/.test(l); };
  if (!lines.every(half)) return null;
  const out: { sadr: string; ajuz: string }[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    const [a, b] = [visibleLength(lines[i]), visibleLength(lines[i + 1])];
    if (Math.max(a, b) / Math.min(a, b) > 2) return null;
    out.push({ sadr: lines[i].trim(), ajuz: lines[i + 1].trim() });
  }
  return out;
}

/** One block (the text between blank lines) → units, in reading order. */
function readBlock(block: string, para: number): Unit[] {
  const out: Unit[] = [];
  const lines = block.split('\n');
  if (lines.length && lines.every((l) => splitBayt(l))) return lines.map((l) => ({ kind: 'bayt', ...splitBayt(l)!, para }));
  const pairs = baytPairs(lines);
  if (pairs) return pairs.map((b) => ({ kind: 'bayt', ...b, para }));
  // tokens: plain text, «quote», ﴿ayah﴾ (with its [ref])
  type Tok = { t: 'plain' | 'hadith' | 'ayah'; s: string; ref?: string };
  const toks: Tok[] = [];
  const re = /«([^»]*)»|﴿([^﴾]*)﴾(\s*\[[^\]\n]{2,40}\])?/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(block))) {
    if (m.index > last) toks.push({ t: 'plain', s: block.slice(last, m.index) });
    toks.push(m[1] !== undefined ? { t: 'hadith', s: m[1] } : { t: 'ayah', s: m[2], ref: m[3] ? ayahRef(m[3]) : undefined });
    last = re.lastIndex;
  }
  if (last < block.length) toks.push({ t: 'plain', s: block.slice(last) });

  let pendingLead = '';
  const quotes: Extract<Unit, { kind: 'quote' }>[] = [];
  const flushProse = (s: string) => { const t = tidy(s); if (visibleLength(t) > 1) out.push({ kind: 'prose', text: t, para }); };
  toks.forEach((tok, i) => {
    if (tok.t !== 'plain') {
      const u: Extract<Unit, { kind: 'quote' }> = { kind: 'quote', q: tok.t, text: tidy(tok.s), para, ...(tok.ref ? { ref: tok.ref } : {}) };
      if (pendingLead) { u.lead = pendingLead; pendingLead = ''; }
      out.push(u); quotes.push(u);
      return;
    }
    let s = tok.s;
    const prev = toks[i - 1], next = toks[i + 1];
    // right after a quote, on its line: its reference ("» البخاري (١١٥٤).", "» أحمد (٢٠٠٥٠) والنسائي (١٠١٨٧).")
    if (prev && prev.t !== 'plain') {
      const nl = s.indexOf('\n'), head = (nl < 0 ? s : s.slice(0, nl)).replace(/^[\s.!،؟]+/, '');
      const q = out[out.length - 1] as Extract<Unit, { kind: 'quote' }>;
      if (head && isRef(head) && !q.ref) { q.ref = tidy(head).replace(/[.،]\s*$/, ''); s = nl < 0 ? '' : s.slice(nl); }
      else if (!head.trim()) s = nl < 0 ? '' : s.slice(nl);
    }
    // lines that are references on their own ("رواه أبو الشيخ في العظمة (١٤٥) بإسناد صحيح.") belong to the last hadith
    const kept: string[] = [];
    for (const line of s.split('\n')) {
      const l = line.trim();
      const owner = [...quotes].reverse().find((q) => q.q === 'hadith' && !q.ref) ?? (quotes.length ? quotes[quotes.length - 1] : undefined);
      if (l && REF_START.test(bare(l)) && owner && !owner.ref) owner.ref = tidy(l).replace(/[.،]\s*$/, '');
      else kept.push(line);
    }
    s = kept.join('\n');
    // what leads into the next quote ("… قال:", "ثمَّ قرأ", "يقول ﷺ:") goes with it, never on another slide
    if (next && next.t !== 'plain') {
      // a short story before the quote ("حديث أنس … فقالت: … ؟ قال:") is all of it the lead
      if (visibleLength(tidy(s)) <= 260) { pendingLead = tidy(s).replace(/\n/g, ' '); return; }
      const sentences = s.split(/(?<=[.!؟?])\s+|\n/);
      let lead = sentences.pop() ?? '';
      while (!lead.trim() && sentences.length) lead = sentences.pop() ?? '';
      // a long lead ("ومن أصرح ما ورد …: حديث أنس … قال: جاءت أم سليم … ؟ قال:") stays whole up to the paragraph start
      if (sentences.length && visibleLength(lead) < 30) lead = `${sentences.pop()} ${lead}`;
      flushProse(sentences.join(' '));
      pendingLead = tidy(lead);
      return;
    }
    flushProse(s);
  });
  if (pendingLead) flushProse(pendingLead);
  return out;
}

/** Read the whole text into units. */
export function readSeries(text: string): Unit[] {
  const clean = text.replace(/\r/g, '').replace(INVISIBLE, '').replace(/ /g, ' ');
  const blocks = clean.split(/\n[ \t]*\n/).map((b) => b.split('\n').map((l) => l.trim()).join('\n').trim()).filter(Boolean);
  const { title, rest } = takeTitle(blocks);
  const units: Unit[] = title ? [{ kind: 'title', text: title }] : [];
  rest.forEach((b, i) => units.push(...readBlock(b, i)));
  // the last short prose paragraph closes the series ("فالتسبيح ثناءٌ على الله، وأدب في المناجاة.")
  const lastU = units[units.length - 1];
  if (lastU?.kind === 'prose' && units.length >= 4 && visibleLength(lastU.text) <= 180 && units.filter((u) => u.kind === 'prose' && u.para === lastU.para).length === 1) {
    units[units.length - 1] = { kind: 'closing', text: lastU.text };
  }
  return units;
}

// ───────────────────────────── planning ─────────────────────────────

export type SlideKind = 'cover' | 'prose' | 'hero' | 'ayat' | 'bayts' | 'closing';
export interface SlidePlan { kind: SlideKind; units: Unit[] }
export type FontRole = 'body' | 'display' | 'title';
export type Tone = 'ink' | 'accent' | 'muted';
export type BoxRole = 'heading' | 'divider' | 'hook' | 'cue' | 'body' | 'lead' | 'quote' | 'ayah' | 'source' | 'bayts' | 'ornament' | 'closing';
/** One text box of a slide, exactly as the builder draws it (text keeps its markers: *accent*, ==highlight==). */
export interface TextBox {
  role: BoxRole; text: string; font: FontRole; size: number; lineHeight: number; widthPx: number;
  tone: Tone; align: 'right' | 'center' | 'justify'; weight?: number;
  rows?: number; // bayts: one row per bayt, sadr and ajuz side by side (no wrapping)
}
/** Height in px of a text box at its width (the browser measures it with the real font). */
export type Measure = (box: TextBox) => number;

export interface SeriesSizes { body: number; hero: number; ayah: number; lead: number; ref: number; title: number; closing: number; bayt: number }
/** Line heights: metric multiples of the font size (Arabic needs ≥ 1.48 for its tall letters and tashkeel). */
const LINE = { body: 1.9, hero: 1.85, title: 1.48, ref: 1.6, bayt: 2.1 };
/** Every size is a step of the type scale (typeScale.ts) from the body size: the quote one step up, the title four. */
const sizesFor = (body: number): SeriesSizes => ({
  body, lead: body, ref: Math.max(22, stepSize(body, -3)),
  hero: stepSize(body, 1), ayah: stepSize(body, 1), title: stepSize(body, 4), closing: stepSize(body, 2), bayt: body,
});

interface PlanBox { widthPx: number; heightPx: number }
/** Decorative marks the chosen fonts can draw (the series checks them first; '' = leave the mark out). */
export interface Marks { star: string; flower: string; arrow: string }
const DEFAULT_MARKS: Marks = { star: '★', flower: '❁', arrow: '←' };
export interface PlanContext { sizes: SeriesSizes; widthPx: number; emphasis: string[]; marks?: Marks }
/** Gap between stacked boxes: about one line of body text (≥ 24px, as the layout rules ask). */
const gapFor = (s: SeriesSizes) => Math.max(28, Math.round(s.body * 1.1));
/** The gap above `cur`: a reference sits close to its quote, a lead close to what it leads into, a divider gets ≥ 45px. */
export function gapBefore(prev: TextBox, cur: TextBox, s: SeriesSizes): number {
  const g = gapFor(s);
  if (cur.role === 'divider' || prev.role === 'divider') return Math.max(48, g);
  if (cur.role === 'source') return Math.max(24, Math.round(g * 0.45));
  if (prev.role === 'lead' || prev.role === 'ornament') return Math.max(24, Math.round(g * 0.55));
  if (cur.role === 'cue') return Math.round(g * 1.6);
  return g;
}

const quoted = (u: Extract<Unit, { kind: 'quote' }>) => (u.q === 'ayah' ? `﴿${u.text}﴾` : `«${u.text}»`);

/** Each slide kind's text boxes, top to bottom (the builder lays out exactly these). */
export function boxesOf(slide: SlidePlan, c: PlanContext): TextBox[] {
  const s = c.sizes, w = c.widthPx, out: TextBox[] = [];
  const add = (b: Omit<TextBox, 'widthPx'> & { widthPx?: number }) => out.push({ widthPx: w, ...b });
  const em = (t: string) => emphasize(t, c.emphasis);
  const m = c.marks ?? DEFAULT_MARKS, star = m.star ? `*${m.star}* ` : '';
  for (const u of slide.units) {
    if (u.kind === 'title') {
      add({ role: 'heading', text: `${star}${u.text}`, font: 'title', size: s.title, lineHeight: LINE.title, tone: 'ink', align: 'center', weight: 700 });
      add({ role: 'divider', text: '', font: 'body', size: s.ref, lineHeight: 1, tone: 'accent', align: 'center' }); // a short hairline
    } else if (u.kind === 'closing') {
      if (m.flower) add({ role: 'ornament', text: m.flower, font: 'body', size: s.body, lineHeight: LINE.title, tone: 'accent', align: 'center' });
      add({ role: 'closing', text: em(u.text), font: 'display', size: s.closing, lineHeight: LINE.hero, tone: 'ink', align: 'center' });
    } else if (u.kind === 'bayt') {
      const last = out[out.length - 1];
      const line = `==${u.sadr}==\n==${u.ajuz}==`;
      if (last?.role === 'bayts') { last.text += `\n${line}`; last.rows = (last.rows ?? 1) + 1; }
      else add({ role: 'bayts', text: line, font: 'display', size: s.bayt, lineHeight: LINE.bayt, tone: 'ink', align: 'center', rows: 1 });
    } else if (u.kind === 'prose') {
      if (slide.kind === 'cover') add({ role: 'hook', text: u.text, font: 'body', size: s.lead, lineHeight: LINE.body, tone: 'ink', align: 'center' });
      else add({ role: 'body', text: u.text, font: 'body', size: s.body, lineHeight: LINE.body, tone: u.para % 2 ? 'accent' : 'ink', align: 'justify' });
    } else if (slide.kind === 'prose') {
      // a short quote inside the story: the story's size, the quote in the accent colour
      if (u.lead) add({ role: 'body', text: u.lead, font: 'body', size: s.body, lineHeight: LINE.body, tone: 'ink', align: 'justify' });
      add({ role: u.q === 'ayah' ? 'ayah' : 'quote', text: quoted(u), font: 'body', size: s.body, lineHeight: LINE.body, tone: 'accent', align: 'justify' });
      if (u.ref) add({ role: 'source', text: u.ref, font: 'body', size: s.ref, lineHeight: LINE.ref, tone: 'muted', align: 'right' });
    } else {
      // hero / ayat: the quote is the slide; what leads into it sits above in the accent colour, its reference under it
      if (u.lead) add({ role: 'lead', text: `${star}${u.lead}`, font: 'body', size: s.lead, lineHeight: LINE.body, tone: 'accent', align: 'center' });
      const size = u.q === 'ayah' || slide.kind === 'ayat' ? s.ayah : s.hero;
      add({ role: u.q === 'ayah' ? 'ayah' : 'quote', text: em(quoted(u)), font: 'display', size, lineHeight: LINE.hero, tone: 'ink', align: 'center' });
      if (u.ref) add({ role: 'source', text: u.ref, font: 'body', size: s.ref, lineHeight: LINE.ref, tone: 'muted', align: 'center' });
    }
  }
  if (slide.kind === 'cover') add({ role: 'cue', text: m.arrow ? `اسحب ${m.arrow}` : 'اسحب', font: 'body', size: s.ref, lineHeight: LINE.ref, tone: 'muted', align: 'center' });
  return out;
}

/** A box's height: bayts are one line per row; everything else is measured. */
export const heightOf = (b: TextBox, measure: Measure) => (b.role === 'divider' ? 4 : b.rows ? b.rows * b.size * b.lineHeight : measure(b));

/** The px height of a slide's stack (boxes + gaps). */
function stackHeight(boxes: TextBox[], measure: Measure, s: SeriesSizes): number {
  return boxes.reduce((h, b, i) => h + heightOf(b, measure) + (i ? gapBefore(boxes[i - 1], b, s) : 0), 0);
}

/** Which slide kind a run of units can make, or null when they cannot share a slide. */
function kindOf(run: Unit[], first: boolean): SlideKind | null {
  const k = run.map((u) => u.kind);
  if (k[0] === 'title') return first && (run.length === 1 || (run.length === 2 && k[1] === 'prose' && visibleLength((run[1] as { text: string }).text) <= 220)) ? 'cover' : null;
  if (k.includes('title')) return null;
  if (k.includes('closing')) return run.length === 1 ? 'closing' : null;
  if (k.every((x) => x === 'bayt')) return run.length <= 6 ? 'bayts' : null;
  if (k.includes('bayt')) return null;
  const quotes = run.filter((u): u is Extract<Unit, { kind: 'quote' }> => u.kind === 'quote');
  if (!quotes.length) return 'prose';
  if (run.length === 1) return quotes[0].q === 'ayah' ? 'ayat' : 'hero';
  if (quotes.length === run.length && quotes.every((q) => q.q === 'ayah') && run.length <= 3) return 'ayat';
  return quotes.length <= 1 && !quotes.some((q) => q.parts) ? 'prose' : null; // one short quote may sit inside the story
}

/** How good a slide is (lower = better); Infinity when it does not fit. */
function slideCost(kind: SlideKind, run: Unit[], fill: number): number {
  if (fill > 0.94) return Infinity;
  const target = { cover: 0.45, prose: 0.72, hero: 0.55, ayat: 0.6, bayts: 0.6, closing: 0.3 }[kind];
  let c = 1 + 3 * (fill - target) ** 2;
  if (kind === 'prose') c += run.filter((u) => u.kind === 'quote').length * 0.45; // a quote reads better on its own slide
  if (fill > 0.85) c += (fill - 0.85) * 8; // crowded
  return c;
}

/** Cut long prose paragraphs at sentence ends and long quotes at their lines / commas, so every piece fits one slide. */
function splitToFit(units: Unit[], fits: (u: Unit) => boolean): Unit[] {
  const out: Unit[] = [];
  for (const u of units) {
    if ((u.kind !== 'prose' && u.kind !== 'quote') || fits(u)) { out.push(u); continue; }
    const pieces = u.text.split(u.kind === 'quote' ? /\n|(?<=[.!؟?،:])\s+/ : /(?<=[.!؟?])\s+/).map((x) => x.trim()).filter(Boolean);
    const parts: string[] = [];
    let cur = '';
    for (const p of pieces) {
      const next = cur ? `${cur} ${p}` : p;
      const probe: Unit = u.kind === 'quote' ? { ...u, text: next, lead: parts.length ? undefined : u.lead, ref: undefined } : { ...u, text: next };
      if (cur && !fits(probe)) { parts.push(cur); cur = p; } else cur = next;
    }
    if (cur) parts.push(cur);
    parts.forEach((text, i) => out.push(u.kind === 'quote'
      ? { ...u, text: i < parts.length - 1 ? `${text} …` : text, lead: i ? undefined : u.lead, ref: i === parts.length - 1 ? u.ref : undefined, part: i, parts: parts.length }
      : { ...u, text, part: i }));
  }
  return out;
}

/** Side-by-side abyat: every half must stay on one line in its half of the column (else auto-fit shrinks the whole bayt). */
function baytsFit(b: TextBox, measure: Measure): boolean {
  if (b.role !== 'bayts') return true;
  const half = Math.floor(b.widthPx * 0.46); // two halves and the gap between them
  return b.text.split('\n').every((t) => measure({ ...b, text: t, widthPx: half, rows: undefined }) <= b.size * b.lineHeight * 1.3);
}

export interface PlanResult { slides: SlidePlan[]; sizes: SeriesSizes; cost: number }

/**
 * Cut the units into slides with a dynamic program over (where the slide starts, what kind the last slide was).
 * Tries body sizes from big to small and keeps the plan with the lowest cost (a smaller size costs a little:
 * big text reads better on a phone; more than 10 slides costs more: people stop swiping).
 */
export function planSeries(units: Unit[], box: PlanBox, measure: Measure, opts: { maxSlides?: number; bodySizes?: number[]; emphasis?: string[]; marks?: Marks } = {}): PlanResult {
  const maxSlides = Math.min(20, opts.maxSlides ?? 20);
  let best: PlanResult | null = null;
  for (const body of opts.bodySizes ?? [42, 40, 38, 36, 34]) {
    const ctx: PlanContext = { sizes: sizesFor(body), widthPx: box.widthPx, emphasis: opts.emphasis ?? [], marks: opts.marks };
    const fillOf = (kind: SlideKind, run: Unit[]) => {
      const boxes = boxesOf({ kind, units: run }, ctx);
      return boxes.every((b) => baytsFit(b, measure)) ? stackHeight(boxes, measure, ctx.sizes) / box.heightPx : Infinity;
    };
    const pieces = splitToFit(units, (u) => fillOf(u.kind === 'quote' ? (u.q === 'ayah' ? 'ayat' : 'hero') : 'prose', [u]) <= 0.88);
    const n = pieces.length;
    const KINDS: (SlideKind | null)[] = [null, 'cover', 'prose', 'hero', 'ayat', 'bayts', 'closing'];
    // dp[i][k] = best cost of slides for pieces[0..i) whose last slide is of kind KINDS[k]
    type Cell = { cost: number; from: number; fromK: number; count: number };
    const dp: Cell[][] = Array.from({ length: n + 1 }, () => KINDS.map(() => ({ cost: Infinity, from: -1, fromK: -1, count: 0 })));
    dp[0][0] = { cost: 0, from: -1, fromK: -1, count: 0 };
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < KINDS.length; k++) {
        const here = dp[i][k];
        if (!Number.isFinite(here.cost)) continue;
        for (let j = i + 1; j <= Math.min(n, i + 8); j++) {
          const run = pieces.slice(i, j), kind = kindOf(run, i === 0);
          if (!kind) continue;
          let c = slideCost(kind, run, fillOf(kind, run));
          if (!Number.isFinite(c)) break; // longer runs only get taller
          if (KINDS[k] === kind && kind === 'prose') c += 0.25; // rhythm: story, quote, story… reads better than story, story
          const a = pieces[j - 1], b = pieces[j];
          if (b && a.kind === 'prose' && b.kind === 'prose' && a.para === b.para) c += 0.6; // a paragraph cut in two
          if (b && a.kind === 'quote' && b.kind === 'quote' && a.parts && b.parts && a.para === b.para) c += 0.3; // a long quote cut in two
          const kk = KINDS.indexOf(kind), total = here.cost + c;
          if (total < dp[j][kk].cost) dp[j][kk] = { cost: total, from: i, fromK: k, count: here.count + 1 };
        }
      }
    }
    let endK = -1;
    dp[n].forEach((cell, k) => { if (Number.isFinite(cell.cost) && (endK < 0 || cell.cost < dp[n][endK].cost)) endK = k; });
    if (endK < 0) continue;
    const slides: SlidePlan[] = [];
    for (let j = n, k = endK; j > 0;) { const cell = dp[j][k]; slides.unshift({ kind: KINDS[k]!, units: pieces.slice(cell.from, j) }); j = cell.from; k = cell.fromK; }
    const cost = dp[n][endK].cost + (42 - body) * 0.05 * slides.length + Math.max(0, slides.length - 10) * 1.5 + (slides.length > maxSlides ? 1e6 : 0);
    if (!best || cost < best.cost) best = { slides, sizes: ctx.sizes, cost };
  }
  if (!best) throw new Error('This text does not fit in a carousel. Split it into two series.');
  if (best.slides.length > maxSlides) throw new Error(`This text needs ${best.slides.length} slides; a carousel holds ${maxSlides}. Split it into two series.`);
  return best;
}

/** A measurer without a browser (tests, planning on the server): ~0.42 em per letter, words never cut. */
export function estimateMeasure(box: TextBox): number {
  const per = box.size * (box.font === 'body' ? 0.42 : 0.46);
  let lines = 0;
  for (const para of box.text.split('\n')) {
    let w = 0, l = 1;
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const ww = (visibleLength(word) + 1) * per;
      if (w + ww > box.widthPx && w > 0) { l++; w = ww; } else w += ww;
    }
    lines += l;
  }
  return lines * box.size * box.lineHeight;
}

/** The word of the title the series is about ("التسبيح بين يدي الدعاء" → "تسبيح"), to colour it in the quotes. */
export function keywordOf(title: string | undefined): string | null {
  if (!title) return null;
  const STOP = new Set(['بين', 'يدي', 'في', 'من', 'على', 'إلى', 'الى', 'عن', 'مع', 'هذا', 'هذه', 'ذلك', 'التي', 'الذي', 'قصة', 'حادثة', 'باب', 'فصل']);
  const words = bare(title).split(/[\s،,:.]+/).map((w) => w.replace(/^(?:وال|فال|بال|كال|ال|و|ف)(?=..)/, '')).filter((w) => w.length >= 3 && !STOP.has(w));
  return words.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** Colour the words that carry the keyword with the accent (*word*); tashkeel and prefixes do not matter. */
function emphasize(text: string, words: string[]): string {
  const keys = words.map(bare).filter((w) => w.length >= 3);
  if (!keys.length) return text;
  return text.replace(/[؀-ۿݐ-ݿ]+/g, (w) => (keys.some((k) => bare(w).includes(k)) ? `*${w}*` : w));
}
