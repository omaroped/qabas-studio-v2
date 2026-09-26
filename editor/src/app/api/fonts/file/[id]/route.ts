import fs from 'fs';
import { fontFileById } from '@/lib/server/fonts';

export const dynamic = 'force-dynamic';
const MIME: Record<string, string> = { truetype: 'font/ttf', opentype: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const f = fontFileById(id);
  if (!f) return new Response('font not found', { status: 404 });
  const buf = fs.readFileSync(f.file);
  return new Response(new Uint8Array(buf), { headers: { 'Content-Type': MIME[f.format] ?? 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
