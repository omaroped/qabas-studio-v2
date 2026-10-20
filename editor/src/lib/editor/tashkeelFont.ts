// Tashkeel colour. Chromium paints a combining mark with the colour of the letter it sits on (HarfBuzz merges the
// mark into the letter's cluster), so wrapping harakat in a coloured <span> does nothing, and drawing a second layer
// without the marks shifts letters in fonts that make room for marks (Scheherazade, Amiri…).
// What works: a copy of the font with a tiny colour table (COLR v0 + CPAL) that says "every mark glyph is drawn in
// colour N". The browser still shapes the whole run with the untouched GSUB/GPOS tables, so joining and mark
// placement are exactly the same; only the marks' paint changes. Letters keep the CSS colour.
// Tashkeel distance (further down) moves the marks' GPOS anchors in the same copy.

/** The same set as stripTashkeel in markers.ts: harakat, tanwin, shadda, sukun, superscript alef. */
const TASHKEEL_CODEPOINTS = [...Array.from({ length: 0x0652 - 0x064b + 1 }, (_, i) => 0x064b + i), 0x0670];

interface Table { tag: string; offset: number; length: number }

function readTables(v: DataView): Map<string, Table> {
  const n = v.getUint16(4);
  const tables = new Map<string, Table>();
  for (let i = 0; i < n; i++) {
    const p = 12 + i * 16;
    const tag = String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3));
    tables.set(tag, { tag, offset: v.getUint32(p + 8), length: v.getUint32(p + 12) });
  }
  return tables;
}

/** Glyphs with GDEF class 3 (mark). */
function gdefMarks(v: DataView, gdef: Table): Set<number> | null {
  const off = v.getUint16(gdef.offset + 4);
  if (!off) return null;
  const at = gdef.offset + off, format = v.getUint16(at), out = new Set<number>();
  if (format === 1) {
    const start = v.getUint16(at + 2), count = v.getUint16(at + 4);
    for (let i = 0; i < count; i++) if (v.getUint16(at + 6 + i * 2) === 3) out.add(start + i);
  } else if (format === 2) {
    for (let i = 0; i < v.getUint16(at + 2); i++) {
      const r = at + 4 + i * 6;
      if (v.getUint16(r + 4) === 3) for (let g = v.getUint16(r); g <= v.getUint16(r + 2); g++) out.add(g);
    }
  }
  return out;
}

function cmapGlyph(v: DataView, cmap: Table, cp: number): number {
  const subtables = v.getUint16(cmap.offset + 2);
  for (let i = 0; i < subtables; i++) {
    const sub = cmap.offset + v.getUint32(cmap.offset + 4 + i * 8 + 4);
    const format = v.getUint16(sub);
    if (format === 4) {
      const segX2 = v.getUint16(sub + 6), ends = sub + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
      for (let s = 0; s < segX2; s += 2) {
        const end = v.getUint16(ends + s), start = v.getUint16(starts + s);
        if (cp < start || cp > end) continue;
        const delta = v.getInt16(deltas + s), ro = v.getUint16(ranges + s);
        if (!ro) return (cp + delta) & 0xffff;
        const g = v.getUint16(ranges + s + ro + (cp - start) * 2);
        return g ? (g + delta) & 0xffff : 0;
      }
    } else if (format === 12) {
      const groups = v.getUint32(sub + 12);
      for (let k = 0; k < groups; k++) {
        const gp = sub + 16 + k * 12, start = v.getUint32(gp), end = v.getUint32(gp + 4);
        if (cp >= start && cp <= end) return v.getUint32(gp + 8) + (cp - start);
      }
    }
  }
  return 0;
}

/** Glyphs listed by a Coverage table, in coverage-index order. */
function coverage(v: DataView, at: number): number[] {
  const format = v.getUint16(at), n = v.getUint16(at + 2), out: number[] = [];
  if (format === 1) for (let i = 0; i < n; i++) out.push(v.getUint16(at + 4 + i * 2));
  else if (format === 2) for (let i = 0; i < n; i++) { const r = at + 4 + i * 6; for (let g = v.getUint16(r); g <= v.getUint16(r + 2); g++) out.push(g); }
  return out;
}

