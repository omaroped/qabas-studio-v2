'use client';

import { useCallback, useMemo, useRef } from 'react';
import { useEditorStore } from '@/lib/editor/store';
import type { AnyElement, Post } from '@/lib/editor/types';

export interface Gesture {
  /** Begin a gesture (drag, typing session, font trial): later updates skip history. */
  start: () => void;
  /** Change the element: one undo step on its own, or part of the open gesture. */
  update: (patch: Partial<AnyElement>) => void;
  /** End the gesture: commit=true pushes ONE undo step if anything changed. */
  end: (commit: boolean) => void;
}

/** One gesture = one undo step, using the store's own drag API (skipHistory + commitDrag). */
export function useElementGesture(id: string): Gesture {
  const updateElement = useEditorStore((s) => s.updateElement);
  const commitDrag = useEditorStore((s) => s.commitDrag);
  const pre = useRef<Post | null>(null);

  const start = useCallback(() => {
    if (pre.current) return;
    const post = useEditorStore.getState().currentPost();
    if (post) pre.current = JSON.parse(JSON.stringify(post));
  }, []);
  const update = useCallback((patch: Partial<AnyElement>) => {
    updateElement(id, patch, pre.current ? { skipHistory: true } : undefined);
  }, [id, updateElement]);
  const end = useCallback((commit: boolean) => {
    const before = pre.current;
    pre.current = null;
    if (!before || !commit) return;
    const now = useEditorStore.getState().currentPost();
    if (!now || now.id !== before.id) return;
    const was = before.elements.find((e) => e.id === id);
    const is = now.elements.find((e) => e.id === id);
    if (JSON.stringify(was) !== JSON.stringify(is)) commitDrag(before);
  }, [id, commitDrag]);

  return useMemo(() => ({ start, update, end }), [start, update, end]);
}
