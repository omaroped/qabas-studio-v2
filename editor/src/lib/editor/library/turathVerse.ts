import type { AnyElement, Post, TextElement } from '../types';
import { verse, paragraph } from '../elements';
import { decorate } from '../text/carryText';
import { sourceLine, type TurathVerse } from '../../turath';

const isText = (e: AnyElement): e is TextElement => 'text' in e && !e.hidden;

/**
 * Put a Turath verse in the post: sadr + ajuz into the bayt (the selected one, else the first; a new one when the post
 * has none), the poet into the poet slot, and the book it came from on a source line under the verse.
 */
export function withTurathVerse(post: Post, v: Pick<TurathVerse, 'sadr' | 'ajuz' | 'poet' | 'bookName' | 'authorName' | 'vol' | 'page'>, selectedId?: string | null): { elements: AnyElement[]; verseId: string; sourceId: string } {
  const els = [...post.elements];
  const text = `${v.sadr.trim()}\n${v.ajuz.trim()}`;
  const verses = els.filter((e) => e.type === 'verse' && !e.hidden);
  let target = verses.find((e) => e.id === selectedId) ?? verses[0];
  if (target) els[els.indexOf(target)] = target = { ...target, text } as AnyElement;
  else els.push(target = verse({ color: post.palette.ink, x: 50, y: 45, width: 76, height: 16, text }));

  // the poet slot shows the poet; when the book does not name one the slot is hidden rather than keep the style's sample poet
  const poetSlot = els.find((e) => isText(e) && e.role === 'poet') as TextElement | undefined;
  if (poetSlot) els[els.indexOf(poetSlot)] = v.poet ? { ...poetSlot, text: decorate(poetSlot.text, v.poet) } : { ...poetSlot, hidden: true };
  const line = sourceLine(poetSlot && v.poet ? { ...v, poet: '' } : v);

  const sourceSlot = els.find((e) => isText(e) && e.role === 'source') as TextElement | undefined;
  let sourceId: string;
  if (sourceSlot) {
    els[els.indexOf(sourceSlot)] = { ...sourceSlot, text: decorate(sourceSlot.text, line) };
    sourceId = sourceSlot.id;
  } else {
    // under the lowest of the bayt and its poet line, inside the safe margin
    const above = [target, poetSlot && v.poet ? poetSlot : null].filter(Boolean) as AnyElement[];
    const y = Math.min(92, Math.max(...above.map((e) => e.y + e.height / 2)) + 4);
    const el = paragraph({ role: 'source', x: 50, y, width: 70, height: 3.5, text: line, color: post.palette.muted, fontFamily: target.type === 'verse' ? (target as TextElement).fontFamily : '"thmanyah serif display", serif', fontSize: 18, textAlign: 'center', lineHeight: 1.4, zIndex: (target.zIndex || 1) + 1 });
    els.push(el);
    sourceId = el.id;
  }
  return { elements: els, verseId: target.id, sourceId };
}
