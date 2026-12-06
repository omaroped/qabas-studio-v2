'use client';

import { create } from 'zustand';
import { useEditorStore } from '../store';
import { slidesOf } from '../carousel/carousel';
import { uid } from '../elements';
import { runQA } from '../quality/qa';
import { tr } from '../../i18n';
import { FORMAT_DIMENSIONS, Post, PostFormat } from '../types';

// "Make all formats": copies of the open post (or of its whole carousel) in the other formats, as separate posts,
// each checked by the normal QA. The copies are only made and checked here; they are never exported from here:
// the QA-gated Export in the Render panel stays the one way out.
// The relayout is the format switch itself (store.setFormat): positions are percent of the canvas, so a copy in
// another format is the same design with the same percent positions, and QA says what no longer fits.

/** The formats a copy is made in, with the word added to the title. */
export const COPY_FORMATS: { format: PostFormat; word: string }[] = [
  { format: 'feed', word: 'feed' },
  { format: 'square', word: 'square' },
  { format: 'story', word: 'story' },
];

export interface FormatResult {
  format: PostFormat;
  title: string;
  postIds: string[];      // the new post (or every new slide, in order)
  errors: string[];       // QA errors: they block export
  warnings: string[];
}

interface State {
  running: boolean;
  results: FormatResult[];
  sourceId: string | null;
  set: (s: Partial<Pick<State, 'running' | 'results' | 'sourceId'>>) => void;
}
export const useAllFormats = create<State>((set) => ({ running: false, results: [], sourceId: null, set: (s) => set(s) }));

const S = () => useEditorStore.getState();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Formats that would give a copy of the same size as the source: skipped. */
export function targetFormats(source: PostFormat) {
  const d = FORMAT_DIMENSIONS[source];
  return COPY_FORMATS.filter((c) => FORMAT_DIMENSIONS[c.format].w !== d.w || FORMAT_DIMENSIONS[c.format].h !== d.h);
}

async function check(id: string): Promise<{ errors: string[]; warnings: string[] }> {
  S().selectPost(id);
  await wait(300);
  await document.fonts?.ready;
  await wait(700); // fonts, auto-fit
  const post = S().currentPost(), canvas = document.querySelector('.studio-canvas') as HTMLElement | null;
  if (!post || post.id !== id || !canvas) return { errors: [tr('The copy could not be opened to check it.')], warnings: [] };
  const issues = await runQA(post, canvas);
  return { errors: issues.filter((i) => i.severity === 'error').map((i) => i.message), warnings: issues.filter((i) => i.severity === 'warning').map((i) => i.message) };
}

/** Copy the open post (every slide of its carousel) into the other formats and check each copy. */
export async function makeAllFormats(): Promise<FormatResult[]> {
  const st = useAllFormats.getState();
  const src = S().currentPost();
  if (!src || st.running) return [];
  const sources: Post[] = src.carousel ? slidesOf(S().posts, src.carousel.id) : [src];
  const title = (src.title || '').trim();
  st.set({ running: true, results: [], sourceId: src.id });
  const results: FormatResult[] = [];
  try {
    for (const { format, word } of targetFormats(src.format)) {
      const setId = src.carousel ? uid() : null; // a fresh set per format: a copy never joins the original's set
      const copies = sources.map((p, i): Post => {
        const c: Post = { ...JSON.parse(JSON.stringify(p)), title: `${p.title} · ${word}`, createdAt: Date.now() };
        c.elements = c.elements.map((e) => ({ ...e, id: uid() }));
        if (setId) c.carousel = { id: setId, index: i }; else delete c.carousel;
        delete c.comments; // notes stay on the original
        return c;
      });
      S().importPosts(copies); // opens the first copy; fresh post ids
      S().setFormat(format);   // the existing format switch (the whole set when it is a carousel)
      const opened = S().currentPost();
      const ids = setId ? slidesOf(S().posts, setId).map((p) => p.id) : opened ? [opened.id] : [];
      const errors: string[] = [], warnings: string[] = [];
      for (const [i, id] of ids.entries()) {
        const r = await check(id);
        const prefix = ids.length > 1 ? `${i + 1}/${ids.length}: ` : '';
        errors.push(...r.errors.map((m) => prefix + m)); warnings.push(...r.warnings.map((m) => prefix + m));
      }
      results.push({ format, title: `${title} · ${word}`, postIds: ids, errors, warnings });
      useAllFormats.getState().set({ results: [...results] });
    }
  } finally {
    S().selectPost(src.id); // back on the post the user was working on
    useAllFormats.getState().set({ running: false });
  }
  return results;
}
