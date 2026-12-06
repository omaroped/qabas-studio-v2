import { cssFamily } from './fonts';
import { stripMarkers } from './markers';
import { estimateMeasure, type FontRole, type Measure, type TextBox } from '../carousel/series';

// Measure text the way the canvas draws it (same font, size, line height, width, right-to-left), at the 1080px scale
// the posts are stored in. The series planner uses it to know how much text really fits on a slide.

/** A measurer backed by a hidden box in the page. Loads the fonts first so the sizes are the real ones; call done() after. */
export async function domMeasurer(fonts: Record<FontRole, string>): Promise<{ measure: Measure; done: () => void }> {
  if (typeof document === 'undefined') return { measure: estimateMeasure, done: () => undefined };
  await Promise.all(Object.values(fonts).map((f) => document.fonts?.load(`40px ${cssFamily(f)}`, 'بسم الله الرحمن').catch((e) => console.warn(`Font ${f} did not load for measuring`, e))));
  await document.fonts?.ready;
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  Object.assign(host.style, { position: 'fixed', left: '-20000px', top: '0', visibility: 'hidden', pointerEvents: 'none' });
  document.body.appendChild(host);
  const cache = new Map<string, number>();
  const measure: Measure = (b: TextBox) => {
    const key = `${fonts[b.font]}|${b.size}|${b.lineHeight}|${b.weight ?? 400}|${b.widthPx}|${b.text}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const el = document.createElement('div');
    Object.assign(el.style, {
      width: `${b.widthPx}px`, fontFamily: cssFamily(fonts[b.font]), fontSize: `${b.size}px`, lineHeight: String(b.lineHeight),
      fontWeight: String(b.weight ?? 400), direction: 'rtl', unicodeBidi: 'plaintext', textAlign: b.align, whiteSpace: 'pre-wrap', overflowWrap: 'break-word',
    });
    el.textContent = stripMarkers(b.text);
    host.appendChild(el);
    const h = el.getBoundingClientRect().height;
    host.removeChild(el);
    cache.set(key, h);
    return h;
  };
  return { measure, done: () => host.remove() };
}
