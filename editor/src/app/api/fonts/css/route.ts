import { fontFaceCss } from '@/lib/server/fonts';

export const dynamic = 'force-dynamic';

// Same-origin @font-face rules for every local font, so the editor and PNG export use Omar's fonts only.
export async function GET() {
  return new Response(fontFaceCss(), { headers: { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-store' } });
}
