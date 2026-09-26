// Inline text-styling markers, rendered in the editor and in exports.
//   ==phrase==   -> highlighter bar behind the phrase
//   *phrase*     -> accent color
//   **phrase**   -> bold
//   [[name]]     -> inverted tag (dark box, light text)

export type MarkerKind = 'plain' | 'highlight' | 'accent' | 'bold' | 'tag';

export interface Segment {
  text: string;
  kind: MarkerKind;
}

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
    let matched: { kind: MarkerKind; contentEnd: number; content: string; next: number } | null = null;

    for (const tok of TOKENS) {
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
      segments.push({ text: matched.content, kind: matched.kind });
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
