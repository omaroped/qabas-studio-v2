'use client';

import { tokenOwner, resolveToken } from '../colorTokens';
import { tr } from '@/lib/i18n';
import { HOSTED } from '@/lib/hosted/mode';
import { useEditorStore, finishHistoryGroup, selectedIds, history } from '../store';
import { holdSaves } from '../persistence/sync';
import type { AlignMode, DistributeAxis } from '../canvas/arrange';
import { validatePost } from '../persistence/validate';
import { useQA, runQA } from '../quality/qa';
import { useFonts } from '../text/fonts';
import { AnyElement, FORMAT_DIMENSIONS, Post, PostFormat, TextElement } from '../types';
import { STYLE_PRESETS } from '../../styles/presets';
import { PROFILE_PRESETS } from '../../styles/profilePresets';
import { TEXTURES } from '../../styles/textures';
import { applyMark, stripMarkers, MarkerKind } from '../text/markers';
import { verse, headline, paragraph, label, logo, footer, counter, rule, dots, seal, imageSlot } from '../elements';
import { exportCurrentPost, exportCarousel } from '../export/renderPng';
import { slidesOf, splitIntoSlides } from '../carousel/carousel';
import { makeSeries, makePost } from '../carousel/seriesMake';
import { measureLayout } from '../quality/layoutReport';
import { useContent } from '../../content/store';
import { fullCaption } from '../../content/content';
import { AGENT_ACTIONS, ROLLBACK_SAFE } from './agentActions';
import { listComments } from '../comments';
import { toast } from '@/hooks/use-toast';
import { useAssistant } from './assistant';
import { useTaste, sendFeedback, isFavorite, orderFavorites } from '../prefs/taste';
import type { QuoteItem, ScholarInfo } from '../library/quotes';
import { drawElement, recolour, type DrawArgs } from './draw';
import type { PathElement } from '../types';

interface QuotesReply { quotes?: QuoteItem[]; scholars?: ScholarInfo[] }

// Runs agent commands (sent by /api/agent over Server-Sent Events) on the live editor.

type Args = Record<string, unknown>;
const S = () => useEditorStore.getState();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let lastDrawing: string | null = null; // the drawing "make it bigger" refers to

function target(a: Args): AnyElement {
  const post = S().currentPost();
  if (!post) throw new Error('No post is open.');
  if (a.id) { const e = post.elements.find((x) => x.id === a.id); if (!e) throw new Error(`No element with id ${a.id}.`); return e; }
  if (a.type) {
    const list = post.elements.filter((x) => x.type === a.type);
    const e = list[Number(a.index ?? 0)];
    if (!e) throw new Error(`No ${a.type} #${a.index ?? 0} (this post has ${list.length}).`);
    return e;
  }
  const sel = S().selectedElement();
  if (sel) return sel;
  throw new Error('Say which element: { id } or { type, index }.');
}

function summary() {
  const s = S(), post = s.currentPost();
  return {
    post: post && {
      id: post.id, title: post.title, format: post.format, size: FORMAT_DIMENSIONS[post.format], style: post.styleId,
      look: post.followProfile === false ? { thisPostOnly: post.presetId ?? 'style' } : { followsProfile: s.activePresetId ?? 'style colours' },
      colorTokens: tokenOwner(post, s.posts).colorTokens, paperGradient: post.paperGradient, palette: post.palette, texture: { id: post.textureId, ...post.textureConfig },
      elements: [...post.elements].sort((a, b) => a.zIndex - b.zIndex).map((raw) => {
        const e = resolveToken(raw, tokenOwner(post, s.posts).colorTokens);
        const t = e as Partial<TextElement>;
        return { id: e.id, type: e.type, ...(t.text !== undefined ? { text: t.text } : {}), ...(t.fontFamily ? { font: t.fontFamily, size: t.fontSize, autoFit: t.fontSizeAuto, weight: t.fontWeight } : {}),
          ...('color' in e ? { color: e.color, colorToken: e.colorToken } : {}), x: e.x, y: e.y, width: e.width, height: e.height, rotation: e.rotation,
          ...(t.baytLayout ? { baytLayout: t.baytLayout } : {}), ...(t.hideTashkeel ? { hideTashkeel: true } : {}), ...(e.hidden ? { hidden: true } : {}),
          ...(e.name ? { name: e.name } : {}), ...(e.locked ? { locked: true } : {}), z: e.zIndex,
          ...(e.type === 'path' && e.parts ? { drawing: true, parts: e.parts.length, fills: [...new Set(e.parts.map((p) => p.fill).filter(Boolean))], thickness: e.thickness } : {}),
          ...Object.fromEntries((['tashkeelColor', 'tashkeelDistance', 'strokeWidth', 'strokeColor', 'shadow', 'shadowBlur', 'shadowX', 'shadowY', 'shadowColor', 'arc'] as const).filter((k) => t[k] !== undefined && t[k] !== false).map((k) => [k, t[k]])) };
      }),
    },
    selected: s.selectedElementId, selectedGroup: selectedIds(s),
    qa: useQA.getState().issues,
    carousel: post?.carousel ? { set: post.carousel.id, slide: post.carousel.index + 1, slides: slidesOf(s.posts, post.carousel.id).map((p) => p.id) } : null,
    // the newest posts only: the whole list is thousands of words the AI would carry through every step
    postsTotal: s.posts.length,
    posts: s.posts.slice(-RECENT_POSTS).map((p) => ({ id: p.id, title: p.title, style: p.styleId, format: p.format, open: p.id === s.currentPostId, ...(p.carousel ? { carousel: p.carousel.id, slide: p.carousel.index + 1 } : {}) })),
  };
}
const RECENT_POSTS = 15;

/**
 * The base knowledge an AI needs to work fast, in one small read (instead of state + taste + catalog, ~50,000 characters):
 * Omar's taste, the style ids with what each is for, the fonts to use, the looks, and the open post in short.
 */
