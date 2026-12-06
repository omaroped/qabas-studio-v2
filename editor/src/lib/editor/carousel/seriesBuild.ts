import type { AnyElement, Post, TextElement } from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import { counter, headline, paragraph, rule, uid, verse } from '../elements';
import { familyName } from '../text/fonts';
import { withoutStacks } from '../canvas/stack';
import { boxesOf, gapBefore, heightOf, type FontRole, type Measure, type PlanContext, type PlanResult, type SlideKind, type TextBox } from './series';

// Series composer, part 2: turn a plan (series.ts) into carousel slides that share one look.
// Every slide keeps the template's frame (texture, palette, hairlines, logo, seal, handle, dots, counter) and gets its
// own text stack, laid out top to bottom with the planner's measured heights and centred in the free zone.

const DECOR_TYPES = new Set(['rule', 'dots', 'seal', 'logo', 'footer', 'counter']);
const DECOR_ROLES = new Set(['brand', 'slide-counter', 'counter-label', 'background', 'frame', 'divider']);
/** Text boxes stay this far from the canvas edges (the safe area is 40–60px; the frame needs air too). */
const EDGE = 110;
/** And this far from the frame's own marks (hairlines, logo, handle). */
const FRAME_GAP = 40;

/** The template's frame: what every slide keeps. Text slots (the style's sample bayt, body, poet…) are left out. */
function decorOf(template: Post): AnyElement[] {
  return template.elements.filter((e) => {
    if (e.hidden) return false;
    if (e.role === 'poet') return false; // the style's sample attribution ("— المُتَنَبِّي", even as a footer) is not who said this text
    if (DECOR_TYPES.has(e.type) || (e.role && DECOR_ROLES.has(e.role))) return true;
    if (e.type === 'image') return !!(e as { src?: string }).src; // an empty image slot would show "IMAGE SLOT"
    return e.type === 'label' && (e.y < 20 || e.y > 80); // small running labels in the top / bottom band
  });
}

/** Where the text stack may go (px, at 1080 wide): between the frame's top band and its bottom band. */
function contentZone(decor: AnyElement[], format: Post['format']): { top: number; bottom: number; width: number; height: number } {
  const { w, h } = FORMAT_DIMENSIONS[format];
  let top = EDGE, bottom = h - EDGE;
  for (const e of decor) {
    if (e.height >= 40 || e.role === 'background' || e.role === 'frame') continue; // full-page layers are behind the text
    const t = ((e.y - e.height / 2) / 100) * h, b = ((e.y + e.height / 2) / 100) * h;
    if (e.y < 35) top = Math.max(top, b + FRAME_GAP);
    else if (e.y > 65) bottom = Math.min(bottom, t - FRAME_GAP);
  }
  return { top, bottom, width: w, height: h };
}

/** WCAG contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(hex);
    if (!m) return 0;
    const [r, g, bl] = m.slice(1).map((x) => { const c = parseInt(x, 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** A colour that reads on the paper (≥ 4.5:1): a pale grey reference becomes the accent, else the ink. */
function readable(color: string, pal: Post['palette']): string {
  if (contrast(color, pal.paper) >= 4.5) return color;
  return [pal.accent, pal.ink].find((c) => contrast(c, pal.paper) >= 4.5) ?? pal.ink;
}

export type SeriesFonts = Record<FontRole, string>;
const css = (family: string) => `"${familyName(family)}", serif`;

/** The fonts of a series taken from the template: story in its body font, quotes in its bayt / display font, the title in its headline font. */
export function fontsOfTemplate(template: Post): SeriesFonts {
  const texts = template.elements.filter((e) => 'fontFamily' in e && !e.hidden) as TextElement[];
  const fam = (e?: TextElement) => (e ? familyName(e.fontFamily) : '');
  const para = texts.filter((e) => e.type === 'paragraph').sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const bayt = texts.find((e) => e.type === 'verse'), head = texts.find((e) => e.type === 'headline');
  const body = fam(texts.find((e) => e.role === 'body')) || fam(para) || fam(bayt) || 'NT Panorama Naskh';
  const display = fam(bayt) || fam(head) || body;
  return { body, display, title: fam(head) || display };
}

const TYPE: Partial<Record<TextBox['role'], TextElement['type']>> = { heading: 'headline', bayts: 'verse' };
const ROLE: Record<TextBox['role'], AnyElement['role']> = {
  heading: 'heading', divider: 'ornament', ornament: 'ornament', hook: 'body', cue: 'meta', body: 'body', lead: 'theme',
  quote: 'quote', ayah: 'quote', source: 'source', bayts: 'quote', closing: 'quote',
};

