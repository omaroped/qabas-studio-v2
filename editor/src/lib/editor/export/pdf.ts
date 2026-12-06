// A plain PDF made in the browser from the exported slide PNGs: one page per slide, page size = the slide's pixel size
// (1 px = 1 pt, so nothing is scaled), pixels stored losslessly (Flate-compressed RGB, plus an alpha mask only if a pixel is see-through).
// No library: pdf-lib is not installed and the studio adds nothing networked.

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

type Page = { w: number; h: number; rgb: Uint8Array; alpha: Uint8Array | null };

async function decodePng(bytes: Uint8Array): Promise<Page> {
  const bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width; canvas.height = bmp.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not read the slide image.');
  ctx.drawImage(bmp, 0, 0);
  const px = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  const n = bmp.width * bmp.height;
  const rgb = new Uint8Array(n * 3);
  const alpha = new Uint8Array(n);
  let seeThrough = false;
  for (let i = 0; i < n; i++) {
    rgb[i * 3] = px[i * 4]; rgb[i * 3 + 1] = px[i * 4 + 1]; rgb[i * 3 + 2] = px[i * 4 + 2];
    alpha[i] = px[i * 4 + 3];
    if (alpha[i] !== 255) seeThrough = true;
  }
  const out = { w: bmp.width, h: bmp.height, rgb, alpha: seeThrough ? alpha : null };
  bmp.close();
  return out;
}

/** One PDF (as a Blob) from PNG bytes, in order: page i is the i-th image at its own pixel size. */
export async function makePdf(images: Uint8Array[], title = ''): Promise<Blob> {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (b: Uint8Array | string) => { const u = typeof b === 'string' ? enc.encode(b) : b; chunks.push(u); length += u.length; };
  const begin = (num: number) => { offsets[num] = length; };
  const pages: Page[] = [];
  for (const img of images) pages.push(await decodePng(img));
  // object numbers: 1 catalog, 2 page tree, 3 info, then per page: page, content, image, mask
  const ids = pages.map((_, i) => { const base = 4 + i * 4; return { page: base, content: base + 1, image: base + 2, mask: base + 3 }; });
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  begin(1); push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  begin(2); push(`2 0 obj\n<< /Type /Pages /Count ${pages.length} /Kids [${ids.map((x) => `${x.page} 0 R`).join(' ')}] >>\nendobj\n`);
  const safeTitle = Array.from(title).map((c) => (c >= ' ' && c <= '~' && !'()\\'.includes(c) ? c : '_')).join('');
  begin(3); push(`3 0 obj\n<< /Title (${safeTitle}) /Producer (Qabas Studio) >>\nendobj\n`);
  for (const [i, pg] of pages.entries()) {
    const id = ids[i];
    const content = enc.encode(`q ${pg.w} 0 0 ${pg.h} 0 0 cm /Im0 Do Q`);
    begin(id.page); push(`${id.page} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pg.w} ${pg.h}] /Resources << /XObject << /Im0 ${id.image} 0 R >> >> /Contents ${id.content} 0 R >>\nendobj\n`);
    begin(id.content); push(`${id.content} 0 obj\n<< /Length ${content.length} >>\nstream\n`); push(content); push('\nendstream\nendobj\n');
    const rgb = await deflate(pg.rgb);
    begin(id.image); push(`${id.image} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode${pg.alpha ? ` /SMask ${id.mask} 0 R` : ''} /Length ${rgb.length} >>\nstream\n`); push(rgb); push('\nendstream\nendobj\n');
    if (pg.alpha) {
      const a = await deflate(pg.alpha);
      begin(id.mask); push(`${id.mask} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${a.length} >>\nstream\n`); push(a); push('\nendstream\nendobj\n');
    }
  }
  const total = 4 + pages.length * 4;
  const xref = length;
  let table = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let n = 1; n < total; n++) table += offsets[n] === undefined ? '0000000000 65535 f \n' : `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  push(`${table}trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