async function brief() {
  const s = S(), post = s.currentPost(), T = useTaste.getState();
  let feedback: { styles?: { name: string; like: number; dislike: number }[]; latestNotes?: { rating: string; note?: string }[] } = {};
  try { feedback = (await (await fetch('/api/taste')).json()).feedback ?? {}; }
  catch (e) { console.warn('Could not read the taste summary for the brief', e); }
  const fams = useFonts.getState().families.filter((f) => !T.bannedFonts.includes(f.family));
  const short = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
  const styles = STYLE_PRESETS.filter((x) => x.defaultFormat !== 'avatar');
  return {
    howToWork: [
      'A post from a text (bayt, a few abyat, hadith, ayah, athar, quote, short paragraph): make_post {text} ONCE. It picks the layout, fonts that can draw every letter, sizes and colours, and runs QA. Give style only if the user asked for a look.',
      'Long supplied text uses make_series {text}. For a visual brief or explicit slide count, use compose_images once with the exact ordered slide plan.',
      'A change to the open post: ONE studio_batch of update_element / set_text / mark_text with the element ids below, ending with qa.',
      'Then read the errors in the reply. Fix only those, in one studio_batch. Do not call state, catalog or layout_report unless something failed.',
      'Never rewrite, shorten or translate the user\'s text. Keep tashkeel and every reference.',
    ],
    taste: {
      rules: T.rules, hiddenFonts: T.bannedFonts,
      likedStyles: (feedback.styles ?? []).filter((x) => x.like > x.dislike).slice(0, 5).map((x) => x.name),
      dislikedStyles: (feedback.styles ?? []).filter((x) => x.dislike > x.like).slice(0, 5).map((x) => x.name),
      notes: (feedback.latestNotes ?? []).slice(-5).map((x) => `${x.rating}: ${x.note}`),
    },
    styles: Object.fromEntries(styles.map((x) => [x.id, short(x.description, 110)])),
    avatarStyles: STYLE_PRESETS.filter((x) => x.defaultFormat === 'avatar').map((x) => x.id),
    looks: Object.fromEntries(PROFILE_PRESETS.map((p) => [p.id, `${p.name}: ${p.fonts.display} / ${p.fonts.body}`])),
    activeLook: s.activePresetId,
    fonts: {
      favorites: orderFavorites(fams).map((f) => f.family),
      arabic: fams.filter((f) => f.script === 'arabic' && !isFavorite(f)).slice(0, 25).map((f) => f.family),
      banned: ['Amiri'],
    },
    formats: Object.keys(FORMAT_DIMENSIONS),
    markers: '==highlight== *accent* **bold** [[tag]] {muted|colour}',
    open: post && {
      id: post.id, style: post.styleId, format: post.format,
      elements: post.elements.filter((e) => !e.hidden).map((e) => ({ id: e.id, type: e.type, ...((e as Partial<TextElement>).text ? { text: short(stripMarkers((e as TextElement).text), 60) } : {}) })),
      qaErrors: useQA.getState().issues.filter((i) => i.severity === 'error').map((i) => i.message),
    },
    postsTotal: s.posts.length,
  };
}

function catalog() {
  return {
    styles: STYLE_PRESETS.map((s) => ({ id: s.id, name: s.name, defaultFormat: s.defaultFormat, description: s.description })),
    presets: PROFILE_PRESETS.map((p) => ({ id: p.id, name: p.name, nameAr: p.nameAr, description: p.description, palette: p.palette, fonts: p.fonts })),
    textures: TEXTURES.map((t) => ({ id: t.id, name: t.name })),
    fonts: [...orderFavorites(useFonts.getState().families), ...useFonts.getState().families.filter((f) => !isFavorite(f))].filter((f) => !useTaste.getState().bannedFonts.includes(f.family)).map((f) => ({ family: f.family, script: f.script, favorite: isFavorite(f) })),
    formats: Object.fromEntries(Object.entries(FORMAT_DIMENSIONS).map(([k, v]) => [k, v.label])),
    elementTypes: ['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter', 'rule', 'dots', 'seal', 'image'],
    markers: '==highlight== *accent* **bold** [[tag]] {muted|colour} (palette keys: paper ink accent muted panel, or #hex)',
    actions: AGENT_ACTIONS,
  };
}

/** target of generate_image / use_photo: "background" (or nothing) = a new full-canvas photo; else an image element's id. */
function photoTarget(a: Args): AnyElement | null {
  const into = a.target && a.target !== 'background' ? target({ id: a.target }) : null;
  if (into && into.type !== 'image') throw new Error(`Element ${into.id} is a ${into.type}, not an image.`);
  return into;
}

/** Put a library photo into an image element, or behind everything as a full-canvas background (one undo step). */
function placePhoto(url: string, into: AnyElement | null, name: string) {
  const now = S();
  if (into) { now.updateElement(into.id, { src: url } as Partial<AnyElement>); return { id: into.id, url }; }
  const el = imageSlot({ x: 50, y: 50, width: 100, height: 100, src: url, fit: 'cover', fadeMask: false, name });
  validatePost({ ...now.currentPost()!, elements: [...now.currentPost()!.elements, el] });
  now.addElement(el);
  S().reorderLayer(el.id, S().currentPost()!.elements.length - 1); // to the back: index 0 is the front
  finishHistoryGroup(now); // add + send to back = one undo step
  return { id: el.id, url };
}

