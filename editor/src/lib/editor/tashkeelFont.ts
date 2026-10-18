// Tashkeel colour. Chromium paints a combining mark with the colour of the letter it sits on (HarfBuzz merges the
// mark into the letter's cluster), so wrapping harakat in a coloured <span> does nothing, and drawing a second layer
// without the marks shifts letters in fonts that make room for marks (Scheherazade, Amiri…).
// What works: a copy of the font with a tiny colour table (COLR v0 + CPAL) that says "every mark glyph is drawn in
// colour N". The browser still shapes the whole run with the untouched GSUB/GPOS tables, so joining and mark
// placement are exactly the same; only the marks' paint changes. Letters keep the CSS colour.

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
export function markGlyphs(buf: ArrayBuffer): number[] {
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

/** A copy of a TrueType/OpenType font whose tashkeel is painted in `rgba`. Throws for formats it cannot rewrite. */
export function withMarkColor(buf: ArrayBuffer, rgba: [number, number, number, number]): ArrayBuffer {
  const v = new DataView(buf);
  const sig = v.getUint32(0);
  if (sig !== 0x00010000 && sig !== 0x4f54544f && sig !== 0x74727565) throw new Error('Tashkeel colour needs a .ttf or .otf font file.');
  const tables = readTables(v);
  if (tables.has('COLR') || tables.has('CPAL')) throw new Error('This font already has its own colours.');
  const marks = markGlyphs(buf);
  if (!marks.length) throw new Error('This font has no tashkeel marks.');
  const src = new Uint8Array(buf);
  const all: { tag: string; data: Uint8Array }[] = [...tables.values()].map((t) => ({ tag: t.tag, data: src.subarray(t.offset, t.offset + t.length) }));
  all.push({ tag: 'COLR', data: colrTable(marks) }, { tag: 'CPAL', data: cpalTable(rgba) });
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
