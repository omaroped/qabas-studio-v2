'use client';

import { tr } from '@/lib/i18n';
import { useEditorStore } from './store';
import { useQA, runQA, Issue } from './qa';
import { FORMAT_DIMENSIONS, Post } from './types';
import { stripMarkers } from './markers';

// Render the canvas DOM to a PNG at native resolution. Editor-only overlays
// (selection outlines, QA outlines, guides, safe-area) are switched off for the capture.
export async function renderNodeToPng(node: HTMLElement, w: number, h: number, pixelRatio = 1): Promise<string> {
  const { toPng, getFontEmbedCSS } = await import('html-to-image');
  node.classList.add('exporting');
  try {
    await document.fonts?.ready;
    const options = {
      width: w,
      height: h,
      pixelRatio, // 2 = 2160px wide: sharper text, Instagram downsizes it to 1080
      cacheBust: false,
      style: { transform: 'none', margin: '0', boxShadow: 'none', border: 'none' },
      filter: (n: Node) => !(n instanceof HTMLElement && (n.dataset?.editorOnly !== undefined || n.dataset?.placeholder === 'true')),
    };
    // html-to-image only warns when a font file cannot be fetched and then draws the PNG in a fallback font
    // (and remembers the failure until the page reloads). Check the embedded fonts first and stop instead.
    const fontEmbedCSS = await getFontEmbedCSS(node, options);
    const broken = brokenFontFaces(fontEmbedCSS);
    if (broken.length) throw new Error(tr('The font “{f}” could not be loaded, so the PNG would use another font. Reload the page and export again.', { f: broken.join('”, “') }));
    return await toPng(node, { ...options, fontEmbedCSS });
  } finally {
    node.classList.remove('exporting');
  }
}

/** Families whose @font-face did not embed as a real font file (empty url(), or an error page saved as the font). */
export function brokenFontFaces(css: string): string[] {
  const out = new Set<string>();
  for (const [face] of css.matchAll(/@font-face\s*{[^}]*}/g)) {
    const family = /font-family:\s*([^;]+);/.exec(face)?.[1].trim().replace(/^["']|["']$/g, '') ?? '?';
    const urls = [...face.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/g)].map((m) => m[2]);
    const ok = (u: string) => /^data:[^,]*,./.test(u) && !/^data:(text\/|application\/json)/i.test(u);
    if (!urls.length || !urls.some(ok)) out.add(family);
  }
  return [...out];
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
  return `${d}_${slug}_${post.format}${scale === 2 ? '@2x' : ''}_${t}_${now.getMilliseconds().toString().padStart(3, '0')}.png`;
}

export type ExportResult =
  | { ok: true; fileName: string; url: string; dataUrl: string }
  | { ok: false; issues: Issue[] };

/** The ONE export path used everywhere: re-run QA on the live canvas, refuse if anything blocks, then save + download. */
let exporting = false;
export async function exportCurrentPost(opts: { force?: boolean } = {}): Promise<ExportResult> {
  if (exporting) throw new Error('An export is already running. Wait for it to finish.');
  exporting = true;
  try { return await captureCurrentPost(!!opts.force); } finally { exporting = false; }
}

// force = a person pressed "Export anyway" in the Render panel. The AI chat, MCP agents and the Telegram bot never pass it: for them the check stays a hard stop.
async function captureCurrentPost(force: boolean): Promise<ExportResult> {
  const store = useEditorStore.getState();
  const post = store.currentPost();
  const canvas = document.querySelector('.studio-canvas') as HTMLElement | null;
  if (!post || !canvas) return { ok: false, issues: [{ elementId: null, severity: 'error', message: tr('Nothing to export.') }] };
  const issues = await runQA(post, canvas);
  const assertUnchanged = () => {
    if (useEditorStore.getState().currentPost() !== post || !canvas.isConnected) throw new Error(tr('The post changed during export. Please export again.'));
  };
  assertUnchanged();
  useQA.getState().set(issues);
  const blocking = issues.filter((i) => i.severity === 'error');
  if (blocking.length && !force) return { ok: false, issues: blocking };
  const { w, h } = FORMAT_DIMENSIONS[post.format];
  const k = store.exportScale === 2 ? 2 : 1;
  const dataUrl = await renderNodeToPng(canvas, w, h, k);
  assertUnchanged();
  let fileName = exportFileName(post, k);
  const res = await fetch('/api/exports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fileName, dataUrl }) });
  const saved = await res.json().catch((e) => { console.warn('Export reply was not JSON', e); return {}; });
  if (!res.ok || !saved.ok) throw new Error(saved.error || `Export could not be saved (${res.status}).`);
  const { url } = saved;
  fileName = saved.fileName || fileName;
  downloadDataUrl(dataUrl, fileName);
  return { ok: true, fileName, url, dataUrl };
}
