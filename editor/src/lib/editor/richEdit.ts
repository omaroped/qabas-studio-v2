'use client';

// Helpers for editing styled text directly on the canvas (contentEditable).
// The DOM shows styled spans (data-mark); we read it back into the marker string, and map the
// browser selection to plain-text offsets (markers removed, line breaks = 1 char) so the
// toolbar can apply marks with applyMark().

import { MarkerKind } from './markers';

type Run = { kind: 'text'; text: string; node: Text; mark?: string; color?: string } | { kind: 'nl'; node?: Node };

function isBlock(n: Node) { return n.nodeType === 1 && ['DIV', 'P'].includes((n as HTMLElement).nodeName); }

/** Flatten the editable DOM into text runs and line breaks, in reading order. */
function runs(root: HTMLElement): Run[] {
  const out: Run[] = [];
  const walk = (node: Node, mark?: string, color?: string) => {
    node.childNodes.forEach((c, idx) => {
      if (c.nodeType === 3) { if (c.textContent) out.push({ kind: 'text', text: c.textContent, node: c as Text, mark, color }); return; }
      if (c.nodeName === 'BR') {
        // Chrome puts a <br> inside empty/last lines of blocks: it is not an extra line
        const isTail = isBlock(node) && idx === node.childNodes.length - 1;
        if (!isTail) out.push({ kind: 'nl', node: c });
        return;
      }
      if (c.nodeType !== 1) return;
      const el = c as HTMLElement;
      if (isBlock(el) && out.length && out[out.length - 1].kind !== 'nl') out.push({ kind: 'nl' });
      walk(el, el.dataset.mark || mark, el.dataset.color || color);
    });
  };
  walk(root);
  while (out.length && out[out.length - 1].kind === 'nl') out.pop();
  return out;
}

const WRAP: Record<string, [string, string]> = { highlight: ['==', '=='], accent: ['*', '*'], bold: ['**', '**'], tag: ['[[', ']]'] };

/** Read the edited DOM back into a marker string. */
export function domToMarkers(root: HTMLElement): string {
  const rs = runs(root);
  let out = '';
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    if (r.kind === 'nl') { out += '\n'; continue; }
    // join consecutive runs with the same mark (a mark span may hold several text nodes)
    let text = r.text;
    while (i + 1 < rs.length) {
      const n = rs[i + 1];
      if (n.kind === 'text' && n.mark === r.mark && n.color === r.color) { text += n.text; i++; } else break;
    }
    if (!r.mark || r.mark === 'plain') out += text;
    else if (r.mark === 'color') out += `{${r.color}|${text}}`;
    else out += WRAP[r.mark][0] + text + WRAP[r.mark][1];
  }
  return out;
}

/** Plain-text offset of a DOM position inside root, or null if outside. */
export function plainOffset(root: HTMLElement, node: Node, offset: number): number | null {
  if (!root.contains(node)) return null;
  // normalise an element position to a text position where possible
  if (node.nodeType === 1) {
    const kids = node.childNodes;
    if (offset < kids.length) { node = kids[offset]; offset = 0; }
    else { // after the last child: take the end of the last text inside it
      let last: Node | null = node;
      while (last && last.lastChild) last = last.lastChild;
      if (last && last.nodeType === 3 && last !== node) { node = last; offset = (last.textContent || '').length; }
    }
  }
  let count = 0;
  for (const r of runs(root)) {
    if (r.kind === 'nl') { if (r.node && r.node === node) return count; count += 1; continue; }
    if (r.node === node) return count + Math.min(offset, r.text.length);
    if (node.nodeType === 1 && (node as HTMLElement).contains(r.node)) return count; // start of an element
    count += r.text.length;
  }
  return count;
}

/** DOM position for a plain-text offset (inverse of plainOffset). */
export function domPosition(root: HTMLElement, plain: number): { node: Node; offset: number } {
  let count = 0;
  let lastText: Text | null = null;
  for (const r of runs(root)) {
    if (r.kind === 'nl') { count += 1; continue; }
    lastText = r.node;
    if (plain <= count + r.text.length) return { node: r.node, offset: Math.max(0, plain - count) };
    count += r.text.length;
  }
  return lastText ? { node: lastText, offset: lastText.length } : { node: root, offset: root.childNodes.length };
}

/** Current selection inside root as plain offsets, or null. */
export function selectionOffsets(root: HTMLElement): { start: number; end: number } | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const r = sel.getRangeAt(0);
  if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) return null;
  const a = plainOffset(root, r.startContainer, r.startOffset), b = plainOffset(root, r.endContainer, r.endOffset);
  if (a == null || b == null) return null;
  return { start: Math.min(a, b), end: Math.max(a, b) };
}

export function selectOffsets(root: HTMLElement, start: number, end: number) {
  const a = domPosition(root, start), b = domPosition(root, end);
  const range = document.createRange();
  range.setStart(a.node, a.offset); range.setEnd(b.node, b.offset);
  const sel = window.getSelection();
  sel?.removeAllRanges(); sel?.addRange(range);
}

export type Mark = { kind: MarkerKind; color?: string };