interface BuildOptions { title?: string; measure: Measure; fonts: SeriesFonts; ctx: PlanContext; single?: boolean }

/** The frame every slide keeps (with a slide counter added when the template has none, not on a single post) and the free zone inside it. */
export function frameOf(template: Post, single = false) {
  const pal = template.palette;
  const decor = decorOf(template);
  const z = Math.max(1, ...decor.map((e) => e.zIndex || 1)) + 1;
  // every slide shows where you are: the template's counter or dots, else a small "01 / 07" bottom right
  if (!single && !decor.some((e) => e.type === 'counter' || e.role === 'slide-counter' || e.role === 'counter-label' || e.type === 'dots')) {
    decor.push(counter({ role: 'slide-counter', text: '01 / 01', x: 88, y: 94, color: readable(pal.muted, pal), fontSize: 16, zIndex: z }));
  }
  const zone = contentZone(decor, template.format);
  // the text column: 78% of the width, never closer than EDGE to the sides
  return { decor, zone, z, columnPx: Math.min(Math.round(zone.width * 0.78), zone.width - 2 * EDGE) };
}

/** One post per planned slide, in order (not yet saved: the store numbers and saves the set). */
export function buildSlides(template: Post, plan: PlanResult, o: BuildOptions): { slides: Post[]; kinds: SlideKind[] } {
  const pal = template.palette;
  const { decor, zone, z } = frameOf(template, o.single);
  const { w, h } = { w: zone.width, h: zone.height };
  const slides = plan.slides.map((slide, i) => {
    const boxes = boxesOf(slide, o.ctx);
    const heights = boxes.map((b) => heightOf(b, o.measure));
    const total = heights.reduce((a, b) => a + b, 0) + boxes.reduce((a, b, k) => a + (k ? gapBefore(boxes[k - 1], b, o.ctx.sizes) : 0), 0);
    // the stack is centred in the free zone (a calm, poster-like page); a tall stack starts at the top of the zone
    let y = Math.max(zone.top, zone.top + (zone.bottom - zone.top - total) / 2);
    const texts: AnyElement[] = boxes.map((b, k) => {
      if (k) y += gapBefore(boxes[k - 1], b, o.ctx.sizes);
      const boxH = heights[k] + 12; // a little room so a font's ascent never touches the box edge
      const centre = y + heights[k] / 2;
      y += heights[k];
      if (b.role === 'divider') return rule({ x: 50, y: (centre / h) * 100, width: 12, height: 0.3, color: pal.accent, thickness: 2, zIndex: z + k });
      const make = TYPE[b.role] === 'headline' ? headline : TYPE[b.role] === 'verse' ? verse : paragraph;
      return make({
        role: ROLE[b.role], text: b.text, x: 50, y: (centre / h) * 100, width: (b.widthPx / w) * 100, height: (boxH / h) * 100,
        fontFamily: css(o.fonts[b.font]), fontSize: b.size, lineHeight: b.lineHeight, fontWeight: b.weight ?? 400,
        // fit is checked by the planner; auto-fit only guards against a font that is wider than measured
        fontSizeAuto: true, textAlign: b.align, color: readable(pal[b.tone] ?? pal.ink, pal), letterSpacing: 0, zIndex: z + k,
        ...(b.role === 'bayts' ? { baytLayout: 'side-by-side' as const } : {}),
      } as Partial<AnyElement> & { text: string });
    });
    // a single post: no slide counter or dots, and a running label only when it has a title
    const frame = decor.filter((e) => !o.single || !(e.type === 'counter' || e.type === 'dots' || e.role === 'slide-counter' || e.role === 'counter-label' || (e.type === 'label' && !o.title))).map((e) => {
      const copy = { ...JSON.parse(JSON.stringify(e)), id: uid() } as AnyElement;
      // a running label shows the series title (Arabic letters must not be spaced apart); the cover has the big title
      if (copy.type === 'label' && o.title) Object.assign(copy, { text: o.title, letterSpacing: 0, fontFamily: css(o.fonts.body), fontSize: 22, width: 70, hidden: !o.single && slide.kind === 'cover' });
      return copy;
    });
    const post: Post = {
      ...JSON.parse(JSON.stringify(template)),
      id: uid(), createdAt: Date.now() + i,
      title: o.title ? `${o.title} · ${i + 1}` : `Series · ${i + 1}`,
      elements: [...frame, ...texts],
    };
    delete post.content; delete post.revision; delete post.updatedAt; delete post.carousel;
    return withoutStacks(post); // the planner placed the texts; the template's stack would hold only its frame
  });
  return { slides, kinds: plan.slides.map((s) => s.kind) };
}