function makeElement(a: Args): AnyElement {
  const post = S().currentPost()!;
  const pal = post.palette;
  const { type, ...props } = a as Args & { type: string };
  const p = props as Partial<AnyElement> & { text?: string };
  switch (type) {
    case 'verse': return verse({ color: pal.ink, x: 50, y: 50, width: 76, height: 16, ...p, text: p.text ?? 'بَيْتٌ جَدِيدٌ' });
    case 'headline': return headline({ color: pal.ink, x: 50, y: 30, width: 80, height: 12, ...p, text: p.text ?? 'عُنْوَانٌ' });
    case 'paragraph': return paragraph({ color: pal.ink, x: 50, y: 50, width: 70, height: 20, ...p, text: p.text ?? 'نَصٌّ جَدِيدٌ.' });
    case 'label': return label({ color: pal.ink, x: 50, y: 10, ...p, text: p.text ?? 'LABEL' });
    case 'logo': return logo({ color: pal.ink, x: 86, y: 7, ...p, text: p.text ?? 'قَبَس' });
    case 'footer': return footer({ color: pal.muted, x: 50, y: 94, ...p, text: p.text ?? '@QAB.ASA' });
    case 'counter': return counter({ color: pal.ink, x: 14, y: 94, ...p });
    case 'rule': return rule({ color: pal.muted, x: 50, y: 50, width: 60, ...p });
    case 'dots': return dots({ color: pal.muted, activeColor: pal.accent, x: 50, y: 94, ...p });
    case 'seal': return seal({ color: pal.ink, ringColor: pal.ink, x: 12, y: 92, ...p, text: p.text ?? 'قَبَس' });
    case 'image': return imageSlot({ x: 50, y: 50, width: 60, height: 40, ...p });
    default: throw new Error(`Unknown element type ${type}.`);
  }
}

