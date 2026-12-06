'use client';

import { useEditorStore } from './store';
import { runQA } from './quality/qa';
import { fillPost, rowTitle, slotsOf, slotKey, type Row } from './templateFields';
import type { Post } from './types';

// Template fields, studio part: one new post per row (the look of the template post, the row's text in its slots),
// each one opened and run through the quality check. Nothing is exported: the posts only appear in the Posts list.

const S = () => useEditorStore.getState();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface RowReport { row: number; id: string; title: string; errors: string[]; warnings: string[]; unknownKeys: string[] }
export interface FillReport {
  template: string;
  created: RowReport[];
  /** rows with a QA error ("row 7: text doesn't fit…") */
  problems: string[];
  /** template slots that no row filled */
  unfilledSlots: string[];
  /** list columns / keys that match no slot of the template */
  unknownKeys: string[];
}

/** Open a post, let fonts and auto-fit settle, run the quality check on it. */
async function checkPost(id: string) {
  S().selectPost(id);
  await wait(700);
  const post = S().currentPost(), canvas = document.querySelector('.studio-canvas') as HTMLElement | null;
  return post && canvas ? await runQA(post, canvas) : [];
}

/** Fill `template` from `rows`. Slots are read from the template's `slot` names; empty rows are skipped. */
export async function fillFromRows(template: Post, rows: Row[], onProgress?: (done: number, total: number) => void): Promise<FillReport> {
  const slots = slotsOf(template);
  if (!slots.length) throw new Error('This post has no template slots. Name a slot on a text element first (Inspector, "Template slot").');
  const usable = rows.map((row, i) => ({ row, n: i + 1 })).filter((r) => Object.values(r.row).some((v) => v.trim()));
  if (!usable.length) throw new Error('The list has no rows.');

  const filledPosts = usable.map(({ row, n }) => ({ n, row, ...fillPost(template, row, rowTitle(row, n - 1)) }));
  const before = new Set(S().posts.map((p) => p.id));
  S().importPosts(filledPosts.map((f) => f.post));
  // importPosts gives every post a fresh id, in order: the new ones are the posts that were not there before
  const ids = S().posts.filter((p) => !before.has(p.id)).map((p) => p.id);

  const created: RowReport[] = [];
  for (const [i, f] of filledPosts.entries()) {
    const issues = await checkPost(ids[i]);
    created.push({
      row: f.n, id: ids[i], title: f.post.title,
      errors: issues.filter((x) => x.severity === 'error').map((x) => x.message),
      warnings: issues.filter((x) => x.severity === 'warning').map((x) => x.message),
      unknownKeys: f.unknown,
    });
    onProgress?.(i + 1, filledPosts.length);
  }
  S().selectPost(ids[0]);

  const filledKeys = new Set(filledPosts.flatMap((f) => f.filled));
  return {
    template: template.title,
    created,
    problems: created.flatMap((c) => c.errors.map((m) => `row ${c.row}: ${m}`)),
    unfilledSlots: slots.filter((s) => !filledKeys.has(slotKey(s.name))).map((s) => s.name),
    unknownKeys: [...new Set(created.flatMap((c) => c.unknownKeys))],
  };
}
