// Uploaded photos are stored inside the post. A 12-megapixel phone photo is ~5 MB of text per copy
// (and every undo step keeps one), so it is scaled down to what a 2× export can use: 2160px on the
// long side. Photos with transparency stay PNG; the rest become high-quality JPEG.
const MAX_SIDE = 2160;

export async function fileToImageSrc(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (PNG, JPEG or WebP).');
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') return readAsDataUrl(file); // vector / animation: keep as is
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return readAsDataUrl(file);
    ctx.drawImage(bitmap, 0, 0, w, h);
    const alpha = file.type !== 'image/jpeg' && hasTransparency(ctx, w, h);
    const out = canvas.toDataURL(alpha ? 'image/png' : 'image/jpeg', 0.9);
    // never make a small file bigger
    return scale === 1 && out.length > file.size * 1.37 ? readAsDataUrl(file) : out;
  } finally { bitmap.close(); }
}

function hasTransparency(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const data = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < data.length; i += 4 * 7) if (data[i] < 250) return true; // sample every 7th pixel
  return false;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error ?? new Error('Could not read the file.'));
    r.readAsDataURL(file);
  });
}