/** Add every glyph that GSUB can turn a tashkeel glyph into (contextual forms, shadda+haraka ligatures). */
function gsubClosure(v: DataView, gsub: Table, set: Set<number>) {
  const lookupList = gsub.offset + v.getUint16(gsub.offset + 8);
  const subtables: { type: number; at: number }[] = [];
  for (let i = 0; i < v.getUint16(lookupList); i++) {
    const lk = lookupList + v.getUint16(lookupList + 2 + i * 2), type = v.getUint16(lk);
    for (let k = 0; k < v.getUint16(lk + 4); k++) {
      let at = lk + v.getUint16(lk + 6 + k * 2), t = type;
      if (t === 7) { t = v.getUint16(at + 2); at += v.getUint32(at + 4); }
      if (t >= 1 && t <= 4) subtables.push({ type: t, at });
    }
  }
  for (let grew = true, rounds = 0; grew && rounds < 8; rounds++) {
    grew = false;
    const add = (g: number) => { if (!set.has(g)) { set.add(g); grew = true; } };
    for (const { type, at } of subtables) {
      const format = v.getUint16(at), cov = coverage(v, at + v.getUint16(at + 2));
      cov.forEach((g, i) => {
        if (!set.has(g)) return;
        if (type === 1) add(format === 1 ? (g + v.getInt16(at + 4)) & 0xffff : v.getUint16(at + 6 + i * 2));
        else if (type === 2 || type === 3) {
          const seq = at + v.getUint16(at + 6 + i * 2);
          for (let j = 0; j < v.getUint16(seq); j++) add(v.getUint16(seq + 2 + j * 2));
        } else if (type === 4) {
          const ligSet = at + v.getUint16(at + 6 + i * 2);
          for (let j = 0; j < v.getUint16(ligSet); j++) {
            const lig = ligSet + v.getUint16(ligSet + 2 + j * 2), comps = v.getUint16(lig + 2);
            let all = true;
            for (let c = 1; c < comps; c++) if (!set.has(v.getUint16(lig + 4 + (c - 1) * 2))) all = false;
            if (all) add(v.getUint16(lig));
          }
        }
      });
    }
  }
}

/** Glyph ids that draw tashkeel: what the cmap gives for the harakat code points, plus the marks GSUB turns those into.
 *  (Not every GDEF mark: some fonts draw the dots of ب ت ن as separate mark glyphs, and those must keep the letter colour.) */
function markGlyphs(buf: ArrayBuffer): number[] {
  const v = new DataView(buf);
  const tables = readTables(v);
  const marks = new Set<number>();
  const cmap = tables.get('cmap');
  if (cmap) for (const cp of TASHKEEL_CODEPOINTS) { const g = cmapGlyph(v, cmap, cp); if (g) marks.add(g); }
  marks.delete(0);
  const own = new Set(marks);
  const gsub = tables.get('GSUB');
  if (gsub && marks.size) gsubClosure(v, gsub, marks);
  // GSUB may also insert letter-class glyphs next to a haraka (Scheherazade's automatic kashida): keep only real marks
  const gdef = tables.get('GDEF'), classMarks = gdef ? gdefMarks(v, gdef) : null;
  return [...marks].filter((g) => g && (own.has(g) || !classMarks || classMarks.has(g))).sort((a, b) => a - b);
}

// sum of big-endian words; tables sit on 4-byte boundaries in a zero-filled buffer, so the padding reads as 0
const checksum = (b: Uint8Array, off: number, len: number) => {
  const v = new DataView(b.buffer, b.byteOffset);
  let sum = 0;
  for (let i = 0; i < len; i += 4) sum = (sum + v.getUint32(off + i)) >>> 0;
  return sum;
};

/** COLR v0: each mark glyph has one layer = itself, painted with palette entry 0. */
function colrTable(marks: number[]): Uint8Array {
  const n = marks.length, out = new Uint8Array(14 + n * 6 + n * 4), v = new DataView(out.buffer);
  v.setUint16(0, 0); v.setUint16(2, n); v.setUint32(4, 14); v.setUint32(8, 14 + n * 6); v.setUint16(12, n);
  marks.forEach((g, i) => {
    v.setUint16(14 + i * 6, g); v.setUint16(16 + i * 6, i); v.setUint16(18 + i * 6, 1);
    v.setUint16(14 + n * 6 + i * 4, g); v.setUint16(16 + n * 6 + i * 4, 0);
  });
  return out;
}

