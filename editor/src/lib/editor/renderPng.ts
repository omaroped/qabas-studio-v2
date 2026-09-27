'use client';

import { tr } from '@/lib/i18n';
import { toPng } from 'html-to-image';
import { useEditorStore } from './store';
import { useQA, runQA, Issue } from './qa';
import { FORMAT_DIMENSIONS, Post } from './types';
import { stripMarkers } from './markers';

// Render the canvas DOM to a PNG at native resolution. Editor-only overlays
// (selection outlines, QA outlines, guides, safe-area) are switched off for the capture.
export async function renderNodeToPng(node: HTMLElement, w: number, h: number, pixelRatio = 1): Promise<string> {
  node.classList.add('exporting');
  try {
    await document.fonts?.ready;
    return await toPng(node, {
      width: w,
      height: h,
      pixelRatio, // 2 = 2160px wide: sharper text, Instagram downsizes it to 1080
      cacheBust: false,
      style: { transform: 'none', margin: '0', boxShadow: 'none', border: 'none' },
      filter: (n) => !(n instanceof HTMLElement && (n.dataset?.editorOnly !== undefined || n.dataset?.placeholder === 'true')),
    });
  } finally {
    node.classList.remove('exporting');
  }
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** File name: date_firstwords_format.png (the slug is only ever used here). */
export function exportFileName(post: Post, scale = 1): string {
  const now = new Date();
  const d = now.toISOString().slice(0, 10);
  const t = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const firstText = post.elements
    .filter((e) => 'text' in e && typeof (e as { text?: string }).text === 'string' && ['verse', 'headline', 'paragraph'].includes(e.type))
    .map((e) => stripMarkers((e as { text: string }).text))
    .find((t) => t.trim().length > 0) ?? post.styleId;
  const slug = firstText.replace(/[ً-ْٰ]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 4).join('-') || 'post';
  return `${d}_${slug}_${post.format}${scale === 2 ? '@2x' : ''}_${t}.png`; // time suffix: a new export never overwrites an older one
}

export type ExportResult =
  | { ok: true; fileName: string; url: string; dataUrl: string }
  | { ok: false; issues: Issue[] };

/** The ONE export path used everywhere: re-run QA on the live canvas, refuse if anything blocks, then save + download. */
export async function exportCurrentPost(): Promise<ExportResult> {
  const store = useEditorStore.getState();
  const post = store.currentPost();
  const canvas = document.querySelector('.studio-canvas') as HTMLElement | null;
  if (!post || !canvas) return { ok: false, issues: [{ elementId: null, severity: 'error', message: tr('Nothing to export.') }] };
  const issues = await runQA(post, canvas);
  useQA.getState().set(issues);
  const blocking = issues.filter((i) => i.severity === 'error');
  if (blocking.length) return { ok: false, issues: blocking };
  const { w, h } = FORMAT_DIMENSIONS[post.format];
  const k = store.exportScale === 2 ? 2 : 1;
  const dataUrl = await renderNodeToPng(canvas, w, h, k);
  const fileName = exportFileName(post, k);
  const res = await fetch('/api/exports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fileName, dataUrl }) });
  const { url } = await res.json();
  downloadDataUrl(dataUrl, fileName);
  return { ok: true, fileName, url, dataUrl };
}
