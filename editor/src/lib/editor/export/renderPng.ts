'use client';

import { tokenOwner } from '../colorTokens';
import { tr } from '@/lib/i18n';
import { useEditorStore } from '../store';
import { useQA, runQA, Issue } from '../quality/qa';
import { FORMAT_DIMENSIONS, Post } from '../types';
import { stripMarkers } from '../text/markers';
import { slidesOf } from '../carousel/carousel';
import { makeZip, dataUrlBytes } from './zip';
import { makePdf } from './pdf';
import { isVideoFormat, VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS, VIDEO_MIN_SECONDS } from './videoSettings';
import { HOSTED } from '../../hosted/mode';
import { localDate } from '@/lib/utils';

// Render the canvas DOM to a PNG at native resolution. Editor-only overlays
// (selection outlines, QA outlines, guides, safe-area) are switched off for the capture.
async function renderNodeToPng(node: HTMLElement, w: number, h: number, pixelRatio = 1): Promise<string> {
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
function brokenFontFaces(css: string): string[] {
  const out = new Set<string>();
  for (const [face] of css.matchAll(/@font-face\s*{[^}]*}/g)) {
    const family = /font-family:\s*([^;]+);/.exec(face)?.[1].trim().replace(/^["']|["']$/g, '') ?? '?';
    const urls = [...face.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/g)].map((m) => m[2]);
    const ok = (u: string) => /^data:[^,]*,./.test(u) && !/^data:(text\/|application\/json)/i.test(u);
    if (!urls.length || !urls.some(ok)) out.add(family);
  }
  return [...out];
}

function downloadExport(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** File name: date_firstwords_format.png (the slug is only ever used here). */
function exportFileName(post: Post, scale = 1): string {
  const now = new Date();
  const d = localDate(now);
  const t = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const firstText = post.elements
    .filter((e) => 'text' in e && typeof (e as { text?: string }).text === 'string' && ['verse', 'headline', 'paragraph'].includes(e.type))
    .map((e) => stripMarkers((e as { text: string }).text))
    .find((t) => t.trim().length > 0) ?? post.styleId;
  const slug = firstText.replace(/[ً-ْٰ]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 4).join('-') || 'post';
  return `${d}_${slug}_${post.format}${scale === 2 ? '@2x' : ''}_${t}_${now.getMilliseconds().toString().padStart(3, '0')}.png`;
}

type ExportResult =
  | { ok: true; fileName: string; url: string; dataUrl: string }
  | { ok: false; issues: Issue[] };
type CaptureResult = { ok: true; post: Post; dataUrl: string } | { ok: false; issues: Issue[] };

/** The ONE export path used everywhere: re-run QA on the live canvas, refuse if anything blocks, then save + download. */
let exporting = false;
export async function exportCurrentPost(opts: { force?: boolean } = {}): Promise<ExportResult> {
  if (exporting) throw new Error('An export is already running. Wait for it to finish.');
  exporting = true;
  try {
    const scale = useEditorStore.getState().exportScale === 2 ? 2 : 1;
    const capture = await captureCurrentPost(!!opts.force, scale);
    if (!capture.ok) return capture;
    const { dataUrl, post } = capture;
    const fileName = exportFileName(post, scale);
    const res = await fetch('/api/exports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fileName, dataUrl }) });
    const saved = await res.json().catch((e) => { console.warn('Export reply was not JSON', e); return {}; });
    if (!res.ok || !saved.ok) throw new Error(saved.error || `Export could not be saved (${res.status}).`);
    const name = saved.fileName || fileName;
    downloadExport(dataUrl, name);
    return { ok: true, fileName: name, url: saved.url, dataUrl };
  } finally { exporting = false; }
}

// force = a person pressed "Export anyway" in the Render panel. The AI chat, MCP agents and the Telegram bot never pass it: for them the check stays a hard stop.
async function captureCurrentPost(force: boolean, scale: number): Promise<CaptureResult> {
  const store = useEditorStore.getState();
  const post = store.currentPost();
  const canvas = document.querySelector('.studio-canvas') as HTMLElement | null;
  if (!post || canvas?.dataset.postId !== post.id) return { ok: false, issues: [{ elementId: null, severity: 'error', message: tr('Nothing to export.') }] };
  const tokens = tokenOwner(post, store.posts).colorTokens;
  const issues = await runQA(post, canvas);
  const assertUnchanged = () => {
    if (useEditorStore.getState().currentPost() !== post || tokenOwner(post, useEditorStore.getState().posts).colorTokens !== tokens || !canvas.isConnected) throw new Error(tr('The post changed during export. Please export again.'));
  };
  assertUnchanged();
  useQA.getState().set(issues);
  const blocking = issues.filter((i) => i.severity === 'error');
  if (blocking.length && !force) return { ok: false, issues: blocking };
  const { w, h } = FORMAT_DIMENSIONS[post.format];
  const dataUrl = await renderNodeToPng(canvas, w, h, scale);
  assertUnchanged();
  return { ok: true, post, dataUrl };
}

export async function exportCurrentVideo(seconds: number, audio: File | null) {
  if (HOSTED) throw new Error(tr('MP4 export is available in the local studio.'));
  if (exporting) throw new Error(tr('An export is already running. Wait for it to finish.'));
  if (!isVideoFormat(useEditorStore.getState().currentPost()?.format ?? '')) throw new Error(tr('Choose Reel or Story to export MP4.'));
  if (!Number.isInteger(seconds) || seconds < VIDEO_MIN_SECONDS || seconds > VIDEO_MAX_SECONDS) throw new Error(tr('Choose a video duration between 3 and 90 seconds.'));
  if ((audio?.size ?? 0) > VIDEO_MAX_BYTES) throw new Error(tr('The frame and audio together exceed the 9 MB limit.'));

  exporting = true;
  try {
    const capture = await captureCurrentPost(false, 1);
    if (!capture.ok) return capture;
    const frame = await fetch(capture.dataUrl).then((response) => response.blob());
    if (frame.size + (audio?.size ?? 0) > VIDEO_MAX_BYTES) throw new Error(tr('The frame and audio together exceed the 9 MB limit.'));
    const form = new FormData();
    form.set('frame', frame, 'frame.png');
    form.set('seconds', String(seconds));
    form.set('name', exportFileName(capture.post).slice(0, -4));
    if (audio) form.set('audio', audio);
    const res = await fetch('/api/exports/video', { method: 'POST', body: form });
    const saved = await res.json().catch(() => null);
    if (!res.ok || !saved?.ok) throw new Error(tr(saved?.error || 'Could not encode the video. Check the audio file and try again.'));
    downloadExport(saved.url, saved.fileName);
    return { ok: true, fileName: saved.fileName as string } as const;
  } finally { exporting = false; }
}

type SetExportResult =
  | { ok: true; folder: string; files: string[]; saved: string | null; zipName: string; pdfName?: string }
  | { ok: false; slide: number; postId: string; issues: Issue[] };

/** Wait until the canvas shows post `id` and its fonts and auto-fit have settled. */
async function canvasFor(id: string): Promise<HTMLElement> {
  for (let t = 0; t < 100; t++) {
    const el = document.querySelector(`.studio-canvas[data-post-id="${id}"]`) as HTMLElement | null;
    if (el) { await document.fonts?.ready; await new Promise((r) => setTimeout(r, 700)); return el; }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(tr('The slide did not open. Please export again.'));
}

/** Export every slide of a carousel set in order: 01.png, 02.png … into one folder data/exports/<date_words_set_time>/
 *  (local studio) and one .zip download. Each slide is checked like a single export: the first slide with QA errors
 *  stops the whole export (it stays open so you see the problems) unless `force` (a person pressed "Export anyway"). */
export async function exportCarousel(setId: string, opts: { force?: boolean; pdf?: boolean } = {}): Promise<SetExportResult> {
  if (exporting) throw new Error('An export is already running. Wait for it to finish.');
  exporting = true;
  const store = useEditorStore.getState();
  const openBefore = store.currentPostId;
  let blockedAt: string | null = null;
  try {
    const slides = slidesOf(store.posts, setId);
    if (!slides.length) throw new Error(tr('This post is not part of a carousel.'));
    const k = store.exportScale === 2 ? 2 : 1;
    const shots: { name: string; dataUrl: string }[] = [];
    for (const [i, slide] of slides.entries()) {
      useEditorStore.getState().selectPost(slide.id);
      const canvas = await canvasFor(slide.id);
      const post = useEditorStore.getState().currentPost();
      if (!post || post.id !== slide.id) throw new Error(tr('The post changed during export. Please export again.'));
      const tokens = tokenOwner(post, useEditorStore.getState().posts).colorTokens;
      const issues = await runQA(post, canvas);
      useQA.getState().set(issues);
      const blocking = issues.filter((x) => x.severity === 'error');
      if (blocking.length && !opts.force) { blockedAt = slide.id; return { ok: false, slide: i + 1, postId: slide.id, issues: blocking }; }
      const { w, h } = FORMAT_DIMENSIONS[post.format];
      const dataUrl = await renderNodeToPng(canvas, w, h, k);
      if (useEditorStore.getState().currentPost() !== post || tokenOwner(post, useEditorStore.getState().posts).colorTokens !== tokens || !canvas.isConnected) throw new Error(tr('The post changed during export. Please export again.'));
      shots.push({ name: `${String(i + 1).padStart(slides.length > 99 ? 3 : 2, '0')}.png`, dataUrl });
    }
    const folder = exportFileName(slides[0], k).replace(/\.png$/, '').replace(new RegExp(`_${slides[0].format}`), `_${slides[0].format}_set`);
    // the local studio keeps the set in one folder; the web edition has no exports folder (the zip is the export)
    if (!HOSTED) {
      for (const shot of shots) {
        const res = await fetch('/api/exports/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder, fileName: shot.name, dataUrl: shot.dataUrl }) });
        const saved = await res.json();
        if (!res.ok || !saved.ok) throw new Error(saved.error || `Export could not be saved (${res.status}).`);
      }
    }
    if (opts.pdf) {
      // the same QA-gated slide PNGs, as one PDF (one page per slide) instead of the zip
      const pdf = await makePdf(shots.map((s) => dataUrlBytes(s.dataUrl)), folder);
      const pdfUrl = URL.createObjectURL(pdf);
      downloadExport(pdfUrl, `${folder}.pdf`);
      setTimeout(() => URL.revokeObjectURL(pdfUrl), 10000);
      return { ok: true, folder, files: shots.map((s) => s.name), saved: HOSTED ? null : `data/exports/${folder}`, zipName: `${folder}.zip`, pdfName: `${folder}.pdf` };
    }
    const zip = makeZip(shots.map((s) => ({ name: `${folder}/${s.name}`, data: dataUrlBytes(s.dataUrl) })));
    const url = URL.createObjectURL(zip);
    downloadExport(url, `${folder}.zip`);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return { ok: true, folder, files: shots.map((s) => s.name), saved: HOSTED ? null : `data/exports/${folder}`, zipName: `${folder}.zip` };
  } finally {
    exporting = false;
    // back to the slide that was open (a blocked export leaves the slide with the problems open)
    if (!blockedAt && openBefore) useEditorStore.getState().selectPost(openBefore);
  }
}
