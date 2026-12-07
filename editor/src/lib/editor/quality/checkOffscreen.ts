'use client';

import { create } from 'zustand';
import { useEditorStore } from '../store';
import { runQA, type Issue } from './qa';

/** The post drawn off screen for a check, and the node it was drawn into. */
export const useCheckPost = create<{ id: string | null; node: HTMLElement | null }>(() => ({ id: null, node: null }));
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
let queue: Promise<unknown> = Promise.resolve();

/**
 * Check a post that is not open: draw it off screen at its native size, run the same quality check as the
 * canvas, then take it away. The open post and the user's view do not change. One check at a time.
 */
export function checkOffscreen(id: string): Promise<Issue[]> {
  const run = queue.then(async () => {
    useCheckPost.setState({ id, node: null });
    try {
      const deadline = Date.now() + 5000;
      let node = useCheckPost.getState().node;
      while (!node || node.dataset.postId !== id) {
        if (Date.now() > deadline) throw new Error('The slide could not be drawn to check it.');
        await frame();
        node = useCheckPost.getState().node;
      }
      await document.fonts?.ready;
      await Promise.all([...node.querySelectorAll('img')].map((img) => img.decode().catch((e) => { console.warn('A photo did not load for the check', e); })));
      await frame(); await frame(); // text fitting runs in layout effects after the fonts arrive
      const post = useEditorStore.getState().posts.find((p) => p.id === id);
      if (!post) throw new Error('The slide is gone, so it could not be checked.');
      return await runQA(post, node);
    } finally {
      useCheckPost.setState({ id: null, node: null });
    }
  });
  queue = run.catch(() => undefined);
  return run;
}