/** CPAL v0: one palette with one colour (stored blue, green, red, alpha). */
function cpalTable([r, g, b, a]: [number, number, number, number]): Uint8Array {
  const out = new Uint8Array(18), v = new DataView(out.buffer);
  v.setUint16(0, 0); v.setUint16(2, 1); v.setUint16(4, 1); v.setUint16(6, 1); v.setUint32(8, 14); v.setUint16(12, 0);
  out.set([b, g, r, a], 14);
  return out;
}

// ── Tashkeel distance ──────────────────────────────────────────────────
// The studio fonts place their harakat with GPOS mark-to-base / mark-to-ligature anchors: a mark is drawn where its
// own anchor meets the letter's anchor. Lowering a mark's anchor by d units raises the mark by d (raising it lowers the
// mark), so marks above the letters are lifted and marks below are dropped. Mark-to-mark anchors are left alone: a
// fatha stacked on a shadda follows the shadda it sits on. Outlines, GSUB and the rest of GPOS are untouched.

type Attach = 4 | 5 | 6;

/** Mark-to-base (4), mark-to-ligature (5) and mark-to-mark (6) subtables, unwrapping extension lookups (9). */
function attachSubtables(v: DataView, gpos: Table): { type: Attach; at: number }[] {
  const lookupList = gpos.offset + v.getUint16(gpos.offset + 8), out: { type: Attach; at: number }[] = [];
  for (let i = 0; i < v.getUint16(lookupList); i++) {
    const lk = lookupList + v.getUint16(lookupList + 2 + i * 2), type = v.getUint16(lk);
    for (let k = 0; k < v.getUint16(lk + 4); k++) {
      let at = lk + v.getUint16(lk + 6 + k * 2), t = type;
      if (t === 9) { t = v.getUint16(at + 2); at += v.getUint32(at + 4); }
      if ((t === 4 || t === 5 || t === 6) && v.getUint16(at) === 1) out.push({ type: t, at });
    }
  }
  return out;
}

/** Words of a Device / VariationIndex table (a variable font's anchor deltas). */
function deviceWords(v: DataView, at: number): number[] {
  const start = v.getUint16(at), end = v.getUint16(at + 2), format = v.getUint16(at + 4);
  const n = format === 0x8000 ? 3 : 3 + Math.ceil(((end - start + 1) * [0, 2, 4, 8][format] || 0) / 16);
  return Array.from({ length: n }, (_, i) => v.getUint16(at + i * 2));
}

/** A copy of the GPOS table with the tashkeel mark anchors moved `units` further from the letters.
 *  Fonts share identical anchor tables (and whole MarkArrays) between lookups, so the move is planned per Offset16
 *  field that points at an anchor:
 *  1. mark-to-base / mark-to-ligature: a tashkeel mark's field gets -d when its class sits above the letters (average
 *     letter anchor above the baseline: the mark goes up) and +d below; letter anchors, other marks and the anchors
 *     marks attach to in mark-to-mark get 0.
 *  2. an anchor table keeps its place with the move all its fields agree on; when they disagree, it stays as it is
 *     and the fields that move point at a moved copy appended at the end of the table.
 *  3. mark-to-mark: when a mark that attaches to another mark shares its anchor with a moved one, that lookup gets its
 *     own copy of the attaching marks' anchors with the original values, so a fatha on a shadda follows the shadda. */