async function run(action: string, a: Args): Promise<unknown> {
  const s = S();
  switch (action) {
    case 'taste': {
      const t = await (await fetch('/api/taste')).json();
      return { hiddenFonts: t.bannedFonts, favoriteFonts: t.favoriteFonts, rules: t.rules, feedback: t.feedback };
    }
    case 'hide_font': { const r = await S().hideFont(String(a.family)); return { hiddenFonts: useTaste.getState().bannedFonts, postsChanged: r.replaced, replacedWith: r.with }; }
    case 'favorite_font': case 'unfavorite_font': {
      const f = useFonts.getState().families.find((x) => x.family === String(a.family));
      if (!f) throw new Error(`No font called "${a.family}". Use catalog to see the fonts.`);
      if ((action === 'favorite_font') !== isFavorite(f)) await useTaste.getState().toggleFavorite(f.family, isFavorite(f));
      return { favorites: orderFavorites(useFonts.getState().families).map((x) => x.family) };
    }
    case 'show_font': await useTaste.getState().unbanFont(String(a.family)); return { hiddenFonts: useTaste.getState().bannedFonts };
    case 'add_rule': await useTaste.getState().addRule(String(a.rule)); return { rules: useTaste.getState().rules };
    case 'remove_rule': await useTaste.getState().removeRule(Number(a.index)); return { rules: useTaste.getState().rules };
    case 'rate_post': {
      const post = S().currentPost(); if (!post) throw new Error('No post is open.');
      if (a.rating !== 'like' && a.rating !== 'dislike') throw new Error('rating must be "like" or "dislike".');
      await sendFeedback(post, a.rating, a.note as string | undefined); return { saved: true };
    }
    case 'state': return { ...summary(), taste: { hiddenFonts: useTaste.getState().bannedFonts, rules: useTaste.getState().rules } };
    case 'catalog': return catalog();
    case 'brief': return brief();
    case 'new_post': {
      if (a.format && !Object.hasOwn(FORMAT_DIMENSIONS, String(a.format))) throw new Error('Unknown post format.');
      if (a.style && !STYLE_PRESETS.some((x) => x.id === a.style)) throw new Error('Unknown style.');
      const id = s.newPost((a.style as string) || undefined, (a.format as PostFormat) || undefined); return { id }; }
    case 'select_post': s.selectPost(a.id as string); return { id: a.id };
    case 'set_format': if (!Object.hasOwn(FORMAT_DIMENSIONS, String(a.format))) throw new Error('Unknown post format.'); s.setFormat(a.format as PostFormat); return {};
    case 'apply_style': if (!STYLE_PRESETS.some((x) => x.id === a.style)) throw new Error(`Unknown style ${a.style}. See catalog.styles.`); s.applyStyle(a.style as string); return {};
    case 'set_profile_preset': if (a.preset && !PROFILE_PRESETS.some((x) => x.id === a.preset)) throw new Error(`Unknown preset ${a.preset}.`); s.setActivePreset((a.preset as string) ?? null); return {};
    case 'set_post_look': s.setPostLook(a.mode as string); return {};
    case 'set_texture': {
      if (a.texture) s.applyTexture(a.texture as string);
      const patch: Args = {};
      for (const k of ['intensity', 'scale', 'tint', 'blend']) if (a[k] !== undefined) patch[k] = a[k];
      if (Object.keys(patch).length) S().updateTextureConfig(patch as never);
      return {};
    }
    case 'set_palette': s.updatePalette(a as never); return {};
    case 'update_element': case 'set_text': {
      const el = target(a);
      if (typeof a.fontFamily === 'string' && useTaste.getState().bannedFonts.includes(a.fontFamily)) throw new Error(`Omar hid the font “${a.fontFamily}” (he doesn't like it). Pick another one.`);
      const { id: _i, type: _t, index: _x, ...patch } = a;
      validatePost({ ...s.currentPost()!, elements: s.currentPost()!.elements.map((item) => item.id === el.id ? { ...item, ...patch } : item) });
      s.updateElement(el.id, patch as Partial<AnyElement>);
      return { id: el.id };
    }
    case 'mark_text': {
      const el = target(a) as TextElement;
      const plain = stripMarkers(el.text);
      const at = plain.indexOf(String(a.find));
      if (at < 0) throw new Error(`“${a.find}” is not in the text (${plain.slice(0, 60)}…).`);
      s.updateElement(el.id, { text: applyMark(el.text, at, at + String(a.find).length, { kind: a.mark as MarkerKind, color: a.color as string | undefined }) } as Partial<AnyElement>);
      return { id: el.id, text: (S().currentPost()!.elements.find((e) => e.id === el.id) as TextElement).text };
    }
    case 'add_element': { const el = makeElement(a); validatePost({ ...s.currentPost()!, elements: [...s.currentPost()!.elements, el] }); s.addElement(el); return { id: el.id }; }
    case 'draw': {
      const post = s.currentPost()!;
      const el = drawElement(post, a as DrawArgs, a.near ? target(typeof a.near === 'string' ? { id: a.near } : a.near as Args) : null);
      validatePost({ ...post, elements: [...post.elements, el] });
      s.addElement(el); lastDrawing = el.id;
      return { id: el.id, x: el.x, y: el.y, width: el.width, height: el.height };
    }
    case 'edit_drawing': {
      const post = s.currentPost()!;
      const isDrawing = (e?: AnyElement): e is PathElement => !!e && e.type === 'path' && !!(e as PathElement).parts;
      const sel = s.selectedElement();
      const old = a.id ? target(a) : isDrawing(sel ?? undefined) ? sel! : post.elements.find((e) => e.id === lastDrawing) ?? [...post.elements].reverse().find((e) => isDrawing(e));
      if (!isDrawing(old ?? undefined)) throw new Error('No drawing to change. Draw one first, or give its id.');
      const d = old as PathElement;
      let next: PathElement = { ...d };
      const num = (v: unknown, name: string) => { const n = Number(v); if (!Number.isFinite(n)) throw new Error(`${name} must be a number.`); return n; };
      // a new picture in the same place and size
      if (a.shape || a.svg || a.parts) {
        const made = drawElement(post, { color: d.color, thickness: d.thickness, ...(a as DrawArgs), x: d.x, y: d.y, width: d.width, height: undefined, place: undefined, anchor: undefined }, null);
        next = { ...made, id: d.id, zIndex: d.zIndex, rotation: d.rotation, opacity: d.opacity, name: a.name || a.shape ? made.name : d.name };
      } else if (a.color !== undefined || a.fill !== undefined) next = { ...next, ...recolour(d, post.palette, { color: a.color as string, fill: a.fill as string }) };
      if (a.scale !== undefined) { const k = num(a.scale, 'scale'); if (k <= 0 || k > 20) throw new Error('scale is a factor such as 1.5 (bigger) or 0.7 (smaller).'); next.width = d.width * k; next.height = d.height * k; }
      if (a.thickness !== undefined) { next.thickness = Math.max(0.01, Math.min(120, num(a.thickness, 'thickness'))); if (next.parts) next.parts = next.parts.map(({ thickness: _own, ...p }) => p); }
      if (a.rotation !== undefined) next.rotation = num(a.rotation, 'rotation');
      if (a.opacity !== undefined) next.opacity = Math.max(0, Math.min(1, num(a.opacity, 'opacity')));
      if (a.near || a.anchor) {
        // move it next to something (or to a named spot) at its current size
        const spot = drawElement(post, { shape: 'square', width: next.width, height: next.height, place: a.place as DrawArgs['place'], gap: a.gap as number, anchor: a.anchor as string }, a.near ? target(typeof a.near === 'string' ? { id: a.near } : a.near as Args) : null);
        next.x = spot.x; next.y = spot.y;
        if (a.place === 'around') { next.width = spot.width; next.height = spot.height; }
        if (a.place === 'around' || a.place === 'behind') next.zIndex = spot.zIndex;
      }
      if (a.x !== undefined) next.x = num(a.x, 'x');
      if (a.y !== undefined) next.y = num(a.y, 'y');
      if (a.dx !== undefined) next.x += num(a.dx, 'dx');
      if (a.dy !== undefined) next.y += num(a.dy, 'dy');
      validatePost({ ...post, elements: post.elements.map((e) => (e.id === d.id ? next : e)) });
      const { id: _id, type: _type, ...patch } = next;
      s.updateElement(d.id, patch); s.selectElement(d.id); lastDrawing = d.id;
      return { id: d.id, x: next.x, y: next.y, width: next.width, height: next.height };
    }
    case 'remove_element': { const el = target(a); s.removeElement(el.id); return { id: el.id }; }
    case 'select_element': { if (a.id === null) { s.selectElement(null); return {}; } const el = target(a); s.selectElement(el.id); return { id: el.id }; }
    case 'select_elements': {
      const ids = (Array.isArray(a.ids) ? a.ids : []).map((id) => target({ id }).id);
      if (!ids.length) throw new Error('Give ids: ["…", "…"].');
      s.setSelection(ids, ids[0]); return { selected: ids };
    }
    case 'align': {
      if (!['left', 'center', 'right', 'top', 'middle', 'bottom'].includes(String(a.mode))) throw new Error('mode: left | center | right | top | middle | bottom.');
      if (Array.isArray(a.ids)) s.setSelection(a.ids.map((id) => target({ id }).id));
      s.alignSelected(a.mode as AlignMode); return { selected: selectedIds(S()) };
    }
    case 'distribute': {
      if (!['horizontal', 'vertical'].includes(String(a.axis))) throw new Error('axis: horizontal | vertical.');
      if (Array.isArray(a.ids)) s.setSelection(a.ids.map((id) => target({ id }).id));
      if (selectedIds(S()).length < 3) throw new Error('Distribute needs 3 or more elements.');
      s.distributeSelected(a.axis as DistributeAxis); return { selected: selectedIds(S()) };
    }
    case 'copy_style': { const el = target(a); s.copyStyle(el.id); return { from: el.id }; }
    case 'paste_style': {
      if (!S().styleClipboard) throw new Error('Copy a style first (copy_style).');
      if (Array.isArray(a.ids)) s.setSelection(a.ids.map((id) => target({ id }).id));
      else if (a.id || a.type) { const el = target(a); s.setSelection([el.id]); }
      s.pasteStyle(); return { to: selectedIds(S()) };
    }
    case 'generate_image': {
      const prompt = String(a.prompt ?? '').trim();
      if (prompt.length < 3) throw new Error('Give prompt: what the picture shows. No words in it: the studio writes the text.');
      const post = s.currentPost();
      if (!post) throw new Error('No post is open.');
      const into = photoTarget(a); // check before the minute-long wait
      const { w, h } = FORMAT_DIMENSIONS[post.format], r = w / h;
      const aspect = typeof a.aspect === 'string' ? a.aspect : r > 1.3 ? 'landscape' : r < 0.65 ? 'story' : r < 0.9 ? 'portrait' : 'square';
      const res = await fetch('/api/generate-image', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, aspect, stub: !!(window as unknown as { __qabasAgyStub?: boolean }).__qabasAgyStub }) });
      const data = await res.json();
      // no new picture (quota, agy missing…): the library still has photos, so say how to use one instead of designing without
      if (!res.ok || !data.ok) throw new Error(`${data.error || `Making the picture failed (${res.status}).`} Instead, choose a fitting photo from the library: list_photos { search? }, then use_photo { id, target? }.`);
      const now = S();
      if (now.currentPostId !== post.id || (into && !now.currentPost()!.elements.some((e) => e.id === into.id)))
        throw new Error(`The open post changed while the picture was being made. It is saved: add it with add_element { type: "image", src: "${data.url}" }.`);
      return { ...placePhoto(data.url, into, 'AI background'), fileName: data.fileName, seconds: data.seconds };
    }
    case 'list_photos': {
      const res = await fetch('/api/photos');
      if (!res.ok) throw new Error(`The photo library did not answer (${res.status}).`);
      const words = String(a.search ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const all = ((await res.json()).photos ?? []) as { id: string; label: string; fileName: string; category: string; url: string; file: string }[];
      const found = all.filter((x) => (!a.category || x.category === a.category) && words.every((w) => `${x.label} ${x.fileName} ${x.category}`.toLowerCase().includes(w)));
      const limit = Math.min(Math.max(Number(a.limit) || 40, 1), 200);
      // where it came from tells what it is: Omar's own (sent from Telegram), made by generate_image, or the templates
      const from = (f: string) => /[\\/]uploads[\\/]/.test(f) ? 'sent by Omar' : /[\\/]generated[\\/]/.test(f) ? 'generated' : 'library';
      return { total: all.length, matched: found.length, photos: found.slice(0, limit).map((x) => ({ id: x.id, label: x.label, category: x.category, from: from(x.file), url: x.url })) };
    }
    case 'use_photo': {
      if (!s.currentPost()) throw new Error('No post is open.');
      const into = photoTarget(a);
      let url = typeof a.url === 'string' && /^\/api\/photos\/file\/[\w-]+$/.test(a.url) ? a.url : '';
      if (!url) {
        if (typeof a.id !== 'string' || !a.id) throw new Error('Give id (from list_photos) or url (/api/photos/file/…).');
        const res = await fetch('/api/photos');
        const hit = (((await res.json()).photos ?? []) as { id: string; url: string }[]).find((x) => x.id === a.id);
        if (!hit) throw new Error(`No photo ${a.id} in the library. list_photos shows what is there.`);
        url = hit.url;
      }
      return placePhoto(url, into, 'Photo');
    }
    case 'reorder_layer': { const el = target(a); s.reorderLayer(el.id, Number(a.index)); return { id: el.id }; }
    case 'list_components': {
      const { useComponents, usageCount } = await import('../components');
      return { components: useComponents.getState().list.map((c) => ({ id: c.id, name: c.name, variant: c.variant, parts: c.parts.map((p) => p.type), usedIn: usageCount(c.id, s.posts) })) };
    }
    case 'insert_component': {
      const { useComponents, insertComponent } = await import('../components');
      if (!useComponents.getState().list.some((c) => c.id === a.id)) throw new Error(`No component ${a.id}. See list_components.`);
      return { ids: insertComponent(String(a.id)) };
    }
    case 'set_tashkeel': {
      // distance alone leaves with / without as it is; hide alone (or nothing) works as before
      const distance = a.distance === undefined ? undefined : Number(a.distance);
      if (distance !== undefined && !Number.isFinite(distance)) throw new Error('distance: a number, -10…40 (% of the font size; 0 = the font\'s own).');
      const patch = distance === undefined ? {} : { tashkeelDistance: Math.max(-10, Math.min(40, distance)) || undefined };
      const hide = a.hide !== undefined || distance === undefined;
      if (a.id || a.type) { const el = target(a); s.updateElement(el.id, { ...(hide ? { hideTashkeel: !!a.hide } : {}), ...patch } as Partial<AnyElement>); return { id: el.id }; }
      if (hide) s.setAllTashkeel(!!a.hide);
      if (distance !== undefined) for (const e of S().currentPost()?.elements ?? []) if ('text' in e) S().updateElement(e.id, patch as Partial<AnyElement>);
      return {};
    }
    case 'apply_type_scale': return { changed: s.setTypeScale(a.mode === 'roles' ? 'roles' : 'snap') };
    case 'undo': s.undo(); return {};
    case 'redo': s.redo(); return {};
    case 'content_import': { const r = await useContent.getState().importText(String(a.text ?? '')); return r; }
    case 'content_list': {
      const C = useContent.getState(); if (!C.loaded) await C.fetch();
      const { posts, review, issues } = useContent.getState();
      return posts.filter((p) => (a.day == null || p.day === Number(a.day)) && (a.type == null || p.type === a.type))
        .map((p) => ({ id: p.id, day: p.day, type: p.type, theme: p.theme, poet: p.poet, status: review[p.id]?.status ?? 'needs_checking', madePosts: review[p.id]?.postIds ?? [], issues: issues(p) }));
    }
    case 'content_make_post': {
      const C = useContent.getState(); if (!C.loaded) await C.fetch();
      const p = useContent.getState().posts.find((x) => x.id === a.id); if (!p) throw new Error(`No content post ${a.id}.`);
      const errs = useContent.getState().issues(p).filter((i) => i.severity === 'error');
      if (errs.length) throw new Error(`Content ${a.id} has problems: ${errs.map((e) => e.message).join(' ')}`);
      const r = await useContent.getState().makePost(String(a.id)); await wait(300); return r;
    }
    case 'content_restyle': { const C = useContent.getState(); if (!C.loaded) await C.fetch(); const r = await useContent.getState().restyle(String(a.id), a.style ? String(a.style) : undefined); if (!r) throw new Error(`No post made yet from ${a.id}.`); await wait(300); return r; }
    case 'content_make_day': { const C = useContent.getState(); if (!C.loaded) await C.fetch(); const r = await useContent.getState().makeDay(Number(a.day)); await wait(300); return r; }
    case 'content_caption': {
      const C = useContent.getState(); if (!C.loaded) await C.fetch();
      const p = useContent.getState().posts.find((x) => x.id === a.id); if (!p) throw new Error(`No content post ${a.id}.`);
      return { caption: fullCaption(p) };
    }
    case 'layout_report': {
      const post = s.currentPost(), canvas = document.querySelector('.studio-canvas') as HTMLElement | null;
      if (!post || !canvas) throw new Error('No post is open.');
      await wait(300); // let fonts/auto-fit settle after the last change
      return measureLayout(post, canvas);
    }
    case 'qa': {
      await wait(500);
      const post = S().currentPost(), canvas = document.querySelector('.studio-canvas') as HTMLElement | null;
      if (!post || !canvas) return { issues: [] };
      const issues = await runQA(post, canvas); useQA.getState().set(issues); return { issues };
    }
    case 'list_comments': {
      const post = S().currentPost();
      if (!post) throw new Error('No post is open.');
      const status = a.status === undefined ? 'all' : String(a.status);
      if (status !== 'open' && status !== 'resolved' && status !== 'all') throw new Error('status is open, resolved or all.');
      return { comments: listComments(post, status) };
    }
    case 'export': {
      if (a.scale === 1 || a.scale === 2) S().setExportScale(a.scale);
      await wait(600); // let the canvas settle (fonts, auto-fit)
      const r = await exportCurrentPost();
      return r.ok ? { fileName: r.fileName, saved: HOSTED ? null : `data/exports/${r.fileName}` } : { blocked: true, issues: r.issues };
    }
    case 'make_carousel': {
      if (a.format && !Object.hasOwn(FORMAT_DIMENSIONS, String(a.format))) throw new Error('Unknown post format.');
      if (a.style && !STYLE_PRESETS.some((x) => x.id === a.style)) throw new Error(`Unknown style ${a.style}. See catalog.styles.`);
      let parts: { text: string; title?: string }[];
      if (Array.isArray(a.parts)) {
        parts = a.parts.map((x) => typeof x === 'string' ? { text: x } : { text: String((x as Args).text ?? ''), ...((x as Args).title ? { title: String((x as Args).title) } : {}) });
      } else if (typeof a.text === 'string' && a.text.trim()) {
        parts = splitIntoSlides(a.text, { slides: a.slides ? Number(a.slides) : undefined, maxChars: a.maxChars ? Number(a.maxChars) : undefined }).map((text) => ({ text }));
      } else throw new Error('Give { text } (it is split into slides) or { parts: [...] } (one slide each).');
      if (a.title && parts.length) parts[0] = { ...parts[0], title: String(a.title) };
      if (!parts.length || parts.length > 20) throw new Error('A carousel has 1 to 20 slides.');
      const ids = s.makeCarousel(parts, { styleId: (a.style as string) || undefined, format: (a.format as PostFormat) || undefined });
      await wait(300);
      const first = S().posts.find((p) => p.id === ids[0]);
      return { set: first?.carousel?.id, slides: ids, open: ids[0] };
    }
    case 'compose_images': {
      const { composeImages } = await import('../carousel/composeImages');
      return composeImages(a);
    }
    case 'make_series': {
      if (a.format && !Object.hasOwn(FORMAT_DIMENSIONS, String(a.format))) throw new Error('Unknown post format.');
      if (a.style && !STYLE_PRESETS.some((x) => x.id === a.style)) throw new Error(`Unknown style ${a.style}. See catalog.styles.`);
      return makeSeries({
        text: String(a.text ?? ''), title: typeof a.title === 'string' ? a.title : undefined, style: (a.style as string) || undefined,
        format: (a.format as PostFormat) || undefined, emphasis: Array.isArray(a.emphasis) ? a.emphasis.map(String) : undefined,
        maxSlides: a.maxSlides ? Number(a.maxSlides) : undefined,
      });
    }
    case 'make_post': {
      if (a.format && !Object.hasOwn(FORMAT_DIMENSIONS, String(a.format))) throw new Error('Unknown post format.');
      if (a.style && !STYLE_PRESETS.some((x) => x.id === a.style)) throw new Error(`Unknown style ${a.style}. See brief.styles.`);
      return makePost({
        text: String(a.text ?? ''), title: typeof a.title === 'string' ? a.title : undefined, style: (a.style as string) || undefined,
        format: (a.format as PostFormat) || undefined, emphasis: Array.isArray(a.emphasis) ? a.emphasis.map(String) : undefined,
      });
    }
    case 'add_slide': {
      const id = s.addSlide(typeof a.text === 'string' ? a.text : '', typeof a.title === 'string' ? a.title : undefined);
      if (!id) throw new Error('No post is open.');
      const p = S().currentPost();
      return { id, set: p?.carousel?.id, slide: (p?.carousel?.index ?? 0) + 1 };
    }
    case 'move_slide': {
      const p = a.id ? s.posts.find((x) => x.id === a.id) : s.currentPost();
      if (!p?.carousel) throw new Error('That post is not a carousel slide.');
      const n = slidesOf(s.posts, p.carousel.id).length, to = Number(a.slide) - 1;
      if (!Number.isInteger(to) || to < 0 || to >= n) throw new Error(`slide must be 1 to ${n}.`);
      s.moveSlide(p.id, to);
      return { id: p.id, slides: slidesOf(S().posts, p.carousel.id).map((x) => x.id) };
    }
    case 'remove_slide': {
      const p = a.id ? s.posts.find((x) => x.id === a.id) : s.currentPost();
      if (!p?.carousel) throw new Error('That post is not a carousel slide.');
      s.deletePost(p.id); // moved to data/_to_delete, the other slides renumber
      return { removed: p.id, slides: slidesOf(S().posts, p.carousel.id).map((x) => x.id) };
    }
    case 'export_carousel': {
      const p = a.id ? s.posts.find((x) => x.id === a.id) : s.currentPost();
      if (!p?.carousel) throw new Error('That post is not a carousel slide.');
      if (a.scale === 1 || a.scale === 2) S().setExportScale(a.scale);
      const r = await exportCarousel(p.carousel.id);
      return r.ok ? { folder: r.folder, files: r.files, saved: r.saved, zip: r.zipName } : { blocked: true, slide: r.slide, postId: r.postId, issues: r.issues };
    }
    case 'list_quotes': {
      const res: QuotesReply = await (await fetch('/api/quotes')).json();
      let list = res.quotes || [];
      if (a.scholar) list = list.filter((q) => (q.scholarId || 'al-tarefe') === a.scholar);
      if (a.category) list = list.filter((q) => q.category === a.category);
      if (a.search) {
        const str = String(a.search).toLowerCase();
        list = list.filter((q) => (q.arabic ?? '').toLowerCase().includes(str) || (q.english ?? '').toLowerCase().includes(str));
      }
      return { count: list.length, quotes: list.slice(0, 50) };
    }
    case 'turath_search': {
      const query = String(a.query ?? a.q ?? '').trim();
      if (query.length < 2) throw new Error('Give query: a word or a line of poetry (Arabic).');
      const params = new URLSearchParams({ q: query, page: String(Number(a.page) || 1), ...(a.all ? { all: '1' } : {}) });
      const res = await fetch(`/api/turath?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Turath search failed (${res.status}).`);
      return { query: data.query, pagesFound: data.total, page: data.page, verses: data.verses };
    }
    case 'use_turath_verse': {
      const sadr = String(a.sadr ?? '').trim(), ajuz = String(a.ajuz ?? '').trim();
      if (!sadr || !ajuz) throw new Error('Give sadr and ajuz: one verse from turath_search, as it came.');
      if (!a.bookName) throw new Error('Give bookName (and vol, page) from turath_search: the verse needs its source.');
      const r = s.useTurathVerse({ sadr, ajuz, poet: String(a.poet ?? ''), bookName: String(a.bookName), authorName: String(a.authorName ?? ''), vol: String(a.vol ?? ''), page: Number(a.page) || 0 });
      if (!r) throw new Error('No post is open.');
      return r;
    }
    case 'use_quote': {
      const qRes: QuotesReply = await (await fetch('/api/quotes')).json();
      const all = qRes.quotes || [];
      const scholarId = (a.scholar as string) || 'al-tarefe';
      const quoteId = Number(a.id);
      const targetQuote = all.find((q) => q.id === quoteId && (q.scholarId || 'al-tarefe') === scholarId) || all.find((q) => q.id === quoteId);
      if (!targetQuote) throw new Error(`Quote #${quoteId} not found.`);
      const scholar = (qRes.scholars || []).find((sc) => sc.id === (targetQuote.scholarId || scholarId));
      s.useQuote(targetQuote, scholar);
      return { ok: true, quote: targetQuote };
    }
    case 'batch': {
      const commands = a.commands as { action: string; args?: Args }[];
      if (!Array.isArray(commands) || commands.length > 100 || commands.some((c) => c.action === 'batch')) throw new Error('Use at most 100 commands; nested batches are not supported.');
      // History operations are boundaries: grouping them would undo the undo itself.
      if (commands.length > 1 && commands.some((c) => ['undo', 'redo'].includes(c.action))) throw new Error('Run undo or redo separately from an editing batch.');
      const preview = a.preview === true;
      const outside = [...new Set(commands.map((c) => c.action).filter((x) => !ROLLBACK_SAFE.has(x)))];
      if (preview && outside.length) throw new Error(`A preview runs only post edits and reads. These change things outside the posts and cannot be previewed: ${outside.join(', ')}.`);
      const before = S();
      const out: { action: string; ok: boolean; result?: unknown; error?: string }[] = [];
      const release = holdSaves(); // nothing of the batch reaches the disk until it is whole (or rolled back)
      try {
        for (const c of commands) {
          try { out.push({ action: c.action, ok: true, result: await run(c.action, c.args ?? {}) }); }
          catch (e) { out.push({ action: c.action, ok: false, error: (e as Error).message }); break; }
        }
        const ok = out.every((r) => r.ok), completed = out.filter((r) => r.ok).length;
        if (ok && !preview) {
          if (!commands.some((c) => ['undo', 'redo'].includes(c.action))) finishHistoryGroup(before);
          return { ok, completed, results: out };
        }
        const changes = preview && ok ? describeChanges(before.posts, S().posts) : undefined;
        rollBack(before);
        const kept = [...new Set(out.filter((r) => r.ok && !ROLLBACK_SAFE.has(r.action)).map((r) => r.action))];
        return { ok, completed, results: out, rolledBack: true, ...(changes ? { preview: true, changes } : {}), ...(kept.length ? { kept } : {}) };
      } catch (e) {
        rollBack(before); // a failure outside a command (e.g. grouping the history) still leaves nothing half-done
        throw e;
      } finally { release(); }
    }
    default: throw new Error(`Unknown action ${action}. Actions: ${Object.keys(AGENT_ACTIONS).join(', ')}`);
  }
}

