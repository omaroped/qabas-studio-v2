import { AnyElement, Post, TextElement } from './types';
import { uid } from './elements';

// Template fields: name a slot on the text elements of a finished post (`verse`, `poet`, `source`…), then fill many
// posts from a list. Pure functions only (no store, no DOM): the studio part is templateFill.ts.

const TEXT_TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter']);
export const isTextEl = (e: AnyElement): e is TextElement => TEXT_TYPES.has(e.type);

/** Slot names compare without case and without stray spaces. */
export const slotKey = (s: string) => s.normalize('NFC').trim().toLowerCase();

/** The slots of a post, in element order, each once, with the elements that carry it. */
export function slotsOf(post: Post): { name: string; ids: string[] }[] {
  const out: { name: string; ids: string[] }[] = [];
  for (const e of post.elements) {
    if (!isTextEl(e) || !e.slot?.trim()) continue;
    const k = slotKey(e.slot);
    const found = out.find((s) => slotKey(s.name) === k);
    if (found) found.ids.push(e.id); else out.push({ name: e.slot.trim(), ids: [e.id] });
  }
  return out;
}

export type Row = Record<string, string>;
export interface ParsedRows { rows: Row[]; keys: string[]; format: 'json' | 'table' | 'lines'; error?: string }

/** One CSV line into cells ("quoted, with commas" and "" for a quote inside). */
function splitCsv(line: string, sep: string): string[] {
  const cells: string[] = [];
  let cur = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"' && cur === '') quoted = true;
    else if (c === sep) { cells.push(cur); cur = ''; }
    else cur += c;
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}

/**
 * Turn what was pasted into rows.
 *  - JSON: an array of objects (or { rows: [...] }): the keys are the slot names.
 *  - A table (comma, tab or | separated) whose first line names slots of the template: that line is the header.
 *  - Anything else: one row per line; "a | b | c" or tabs fill the template's slots in order.
 */
export function parseRows(input: string, slotNames: string[]): ParsedRows {
  const text = input.replace(/\r\n?/g, '\n').trim();
  if (!text) return { rows: [], keys: [], format: 'lines' };
  const known = new Set(slotNames.map(slotKey));

  if (/^[[{]/.test(text)) {
    try {
      const data = JSON.parse(text) as unknown;
      const list = Array.isArray(data) ? data : Array.isArray((data as { rows?: unknown }).rows) ? (data as { rows: unknown[] }).rows : [data];
      const rows: Row[] = [];
      for (const [i, item] of list.entries()) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return { rows: [], keys: [], format: 'json', error: `Item ${i + 1} is not an object like {"verse": "…"}.` };
        rows.push(Object.fromEntries(Object.entries(item as Record<string, unknown>).map(([k, v]) => [k.trim(), v == null ? '' : typeof v === 'string' ? v : String(v)])));
      }
      return { rows, keys: [...new Set(rows.flatMap((r) => Object.keys(r)))], format: 'json' };
    } catch (e) {
      console.warn('Template fields: the pasted JSON could not be read', e);
      return { rows: [], keys: [], format: 'json', error: `The JSON could not be read: ${(e as Error).message}` };
    }
  }

  const lines = text.split('\n').filter((l) => l.trim());
  for (const sep of ['\t', '|', ',']) {
    const head = splitCsv(lines[0], sep);
    if (head.length > 1 && head.some((h) => known.has(slotKey(h)))) {
      const rows = lines.slice(1).map((l) => {
        const cells = splitCsv(l, sep);
        return Object.fromEntries(head.map((h, i) => [h, cells[i] ?? '']));
      });
      return { rows, keys: head, format: 'table' };
    }
  }
  // no header: one post per line, cells fill the slots in their order (a lone column fills the first slot)
  const sep = lines.some((l) => l.includes('\t')) ? '\t' : '|';
  const cols = lines.map((l) => (sep === '|' ? l.split('|').map((c) => c.trim()) : splitCsv(l, '\t')));
  const rows = cols.map((cells) => Object.fromEntries(cells.map((c, i) => [slotNames[i] ?? `#${i + 1}`, c])));
  return { rows, keys: [...new Set(rows.flatMap((r) => Object.keys(r)))], format: 'lines' };
}

export interface Filled { post: Post; filled: string[]; unknown: string[] }

/** A new post with the look of `template` and the row's values in its slots. `unknown` = row keys that match no slot. */
export function fillPost(template: Post, row: Row, title: string): Filled {
  const copy: Post = JSON.parse(JSON.stringify(template));
  delete copy.content; delete copy.revision; delete copy.updatedAt; delete copy.carousel; delete copy.comments;
  copy.id = uid();
  copy.createdAt = Date.now();
  copy.title = title;
  const byKey = new Map(Object.entries(row).map(([k, v]) => [slotKey(k), v]));
  const filled = new Set<string>();
  copy.elements = copy.elements.map((e) => {
    const el = { ...e, id: uid() } as AnyElement;
    if (isTextEl(el) && el.slot?.trim()) {
      const k = slotKey(el.slot);
      if (byKey.has(k)) { el.text = byKey.get(k) as string; filled.add(k); }
    }
    return el;
  });
  const slotKeys = new Set(slotsOf(template).map((s) => slotKey(s.name)));
  return { post: copy, filled: [...filled], unknown: Object.keys(row).filter((k) => !slotKeys.has(slotKey(k))) };
}

/** A short title for a filled post: the first words of its first filled value. */
export function rowTitle(row: Row, index: number): string {
  const first = Object.values(row).find((v) => v.trim());
  const words = (first ?? '').replace(/==/g, '').replace(/\s+/g, ' ').trim().split(' ').slice(0, 6).join(' ');
  return words || `Row ${index + 1}`;
}
