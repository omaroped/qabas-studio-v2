// Inline text-styling markers, rendered in the editor and in exports.
//   ==phrase==   -> highlighter bar behind the phrase
//   *phrase*     -> accent color
//   **phrase**   -> bold
//   [[name]]     -> inverted tag (dark box, light text)
//   {muted|word} -> a palette colour (paper, ink, accent, muted, panel) or {#A83224|word} any colour

export type MarkerKind = 'plain' | 'highlight' | 'accent' | 'bold' | 'tag' | 'color';

export interface Segment {
  text: string;
  kind: MarkerKind;
  color?: string; // for kind 'color': a palette key or #hex
}

const COLOR_RE = /^\{(paper|ink|accent|muted|panel|#[0-9a-fA-F]{6})\|([^{}|\n]*)\}/;

interface Token {
  marker: string;
  kind: MarkerKind;
}

// Ordered so ** is tried before *, etc.
const TOKENS: Token[] = [
  { marker: '==', kind: 'highlight' },
  { marker: '**', kind: 'bold' },
  { marker: '[[', kind: 'tag' },     // closed by ]]
  { marker: '*',  kind: 'accent' },
];

const TAG_CLOSE = ']]';

export function parseMarkers(input: string): Segment[] {
  const segments: Segment[] = [];
  let buffer = '';
  let i = 0;
  const len = input.length;

  // Helper: find the next non-overlapping closing marker from position `from`
  const findClose = (from: number, close: string): number => input.indexOf(close, from);

  const flushBuffer = () => {
    if (buffer.length) {
      segments.push({ text: buffer, kind: 'plain' });
      buffer = '';
    }
  };

  while (i < len) {
    let matched: { kind: MarkerKind; contentEnd: number; content: string; next: number; color?: string } | null = null;

    if (input[i] === '{') {
      const m = COLOR_RE.exec(input.slice(i));
      if (m) matched = { kind: 'color', contentEnd: i + m[0].length - 1, content: m[2], next: i + m[0].length, color: m[1] };
    }
    for (const tok of matched ? [] : TOKENS) {
      if (input.startsWith(tok.marker, i)) {
        if (tok.kind === 'tag') {
          const closeIdx = findClose(i + tok.marker.length, TAG_CLOSE);
          if (closeIdx !== -1) {
            const content = input.slice(i + tok.marker.length, closeIdx);
            matched = { kind: 'tag', contentEnd: closeIdx, content, next: closeIdx + TAG_CLOSE.length };
            break;
          }
        } else {
          // search for the matching closing marker of the same kind
          // We must avoid matching nested different markers here; this is a simple editor,
          // so we just look for the next occurrence of the same marker.
          const closeIdx = input.indexOf(tok.marker, i + tok.marker.length);
          if (closeIdx !== -1) {
            const content = input.slice(i + tok.marker.length, closeIdx);
            matched = { kind: tok.kind, contentEnd: closeIdx, content, next: closeIdx + tok.marker.length };
            break;
          }
        }
      }
    }

    if (matched) {
      flushBuffer();
      segments.push(matched.color ? { text: matched.content, kind: matched.kind, color: matched.color } : { text: matched.content, kind: matched.kind });
      i = matched.next;
    } else {
      buffer += input[i];
      i++;
    }
  }
  flushBuffer();
  return segments;
}

// For preview in plain text (strips markers)
export function stripMarkers(input: string): string {
  return parseMarkers(input).map((s) => s.text).join('');
}

// ── Writing markers back (used by the on-canvas text toolbar) ─────────────
const OPEN: Record<Exclude<MarkerKind, 'plain' | 'color'>, [string, string]> = {
  highlight: ['==', '=='], accent: ['*', '*'], bold: ['**', '**'], tag: ['[[', ']]'],
};

export function serializeSegments(segs: Segment[]): string {
  return segs.map((s) => {
    if (!s.text) return '';
    if (s.kind === 'plain') return s.text;
    if (s.kind === 'color') return `{${s.color}|${s.text}}`;
    const [o, c] = OPEN[s.kind];
    return o + s.text + c;
  }).join('');
}

const same = (a: Segment, b: { kind: MarkerKind; color?: string }) => a.kind === b.kind && (a.kind !== 'color' || a.color === b.color);

/** Set the mark of plain-text range [start, end) in one line's segments. If the whole range already has it, remove it (toggle). */
function markLine(segs: Segment[], start: number, end: number, mark: { kind: MarkerKind; color?: string }): Segment[] {
  const out: Segment[] = [];
  let pos = 0;
  for (const s of segs) {
    const a = pos, b = pos + s.text.length; pos = b;
    const cut = [a, Math.max(a, Math.min(b, start)), Math.max(a, Math.min(b, end)), b];
    for (let k = 0; k < 3; k++) if (cut[k + 1] > cut[k]) out.push({ ...s, text: s.text.slice(cut[k] - a, cut[k + 1] - a), inRange: k === 1 } as Segment & { inRange?: boolean });
  }
  const inside = out.filter((s) => (s as Segment & { inRange?: boolean }).inRange);
  const toggleOff = mark.kind !== 'plain' && inside.length > 0 && inside.every((s) => same(s, mark));
  const next = out.map((s) => {
    const { inRange, ...seg } = s as Segment & { inRange?: boolean };
    if (!inRange) return seg;
    return toggleOff || mark.kind === 'plain' ? { text: seg.text, kind: 'plain' as MarkerKind } : { text: seg.text, kind: mark.kind, ...(mark.color ? { color: mark.color } : {}) };
  });
  // merge neighbours with the same mark
  const merged: Segment[] = [];
  for (const s of next) { const last = merged[merged.length - 1]; if (last && same(last, s)) last.text += s.text; else merged.push({ ...s }); }
  return merged;
}

/** Apply a mark to plain-text offsets [start, end) of a (multi-line) marker string. Lines are joined by \n (1 char). */
export function applyMark(text: string, start: number, end: number, mark: { kind: MarkerKind; color?: string }): string {
  if (end <= start) return text;
  let offset = 0;
  return text.split('\n').map((line) => {
    const segs = parseMarkers(line);
    const len = segs.reduce((n, s) => n + s.text.length, 0);
    const a = Math.max(start, offset) - offset, b = Math.min(end, offset + len) - offset;
    offset += len + 1;
    return a < b ? serializeSegments(markLine(segs, a, b, mark)) : line;
  }).join('\n');
}

/** Which marks cover the whole plain range (for toolbar button states). */
export function marksInRange(text: string, start: number, end: number): { kind: MarkerKind; color?: string }[] {
  const found: Segment[] = [];
  let offset = 0;
  for (const line of text.split('\n')) {
    let pos = offset;
    for (const s of parseMarkers(line)) {
      const a = pos, b = pos + s.text.length; pos = b;
      if (b > start && a < end && s.text.length) found.push(s);
    }
    offset = pos + 1;
  }
  if (!found.length) return [];
  const first = found[0];
  return found.every((s) => same(s, first)) && first.kind !== 'plain' ? [{ kind: first.kind, color: first.color }] : [];
}

// Tashkeel (harakat, tanwin, shadda, sukun, superscript alef). Hiding them never changes the saved text.
const TASHKEEL_RE = /[\u064B-\u0652\u0670]/g;
export function stripTashkeel(text: string): string { return text.replace(TASHKEEL_RE, ''); }