/** Put the posts, selection and history back exactly as they were before a batch (the AI's view of "nothing happened"). */
function rollBack(before: ReturnType<typeof S>) {
  history.restoring = true; // component instances take the restored look again, with no extra undo step
  try {
    useEditorStore.setState({
      posts: before.posts, currentPostId: before.currentPostId, selectedElementId: before.selectedElementId,
      selectedElementIds: before.selectedElementIds, undoStack: before.undoStack, redoStack: before.redoStack,
      clipboard: before.clipboard, styleClipboard: before.styleClipboard,
    });
  } finally { history.restoring = false; }
}

const same = (x: unknown, y: unknown) => x === y || JSON.stringify(x) === JSON.stringify(y);
const changedKeys = (x: object, y: object, skip: string[]) => {
  const a = x as Record<string, unknown>, b = y as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !skip.includes(k) && !same(a[k], b[k]));
};

/** What a previewed batch would change: new and removed posts, and per changed post its fields and elements. */
function describeChanges(was: Post[], now: Post[]) {
  const old = new Map(was.map((p) => [p.id, p])), next = new Set(now.map((p) => p.id));
  const posts: { id: string; fields: string[]; added: unknown[]; removed: unknown[]; changed: unknown[] }[] = [];
  for (const post of now) {
    const prev = old.get(post.id);
    if (!prev || prev === post) continue;
    const els = new Map(prev.elements.map((e) => [e.id, e])), ids = new Set(post.elements.map((e) => e.id));
    posts.push({
      id: post.id, fields: changedKeys(prev, post, ['elements', 'updatedAt', 'revision']),
      added: post.elements.filter((e) => !els.has(e.id)).map((e) => ({ id: e.id, type: e.type })),
      removed: prev.elements.filter((e) => !ids.has(e.id)).map((e) => ({ id: e.id, type: e.type })),
      changed: post.elements.flatMap((e) => {
        const p = els.get(e.id); if (!p || p === e) return [];
        const fields = changedKeys(p, e, []);
        return fields.length ? [{ id: e.id, type: e.type, fields }] : [];
      }),
    });
  }
  return {
    newPosts: now.filter((p) => !old.has(p.id)).map((p) => ({ id: p.id, title: p.title, slide: p.carousel ? p.carousel.index + 1 : undefined })),
    removedPosts: was.filter((p) => !next.has(p.id)).map((p) => p.id),
    posts,
  };
}