function shiftedGpos(src: Uint8Array, gpos: Table, marks: number[], units: number): Uint8Array {
  const v = new DataView(src.buffer, src.byteOffset), tashkeel = new Set(marks);
  const fields = new Map<number, { from: number; dy: number }>(); // Offset16 position → what it counts from, its move
  const add = (field: number, from: number, dy: number) => { if (v.getUint16(field) && !fields.has(field)) fields.set(field, { from, dy }); };
  const subtables = attachSubtables(v, gpos);
  const rows = (type: Attach, at: number, each: (from: number, field: number, cls: number) => void) => {
    const classCount = v.getUint16(at + 6), arr = at + v.getUint16(at + 10);
    const row = (from: number, start: number) => { for (let c = 0; c < classCount; c++) each(from, start + c * 2, c); };
    if (type === 5) for (let l = 0; l < v.getUint16(arr); l++) {
      const attach = arr + v.getUint16(arr + 2 + l * 2);
      for (let c = 0; c < v.getUint16(attach); c++) row(attach, attach + 2 + c * classCount * 2);
    } else for (let b = 0; b < v.getUint16(arr); b++) row(arr, arr + 2 + b * classCount * 2);
  };
  const markRecords = (at: number, each: (g: number, field: number, cls: number, from: number) => void) => {
    const markArray = at + v.getUint16(at + 8);
    coverage(v, at + v.getUint16(at + 2)).forEach((g, i) => {
      if (i < v.getUint16(markArray)) each(g, markArray + 4 + i * 4, v.getUint16(markArray + 2 + i * 4), markArray);
    });
  };
  // step 1
  for (const { type, at } of subtables) {
    const sum: number[] = [], n: number[] = [];
    rows(type, at, (from, field, c) => {
      const off = v.getUint16(field);
      if (off) { sum[c] = (sum[c] || 0) + v.getInt16(from + off + 4); n[c] = (n[c] || 0) + 1; }
      add(field, from, 0);
    });
    if (type !== 6) markRecords(at, (g, field, cls, from) => add(field, from, tashkeel.has(g) ? (n[cls] && sum[cls] / n[cls] > 0 ? -units : units) : 0));
  }
  const anchorOf = (field: number, from: number) => from + v.getUint16(field);
  const agreed = new Map<number, number | null>(); // anchor → the move all its fields agree on (null: they disagree)
  for (const [field, f] of fields) {
    const at = anchorOf(field, f.from), was = agreed.get(at);
    agreed.set(at, was === undefined || was === f.dy ? f.dy : null);
  }
  const keep = (at: number) => agreed.get(at) ?? 0; // the move the anchor table itself gets
  // the rebuilt table: the original words, then copies appended after it
  const base = gpos.length + (gpos.length & 1), extra: number[] = [];
  const out0 = src.slice(gpos.offset, gpos.offset + gpos.length), o0 = new DataView(out0.buffer);
  const clamp = (y: number) => Math.max(-32768, Math.min(32767, y));
  const pos = () => gpos.offset + base + extra.length * 2;
  const copies = new Map<string, number>();
  /** A copy of the original anchor at `at` moved by dy, placed after `after` (format 3 keeps its device / variation tables). */
  const copyAnchor = (at: number, dy: number, after = 0): number => {
    const key = `${at}|${dy}`;
    if ((copies.get(key) ?? -1) >= after) return copies.get(key)!;
    const where = pos(), format = v.getUint16(at), y = clamp(v.getInt16(at + 4) + dy) & 0xffff;
    if (format !== 3) extra.push(1, v.getUint16(at + 2), y); // format 2's contour point would override y: drop it
    else {
      const devs = [v.getUint16(at + 6), v.getUint16(at + 8)].map((off) => (off ? deviceWords(v, at + off) : null));
      extra.push(3, v.getUint16(at + 2), y, 0, 0);
      devs.forEach((words, k) => { if (words) { extra[(where - gpos.offset - base) / 2 + 3 + k] = pos() - where; extra.push(...words); } });
    }
    copies.set(key, where);
    return where;
  };
  let moved = 0, tooFar = 0;
  const point = (field: number, from: number, target: number) => {
    if (target - from > 0xffff) { tooFar++; return false; }
    o0.setUint16(field - gpos.offset, target - from);
    return true;
  };
  // step 2
  for (const at of new Set([...fields].map(([field, f]) => anchorOf(field, f.from)))) {
    const dy = keep(at);
    if (dy) o0.setInt16(at - gpos.offset + 4, clamp(v.getInt16(at + 4) + dy));
  }
  for (const [field, f] of fields) {
    const at = anchorOf(field, f.from), dy = keep(at);
    if (f.dy === dy) { if (dy) moved++; continue; }
    if (point(field, f.from, copyAnchor(at, f.dy)) && f.dy) moved++;
  }
  // step 3
  for (const { type, at } of subtables) {
    if (type !== 6) continue;
    const markArray = at + v.getUint16(at + 8), count = v.getUint16(markArray);
    const finalMove = (i: number) => {
      const field = markArray + 4 + i * 4;
      return v.getUint16(field) ? fields.get(field)?.dy ?? keep(anchorOf(field, markArray)) : 0;
    };
    if (!Array.from({ length: count }, (_, i) => finalMove(i)).some((dy) => dy)) continue;
    const arr = pos(), words = [count];
    for (let i = 0; i < count; i++) words.push(v.getUint16(markArray + 2 + i * 4), 0);
    extra.push(...words);
    for (let i = 0; i < count; i++) {
      const field = markArray + 4 + i * 4;
      if (!v.getUint16(field)) continue;
      const copy = copyAnchor(anchorOf(field, markArray), 0, arr); // offsets only count forward from the new array
      if (copy - arr > 0xffff) { tooFar++; continue; }
      extra[(arr - gpos.offset - base) / 2 + 2 + i * 2] = copy - arr;
    }
    point(at + 8, at, arr);
  }
  if (tooFar) console.warn(`tashkeel distance: ${tooFar} anchors sit too far into this large GPOS table to move`);
  if (!moved) throw new Error('This font does not place its tashkeel with anchors.');
  const out = new Uint8Array(base + extra.length * 2), o = new DataView(out.buffer);
  out.set(out0);
  extra.forEach((w, i) => o.setUint16(base + i * 2, w & 0xffff));
  return out;
}

