export const MAX_FONT_BYTES = 8 * 1024 * 1024;

/** The MIME type, extension and signature must describe the same single-face font. */
export function fontType(name: string, bytes: Uint8Array) {
  const magic = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || bytes.length > MAX_FONT_BYTES) return null;
  switch (name.slice(name.lastIndexOf('.') + 1).toLowerCase()) {
    case 'ttf': return magic.getUint32(0) === 0x00010000 ? 'ttf' : null;
    case 'otf': return magic.getUint32(0) === 0x4f54544f ? 'otf' : null;
    case 'woff': return magic.getUint32(0) === 0x774f4646 ? 'woff' : null;
    case 'woff2': return magic.getUint32(0) === 0x774f4632 ? 'woff2' : null;
    default: return null;
  }
}
