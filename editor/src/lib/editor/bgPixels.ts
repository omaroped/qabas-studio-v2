'use client';


// What is really behind the text: render the canvas once WITHOUT any text (photos, panels, paper,
// texture stay) and read the pixels. Used by the layout report and the QA contrast check.
// The text nodes are left out of the rendered copy only, so nothing flickers on screen.

export type RGB = [number, number, number];
export interface BgPixels { data: ImageData; k: number }

export async function backgroundPixels(canvasEl: HTMLElement, W: number, H: number, k = 0.5): Promise<BgPixels> {
  const { toPng } = await import('html-to-image');
  await document.fonts?.ready;
  const url = await toPng(canvasEl, {
    width: W, height: H, pixelRatio: k, cacheBust: false,
    style: { transform: 'none', margin: '0', boxShadow: 'none', border: 'none' },
    filter: (n) => !(n instanceof HTMLElement && (n.dataset?.editorOnly !== undefined || n.dataset?.placeholder === 'true' || n.dataset?.textInner !== undefined)),
  });
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
  return { data: g.getImageData(0, 0, c.width, c.height), k };
}

/** Average colour of the pixels inside a box given in native px. */
export function averageUnder(px: BgPixels, b: { x: number; y: number; w: number; h: number }): RGB {
  const { data, k } = px, W = data.width, H = data.height;
  const x0 = Math.max(0, Math.floor(b.x * k)), y0 = Math.max(0, Math.floor(b.y * k));
  const x1 = Math.min(W, Math.ceil((b.x + b.w) * k)), y1 = Math.min(H, Math.ceil((b.y + b.h) * k));
  let r = 0, g = 0, bl = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * W + x) * 4; r += data.data[i]; g += data.data[i + 1]; bl += data.data[i + 2]; n++;
  }
  return n ? [r / n, g / n, bl / n] : [255, 255, 255];
}

export const toHex = (c: RGB) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
