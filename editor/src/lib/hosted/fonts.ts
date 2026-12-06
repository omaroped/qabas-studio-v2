import { fontType } from '../editor/text/fontUpload';
import type { FontFamily } from '../editor/text/fonts';
import { idbGet, updateKey } from './idb';

type FontRange = [number, number];
interface UploadedFont {
  id: string;
  blob: Blob;
  family: string;
  script: FontFamily['script'];
  weights: [number, number];
  italic: boolean;
  format: string;
  ranges: FontRange[];
}

const KEY = 'uploaded-fonts';
const formats = { ttf: 'truetype', otf: 'opentype', woff: 'woff', woff2: 'woff2' };
const urls = new Map<string, string>();

export const uploadedFonts = () => idbGet<UploadedFont[]>('kv', KEY).then((all) => all ?? []);

export function installFontFaces(fonts: UploadedFont[]) {
  if (!fonts.length) return;
  let sheet = document.getElementById('uploaded-fonts');
  if (!sheet) {
    sheet = document.createElement('style');
    sheet.id = 'uploaded-fonts';
    document.head.append(sheet);
  }
  const css = fonts.map((font) => {
    let url = urls.get(font.id);
    if (!url) { url = URL.createObjectURL(font.blob); urls.set(font.id, url); }
    return `@font-face{font-family:"${font.family.replace(/["\\]/g, '\\$&')}";src:url("${url}") format("${font.format}");font-weight:${font.weights[0] === font.weights[1] ? font.weights[0] : font.weights.join(' ')};font-style:${font.italic ? 'italic' : 'normal'};font-display:block;}`;
  }).join('\n');
  if (sheet.textContent !== css) sheet.textContent = css;
}

export async function uploadBrowserFont(file: File): Promise<string | null> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = fontType(file.name, bytes);
  if (!type) return null;
  let uploaded: UploadedFont;
  try {
    const { create } = await import('fontkit');
    const font = create(bytes);
    const family = String(font.getName?.('preferredFamily') || font.familyName || '').replace(/[\\",\u0000-\u001f]/g, ' ').trim().replace(/^'+|'+$/g, '').trim();
    if (!family || family.length > 200 || font.fonts || !font.characterSet?.length) return null;
    await new FontFace(family, bytes).load();
    const chars = new Set<number>(font.characterSet);
    const arabic = Array.from({ length: 28 }, (_, i) => 0x0621 + i).filter((c) => c < 0x063b).every((c) => chars.has(c)) &&
      Array.from({ length: 10 }, (_, i) => 0x0641 + i).every((c) => chars.has(c));
    const tashkeel = Array.from({ length: 8 }, (_, i) => 0x064b + i).every((c) => chars.has(c));
    const ranges: FontRange[] = [];
    for (const cp of [...chars].sort((a, b) => a - b)) {
      const last = ranges.at(-1);
      if (last && cp === last[1] + 1) last[1] = cp;
      else ranges.push([cp, cp]);
    }
    const table = font['OS/2'] ?? {}, axes = font.variationAxes || {};
    const weight = (n: unknown) => typeof n === 'number' && Number.isFinite(n) ? Math.min(1000, Math.max(1, Math.round(n))) : 400;
    const min = weight(axes.wght?.min ?? table.usWeightClass), max = weight(axes.wght?.max ?? table.usWeightClass);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const id = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
    uploaded = {
      id, family, blob: new Blob([bytes]), format: formats[type], script: arabic ? (tashkeel ? 'arabic' : 'arabic-no-tashkeel') : 'latin',
      weights: [min, max], italic: /italic|oblique/i.test(String(font.subfamilyName ?? '')) || (table.fsSelection & 1) === 1,
      ranges,
    };
  } catch {
    return null;
  }
  const fonts = await updateKey<UploadedFont[]>(KEY, [], (current) => current.some((f) => f.id === uploaded.id) ? current : [...current, uploaded]);
  installFontFaces(fonts);
  return uploaded.family;
}

export function mergeFontFamilies(builtIn: FontFamily[], uploaded: UploadedFont[]): FontFamily[] {
  const all = new Map(builtIn.map((f) => [f.family, f]));
  for (const f of uploaded) {
    const previous = all.get(f.family);
    all.set(f.family, { family: f.family, script: previous?.script ?? f.script, favorite: previous?.favorite ?? false,
      weights: [...new Set([...(previous?.weights ?? []), ...f.weights])].sort((a, b) => a - b) });
  }
  return [...all.values()];
}
