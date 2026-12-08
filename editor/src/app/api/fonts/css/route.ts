import { createHash } from 'node:crypto';
import { fontFaceCss } from '@/lib/server/fonts';

export const dynamic = 'force-dynamic';

// Same-origin @font-face rules for every local font, so the editor and PNG export use Omar's fonts only.
// The list is ~450 KB and blocks the first paint, so the browser keeps it and only asks "changed?" (ETag → 304).
export async function GET(request: Request) {
  const css = fontFaceCss();
  const etag = `"${createHash('sha1').update(css).digest('base64url')}"`;
  const headers = { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-cache', ETag: etag };
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
  return new Response(css, { headers });
}