/** Run one studio action in this tab (used by the in-studio AI chat; outside agents go through /api/agent). */
export async function runAgentAction(action: string, args: Args = {}): Promise<unknown> {
  if (!Object.hasOwn(AGENT_ACTIONS, action)) throw new Error(`Unknown action ${action}. Actions: ${Object.keys(AGENT_ACTIONS).join(', ')}`);
  return run(action, args);
}

let started = false;
// this page's id for the agent bridge (a bot page gets it from its URL so the bot can address it)
const PAGE_ID = typeof window === 'undefined' ? '' : new URLSearchParams(location.search).get('page') || (() => {
  // kept for this tab across reloads (sessionStorage is per tab), so an agent working with the tab still finds it
  try { const id = sessionStorage.getItem('qabas-page') || Math.random().toString(36).slice(2, 10); sessionStorage.setItem('qabas-page', id); return id; }
  catch (e) { console.error('No sessionStorage for the page id:', e); return Math.random().toString(36).slice(2, 10); }
})();

export function startAgentBridge() {
  if (started || typeof window === 'undefined') return;
  started = true;
  (window as unknown as { __agentPage: string }).__agentPage = PAGE_ID;
  // this tab is the one Omar is using when it gets focus: AI commands go to it
  const focus = () => { if (document.visibilityState === 'visible') fetch('/api/agent/focus', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page: PAGE_ID }) }).catch((e) => console.warn('Agent focus ping failed', e)); };
  window.addEventListener('focus', focus); document.addEventListener('visibilitychange', focus); window.addEventListener('pointerdown', focus, { once: true });
  let commandQueue: Promise<void> = Promise.resolve();
  const connect = () => {
    const q = new URLSearchParams(location.search);
    // a hidden page opened by the Telegram bot, or any page a script drives (the click test's Chrome): it only
    // gets commands that name it, so an AI agent's commands never land in a test page's post while it runs
    const bot = q.get('agentTab') === 'bot' || navigator.webdriver;
    const es = new EventSource(`/api/agent/stream?page=${PAGE_ID}${bot ? '&role=bot' : ''}`);
    es.onmessage = (ev) => {
      let cmd: { id: string; action: string; args: Args };
      try { cmd = JSON.parse(ev.data); } catch (e) { console.warn('Ignored an agent message that is not JSON', e); return; }
      commandQueue = commandQueue.then(async () => {
      let reply: Record<string, unknown>;
      try {
        const result = await run(cmd.action, cmd.args ?? {});
        const failed = cmd.action === 'batch' && (result as { ok: boolean }).ok === false;
        reply = { ok: !failed, result, ...(failed ? { error: 'The batch stopped at a failed command and was rolled back: no post edit of it was kept.' } : {}) };
      }
      catch (e) { reply = { ok: false, error: (e as Error).message }; }
      // the chat panel already shows what the AI is doing
      if (!['state', 'catalog', 'qa', 'list_comments'].includes(cmd.action) && !useAssistant.getState().open) toast({ title: tr('AI agent: {a}', { a: cmd.action.replace(/_/g, ' ') }), description: reply.ok ? undefined : String(reply.error) });
      await fetch('/api/agent/result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: cmd.id, ...reply }) }).catch((e) => console.warn('Sending the agent result failed', e));
      }).catch((error) => console.error('Agent command failed:', error));
    };
    es.onerror = () => { es.close(); setTimeout(connect, 2000); }; // the studio server restarted: reconnect
  };
  connect();
}
