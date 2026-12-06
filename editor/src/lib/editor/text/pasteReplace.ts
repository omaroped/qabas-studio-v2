import { uid } from '../elements';
import { AnyElement } from '../types';
import { useEditorStore, commitElements } from '../store';

/** Paste-replace: the copied element takes the place of the selected one. It keeps the selected element's id (so the
 *  selection stays), its box (x, y, width, height), its layer slot (list position and zIndex) and its lock/hidden state;
 *  everything else comes from the copy. One undo step. Returns false when there is nothing to do. */
export function pasteReplaceElement(): boolean {
  const s = useEditorStore.getState();
  const post = s.currentPost(), clip = s.clipboard, id = s.selectedElementId;
  if (!post || !clip || !id) return false;
  const i = post.elements.findIndex((e) => e.id === id);
  if (i < 0) return false;
  const target = post.elements[i];
  if (target.locked) return false;
  const copy = JSON.parse(JSON.stringify(clip)) as AnyElement;
  if (copy.component) copy.component = { ...copy.component, instance: uid() };
  const swapped = {
    ...copy,
    id: target.id,
    x: target.x, y: target.y, width: target.width, height: target.height,
    zIndex: target.zIndex,
    locked: target.locked, hidden: target.hidden,
  } as AnyElement;
  commitElements(post, post.elements.map((e, k) => (k === i ? swapped : e)));
  return true;
}