export interface TashkeelLook {
  /** paint the tashkeel in this colour */
  rgba?: [number, number, number, number];
  /** extra distance between the marks and the letters, in % of the font size (negative = closer) */
  distance?: number;
}

/** A copy of a TrueType/OpenType font whose tashkeel is painted in `rgba`. Throws for formats it cannot rewrite. */
export function withMarkColor(buf: ArrayBuffer, rgba: [number, number, number, number]): ArrayBuffer {
  return withTashkeelLook(buf, { rgba });
}

/** A copy of a TrueType/OpenType font with its tashkeel coloured and/or moved. Throws for fonts it cannot rewrite. */
export function withTashkeelLook(buf: ArrayBuffer, look: TashkeelLook): ArrayBuffer {
  const v = new DataView(buf);
  const sig = v.getUint32(0);
  if (sig !== 0x00010000 && sig !== 0x4f54544f && sig !== 0x74727565) throw new Error('Tashkeel colour and distance need a .ttf or .otf font file.');
  const tables = readTables(v);
  if (look.rgba && (tables.has('COLR') || tables.has('CPAL'))) throw new Error('This font already has its own colours.');
  const marks = markGlyphs(buf);
  if (!marks.length) throw new Error('This font has no tashkeel marks.');
  const src = new Uint8Array(buf);
  const all: { tag: string; data: Uint8Array }[] = [...tables.values()].map((t) => ({ tag: t.tag, data: src.subarray(t.offset, t.offset + t.length) }));
  if (look.rgba) all.push({ tag: 'COLR', data: colrTable(marks) }, { tag: 'CPAL', data: cpalTable(look.rgba) });
  const headTable = tables.get('head'), gpos = tables.get('GPOS');
  const units = look.distance && headTable ? Math.round((look.distance / 100) * v.getUint16(headTable.offset + 18)) : 0;
  if (units) {
    if (!gpos) throw new Error('This font does not place its tashkeel with anchors.');
    all.find((t) => t.tag === 'GPOS')!.data = shiftedGpos(src, gpos, marks, units);
  }
  all.sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
  const n = all.length;
  let size = 12 + n * 16;
  const offsets = all.map((t) => { const o = size; size += (t.data.length + 3) & ~3; return o; });
  const out = new Uint8Array(size), o = new DataView(out.buffer);
  const pow = 2 ** Math.floor(Math.log2(n));
  o.setUint32(0, sig); o.setUint16(4, n); o.setUint16(6, pow * 16); o.setUint16(8, Math.log2(pow)); o.setUint16(10, n * 16 - pow * 16);
  all.forEach((t, i) => {
    out.set(t.data, offsets[i]);
    if (t.tag === 'head') o.setUint32(offsets[i] + 8, 0); // checkSumAdjustment is recomputed below
    const p = 12 + i * 16;
    for (let k = 0; k < 4; k++) o.setUint8(p + k, t.tag.charCodeAt(k));
    o.setUint32(p + 4, checksum(out, offsets[i], t.data.length)); o.setUint32(p + 8, offsets[i]); o.setUint32(p + 12, t.data.length);
  });
  const head = all.findIndex((t) => t.tag === 'head');
  if (head >= 0) o.setUint32(offsets[head] + 8, (0xb1b0afba - checksum(out, 0, size)) >>> 0);
  return out.buffer;
}
